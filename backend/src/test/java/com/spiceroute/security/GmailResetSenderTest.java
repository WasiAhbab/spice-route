package com.spiceroute.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class GmailResetSenderTest {
    private static final String EXEC = "https://script.google.com/macros/s/fixture-test/exec";
    private static final String SECRET = "a".repeat(64);
    private final HttpClient http = mock(HttpClient.class);

    @Test
    void signsUsingHmacSha256() {
        assertEquals("f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8",
            GmailResetSender.sign("key", "The quick brown fox jumps over the lazy dog"));
    }

    @Test
    void followsAppsScriptReceiptWithAGetAndRequiresAcceptance() throws Exception {
        var redirect = response(302, "", "https://script.googleusercontent.com/macros/echo?test=1");
        var accepted = response(200, "{\"ok\":true}", "");
        when(http.send(any(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()))
            .thenReturn(redirect).thenReturn(accepted);
        assertTrue(sender(EXEC).send("owner@example.test", "https://spice.example/reset-password#token"));
        var requests = ArgumentCaptor.forClass(HttpRequest.class);
        verify(http, times(2)).send(requests.capture(), any());
        assertEquals(List.of("POST", "GET"), requests.getAllValues().stream().map(HttpRequest::method).toList());
        assertTrue(requests.getValue().bodyPublisher().isEmpty());
    }

    @Test
    void rejectsUntrustedEndpointsAndRedirects() throws Exception {
        assertFalse(sender("https://script.google.com.example.test/macros/s/fixture-test/exec").configured());
        assertFalse(sender("https://script.google.com/macros/s/fixture-test/dev").configured());
        var redirect = response(302, "", "https://example.test/receipt");
        when(http.send(any(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()))
            .thenReturn(redirect);
        assertFalse(sender(EXEC).send("owner@example.test", "https://spice.example/reset-password#token"));
        verify(http).send(any(), any());
    }

    private GmailResetSender sender(String endpoint) {
        return new GmailResetSender(new ObjectMapper(), http, endpoint, SECRET);
    }

    @SuppressWarnings("unchecked")
    private HttpResponse<String> response(int status, String body, String destination) {
        HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(status);
        when(response.body()).thenReturn(body);
        var headers = HttpHeaders.of(destination.isEmpty() ? Map.of() : Map.of("Location", List.of(destination)),
            (name, value) -> true);
        when(response.headers()).thenReturn(headers);
        return response;
    }
}
