package com.spiceroute.orders;

import com.spiceroute.feedback.GuestContact;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/public/feedback/order")
public class OrderFeedbackController {
    public record Ratings(
            Integer food,
            Integer environment,
            Integer staff,
            Integer overall,
            Integer waiter,
            String comment,
            String name,
            String phone,
            UUID dishItem,
            Integer dishRating,
            String dishComment) {}

    private record FeedbackOrder(UUID id, UUID tableId, UUID waiterId, String orderToken,
            String status, java.sql.Timestamp createdAt, String restaurant, String branch,
            String table, String waiterName, boolean reviewed, boolean collectContact) {}

    private final JdbcTemplate db;
    private final com.spiceroute.common.RateLimiter limiter;
    private final String publicUrl;

    public OrderFeedbackController(
            JdbcTemplate db,
            com.spiceroute.common.RateLimiter limiter,
            @org.springframework.beans.factory.annotation.Value("${app.public-url}")
                    String publicUrl) {
        this.db = db;
        this.limiter = limiter;
        this.publicUrl = publicUrl.replaceAll("/+$", "");
    }

    @GetMapping("/{token}")
    Object order(
            @PathVariable UUID token,
            @org.springframework.security.core.annotation.AuthenticationPrincipal
                    com.spiceroute.security.AuthService.Actor actor) {
        denyAdmin(actor);
        var order = findOrder(token);
        var result = new LinkedHashMap<String, Object>();
        result.put("id", order.id());
        result.put("orderToken", order.orderToken());
        result.put("status", order.status());
        result.put("createdAt", order.createdAt());
        result.put("restaurant", order.restaurant());
        result.put("branch", order.branch());
        result.put("table", order.table());
        result.put("waiterName", order.waiterName());
        result.put("reviewed", order.reviewed());
        result.put("collectContact", order.collectContact());
        result.put(
                "items",
                db.queryForList(
                        "select id,item_name name,quantity,unit_price price,menu_item_id IS NOT NULL AS reviewable from order_items where"
                            + " order_id=? and voided_at is null order by item_name",
                        order.id()));
        return result;
    }

    @GetMapping(
            value = "/{token}/qr",
            produces = org.springframework.http.MediaType.IMAGE_PNG_VALUE)
    org.springframework.http.ResponseEntity<byte[]> qr(
            @PathVariable UUID token,
            @org.springframework.security.core.annotation.AuthenticationPrincipal
                    com.spiceroute.security.AuthService.Actor actor)
            throws Exception {
        denyAdmin(actor);
        if (db.queryForObject(
                        "select count(*) from restaurant_orders where public_token=?",
                        Integer.class,
                        token)
                == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found");
        var matrix =
                new com.google.zxing.qrcode.QRCodeWriter()
                        .encode(
                                publicUrl + "/feedback/order/" + token,
                                com.google.zxing.BarcodeFormat.QR_CODE,
                                260,
                                260);
        var bytes = new java.io.ByteArrayOutputStream();
        com.google.zxing.client.j2se.MatrixToImageWriter.writeToStream(matrix, "PNG", bytes);
        return org.springframework.http.ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .contentType(org.springframework.http.MediaType.IMAGE_PNG)
                .body(bytes.toByteArray());
    }

    @PostMapping("/{token}")
    Object submit(
            @PathVariable UUID token,
            @RequestBody Ratings ratings,
            jakarta.servlet.http.HttpServletRequest request,
            @org.springframework.security.core.annotation.AuthenticationPrincipal
                    com.spiceroute.security.AuthService.Actor actor) {
        denyAdmin(actor);
        limiter.enforceNetwork(
                "order-feedback-network",
                request,
                100,
                java.time.Duration.ofHours(1));
        limiter.enforce("order-feedback-order", token.toString(), 5, java.time.Duration.ofHours(1));
        if (ratings == null
                || ratings.overall() == null
                || !valid(ratings.overall())
                || ratings.food() != null && !valid(ratings.food())
                || ratings.environment() != null && !valid(ratings.environment())
                || ratings.staff() != null && !valid(ratings.staff())
                || ratings.waiter() != null && !valid(ratings.waiter()))
            throw new IllegalArgumentException(
                    "Choose an overall rating from 1 to 5. Other category ratings are optional.");
        if (ratings.comment() != null && ratings.comment().length() > 1000)
            throw new IllegalArgumentException("Keep your comment to 1,000 characters or fewer.");
        var order = findOrder(token);
        if (order.reviewed())
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Feedback has already been submitted for this order");
        if (!"SERVED".equals(order.status()))
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Feedback opens after your order has been served");
        if (ratings.dishItem() != null) {
            if (!valid(ratings.dishRating()) || ratings.dishComment() != null && ratings.dishComment().length() > 500) {
                throw new IllegalArgumentException("Choose a dish rating and keep its note to 500 characters.");
            }
            if (!Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM order_items WHERE id=? AND order_id=?
                    AND voided_at IS NULL AND menu_item_id IS NOT NULL)
                """, Boolean.class, ratings.dishItem(), order.id()))) {
                throw new IllegalArgumentException("Choose a served dish from this order.");
            }
        } else if (ratings.dishRating() != null || ratings.dishComment() != null) {
            throw new IllegalArgumentException("Choose a dish before leaving a dish rating.");
        }
        String name = order.collectContact() ? GuestContact.name(ratings.name()) : null;
        String phone = order.collectContact() ? GuestContact.phone(ratings.phone()) : null;
        try {
            db.update(
                    """
                    insert into feedback(id,table_id,rating,comment,language,created_at,order_id,
                        food_rating,environment_rating,staff_rating,overall_rating,waiter_user_id,
                        waiter_rating,customer_name,phone,dish_order_item_id,dish_rating,dish_comment)
                    values(?,?,?,?,'en',now(),?,?,?,?,?,?,?,?,?,?,?,?)
                    """,
                    UUID.randomUUID(),
                    order.tableId(),
                    ratings.overall(),
                    ratings.comment() == null ? "" : ratings.comment().strip(),
                    order.id(),
                    ratings.food(),
                    ratings.environment(),
                    ratings.staff(),
                    ratings.overall(),
                    order.waiterId(),
                    order.waiterId() == null ? null : ratings.waiter(),
                    name,
                    phone,
                    ratings.dishItem(),
                    ratings.dishRating(),
                    ratings.dishComment() == null ? null : ratings.dishComment().strip());
        } catch (org.springframework.dao.DuplicateKeyException e) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Feedback has already been submitted for this order");
        }
        return Map.of("ok", true);
    }

    private FeedbackOrder findOrder(UUID token) {
        return db.query("""
                select o.id,o.table_id,o.order_token,o.status,o.created_at,r.name restaurant,
                       b.name branch,t.label table_label,waiter.id waiter_id,waiter.name waiter_name,
                       r.collect_contact,exists(select 1 from feedback f where f.order_id=o.id) reviewed
                from restaurant_orders o
                join restaurants r on r.id=o.restaurant_id
                join branches b on b.id=o.branch_id
                left join restaurant_tables t on t.id=o.table_id
                left join users waiter on waiter.id=o.served_waiter_id
                where o.public_token=?
                """,
                (rs, n) -> new FeedbackOrder(
                        rs.getObject("id", UUID.class), rs.getObject("table_id", UUID.class),
                        rs.getObject("waiter_id", UUID.class), rs.getString("order_token"),
                        rs.getString("status"), rs.getTimestamp("created_at"), rs.getString("restaurant"),
                        rs.getString("branch"), rs.getString("table_label"), rs.getString("waiter_name"),
                        rs.getBoolean("reviewed"), rs.getBoolean("collect_contact")),
                token).stream().findFirst().orElseThrow(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
    }

    private void denyAdmin(com.spiceroute.security.AuthService.Actor actor) {
        if (actor != null && "ADMIN".equals(actor.role()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
    }

    private boolean valid(Integer n) {
        return n != null && n >= 1 && n <= 5;
    }
}
