package com.spiceroute.orders;

import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/analytics/branches/{branch}")
public class ServiceInsightsController {
  private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");
  private final JdbcTemplate db;
  private final AccessService access;

  public ServiceInsightsController(JdbcTemplate db, AccessService access) {
    this.db = db;
    this.access = access;
  }

  @GetMapping("/shift-replay")
  Object replay(
      @AuthenticationPrincipal AuthService.Actor actor,
      @PathVariable UUID branch,
      @RequestParam(required = false) LocalDate date) {
    access.branch(actor, branch);
    LocalDate day = date == null ? LocalDate.now(DHAKA) : date;
    OffsetDateTime start = start(day);
    OffsetDateTime end = start(day.plusDays(1));
    var rows =
        db.queryForList(
            """
            SELECT o.id,o.order_token,o.status,o.source,t.label AS table_label,o.created_at,
                   a.accepted_at,o.preparing_at,o.ready_at,o.served_at,a.cancelled_at
            FROM restaurant_orders o LEFT JOIN restaurant_tables t ON t.id=o.table_id
            LEFT JOIN LATERAL (
                SELECT min(created_at) FILTER (WHERE to_status='ACCEPTED') accepted_at,
                       min(created_at) FILTER (WHERE to_status='CANCELLED') cancelled_at
                FROM order_audit_events WHERE order_id=o.id
            ) a ON true
            WHERE o.branch_id=? AND o.created_at>=? AND o.created_at<?
            ORDER BY o.created_at,o.id
            """,
            branch,
            start,
            end);
    return Map.of("date", day, "start", start, "end", end, "tickets", rows);
  }

  @GetMapping("/dish-performance")
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  Object dish(
      @AuthenticationPrincipal AuthService.Actor actor,
      @PathVariable UUID branch,
      @RequestParam LocalDate from,
      @RequestParam LocalDate to,
      @RequestParam(required = false) UUID item) {
    access.branch(actor, branch);
    if (from.isAfter(to) || from.plusDays(90).isBefore(to)) {
      throw new IllegalArgumentException("Choose a date range of up to 91 days.");
    }
    var start = start(from);
    var end = start(to.plusDays(1));
    if (item == null) {
      return db.queryForList(
          """
          SELECT m.id,m.name,m.category,m.active
          FROM menu_items m JOIN branches b ON b.restaurant_id=m.restaurant_id
          WHERE b.id=? ORDER BY m.name,m.id
          """,
          branch);
    }
    var dish =
        db.queryForList(
            """
            SELECT m.id,m.name,m.category,m.active
            FROM menu_items m JOIN branches b ON b.restaurant_id=m.restaurant_id WHERE b.id=? AND m.id=?
            """,
            branch,
            item);
    if (dish.isEmpty())
      throw new org.springframework.web.server.ResponseStatusException(
          org.springframework.http.HttpStatus.NOT_FOUND, "Dish not found");
    var stats =
        db.queryForMap(
            """
            WITH tickets AS (
                SELECT o.id,o.created_at,o.preparing_at,o.ready_at,sum(i.quantity) units
                FROM restaurant_orders o JOIN order_items i ON i.order_id=o.id
                WHERE o.branch_id=? AND o.status='SERVED' AND o.served_at>=? AND o.served_at<?
                  AND i.menu_item_id=? AND i.voided_at IS NULL
                GROUP BY o.id
            )
            SELECT coalesce(sum(units),0) AS portions,count(*) AS orders,
                   round(avg(extract(epoch FROM ready_at-preparing_at)/60)
                         FILTER (WHERE ready_at>=preparing_at),1) AS prep_minutes,
                   count(*) FILTER (WHERE ready_at>=preparing_at) AS timed_orders
            FROM tickets
            """,
            branch,
            start,
            end,
            item);
    var dayparts =
        db.queryForList(
            """
            WITH orders AS (
                SELECT o.id,o.preparing_at,o.ready_at,sum(i.quantity) units,
                    extract(hour FROM o.created_at AT TIME ZONE 'Asia/Dhaka') AS ticket_hour
                FROM restaurant_orders o JOIN order_items i ON i.order_id=o.id
                WHERE o.branch_id=? AND o.status='SERVED' AND o.served_at>=? AND o.served_at<?
                  AND i.menu_item_id=? AND i.voided_at IS NULL
                GROUP BY o.id
            ), periods AS (
                SELECT *,CASE WHEN ticket_hour<11 THEN 1 WHEN ticket_hour<15 THEN 2
                              WHEN ticket_hour<18 THEN 3 ELSE 4 END AS service_period
                FROM orders
            )
            SELECT service_period AS period,sum(units) AS portions,
                   round(avg(extract(epoch FROM ready_at-preparing_at)/60)
                       FILTER (WHERE ready_at>=preparing_at),1) AS prep_minutes
            FROM periods GROUP BY service_period ORDER BY service_period
            """,
            branch,
            start,
            end,
            item);
    List<Map<String, Object>> pairings =
        db.queryForList(
            """
            WITH orders AS (
                SELECT DISTINCT o.id FROM restaurant_orders o JOIN order_items i ON i.order_id=o.id
                WHERE o.branch_id=? AND o.status='SERVED' AND o.served_at>=? AND o.served_at<?
                  AND i.menu_item_id=? AND i.voided_at IS NULL
            )
            SELECT m.id,m.name,count(DISTINCT i.order_id) AS orders
            FROM orders o JOIN order_items i ON i.order_id=o.id JOIN menu_items m ON m.id=i.menu_item_id
            WHERE i.voided_at IS NULL AND m.id<>?
            GROUP BY m.id,m.name ORDER BY orders DESC,m.name,m.id LIMIT 5
            """,
            branch,
            start,
            end,
            item,
            item);
    var reviews =
        db.queryForList(
            """
            SELECT f.dish_rating AS rating,f.dish_comment AS comment,f.created_at
            FROM feedback f JOIN order_items i ON i.id=f.dish_order_item_id
            JOIN restaurant_orders o ON o.id=i.order_id AND o.id=f.order_id
            WHERE o.branch_id=? AND i.menu_item_id=? AND f.created_at>=? AND f.created_at<?
            ORDER BY f.created_at DESC,f.id LIMIT 25
            """,
            branch,
            item,
            start,
            end);
    var reviewStats =
        db.queryForMap(
            """
            SELECT count(*) AS count,round(avg(f.dish_rating),2) AS average
            FROM feedback f JOIN order_items i ON i.id=f.dish_order_item_id
            JOIN restaurant_orders o ON o.id=i.order_id AND o.id=f.order_id
            WHERE o.branch_id=? AND i.menu_item_id=? AND f.created_at>=? AND f.created_at<?
            """,
            branch,
            item,
            start,
            end);
    return Map.of(
        "dish",
        dish.getFirst(),
        "stats",
        stats,
        "pairings",
        pairings,
        "reviews",
        reviews,
        "reviewStats",
        reviewStats,
        "dayparts",
        dayparts);
  }

  private OffsetDateTime start(LocalDate day) {
    return day.atStartOfDay(DHAKA).toOffsetDateTime();
  }
}
