package com.spiceroute.orders;

import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;

import java.time.LocalDate;
import java.time.ZoneId;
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

    @GetMapping("/branches/{branchId}/performance")
    List<Map<String, Object>> performance(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID branchId,
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to) {
        access.owner(actor);
        access.branch(actor, branchId);
        if (from != null && to != null && from.isAfter(to))
            throw new IllegalArgumentException("From date must not be after To date");
        var zone = ZoneId.of("Asia/Dhaka");
        var start = from == null ? null : from.atStartOfDay(zone).toOffsetDateTime();
        var end = to == null ? null : to.plusDays(1).atStartOfDay(zone).toOffsetDateTime();
        return db.queryForList("""
                with scope as (
                    select cast(? as uuid) branch_id, cast(? as timestamptz) start_at,
                           cast(? as timestamptz) end_at
                ), deliveries as (
                    select e.actor_id waiter_id, count(distinct o.id) delivered_orders
                    from scope s
                    join restaurant_orders o on o.branch_id=s.branch_id and o.status='SERVED'
                    join order_audit_events e on e.order_id=o.id
                        and e.event_type='STATUS' and e.to_status='SERVED'
                    where (s.start_at is null or coalesce(o.served_at,e.created_at)>=s.start_at)
                      and (s.end_at is null or coalesce(o.served_at,e.created_at)<s.end_at)
                    group by e.actor_id
                ), reviews as (
                    select f.waiter_user_id, count(*) reviews_received,
                           count(*) filter (where f.review_status<>'NEW') reviews_reviewed,
                           round(avg(f.waiter_rating),2) average_rating,
                           count(f.waiter_rating) feedback_count,
                           array[count(*) filter (where f.waiter_rating=1),
                                 count(*) filter (where f.waiter_rating=2),
                                 count(*) filter (where f.waiter_rating=3),
                                 count(*) filter (where f.waiter_rating=4),
                                 count(*) filter (where f.waiter_rating=5)] ratings
                    from scope s
                    join restaurant_orders o on o.branch_id=s.branch_id
                    join feedback f on f.order_id=o.id and f.waiter_user_id is not null
                    where (s.start_at is null or f.created_at>=s.start_at)
                      and (s.end_at is null or f.created_at<s.end_at)
                    group by f.waiter_user_id
                )
                select u.id,u.name,u.email,u.active,
                       coalesce(d.delivered_orders,0) delivered_orders,
                       coalesce(r.reviews_received,0) reviews_received,
                       coalesce(r.reviews_reviewed,0) reviews_reviewed,
                       r.average_rating,coalesce(r.feedback_count,0) feedback_count,
                       coalesce(r.ratings[1],0) rating_1,coalesce(r.ratings[2],0) rating_2,
                       coalesce(r.ratings[3],0) rating_3,coalesce(r.ratings[4],0) rating_4,
                       coalesce(r.ratings[5],0) rating_5
                from scope s
                join branch_assignments a on a.branch_id=s.branch_id
                join users u on u.id=a.user_id and u.role='WAITER'
                left join deliveries d on d.waiter_id=u.id
                left join reviews r on r.waiter_user_id=u.id
                order by lower(u.name),u.id
                """, branchId, start, end);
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
