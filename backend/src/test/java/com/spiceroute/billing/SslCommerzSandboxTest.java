package com.spiceroute.billing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.http.HttpClient;
import java.net.http.HttpConnectTimeoutException;
import java.net.http.HttpRequest;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class SslCommerzSandboxTest {

  @Test
  void connectionTimeoutReturnsAnActionableErrorWithoutLeakingTheCause() throws Exception {
    HttpClient client = mock(HttpClient.class);
    when(client.<String>send(any(HttpRequest.class), any()))
        .thenThrow(new HttpConnectTimeoutException("Internal connection details"));

    var sandbox =
        new SslCommerzSandbox(
            new ObjectMapper(), "test-store", "test-password", "https://example.test", client);

    var failure =
        assertThrows(
            ResponseStatusException.class,
            () ->
                sandbox.checkout(
                    "test-checkout", 1490, "Demo Owner", "checkout@example.test", "01712345678"));

    assertEquals(HttpStatus.GATEWAY_TIMEOUT, failure.getStatusCode());
    assertEquals(
        "SSLCOMMERZ sandbox did not respond in time. Try again later.", failure.getReason());
  }
}
