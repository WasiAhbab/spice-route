package com.spiceroute.billing;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class SslCommerzSandbox {
  private static final String BASE = "https://sandbox.sslcommerz.com";
  private final String store, password, callbackBase;
  private final ObjectMapper json;
  private final HttpClient http =
      HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

  public SslCommerzSandbox(
      ObjectMapper json,
      @Value("${app.ssl-store-id:}") String store,
      @Value("${app.ssl-store-password:}") String password,
      @Value("${app.ssl-callback-base:}") String callbackBase) {
    this.json = json;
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
                .build());
    if (!"SUCCESS".equals(response.path("status").asText())) {
      throw unavailable();
    }
    try {
      URI url = URI.create(response.path("GatewayPageURL").asText());
      if (!"https".equals(url.getScheme())
          || !"sandbox.sslcommerz.com".equalsIgnoreCase(url.getHost())
          || url.getUserInfo() != null
          || (url.getPort() != -1 && url.getPort() != 443)) {
        throw unavailable();
      }
      return url.toString();
    } catch (IllegalArgumentException e) {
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
            .build());
  }

  private String form(Map<String, String> values) {
    return values.entrySet().stream()
        .map(e -> encode(e.getKey()) + "=" + encode(e.getValue()))
        .collect(java.util.stream.Collectors.joining("&"));
  }

  private String encode(String value) {
    return URLEncoder.encode(value, StandardCharsets.UTF_8);
  }

  private JsonNode send(HttpRequest request) {
    try {
      var response = http.send(request, HttpResponse.BodyHandlers.ofString());
      if (response.statusCode() != 200) {
        throw unavailable();
      }
      return json.readTree(response.body());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw unavailable();
    } catch (java.io.IOException e) {
      throw unavailable();
    }
  }

  private ResponseStatusException unavailable() {
    return new ResponseStatusException(
        HttpStatus.BAD_GATEWAY, "Sandbox payment provider unavailable");
  }
}
