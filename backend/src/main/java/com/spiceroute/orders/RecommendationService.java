package com.spiceroute.orders;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.UUID;

/** Suggests available companions for specific cart items using owner choices and compatible dishes. */
@Service
public class RecommendationService {
    private final JdbcTemplate db;

    public RecommendationService(JdbcTemplate db) {
        this.db = db;
    }

    public List<Map<String, Object>> suggest(UUID branchId, List<UUID> selected) {
        return suggest(branchId, selected, List.of());
    }

    private record Link(UUID source, UUID companion) {}

    private record Rule(String label, boolean active) {}

    private record History(int count, double confidence, double lift) {
        private static final History EMPTY = new History(0, 0, 0);
    }

    private record Match(Link link, Map<String, Object> item, String reason, boolean saved, History history) {}

    public List<Map<String, Object>> suggest(UUID branchId, List<UUID> selected, List<String> dietary) {
        if (selected == null || selected.isEmpty()) return List.of();
        Set<UUID> selectedIds = selected.stream().filter(Objects::nonNull).limit(20).collect(Collectors.toSet());
        if (selectedIds.isEmpty()) return List.of();
        String tags = dietary == null ? "" : String.join(",", dietary);
        var catalog = db.query(
                """
                select m.id,m.name,m.category,coalesce(bm.price_override,m.base_price) price,
                       m.dietary_tags,p.version photo_version,
                       (? = '' or m.dietary_tags @> string_to_array(?, ',')) dietary_match
                from branches b join menu_items m on m.restaurant_id=b.restaurant_id
                left join branch_menu bm on bm.branch_id=b.id and bm.item_id=m.id
                left join menu_item_photos p on p.item_id=m.id
                where b.id=? and m.active and coalesce(bm.available,true)
                """,
                OrderRows.JSON_COLUMNS, tags, tags, branchId);
        var sources = catalog.stream().filter(item -> selectedIds.contains(item.get("id"))).toList();
        if (sources.isEmpty()) return List.of();

        Map<Link, Rule> rules = db.query(
                """
                select p.item_id,p.companion_item_id,p.label,p.active
                from recommended_pairings p join branches b on b.restaurant_id=p.restaurant_id
                where b.id=?
                """,
                rs -> {
                    Map<Link, Rule> result = new HashMap<>();
                    while (rs.next()) {
                        result.put(new Link(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)),
                                new Rule(rs.getString(3), rs.getBoolean(4)));
                    }
                    return result;
                }, branchId);
        Map<Link, History> history = history(branchId, selectedIds);
        Comparator<Match> priority = Comparator.comparing(Match::saved).reversed()
                .thenComparing(Comparator.comparingInt((Match match) -> match.history().count()).reversed())
                .thenComparing(match -> match.item().get("name").toString(), String.CASE_INSENSITIVE_ORDER)
                .thenComparing(match -> match.link().source())
                .thenComparing(match -> match.link().companion());
        Map<UUID, Match> best = new HashMap<>();
        for (var source : sources) {
            for (var item : catalog) {
                if (selectedIds.contains(item.get("id")) || !Boolean.TRUE.equals(item.get("dietary_match"))) continue;
                Link link = new Link((UUID) source.get("id"), (UUID) item.get("id"));
                Rule rule = rules.get(link);
                if (rule != null ? !rule.active() : !compatible(source, item)) continue;
                History evidence = history.getOrDefault(link, History.EMPTY);
                String reason = rule != null ? rule.label() : evidence.count() >= 3 ? "Often ordered together" : "Goes well together";
                Match match = new Match(link, item, reason, rule != null, evidence);
                best.merge(link.companion(), match, (current, candidate) ->
                        priority.compare(current, candidate) <= 0 ? current : candidate);
            }
        }
        return best.values().stream().sorted(priority).limit(5).map(match -> {
            Map<String, Object> item = new LinkedHashMap<>(match.item());
            item.remove("dietary_match");
            item.put("source_item_id", match.link().source());
            item.put("reason", match.reason());
            item.put("pair_count", match.history().count());
            item.put("confidence", match.history().confidence());
            item.put("lift", match.history().lift());
            return item;
        }).toList();
    }

    static boolean compatible(Map<String, Object> source, Map<String, Object> companion) {
        return MenuPairingRules.matches(
                (String) source.get("name"), (String) source.get("category"),
                (String) companion.get("name"), (String) companion.get("category"));
    }

    private Map<Link, History> history(UUID branchId, Set<UUID> selected) {
        List<Object> args = new ArrayList<>();
        args.add(branchId);
        args.addAll(selected);
        String sql = """
                    with served as (
                      select id from restaurant_orders where branch_id=? and status='SERVED'
                    ), lines as (
                      select distinct oi.order_id,oi.menu_item_id
                      from order_items oi join served s on s.id=oi.order_id
                      where oi.voided_at is null and oi.menu_item_id is not null
                    ), totals as (
                      select menu_item_id,count(*)::numeric n from lines group by menu_item_id
                    )
                    select seed.menu_item_id,other.menu_item_id,count(*),
                           round(count(*) / st.n, 3),
                           round(count(*) * (select count(*) from served) / (st.n * ot.n), 3)
                    from lines seed join lines other on seed.order_id=other.order_id
                    join totals st on st.menu_item_id=seed.menu_item_id
                    join totals ot on ot.menu_item_id=other.menu_item_id
                    where seed.menu_item_id in (%s) and other.menu_item_id<>seed.menu_item_id
                    group by seed.menu_item_id,other.menu_item_id,st.n,ot.n
                    having count(*)>=3
                    """.formatted(String.join(",", Collections.nCopies(selected.size(), "?")));
        return db.query(sql, rows -> {
            Map<Link, History> result = new HashMap<>();
            while (rows.next()) {
                result.put(new Link(rows.getObject(1, UUID.class), rows.getObject(2, UUID.class)),
                        new History(rows.getInt(3), rows.getDouble(4), rows.getDouble(5)));
            }
            return result;
        }, args.toArray());
    }

    public void record(UUID branchId, UUID itemId, UUID companionId, boolean accepted) {
        if (itemId == null || companionId == null || itemId.equals(companionId)) return;
        UUID restaurantId =
                db
                        .query(
                                "select restaurant_id from branches where id=?",
                                (rs, n) -> rs.getObject(1, UUID.class),
                                branchId)
                        .stream()
                        .findFirst()
                        .orElse(null);
        if (restaurantId != null) {
            if (db.queryForObject(
                            "select count(*) from menu_items where restaurant_id=? and id in (?,?)",
                            Integer.class,
                            restaurantId,
                            itemId,
                            companionId)
                    != 2) return;
            db.update(
                    """
insert into recommendation_events(id,restaurant_id,branch_id,item_id,companion_item_id,accepted)
values(?,?,?,?,?,?)
""",
                    UUID.randomUUID(),
                    restaurantId,
                    branchId,
                    itemId,
                    companionId,
                    accepted);
        }
    }
}
