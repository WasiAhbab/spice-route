package com.spiceroute.orders;

import com.spiceroute.security.AuthService;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
public class MenuController {
    public record StockUpdate(Boolean available) {}

    private final MenuService menus;
    private final RecommendationService recommendations;
    private final MenuModifiers modifiers;
    private final com.spiceroute.common.RateLimiter limiter;

    public MenuController(
            MenuService menus,
            RecommendationService recommendations,
            MenuModifiers modifiers,
            com.spiceroute.common.RateLimiter limiter) {
        this.menus = menus;
        this.recommendations = recommendations;
        this.modifiers = modifiers;
        this.limiter = limiter;
    }

    @GetMapping("/api/public/menu/{tableToken}")
    Object publicMenu(@PathVariable UUID tableToken,
                      @RequestParam(defaultValue = "false") boolean includeOutOfStock) {
        return menus.publicMenu(tableToken, includeOutOfStock);
    }

    @GetMapping("/api/menu/branches/{branchId}")
    Object branch(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branchId) {
        return menus.allBranchMenu(actor, branchId);
    }

    @GetMapping("/api/menu/restaurants/{restaurantId}")
    Object restaurant(
            @AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID restaurantId) {
        return menus.restaurantMenu(actor, restaurantId);
    }

    @PostMapping("/api/menu/restaurants/{restaurantId}")
    Object add(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID restaurantId,
            @RequestBody MenuService.ItemInput input) {
        return Map.of("id", menus.addItem(actor, restaurantId, input));
    }

    @PatchMapping("/api/menu/items/{itemId}")
    Object edit(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID itemId,
            @RequestBody MenuService.ItemInput input) {
        menus.updateItem(actor, itemId, input);
        return Map.of("ok", true);
    }

    @DeleteMapping("/api/menu/items/{itemId}")
    Object remove(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID itemId) {
        menus.removeItem(actor, itemId);
        return Map.of("ok", true);
    }

    @PatchMapping("/api/menu/items/{itemId}/modifiers")
    Object modifiers(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID itemId,
                     @RequestBody MenuModifiers.Settings settings) {
        modifiers.save(actor, itemId, settings);
        return Map.of("ok", true);
    }

    @PatchMapping("/api/menu/branches/{branchId}/items/{itemId}")
    Object branchItem(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID branchId,
            @PathVariable UUID itemId,
            @RequestBody MenuService.BranchItemUpdate update) {
        menus.branchUpdate(actor, branchId, itemId, update);
        return Map.of("ok", true);
    }

    @PatchMapping("/api/menu/branches/{branchId}/items/{itemId}/stock")
    Object branchStock(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID branchId,
            @PathVariable UUID itemId,
            @RequestBody StockUpdate update) {
        if (update.available() == null) throw new IllegalArgumentException("Choose a stock status");
        menus.updateStock(actor, branchId, itemId, update.available());
        return Map.of("ok", true);
    }

    @PostMapping("/api/public/menu/{tableToken}/recommendation-event")
    Object publicEvent(
            @PathVariable UUID tableToken,
            @RequestBody Map<String, Object> input,
            jakarta.servlet.http.HttpServletRequest request) {
        limiter.enforce(
                "recommendation-event-network",
                request.getRemoteAddr(),
                300,
                java.time.Duration.ofHours(1));
        limiter.enforce(
                "recommendation-event-table",
                tableToken.toString(),
                100,
                java.time.Duration.ofHours(1));
        UUID branch = menus.publicBranchId(tableToken);
        recommendations.record(
                branch,
                UUID.fromString(input.get("itemId").toString()),
                UUID.fromString(input.get("companionItemId").toString()),
                Boolean.parseBoolean(input.get("accepted").toString()));
        return Map.of("ok", true);
    }

    @GetMapping("/api/menu/restaurants/{restaurantId}/recommendation-analytics")
    Object analytics(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID restaurantId,
            @RequestParam(required = false) UUID branchId) {
        return menus.recommendationAnalytics(actor, restaurantId, branchId);
    }

    @GetMapping("/api/menu/restaurants/{restaurantId}/pairings")
    Object itemSuggestions(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID restaurantId,
            @RequestParam UUID itemId) {
        return menus.itemSuggestions(actor, restaurantId, itemId);
    }

    @DeleteMapping("/api/menu/restaurants/{restaurantId}/pairings/{itemId}/{companionId}")
    Object removePairing(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID restaurantId,
            @PathVariable UUID itemId,
            @PathVariable UUID companionId) {
        menus.removePairing(actor, restaurantId, itemId, companionId);
        return Map.of("ok", true);
    }

    @PostMapping("/api/menu/restaurants/{restaurantId}/pairings")
    Object pairing(
            @AuthenticationPrincipal AuthService.Actor actor,
            @PathVariable UUID restaurantId,
            @RequestBody MenuService.PairingInput input) {
        menus.pairing(actor, restaurantId, input);
        return Map.of("ok", true);
    }

    @GetMapping("/api/public/menu/{tableToken}/suggestions")
    Object suggestions(
            @PathVariable UUID tableToken,
            @RequestParam List<UUID> items,
            @RequestParam(required = false) List<String> dietary) {
        UUID branchId = menus.publicBranchId(tableToken);
        return Map.of("suggestions", recommendations.suggest(branchId, items, dietary));
    }
}
