package com.spiceroute.security;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class PasswordResetTokens {
  private final JdbcTemplate jdbc;

  public PasswordResetTokens(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  void save(String hash, UUID userId, Instant expiresAt) {
    jdbc.update(
        "insert into password_reset_tokens (token_hash, user_id, expires_at) values (?, ?, ?)",
        hash,
        userId,
        Timestamp.from(expiresAt));
  }

  Optional<UUID> findUser(String hash, Instant now) {
    return jdbc
        .query(
            "select user_id from password_reset_tokens where token_hash = ? and expires_at > ?",
            (rs, row) -> rs.getObject("user_id", UUID.class),
            hash,
            Timestamp.from(now))
        .stream()
        .findFirst();
  }

  boolean consume(String hash, UUID userId, Instant now) {
    return jdbc.update(
            "delete from password_reset_tokens where token_hash = ? and user_id = ? and expires_at > ?",
            hash,
            userId,
            Timestamp.from(now))
        == 1;
  }

  void revokeAll(UUID userId) {
    jdbc.update("delete from password_reset_tokens where user_id = ?", userId);
  }

  public void deleteExpired(Instant now) {
    jdbc.update("delete from password_reset_tokens where expires_at <= ?", Timestamp.from(now));
  }
}
