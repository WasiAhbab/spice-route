package com.spiceroute.common;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;

class ResendSenderTest {
    private final HttpClient http = mock(HttpClient.class);
    private final ResendSender sender = new ResendSender(new ObjectMapper(), http);
    private final ResendSender.Email email = new ResendSender.Email("sender@example.test",
        "recipient@example.test", "Reset password", "Reset link", "password-reset/test");

    @Test
    void retriesTemporaryFailuresWithTheSameRequest() throws Exception {
        var unavailable = response(503);
        var accepted = response(200);
        when(http.send(any(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<Void>>any()))
            .thenReturn(unavailable, accepted);
        assertTrue(sender.send("test-key", email));
        var requests = org.mockito.ArgumentCaptor.forClass(HttpRequest.class);
        verify(http, times(2)).send(requests.capture(), any());
        assertSame(requests.getAllValues().get(0), requests.getAllValues().get(1));
        assertEquals(email.idempotencyKey(), requests.getValue().headers().firstValue("Idempotency-Key").orElseThrow());
    }

    @Test
    void doesNotRetryAnInvalidSendingCredential() throws Exception {
        var unauthorized = response(401);
        when(http.send(any(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<Void>>any()))
            .thenReturn(unauthorized);
        assertFalse(sender.send("test-key", email));
        verify(http).send(any(), any());
    }

    @SuppressWarnings("unchecked")
    private HttpResponse<Void> response(int status) {
        HttpResponse<Void> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(status);
        return response;
    }
}
