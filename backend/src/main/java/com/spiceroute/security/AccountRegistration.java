package com.spiceroute.security;

import com.spiceroute.common.RateLimiter;
import com.spiceroute.subscription.Plan;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AccountRegistration {
  private static final Duration LINK_LIFETIME = Duration.ofHours(24);
  private final UserRepository users;
  private final AuthService auth;
  private final AccountMailer mailer;
  private final JdbcTemplate jdbc;
  private final RateLimiter rateLimiter;
  private final SecureRandom random = new SecureRandom();

  AccountRegistration(
      UserRepository users,
      AuthService auth,
      AccountMailer mailer,
      JdbcTemplate jdbc,
      RateLimiter rateLimiter) {
    this.users = users;
    this.auth = auth;
    this.mailer = mailer;
    this.jdbc = jdbc;
    this.rateLimiter = rateLimiter;
  }

  record Request(String email, Plan plan) {}

  record Confirmation(String token, String name, String password) {}

  record Completed(AuthService.Session session, Plan plan) {}

  private record Pending(String email, Plan plan) {}

  static String validateEmail(String input) {
    if (input == null || input.length() > 254) throw invalidEmail();
    String email = AuthService.normalizeEmail(input);
    if (!email.matches("[^@\\s,;<>]+@[^@\\s,;<>]+\\.[^@\\s,;<>]+")) throw invalidEmail();
    return email;
  }

  boolean sendLink(String email, Plan plan) {
    if (users.existsByEmail(email)) throw alreadyRegistered();
    rateLimiter.enforce("register-email", email, 4, Duration.ofHours(1));
    if (!mailer.configured() || (mailer.usesLocalInbox() && !mailer.inboxReady()))
      throw unavailable();
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    jdbc.update(
        "insert into registration_links (token_hash, email, plan, expires_at) values (?, ?, ?, ?)",
        AuthService.hash(token),
        email,
        plan == null ? null : plan.name(),
        Timestamp.from(Instant.now().plus(LINK_LIFETIME)));
    if (!mailer.sendRegistration(email, token)) throw unavailable();
    return mailer.usesLocalInbox();
  }

  @Transactional
  public Completed complete(Confirmation entry) {
    if (entry.token() == null || !entry.token().matches("[A-Za-z0-9_-]{43}")) throw invalidLink();
    // Consume the link and create the owner in one transaction so a failed submission can be
    // retried.
    Pending pending =
        jdbc
            .query(
                """
                delete from registration_links where token_hash = ? and expires_at > ? returning email, plan
                """,
                (row, index) -> {
                  String plan = row.getString("plan");
                  return new Pending(
                      row.getString("email"), plan == null ? null : Plan.valueOf(plan));
                },
                AuthService.hash(entry.token()),
                Timestamp.from(Instant.now()))
            .stream()
            .findFirst()
            .orElseThrow(AccountRegistration::invalidLink);
    var credentials = new AuthService.Credentials(pending.email(), entry.password(), entry.name());
    try {
      auth.createUser(credentials, "OWNER");
    } catch (DataIntegrityViolationException concurrentRegistration) {
      throw alreadyRegistered();
    }
    return new Completed(auth.login(credentials), pending.plan());
  }

  public void deleteExpired(Instant now) {
    jdbc.update("delete from registration_links where expires_at <= ?", Timestamp.from(now));
  }

  private static IllegalArgumentException invalidEmail() {
    return new IllegalArgumentException("Enter a valid email address");
  }

  private static ResponseStatusException invalidLink() {
    return new ResponseStatusException(
        HttpStatus.GONE, "This confirmation link has expired or already been used.");
  }

  private static ResponseStatusException alreadyRegistered() {
    return new ResponseStatusException(
        HttpStatus.CONFLICT, "This email is already registered. Please sign in.");
  }

  private static ResponseStatusException unavailable() {
    return new ResponseStatusException(
        HttpStatus.SERVICE_UNAVAILABLE,
        "We couldn’t send a confirmation link right now. Please try again.");
  }
}
