package com.spiceroute.orders;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
class OrderTiming {
  private static final int DEFAULT_HANDOFF_SECONDS = 180;
  private final JdbcTemplate db;

  OrderTiming(JdbcTemplate db) {
    this.db = db;
  }

  record Estimate(Instant server_time, Instant earliest_at, Instant latest_at, Instant served_at) {}

  Estimate estimate(Map<String, Object> order) {
    Instant now = Instant.now();
    String status = (String) order.get("status");
    if ("SERVED".equals(status)) return new Estimate(now, null, null, instant(order, "served_at"));
    if ("CANCELLED".equals(status)) return null;

    Instant staffEstimate = instant(order, "service_estimate_at");
    if (staffEstimate != null) return window(now, staffEstimate, 2, 3);

    UUID branch = (UUID) order.get("branch_id");
    Instant placed = instant(order, "created_at");
    int handoff = handoffSeconds(branch);
    if ("READY".equals(status)) {
      Instant ready = instant(order, "ready_at");
      return window(now, (ready == null ? placed : ready).plusSeconds(handoff), 1, 2);
    }

    UUID id = (UUID) order.get("id");
    int prep =
        db.queryForObject(
            """
            SELECT coalesce(max(prep_minutes + least(12, (quantity - 1) * 2)), 15)
            FROM order_items WHERE order_id=? AND voided_at IS NULL
            """,
            Integer.class,
            id);
    if ("PREPARING".equals(status)) {
      Instant started = instant(order, "preparing_at");
      return window(
          now, (started == null ? placed : started).plusSeconds(prep * 60L + handoff), 2, 4);
    }
    int ahead =
        db.queryForObject(
            """
            SELECT count(*) FROM (
                SELECT 1 FROM restaurant_orders
                WHERE branch_id=? AND status IN ('NEW','ACCEPTED','PREPARING')
                  AND (created_at,id) < (?,?) AND created_at >= now() - interval '2 hours'
                LIMIT 10
            ) queued
            """,
            Integer.class,
            branch,
            Timestamp.from(placed),
            id);
    return window(now, placed.plusSeconds((prep + ahead * 2L) * 60 + handoff), 2, 5);
  }

  private int handoffSeconds(UUID branch) {
    var seconds =
        db.queryForObject(
            """
            SELECT CASE WHEN count(*) >= 5 THEN percentile_disc(0.5) WITHIN GROUP (ORDER BY duration) END
            FROM (
                SELECT extract(epoch FROM served_at-ready_at)::integer AS duration
                FROM restaurant_orders
                WHERE branch_id=? AND status='SERVED' AND served_at >= now() - interval '14 days'
                  AND ready_at IS NOT NULL AND served_at-ready_at BETWEEN interval '30 seconds' AND interval '45 minutes'
                ORDER BY served_at DESC LIMIT 30
            ) recent
            """,
            Integer.class,
            branch);
    return seconds == null ? DEFAULT_HANDOFF_SECONDS : Math.clamp(seconds, 60, 900);
  }

  private Estimate window(Instant now, Instant target, int before, int after) {
    return new Estimate(
        now, target.minusSeconds(before * 60L), target.plusSeconds(after * 60L), null);
  }

  private Instant instant(Map<String, Object> order, String field) {
    Timestamp time = (Timestamp) order.get(field);
    return time == null ? null : time.toInstant();
  }
}
