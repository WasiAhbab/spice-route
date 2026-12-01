package com.spiceroute.orders;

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
            String comment) {}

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
        var rows =
                db.query(
                        """
select o.id,o.order_token,o.status,o.created_at,r.name restaurant,b.name branch,t.label table_label,u.name waiter_name,
       exists(select 1 from feedback f where f.order_id=o.id) reviewed
from restaurant_orders o join restaurants r on r.id=o.restaurant_id join branches b on b.id=o.branch_id
left join restaurant_tables t on t.id=o.table_id left join users u on u.id=o.waiter_id where o.public_token=?
""",
                        (rs, n) -> {
                            var data = new LinkedHashMap<String, Object>();
                            data.put("id", rs.getObject("id"));
                            data.put("orderToken", rs.getString("order_token"));
                            data.put("status", rs.getString("status"));
                            data.put("createdAt", rs.getTimestamp("created_at"));
                            data.put("restaurant", rs.getString("restaurant"));
                            data.put("branch", rs.getString("branch"));
                            data.put("table", rs.getString("table_label"));
                            data.put("waiterName", rs.getString("waiter_name"));
                            data.put("reviewed", rs.getBoolean("reviewed"));
                            return data;
                        },
                        token);
        if (rows.isEmpty())
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found");
        var result = rows.getFirst();
        result.put(
                "items",
                db.queryForList(
                        "select item_name name,quantity,unit_price price from order_items where"
                            + " order_id=? and voided_at is null order by item_name",
                        result.get("id")));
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
        limiter.enforce(
                "order-feedback-network",
                request.getRemoteAddr(),
                100,
                java.time.Duration.ofHours(1));
        limiter.enforce("order-feedback-order", token.toString(), 5, java.time.Duration.ofHours(1));
        if (ratings == null
                || ratings.overall() == null
                || !valid(ratings.overall())
                || ratings.food() != null && !valid(ratings.food())
                || ratings.environment() != null && !valid(ratings.environment())
                || ratings.staff() != null && !valid(ratings.staff())
                || ratings.waiter() != null && !valid(ratings.waiter())
                || ratings.comment() != null && ratings.comment().length() > 1000)
            throw new IllegalArgumentException(
                    "Choose an overall rating from 1 to 5. Other category ratings are optional.");
        Object[] details =
                db
                        .query(
                                "select id,table_id,waiter_id,status from restaurant_orders where"
                                    + " public_token=?",
                                (rs, n) ->
                                        new Object[] {
                                            rs.getObject("id"),
                                            rs.getObject("table_id"),
                                            rs.getObject("waiter_id"),
                                            rs.getString("status")
                                        },
                                token)
                        .stream()
                        .findFirst()
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Order not found"));
        if (!"SERVED".equals(details[3]) && !("READY".equals(details[3])))
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Feedback opens after the order is ready");
        try {
            db.update(
                    "insert into"
                        + " feedback(id,table_id,rating,comment,language,created_at,order_id,food_rating,environment_rating,staff_rating,overall_rating,waiter_user_id,waiter_rating)"
                        + " values(?,?,?,?, 'en',now(),?,?,?,?,?,?,?)",
                    UUID.randomUUID(),
                    details[1],
                    ratings.overall(),
                    ratings.comment() == null ? "" : ratings.comment().strip(),
                    details[0],
                    ratings.food(),
                    ratings.environment(),
                    ratings.staff(),
                    ratings.overall(),
                    details[2],
                    ratings.waiter());
        } catch (org.springframework.dao.DuplicateKeyException e) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Feedback has already been submitted for this order");
        }
        return Map.of("ok", true);
    }

    private void denyAdmin(com.spiceroute.security.AuthService.Actor actor) {
        if (actor != null && "ADMIN".equals(actor.role()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
    }

    private boolean valid(Integer n) {
        return n != null && n >= 1 && n <= 5;
    }
}
