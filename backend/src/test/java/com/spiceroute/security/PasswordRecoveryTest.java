package com.spiceroute.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.spiceroute.common.ResendSender;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest(properties = {
    "app.password-reset-email-key=test-mail-key",
    "app.password-reset-email-from=Spice Route <accounts@spice.example>",
    "app.public-url=https://workspace.spice.example"
})
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class PasswordRecoveryTest {
    private static final String OLD_PASSWORD = "Old password 2026";
    private static final String NEW_PASSWORD = "New password 2026";

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", postgres::getJdbcUrl);
        properties.add("spring.datasource.username", postgres::getUsername);
        properties.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AuthService auth;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean ResendSender resend;

    @Test
    void registrationCreatesTheOwnerOnlyAfterConfirmationAndCarriesThePlan() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        String signupResponse = requestRegistration(email.toUpperCase(java.util.Locale.ROOT));
        assertThrows(ResponseStatusException.class, () -> auth.login(new AuthService.Credentials(email, NEW_PASSWORD, null)));
        String token = deliveredToken(email, "/confirm-email");
        assertEquals(AuthService.hash(token), jdbc.queryForObject(
            "select token_hash from registration_links where email = ?", String.class, email));

        confirmRegistration(token, "short").andExpect(status().isBadRequest());
        confirmRegistration(token, NEW_PASSWORD).andExpect(status().isOk())
            .andExpect(cookie().exists(SessionAuthenticationFilter.COOKIE_NAME))
            .andExpect(jsonPath("$.role").value("OWNER")).andExpect(jsonPath("$.plan").value("PRO"));
        confirmRegistration(token, OLD_PASSWORD).andExpect(status().isGone());
        assertEquals("OWNER", auth.login(new AuthService.Credentials(email, NEW_PASSWORD, null)).role());

        clearInvocations(resend);
        assertEquals(signupResponse, requestRegistration(email));
        var message = ArgumentCaptor.forClass(ResendSender.Email.class);
        verify(resend).send(eq("test-mail-key"), message.capture());
        assertEquals(email, message.getValue().to());
        assertEquals("Sign in to your Spice Route account", message.getValue().subject());
        assertTrue(message.getValue().text().contains("https://workspace.spice.example/login"));
        assertTrue(message.getValue().text().contains("https://workspace.spice.example/forgot-password"));
        assertEquals(0, jdbc.queryForObject("select count(*) from registration_links where email = ?", Integer.class, email));
    }

    @Test
    void expiredRegistrationLinkCanBeReplaced() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        requestRegistration(email);
        String expired = deliveredToken(email, "/confirm-email");
        jdbc.update("update registration_links set expires_at = now() - interval '1 second' where email = ?", email);
        confirmRegistration(expired, NEW_PASSWORD).andExpect(status().isGone());

        clearInvocations(resend);
        requestRegistration(email);
        String replacement = deliveredToken(email, "/confirm-email");
        assertNotEquals(expired, replacement);
        confirmRegistration(replacement, NEW_PASSWORD).andExpect(status().isOk());
    }

    @Test
    void knownAndUnknownAddressesReceiveTheSameResponseAndOnlyTheOwnerGetsAResetLink() throws Exception {
        var owner = account("OWNER");
        var session = auth.login(owner);
        String expected = requestLink(owner.email().toUpperCase(java.util.Locale.ROOT));
        assertEquals(expected, requestLink(UUID.randomUUID() + "@example.test"));
        String token = deliveredToken(owner.email());
        assertEquals(AuthService.hash(token), jdbc.queryForObject("""
            select token_hash from password_reset_tokens where user_id = (select id from users where email = ?)
            """, String.class, owner.email()));
        verify(resend, after(150).times(1)).send(anyString(), any());

        mvc.perform(post("/api/auth/reset-password")
            .cookie(new jakarta.servlet.http.Cookie(SessionAuthenticationFilter.COOKIE_NAME, "stale"))
            .header("Origin", "http://localhost:3000").contentType("application/json")
            .content(json.writeValueAsString(Map.of("token", token, "password", NEW_PASSWORD))))
            .andExpect(status().isOk());
        assertEquals(410, submitReset(token, "Another password"));
        assertThrows(ResponseStatusException.class, () -> auth.require("Bearer " + session.token()));
        assertThrows(ResponseStatusException.class, () -> auth.login(owner));
        assertEquals("OWNER", auth.login(new AuthService.Credentials(owner.email(), NEW_PASSWORD, null)).role());
    }

    @Test
    void expiredLinksAndLinksIssuedBeforeARegularPasswordChangeAreRejected() throws Exception {
        var manager = account("MANAGER");
        String expired = requestAndCapture(manager.email());
        jdbc.update("update password_reset_tokens set expires_at = now() - interval '1 second' where token_hash = ?",
            AuthService.hash(expired));
        assertEquals(410, submitReset(expired, NEW_PASSWORD));

        clearInvocations(resend);
        String outstanding = requestAndCapture(manager.email());
        var session = auth.login(manager);
        auth.changePassword(auth.require("Bearer " + session.token()), OLD_PASSWORD, "Changed in settings");
        assertEquals(410, submitReset(outstanding, NEW_PASSWORD));
    }

    @Test
    void concurrentRequestsCanOnlyUseOneOfTheOutstandingLinks() throws Exception {
        var owner = account("OWNER");
        String first = requestAndCapture(owner.email());
        clearInvocations(resend);
        String second = requestAndCapture(owner.email());
        assertNotEquals(first, second);

        try (var pool = Executors.newFixedThreadPool(2)) {
            var one = pool.submit(() -> submitReset(first, NEW_PASSWORD));
            var two = pool.submit(() -> submitReset(second, "Different password"));
            assertEquals(List.of(200, 410), java.util.stream.Stream.of(
                one.get(10, TimeUnit.SECONDS), two.get(10, TimeUnit.SECONDS)).sorted().toList());
        }
        assertEquals(410, submitReset(first, OLD_PASSWORD));
        assertEquals(410, submitReset(second, OLD_PASSWORD));
    }

    @Test
    void adminWaiterAndSuspendedAccountsCannotRecoverThroughOwnerLogin() throws Exception {
        var admin = account("ADMIN");
        var waiter = account("WAITER");
        var suspended = account("MANAGER");
        jdbc.update("update users set owner_suspended = true where email = ?", suspended.email());

        String expected = requestLink(admin.email());
        assertEquals(expected, requestLink(waiter.email()));
        assertEquals(expected, requestLink(suspended.email()));
        verify(resend, after(250).never()).send(anyString(), any());
    }

    private AuthService.Credentials account(String role) {
        var credentials = new AuthService.Credentials(UUID.randomUUID() + "@example.test", OLD_PASSWORD, "Test " + role);
        auth.createUser(credentials, role);
        return credentials;
    }

    private String requestRegistration(String email) throws Exception {
        when(resend.send(anyString(), any())).thenReturn(true);
        return mvc.perform(post("/api/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("email", email, "plan", "PRO"))))
            .andExpect(status().isAccepted()).andExpect(jsonPath("$.ok").value(true))
            .andExpect(cookie().doesNotExist(SessionAuthenticationFilter.COOKIE_NAME))
            .andReturn().getResponse().getContentAsString();
    }

    private org.springframework.test.web.servlet.ResultActions confirmRegistration(String token, String password) throws Exception {
        return mvc.perform(post("/api/auth/confirm-registration").contentType("application/json")
            .cookie(new jakarta.servlet.http.Cookie(SessionAuthenticationFilter.COOKIE_NAME, "stale"))
            .header("Origin", "http://localhost:3000")
            .content(json.writeValueAsString(Map.of("token", token, "password", password, "name", "New owner"))));
    }

    private String requestLink(String email) throws Exception {
        when(resend.send(anyString(), any())).thenReturn(true);
        return mvc.perform(post("/api/auth/forgot-password").contentType("application/json")
            .content(json.writeValueAsString(Map.of("email", email))))
            .andExpect(status().isAccepted()).andExpect(jsonPath("$.ok").value(true))
            .andReturn().getResponse().getContentAsString();
    }

    private String requestAndCapture(String email) throws Exception {
        requestLink(email);
        return deliveredToken(email);
    }

    private String deliveredToken(String email) {
        return deliveredToken(email, "/reset-password");
    }

    private String deliveredToken(String email, String path) {
        var message = ArgumentCaptor.forClass(ResendSender.Email.class);
        verify(resend, timeout(3000)).send(eq("test-mail-key"), message.capture());
        assertEquals(email, message.getValue().to());
        String link = message.getValue().text().lines().filter(line -> line.startsWith("https://"))
            .findFirst().orElseThrow();
        URI url = URI.create(link);
        assertEquals("workspace.spice.example", url.getHost());
        assertEquals(path, url.getPath());
        assertNull(url.getQuery());
        assertTrue(url.getFragment().matches("[A-Za-z0-9_-]{43}"));
        return url.getFragment();
    }

    private int submitReset(String token, String password) throws Exception {
        return mvc.perform(post("/api/auth/reset-password").contentType("application/json")
            .content(json.writeValueAsString(Map.of("token", token, "password", password))))
            .andReturn().getResponse().getStatus();
    }
}
