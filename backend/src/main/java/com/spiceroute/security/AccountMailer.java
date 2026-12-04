package com.spiceroute.security;

import com.spiceroute.common.ResendSender;
import java.net.URI;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class AccountMailer {
    private static final Set<String> LOCAL_HOSTS = Set.of("localhost", "127.0.0.1", "[::1]");

    private final ResendSender resend;
    private final GmailLinkSender gmail;
    private final LocalResetInbox inbox;
    private final boolean localInbox;
    private final String key;
    private final String sender;
    private final String publicOrigin;

    AccountMailer(ResendSender resend, GmailLinkSender gmail, LocalResetInbox inbox,
                        @Value("${app.password-reset-email-key}") String key,
                        @Value("${app.password-reset-email-from}") String sender,
                        @Value("${app.public-url}") String publicUrl,
                        @Value("${app.password-reset-local-inbox:false}") boolean enableLocalInbox) {
        this.resend = resend;
        this.gmail = gmail;
        this.inbox = inbox;
        this.key = key.strip();
        this.sender = sender.strip();
        this.publicOrigin = validatedOrigin(publicUrl);
        this.localInbox = enableLocalInbox && publicOrigin != null
            && LOCAL_HOSTS.contains(URI.create(publicOrigin).getHost())
            && !gmail.configured() && !resendConfigured();
    }

    boolean configured() {
        return publicOrigin != null && (localInbox || gmail.configured() || resendConfigured());
    }

    private boolean resendConfigured() {
        return !key.isBlank() && !sender.isBlank();
    }

    boolean usesLocalInbox() {
        return localInbox;
    }

    boolean inboxReady() {
        return inbox.ready();
    }

    boolean sendPasswordReset(String email, String token) {
        String link = publicOrigin + "/reset-password#" + token;
        String text = """
            We received a request to reset your Spice Route password.

            Open this link to choose a new password:
            %s

            The link expires in %d minutes and can be used once. After resetting your password,
            sign in again on each device.

            If you did not request a reset, you can ignore this email.
            """.formatted(link, PasswordRecovery.EXPIRY.toMinutes());
        return send(email, link, "Reset your Spice Route password", text, "password-reset");
    }

    boolean sendRegistration(String email, String token) {
        String link = publicOrigin + "/confirm-email#" + token;
        String text = """
            Confirm your email to create your Spice Route workspace.

            Open this link to set your password and finish signing up:
            %s

            This single-use link expires in 24 hours. If you did not request it, you can ignore this email.
            """.formatted(link);
        return send(email, link, "Confirm your Spice Route email", text, "registration");
    }

    boolean sendExistingAccountNotice(String email) {
        String link = publicOrigin + "/login";
        String text = """
            A sign-up request was made for this email. An account already exists on Spice Route.

            Sign in to your account:
            %s

            If you forgot your password, visit:
            %s/forgot-password

            If you didn’t request help signing in, you can ignore this email.
            """.formatted(link, publicOrigin);
        return send(email, link, "Sign in to your Spice Route account", text, "existing-account");
    }

    private boolean send(String email, String link, String subject, String text, String purpose) {
        if (gmail.configured()) return gmail.send(email, link);
        if (localInbox) return inbox.send(email, subject, text);
        return resend.send(key, new ResendSender.Email(sender, email, subject,
            text, purpose + "/" + UUID.randomUUID()));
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
