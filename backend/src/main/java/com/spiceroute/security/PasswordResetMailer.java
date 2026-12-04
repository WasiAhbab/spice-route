package com.spiceroute.security;

import com.spiceroute.common.ResendSender;
import java.net.URI;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class PasswordResetMailer {
    private static final Set<String> LOCAL_HOSTS = Set.of("localhost", "127.0.0.1", "[::1]");

    private final ResendSender resend;
    private final String key;
    private final String sender;
    private final String publicOrigin;

    PasswordResetMailer(ResendSender resend, @Value("${app.password-reset-email-key}") String key,
                        @Value("${app.password-reset-email-from}") String sender,
                        @Value("${app.public-url}") String publicUrl) {
        this.resend = resend;
        this.key = key.strip();
        this.sender = sender.strip();
        this.publicOrigin = validatedOrigin(publicUrl);
    }

    boolean configured() {
        return publicOrigin != null && !key.isBlank() && !sender.isBlank();
    }

    boolean send(String email, String token) {
        String link = publicOrigin + "/reset-password#" + token;
        String text = """
            We received a request to reset your Spice Route password.

            Open this link to choose a new password:
            %s

            The link expires in %d minutes and can be used once. After resetting your password,
            sign in again on each device.

            If you did not request a reset, you can ignore this email.
            """.formatted(link, PasswordRecovery.EXPIRY.toMinutes());
        return resend.send(key, new ResendSender.Email(sender, email, "Reset your Spice Route password",
            text, "password-reset/" + UUID.randomUUID()));
    }

    private static String validatedOrigin(String value) {
        try {
            URI uri = URI.create(value.strip().replaceAll("/+$", ""));
            if (uri.getHost() == null || uri.getRawUserInfo() != null || uri.getRawQuery() != null
                    || uri.getRawFragment() != null || !uri.getRawPath().isEmpty()) return null;
            boolean https = "https".equalsIgnoreCase(uri.getScheme());
            boolean local = "http".equalsIgnoreCase(uri.getScheme()) && LOCAL_HOSTS.contains(uri.getHost());
            return https || local ? uri.toASCIIString() : null;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }
}
