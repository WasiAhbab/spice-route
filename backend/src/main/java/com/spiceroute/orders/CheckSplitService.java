package com.spiceroute.orders;

import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CheckSplitService {
  private final JdbcTemplate db;
  private final AccessService access;
  private final TableVisitService visits;

  public CheckSplitService(JdbcTemplate db, AccessService access, TableVisitService visits) {
    this.db = db;
    this.access = access;
    this.visits = visits;
  }

  record GuestAction(
      String code,
      UUID guestKey,
      String action,
      String mode,
      Integer guests,
      UUID item,
      Integer quantity) {}

  record StaffAction(String action, Integer seat, Integer guests) {}

  record Configuration(String mode, int guests) {}

  record Line(
      UUID id,
      String name,
      String order,
      int quantity,
      BigDecimal price,
      Object modifiers,
      int claimed,
      int mine) {}

  record Share(int seat, BigDecimal amount, boolean settled) {}

  record Split(
      String mode,
      int guests,
      int mySeat,
      boolean closed,
      BigDecimal unassigned,
      List<Line> items,
      List<Share> shares) {}

  @Transactional
  public Split guest(UUID token, GuestAction input) {
    UUID visit = visits.guestVisit(visits.lockPublicTable(token), input.code());
    UUID key = input.guestKey();
    Configuration setup = configuration(visit);
    String action = Objects.requireNonNullElse(input.action(), "view");
    if ("configure".equals(action)) {
      if (setup != null
          && (!setup.mode().equals(input.mode())
              || !Objects.equals(setup.guests(), input.guests()))) {
        throw conflict("A split is already set up for this table.");
      }
      if (setup == null) configure(visit, input.mode(), input.guests());
    } else if ("join".equals(action) || "claim".equals(action)) {
      if (setup == null || !"ITEMS".equals(setup.mode()) || key == null) {
        throw conflict("Open an itemized split before claiming dishes.");
      }
      int seat = seat(visit, key);
      if ("join".equals(action) && seat == 0) {
        var occupied =
            db.queryForList(
                "SELECT seat FROM check_split_guests WHERE visit_id=?", Integer.class, visit);
        seat =
            IntStream.rangeClosed(1, setup.guests())
                .filter(n -> !occupied.contains(n))
                .findFirst()
                .orElseThrow(
                    () -> conflict("All guest slots are in use. Ask your waiter for help."));
        db.update(
            "INSERT INTO check_split_guests(visit_id,seat,guest_key) VALUES (?,?,?)",
            visit,
            seat,
            key);
      } else if ("claim".equals(action)) {
        claim(visit, seat, input.item(), input.quantity());
      }
    } else if (!"view".equals(action)) {
      throw new IllegalArgumentException("Choose a valid split action");
    }
    return read(visit, key, false);
  }

  @Transactional
  public Split staff(AuthService.Actor actor, UUID branch, UUID visit, StaffAction input) {
    access.branch(actor, branch);
    var rows =
        db.queryForList(
            """
            SELECT v.closed_at FROM table_visits v JOIN restaurant_tables t ON t.id=v.table_id
            WHERE v.id=? AND v.branch_id=? FOR UPDATE OF t
            """,
            visit,
            branch);
    if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Check not found");
    boolean closed = rows.getFirst().get("closed_at") != null;
    if (input != null) {
      if ("even".equals(input.action())) {
        if (Boolean.TRUE.equals(
            db.queryForObject(
                """
                SELECT EXISTS(SELECT 1 FROM check_split_settlements WHERE visit_id=?)
                """,
                Boolean.class,
                visit))) throw conflict("A recorded settlement prevents changing the split.");
        checkGuests(input.guests());
        db.update("DELETE FROM check_splits WHERE visit_id=?", visit);
        configure(visit, "EVEN", input.guests());
      } else if ("settle".equals(input.action())) {
        if (!closed) throw conflict("Close the check before recording settlement.");
        Split split = read(visit, null, true);
        if (split.unassigned().signum() != 0)
          throw conflict("Assign every item before recording settlement.");
        Share share =
            split.shares().stream()
                .filter(s -> Objects.equals(s.seat(), input.seat()))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Choose a valid guest share"));
        if (share.amount().signum() == 0)
          throw new IllegalArgumentException("This share has no amount due");
        db.update(
            """
            INSERT INTO check_split_settlements(visit_id,seat,amount,recorded_by) VALUES (?,?,?,?)
            ON CONFLICT (visit_id,seat) DO NOTHING
            """,
            visit,
            share.seat(),
            share.amount(),
            actor.id());
      } else {
        throw new IllegalArgumentException("Choose a valid split action");
      }
    }
    return read(visit, null, closed);
  }

  private Configuration configuration(UUID visit) {
    return db
        .query(
            "SELECT mode,guest_count FROM check_splits WHERE visit_id=?",
            (rs, row) -> new Configuration(rs.getString(1), rs.getInt(2)),
            visit)
        .stream()
        .findFirst()
        .orElse(null);
  }

  private void configure(UUID visit, String mode, Integer guests) {
    checkGuests(guests);
    if (!"EVEN".equals(mode) && !"ITEMS".equals(mode)) {
      throw new IllegalArgumentException("Choose even or itemized splitting");
    }
    db.update(
        "INSERT INTO check_splits(visit_id,mode,guest_count) VALUES (?,?,?)", visit, mode, guests);
  }

  private void checkGuests(Integer guests) {
    if (guests == null || guests < 2 || guests > 12)
      throw new IllegalArgumentException("Choose 2 to 12 guests");
  }

  private int seat(UUID visit, UUID key) {
    return key == null
        ? 0
        : db
            .queryForList(
                "SELECT seat FROM check_split_guests WHERE visit_id=? AND guest_key=?",
                Integer.class,
                visit,
                key)
            .stream()
            .findFirst()
            .orElse(0);
  }

  private void claim(UUID visit, int seat, UUID item, Integer quantity) {
    if (seat == 0 || item == null || quantity == null || quantity < 0 || quantity > 50) {
      throw new IllegalArgumentException("Join the split and choose a valid quantity");
    }
    var line =
        db.queryForList(
            """
            SELECT i.quantity FROM order_items i JOIN restaurant_orders o ON o.id=i.order_id
            WHERE o.visit_id=? AND i.id=? AND o.status<>'CANCELLED' AND i.voided_at IS NULL
            """,
            Integer.class,
            visit,
            item);
    if (line.isEmpty()) throw conflict("This dish is no longer on the check.");
    int others =
        db.queryForObject(
            """
            SELECT coalesce(sum(quantity),0) FROM check_split_claims WHERE visit_id=? AND item_id=? AND seat<>?
            """,
            Integer.class,
            visit,
            item,
            seat);
    if (quantity > line.getFirst() - others)
      throw conflict("Another guest has already claimed that portion.");
    if (quantity == 0) {
      db.update(
          "DELETE FROM check_split_claims WHERE visit_id=? AND seat=? AND item_id=?",
          visit,
          seat,
          item);
    } else {
      db.update(
          """
          INSERT INTO check_split_claims(visit_id,seat,item_id,quantity) VALUES (?,?,?,?)
          ON CONFLICT (visit_id,seat,item_id) DO UPDATE SET quantity=excluded.quantity
          """,
          visit,
          seat,
          item,
          quantity);
    }
  }

  private Split read(UUID visit, UUID key, boolean closed) {
    Configuration setup = configuration(visit);
    if (setup == null) return new Split(null, 0, 0, closed, BigDecimal.ZERO, List.of(), List.of());
    int mine = seat(visit, key);
    var items =
        db.query(
            """
            SELECT i.id,i.item_name,o.order_token,i.quantity,i.unit_price,i.modifiers,
                   coalesce(c.claimed,0) claimed,coalesce(c.mine,0) mine
            FROM restaurant_orders o JOIN order_items i ON i.order_id=o.id
            LEFT JOIN LATERAL (
                SELECT sum(quantity) claimed,sum(quantity) FILTER (WHERE seat=?) mine
                FROM check_split_claims WHERE visit_id=o.visit_id AND item_id=i.id
            ) c ON true
            WHERE o.visit_id=? AND o.status<>'CANCELLED' AND i.voided_at IS NULL
            ORDER BY o.created_at,o.id,i.item_name,i.id
            """,
            (rs, i) ->
                new Line(
                    rs.getObject(1, UUID.class),
                    rs.getString(2),
                    rs.getString(3),
                    rs.getInt(4),
                    rs.getBigDecimal(5),
                    OrderRows.JSON_COLUMNS.mapRow(rs, i).get("modifiers"),
                    rs.getInt(7),
                    rs.getInt(8)),
            mine,
            visit);
    BigDecimal total =
        items.stream()
            .map(row -> row.price().multiply(BigDecimal.valueOf(row.quantity())))
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal[] amounts = new BigDecimal[setup.guests()];
    Arrays.fill(amounts, BigDecimal.ZERO);
    if ("EVEN".equals(setup.mode())) {
      long cents = total.movePointRight(2).longValueExact();
      for (int i = 0; i < amounts.length; i++) {
        amounts[i] =
            BigDecimal.valueOf(cents / amounts.length + (i < cents % amounts.length ? 1 : 0), 2);
      }
    } else {
      db.query(
          """
          SELECT c.seat,sum(i.unit_price*c.quantity) amount FROM check_split_claims c
          JOIN order_items i ON i.id=c.item_id JOIN restaurant_orders o ON o.id=i.order_id AND o.visit_id=c.visit_id
          WHERE c.visit_id=? AND o.status<>'CANCELLED' AND i.voided_at IS NULL GROUP BY c.seat
          """,
          rs -> {
            amounts[rs.getInt(1) - 1] = rs.getBigDecimal(2);
          },
          visit);
    }
    Map<Integer, BigDecimal> recorded = new HashMap<>();
    db.query(
        "SELECT seat,amount FROM check_split_settlements WHERE visit_id=?",
        rs -> {
          recorded.put(rs.getInt(1), rs.getBigDecimal(2));
        },
        visit);
    var shares =
        IntStream.range(0, amounts.length)
            .mapToObj(i ->
                new Share(
                    i + 1, recorded.getOrDefault(i + 1, amounts[i]), recorded.containsKey(i + 1)))
            .toList();
    BigDecimal unassigned =
        total.subtract(Arrays.stream(amounts).reduce(BigDecimal.ZERO, BigDecimal::add));
    return new Split(setup.mode(), setup.guests(), mine, closed, unassigned, items, shares);
  }

  private ResponseStatusException conflict(String message) {
    return new ResponseStatusException(HttpStatus.CONFLICT, message);
  }
}
