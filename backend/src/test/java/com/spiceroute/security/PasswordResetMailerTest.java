package com.spiceroute.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.spiceroute.common.ResendSender;
import org.junit.jupiter.api.Test;

class PasswordResetMailerTest {
    private final ResendSender resend = mock(ResendSender.class);
    private final GmailResetSender gmail = mock(GmailResetSender.class);
    private final LocalResetInbox inbox = mock(LocalResetInbox.class);

    @Test
    void localInboxRequiresAnOptInAndALoopbackFrontend() {
        String loopback = "http://localhost:3000";
        assertFalse(new PasswordResetMailer(resend, gmail, inbox, "", "", loopback, false).configured());
        assertTrue(new PasswordResetMailer(resend, gmail, inbox, "", "", loopback, true).usesLocalInbox());

        var publicHost = new PasswordResetMailer(resend, gmail, inbox, "", "", "https://spice.example", true);
        assertFalse(publicHost.usesLocalInbox());
        assertFalse(publicHost.configured());
    }

    @Test
    void configuredResendTakesPriorityOverTheLocalInbox() {
        var mailer = new PasswordResetMailer(resend, gmail, inbox, "test-key", "accounts@spice.example",
            "http://127.0.0.1:3000", true);
        assertFalse(mailer.usesLocalInbox());
        assertTrue(mailer.configured());
    }

    @Test
    void routesHostedRecoveryToConfiguredGmailWithoutADomain() {
        when(gmail.configured()).thenReturn(true);
        var mailer = new PasswordResetMailer(resend, gmail, inbox, "", "", "https://spice.example", true);
        assertTrue(mailer.configured());
        assertFalse(mailer.usesLocalInbox());
        String link = "https://spice.example/reset-password#test-token";
        when(gmail.send("owner@example.test", link)).thenReturn(true);
        assertTrue(mailer.send("owner@example.test", "test-token"));
        verifyNoInteractions(resend, inbox);
    }

}
