package com.spiceroute.common;

import com.spiceroute.security.AccountRegistration;
import com.spiceroute.security.PasswordResetTokens;
import com.spiceroute.security.SessionRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class DatabaseMaintenance {
    private final SessionRepository sessions;
    private final RateLimitRepository buckets;
    private final PasswordResetTokens resetTokens;
    private final AccountRegistration registration;

    public DatabaseMaintenance(SessionRepository sessions, RateLimitRepository buckets, PasswordResetTokens resetTokens,
                               AccountRegistration registration) {
        this.sessions = sessions;
        this.buckets = buckets;
        this.resetTokens = resetTokens;
        this.registration = registration;
    }

    @Scheduled(fixedDelay = 300000, initialDelay = 300000)
    @Transactional
    public void removeExpiredRecords() {
        Instant now = Instant.now();
        sessions.deleteExpired(now);
        resetTokens.deleteExpired(now);
        registration.deleteExpired(now);
        buckets.deleteExpired(now.minus(1, ChronoUnit.HOURS));
    }
}
