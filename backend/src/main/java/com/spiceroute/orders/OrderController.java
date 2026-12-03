package com.spiceroute.orders;

import com.spiceroute.common.RateLimiter;
import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
public class OrderController {
    private final OrderService orders;
    private final OrderTickets tickets;
    private final MenuService menus;
    private final RecommendationService recommendations;
    private final RateLimiter limiter;
    private final AccessService access;
    private final JdbcTemplate db;

    public OrderController(
            OrderService orders,
            OrderTickets tickets,
            MenuService menus,
            RecommendationService recommendations,
            RateLimiter limiter,
            AccessService access,
            JdbcTemplate db) {
        this.orders = orders;
        this.tickets = tickets;
        this.menus = menus;
        this.recommendations = recommendations;
        this.limiter = limiter;
        this.access = access;
        this.db = db;
    }

    public record StatusUpdate(String status, String reason) {}
    public record Correction(String reason) {}

    public record TimingUpdate(Integer minutes) {}

    public record ServiceAssignment(UUID waiterId) {}

    public record RecommendationEvent(UUID itemId, UUID companionItemId, boolean accepted) {}

    @PostMapping("/api/public/orders/table/{tableToken}")
    Object qrOrder(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID tableToken,
            @RequestHeader("Idempotency-Key") String key,
            @RequestBody OrderService.CreateOrder input,
            HttpServletRequest request) {
        if (actor != null && "ADMIN".equals(actor.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }
        limiter.enforce("order-network", request.getRemoteAddr(), 100, Duration.ofHours(1));
        limiter.enforce("order-table", tableToken.toString(), 30, Duration.ofHours(1));
        return orders.placeFromQr(tableToken, key, input);
    }

    @GetMapping("/api/public/orders/{publicToken}")
    Object lookup(
            @PathVariable UUID publicToken, @AuthenticationPrincipal AuthService.Actor actor) {
        if (actor != null && "ADMIN".equals(actor.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }
        return tickets.publicOrder(publicToken);
    }

    @PostMapping("/api/orders/branches/{branchId}")
    Object staffOrder(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID branchId,
            @RequestHeader("Idempotency-Key") String key,
            @RequestBody OrderService.CreateOrder input) {
        return orders.placeForStaff(actor, branchId, key, input);
    }

    @GetMapping("/api/orders/my-branches")
    Object myBranches(@AuthenticationPrincipal AuthService.Actor actor) {
        return db.queryForList(
                """
                select b.id, b.name, r.name restaurant
                from branch_assignments a join branches b on b.id=a.branch_id
                join restaurants r on r.id=b.restaurant_id
                join usable_branches usable on usable.id=b.id
                where a.user_id=? order by b.name
                """,
                actor.id());
    }

    @PostMapping("/api/orders/branches/{branchId}/recommendation-event")
    Object recommendationEvent(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID branchId,
            @RequestBody RecommendationEvent input) {
        access.branch(actor, branchId);
        recommendations.record(branchId, input.itemId(), input.companionItemId(), input.accepted());
        return Map.of("ok", true);
    }

    @GetMapping("/api/orders/branches/{branchId}/menu")
    Object menu(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branchId) {
        return menus.branchMenu(actor, branchId);
    }

    @GetMapping("/api/orders/branches/{branchId}/tables")
    Object tables(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branchId) {
        access.branch(actor, branchId);
        return db.queryForList(
                """
                select t.id, t.label from restaurant_tables t
                join usable_tables visible on visible.id=t.id
                where t.branch_id=? and t.active order by t.label
                """,
                branchId);
    }

    @GetMapping("/api/orders/branches/{branchId}/kitchen")
    Object kitchen(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branchId) {
        return tickets.kitchen(actor, branchId);
    }

    @GetMapping("/api/orders/{orderId}")
    Object detail(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID orderId) {
        return tickets.detail(actor, orderId);
    }

    @GetMapping("/api/orders/branches/{branchId}/history")
    Object history(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branchId) {
        return tickets.history(actor, branchId);
    }

    @GetMapping("/api/orders/branches/{branchId}/service")
    Object service(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branchId) {
        return tickets.service(actor, branchId);
    }

    @GetMapping("/api/orders/branches/{branchId}/waiters")
    Object serviceWaiters(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branchId) {
        access.branch(actor, branchId);
        if ("WAITER".equals(actor.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only managers and owners can assign other waiters.");
        }
        return db.queryForList("""
                select u.id,u.name from branch_assignments a join users u on u.id=a.user_id
                where a.branch_id=? and u.role='WAITER' and u.active order by lower(u.name),u.id
                """, branchId);
    }

    @PatchMapping("/api/orders/{orderId}/service-waiter")
    Object assignService(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID orderId,
                         @RequestBody ServiceAssignment input) {
        orders.assignService(actor, orderId, input.waiterId());
        return Map.of("ok", true);
    }

    @PatchMapping("/api/orders/{orderId}/status")
    Object status(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID orderId,
            @RequestBody StatusUpdate input) {
        if (input.status() == null) throw new IllegalArgumentException("Choose an order status");
        orders.status(actor, orderId, input.status(), input.reason());
        return Map.of("ok", true);
    }

    @PatchMapping("/api/orders/{orderId}/items/{lineId}/void")
    Object voidItem(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID orderId,
                    @PathVariable UUID lineId, @RequestBody Correction correction) {
        orders.voidLine(actor, orderId, lineId, correction.reason());
        return Map.of("ok", true);
    }

    @PatchMapping("/api/orders/{orderId}/estimate")
    Object estimate(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID orderId,
                    @RequestBody TimingUpdate update) {
        orders.estimate(actor, orderId, update.minutes());
        return Map.of("ok", true);
    }

    @GetMapping("/api/orders/branches/{branchId}/suggestions")
    Object staffSuggestions(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID branchId,
            @RequestParam List<UUID> items,
            @RequestParam(required = false) List<String> dietary) {
        access.branch(actor, branchId);
        return Map.of("suggestions", recommendations.suggest(branchId, items, dietary));
    }
}
