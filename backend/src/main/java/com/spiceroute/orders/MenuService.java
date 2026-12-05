package com.spiceroute.orders;

import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class MenuService {
    static final int DEFAULT_PREP_MINUTES = 15;

    public record ItemInput(
            String name,
            String category,
            String description,
            BigDecimal price,
            List<String> dietaryTags,
            Integer prepMinutes) {
        public ItemInput(String name, String category, String description, BigDecimal price, List<String> dietaryTags) {
            this(name, category, description, price, dietaryTags, null);
        }
    }

    public record BranchItemUpdate(boolean available, BigDecimal priceOverride) {}

    public record PairingInput(UUID itemId, UUID companionItemId, String label) {}

    private final JdbcTemplate db;
    private final AccessService access;

    public MenuService(JdbcTemplate db, AccessService access) {
        this.db = db;
        this.access = access;
    }

    public UUID publicBranchId(UUID tableToken) {
        return db
                .query(
                        "select t.branch_id from restaurant_tables t join usable_tables ut on"
                            + " ut.id=t.id join usable_branches ub on ub.id=t.branch_id where"
                            + " t.token=? and t.active",
                        (rs, n) -> rs.getObject(1, UUID.class),
                        tableToken)
                .stream()
                .findFirst()
                .orElseThrow(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Menu not found"));
    }

    public List<Map<String, Object>> publicMenu(UUID tableToken, boolean includeOutOfStock) {
        return branchMenu(publicBranchId(tableToken), includeOutOfStock);
    }

    public List<Map<String, Object>> branchMenu(AuthService.Actor actor, UUID branchId) {
        access.branch(actor, branchId);
        return branchMenu(branchId, false);
    }

    private List<Map<String, Object>> branchMenu(UUID branchId, boolean includeOutOfStock) {
        return db.query(
                """
select m.id, m.name, m.category, m.description, coalesce(bm.price_override,m.base_price) price,
       m.dietary_tags, m.modifier_groups, m.allergen_note, m.prep_minutes, p.version photo_version,
       coalesce(bm.available,true) available
from branches b join menu_items m on m.restaurant_id=b.restaurant_id
left join branch_menu bm on bm.branch_id=b.id and bm.item_id=m.id
left join menu_item_photos p on p.item_id=m.id
where b.id=? and m.active and (? or coalesce(bm.available,true))
order by m.category,m.name
""",
                OrderRows.JSON_COLUMNS,
                branchId,
                includeOutOfStock);
    }

    public List<Map<String, Object>> allBranchMenu(AuthService.Actor actor, UUID branchId) {
        access.branch(actor, branchId);
        return db.query(
                """
                select m.id,m.name,m.category,m.description,m.base_price,
                       coalesce(bm.price_override,m.base_price) price,m.dietary_tags,m.modifier_groups,m.allergen_note,
                       m.prep_minutes,p.version photo_version,m.active,
                       coalesce(bm.available,true) available
                from branches b join menu_items m on m.restaurant_id=b.restaurant_id
                left join branch_menu bm on bm.branch_id=b.id and bm.item_id=m.id
                left join menu_item_photos p on p.item_id=m.id
                where b.id=? and m.active order by m.category,m.name
                """,
                OrderRows.JSON_COLUMNS,
                branchId);
    }

    public List<Map<String, Object>> restaurantMenu(AuthService.Actor actor, UUID restaurantId) {
        access.restaurant(actor, restaurantId);
        return db.query(
                """
                select m.id,m.name,m.category,m.description,m.base_price price,m.dietary_tags,m.modifier_groups,
                       m.allergen_note,m.prep_minutes,p.version photo_version,m.active
                from menu_items m left join menu_item_photos p on p.item_id=m.id
                where m.restaurant_id=? order by m.category,m.name
                """,
                OrderRows.JSON_COLUMNS,
                restaurantId);
    }

    @Transactional
    public UUID addItem(AuthService.Actor actor, UUID restaurantId, ItemInput input) {
        access.restaurant(actor, restaurantId);
        validate(input);
        UUID id = UUID.randomUUID();
        db.update(
                "insert into"
                    + " menu_items(id,restaurant_id,name,category,description,base_price,dietary_tags,prep_minutes)"
                    + " values(?,?,?,?,?,?,string_to_array(?,','),?)",
                id,
                restaurantId,
                input.name().strip(),
                blank(input.category(), "Other"),
                blank(input.description(), ""),
                input.price(),
                input.dietaryTags() == null ? "" : String.join(",", input.dietaryTags()),
                input.prepMinutes() == null ? DEFAULT_PREP_MINUTES : input.prepMinutes());
        return id;
    }

    @Transactional
    public void updateItem(AuthService.Actor actor, UUID itemId, ItemInput input) {
        validate(input);
        UUID restaurantId =
                db
                        .query(
                                "select restaurant_id from menu_items where id=? and active",
                                (rs, n) -> rs.getObject(1, UUID.class),
                                itemId)
                        .stream()
                        .findFirst()
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        access.restaurant(actor, restaurantId);
        db.update(
                "update menu_items set"
                    + " name=?,category=?,description=?,base_price=?,dietary_tags=string_to_array(?,','),"
                    + " prep_minutes=coalesce(?,prep_minutes),updated_at=now()"
                    + " where id=?",
                input.name().strip(),
                blank(input.category(), "Other"),
                blank(input.description(), ""),
                input.price(),
                input.dietaryTags() == null ? "" : String.join(",", input.dietaryTags()),
                input.prepMinutes(),
                itemId);
    }

    @Transactional
    public void removeItem(AuthService.Actor actor, UUID itemId) {
        UUID restaurantId =
                db
                        .query(
                                "select restaurant_id from menu_items where id=?",
                                (rs, n) -> rs.getObject(1, UUID.class),
                                itemId)
                        .stream()
                        .findFirst()
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        access.restaurant(actor, restaurantId);
        db.update("update menu_items set active=false,updated_at=now() where id=?", itemId);
        db.update("delete from menu_item_photos where item_id=?", itemId);
    }

    @Transactional
    public void branchUpdate(
            AuthService.Actor actor, UUID branchId, UUID itemId, BranchItemUpdate update) {
        UUID restaurantId = editableBranchItem(actor, branchId, itemId);
        if (update.priceOverride() != null && update.priceOverride().signum() < 0)
            throw new IllegalArgumentException("Price cannot be negative");
        db.update(
                """
                insert into branch_menu(branch_id,restaurant_id,item_id,available,price_override,updated_at)
                values(?,?,?,?,?,now())
                on conflict(branch_id,item_id) do update set
                    available=excluded.available,price_override=excluded.price_override,updated_at=now()
                """,
                branchId, restaurantId, itemId, update.available(), update.priceOverride());
    }

    @Transactional
    public void updateStock(AuthService.Actor actor, UUID branchId, UUID itemId, boolean available) {
        UUID restaurantId = editableBranchItem(actor, branchId, itemId);
        db.update(
                """
                insert into branch_menu(branch_id,restaurant_id,item_id,available,updated_at)
                values(?,?,?,?,now())
                on conflict(branch_id,item_id) do update set available=excluded.available,updated_at=now()
                """,
                branchId, restaurantId, itemId, available);
    }

    private UUID editableBranchItem(AuthService.Actor actor, UUID branchId, UUID itemId) {
        access.branch(actor, branchId);
        UUID restaurantId =
                db
                        .query(
                                "select restaurant_id from branches where id=? for update",
                                (rs, n) -> rs.getObject(1, UUID.class),
                                branchId)
                        .stream()
                        .findFirst()
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (db.queryForObject(
                        "select count(*) from menu_items where id=? and restaurant_id=? and active",
                        Integer.class,
                        itemId,
                        restaurantId)
                == 0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Menu item not found");
        return restaurantId;
    }

    public List<Map<String, Object>> recommendationAnalytics(
            AuthService.Actor actor, UUID restaurantId, UUID branchId) {
        access.restaurant(actor, restaurantId);
        String filter = "";
        java.util.List<Object> args = new java.util.ArrayList<>();
        args.add(restaurantId);
        if (branchId != null) {
            access.branch(actor, branchId);
            if (db.queryForObject(
                            "select count(*) from branches where id=? and restaurant_id=?",
                            Integer.class,
                            branchId,
                            restaurantId)
                    == 0) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
            filter = " and e.branch_id=?";
            args.add(branchId);
        }
        return db.queryForList(
                """
select m.id item_id,c.id companion_id,m.name item_name,c.name companion_name,
       count(*) filter(where not e.accepted) impressions,
       count(*) filter(where e.accepted) accepted,
       round(100.0*count(*) filter(where e.accepted)/nullif(count(*) filter(where not e.accepted),0),1) acceptance_percent
from recommendation_events e join menu_items m on m.id=e.item_id
join menu_items c on c.id=e.companion_item_id
where e.restaurant_id=? %s
group by m.id,c.id order by impressions desc,m.name,c.name limit 50
"""
                        .formatted(filter),
                args.toArray());
    }

    public Map<String, Object> itemSuggestions(AuthService.Actor actor, UUID restaurantId, UUID itemId) {
        access.restaurant(actor, restaurantId);
        var items = db.queryForList(
                "select id,name,category from menu_items where restaurant_id=? and active order by name", restaurantId);
        var source = items.stream().filter(item -> itemId.equals(item.get("id"))).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Menu item not found"));
        var saved = db.queryForList("""
                select p.companion_item_id,p.label
                from recommended_pairings p join menu_items m on m.id=p.companion_item_id
                where p.restaurant_id=? and p.item_id=? and p.active and m.active order by m.name
                """, restaurantId, itemId);
        var compatible = items.stream()
                .filter(item -> !itemId.equals(item.get("id")) && RecommendationService.compatible(source, item))
                .map(item -> item.get("id")).toList();
        return Map.of("saved", saved, "suggestedItemIds", compatible);
    }

    @Transactional
    public void pairing(AuthService.Actor actor, UUID restaurantId, PairingInput input) {
        access.restaurant(actor, restaurantId);
        if (input.itemId() == null || input.companionItemId() == null || input.itemId().equals(input.companionItemId())) {
            throw new IllegalArgumentException("Choose two different menu items.");
        }
        String label = blank(input.label(), "Pairs well");
        if (label.length() > 100) throw new IllegalArgumentException("Use 100 characters or fewer for the guest note.");
        int updated = db.update("""
                insert into recommended_pairings(id,restaurant_id,item_id,companion_item_id,label)
                select ?,main.restaurant_id,main.id,companion.id,?
                from menu_items main join menu_items companion on companion.restaurant_id=main.restaurant_id
                where main.restaurant_id=? and main.id=? and companion.id=? and main.active and companion.active
                on conflict(restaurant_id,item_id,companion_item_id) do update set label=excluded.label,active=true
                """, UUID.randomUUID(), label, restaurantId, input.itemId(), input.companionItemId());
        if (updated == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Menu item no longer available.");
    }

    @Transactional
    public void removePairing(AuthService.Actor actor, UUID restaurantId, UUID itemId, UUID companionId) {
        access.restaurant(actor, restaurantId);
        db.update("""
                update recommended_pairings set active=false
                where restaurant_id=? and item_id=? and companion_item_id=?
                """, restaurantId, itemId, companionId);
    }

    private void validate(ItemInput i) {
        if (i == null
                || i.name() == null
                || i.name().isBlank()
                || i.name().strip().length() > 120
                || i.price() == null
                || i.price().signum() < 0
                || i.category() != null && i.category().length() > 80
                || i.description() != null && i.description().length() > 500
                || i.dietaryTags() != null
                        && (i.dietaryTags().size() > 20
                                || i.dietaryTags().stream()
                                        .anyMatch(
                                                tag ->
                                                        tag == null
                                                                || tag.isBlank()
                                                                || tag.length() > 40
                                                                || tag.contains(","))))
            throw new IllegalArgumentException("Enter a valid menu item and price");
        if (i.prepMinutes() != null && (i.prepMinutes() < 1 || i.prepMinutes() > 180)) {
            throw new IllegalArgumentException("Preparation time must be between 1 and 180 minutes.");
        }
    }

    private String blank(String s, String fallback) {
        return s == null || s.isBlank() ? fallback : s.strip();
    }
}
