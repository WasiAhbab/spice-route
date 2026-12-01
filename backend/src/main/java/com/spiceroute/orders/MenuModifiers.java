package com.spiceroute.orders;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class MenuModifiers {
    private final JdbcTemplate db;
    private final AccessService access;
    private final ObjectMapper json;

    public MenuModifiers(JdbcTemplate db, AccessService access, ObjectMapper json) {
        this.db = db;
        this.access = access;
        this.json = json;
    }

    public record Option(UUID id, String name, BigDecimal price) {}
    public record Group(UUID id, String name, int min, int max, List<Option> options) {}
    public record Settings(List<Group> groups, String allergenNote) {}
    record Selected(String group, String name, BigDecimal price) {}

    @Transactional
    public void save(AuthService.Actor actor, UUID item, Settings input) {
        UUID restaurant = db.queryForList("SELECT restaurant_id FROM menu_items WHERE id=? AND active",
            UUID.class, item).stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        access.restaurant(actor, restaurant);
        if (input == null || input.groups() == null || input.groups().size() > 8) {
            throw new IllegalArgumentException("An item can have up to eight option groups");
        }
        String note = input.allergenNote() == null ? "" : input.allergenNote().strip();
        if (note.length() > 400) throw new IllegalArgumentException("Allergen information is limited to 400 characters");
        Set<UUID> groupIds = new HashSet<>();
        Set<UUID> optionIds = new HashSet<>();
        List<Group> groups = new ArrayList<>();
        for (Group group : input.groups()) {
            if (group == null || group.id() == null || !groupIds.add(group.id())
                    || group.options() == null || group.options().isEmpty() || group.options().size() > 12
                    || group.min() < 0 || group.max() < 1 || group.min() > group.max() || group.max() > group.options().size()) {
                throw new IllegalArgumentException("Set valid selection limits and one to twelve choices in each group");
            }
            List<Option> options = new ArrayList<>();
            for (Option option : group.options()) {
                if (option == null || option.id() == null || !optionIds.add(option.id()) || option.price() == null
                        || option.price().signum() < 0 || option.price().compareTo(new BigDecimal("100000")) > 0
                        || option.price().stripTrailingZeros().scale() > 2) {
                    throw new IllegalArgumentException("Enter a valid additional price for each choice");
                }
                options.add(new Option(option.id(), name(option.name()), option.price()));
            }
            groups.add(new Group(group.id(), name(group.name()), group.min(), group.max(), options));
        }
        if (db.update("""
            UPDATE menu_items SET modifier_groups=CAST(? AS jsonb),allergen_note=?,updated_at=now()
            WHERE id=? AND active
            """, encode(groups), note, item) != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This item is no longer available");
        }
    }

    List<Selected> select(String groupsJson, List<UUID> ids) {
        Set<UUID> remaining = new HashSet<>(ids);
        List<Group> groups;
        try {
            groups = json.readValue(groupsJson, new TypeReference<List<Group>>() {});
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Could not read the menu options", error);
        }
        List<Selected> selected = new ArrayList<>();
        for (Group group : groups) {
            int count = 0;
            for (Option option : group.options()) {
                if (remaining.remove(option.id())) {
                    count++;
                    selected.add(new Selected(group.name(), option.name(), option.price()));
                }
            }
            if (count < group.min() || count > group.max()) {
                throw changed();
            }
        }
        if (!remaining.isEmpty()) throw changed();
        return selected;
    }

    String encode(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Could not save menu details", error);
        }
    }

    private String name(String name) {
        if (name == null || name.isBlank() || name.strip().length() > 80) {
            throw new IllegalArgumentException("Use a name between 1 and 80 characters for each group and choice");
        }
        return name.strip();
    }

    private ResponseStatusException changed() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "Review the item's menu choices before sending the order.");
    }
}
