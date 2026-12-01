package com.spiceroute.orders;

import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class OrderService {
    public record RequestedItem(UUID itemId, int quantity) {}

    public record CreateOrder(List<RequestedItem> items, String note, UUID tableId) {
        public CreateOrder(List<RequestedItem> items, String note) {
            this(items, note, null);
        }
    }

    private final JdbcTemplate db;
    private final AccessService access;
    private final OrderTickets tickets;

    public OrderService(JdbcTemplate db, AccessService access, OrderTickets tickets) {
        this.db = db;
        this.access = access;
        this.tickets = tickets;
    }

    @Transactional
    public Map<String, Object> placeFromQr(UUID tableToken, String key, CreateOrder request) {
        var table =
                db
                        .query(
                                "select t.id table_id,t.branch_id,b.restaurant_id from"
                                    + " restaurant_tables t join usable_tables ut on ut.id=t.id"
                                    + " join usable_branches ub on ub.id=t.branch_id join branches"
                                    + " b on b.id=t.branch_id where t.token=? and t.active for"
                                    + " update of t",
                                (rs, n) ->
                                        Map.of(
                                                "table",
                                                rs.getObject("table_id", UUID.class),
                                                "branch",
                                                rs.getObject("branch_id", UUID.class),
                                                "restaurant",
                                                rs.getObject("restaurant_id", UUID.class)),
                                tableToken)
                        .stream()
                        .findFirst()
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Table is unavailable"));
        return place(
                (UUID) table.get("restaurant"),
                (UUID) table.get("branch"),
                (UUID) table.get("table"),
                null,
                "QR",
                key,
                request);
    }

    @Transactional
    public Map<String, Object> placeForStaff(
            AuthService.Actor actor, UUID branchId, String key, CreateOrder request) {
        access.branch(actor, branchId);
        UUID restaurantId =
                db
                        .query(
                                "select restaurant_id from branches where id=?",
                                (rs, n) -> rs.getObject(1, UUID.class),
                                branchId)
                        .stream()
                        .findFirst()
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        UUID waiter = "WAITER".equals(actor.role()) ? actor.id() : null;
        UUID tableId = request == null ? null : request.tableId();
        if (tableId != null) {
            boolean available =
                    !db.queryForList(
                                    """
select t.id from restaurant_tables t join usable_tables visible on visible.id=t.id
where t.id=? and t.branch_id=? and t.active for share of t
""",
                                    tableId,
                                    branchId)
                            .isEmpty();
            if (!available)
                throw new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Table is unavailable at this branch");
        }
        return place(restaurantId, branchId, tableId, waiter, "WAITER", key, request);
    }

    private Map<String, Object> place(
            UUID restaurantId,
            UUID branchId,
            UUID tableId,
            UUID waiterId,
            String source,
            String key,
            CreateOrder req) {
        db.queryForList("select id from branches where id=? for share", branchId);
        if (key == null || !key.matches("[A-Za-z0-9._:-]{12,100}"))
            throw new IllegalArgumentException("A valid idempotency key is required");
        // Serializes only retries sharing a branch and key; different orders remain concurrent.
        db.execute(
                (org.springframework.jdbc.core.ConnectionCallback<Void>)
                        connection -> {
                            try (var statement =
                                    connection.prepareStatement(
                                            "select"
                                                + " pg_advisory_xact_lock(hashtextextended(?,0))")) {
                                statement.setString(1, branchId + ":" + key);
                                statement.execute();
                            }
                            return null;
                        });
        var existing =
                db.query(
                        "select id from restaurant_orders where branch_id=? and idempotency_key=?",
                        (rs, row) -> rs.getObject(1, UUID.class),
                        branchId,
                        key);
        if (!existing.isEmpty()) return tickets.created(existing.getFirst());
        if (req == null
                || req.items() == null
                || req.items().isEmpty()
                || req.items().size() > 40
                || req.note() != null && req.note().length() > 500)
            throw new IllegalArgumentException("Add up to 40 valid items to the order");
        Map<UUID, Integer> quantities = new LinkedHashMap<>();
        for (RequestedItem item : req.items()) {
            if (item == null
                    || item.itemId() == null
                    || item.quantity() < 1
                    || item.quantity() > 50)
                throw new IllegalArgumentException("Item quantity must be between 1 and 50");
            int next = quantities.getOrDefault(item.itemId(), 0) + item.quantity();
            if (next > 50) throw new IllegalArgumentException("Maximum quantity is 50 per item");
            quantities.put(item.itemId(), next);
        }
        UUID orderId = UUID.randomUUID(), publicToken = UUID.randomUUID();
        String token = humanToken();
        BigDecimal subtotal = BigDecimal.ZERO;
        record Priced(UUID id, String name, int qty, BigDecimal price, String[] tags) {}
        List<Priced> priced = new ArrayList<>();
        for (var entry : quantities.entrySet()) {
            var rows =
                    db.query(
                            """
select m.id,m.name,coalesce(bm.price_override,m.base_price) price,m.dietary_tags
from menu_items m join branches b on b.restaurant_id=m.restaurant_id
left join branch_menu bm on bm.branch_id=b.id and bm.item_id=m.id
where b.id=? and m.id=? and m.active and coalesce(bm.available,true)
for share of m
""",
                            (rs, n) ->
                                    new Priced(
                                            rs.getObject("id", UUID.class),
                                            rs.getString("name"),
                                            entry.getValue(),
                                            rs.getBigDecimal("price"),
                                            (String[]) rs.getArray("dietary_tags").getArray()),
                            branchId,
                            entry.getKey());
            if (rows.isEmpty())
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT, "An item is no longer available. Refresh the menu.");
            Priced p = rows.getFirst();
            priced.add(p);
            subtotal = subtotal.add(p.price().multiply(BigDecimal.valueOf(p.qty())));
        }
        db.update(
                "insert into"
                    + " restaurant_orders(id,restaurant_id,branch_id,table_id,order_token,public_token,source,waiter_id,idempotency_key,customer_note,subtotal)"
                    + " values(?,?,?,?,?,?,?,?,?,?,?)",
                orderId,
                restaurantId,
                branchId,
                tableId,
                token,
                publicToken,
                source,
                waiterId,
                key,
                req.note() == null ? "" : req.note().strip(),
                subtotal);
        for (Priced p : priced)
            db.update(
                    "insert into"
                        + " order_items(id,order_id,restaurant_id,menu_item_id,item_name,quantity,unit_price,dietary_tags)"
                        + " values(?,?,?,?,?,?,?,string_to_array(?,','))",
                    UUID.randomUUID(),
                    orderId,
                    restaurantId,
                    p.id(),
                    p.name(),
                    p.qty(),
                    p.price(),
                    String.join(",", p.tags()));
        db.update(
                "insert into order_audit_events(id,order_id,actor_id,event_type,to_status,details)"
                        + " values(?,?,?,'CREATED','NEW',?)",
                UUID.randomUUID(),
                orderId,
                waiterId,
                source.equals("QR") ? "Customer placed a QR order" : "Staff placed an order");
        return tickets.created(orderId);
    }

    @Transactional
    public void status(AuthService.Actor actor, UUID orderId, String next) {
        var row =
                db
                        .query(
                                "select id,branch_id,status from restaurant_orders where id=? for"
                                        + " update",
                                (rs, n) ->
                                        Map.of(
                                                "id",
                                                rs.getObject("id", UUID.class),
                                                "branch",
                                                rs.getObject("branch_id", UUID.class),
                                                "status",
                                                rs.getString("status")),
                                orderId)
                        .stream()
                        .findFirst()
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Order not found"));
        UUID branch = (UUID) row.get("branch");
        access.branch(actor, branch);
        String old = (String) row.get("status");
        Map<String, Set<String>> transitions =
                Map.of(
                        "NEW",
                        Set.of("ACCEPTED", "CANCELLED"),
                        "ACCEPTED",
                        Set.of("PREPARING", "CANCELLED"),
                        "PREPARING",
                        Set.of("READY", "CANCELLED"),
                        "READY",
                        Set.of("SERVED"));
        if (!transitions.getOrDefault(old, Set.of()).contains(next))
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "That order status change is not allowed");
        db.update(
                "update restaurant_orders set status=?,updated_at=now() where id=?", next, orderId);
        db.update(
                "insert into"
                    + " order_audit_events(id,order_id,actor_id,event_type,from_status,to_status)"
                    + " values(?,?,?,'STATUS',?,?)",
                UUID.randomUUID(),
                orderId,
                actor.id(),
                old,
                next);
    }

    private String humanToken() {
        return "SR-"
                + LocalDate.now().format(DateTimeFormatter.ofPattern("yyMMdd"))
                + "-"
                + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
    }
}
