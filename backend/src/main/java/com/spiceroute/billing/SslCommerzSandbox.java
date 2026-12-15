package com.spiceroute.billing;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class SslCommerzSandbox {
  private static final Logger log = LoggerFactory.getLogger(SslCommerzSandbox.class);
  private static final String BASE = "https://sandbox.sslcommerz.com";

  private final String store;
  private final String password;
  private final String callbackBase;
  private final ObjectMapper json;
  private final HttpClient http;

  @Autowired
  public SslCommerzSandbox(
      ObjectMapper json,
      @Value("${app.ssl-store-id:}") String store,
      @Value("${app.ssl-store-password:}") String password,
      @Value("${app.ssl-callback-base:}") String callbackBase) {
    this(
        json,
        store,
        password,
        callbackBase,
        HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build());
  }

  SslCommerzSandbox(
      ObjectMapper json, String store, String password, String callbackBase, HttpClient http) {
    this.json = json;
    this.http = http;
    this.store = store.strip();
    this.password = password.strip();
    this.callbackBase = callbackBase.strip().replaceAll("/+$", "");
  }

  public boolean configured() {
    if (store.isBlank() || password.isBlank()) return false;
    try {
      URI callback = URI.create(callbackBase);
      return "https".equals(callback.getScheme())
          && callback.getHost() != null
          && callback.getRawPath().isEmpty()
          && callback.getRawQuery() == null
          && callback.getRawFragment() == null
          && callback.getRawUserInfo() == null;
    } catch (IllegalArgumentException exception) {
      return false;
    }
  }

  private void check() {
    if (!configured())
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Sandbox checkout is not configured");
  }

  public String checkout(String id, int amount, String name, String email, String phone) {
    check();
    var fields = new LinkedHashMap<String, String>();
    fields.put("store_id", store);
    fields.put("store_passwd", password);
    fields.put("total_amount", Integer.toString(amount));
    fields.put("currency", "BDT");
    fields.put("tran_id", id);
    fields.put("success_url", callbackBase + "/api/billing/callback/success");
    fields.put("fail_url", callbackBase + "/api/billing/callback/fail");
    fields.put("cancel_url", callbackBase + "/api/billing/callback/cancel");
    fields.put("ipn_url", callbackBase + "/api/billing/callback/ipn");
    fields.put("cus_name", name);
    fields.put("cus_email", email);
    fields.put("cus_phone", phone);
    fields.put("cus_add1", "Dhaka");
    fields.put("cus_city", "Dhaka");
    fields.put("cus_state", "Dhaka");
    fields.put("cus_postcode", "1229");
    fields.put("cus_country", "Bangladesh");
    fields.put("num_of_item", "1");
    fields.put("shipping_method", "NO");
    fields.put("product_name", "Spice Route sandbox subscription");
    fields.put("product_category", "Software");
    fields.put("product_profile", "non-physical-goods");
    JsonNode response =
        send(
            HttpRequest.newBuilder(URI.create(BASE + "/gwprocess/v4/api.php"))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form(fields)))
                .build(),
            "checkout");
    if (!"SUCCESS".equals(response.path("status").asText())) {
      log.warn("SSLCOMMERZ sandbox rejected the checkout initiation request");
      throw new ResponseStatusException(
          HttpStatus.BAD_GATEWAY,
          "SSLCOMMERZ sandbox could not start checkout. No payment was submitted.");
    }
    try {
      URI url = URI.create(response.path("GatewayPageURL").asText());
      if (!"https".equals(url.getScheme())
          || !"sandbox.sslcommerz.com".equalsIgnoreCase(url.getHost())
          || url.getUserInfo() != null
          || (url.getPort() != -1 && url.getPort() != 443)) {
        throw new IllegalArgumentException("Unexpected sandbox checkout origin");
      }
      return url.toString();
    } catch (IllegalArgumentException e) {
      log.warn("SSLCOMMERZ sandbox returned an invalid checkout destination");
      throw unavailable();
    }
  }

  public JsonNode validate(String validationId) {
    check();
    if (validationId == null || !validationId.matches("[A-Za-z0-9_-]{1,100}"))
      throw new IllegalArgumentException("Invalid payment validation ID");
    return send(
        HttpRequest.newBuilder(
                URI.create(
                    BASE
                        + "/validator/api/validationserverAPI.php?"
                        + form(
                            Map.of(
                                "val_id",
                                validationId,
                                "store_id",
                                store,
                                "store_passwd",
                                password,
                                "format",
                                "json",
                                "v",
                                "1"))))
            .timeout(Duration.ofSeconds(25))
            .GET()
            .build(),
        "validation");
  }

  private String form(Map<String, String> values) {
    return values.entrySet().stream()
        .map(e -> encode(e.getKey()) + "=" + encode(e.getValue()))
        .collect(java.util.stream.Collectors.joining("&"));
  }

  private String encode(String value) {
    return URLEncoder.encode(value, StandardCharsets.UTF_8);
  }

  private JsonNode send(HttpRequest request, String operation) {
    HttpResponse<String> response;
    try {
      response = http.send(request, HttpResponse.BodyHandlers.ofString());
    } catch (HttpTimeoutException e) {
      log.warn("SSLCOMMERZ sandbox {} timed out ({})", operation, e.getClass().getSimpleName());
      throw new ResponseStatusException(
          HttpStatus.GATEWAY_TIMEOUT,
          "SSLCOMMERZ sandbox did not respond in time. Try again later.");
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      log.warn("SSLCOMMERZ sandbox {} was interrupted", operation);
      throw unavailable();
    } catch (IOException e) {
      log.warn(
          "SSLCOMMERZ sandbox {} connection failed ({})", operation, e.getClass().getSimpleName());
      throw unavailable();
    }

    if (response.statusCode() != 200) {
      log.warn("SSLCOMMERZ sandbox {} returned HTTP {}", operation, response.statusCode());
      throw unavailable();
    }

    // Provider responses and validator URLs can contain sensitive payment data.
    try {
      JsonNode body = json.readTree(response.body());
      if (body != null && body.isObject()) return body;
    } catch (IOException ignored) {
      // Report the invalid response without including any of its content.
    }
    log.warn("SSLCOMMERZ sandbox {} returned an invalid response", operation);
    throw unavailable();
  }

  private ResponseStatusException unavailable() {
    return new ResponseStatusException(
        HttpStatus.BAD_GATEWAY, "SSLCOMMERZ sandbox is temporarily unavailable. Try again later.");
  }
}
