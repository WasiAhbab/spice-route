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
  private final HttpClient http;

  public record Email(
      String from, String to, String subject, String text, String idempotencyKey, String html) {
    public Email(String from, String to, String subject, String text, String idempotencyKey) {
      this(from, to, subject, text, idempotencyKey, null);
    }
  }

  @org.springframework.beans.factory.annotation.Autowired
  public ResendSender(ObjectMapper json) {
    this(json, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
  }

  ResendSender(ObjectMapper json, HttpClient http) {
    this.json = json;
    this.http = http;
  }

  public boolean send(String apiKey, Email email) {
    try {
      var fields = new java.util.LinkedHashMap<String, Object>();
      fields.put("from", email.from());
      fields.put("to", List.of(email.to()));
      fields.put("subject", email.subject());
      fields.put("text", email.text());
      if (email.html() != null) fields.put("html", email.html());
      String payload = json.writeValueAsString(fields);
      var request =
          HttpRequest.newBuilder(ENDPOINT)
              .timeout(Duration.ofSeconds(8))
              .header("Authorization", "Bearer " + apiKey)
              .header("Content-Type", "application/json")
              .header("Idempotency-Key", email.idempotencyKey())
              .POST(HttpRequest.BodyPublishers.ofString(payload))
              .build();
      return deliver(request);
    } catch (IOException failure) {
      log.warn("Transactional email could not be prepared: {}", failure.getClass().getSimpleName());
      return false;
    }
  }

  private boolean deliver(HttpRequest request) {
    // Reuse the exact payload and idempotency key if the first response was ambiguous.
    for (int attempt = 0; attempt < 2; attempt++) {
      try {
        int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
        if (status >= 200 && status < 300) return true;
        boolean retryable = status == 408 || (status >= 500 && status <= 599);
        if (!retryable || attempt == 1) {
          log.warn("Transactional email provider returned HTTP {}", status);
          return false;
        }
      } catch (InterruptedException failure) {
        Thread.currentThread().interrupt();
        return false;
      } catch (IOException failure) {
        if (attempt == 1) {
          log.warn("Transactional email request failed: {}", failure.getClass().getSimpleName());
          return false;
        }
      }

      try {
        Thread.sleep(Duration.ofMillis(400));
      } catch (InterruptedException failure) {
        Thread.currentThread().interrupt();
        return false;
      }
    }
    return false;
  }
}
