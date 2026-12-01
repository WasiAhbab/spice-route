package com.spiceroute.orders;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Explainable tenant-local pair associations with a curated cold-start fallback. */
@Service
public class RecommendationService {
    private final JdbcTemplate db;

    public RecommendationService(JdbcTemplate db) {
        this.db = db;
    }

    public List<Map<String, Object>> suggest(UUID branchId, List<UUID> selected) {
        return suggest(branchId, selected, List.of());
    }

    public List<Map<String, Object>> suggest(
            UUID branchId, List<UUID> selected, List<String> dietary) {
        if (selected == null || selected.isEmpty()) return List.of();
        int count = Math.min(selected.size(), 20);
        String placeholders = String.join(",", java.util.Collections.nCopies(count, "?"));
        List<Object> args = new ArrayList<>();
        args.add(branchId);
        selected.stream().limit(count).forEach(args::add);
        args.add(branchId); // catalog scope
        args.add(branchId); // curated pairs
        args.add(branchId); // category fallback
        args.add(branchId); // final branch availability
        String dietaryFilter = dietary == null ? "" : String.join(",", dietary);
        args.add(dietaryFilter);
        args.add(dietaryFilter);
        String sql =
                """
with scoped as (
  select o.id from restaurant_orders o where o.branch_id=? and o.status='SERVED'
), totals as (select count(*)::numeric n from scoped),
selected_items as (
  select id from menu_items
  where id in (__ITEM_IDS__)
    and restaurant_id=(select restaurant_id from branches where id=?)
),
pairs as (
  select other.menu_item_id id, count(distinct s.id)::numeric pair_count
  from scoped s
  join order_items seed on seed.order_id=s.id and seed.voided_at is null
       and seed.menu_item_id in (select id from selected_items)
  join order_items other on other.order_id=s.id and other.voided_at is null and other.menu_item_id is not null
       and other.menu_item_id not in (select id from selected_items)
  group by other.menu_item_id
),
item_counts as (
  select oi.menu_item_id id,count(distinct oi.order_id)::numeric n
  from order_items oi join scoped s on s.id=oi.order_id where oi.voided_at is null group by oi.menu_item_id
),
curated_candidates as (
  select rp.companion_item_id id,rp.label
  from recommended_pairings rp join selected_items si on si.id=rp.item_id
  where rp.active and rp.restaurant_id=(select restaurant_id from branches where id=?)
  union all
  select candidate.id,'Classic pairing'
  from menu_items candidate join menu_items chosen on chosen.id in (select id from selected_items)
  where candidate.restaurant_id=(select restaurant_id from branches where id=?)
    and ((lower(chosen.category) like '%burger%' and
          (lower(candidate.category) like '%side%' or lower(candidate.category) like '%drink%' or lower(candidate.category) like '%beverage%'))
      or (lower(chosen.category) like '%main%' and
          (lower(candidate.category) like '%drink%' or lower(candidate.category) like '%beverage%')))
), curated as (select id,min(label) label from curated_candidates group by id), seed_counts as (
  select count(distinct s.id)::numeric n from scoped s join order_items oi on oi.order_id=s.id
  where oi.voided_at is null and oi.menu_item_id in (select id from selected_items)
)
select m.id,m.name,m.category,coalesce(bm.price_override,m.base_price) price,m.dietary_tags,picture.version photo_version,
       coalesce(c.label,'Often ordered together') reason,
       coalesce(p.pair_count,0)::int pair_count,
       case when coalesce(sc.n,0)=0 then 0 else round(coalesce(p.pair_count,0)/sc.n,3) end confidence,
       case when coalesce(ic.n,0)=0 or coalesce(t.n,0)=0 then 0
            else round((coalesce(p.pair_count,0)*t.n)/nullif(sc.n*ic.n,0),3) end lift
from menu_items m join branches b on b.restaurant_id=m.restaurant_id
left join branch_menu bm on bm.branch_id=b.id and bm.item_id=m.id
left join menu_item_photos picture on picture.item_id=m.id
cross join totals t cross join seed_counts sc
left join pairs p on p.id=m.id left join item_counts ic on ic.id=m.id left join curated c on c.id=m.id
where b.id=? and m.active and coalesce(bm.available,true)
  and (? = '' or m.dietary_tags @> string_to_array(?, ','))
  and m.id not in (select id from selected_items)
  and (c.id is not null or coalesce(p.pair_count,0)>=3)
order by (c.id is not null) desc,coalesce(p.pair_count,0) desc,m.name limit 5
"""
                        .replace("__ITEM_IDS__", placeholders);
        return db.query(sql, OrderRows.JSON_COLUMNS, args.toArray());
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
