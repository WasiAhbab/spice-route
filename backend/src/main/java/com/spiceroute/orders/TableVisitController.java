package com.spiceroute.orders;

import com.spiceroute.common.RateLimiter;
import com.spiceroute.security.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class TableVisitController {
    private final TableVisitService visits;
    private final RateLimiter rate;
    private final CheckSplitService splits;

    public TableVisitController(TableVisitService visits, RateLimiter rate, CheckSplitService splits) {
        this.visits = visits;
        this.rate = rate;
        this.splits = splits;
    }

    record Action(String action) {}
    record GuestRequest(String code, String action) {}
    record OrderingSettings(Boolean paused, String message) {}

    @GetMapping("/api/orders/branches/{branch}/visits")
    Object list(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branch) {
        return visits.list(actor, branch);
    }

    @GetMapping("/api/orders/branches/{branch}/service-settings")
    Object settings(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branch) {
        return visits.settings(actor, branch);
    }

    @GetMapping("/api/public/menu/{token}/service")
    Object guestStatus(@PathVariable UUID token) {
        return visits.guestSettings(token);
    }

    @PatchMapping("/api/orders/branches/{branch}/service-settings")
    Object ordering(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branch,
                    @RequestBody OrderingSettings input) {
        if (input.paused() == null) throw new IllegalArgumentException("Choose the QR ordering state");
        visits.setGuestOrdering(actor, branch, input.paused(), input.message());
        return Map.of("ok", true);
    }

    @GetMapping("/api/orders/branches/{branch}/shift")
    Object shift(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branch,
                 @RequestParam(required = false) java.time.LocalDate date) {
        return visits.shift(actor, branch, date);
    }

    @PostMapping("/api/orders/branches/{branch}/visits/{table}")
    Object open(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branch, @PathVariable UUID table) {
        return visits.open(actor, branch, table);
    }

    @PatchMapping("/api/orders/branches/{branch}/visits/{table}/{visit}")
    Object update(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branch,
                  @PathVariable UUID table, @PathVariable UUID visit, @RequestBody Action input) {
        visits.update(actor, branch, table, visit, input.action() == null ? "" : input.action());
        return Map.of("ok", true);
    }

    @GetMapping("/api/orders/branches/{branch}/checks/{visit}")
    Object staffCheck(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branch, @PathVariable UUID visit) {
        return visits.staffCheck(actor, branch, visit);
    }

    @GetMapping("/api/orders/branches/{branch}/checks/{visit}/split")
    Object split(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branch, @PathVariable UUID visit) {
        return splits.staff(actor, branch, visit, null);
    }

    @PostMapping("/api/orders/branches/{branch}/checks/{visit}/split")
    Object updateSplit(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID branch, @PathVariable UUID visit,
                       @RequestBody CheckSplitService.StaffAction input) {
        return splits.staff(actor, branch, visit, input);
    }

    @PostMapping("/api/public/orders/table/{token}/split")
    Object guestSplit(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID token,
                      @RequestBody CheckSplitService.GuestAction input, HttpServletRequest request) {
        denyAdmin(actor);
        rate.enforceNetwork("table-split-network", request, 240, Duration.ofMinutes(15));
        rate.enforce("table-split", token.toString(), 240, Duration.ofMinutes(15));
        return splits.guest(token, input);
    }

    @PostMapping("/api/public/orders/table/{token}/check")
    Object check(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID token,
                 @RequestBody GuestRequest input, HttpServletRequest request) {
        denyAdmin(actor);
        rate.enforceNetwork("table-check-network", request, 120, Duration.ofMinutes(15));
        rate.enforce("table-check", token.toString(), 40, Duration.ofMinutes(15));
        return visits.guestCheck(token, input.code(), input.action() == null ? "view" : input.action());
    }
    private void denyAdmin(AuthService.Actor actor) {
        if (actor != null && "ADMIN".equals(actor.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }
    }
}
