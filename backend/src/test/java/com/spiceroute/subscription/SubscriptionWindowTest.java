package com.spiceroute.subscription;

import static org.junit.jupiter.api.Assertions.*;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;

class SubscriptionWindowTest {
    private final OffsetDateTime expiry = OffsetDateTime.parse("2027-01-26T17:00:00+06:00");

    @Test
    void renewalOpensExactlyFiveDaysBeforeExpiry() {
        var before = SubscriptionWindow.at(Plan.PRO, expiry, expiry.minusDays(5).minusNanos(1));
        var boundary = SubscriptionWindow.at(Plan.PRO, expiry, expiry.minusDays(5));

        assertFalse(before.canPurchase(Plan.PRO));
        assertTrue(boundary.canPurchase(Plan.PRO));
        assertEquals(5, boundary.daysRemaining());
        assertEquals(expiry.plusMonths(1), boundary.nextExpiry(Plan.PRO));
    }

    @Test
    void expiryFallsBackToFreeAndReactivationStartsNow() {
        var expired = SubscriptionWindow.at(Plan.PRO, expiry, expiry.plusDays(7));

        assertEquals(Plan.FREE, expired.plan());
        assertFalse(expired.renewalAvailable());
        assertTrue(expired.canPurchase(Plan.PRO));
        assertFalse(expired.canPurchase(Plan.FREE));
        assertEquals(expiry.plusDays(7).plusMonths(1), expired.nextExpiry(Plan.PRO));
    }

    @Test
    void graceIsExactlySevenDaysAndRenewalUsesOriginalExpiry() {
        var start = SubscriptionWindow.at(Plan.PRO, expiry, expiry);
        var end = SubscriptionWindow.at(Plan.PRO, expiry, expiry.plusDays(7).minusNanos(1));
        assertTrue(start.inGrace());
        assertTrue(end.inGrace());
        assertEquals(Plan.PRO, end.plan());
        assertTrue(end.renewalAvailable());
        assertEquals(expiry.plusMonths(1), end.nextExpiry(Plan.PRO));
        assertEquals(Plan.FREE, SubscriptionWindow.at(Plan.PRO, expiry, expiry.plusDays(7)).plan());
    }

    @Test
    void upgradesRemainAvailableAndDowngradesWaitUntilExpiry() {
        var now = expiry.minusDays(20);
        var active = SubscriptionWindow.at(Plan.PRO, expiry, now);

        assertTrue(active.canPurchase(Plan.ENTERPRISE));
        assertFalse(active.canPurchase(Plan.FREE));
        assertEquals(now.plusMonths(1), active.nextExpiry(Plan.ENTERPRISE));
    }

    @Test
    void renewalsUseCalendarMonthsInDhakaTime() {
        var monthEnd = OffsetDateTime.parse("2027-01-31T17:00:00+06:00");
        var active = SubscriptionWindow.at(Plan.PRO, monthEnd, monthEnd.minusDays(2));

        assertEquals(OffsetDateTime.parse("2027-02-28T17:00:00+06:00"), active.nextExpiry(Plan.PRO));
    }
}
