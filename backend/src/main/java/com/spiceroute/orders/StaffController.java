package com.spiceroute.orders;

import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/staff")
public class StaffController {
    public record Provision(String name, String email, String password, UUID branchId) {}

    private final AuthService auth;
    private final AccessService access;
    private final JdbcTemplate db;

    public StaffController(AuthService auth, AccessService access, JdbcTemplate db) {
        this.auth = auth;
        this.access = access;
        this.db = db;
    }

    @PostMapping
    @org.springframework.transaction.annotation.Transactional
    Object provision(
            @AuthenticationPrincipal AuthService.Actor actor, @RequestBody Provision input) {
        if (input == null || input.branchId() == null)
            throw new IllegalArgumentException("Choose a branch for this waiter");
        access.branch(actor, input.branchId());
        UUID user =
                auth.createUser(
                        new AuthService.Credentials(input.email(), input.password(), input.name()),
                        "WAITER");
        db.update(
                "insert into branch_assignments(user_id,branch_id) values(?,?)",
                user,
                input.branchId());
        return Map.of(
                "id",
                user,
                "name",
                input.name().strip(),
                "email",
                input.email().strip().toLowerCase(),
                "branchId",
                input.branchId());
    }

    @GetMapping("/branches/{branchId}")
    List<Map<String, Object>> list(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID branchId,
            @RequestParam(required = false) java.time.LocalDate from,
            @RequestParam(required = false) java.time.LocalDate to) {
        access.branch(actor, branchId);
        if (from != null && to != null && from.isAfter(to))
            throw new IllegalArgumentException("From date must not be after To date");
        var zone = java.time.ZoneId.of("Asia/Dhaka");
        String startOrders = from == null ? "" : " AND ro.created_at >= ?";
        String endOrders = to == null ? "" : " AND ro.created_at < ?";
        String startFeedback = from == null ? "" : " AND ro.created_at >= ?";
        String endFeedback = to == null ? "" : " AND ro.created_at < ?";
        java.util.List<Object> args = new java.util.ArrayList<>();
        if (from != null) args.add(java.sql.Timestamp.from(from.atStartOfDay(zone).toInstant()));
        if (to != null)
            args.add(java.sql.Timestamp.from(to.plusDays(1).atStartOfDay(zone).toInstant()));
        if (from != null) args.add(java.sql.Timestamp.from(from.atStartOfDay(zone).toInstant()));
        if (to != null)
            args.add(java.sql.Timestamp.from(to.plusDays(1).atStartOfDay(zone).toInstant()));
        args.add(branchId);
        return db.queryForList(
                """
select u.id,u.name,u.email,u.active,
       coalesce(o.served_orders,0) served_orders,coalesce(o.items_served,0) items_served,
       f.average_rating,coalesce(f.feedback_count,0) feedback_count
from branch_assignments a join users u on u.id=a.user_id and u.role='WAITER'
left join lateral (
  select count(*) filter(where status='SERVED') served_orders,
         coalesce(sum((select sum(oi.quantity) from order_items oi where oi.order_id=ro.id and oi.voided_at is null))
                  filter(where status='SERVED'),0) items_served
  from restaurant_orders ro where ro.waiter_id=u.id and ro.branch_id=a.branch_id\
"""
                        + startOrders
                        + endOrders
                        + """
) o on true
left join lateral (
  select round(avg(f.waiter_rating),2) average_rating,count(f.waiter_rating) feedback_count
  from feedback f join restaurant_orders ro on ro.id=f.order_id
  where ro.waiter_id=u.id and ro.branch_id=a.branch_id and f.waiter_user_id=u.id\
"""
                        + startFeedback
                        + endFeedback
                        + """
                        ) f on true
                        where a.branch_id=? order by u.name
                        """,
                args.toArray());
    }

    @PatchMapping("/{userId}/active")
    Object active(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID userId,
            @RequestBody Map<String, Boolean> body) {
        UUID branchId =
                db
                        .query(
                                "select branch_id from branch_assignments a join users u on"
                                    + " u.id=a.user_id where a.user_id=? and u.role='WAITER' order"
                                    + " by branch_id limit 1",
                                (rs, n) -> rs.getObject(1, UUID.class),
                                userId)
                        .stream()
                        .findFirst()
                        .orElseThrow(
                                () ->
                                        new org.springframework.web.server.ResponseStatusException(
                                                org.springframework.http.HttpStatus.NOT_FOUND));
        access.branch(actor, branchId);
        Boolean enabled = body.get("active");
        if (enabled == null) throw new IllegalArgumentException("Choose active or inactive");
        db.update("update users set active=? where id=? and role='WAITER'", enabled, userId);
        if (!enabled) auth.revokeSessions(userId);
        return Map.of("ok", true);
    }
}
