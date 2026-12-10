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
  private static final String OWNER_PAYMENT_DETAILS =
      """
      SELECT id,plan,amount,status,created_at,paid_at,channel,
             open_checkout AND checkout_url IS NOT NULL AS resumable,
             CASE WHEN open_checkout THEN checkout_url END AS checkout_url,
             hosted_pending AND NOT open_checkout AS checkout_expired
      FROM (
          SELECT *, channel='SSLCOMMERZ' AND status='PENDING' AS hosted_pending,
                    channel='SSLCOMMERZ' AND status='PENDING'
                        AND created_at>now()-interval '30 minutes' AS open_checkout
          FROM payment_transactions
      ) AS payment
      """;

  private final JdbcTemplate jdbc;
  private final EntitlementService limits;

  public PaymentStore(JdbcTemplate jdbc, EntitlementService limits) {
    this.jdbc = jdbc;
    this.limits = limits;
  }

  public enum Channel {
    SSLCOMMERZ,
    LOCAL
  }

  public record Payment(
      String id, UUID owner, Plan plan, BigDecimal amount, String status, Channel channel) {
    public boolean settled() {
      return "PAID".equals(status) || "REVIEW_REQUIRED".equals(status);
    }
  }

  @Transactional
  public String create(UUID owner, Plan plan) {
    limits.lock(owner);
    SubscriptionWindow current = limits.window(owner);

    if (plan == null || plan == Plan.FREE || plan.ordinal() < current.plan().ordinal()) {
      throw new IllegalArgumentException(
          "Renew or upgrade your current plan; downgrade after expiry");
    }

    if (!current.canPurchase(plan)) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "Renewal is available only during the final five days of your subscription.");
    }

    // The owner row lock serializes eligibility and pending-checkout checks.
    Long pending =
        jdbc.queryForObject(
            """
            SELECT count(*) FROM payment_transactions
            WHERE owner_id=? AND channel='SSLCOMMERZ' AND status='PENDING'
                  AND created_at>now()-interval '30 minutes'
            """,
            Long.class,
            owner);

    if (pending > 0) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "A checkout is already pending. Open it from payment activity or try again after it expires.");
    }

    String id = UUID.randomUUID().toString().replace("-", "").substring(0, 30);
    jdbc.update(
        """
        INSERT INTO payment_transactions(id,owner_id,plan,amount,status,channel)
        VALUES (?,?,?,?,'PENDING','SSLCOMMERZ')
        """,
        id,
        owner,
        plan.name(),
        plan.price);
    return id;
  }

  public List<Map<String, Object>> history(UUID owner) {
    return jdbc.queryForList(
        OWNER_PAYMENT_DETAILS
            + """
            WHERE owner_id=? ORDER BY created_at DESC LIMIT 100
            """,
        owner);
  }

  @Transactional(readOnly = true)
  public Map<String, Object> result(UUID owner, String id) {
    var rows =
        jdbc.queryForList(
            OWNER_PAYMENT_DETAILS
                + """
                WHERE id=? AND owner_id=?
                """,
            id,
            owner);
    if (rows.isEmpty())
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found");
    return Map.of(
        "payment",
        rows.getFirst(),
        "subscription",
        limits.overview(new com.spiceroute.security.AuthService.Actor(owner, "OWNER", "")));
  }

  public List<Map<String, Object>> platformHistory() {
    return jdbc.queryForList(
        """
        SELECT id,owner_id,plan,amount,status,created_at,paid_at FROM payment_transactions
        ORDER BY created_at DESC LIMIT 100
        """);
  }

  public Optional<Payment> find(String id) {
    return jdbc
        .query(
            "SELECT id,owner_id,plan,amount,status,channel FROM payment_transactions WHERE id=?",
            (rs, row) ->
                new Payment(
                    rs.getString(1),
                    rs.getObject(2, UUID.class),
                    Plan.valueOf(rs.getString(3)),
                    rs.getBigDecimal(4),
                    rs.getString(5),
                    Channel.valueOf(rs.getString(6))),
            id)
        .stream()
        .findFirst();
  }

  public void saveHostedUrl(String id, String url) {
    jdbc.update(
        """
        UPDATE payment_transactions SET checkout_url=?
        WHERE id=? AND channel='SSLCOMMERZ' AND status='PENDING'
        """,
        url,
        id);
  }

  @Transactional
  public void fail(String id, String status) {
    if (!Set.of("FAILED", "CANCELLED").contains(status)) {
      throw new IllegalArgumentException("Invalid status");
    }

    jdbc.update(
        "UPDATE payment_transactions SET status=? WHERE id=? AND status='PENDING'", status, id);
  }

  @Transactional
  public void activate(String id, String validationId, JsonNode verified) {
    Payment before = find(id).orElseThrow(() -> new IllegalArgumentException("Unknown payment"));
    limits.lock(before.owner());
    Payment payment = find(id).orElseThrow();

    if (payment.channel() != Channel.SSLCOMMERZ) {
      throw new IllegalArgumentException("This payment does not use SSLCOMMERZ");
    }
    if (payment.settled()) {
      return;
    }

    boolean risky = verifyProviderPayment(payment, validationId, verified);
    applyVerified(payment, validationId, risky);
  }

  private void applyVerified(Payment payment, String validationId, boolean risky) {
    SubscriptionWindow current = limits.window(payment.owner());

    // A risk flag requires reconciliation, as does a delayed charge that no longer fits the plan.
    if (risky || !current.canPurchase(payment.plan())) {
      settle(payment.id(), validationId, "REVIEW_REQUIRED");
      return;
    }

    OffsetDateTime expiry = current.nextExpiry(payment.plan());

    // The payment and entitlement commit together; replayed callbacks cannot extend twice.
    settle(payment.id(), validationId, "PAID");
    jdbc.update(
        """
        INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,?,?)
        ON CONFLICT(owner_id) DO UPDATE SET plan=EXCLUDED.plan,expires_at=EXCLUDED.expires_at
        """,
        payment.owner(),
        payment.plan().name(),
        expiry);
  }

  private void settle(String id, String validationId, String status) {
    jdbc.update(
        "UPDATE payment_transactions SET status=?,validation_id=?,paid_at=now() WHERE id=?",
        status,
        validationId,
        id);
  }

  private boolean verifyProviderPayment(Payment payment, String validationId, JsonNode verified) {
    String riskLevel = verified == null ? "" : verified.path("risk_level").asText();
    if (verified == null
        || validationId == null
        || !Set.of("VALID", "VALIDATED").contains(verified.path("status").asText())
        || !payment.id().equals(verified.path("tran_id").asText())
        || !validationId.equals(verified.path("val_id").asText())
        || !"BDT".equals(verified.path("currency_type").asText(verified.path("currency").asText()))
        || !Set.of("0", "1").contains(riskLevel)
        || payment
                .amount()
                .compareTo(
                    new BigDecimal(
                        verified
                            .path("currency_amount")
                            .asText(verified.path("amount").asText("0"))))
            != 0) {
      throw new IllegalArgumentException("Payment could not be verified");
    }
    return "1".equals(riskLevel);
  }
}
