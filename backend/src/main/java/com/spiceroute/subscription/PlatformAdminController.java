package com.spiceroute.subscription;

import com.spiceroute.billing.PaymentStore;
import com.spiceroute.billing.SslCommerzSandbox;
import com.spiceroute.security.AuthService;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Platform metadata only. Never join guest feedback or private report content here. */
@RestController
@RequestMapping("/api/manage/admin/platform")
public class PlatformAdminController {
  private final JdbcTemplate jdbc;
  private final SslCommerzSandbox gateway;
  private final RenewalMailer mailer;
  private final PaymentStore payments;
  private final boolean aiConfigured;

  public PlatformAdminController(
      JdbcTemplate jdbc,
      SslCommerzSandbox gateway,
      RenewalMailer mailer,
      PaymentStore payments,
      @Value("${app.ai-key:}") String aiKey) {
    this.jdbc = jdbc;
    this.gateway = gateway;
    this.mailer = mailer;
    this.payments = payments;
    this.aiConfigured = !aiKey.isBlank();
  }

  private void admin(AuthService.Actor actor) {
    if (actor == null || !"ADMIN".equals(actor.role()))
      throw new ResponseStatusException(HttpStatus.FORBIDDEN);
  }

  @GetMapping("/overview")
  Object overview(@AuthenticationPrincipal AuthService.Actor actor) {
    admin(actor);
    return Map.of(
        "metrics",
        jdbc.queryForMap(
            """
            SELECT (SELECT count(*) FROM users WHERE role='OWNER') AS owners,
                (SELECT count(*) FROM restaurants) AS restaurants,
                (SELECT count(*) FROM branches) AS branches,
                (SELECT count(*) FROM restaurant_tables) AS tables,
                (SELECT count(*) FROM workspace_entitlements WHERE lifecycle='ACTIVE') AS paid_active,
                (SELECT count(*) FROM workspace_entitlements WHERE lifecycle='GRACE') AS grace,
                (SELECT count(*) FROM payment_transactions WHERE status='REVIEW_REQUIRED') AS reconciliation,
                (SELECT coalesce(sum(amount),0) FROM payment_transactions WHERE status IN ('PAID','REVIEW_REQUIRED')) AS sandbox_collections,
                (SELECT count(*) FROM ai_usage_reservations WHERE completed AND month_start=date_trunc('month',now() AT TIME ZONE 'Asia/Dhaka')::date) AS ai_this_month,
                (SELECT count(*) FROM renewal_notices WHERE status='PENDING' AND attempts>=5) AS notice_failures
            """),
        "plans",
        jdbc.queryForList(
            "SELECT plan,count(*) AS total FROM workspace_entitlements GROUP BY plan ORDER BY plan"),
        "integrations",
        Map.of(
            "database",
            true,
            "sandboxConfigured",
            gateway.configured(),
            "aiConfigured",
            aiConfigured,
            "emailConfigured",
            mailer.configured()));
  }

  public record Verification(String validationId) {}

  @PostMapping("/payments/{id}/verify")
  public Object verify(
      @AuthenticationPrincipal AuthService.Actor actor,
      @PathVariable String id,
      @RequestBody Verification input) {
    admin(actor);
    if (id == null
        || !id.matches("[a-f0-9]{30}")
        || input == null
        || input.validationId() == null) {
      throw new IllegalArgumentException("Transaction and gateway validation ID required");
    }
    var payment =
        payments.find(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    // Never expose the validation ID or allow an administrator to mark an unverified payment paid.
    if (!payment.settled())
      payments.activate(id, input.validationId(), gateway.validate(input.validationId()));
    jdbc.update(
        "INSERT INTO platform_audit(actor_id,action,target_type,target_id) VALUES (?,'VERIFY_PAYMENT','payment',?)",
        actor.id(),
        id);
    return Map.of("status", payments.find(id).orElseThrow().status());
  }

  @GetMapping("/directory")
  Object directory(
      @AuthenticationPrincipal AuthService.Actor actor,
      @RequestParam(defaultValue = "owners") String section,
      @RequestParam(defaultValue = "") String search,
      @RequestParam(defaultValue = "") String status,
      @RequestParam(defaultValue = "0") int page) {
    admin(actor);
    if (page < 0 || search.length() > 120 || status.length() > 40)
      throw new IllegalArgumentException("Invalid filter");
    // Explicit projections make the privacy boundary independent of entity serialization.
    String sql =
        switch (section) {
          case "owners" ->
              """
              SELECT u.id::text AS id,u.name,u.email,u.active,u.role,e.plan,e.lifecycle,
                  s.expires_at,(SELECT count(*) FROM restaurants r WHERE r.owner_id=u.id) AS restaurants
              FROM users u JOIN workspace_entitlements e ON e.owner_id=u.id
              LEFT JOIN subscriptions s ON s.owner_id=u.id WHERE u.role='OWNER'
              """;
          case "restaurants" ->
              """
              SELECT r.id::text AS id,r.name,u.name AS owner_name,u.email,r.active,r.archived,
                  (SELECT count(*) FROM branches b WHERE b.restaurant_id=r.id) AS branches,
                  (SELECT count(*) FROM restaurant_tables t JOIN branches b ON b.id=t.branch_id WHERE b.restaurant_id=r.id) AS tables,
                  (SELECT count(DISTINCT a.user_id) FROM branch_assignments a JOIN branches b ON b.id=a.branch_id
                      WHERE b.restaurant_id=r.id AND a.assignment_role='MANAGER') AS managers,
                  EXISTS (SELECT 1 FROM usable_restaurants q WHERE q.id=r.id) AS usable
              FROM restaurants r JOIN users u ON u.id=r.owner_id
              """;
          case "subscriptions" ->
              """
              SELECT u.id::text AS id,u.name,u.email,e.plan,e.lifecycle,s.expires_at,
                  s.expires_at+interval '168 hours' AS grace_ends_at
              FROM users u JOIN workspace_entitlements e ON e.owner_id=u.id
              LEFT JOIN subscriptions s ON s.owner_id=u.id
              """;
          case "payments" ->
              """
              SELECT p.id,u.name,p.plan,p.amount,p.status,p.created_at,p.paid_at
              FROM payment_transactions p JOIN users u ON u.id=p.owner_id
              """;
          case "activity" ->
              """
              SELECT a.id::text AS id,u.name,a.action,a.target_type,a.target_id,a.created_at
              FROM platform_audit a JOIN users u ON u.id=a.actor_id
              """;
          case "notices" ->
              """
              SELECT n.owner_id::text || '/' || n.expires_at::text || '/' || n.milestone AS id,
                  u.name,n.expires_at,n.milestone,n.status,n.attempts,n.sent_at
              FROM renewal_notices n JOIN users u ON u.id=n.owner_id
              """;
          default -> throw new IllegalArgumentException("Unknown directory");
        };
    String statusColumn =
        switch (section) {
          case "owners", "restaurants" -> "CASE WHEN x.active THEN 'ACTIVE' ELSE 'SUSPENDED' END";
          case "subscriptions" -> "x.lifecycle";
          case "payments", "notices" -> "x.status";
          default -> "x.action";
        };
    String filter =
        " FROM ("
            + sql
            + ") x WHERE strpos(lower(to_jsonb(x)::text),lower(?))>0 AND (?='' OR "
            + statusColumn
            + "=?)";
    Long total =
        jdbc.queryForObject("SELECT count(*)" + filter, Long.class, search, status, status);
    String order =
        switch (section) {
          case "payments", "activity" -> "x.created_at DESC,x.id";
          case "notices" -> "x.expires_at DESC,x.id";
          default -> "x.name,x.id";
        };
    List<Map<String, Object>> rows =
        jdbc.queryForList(
            "SELECT x.*" + filter + " ORDER BY " + order + " LIMIT 25 OFFSET ?",
            search,
            status,
            status,
            (long) page * 25);
    return Map.of("rows", rows, "total", total, "page", page, "size", 25);
  }
}
