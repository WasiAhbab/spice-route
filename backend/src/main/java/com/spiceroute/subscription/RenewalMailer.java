package com.spiceroute.subscription;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class RenewalMailer {
    private final ObjectMapper json;
    private final String apiKey;
    private final String sender;
    private final String publicUrl;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();

    public RenewalMailer(ObjectMapper json, @Value("${app.renewal-email-key:}") String apiKey,
                         @Value("${app.renewal-email-from:}") String sender,
                         @Value("${app.public-url}") String publicUrl) {
        this.json = json;
        this.apiKey = apiKey;
        this.sender = sender;
        this.publicUrl = publicUrl.replaceAll("/+$", "");
    }

    public boolean configured() { return !apiKey.isBlank() && !sender.isBlank(); }

    public boolean send(UUID owner, String email, String plan, OffsetDateTime expiry, int milestone) {
        var formatter = DateTimeFormatter.ofPattern("dd MMM yyyy, h:mm a z").withZone(ZoneId.of("Asia/Dhaka"));
        String due = formatter.format(expiry);
        String lock = formatter.format(expiry.plusHours(168));
        String subject = switch (milestone) {
            case -3 -> "Spice Route: your subscription expires soon";
            case 1 -> "Spice Route: your subscription is overdue";
            case 3 -> "Spice Route: grace period reminder";
            default -> "Spice Route: final renewal notice";
        };
        boolean ended = !expiry.plusHours(168).isAfter(OffsetDateTime.now());
        String text = "Your " + plan + " subscription expires/expired on " + due + ".\n\n"
            + (ended ? "The Free plan limits now apply. Excess resources are locked, not deleted. "
                : "Your grace period ends on " + lock + ". After that, Free limits apply and excess resources are locked. ")
            + "Renew to regain or retain paid access, or download an owner-only backup.\n\n"
            + "Billing and backup: " + publicUrl + "/dashboard/billing\n"
            + "This is a subscription service notice from Spice Route. Sandbox payments do not charge real money.";
        try {
            String payload = json.writeValueAsString(Map.of("from", sender, "to", java.util.List.of(email),
                "subject", subject, "text", text));
            // Provider idempotency covers retry after an ambiguous network response.
            var request = HttpRequest.newBuilder(URI.create("https://api.resend.com/emails"))
                .timeout(Duration.ofSeconds(15)).header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .header("Idempotency-Key", "renewal/" + owner + "/" + expiry.toInstant().getEpochSecond() + "/" + milestone)
                .POST(HttpRequest.BodyPublishers.ofString(payload)).build();
            int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            return status >= 200 && status < 300;
        } catch (InterruptedException failure) {
            Thread.currentThread().interrupt();
            return false;
        } catch (java.io.IOException failure) {
            return false;
        }
    }
}
