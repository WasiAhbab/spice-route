package com.spiceroute.subscription;

import com.spiceroute.security.AuthService;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EntitlementService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Dhaka");

    private final JdbcTemplate jdbc;

    public EntitlementService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // All resource creation and payment activation for an owner serialize on the same row.
    public void lock(UUID owner) {
        jdbc.queryForObject("SELECT id FROM users WHERE id=? AND role='OWNER' FOR UPDATE", UUID.class, owner);
    }

    public UUID ownerForBranch(UUID branch) {
        return jdbc.queryForObject("SELECT r.owner_id FROM branches b JOIN restaurants r ON r.id=b.restaurant_id WHERE b.id=?", UUID.class, branch);
    }

    public SubscriptionWindow window(UUID owner) {
        return jdbc.queryForObject("""
            SELECT clock_timestamp() AS checked_at, s.plan, s.expires_at
            FROM (SELECT 1) AS clock_row
            LEFT JOIN subscriptions s ON s.owner_id=?
            """, (rs, row) -> {
                String stored = rs.getString("plan");
                return SubscriptionWindow.at(
                    stored == null ? null : Plan.valueOf(stored),
                    rs.getObject("expires_at", OffsetDateTime.class),
                    rs.getObject("checked_at", OffsetDateTime.class)
                );
            }, owner);
    }

    public Plan plan(UUID owner) {
        return window(owner).plan();
    }

    public LocalDate month() {
        return LocalDate.now(ZONE).withDayOfMonth(1);
    }

    private long count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    private void require(long used, int limit, String resource) {
        if (used >= limit) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                resource + " limit reached (" + limit + "). Upgrade your subscription to add more.");
        }
    }

    @Transactional
    public void restaurant(UUID owner) {
        lock(owner);
        require(count("SELECT count(*) FROM restaurants WHERE owner_id=? AND NOT archived", owner), plan(owner).restaurants, "Restaurant");
    }

    @Transactional
    public void branch(UUID owner, UUID restaurant) {
        lock(owner);
        require(count("SELECT count(*) FROM branches WHERE restaurant_id=? AND NOT archived", restaurant), plan(owner).branches, "Branch");
    }

    @Transactional
    public void table(UUID owner, UUID branch) {
        lock(owner);
        // Disabled tables still occupy capacity; toggling must not bypass the limit.
        require(count("SELECT count(*) FROM restaurant_tables WHERE branch_id=?", branch), plan(owner).tables, "Table");
    }

    private long used(UUID owner) {
        return count("""
            SELECT count(*) FROM ai_usage_reservations
            WHERE owner_id=? AND month_start=?
                AND (completed OR reserved_at>now()-interval '15 minutes')
            """, owner, month());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> overview(AuthService.Actor actor) {
        UUID owner = actor.id();
        SubscriptionWindow subscription = window(owner);
        Plan plan = subscription.plan();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("plan", plan.name());
        response.put("price", plan.price);
        response.put("restaurantLimit", plan.restaurants);
        response.put("branchLimit", plan.branches);
        response.put("tableLimit", plan.tables);
        response.put("aiLimit", plan.ai);
        response.put("aiUsed", used(owner));
        response.put("restaurantsUsed", count("SELECT count(*) FROM restaurants WHERE owner_id=? AND NOT archived", owner));
        response.put("expiresAt", subscription.expiresAt() == null ? "" : subscription.expiresAt().toString());
        response.put("resetDate", month().plusMonths(1).toString());
        response.put("renewalAvailable", subscription.renewalAvailable());
        response.put("renewalOpensAt", subscription.renewalOpensAt() == null ? "" : subscription.renewalOpensAt().toString());
        response.put("daysRemaining", subscription.daysRemaining());
        return response;
    }

    @Transactional
    public UUID reserve(UUID branch) {
        UUID owner = ownerForBranch(branch);
        lock(owner);
        jdbc.update("DELETE FROM ai_usage_reservations WHERE owner_id=? AND NOT completed AND reserved_at<now()-interval '15 minutes'", owner);
        require(used(owner), plan(owner).ai, "Monthly AI report");

        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO ai_usage_reservations(id,owner_id,month_start) VALUES (?,?,?)", id, owner, month());
        return id;
    }

    @Transactional
    public void complete(UUID id) {
        if (jdbc.update("UPDATE ai_usage_reservations SET completed=true WHERE id=?", id) != 1) {
            throw new IllegalStateException("AI reservation expired");
        }
    }

    @Transactional
    public void release(UUID id) {
        jdbc.update("DELETE FROM ai_usage_reservations WHERE id=? AND NOT completed", id);
    }
}
