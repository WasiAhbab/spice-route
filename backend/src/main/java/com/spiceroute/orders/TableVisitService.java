package com.spiceroute.orders;

import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;
import java.security.SecureRandom;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TableVisitService {
  private final JdbcTemplate db;
  private final AccessService access;
  private final SecureRandom random = new SecureRandom();

  public TableVisitService(JdbcTemplate db, AccessService access) {
    this.db = db;
    this.access = access;
  }

  record Table(UUID id, UUID branch, UUID restaurant, UUID nextOrderKey) {}

  private record ActiveVisit(UUID id, UUID orderKey) {}

  // Opening, ordering, and closing all lock the table before changing its visit.
  Table lockPublicTable(UUID token) {
    return lockTable("t.token=?", token);
  }

  Table lockStaffTable(UUID branch, UUID table) {
    return lockTable("t.id=? AND t.branch_id=?", table, branch);
  }

  private Table lockTable(String scope, Object... args) {
    return db
        .query(
            """
            SELECT t.id,t.branch_id,b.restaurant_id,t.next_order_key FROM restaurant_tables t
            JOIN usable_tables usable ON usable.id=t.id JOIN branches b ON b.id=t.branch_id
            WHERE t.active AND
            """
                + scope
                + " FOR UPDATE OF t",
            (rs, n) ->
                new Table(
                    rs.getObject("id", UUID.class),
                    rs.getObject("branch_id", UUID.class),
                    rs.getObject("restaurant_id", UUID.class),
                    rs.getObject("next_order_key", UUID.class)),
            args)
        .stream()
        .findFirst()
        .orElseThrow(
            () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Table is unavailable"));
  }

  // Keep previously submitted six-digit requests replayable during the transition.
  UUID orderVisit(Table table, String key) {
    if (legacyCode(key)) return guestVisit(table, key);

    var active = activeVisit(table);
    UUID expected = active == null ? table.nextOrderKey() : active.orderKey();
    if (!expected.toString().equals(key)) {
      throw new ResponseStatusException(
          HttpStatus.GONE, "This visit has ended. Refresh the menu and review your order again.");
    }
    return active == null ? startVisit(table, null) : active.id();
  }

  private boolean legacyCode(String code) {
    return code != null && code.matches("[0-9]{6}");
  }

  UUID guestVisit(Table table, String code) {
    // A menu link is public. Only a receipt accepted by the kitchen grants check access.
    if (!legacyCode(code)) {
      return db
          .queryForList(
              """
              SELECT v.id FROM table_visits v JOIN restaurant_orders o ON o.visit_id=v.id
              WHERE v.table_id=? AND v.closed_at IS NULL AND o.public_token::text=?
                AND o.source='QR' AND o.status NOT IN ('NEW','CANCELLED')
              """,
              UUID.class,
              table.id(),
              code)
          .stream()
          .findFirst()
          .orElseThrow(() ->
              new ResponseStatusException(
                  HttpStatus.FORBIDDEN,
                  "Use a confirmed order from this visit to open the check."));
    }
    var visits =
        db.queryForList(
            "SELECT id,closed_at FROM table_visits WHERE table_id=? AND code=?", table.id(), code);
    if (!visits.isEmpty()) {
      var match = visits.getFirst();
      if (match.get("closed_at") != null) {
        throw new ResponseStatusException(
            HttpStatus.GONE, "This visit is closed. Scan the table again for a new visit.");
      }
      return (UUID) match.get("id");
    }
    throw new ResponseStatusException(
        HttpStatus.FORBIDDEN, "This visit is unavailable. Scan the table again.");
  }

  boolean matchesCode(UUID visit, String code) {
    if (code == null) return false;
    return Boolean.TRUE.equals(
        db.queryForObject(
            """
            SELECT EXISTS (SELECT 1 FROM table_visits WHERE id=? AND (code=? OR order_key::text=?))
            """,
            Boolean.class,
            visit,
            code,
            code));
  }

  void requireGuestOrdering(UUID branch) {
    var settings =
        db.queryForMap("SELECT qr_orders_paused,qr_pause_message FROM branches WHERE id=?", branch);
    if (Boolean.TRUE.equals(settings.get("qr_orders_paused"))) {
      var message = (String) settings.get("qr_pause_message");
      throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          message.isBlank() ? "QR ordering is paused. Please ask your waiter to order." : message);
    }
  }

  @Transactional(readOnly = true)
  public Map<String, Object> settings(AuthService.Actor actor, UUID branch) {
    access.branch(actor, branch);
    return db.queryForMap(
        "SELECT qr_orders_paused,qr_pause_message FROM branches WHERE id=?", branch);
  }

  @Transactional(readOnly = true)
  public Map<String, Object> guestSettings(UUID token) {
    return db
        .queryForList(
            """
            SELECT b.qr_orders_paused,b.qr_pause_message,
                   coalesce(v.order_key,t.next_order_key) AS order_key
            FROM restaurant_tables t
            JOIN usable_tables u ON u.id=t.id JOIN branches b ON b.id=t.branch_id
            LEFT JOIN table_visits v ON v.table_id=t.id AND v.closed_at IS NULL
            WHERE t.active AND t.token=?
            """,
            token)
        .stream()
        .findFirst()
        .orElseThrow(
            () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Table is unavailable"));
  }

  @Transactional
  public void setGuestOrdering(
      AuthService.Actor actor, UUID branch, boolean paused, String message) {
    if (!java.util.Set.of("OWNER", "MANAGER").contains(actor.role())) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN, "Only owners or managers can pause QR ordering");
    }
    access.branch(actor, branch);
    String note = message == null ? "" : message.strip();
    if (note.length() > 160)
      throw new IllegalArgumentException("Enter a message up to 160 characters");
    db.update(
        "UPDATE branches SET qr_orders_paused=?,qr_pause_message=? WHERE id=?",
        paused,
        paused ? note : "",
        branch);
  }

  @Transactional(
      readOnly = true,
      isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public Map<String, Object> shift(AuthService.Actor actor, UUID branch, java.time.LocalDate date) {
    if (!java.util.Set.of("OWNER", "MANAGER").contains(actor.role())) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN, "Only owners or managers can view shift totals");
    }
    access.branch(actor, branch);
    var zone = java.time.ZoneId.of("Asia/Dhaka");
    var day = date == null ? java.time.LocalDate.now(zone) : date;
    var start = day.atStartOfDay(zone).toOffsetDateTime();
    var end = day.plusDays(1).atStartOfDay(zone).toOffsetDateTime();
    var totals =
        db.queryForMap(
            """
            SELECT count(*) FILTER (WHERE status='SERVED') AS served,
                   count(*) FILTER (WHERE status='CANCELLED') AS cancelled,
                   count(*) FILTER (WHERE status NOT IN ('SERVED','CANCELLED')) AS in_progress,
                   coalesce(sum(subtotal) FILTER (WHERE status='SERVED'),0) AS served_total
            FROM restaurant_orders WHERE branch_id=? AND created_at>=? AND created_at<?
            """,
            branch,
            start,
            end);
    var checks =
        db.queryForList(
            """
            SELECT v.id,t.label,v.closed_at,coalesce(o.total,0) AS total
            FROM table_visits v JOIN restaurant_tables t ON t.id=v.table_id
            LEFT JOIN LATERAL (SELECT sum(subtotal) AS total FROM restaurant_orders
                              WHERE visit_id=v.id AND status<>'CANCELLED') o ON true
            WHERE v.branch_id=? AND v.closed_at>=? AND v.closed_at<? ORDER BY v.closed_at DESC,v.id
            """,
            branch,
            start,
            end);
    return Map.of("date", day, "tickets", totals, "closed_checks", checks);
  }

  UUID openLocked(Table table, UUID actor) {
    var active = activeVisit(table);
    return active == null ? startVisit(table, actor) : active.id();
  }

  private ActiveVisit activeVisit(Table table) {
    return db
        .query(
            "SELECT id,order_key FROM table_visits WHERE table_id=? AND closed_at IS NULL",
            (rs, row) ->
                new ActiveVisit(
                    rs.getObject("id", UUID.class), rs.getObject("order_key", UUID.class)),
            table.id())
        .stream()
        .findFirst()
        .orElse(null);
  }

  private UUID startVisit(Table table, UUID actor) {
    // Keep the same key from menu load through the first order, even if staff open the table first.
    // Reserve each legacy code once at a table so it cannot be used for a later check.
    for (int attempt = 0; attempt < 20; attempt++) {
      UUID id = UUID.randomUUID();
      String code = String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
      if (db.update(
              """
              INSERT INTO table_visits (id,table_id,branch_id,code,opened_by,order_key) VALUES (?,?,?,?,?,?)
              ON CONFLICT (table_id,code) DO NOTHING
              """,
              id,
              table.id(),
              table.branch(),
              code,
              actor,
              table.nextOrderKey())
          == 1) {
        db.update(
            "UPDATE restaurant_tables SET next_order_key=gen_random_uuid() WHERE id=?", table.id());
        return id;
      }
    }
    throw new ResponseStatusException(
        HttpStatus.SERVICE_UNAVAILABLE, "Could not open the table. Try again.");
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> list(AuthService.Actor actor, UUID branch) {
    access.branch(actor, branch);
    return db.queryForList(
        """
        SELECT t.id,t.label,v.id AS visit_id,v.opened_at,v.bill_requested_at,v.service_requested_at,
               (t.active AND usable.id IS NOT NULL) AS qr_available,
               coalesce(o.total,0) AS total,coalesce(o.open_tickets,0) AS open_tickets,recent.id AS closed_split_id
        FROM restaurant_tables t LEFT JOIN usable_tables usable ON usable.id=t.id
        LEFT JOIN table_visits v ON v.table_id=t.id AND v.closed_at IS NULL
        LEFT JOIN LATERAL (
            SELECT sum(subtotal) FILTER (WHERE status<>'CANCELLED') AS total,
                   count(*) FILTER (WHERE status NOT IN ('CANCELLED','SERVED')) AS open_tickets
            FROM restaurant_orders WHERE visit_id=v.id
        ) o ON true
        LEFT JOIN LATERAL (
            SELECT closed.id FROM table_visits closed JOIN check_splits s ON s.visit_id=closed.id
            WHERE closed.table_id=t.id AND closed.closed_at>=now()-interval '24 hours'
            ORDER BY closed.closed_at DESC,closed.id LIMIT 1
        ) recent ON true
        WHERE t.branch_id=? AND ((t.active AND usable.id IS NOT NULL) OR v.id IS NOT NULL)
        ORDER BY t.label,t.id
        """,
        branch);
  }

  @Transactional
  public Map<String, Object> open(AuthService.Actor actor, UUID branch, UUID tableId) {
    access.branch(actor, branch);
    UUID visit = openLocked(lockStaffTable(branch, tableId), actor.id());
    return db.queryForMap("SELECT id,code,opened_at FROM table_visits WHERE id=?", visit);
  }

  @Transactional
  public void update(AuthService.Actor actor, UUID branch, UUID table, UUID visit, String action) {
    access.branch(actor, branch);
    if (db.queryForList(
            "SELECT id FROM restaurant_tables WHERE id=? AND branch_id=? FOR UPDATE",
            UUID.class,
            table,
            branch)
        .isEmpty()) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Table is unavailable");
    }
    if (!Boolean.TRUE.equals(
        db.queryForObject(
            """
            SELECT EXISTS (SELECT 1 FROM table_visits WHERE id=? AND table_id=? AND closed_at IS NULL)
            """,
            Boolean.class,
            visit,
            table))) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This table visit is already closed. Refresh the floor.");
    }
    switch (action) {
      case "acknowledge" ->
          db.update(
              """
              UPDATE table_visits SET bill_requested_at=NULL,service_requested_at=NULL WHERE id=?
              """,
              visit);
      case "close" -> {
        if (Boolean.TRUE.equals(
            db.queryForObject(
                """
                SELECT EXISTS (SELECT 1 FROM restaurant_orders WHERE visit_id=? AND status NOT IN ('SERVED','CANCELLED'))
                """,
                Boolean.class,
                visit))) {
          throw new ResponseStatusException(
              HttpStatus.CONFLICT, "Serve or cancel every ticket before closing the check.");
        }
        db.update(
            "UPDATE table_visits SET closed_at=now(),closed_by=? WHERE id=?", actor.id(), visit);
      }
      default -> throw new IllegalArgumentException("Choose a valid table action");
    }
  }

  @Transactional(readOnly = true)
  public Map<String, Object> staffCheck(AuthService.Actor actor, UUID branch, UUID visit) {
    access.branch(actor, branch);
    if (!Boolean.TRUE.equals(
        db.queryForObject(
            "SELECT EXISTS (SELECT 1 FROM table_visits WHERE id=? AND branch_id=?)",
            Boolean.class,
            visit,
            branch))) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Check not found");
    }
    return check(visit);
  }

  @Transactional
  public Map<String, Object> guestCheck(UUID token, String code, String action) {
    UUID visit = guestVisit(lockPublicTable(token), code);
    switch (action) {
      case "view" -> {}
      case "bill" ->
          db.update(
              """
              UPDATE table_visits SET bill_requested_at=coalesce(bill_requested_at,now()) WHERE id=?
              """,
              visit);
      case "service" ->
          db.update(
              """
              UPDATE table_visits SET service_requested_at=coalesce(service_requested_at,now()) WHERE id=?
              """,
              visit);
      default -> throw new IllegalArgumentException("Choose a valid table request");
    }
    return check(visit);
  }

  private Map<String, Object> check(UUID visit) {
    var header =
        db.queryForMap(
            """
            SELECT t.label,b.name AS branch,r.name AS restaurant,v.opened_at,v.closed_at,
                   v.bill_requested_at IS NOT NULL AS bill_requested,
                   v.service_requested_at IS NOT NULL AS service_requested,
                   coalesce((SELECT sum(o.subtotal) FROM restaurant_orders o
                             WHERE o.visit_id=v.id AND o.status<>'CANCELLED'),0) AS total
            FROM table_visits v JOIN restaurant_tables t ON t.id=v.table_id
            JOIN branches b ON b.id=v.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE v.id=?
            """,
            visit);
    var lines =
        db.query(
            """
            SELECT i.item_name AS name,i.unit_price AS price,i.modifiers,sum(i.quantity) AS quantity
            FROM restaurant_orders o JOIN order_items i ON i.order_id=o.id
            WHERE o.visit_id=? AND o.status<>'CANCELLED' AND i.voided_at IS NULL
            GROUP BY i.item_name,i.unit_price,i.modifiers ORDER BY i.item_name,i.unit_price,i.modifiers
            """,
            OrderRows.JSON_COLUMNS,
            visit);
    var result = new java.util.LinkedHashMap<String, Object>(header);
    result.put("items", lines);
    return result;
  }
}
