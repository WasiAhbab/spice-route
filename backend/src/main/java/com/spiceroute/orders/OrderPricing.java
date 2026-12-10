package com.spiceroute.orders;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
class OrderPricing {
  private final NamedParameterJdbcTemplate db;
  private final MenuModifiers modifiers;

  OrderPricing(JdbcTemplate db, MenuModifiers modifiers) {
    this.db = new NamedParameterJdbcTemplate(db);
    this.modifiers = modifiers;
  }

  private record CatalogItem(
      String name, BigDecimal price, String[] tags, String groups, int prepMinutes) {}

  private record Choice(UUID item, List<UUID> options, String note) {}

  record Line(
      UUID item,
      String name,
      int quantity,
      BigDecimal price,
      String[] tags,
      List<MenuModifiers.Selected> choices,
      String note,
      int prepMinutes) {
    BigDecimal total() {
      return price.multiply(BigDecimal.valueOf(quantity));
    }
  }

  List<Line> price(UUID branch, OrderService.CreateOrder request) {
    if (request == null
        || request.items() == null
        || request.items().isEmpty()
        || request.items().size() > 40
        || request.note() != null && request.note().length() > 500) {
      throw new IllegalArgumentException("Add up to 40 valid items to the order");
    }
    var quantities = new LinkedHashMap<Choice, Integer>();
    var itemTotals = new LinkedHashMap<UUID, Integer>();
    for (var line : request.items()) {
      if (line == null || line.itemId() == null || line.quantity() < 1 || line.quantity() > 50) {
        throw new IllegalArgumentException("Item quantity must be between 1 and 50");
      }
      if (itemTotals.merge(line.itemId(), line.quantity(), Integer::sum) > 50) {
        throw new IllegalArgumentException("Maximum quantity is 50 per item");
      }
      List<UUID> options = line.optionIds() == null ? List.of() : line.optionIds();
      if (options.size() > 96
          || options.stream().anyMatch(id -> id == null)
          || options.stream().distinct().count() != options.size()) {
        throw new IllegalArgumentException("Choose valid menu options for each item");
      }
      String note = line.note() == null ? "" : line.note().strip();
      if (note.length() > 180)
        throw new IllegalArgumentException("Item notes are limited to 180 characters");
      var choice = new Choice(line.itemId(), options.stream().sorted().toList(), note);
      quantities.merge(choice, line.quantity(), Integer::sum);
    }
    var catalog =
        db.query(
            """
            SELECT m.id,m.name,coalesce(bm.price_override,m.base_price) AS price,
                   m.dietary_tags,m.modifier_groups::text AS groups,m.prep_minutes
            FROM menu_items m JOIN branches b ON b.restaurant_id=m.restaurant_id
            LEFT JOIN branch_menu bm ON bm.branch_id=b.id AND bm.item_id=m.id
            WHERE b.id=:branch AND m.id IN (:items) AND m.active AND coalesce(bm.available,true)
            ORDER BY m.id FOR SHARE OF m
            """,
            Map.of("branch", branch, "items", itemTotals.keySet()),
            rs -> {
              Map<UUID, CatalogItem> result = new LinkedHashMap<>();
              while (rs.next()) {
                var tags = rs.getArray("dietary_tags");
                try {
                  result.put(
                      rs.getObject("id", UUID.class),
                      new CatalogItem(
                          rs.getString("name"),
                          rs.getBigDecimal("price"),
                          (String[]) tags.getArray(),
                          rs.getString("groups"),
                          rs.getInt("prep_minutes")));
                } finally {
                  tags.free();
                }
              }
              return result;
            });
    List<Line> lines = new ArrayList<>();
    for (var entry : quantities.entrySet()) {
      Choice choice = entry.getKey();
      CatalogItem item = catalog.get(choice.item());
      if (item == null) {
        throw new ResponseStatusException(
            HttpStatus.CONFLICT, "An item is no longer available. Refresh the menu.");
      }
      var selected = modifiers.select(item.groups(), choice.options());
      BigDecimal total =
          selected.stream()
              .map(MenuModifiers.Selected::price)
              .reduce(item.price(), BigDecimal::add);
      lines.add(
          new Line(
              choice.item(),
              item.name(),
              entry.getValue(),
              total,
              item.tags(),
              selected,
              choice.note(),
              item.prepMinutes()));
    }
    return lines;
  }
}
