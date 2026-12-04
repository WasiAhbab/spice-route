package com.spiceroute.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class GmailLinkSender {
    private static final Logger log = LoggerFactory.getLogger(GmailLinkSender.class);
    private final ObjectMapper json;
    private final HttpClient http;
    private final URI endpoint;
    private final String secret;

    @Autowired
    GmailLinkSender(ObjectMapper json, @Value("${app.password-reset-gmail-url:}") String url,
                     @Value("${app.password-reset-gmail-secret:}") String secret) {
        this(json, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build(), url, secret);
    }

    GmailLinkSender(ObjectMapper json, HttpClient http, String url, String secret) {
        this.json = json;
        this.http = http;
        this.endpoint = scriptEndpoint(url);
        this.secret = secret.strip();
    }

    boolean configured() {
        return endpoint != null && secret.matches("[A-Za-z0-9_-]{43,128}");
    }

    boolean send(String email, String link) {
        String id = UUID.randomUUID().toString();
        long timestamp = Instant.now().getEpochSecond();
        try {
            String payload = json.writeValueAsString(Map.of(
                "id", id, "timestamp", timestamp, "email", email, "link", link,
                "signature", sign(secret, timestamp + "\n" + id + "\n" + email + "\n" + link)));
            var request = HttpRequest.newBuilder(endpoint).timeout(Duration.ofSeconds(12))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload)).build();
            var response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 302 || response.statusCode() == 303) {
                // Apps Script returns its JSON on a separate Google host. Only fetch it with GET.
                URI receipt = URI.create(response.headers().firstValue("Location").orElse(""));
                if (!trustedGoogleUrl(receipt, "script.googleusercontent.com")) return false;
                var result = HttpRequest.newBuilder(receipt).timeout(Duration.ofSeconds(8)).GET().build();
                response = http.send(result, HttpResponse.BodyHandlers.ofString());
            }
            if (response.statusCode() == 200 && json.readTree(response.body()).path("ok").asBoolean()) return true;
            log.warn("Gmail sender declined an account message (HTTP {})", response.statusCode());
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
        } catch (IOException | IllegalArgumentException error) {
            log.warn("Gmail account email request failed: {}", error.getClass().getSimpleName());
        }
        return false;
    }

    static String sign(String secret, String message) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException error) {
            throw new IllegalStateException("HMAC-SHA256 is unavailable", error);
        }
    }

    private static URI scriptEndpoint(String url) {
        try {
            URI uri = URI.create(url.strip());
            return trustedGoogleUrl(uri, "script.google.com") && uri.getQuery() == null
                && uri.getPath().matches("/macros/s/[A-Za-z0-9_-]+/exec") ? uri : null;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }

    private static boolean trustedGoogleUrl(URI uri, String host) {
        return "https".equals(uri.getScheme()) && host.equals(uri.getHost())
            && uri.getUserInfo() == null && uri.getFragment() == null
            && (uri.getPort() == -1 || uri.getPort() == 443);
    }
}
