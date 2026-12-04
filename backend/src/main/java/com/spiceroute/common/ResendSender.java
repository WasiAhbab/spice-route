package com.spiceroute.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class ResendSender {
    private static final Logger log = LoggerFactory.getLogger(ResendSender.class);
    private static final URI ENDPOINT = URI.create("https://api.resend.com/emails");
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();

    public record Email(String from, String to, String subject, String text, String idempotencyKey) {}

    public ResendSender(ObjectMapper json) {
        this.json = json;
    }

    public boolean send(String apiKey, Email email) {
        try {
            String payload = json.writeValueAsString(Map.of("from", email.from(), "to", List.of(email.to()),
                "subject", email.subject(), "text", email.text()));
            var request = HttpRequest.newBuilder(ENDPOINT)
                .timeout(Duration.ofSeconds(15)).header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .header("Idempotency-Key", email.idempotencyKey())
                .POST(HttpRequest.BodyPublishers.ofString(payload)).build();
            int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status >= 200 && status < 300) return true;
            log.warn("Transactional email provider returned HTTP {}", status);
        } catch (InterruptedException failure) {
            Thread.currentThread().interrupt();
        } catch (IOException failure) {
            log.warn("Transactional email request failed: {}", failure.getClass().getSimpleName());
        }
        return false;
    }
}
