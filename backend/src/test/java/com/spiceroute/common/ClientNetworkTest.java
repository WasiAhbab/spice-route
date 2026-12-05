package com.spiceroute.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

class ClientNetworkTest {
    private static final String SECRET = "a-test-secret-unique-to-this-unit-test";
    private static final String PATH = "/api/auth/login";
    private static final String PEER = "192.0.2.12";
    private static final Instant NOW = Instant.parse("2026-12-05T12:00:00Z");
    private final ClientNetwork network = new ClientNetwork(SECRET, Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void differentClientsBehindTheSameProxyHaveDifferentStableSubjects() throws Exception {
        String first = subject("198.51.100.1");
        assertEquals(first, subject("198.51.100.1"));
        assertNotEquals(first, subject("198.51.100.2"));
        assertNotEquals(PEER, first);
    }

    @Test
    void usesTheSocketPeerWhenForwardedValuesAreUntrusted() throws Exception {
        var raw = request();
        raw.addHeader("X-Forwarded-For", "198.51.100.1");
        raw.addHeader("X-Vercel-Forwarded-For", "198.51.100.1");
        assertEquals(PEER, network.subject(raw));

        var forged = request();
        String validSignature = signed("198.51.100.1", NOW, PATH);
        char replacement = validSignature.endsWith("0") ? '1' : '0';
        forged.addHeader(ClientNetwork.HEADER, validSignature.substring(0, validSignature.length() - 1) + replacement);
        assertEquals(PEER, network.subject(forged));

        var overwritten = request();
        overwritten.addHeader(ClientNetwork.HEADER, signed("198.51.100.1", NOW, PATH));
        overwritten.addHeader(ClientNetwork.HEADER, signed("198.51.100.2", NOW, PATH));
        assertEquals(PEER, network.subject(overwritten));

        var valid = request();
        valid.addHeader(ClientNetwork.HEADER, signed("198.51.100.1", NOW, PATH));
        assertEquals(PEER, new ClientNetwork("", Clock.systemUTC()).subject(valid));
    }

    @Test
    void rejectsStaleAndMismatchedAttestations() throws Exception {
        for (String invalid : new String[] {
            signed("198.51.100.1", NOW.minusSeconds(61), PATH),
            signed("198.51.100.1", NOW.plusSeconds(11), PATH),
            signed("198.51.100.1", NOW, "/api/auth/register")
        }) {
            var request = request();
            request.addHeader(ClientNetwork.HEADER, invalid);
            assertEquals(PEER, network.subject(request));
        }

        var otherMethod = request();
        otherMethod.setMethod("GET");
        otherMethod.addHeader(ClientNetwork.HEADER, signed("198.51.100.1", NOW, PATH));
        assertEquals(PEER, network.subject(otherMethod));
    }

    private String subject(String ip) throws Exception {
        var request = request();
        request.addHeader(ClientNetwork.HEADER, signed(ip, NOW, PATH));
        return network.subject(request);
    }

    private static MockHttpServletRequest request() {
        var request = new MockHttpServletRequest("POST", PATH);
        request.setRemoteAddr(PEER);
        return request;
    }

    private static String signed(String ip, Instant timestamp, String path) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        var hex = HexFormat.of();
        String opaque = hex.formatHex(mac.doFinal(("spice-route:network:" + ip).getBytes(StandardCharsets.UTF_8)));
        String payload = "v1." + timestamp.getEpochSecond() + "." + opaque;
        return payload + "." + hex.formatHex(mac.doFinal((payload + "\nPOST\n" + path).getBytes(StandardCharsets.UTF_8)));
    }
}
