package com.spiceroute.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
class LocalResetInbox {
  private static final URI INBOX = URI.create("http://127.0.0.1:8025");
  private final ObjectMapper json;
  private final HttpClient http =
      HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();

  LocalResetInbox(ObjectMapper json) {
    this.json = json;
  }

  boolean ready() {
    return deliver(
        HttpRequest.newBuilder(INBOX.resolve("/readyz"))
            .timeout(Duration.ofSeconds(2))
            .GET()
            .build());
  }

  boolean send(String email, String subject, String text) {
    try {
      String payload =
          json.writeValueAsString(
              Map.of(
                  "From",
                  Map.of("Email", "accounts@spice-route.test", "Name", "Spice Route"),
                  "To",
                  List.of(Map.of("Email", email)),
                  "Subject",
                  subject,
                  "Text",
                  text));
      var request =
          HttpRequest.newBuilder(INBOX.resolve("/api/v1/send"))
              .timeout(Duration.ofSeconds(5))
              .header("Content-Type", "application/json")
              .POST(HttpRequest.BodyPublishers.ofString(payload))
              .build();
      return deliver(request);
    } catch (IOException error) {
      return false;
    }
  }

  private boolean deliver(HttpRequest request) {
    try {
      int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
      return status >= 200 && status < 300;
    } catch (InterruptedException error) {
      Thread.currentThread().interrupt();
      return false;
    } catch (IOException error) {
      return false;
    }
  }
}
