package com.spiceroute.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {

  public record Actor(UUID id, String role, String name) {}

  public record Credentials(String email, String password, String name) {}

  public record Session(String token, String role, String name) {}

  private final UserRepository users;
  private final SessionRepository sessions;
  private final BCryptPasswordEncoder passwordEncoder;
  private final PasswordResetTokens resetTokens;
  private final String dummyPasswordHash;
  private final SecureRandom random = new SecureRandom();

  public AuthService(
      UserRepository users,
      SessionRepository sessions,
      BCryptPasswordEncoder passwordEncoder,
      PasswordResetTokens resetTokens) {
    this.users = users;
    this.sessions = sessions;
    this.passwordEncoder = passwordEncoder;
    this.resetTokens = resetTokens;
    this.dummyPasswordHash = passwordEncoder.encode(UUID.randomUUID().toString());
  }

  public static String hash(String value) {
    try {
      byte[] digest =
          MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(digest);
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 is unavailable", exception);
    }
  }

  @Transactional
  public UUID createUser(Credentials credentials, String role) {
    validateCredentials(credentials);
    String email = normalizeEmail(credentials.email());
    if (users.existsByEmail(email)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with that email exists");
    }
    UserAccount user =
        new UserAccount(
            UUID.randomUUID(),
            credentials.name().trim(),
            email,
            passwordEncoder.encode(credentials.password()),
            role);
    return users.saveAndFlush(user).getId();
  }

  private void validateCredentials(Credentials credentials) {
    if (credentials == null
        || credentials.name() == null
        || credentials.name().isBlank()
        || credentials.name().length() > 120
        || credentials.email() == null
        || credentials.email().length() > 254
        || !normalizeEmail(credentials.email()).matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")
        || !validPassword(credentials.password())) {
      throw new IllegalArgumentException("Enter a valid name, email and password (8–72 bytes)");
    }
  }

  private boolean validPassword(String password) {
    return password != null
        && password.length() >= 8
        && password.getBytes(StandardCharsets.UTF_8).length <= 72;
  }

  static String normalizeEmail(String email) {
    return email.trim().toLowerCase(Locale.ROOT);
  }

  @Transactional
  public Session login(Credentials credentials) {
    return authenticate(credentials, "OWNER", "MANAGER");
  }

  @Transactional
  public Session loginAdmin(Credentials credentials) {
    return authenticate(credentials, "ADMIN");
  }

  @Transactional
  public Session loginWaiter(Credentials credentials) {
    return authenticate(credentials, "WAITER");
  }

  private Session authenticate(Credentials credentials, String... allowedRoles) {
    if (credentials == null
        || credentials.email() == null
        || !validPassword(credentials.password())) {
      throw invalidCredentials();
    }
    String email = normalizeEmail(credentials.email());
    var account =
        email.length() <= 254
            ? users.lockActiveByEmail(email)
            : java.util.Optional.<UserAccount>empty();
    UserAccount user = account.orElse(null);
    // Run the same expensive password check for unknown addresses to make account probing harder.
    String hashToCheck = user == null ? dummyPasswordHash : user.getPasswordHash();
    boolean passwordMatches = passwordEncoder.matches(credentials.password(), hashToCheck);
    if (user == null || user.isOwnerSuspended() || !passwordMatches) {
      throw invalidCredentials();
    }
    // Enforce the sign-in boundary before issuing a session token.
    if (!java.util.Arrays.asList(allowedRoles).contains(user.getRole())) {
      throw invalidCredentials();
    }
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    sessions.save(new UserSession(hash(token), user, Instant.now().plus(12, ChronoUnit.HOURS)));
    return new Session(token, user.getRole(), user.getName());
  }

  @Transactional(readOnly = true)
  public Actor require(String header) {
    if (header == null || !header.startsWith("Bearer ") || header.length() > 200) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue");
    }
    UserAccount user =
        sessions
            .findActiveUser(hash(header.substring(7)), Instant.now())
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Session expired"));
    return new Actor(user.getId(), user.getRole(), user.getName());
  }

  @Transactional
  public void logout(String header) {
    require(header);
    sessions.deleteById(hash(header.substring(7)));
  }

  @Transactional
  public void revokeSessions(UUID userId) {
    sessions.revokeAll(userId);
  }

  @Transactional
  public void updateProfile(Actor actor, String name) {
    if (name == null || name.isBlank() || name.strip().length() > 120) {
      throw new IllegalArgumentException("Enter a name up to 120 characters");
    }
    users.findById(actor.id()).orElseThrow(this::invalidCredentials).rename(name.strip());
  }

  @Transactional
  public void changePassword(Actor actor, String current, String replacement) {
    UserAccount user = users.lockById(actor.id()).orElseThrow(this::invalidCredentials);
    if (!user.isActive()
        || user.isOwnerSuspended()
        || !validPassword(current)
        || !passwordEncoder.matches(current, user.getPasswordHash())) {
      throw new IllegalArgumentException("Current password is incorrect");
    }
    replacePassword(user, replacement);
  }

  @Transactional
  public void resetPassword(String token, String replacement) {
    if (!validPassword(replacement))
      throw new IllegalArgumentException("Use a password of 8–72 bytes");
    if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) throw invalidResetLink();
    String hash = hash(token);
    UUID userId = resetTokens.findUser(hash, Instant.now()).orElseThrow(this::invalidResetLink);
    // Share the account lock with sign-in and password changes so old sessions cannot survive a
    // reset.
    UserAccount user =
        users
            .lockById(userId)
            .filter(AuthService::canRecoverPassword)
            .orElseThrow(this::invalidResetLink);
    if (!resetTokens.consume(hash, userId, Instant.now())) throw invalidResetLink();
    replacePassword(user, replacement);
  }

  static boolean canRecoverPassword(UserAccount user) {
    return user.isActive()
        && !user.isOwnerSuspended()
        && ("OWNER".equals(user.getRole()) || "MANAGER".equals(user.getRole()));
  }

  private void replacePassword(UserAccount user, String replacement) {
    if (!validPassword(replacement))
      throw new IllegalArgumentException("Use a password of 8–72 bytes");
    user.setPasswordHash(passwordEncoder.encode(replacement));
    resetTokens.revokeAll(user.getId());
    sessions.revokeAll(user.getId());
  }

  private ResponseStatusException invalidResetLink() {
    return new ResponseStatusException(
        HttpStatus.GONE, "This reset link is invalid or has expired. Request a new one.");
  }

  private ResponseStatusException invalidCredentials() {
    return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
  }
}
