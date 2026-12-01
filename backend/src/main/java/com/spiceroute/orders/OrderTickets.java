package com.spiceroute.orders;

import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class OrderTickets {
    private final NamedParameterJdbcTemplate db;
    private final AccessService access;

    public OrderTickets(JdbcTemplate jdbc, AccessService access) {
        this.db = new NamedParameterJdbcTemplate(jdbc);
        this.access = access;
    }

    public Map<String, Object> publicOrder(UUID token) {
        return first(read("where o.public_token=:token", Map.of("token", token), true));
    }

    public Map<String, Object> detail(AuthService.Actor actor, UUID id) {
        UUID branch =
                db
                        .query(
                                "select branch_id from restaurant_orders where id=:id",
                                Map.of("id", id),
                                (rs, row) -> rs.getObject(1, UUID.class))
                        .stream()
                        .findFirst()
                        .orElseThrow(this::notFound);
        access.branch(actor, branch);
        return created(id);
    }

    public List<Map<String, Object>> kitchen(AuthService.Actor actor, UUID branch) {
        access.branch(actor, branch);
        return read(
                """
                where o.branch_id=:branch and o.status not in ('SERVED','CANCELLED')
                order by case o.status when 'NEW' then 0 when 'ACCEPTED' then 1
                                       when 'PREPARING' then 2 else 3 end, o.created_at
                limit 100
                """,
                Map.of("branch", branch),
                false);
    }

    public List<Map<String, Object>> history(AuthService.Actor actor, UUID branch) {
        access.branch(actor, branch);
        return read(
                "where o.branch_id=:branch order by o.created_at desc limit 100",
                Map.of("branch", branch),
                true);
    }

    // The caller has already scoped order creation to the guest table or staff branch.
    Map<String, Object> created(UUID id) {
        return first(read("where o.id=:id", Map.of("id", id), true));
    }

    private List<Map<String, Object>> read(String scope, Map<String, ?> params, boolean timeline) {
        var orders =
                db.queryForList(
                        """
select o.id, o.order_token, o.public_token, o.status, o.subtotal, o.created_at,
       o.customer_note, r.name restaurant_name, b.name branch_name, t.label table_label
from restaurant_orders o
join restaurants r on r.id=o.restaurant_id
join branches b on b.id=o.branch_id
left join restaurant_tables t on t.id=o.table_id
"""
                                + scope,
                        params);
        if (orders.isEmpty()) return orders;

        var orderIds = orders.stream().map(row -> row.get("id")).toList();
        var selection = Map.of("orderIds", orderIds);
        // Batch child rows so polling stays constant in query count as tickets accumulate.
        var items =
                group(
                        db.query(
                                """
select order_id, item_name name, quantity, unit_price price, dietary_tags
from order_items where order_id in (:orderIds) order by item_name
""",
                                selection,
                                OrderRows.JSON_COLUMNS));
        var events =
                timeline
                        ? group(
                                db.queryForList(
                                        """
select order_id, event_type, from_status, to_status, details, created_at
from order_audit_events where order_id in (:orderIds) order by created_at
""",
                                        selection))
                        : Map.<UUID, List<Map<String, Object>>>of();

        return orders.stream()
                .map(
                        row -> {
                            var order = new LinkedHashMap<>(row);
                            var id = (UUID) row.get("id");
                            order.put("items", items.getOrDefault(id, List.of()));
                            order.put("feedback_url", "/feedback/order/" + row.get("public_token"));
                            order.put("timeline", events.getOrDefault(id, List.of()));
                            return (Map<String, Object>) order;
                        })
                .toList();
    }

    private Map<UUID, List<Map<String, Object>>> group(List<Map<String, Object>> rows) {
        return rows.stream()
                .collect(
                        Collectors.groupingBy(
                                row -> (UUID) row.get("order_id"),
                                Collectors.mapping(
                                        row -> {
                                            var fields = new LinkedHashMap<>(row);
                                            fields.remove("order_id");
                                            return fields;
                                        },
                                        Collectors.toList())));
    }

    private Map<String, Object> first(List<Map<String, Object>> rows) {
        if (rows.isEmpty()) throw notFound();
        return rows.getFirst();
    }

    private ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found");
    }
}
