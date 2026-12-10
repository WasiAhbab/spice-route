package com.spiceroute.feedback;

import com.spiceroute.security.AuthService;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FeedbackPageService {
  private static final int SIZE = 15;
  private static final ZoneId ZONE = ZoneId.of("Asia/Dhaka");
  private final NamedParameterJdbcTemplate jdbc;

  private final com.spiceroute.subscription.EntitlementService limits;

  public FeedbackPageService(
      NamedParameterJdbcTemplate jdbc, com.spiceroute.subscription.EntitlementService limits) {
    this.jdbc = jdbc;
    this.limits = limits;
  }

  public record Entry(
      UUID id,
      int rating,
      String comment,
      String customer_name,
      String phone,
      String language,
      java.time.Instant created_at,
      String table_label,
      String review_status,
      String internal_note,
      long version,
      UUID branch_id,
      String branch_name,
      String restaurant_name,
      @com.fasterxml.jackson.annotation.JsonProperty("food_rating") Integer foodRating,
      @com.fasterxml.jackson.annotation.JsonProperty("environment_rating")
          Integer environmentRating,
      @com.fasterxml.jackson.annotation.JsonProperty("staff_rating") Integer staffRating,
      @com.fasterxml.jackson.annotation.JsonProperty("overall_rating") Integer overallRating,
      @com.fasterxml.jackson.annotation.JsonProperty("waiter_rating") Integer waiterRating,
      @com.fasterxml.jackson.annotation.JsonProperty("waiter_name") String waiterName) {}

  public record Page(
      List<Entry> content, int page, int size, long totalElements, long totalPages) {}

  public record Filter(
      UUID restaurant,
      UUID branch,
      LocalDate from,
      LocalDate to,
      Integer rating,
      UUID table,
      String status,
      String search,
      Boolean attention) {}

  private record Query(String where, MapSqlParameterSource args) {}

  private Query scope(AuthService.Actor actor, Filter f) {
    if (!Set.of("OWNER", "MANAGER").contains(actor.role())) {
      throw new org.springframework.web.server.ResponseStatusException(
          org.springframework.http.HttpStatus.FORBIDDEN, "Access denied");
    }
    if (f.from() != null && f.to() != null && f.from().isAfter(f.to()))
      throw new IllegalArgumentException("From date must not be after To date");
    if (f.rating() != null && (f.rating() < 1 || f.rating() > 5))
      throw new IllegalArgumentException("Invalid rating");
    if (f.status() != null
        && !Set.of("NEW", "IN_REVIEW", "IN_PROGRESS", "RESOLVED").contains(f.status()))
      throw new IllegalArgumentException("Invalid review status");

    // Scope by authenticated identity, even without a restaurant filter.
    StringBuilder sql =
        new StringBuilder(
            """
            FROM feedback f LEFT JOIN restaurant_tables t ON t.id=f.table_id
            LEFT JOIN restaurant_orders o ON o.id=f.order_id
            LEFT JOIN users w ON w.id=f.waiter_user_id
            JOIN branches b ON b.id=coalesce(t.branch_id,o.branch_id) JOIN restaurants r ON r.id=b.restaurant_id
            JOIN usable_branches eligible ON eligible.id=b.id
            WHERE (t.id IS NULL OR EXISTS (SELECT 1 FROM usable_tables q WHERE q.id=t.id)) AND r.active AND NOT r.archived AND NOT b.archived AND
            """);
    sql.append(
        "OWNER".equals(actor.role())
            ? " r.owner_id=:actor "
            : " EXISTS (SELECT 1 FROM branch_assignments a WHERE a.branch_id=b.id AND a.user_id=:actor) ");
    var args = new MapSqlParameterSource("actor", actor.id());
    add(sql, args, "r.id", "restaurant", f.restaurant());
    add(sql, args, "b.id", "branch", f.branch());
    add(sql, args, "t.id", "table", f.table());
    add(sql, args, "f.rating", "rating", f.rating());
    add(sql, args, "f.review_status", "status", f.status());
    if (Boolean.TRUE.equals(f.attention())) {
      if (!"OWNER".equals(actor.role())
          || limits.plan(actor.id()) == com.spiceroute.subscription.Plan.FREE)
        throw new org.springframework.web.server.ResponseStatusException(
            org.springframework.http.HttpStatus.FORBIDDEN,
            "The complaint inbox requires Pro or Enterprise");
      sql.append(" AND f.rating <= 2 AND f.review_status <> 'RESOLVED' ");
    }
    if (f.from() != null) {
      sql.append(" AND f.created_at >= :from ");
      args.addValue("from", f.from().atStartOfDay(ZONE).toOffsetDateTime());
    }
    if (f.to() != null) {
      sql.append(" AND f.created_at < :to ");
      args.addValue("to", f.to().plusDays(1).atStartOfDay(ZONE).toOffsetDateTime());
    }
    if (f.search() != null && !f.search().isBlank()) {
      String search = f.search().strip();
      if (search.length() > 120) throw new IllegalArgumentException("Search is too long");
      sql.append(
          " AND strpos(lower(concat_ws(' ', f.comment, f.customer_name, f.phone, t.label, b.name, r.name)), lower(:search)) > 0 ");
      args.addValue("search", search);
    }
    return new Query(sql.toString(), args);
  }

  private void add(
      StringBuilder sql, MapSqlParameterSource args, String column, String key, Object value) {
    if (value != null) {
      sql.append(" AND ").append(column).append(" = :").append(key);
      args.addValue(key, value);
    }
  }

  @Transactional(
      readOnly = true,
      isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public Page page(AuthService.Actor actor, Filter filter, int page) {
    if (page < 0) throw new IllegalArgumentException("Invalid page");
    Query q = scope(actor, filter);
    long total = jdbc.queryForObject("SELECT count(*) " + q.where(), q.args(), Long.class);
    long pages = (total + SIZE - 1) / SIZE;
    int actual = (int) Math.min(page, Math.max(0, pages - 1));
    q.args().addValue("offset", (long) actual * SIZE);
    var rows =
        jdbc.query(
            "SELECT f.*, COALESCE(t.label, 'Staff order') AS table_label, b.id AS branch_id, b.name AS branch_name, r.name AS restaurant_name, w.name AS waiter_name "
                + q.where()
                + " ORDER BY f.created_at DESC, f.id LIMIT 15 OFFSET :offset",
            q.args(),
            this::entry);
    return new Page(rows, actual, SIZE, total, pages);
  }

  private Entry entry(ResultSet rs, int row) throws SQLException {
    return new Entry(
        rs.getObject("id", UUID.class),
        rs.getInt("rating"),
        rs.getString("comment"),
        rs.getString("customer_name"),
        rs.getString("phone"),
        rs.getString("language"),
        rs.getObject("created_at", OffsetDateTime.class).toInstant(),
        rs.getString("table_label"),
        rs.getString("review_status"),
        rs.getString("internal_note"),
        rs.getLong("version"),
        rs.getObject("branch_id", UUID.class),
        rs.getString("branch_name"),
        rs.getString("restaurant_name"),
        (Integer) rs.getObject("food_rating"),
        (Integer) rs.getObject("environment_rating"),
        (Integer) rs.getObject("staff_rating"),
        (Integer) rs.getObject("overall_rating"),
        (Integer) rs.getObject("waiter_rating"),
        rs.getString("waiter_name"));
  }

  @Transactional(readOnly = true)
  public void csv(AuthService.Actor actor, Filter filter, java.io.Writer out)
      throws java.io.IOException {
    Query q = scope(actor, filter);
    out.write("\ufeffDate,Restaurant,Branch,Table,Rating,Language,Comment,Review status\r\n");
    try {
      jdbc.query(
          "SELECT f.created_at,r.name,b.name,COALESCE(t.label, 'Staff order'),f.rating,f.language,f.comment,f.review_status "
              + q.where()
              + " ORDER BY f.created_at DESC,f.id",
          q.args(),
          (org.springframework.jdbc.core.RowCallbackHandler)
              rs -> {
                try {
                  for (int i = 1; i <= 8; i++) {
                    if (i > 1) out.write(',');
                    String cell = rs.getString(i);
                    if (cell == null) cell = "";
                    if (cell.stripLeading().matches("(?s)^[=+@-].*")
                        || cell.startsWith("\t")
                        || cell.startsWith("\r")
                        || cell.startsWith("\n")) cell = "'" + cell;
                    out.write("\"" + cell.replace("\"", "\"\"") + "\"");
                  }
                  out.write("\r\n");
                } catch (java.io.IOException e) {
                  throw new java.io.UncheckedIOException(e);
                }
              });
    } catch (java.io.UncheckedIOException e) {
      throw e.getCause();
    }
  }
}
