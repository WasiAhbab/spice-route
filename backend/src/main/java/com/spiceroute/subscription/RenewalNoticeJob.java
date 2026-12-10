package com.spiceroute.subscription;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class RenewalNoticeJob {
  private final JdbcTemplate jdbc;
  private final TransactionTemplate transaction;
  private final RenewalMailer mailer;

  public RenewalNoticeJob(
      JdbcTemplate jdbc, TransactionTemplate transaction, RenewalMailer mailer) {
    this.jdbc = jdbc;
    this.transaction = transaction;
    this.mailer = mailer;
  }

  @Scheduled(fixedDelay = 300_000, initialDelay = 60_000)
  public void tick() {
    // Never send old milestones in a burst after downtime. Queue the latest due notice only.
    jdbc.update(
        """
        INSERT INTO renewal_notices(owner_id,expires_at,milestone)
        SELECT s.owner_id,s.expires_at,CASE
            WHEN now() >= s.expires_at + interval '144 hours' THEN 7
            WHEN now() >= s.expires_at + interval '72 hours' THEN 3
            WHEN now() >= s.expires_at + interval '24 hours' THEN 1 ELSE -3 END
        FROM subscriptions s JOIN users u ON u.id=s.owner_id
        WHERE s.plan<>'FREE' AND u.active AND NOT u.owner_suspended
            AND now() >= s.expires_at - interval '72 hours'
            AND (now() < s.expires_at OR now() >= s.expires_at + interval '24 hours')
        ON CONFLICT DO NOTHING
        """);
    jdbc.update(
        """
        UPDATE renewal_notices n SET status='SUPERSEDED' WHERE n.status='PENDING' AND (
            NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.owner_id=n.owner_id
                AND s.expires_at=n.expires_at AND s.plan<>'FREE')
            OR (n.milestone=-3 AND now()>=n.expires_at)
            OR EXISTS (SELECT 1 FROM renewal_notices newer WHERE newer.owner_id=n.owner_id
                AND newer.expires_at=n.expires_at AND newer.milestone>n.milestone))
        """);
    if (!mailer.configured()) return;
    // Lock each outbox row across delivery, with bounded retries and no sensitive log output.
    for (int i = 0; i < 20; i++) {
      if (!Boolean.TRUE.equals(transaction.execute(status -> deliverOne()))) break;
    }
  }

  private boolean deliverOne() {
    var notices =
        jdbc.query(
            """
            SELECT n.owner_id,n.expires_at,n.milestone,n.attempts,u.email,s.plan
            FROM renewal_notices n JOIN users u ON u.id=n.owner_id
            JOIN subscriptions s ON s.owner_id=n.owner_id AND s.expires_at=n.expires_at
            WHERE n.status='PENDING' AND n.next_attempt_at<=now() AND u.active
                AND NOT u.owner_suspended AND n.attempts<5
            ORDER BY n.next_attempt_at LIMIT 1 FOR UPDATE OF n SKIP LOCKED
            """,
            (rs, row) ->
                new Notice(
                    rs.getObject(1, UUID.class),
                    rs.getObject(2, OffsetDateTime.class),
                    rs.getInt(3),
                    rs.getInt(4),
                    rs.getString(5),
                    rs.getString(6)));
    if (notices.isEmpty()) return false;
    Notice n = notices.getFirst();
    // A renewal and a notice share the owner's lock. Recheck after waiting for a payment.
    jdbc.queryForObject("SELECT id FROM users WHERE id=? FOR UPDATE", UUID.class, n.owner());
    Boolean stillDue =
        jdbc.queryForObject(
            """
            SELECT EXISTS (SELECT 1 FROM subscriptions s JOIN users u ON u.id=s.owner_id
                WHERE s.owner_id=? AND s.expires_at=? AND s.plan<>'FREE' AND u.active AND NOT u.owner_suspended)
            """,
            Boolean.class,
            n.owner(),
            n.expiry());
    if (!Boolean.TRUE.equals(stillDue)) {
      jdbc.update(
          "UPDATE renewal_notices SET status='SUPERSEDED' WHERE owner_id=? AND expires_at=? AND milestone=?",
          n.owner(),
          n.expiry(),
          n.milestone());
      return true;
    }
    boolean sent = mailer.send(n.owner(), n.email(), n.plan(), n.expiry(), n.milestone());
    jdbc.update(
        """
        UPDATE renewal_notices SET status=?, attempts=attempts+1,
            sent_at=CASE WHEN ? THEN now() ELSE NULL END,
            next_attempt_at=now()+interval '30 minutes'
        WHERE owner_id=? AND expires_at=? AND milestone=?
        """,
        sent ? "SENT" : "PENDING",
        sent,
        n.owner(),
        n.expiry(),
        n.milestone());
    return true;
  }

  private record Notice(
      UUID owner, OffsetDateTime expiry, int milestone, int attempts, String email, String plan) {}
}
