package com.spiceroute.analytics;

import com.spiceroute.management.Branch;
import com.spiceroute.management.BranchRepository;
import com.spiceroute.management.DiningTableRepository;
import com.spiceroute.management.RestaurantRepository;
import com.spiceroute.security.AuthService;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OverviewService {
  private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");
  private static final Metrics EMPTY = new Metrics(null, 0, 0, 0);
  private static final String TOTALS =
      """
      WITH scoped AS (
          SELECT COALESCE(t.branch_id,o.branch_id) AS branch,
                 (f.created_at AT TIME ZONE 'Asia/Dhaka')::date AS day,
                 COALESCE(f.overall_rating,f.rating) AS rating, f.review_status
          FROM feedback f
          LEFT JOIN restaurant_tables t ON t.id=f.table_id
          LEFT JOIN restaurant_orders o ON o.id=f.order_id
          WHERE COALESCE(t.branch_id,o.branch_id) IN (:branches)
            AND (t.id IS NULL OR EXISTS (SELECT 1 FROM usable_tables q WHERE q.id=t.id))
            AND f.created_at >= :from AND f.created_at < :to
            AND (CAST(:rating AS integer) IS NULL OR COALESCE(f.overall_rating,f.rating)=:rating)
            AND (CAST(:table AS uuid) IS NULL OR t.id=:table)
      )
      SELECT branch,day,rating,count(*) AS responses,
             round(avg(rating),2)::double precision AS average,
             count(*) FILTER (WHERE rating>=4) AS positive,
             count(*) FILTER (WHERE rating<=2 AND review_status<>'RESOLVED') AS attention
      FROM scoped GROUP BY GROUPING SETS ((), (branch), (day), (rating))
      """;

  private final BranchRepository branches;
  private final RestaurantRepository restaurants;
  private final DiningTableRepository tables;
  private final NamedParameterJdbcTemplate jdbc;

  public OverviewService(
      BranchRepository branches,
      RestaurantRepository restaurants,
      DiningTableRepository tables,
      NamedParameterJdbcTemplate jdbc) {
    this.branches = branches;
    this.restaurants = restaurants;
    this.tables = tables;
    this.jdbc = jdbc;
  }

  public record Filter(
      LocalDate from, LocalDate to, UUID restaurant, UUID branch, UUID table, Integer rating) {}

  public record Metrics(Double average, long responses, long positive, long attention) {}

  public record RatingCount(int rating, long count) {}

  public record DayCount(LocalDate date, long count) {}

  public record Location(UUID id, String name, String restaurant, long responses, Double average) {}

  public record Summary(
      Metrics metrics, List<RatingCount> ratings, List<DayCount> days, List<Location> locations) {}

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Summary summarize(AuthService.Actor actor, Filter filter) {
    if (!Set.of("OWNER", "MANAGER").contains(actor.role())) throw forbidden();
    AnalyticsService.validateFilters(filter.from(), filter.to(), filter.rating());
    List<Branch> selected = locations(actor, filter);
    Map<UUID, Metrics> byBranch = new HashMap<>();
    Map<LocalDate, Long> byDay = new HashMap<>();
    Map<Integer, Long> byRating = new HashMap<>();

    Metrics metrics =
        selected.isEmpty()
            ? EMPTY
            : jdbc.query(
                TOTALS,
                new MapSqlParameterSource("branches", selected.stream().map(Branch::getId).toList())
                    .addValue("from", filter.from().atStartOfDay(DHAKA).toOffsetDateTime())
                    .addValue("to", filter.to().plusDays(1).atStartOfDay(DHAKA).toOffsetDateTime())
                    .addValue("rating", filter.rating())
                    .addValue("table", filter.table()),
                rs -> {
                  Metrics total = EMPTY;
                  while (rs.next()) {
                    var branch = rs.getObject("branch", UUID.class);
                    var day = rs.getObject("day", LocalDate.class);
                    var rating = rs.getObject("rating", Integer.class);
                    var row =
                        new Metrics(
                            (Double) rs.getObject("average"),
                            rs.getLong("responses"),
                            rs.getLong("positive"),
                            rs.getLong("attention"));
                    if (branch != null) byBranch.put(branch, row);
                    else if (day != null) byDay.put(day, row.responses());
                    else if (rating != null) byRating.put(rating, row.responses());
                    else total = row;
                  }
                  return total;
                });

    return new Summary(
        metrics,
        IntStream.rangeClosed(1, 5)
            .mapToObj(n -> new RatingCount(n, byRating.getOrDefault(n, 0L)))
            .toList(),
        filter
            .from()
            .datesUntil(filter.to().plusDays(1))
            .map(day -> new DayCount(day, byDay.getOrDefault(day, 0L)))
            .toList(),
        selected.stream()
            .map(branch -> {
              Metrics entry = byBranch.getOrDefault(branch.getId(), EMPTY);
              return new Location(
                  branch.getId(),
                  branch.getName(),
                  branch.getRestaurant().getName(),
                  entry.responses(),
                  entry.average());
            })
            .toList());
  }

  private List<Branch> locations(AuthService.Actor actor, Filter filter) {
    if (filter.restaurant() != null
        && restaurants.findAccessible(actor.id()).stream()
            .noneMatch(restaurant -> restaurant.getId().equals(filter.restaurant()))) {
      throw forbidden();
    }
    List<Branch> selected =
        branches.findAccessible(actor.id()).stream()
            .filter(branch ->
                filter.restaurant() == null
                    || branch.getRestaurant().getId().equals(filter.restaurant()))
            .filter(branch -> filter.branch() == null || branch.getId().equals(filter.branch()))
            .toList();
    if (filter.branch() != null && selected.isEmpty()) throw forbidden();
    if (filter.table() != null
        && (filter.branch() == null
            || tables.findBranchId(filter.table()).filter(filter.branch()::equals).isEmpty())) {
      throw forbidden();
    }
    return selected;
  }

  private ResponseStatusException forbidden() {
    return new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
  }
}
