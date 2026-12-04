package com.spiceroute.security;

import jakarta.annotation.PreDestroy;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
class PasswordRecovery {
    static final Duration EXPIRY = Duration.ofMinutes(30);
    private static final Logger log = LoggerFactory.getLogger(PasswordRecovery.class);

    private final UserRepository users;
    private final PasswordResetTokens tokens;
    private final AccountMailer mailer;
    private final TransactionTemplate transaction;
    private final SecureRandom random = new SecureRandom();
    private final ThreadPoolExecutor deliveries = new ThreadPoolExecutor(2, 2, 0, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(64), Thread.ofPlatform().name("password-reset-", 0).factory());

    PasswordRecovery(UserRepository users, PasswordResetTokens tokens, AccountMailer mailer,
                     PlatformTransactionManager transactions) {
        this.users = users;
        this.tokens = tokens;
        this.mailer = mailer;
        this.transaction = new TransactionTemplate(transactions);
    }

    boolean requireDelivery() {
        if (!mailer.configured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Password recovery email has not been set up for this server.");
        }
        if (mailer.usesLocalInbox() && !mailer.inboxReady()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Start the local email inbox, then try again.");
        }
        return mailer.usesLocalInbox();
    }

    void request(String email) {
        try {
            // Do account lookup and delivery off the request thread for both known and unknown addresses.
            deliveries.execute(() -> issueAndSend(email));
        } catch (RejectedExecutionException busy) {
            throw unavailable();
        }
    }

    private void issueAndSend(String email) {
        try {
            byte[] bytes = new byte[32];
            random.nextBytes(bytes);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
            String recipient = transaction.execute(status -> users.lockActiveByEmail(email)
                .filter(AuthService::canRecoverPassword)
                .map(user -> {
                    tokens.save(AuthService.hash(token), user.getId(), Instant.now().plus(EXPIRY));
                    return user.getEmail();
                }).orElse(null));

            if (recipient != null && !mailer.sendPasswordReset(recipient, token)) {
                log.warn("Password reset email was not accepted for delivery");
            }
        } catch (RuntimeException failure) {
            log.warn("Password recovery job failed: {}", failure.getClass().getSimpleName());
        }
    }

    private ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
            "Password recovery email is temporarily unavailable. Try again later.");
    }

    @PreDestroy
    void stop() {
        deliveries.shutdownNow();
    }
}
