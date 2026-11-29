package com.spiceroute.billing;

import com.fasterxml.jackson.databind.JsonNode;
import com.spiceroute.subscription.EntitlementService;
import com.spiceroute.subscription.Plan;
import com.spiceroute.subscription.SubscriptionWindow;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PaymentStore {
    private final JdbcTemplate jdbc;
    private final EntitlementService limits;

    public PaymentStore(JdbcTemplate jdbc, EntitlementService limits) {
        this.jdbc = jdbc;
        this.limits = limits;
    }

    public record Payment(String id, UUID owner, Plan plan, BigDecimal amount, String status) {
        public boolean settled() {
            return "PAID".equals(status) || "REVIEW_REQUIRED".equals(status);
        }
    }

    @Transactional
    public String create(UUID owner, Plan plan) {
        limits.lock(owner);
        SubscriptionWindow current = limits.window(owner);

        if (plan == null || plan == Plan.FREE || plan.ordinal() < current.plan().ordinal()) {
            throw new IllegalArgumentException("Renew or upgrade your current plan; downgrade after expiry");
        }

        if (!current.canPurchase(plan)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Renewal is available only during the final five days of your subscription.");
        }

        // The owner row lock serializes eligibility and pending-checkout checks.
        Long pending = jdbc.queryForObject("""
            SELECT count(*) FROM payment_transactions
            WHERE owner_id=? AND status='PENDING' AND created_at>now()-interval '30 minutes'
            """, Long.class, owner);

        if (pending > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "A checkout is already pending. Finish it or wait 30 minutes.");
        }

        String id = UUID.randomUUID().toString().replace("-", "").substring(0, 30);
        jdbc.update("INSERT INTO payment_transactions(id,owner_id,plan,amount,status) VALUES (?,?,?,?,'PENDING')",
            id, owner, plan.name(), plan.price);
        return id;
    }

    public List<Map<String, Object>> history(UUID owner) {
        return jdbc.queryForList("""
            SELECT id,plan,amount,status,created_at,paid_at FROM payment_transactions
            WHERE owner_id=? ORDER BY created_at DESC LIMIT 100
            """, owner);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> result(UUID owner, String id) {
        var rows = jdbc.queryForList("""
            SELECT id,plan,amount,status,created_at,paid_at FROM payment_transactions
            WHERE id=? AND owner_id=?
            """, id, owner);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found");
        return Map.of("payment", rows.getFirst(), "subscription",
            limits.overview(new com.spiceroute.security.AuthService.Actor(owner, "OWNER", "")));
    }

    public List<Map<String, Object>> platformHistory() {
        return jdbc.queryForList("""
            SELECT id,owner_id,plan,amount,status,created_at,paid_at FROM payment_transactions
            ORDER BY created_at DESC LIMIT 100
            """);
    }

    public Optional<Payment> find(String id) {
        return jdbc.query("SELECT id,owner_id,plan,amount,status FROM payment_transactions WHERE id=?",
            (rs, row) -> new Payment(rs.getString(1), rs.getObject(2, UUID.class),
                Plan.valueOf(rs.getString(3)), rs.getBigDecimal(4), rs.getString(5)), id).stream().findFirst();
    }

    @Transactional
    public void fail(String id, String status) {
        if (!Set.of("FAILED", "CANCELLED").contains(status)) {
            throw new IllegalArgumentException("Invalid status");
        }

        jdbc.update("UPDATE payment_transactions SET status=? WHERE id=? AND status='PENDING'", status, id);
    }

    @Transactional
    public void activate(String id, String validationId, JsonNode verified) {
        Payment before = find(id).orElseThrow(() -> new IllegalArgumentException("Unknown payment"));
        limits.lock(before.owner());
        Payment payment = find(id).orElseThrow();

        if (payment.settled()) {
            return;
        }

        validate(payment, validationId, verified);
        SubscriptionWindow current = limits.window(payment.owner());

        // Delayed, separately paid checkouts can arrive after another payment changed the plan.
        // Keep a verified record for reconciliation instead of silently charging another month.
        if (!current.canPurchase(payment.plan())) {
            settle(payment.id(), validationId, "REVIEW_REQUIRED");
            return;
        }

        OffsetDateTime expiry = current.nextExpiry(payment.plan());

        // The payment and entitlement commit together; replayed callbacks cannot extend twice.
        settle(payment.id(), validationId, "PAID");
        jdbc.update("""
            INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,?,?)
            ON CONFLICT(owner_id) DO UPDATE SET plan=EXCLUDED.plan,expires_at=EXCLUDED.expires_at
            """, payment.owner(), payment.plan().name(), expiry);
    }

    private void settle(String id, String validationId, String status) {
        jdbc.update("UPDATE payment_transactions SET status=?,validation_id=?,paid_at=now() WHERE id=?",
            status, validationId, id);
    }

    private void validate(Payment payment, String validationId, JsonNode verified) {
        if (verified == null || validationId == null
                || !Set.of("VALID", "VALIDATED").contains(verified.path("status").asText())
                || !payment.id().equals(verified.path("tran_id").asText())
                || !validationId.equals(verified.path("val_id").asText())
                || !"BDT".equals(verified.path("currency_type").asText(verified.path("currency").asText()))
                || !"0".equals(verified.path("risk_level").asText())
                || payment.amount().compareTo(new BigDecimal(verified.path("currency_amount").asText(verified.path("amount").asText("0")))) != 0) {
            throw new IllegalArgumentException("Payment could not be verified");
        }
    }
}
