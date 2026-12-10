package com.spiceroute.subscription;

import com.spiceroute.security.AuthService;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/manage/subscription/retention")
public class RetentionController {
  private final JdbcTemplate jdbc;
  private final EntitlementService limits;

  public RetentionController(JdbcTemplate jdbc, EntitlementService limits) {
    this.jdbc = jdbc;
    this.limits = limits;
  }

  private void owner(AuthService.Actor actor) {
    if (actor == null || !"OWNER".equals(actor.role()))
      throw new ResponseStatusException(HttpStatus.FORBIDDEN);
  }

  @GetMapping
  @Transactional(readOnly = true)
  public Object locked(
      @AuthenticationPrincipal AuthService.Actor actor,
      @RequestParam(defaultValue = "0") int page) {
    owner(actor);
    if (page < 0) throw new IllegalArgumentException("Invalid page");
    // Show only swappable resources. A locked parent must be selected before its children.
    String sql =
        """
        SELECT 'restaurant' AS kind,r.id,r.name,'' AS parent FROM restaurants r JOIN users u ON u.id=r.owner_id
        WHERE r.owner_id=? AND u.active AND NOT u.owner_suspended AND r.active AND NOT r.archived
            AND NOT EXISTS (SELECT 1 FROM usable_restaurants q WHERE q.id=r.id)
        UNION ALL
        SELECT 'branch',b.id,b.name,r.name FROM branches b JOIN restaurants r ON r.id=b.restaurant_id
        JOIN usable_restaurants q ON q.id=r.id WHERE r.owner_id=? AND NOT b.archived
            AND NOT EXISTS (SELECT 1 FROM usable_branches x WHERE x.id=b.id)
        UNION ALL
        SELECT 'table',t.id,t.label,r.name || ' / ' || b.name FROM restaurant_tables t
        JOIN branches b ON b.id=t.branch_id JOIN restaurants r ON r.id=b.restaurant_id
        JOIN usable_branches q ON q.id=b.id WHERE r.owner_id=?
            AND NOT EXISTS (SELECT 1 FROM usable_tables x WHERE x.id=t.id)
        """;
    UUID id = actor.id();
    Long total =
        jdbc.queryForObject("SELECT count(*) FROM (" + sql + ") x", Long.class, id, id, id);
    return Map.of(
        "total",
        total,
        "rows",
        jdbc.queryForList(
            "SELECT * FROM (" + sql + ") x ORDER BY kind,name,id LIMIT 25 OFFSET ?",
            id,
            id,
            id,
            (long) page * 25));
  }

  @PostMapping("/{kind}/{id}")
  @Transactional
  public Object keep(
      @AuthenticationPrincipal AuthService.Actor actor,
      @PathVariable String kind,
      @PathVariable UUID id) {
    owner(actor);
    limits.lock(actor.id());
    String sql =
        switch (kind) {
          case "restaurant" ->
              """
              UPDATE restaurants r SET retention_priority_at=clock_timestamp()
              WHERE r.id=? AND r.owner_id=? AND r.active AND NOT r.archived
                  AND NOT EXISTS (SELECT 1 FROM usable_restaurants q WHERE q.id=r.id)
              """;
          case "branch" ->
              """
              UPDATE branches b SET retention_priority_at=clock_timestamp() FROM restaurants r,usable_restaurants q
              WHERE b.id=? AND r.owner_id=? AND r.id=b.restaurant_id AND q.id=r.id AND NOT b.archived
                  AND NOT EXISTS (SELECT 1 FROM usable_branches x WHERE x.id=b.id)
              """;
          case "table" ->
              """
              UPDATE restaurant_tables t SET retention_priority_at=clock_timestamp() FROM branches b,restaurants r,usable_branches q
              WHERE t.id=? AND r.owner_id=? AND b.id=t.branch_id AND r.id=b.restaurant_id AND q.id=b.id
                  AND NOT EXISTS (SELECT 1 FROM usable_tables x WHERE x.id=t.id)
              """;
          default -> throw new IllegalArgumentException("Unknown resource type");
        };
    if (jdbc.update(sql, id, actor.id()) != 1)
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Resource is no longer eligible. Refresh and try again.");
    return Map.of("ok", true);
  }
}
