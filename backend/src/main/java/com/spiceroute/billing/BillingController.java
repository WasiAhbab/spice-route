package com.spiceroute.billing;

import com.spiceroute.common.RateLimiter;
import com.spiceroute.security.AuthService;
import com.spiceroute.subscription.Plan;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/billing")
public class BillingController {
    private final SslCommerzSandbox gateway;
    private final PaymentStore store;
    private final RateLimiter rates;
    private final String publicUrl;

    public BillingController(SslCommerzSandbox gateway, PaymentStore store, RateLimiter rates,
            @Value("${app.public-url}") String publicUrl) {
        this.gateway = gateway;
        this.store = store;
        this.rates = rates;
        this.publicUrl = publicUrl.replaceAll("/+$", "");
    }

    public record Checkout(Plan plan, String email, String phone) {}

    private void owner(AuthService.Actor actor) {
        if (!"OWNER".equals(actor.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Owner access required");
        }
    }

    @GetMapping
    Object history(@AuthenticationPrincipal AuthService.Actor actor) {
        owner(actor);
        boolean configured = gateway.configured();
        return Map.of("sandbox", true, "configured", configured,
            "mode", configured ? "SSLCOMMERZ" : "UNAVAILABLE",
            "transactions", store.history(actor.id()));
    }

    @GetMapping("/result/{id}")
    Object result(@AuthenticationPrincipal AuthService.Actor actor, @PathVariable String id) {
        owner(actor);
        return store.result(actor.id(), id);
    }

    @GetMapping("/admin")
    Object admin(@AuthenticationPrincipal AuthService.Actor actor) {
        if (!"ADMIN".equals(actor.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Admin access required");
        }

        return store.platformHistory();
    }

    @PostMapping("/checkout")
    Object checkout(@AuthenticationPrincipal AuthService.Actor actor, @RequestBody Checkout input) {
        owner(actor);

        if (!gateway.configured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "SSLCOMMERZ sandbox checkout is not configured.");
        }

        if (input == null || input.plan() == null || input.plan() == Plan.FREE) {
            throw new IllegalArgumentException("Please select a valid paid subscription.");
        }

        rates.enforce("checkout", actor.id().toString(), 5, Duration.ofHours(1));

        // Synthetic billing contacts keep the sandbox independent of personal contact details.
        String demoEmail = "checkout@example.com";
        String demoPhone = "01712345678";
        String id = store.create(actor.id(), input.plan());

        try {
            String checkoutUrl = gateway.checkout(id, input.plan().price, actor.name(), demoEmail, demoPhone);
            store.saveHostedUrl(id, checkoutUrl);
            return Map.of("url", checkoutUrl, "channel", PaymentStore.Channel.SSLCOMMERZ);
        } catch (RuntimeException exception) {
            store.fail(id, "FAILED");
            throw exception;
        }
    }

    @PostMapping("/callback/{kind}")
    ResponseEntity<?> callback(@PathVariable String kind,
            @RequestParam(name = "tran_id", required = false) String id,
            @RequestParam(name = "val_id", required = false) String validation,
            HttpServletRequest request) {
        if (!Set.of("success", "fail", "cancel", "ipn").contains(kind)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }

        rates.enforce("billing-callback", request.getRemoteAddr(), 120, Duration.ofMinutes(1));

        if (id == null || !id.matches("[a-f0-9]{30}")) {
            throw new IllegalArgumentException("Unknown payment");
        }

        PaymentStore.Payment payment = store.find(id)
            .filter(row -> row.channel() == PaymentStore.Channel.SSLCOMMERZ)
            .orElseThrow(() -> new IllegalArgumentException("Unknown payment"));

        if ("success".equals(kind) || ("ipn".equals(kind) && validation != null && !validation.isBlank())) {
            // Callback fields are untrusted until the gateway validates the transaction.
            if (!payment.settled()) {
                try {
                    store.activate(id, validation, gateway.validate(validation));
                } catch (RuntimeException failure) {
                    // Browser returns must show the persisted state, never assume success.
                    // Let IPN return an error so the gateway can retry verification.
                    if ("ipn".equals(kind)) throw failure;
                }
            }
        } else if ("fail".equals(kind) || "cancel".equals(kind)) {
            // A tentative failure must not overwrite a verified payment.
            store.fail(id, "cancel".equals(kind) ? "CANCELLED" : "FAILED");
        }

        if ("ipn".equals(kind)) {
            return ResponseEntity.ok(Map.of("ok", true));
        }

        return ResponseEntity.status(HttpStatus.SEE_OTHER)
            .location(URI.create(publicUrl + "/dashboard/billing?transaction=" + id)).build();
    }
}
