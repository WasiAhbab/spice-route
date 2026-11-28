package com.spiceroute.subscription;

import com.spiceroute.security.AuthService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/manage/subscription")
public class SubscriptionController {
    private final EntitlementService limits;
    public SubscriptionController(EntitlementService limits) { this.limits=limits; }
    @GetMapping
    Object current(@AuthenticationPrincipal AuthService.Actor actor) {
        if (!"OWNER".equals(actor.role())) throw new org.springframework.web.server.ResponseStatusException(
            org.springframework.http.HttpStatus.FORBIDDEN,"Owner access required");
        return limits.overview(actor);
    }
}
