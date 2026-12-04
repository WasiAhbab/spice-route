package com.spiceroute.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.spiceroute.common.ResendSender;
import org.junit.jupiter.api.Test;

class AccountMailerTest {
    private final ResendSender resend = mock(ResendSender.class);
    private final GmailLinkSender gmail = mock(GmailLinkSender.class);
    private final LocalResetInbox inbox = mock(LocalResetInbox.class);

    @Test
    void localInboxRequiresAnOptInAndALoopbackFrontend() {
        String loopback = "http://localhost:3000";
        assertFalse(new AccountMailer(resend, gmail, inbox, "", "", loopback, false).configured());
        assertTrue(new AccountMailer(resend, gmail, inbox, "", "", loopback, true).usesLocalInbox());

        var publicHost = new AccountMailer(resend, gmail, inbox, "", "", "https://spice.example", true);
        assertFalse(publicHost.usesLocalInbox());
        assertFalse(publicHost.configured());
    }

    @Test
    void configuredResendTakesPriorityOverTheLocalInbox() {
        var mailer = new AccountMailer(resend, gmail, inbox, "test-key", "accounts@spice.example",
            "http://127.0.0.1:3000", true);
        assertFalse(mailer.usesLocalInbox());
        assertTrue(mailer.configured());
    }

    @Test
    void routesAccountEmailsToConfiguredGmail() {
        when(gmail.configured()).thenReturn(true);
        var mailer = new AccountMailer(resend, gmail, inbox, "", "", "https://spice.example", true);
        assertTrue(mailer.configured());
        assertFalse(mailer.usesLocalInbox());
        String resetLink = "https://spice.example/reset-password#test-token";
        String registrationLink = "https://spice.example/confirm-email#test-token";
        String signInLink = "https://spice.example/login";
        when(gmail.send("owner@example.test", resetLink)).thenReturn(true);
        when(gmail.send("owner@example.test", registrationLink)).thenReturn(true);
        when(gmail.send("owner@example.test", signInLink)).thenReturn(true);
        assertTrue(mailer.sendPasswordReset("owner@example.test", "test-token"));
        assertTrue(mailer.sendRegistration("owner@example.test", "test-token"));
        assertTrue(mailer.sendExistingAccountNotice("owner@example.test"));
        verifyNoInteractions(resend, inbox);
    }

}
