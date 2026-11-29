package com.spiceroute.subscription;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;

/** Effective entitlement and renewal dates at a single server-side instant. */
public record SubscriptionWindow(Plan plan, OffsetDateTime expiresAt, OffsetDateTime checkedAt) {
    public static final int RENEWAL_DAYS = 5;
    public static final int GRACE_DAYS = 7;
    private static final ZoneId ZONE = ZoneId.of("Asia/Dhaka");

    public static SubscriptionWindow at(Plan storedPlan, OffsetDateTime expiry, OffsetDateTime now) {
        if (storedPlan == null || storedPlan == Plan.FREE || expiry == null || !expiry.plusHours(24L * GRACE_DAYS).isAfter(now)) {
            return new SubscriptionWindow(Plan.FREE, null, now);
        }

        return new SubscriptionWindow(storedPlan, expiry, now);
    }

    public boolean inGrace() {
        return expiresAt != null && !checkedAt.isBefore(expiresAt);
    }

    public OffsetDateTime graceEndsAt() {
        return expiresAt == null ? null : expiresAt.plusHours(24L * GRACE_DAYS);
    }

    public OffsetDateTime renewalOpensAt() {
        return expiresAt == null ? null : expiresAt.minusDays(RENEWAL_DAYS);
    }

    public boolean renewalAvailable() {
        return expiresAt != null && !checkedAt.isBefore(renewalOpensAt());
    }

    public long daysRemaining() {
        if (expiresAt == null) {
            return 0;
        }

        return Math.max(0, (long) Math.ceil(Duration.between(checkedAt, expiresAt).toMillis() / 86_400_000.0));
    }

    public boolean canPurchase(Plan requested) {
        if (requested == null || requested == Plan.FREE || requested.ordinal() < plan.ordinal()) {
            return false;
        }

        return requested != plan || renewalAvailable();
    }

    public OffsetDateTime nextExpiry(Plan requested) {
        if (!canPurchase(requested)) {
            throw new IllegalArgumentException("Subscription purchase is not eligible");
        }

        // Renew from the old expiry, not from payment day; upgrades start a new period.
        OffsetDateTime start = requested == plan ? expiresAt : checkedAt;
        return start.atZoneSameInstant(ZONE).toOffsetDateTime().plusMonths(1);
    }
}
