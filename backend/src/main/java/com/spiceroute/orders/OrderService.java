package com.spiceroute.orders;

import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OrderService {
  public record RequestedItem(UUID itemId, int quantity, List<UUID> optionIds, String note) {
    public RequestedItem(UUID itemId, int quantity) {
      this(itemId, quantity, null, null);
    }
  }

  public record CreateOrder(
      List<RequestedItem> items,
      String note,
      UUID tableId,
      String visitCode,
      BigDecimal expectedTotal) {
    public CreateOrder(List<RequestedItem> items, String note, UUID tableId) {
      this(items, note, tableId, null, null);
    }

    public CreateOrder(List<RequestedItem> items, String note) {
      this(items, note, null);
    }
  }

  private record Placement(
      UUID restaurant, UUID branch, TableVisitService.Table table, UUID actor, UUID waiter) {
    boolean guest() {
      return actor == null;
    }

    UUID tableId() {
      return table == null ? null : table.id();
    }
  }

  private record Existing(
      UUID id, UUID table, UUID visit, UUID actor, UUID waiter, String source, String hash) {}

  private record ServiceTicket(UUID branch, String status, UUID waiter) {}

  private final JdbcTemplate db;
  private final AccessService access;
  private final OrderTickets tickets;
  private final TableVisitService visits;
  private final OrderPricing pricing;
  private final MenuModifiers json;

  public OrderService(
      JdbcTemplate db,
      AccessService access,
      OrderTickets tickets,
      TableVisitService visits,
      OrderPricing pricing,
      MenuModifiers json) {
    this.db = db;
    this.access = access;
    this.tickets = tickets;
    this.visits = visits;
    this.pricing = pricing;
    this.json = json;
  }

  @Transactional
  public Map<String, Object> placeFromQr(UUID tableToken, String key, CreateOrder request) {
    var table = visits.lockPublicTable(tableToken);
    var placement = new Placement(table.restaurant(), table.branch(), table, null, null);
    return place(placement, key, request);
  }

  @Transactional
  public Map<String, Object> placeForStaff(
      AuthService.Actor actor, UUID branch, String key, CreateOrder request) {
    access.branch(actor, branch);
    var table =
        request != null && request.tableId() != null
            ? visits.lockStaffTable(branch, request.tableId())
            : null;
    UUID restaurant =
        table == null
            ? db.queryForObject("SELECT restaurant_id FROM branches WHERE id=?", UUID.class, branch)
            : table.restaurant();
    var placement =
        new Placement(
            restaurant,
            branch,
            table,
            actor.id(),
            "WAITER".equals(actor.role()) ? actor.id() : null);
    return place(placement, key, request);
  }

  private Map<String, Object> place(Placement scope, String key, CreateOrder request) {
    if (key == null || !key.matches("[A-Za-z0-9._:-]{12,100}")) {
      throw new IllegalArgumentException("A valid idempotency key is required");
    }
    if (request == null) throw new IllegalArgumentException("Add items to the order");
    // Serialize retries on the same key. Location locks always precede this lock.
    db.queryForList("SELECT id FROM branches WHERE id=? FOR SHARE", scope.branch());
    db.execute(
        (org.springframework.jdbc.core.ConnectionCallback<Void>)
            connection -> {
              try (var statement =
                  connection.prepareStatement(
                      "SELECT pg_advisory_xact_lock(hashtextextended(?,0))")) {
                statement.setString(1, scope.branch() + ":" + key);
                statement.execute();
              }
              return null;
            });
    String hash = hash(request);
    var existing =
        db.query(
            """
            SELECT id,table_id,visit_id,placed_by,waiter_id,source,request_hash
            FROM restaurant_orders WHERE branch_id=? AND idempotency_key=?
            """,
            (rs, row) ->
                new Existing(
                    rs.getObject("id", UUID.class),
                    rs.getObject("table_id", UUID.class),
                    rs.getObject("visit_id", UUID.class),
                    rs.getObject("placed_by", UUID.class),
                    rs.getObject("waiter_id", UUID.class),
                    rs.getString("source"),
                    rs.getString("request_hash")),
            scope.branch(),
            key);
    if (!existing.isEmpty()) return replay(scope, existing.getFirst(), request.visitCode(), hash);

    if (scope.guest()) visits.requireGuestOrdering(scope.branch());
    UUID visit = null;
    if (scope.table() != null) {
      visit =
          scope.guest()
              ? visits.guestVisit(scope.table(), request.visitCode())
              : visits.openLocked(scope.table(), scope.actor());
    }
    var lines = pricing.price(scope.branch(), request);
    BigDecimal subtotal =
        lines.stream().map(OrderPricing.Line::total).reduce(BigDecimal.ZERO, BigDecimal::add);
    if (request.expectedTotal() != null && request.expectedTotal().compareTo(subtotal) != 0) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Menu prices changed. Review the updated total.");
    }
    if (subtotal.compareTo(new BigDecimal("9999999999.99")) > 0) {
      throw new IllegalArgumentException("This order exceeds the maximum ticket total");
    }
    UUID order = UUID.randomUUID();
    db.update(
        """
        INSERT INTO restaurant_orders
            (id,restaurant_id,branch_id,table_id,visit_id,order_token,public_token,source,
             waiter_id,service_waiter_id,placed_by,idempotency_key,request_hash,customer_note,subtotal)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """,
        order,
        scope.restaurant(),
        scope.branch(),
        scope.tableId(),
        visit,
        humanToken(),
        UUID.randomUUID(),
        scope.guest() ? "QR" : "WAITER",
        scope.waiter(),
        scope.waiter(),
        scope.actor(),
        key,
        hash,
        request.note() == null ? "" : request.note().strip(),
        subtotal);
    for (var line : lines) {
      db.update(
          """
          INSERT INTO order_items
              (id,order_id,restaurant_id,menu_item_id,item_name,quantity,unit_price,dietary_tags,modifiers,line_note,prep_minutes)
          VALUES (?,?,?,?,?,?,?,string_to_array(?,','),CAST(? AS jsonb),?,?)
          """,
          UUID.randomUUID(),
          order,
          scope.restaurant(),
          line.item(),
          line.name(),
          line.quantity(),
          line.price(),
          String.join(",", line.tags()),
          json.encode(line.choices()),
          line.note(),
          line.prepMinutes());
    }
    event(
        order,
        scope.actor(),
        "CREATED",
        null,
        "NEW",
        scope.guest() ? "Customer sent a table order" : "Staff sent an order");
    return scope.guest() ? tickets.guestCreated(order) : tickets.created(order);
  }

  private Map<String, Object> replay(Placement scope, Existing prior, String code, String hash) {
    UUID priorActor = prior.actor() == null ? prior.waiter() : prior.actor();
    boolean sameSubmitter =
        scope.guest()
            ? "QR".equals(prior.source())
                && prior.visit() != null
                && visits.matchesCode(prior.visit(), code)
            : !"QR".equals(prior.source())
                && (priorActor == null || priorActor.equals(scope.actor()));
    if (!sameSubmitter || !Objects.equals(scope.tableId(), prior.table())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This order reference belongs to another submission.");
    }
    if (prior.hash() != null && !prior.hash().equals(hash)) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Retry the original order before starting a new one.");
    }
    return scope.guest() ? tickets.guestCreated(prior.id()) : tickets.created(prior.id());
  }

  private String hash(CreateOrder request) {
    try {
      var sha = java.security.MessageDigest.getInstance("SHA-256");
      return java.util.HexFormat.of()
          .formatHex(
              sha.digest(json.encode(request).getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    } catch (java.security.NoSuchAlgorithmException error) {
      throw new IllegalStateException("Could not create the order reference", error);
    }
  }

  private void event(UUID order, UUID actor, String type, String from, String to, String details) {
    db.update(
        """
        INSERT INTO order_audit_events(id,order_id,actor_id,event_type,from_status,to_status,details)
        VALUES (?,?,?,?,?,?,?)
        """,
        UUID.randomUUID(),
        order,
        actor,
        type,
        from,
        to,
        details);
  }

  @Transactional
  public void status(AuthService.Actor actor, UUID orderId, String next) {
    status(actor, orderId, next, null);
  }

  @Transactional
  public void status(AuthService.Actor actor, UUID orderId, String next, String reason) {
    var ticket = lockServiceTicket(actor, orderId);
    String old = ticket.status();
    Map<String, Set<String>> transitions =
        Map.of(
            "NEW",
            Set.of("ACCEPTED", "CANCELLED"),
            "ACCEPTED",
            Set.of("PREPARING", "CANCELLED"),
            "PREPARING",
            Set.of("READY", "CANCELLED"),
            "READY",
            Set.of("SERVED"));
    if (!transitions.getOrDefault(old, Set.of()).contains(next))
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "That order status change is not allowed");
    boolean served = "SERVED".equals(next);
    UUID waiter = ticket.waiter();
    if (served && "WAITER".equals(actor.role())) {
      if (waiter != null
          && !actor.id().equals(waiter)
          && activeWaiterName(ticket.branch(), waiter) != null) {
        throw new ResponseStatusException(
            HttpStatus.CONFLICT,
            "Another waiter is handling this order. Ask a manager to reassign it.");
      }
      waiter = actor.id();
    }
    String details = "CANCELLED".equals(next) ? reason(reason) : "";
    db.update(
        """
        UPDATE restaurant_orders SET status=?,updated_at=now(),service_estimate_at=NULL,
            preparing_at=CASE WHEN ?='PREPARING' THEN now() ELSE preparing_at END,
            ready_at=CASE WHEN ?='READY' THEN now() ELSE ready_at END,
            served_at=CASE WHEN ? THEN now() ELSE served_at END,
            service_waiter_id=?, served_waiter_id=CASE WHEN ? THEN ? ELSE served_waiter_id END
        WHERE id=?
        """,
        next,
        next,
        next,
        served,
        waiter,
        served,
        waiter,
        orderId);
    event(orderId, actor.id(), "STATUS", old, next, details);
  }

  @Transactional
  public void assignService(AuthService.Actor actor, UUID orderId, UUID waiterId) {
    var ticket = lockServiceTicket(actor, orderId);
    if (Set.of("SERVED", "CANCELLED").contains(ticket.status())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This ticket has already been completed.");
    }
    if ("WAITER".equals(actor.role())) {
      if (!actor.id().equals(waiterId)) {
        throw new ResponseStatusException(
            HttpStatus.FORBIDDEN, "Waiters can only claim orders for themselves.");
      }
      if ("NEW".equals(ticket.status())) {
        throw new ResponseStatusException(
            HttpStatus.CONFLICT, "Wait for the kitchen to confirm this order.");
      }
      if (ticket.waiter() != null
          && !actor.id().equals(ticket.waiter())
          && activeWaiterName(ticket.branch(), ticket.waiter()) != null) {
        throw new ResponseStatusException(
            HttpStatus.CONFLICT, "Another waiter already claimed this order.");
      }
    }
    String name = waiterId == null ? null : activeWaiterName(ticket.branch(), waiterId);
    if (waiterId != null && name == null) {
      throw new IllegalArgumentException("Choose an active waiter assigned to this branch.");
    }
    if (Objects.equals(ticket.waiter(), waiterId)) return;
    db.update(
        "update restaurant_orders set service_waiter_id=?,updated_at=now() where id=?",
        waiterId,
        orderId);
    event(
        orderId,
        actor.id(),
        "WAITER_ASSIGNMENT",
        null,
        null,
        name == null ? "Returned to the shared service queue" : "Service assigned to " + name);
  }

  private ServiceTicket lockServiceTicket(AuthService.Actor actor, UUID orderId) {
    var ticket =
        db
            .query(
                """
                select branch_id,status,service_waiter_id from restaurant_orders where id=? for update
                """,
                (rs, n) ->
                    new ServiceTicket(
                        rs.getObject("branch_id", UUID.class),
                        rs.getString("status"),
                        rs.getObject("service_waiter_id", UUID.class)),
                orderId)
            .stream()
            .findFirst()
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
    access.branch(actor, ticket.branch());
    return ticket;
  }

  private String activeWaiterName(UUID branch, UUID waiter) {
    return db
        .query(
            """
            select u.name from branch_assignments a join users u on u.id=a.user_id
            where a.branch_id=? and u.id=? and u.role='WAITER' and u.active
            """,
            (rs, n) -> rs.getString(1),
            branch,
            waiter)
        .stream()
        .findFirst()
        .orElse(null);
  }

  @Transactional
  public void estimate(AuthService.Actor actor, UUID order, Integer minutes) {
    if (minutes != null && (minutes < 1 || minutes > 180)) {
      throw new IllegalArgumentException("Set the wait between 1 and 180 minutes.");
    }
    var ticket =
        db
            .queryForList(
                "SELECT branch_id,status FROM restaurant_orders WHERE id=? FOR UPDATE", order)
            .stream()
            .findFirst()
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
    access.branch(actor, (UUID) ticket.get("branch_id"));
    String status = (String) ticket.get("status");
    if (Set.of("SERVED", "CANCELLED").contains(status)) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This ticket has already been completed.");
    }
    db.update(
        """
        UPDATE restaurant_orders SET service_estimate_at=now()+make_interval(mins => ?)
        WHERE id=?
        """,
        minutes,
        order);
    event(
        order,
        actor.id(),
        "ESTIMATE",
        status,
        status,
        minutes == null
            ? "Restored the automatic guest estimate"
            : "Updated guest wait to " + minutes + " min");
  }

  @Transactional
  public void voidLine(AuthService.Actor actor, UUID order, UUID line, String explanation) {
    if (!Set.of("OWNER", "MANAGER").contains(actor.role())) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN, "Only managers and owners can void items");
    }
    String reason = reason(explanation);
    var ticket =
        db
            .queryForList(
                "SELECT branch_id,status FROM restaurant_orders WHERE id=? FOR UPDATE", order)
            .stream()
            .findFirst()
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
    access.branch(actor, (UUID) ticket.get("branch_id"));
    String status = (String) ticket.get("status");
    if (Set.of("SERVED", "CANCELLED").contains(status)) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This ticket has already been completed.");
    }
    var changed =
        db.queryForList(
            """
            UPDATE order_items SET voided_at=now(),voided_by=?
            WHERE order_id=? AND id=? AND voided_at IS NULL RETURNING item_name
            """,
            actor.id(),
            order,
            line);
    if (changed.isEmpty()) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This line is already voided or unavailable.");
    }
    String next =
        db.queryForObject(
            """
            UPDATE restaurant_orders SET
                subtotal=(SELECT coalesce(sum(quantity*unit_price),0) FROM order_items WHERE order_id=? AND voided_at IS NULL),
                status=CASE WHEN EXISTS (SELECT 1 FROM order_items WHERE order_id=? AND voided_at IS NULL)
                            THEN status ELSE 'CANCELLED' END,
                updated_at=now()
            WHERE id=? RETURNING status
            """,
            String.class,
            order,
            order,
            order);
    String name = changed.getFirst().get("item_name").toString();
    String detail = name.substring(0, Math.min(name.length(), 90)) + " · " + reason;
    event(order, actor.id(), "ITEM_VOIDED", status, next, detail);
  }

  private String reason(String value) {
    if (value == null || value.isBlank() || value.strip().length() > 180) {
      throw new IllegalArgumentException("Enter a reason up to 180 characters");
    }
    return value.strip();
  }

  private String humanToken() {
    return "SR-"
        + LocalDate.now().format(DateTimeFormatter.ofPattern("yyMMdd"))
        + "-"
        + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
  }
}
