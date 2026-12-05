package com.spiceroute.common;

import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.HexFormat;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Resolves a signed network identity from the frontend proxy without trusting forwarding headers. */
@Component
public class ClientNetwork {
    static final String HEADER = "X-Spice-Client-Network";
    private static final long MAX_AGE_SECONDS = 60;
    private static final long MAX_CLOCK_SKEW_SECONDS = 10;
    private static final Pattern SIGNED = Pattern.compile("(v1\\.([0-9]{10})\\.([0-9a-f]{64}))\\.([0-9a-f]{64})");
    private final SecretKeySpec key;
    private final Clock clock;

    @Autowired
    public ClientNetwork(@Value("${app.rate-limit-proxy-secret:}") String secret) {
        this(secret, Clock.systemUTC());
    }

    ClientNetwork(String secret, Clock clock) {
        if (!secret.isBlank() && secret.length() < 32) {
            throw new IllegalArgumentException("RATE_LIMIT_PROXY_SECRET must have at least 32 characters");
        }
        this.key = secret.isBlank() ? null : new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        this.clock = clock;
    }

    String subject(HttpServletRequest request) {
        var headers = request.getHeaders(HEADER);
        if (key == null || headers == null || !headers.hasMoreElements()) return request.getRemoteAddr();
        var signed = SIGNED.matcher(headers.nextElement());
        if (headers.hasMoreElements() || !signed.matches()) return request.getRemoteAddr();

        long issuedAt = Long.parseLong(signed.group(2));
        long age = clock.instant().getEpochSecond() - issuedAt;
        if (age < -MAX_CLOCK_SKEW_SECONDS || age > MAX_AGE_SECONDS) return request.getRemoteAddr();

        String message = signed.group(1) + "\n" + request.getMethod() + "\n" + request.getRequestURI();
        byte[] signature = HexFormat.of().parseHex(signed.group(4));
        return MessageDigest.isEqual(signature, sign(message)) ? "edge:" + signed.group(3) : request.getRemoteAddr();
    }

    private byte[] sign(String message) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            return mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException error) {
            throw new IllegalStateException("Unable to verify the proxy network identity", error);
        }
    }
}
