package com.spiceroute.subscription;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spiceroute.security.AuthService;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/manage/subscription")
public class WorkspaceBackupController {
  private final JdbcTemplate jdbc;
  private final ObjectMapper json;

  public WorkspaceBackupController(JdbcTemplate jdbc, ObjectMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  @GetMapping("/backup")
  @Transactional(
      readOnly = true,
      isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public void backup(@AuthenticationPrincipal AuthService.Actor actor, HttpServletResponse response)
      throws IOException {
    if (!"OWNER".equals(actor.role())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    response.setContentType("application/json");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Content-Disposition", "attachment; filename=spice-route-backup.json");

    // Export the owner's original data, not only the rows currently inside plan limits.
    try (JsonGenerator out = json.getFactory().createGenerator(response.getOutputStream())) {
      out.writeStartObject();
      out.writeNumberField("formatVersion", 2);
      UUID owner = actor.id();
      rows(
          out,
          "restaurants",
          "SELECT to_jsonb(r)::text FROM restaurants r WHERE r.owner_id=?",
          owner);
      rows(
          out,
          "branches",
          "SELECT to_jsonb(b)::text FROM branches b JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?",
          owner);
      rows(
          out,
          "tables",
          "SELECT (to_jsonb(t)-'next_order_key')::text FROM restaurant_tables t JOIN branches b ON b.id=t.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?",
          owner);
      rows(
          out,
          "menuItems",
          """
          SELECT to_jsonb(m)::text FROM menu_items m JOIN restaurants r ON r.id=m.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "branchMenu",
          """
          SELECT to_jsonb(m)::text FROM branch_menu m JOIN restaurants r ON r.id=m.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "pairings",
          """
          SELECT to_jsonb(p)::text FROM recommended_pairings p JOIN restaurants r ON r.id=p.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "staffAssignments",
          """
          SELECT jsonb_build_object('user_id',u.id,'name',u.name,'email',u.email,'role',u.role,
                  'branch_id',a.branch_id)::text
          FROM branch_assignments a JOIN users u ON u.id=a.user_id
          JOIN branches b ON b.id=a.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "tableVisits",
          """
          SELECT (to_jsonb(v)-'code'-'order_key')::text FROM table_visits v
          JOIN branches b ON b.id=v.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "checkSplits",
          """
          SELECT to_jsonb(s)::text FROM check_splits s JOIN table_visits v ON v.id=s.visit_id
          JOIN branches b ON b.id=v.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "checkSplitGuests",
          """
          SELECT (to_jsonb(g)-'guest_key')::text FROM check_split_guests g JOIN table_visits v ON v.id=g.visit_id
          JOIN branches b ON b.id=v.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "checkSplitClaims",
          """
          SELECT to_jsonb(c)::text FROM check_split_claims c JOIN table_visits v ON v.id=c.visit_id
          JOIN branches b ON b.id=v.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "checkSplitSettlements",
          """
          SELECT to_jsonb(s)::text FROM check_split_settlements s JOIN table_visits v ON v.id=s.visit_id
          JOIN branches b ON b.id=v.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "orders",
          """
          SELECT (to_jsonb(o)-'public_token'-'idempotency_key'-'request_hash')::text FROM restaurant_orders o
          JOIN restaurants r ON r.id=o.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "orderItems",
          """
          SELECT to_jsonb(i)::text FROM order_items i JOIN restaurants r ON r.id=i.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "orderEvents",
          """
          SELECT to_jsonb(e)::text FROM order_audit_events e JOIN restaurant_orders o ON o.id=e.order_id
          JOIN restaurants r ON r.id=o.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "feedback",
          """
          SELECT to_jsonb(f)::text FROM feedback f
          LEFT JOIN restaurant_tables t ON t.id=f.table_id
          LEFT JOIN restaurant_orders o ON o.id=f.order_id
          JOIN branches b ON b.id=coalesce(o.branch_id,t.branch_id)
          JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?
          """,
          owner);
      rows(
          out,
          "aiReports",
          "SELECT to_jsonb(a)::text FROM ai_summaries a JOIN branches b ON b.id=a.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?",
          owner);
      out.writeEndObject();
    }
  }

  private void rows(JsonGenerator out, String key, String sql, UUID owner) throws IOException {
    out.writeArrayFieldStart(key);
    try {
      jdbc.query(
          connection -> {
            var statement = connection.prepareStatement(sql);
            statement.setObject(1, owner);
            statement.setFetchSize(200);
            return statement;
          },
          (org.springframework.jdbc.core.RowCallbackHandler)
              row -> {
                try {
                  out.writeRawValue(row.getString(1));
                } catch (IOException failure) {
                  throw new java.io.UncheckedIOException(failure);
                }
              });
    } catch (java.io.UncheckedIOException failure) {
      throw failure.getCause();
    }
    out.writeEndArray();
  }
}
