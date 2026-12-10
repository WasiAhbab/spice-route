package com.spiceroute.analytics;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class GeminiClientTest {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static final List<String> COMMENTS =
      List.of(
          "The food came out hot and fresh.",
          "The music was comfortable.",
          "The bill arrived slowly.",
          "The server answered our questions.",
          "The main course was seasoned well.");

  @Test
  void fallsBackWhenTheFirstModelIsThrottled() throws Exception {
    var calls = new AtomicInteger();
    var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext(
        "/",
        exchange -> {
          int attempt = calls.incrementAndGet();
          var payload = JSON.readTree(exchange.getRequestBody());
          assertEquals(
              "Bearer synthetic-key", exchange.getRequestHeaders().getFirst("Authorization"));
          if (attempt == 1) {
            assertEquals("gemini-3.5-flash-lite", payload.path("model").asText());
            respond(exchange, 429, "{}");
            return;
          }
          assertEquals("gemini-3.5-flash", payload.path("model").asText());
          assertEquals("minimal", payload.path("reasoning_effort").asText());
          String content =
              """
              {"sentiment":"positive","topics":[{"title":"Food quality","kind":"praise",
                "suggestion":"Keep serving dishes fresh and hot.","ids":[0,4]}]}
              """;
          respond(
              exchange,
              200,
              JSON.writeValueAsString(
                  Map.of(
                      "choices",
                      List.of(
                          Map.of(
                              "finish_reason", "stop", "message", Map.of("content", content))))));
        });
    server.start();
    try {
      var client = client(server);
      assertTrue(client.configured());
      var summary = client.analyze(COMMENTS, new SummaryValidator());
      assertEquals(2, summary.topics().getFirst().count());
      assertEquals(2, calls.get());
    } finally {
      server.stop(0);
    }
  }

  @Test
  void surfacesRejectedKeysWithoutCallingTheFallbackOrLeakingProviderContent() throws Exception {
    var calls = new AtomicInteger();
    var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext(
        "/",
        exchange -> {
          calls.incrementAndGet();
          respond(
              exchange,
              400,
              """
              {"error":{"message":"sensitive provider detail","details":[{"reason":"API_KEY_INVALID"}]}}
              """);
        });
    server.start();
    try {
      var error =
          assertThrows(
              ResponseStatusException.class,
              () -> client(server).analyze(COMMENTS, new SummaryValidator()));
      assertEquals(503, error.getStatusCode().value());
      assertTrue(error.getReason().contains("Gemini rejected"));
      assertFalse(error.getReason().contains("sensitive"));
      assertEquals(1, calls.get());
    } finally {
      server.stop(0);
    }
  }

  private GeminiClient client(HttpServer server) {
    return new GeminiClient(
        JSON,
        "synthetic-key",
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        URI.create("http://127.0.0.1:" + server.getAddress().getPort()));
  }

  private static void respond(com.sun.net.httpserver.HttpExchange exchange, int code, String body)
      throws IOException {
    byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
    exchange.sendResponseHeaders(code, bytes.length);
    try (var response = exchange.getResponseBody()) {
      response.write(bytes);
    }
  }
}
