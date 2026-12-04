package com.spiceroute.security;

import jakarta.servlet.http.HttpServletRequest;
import com.spiceroute.common.RateLimiter;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService auth;
    private final boolean secureCookies;
    private final RateLimiter rateLimiter;
    private final PasswordRecovery recovery;
    private final AccountRegistration registration;

    public AuthController(AuthService auth, RateLimiter rateLimiter, PasswordRecovery recovery,
                          AccountRegistration registration, @Value("${app.secure-cookies}") boolean secureCookies) {
        this.auth = auth;
        this.rateLimiter = rateLimiter;
        this.recovery = recovery;
        this.registration = registration;
        this.secureCookies = secureCookies;
    }

    @PostMapping("/register")
    ResponseEntity<?> register(@RequestBody AccountRegistration.Request entry, HttpServletRequest request) {
        rateLimiter.enforce("register-network", request.getRemoteAddr(), 30, Duration.ofHours(1));
        String email = AccountRegistration.validateEmail(entry.email());
        rateLimiter.enforce("register-email", email, 4, Duration.ofHours(1));
        return ResponseEntity.accepted().body(Map.of("ok", true, "localInbox", registration.sendLink(email, entry.plan())));
    }

    @PostMapping("/confirm-registration")
    ResponseEntity<?> confirmRegistration(@RequestBody AccountRegistration.Confirmation entry,
                                         @RequestHeader(value = "X-Session-Mode", required = false) String mode,
                                         HttpServletRequest request) {
        rateLimiter.enforce("confirm-registration-network", request.getRemoteAddr(), 40, Duration.ofMinutes(15));
        var result = registration.complete(entry);
        var session = result.session();
        var body = new HashMap<String, Object>();
        body.put("name", session.name());
        body.put("role", session.role());
        if (result.plan() != null) body.put("plan", result.plan());
        if ("bearer".equals(mode)) {
            body.put("token", session.token());
            return ResponseEntity.ok(body);
        }
        return sessionResponse(session, body);
    }

    @PostMapping("/login")
    ResponseEntity<?> login(@RequestBody AuthService.Credentials credentials,
                            @RequestHeader(value = "X-Session-Mode", required = false) String mode, HttpServletRequest request) {
        limitLogin(credentials, request);
        return respond(auth.login(credentials), mode);
    }

    @PostMapping("/admin/login")
    ResponseEntity<?> adminLogin(@RequestBody AuthService.Credentials credentials,
                                 @RequestHeader(value = "X-Session-Mode", required = false) String mode,
                                 HttpServletRequest request) {
        limitLogin(credentials, request);
        return respond(auth.loginAdmin(credentials), mode);
    }

    @PostMapping("/waiter/login")
    ResponseEntity<?> waiterLogin(@RequestBody AuthService.Credentials credentials,
                                  @RequestHeader(value = "X-Session-Mode", required = false) String mode,
                                  HttpServletRequest request) {
        limitLogin(credentials, request);
        return respond(auth.loginWaiter(credentials), mode);
    }

    private void limitLogin(AuthService.Credentials credentials, HttpServletRequest request) {
        // Share the rate-limit buckets so switching sign-in routes cannot bypass them.
        rateLimiter.enforce("login-network", request.getRemoteAddr(), 100, Duration.ofMinutes(15));
        if (credentials != null && credentials.email() != null) {
            rateLimiter.enforce("login-account", credentials.email().trim().toLowerCase(java.util.Locale.ROOT), 10, Duration.ofMinutes(15));
        }
    }

    record RecoveryRequest(String email) {}
    record RecoveryConfirmation(String token, String password) {}

    @PostMapping("/forgot-password")
    ResponseEntity<?> forgotPassword(@RequestBody RecoveryRequest entry, HttpServletRequest request) {
        rateLimiter.enforce("forgot-password-network", request.getRemoteAddr(), 60, Duration.ofMinutes(15));
        if (entry.email() == null || entry.email().length() > 254) {
            throw new IllegalArgumentException("Enter a valid email address");
        }
        String email = AuthService.normalizeEmail(entry.email());
        if (!email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) {
            throw new IllegalArgumentException("Enter a valid email address");
        }
        boolean localInbox = recovery.requireDelivery();
        var accepted = ResponseEntity.accepted().body(Map.of("ok", true, "localInbox", localInbox));
        try {
            rateLimiter.enforce("forgot-password-account", email, 3, PasswordRecovery.EXPIRY);
        } catch (ResponseStatusException limit) {
            if (!HttpStatus.TOO_MANY_REQUESTS.equals(limit.getStatusCode())) throw limit;
            // The per-address limit stays private, just like account existence.
            return accepted;
        }
        recovery.request(email);
        return accepted;
    }

    @PostMapping("/reset-password")
    Object resetPassword(@RequestBody RecoveryConfirmation entry, HttpServletRequest request) {
        rateLimiter.enforce("reset-password-network", request.getRemoteAddr(), 40, Duration.ofMinutes(15));
        auth.resetPassword(entry.token(), entry.password());
        return Map.of("ok", true);
    }

    @GetMapping("/me")
    Object me(@AuthenticationPrincipal AuthService.Actor actor) {
        return Map.of("id", actor.id(), "name", actor.name(), "role", actor.role());
    }

    @PostMapping("/logout")
    ResponseEntity<?> logout(@AuthenticationPrincipal AuthService.Actor actor, HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        if (header == null) header = "Bearer " + SessionAuthenticationFilter.cookieToken(request);
        auth.logout(header);
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, expiredCookie(actor.role()))
            .body(Map.of("ok", true));
    }

    public record ProfileUpdate(String name) {}
    public record PasswordUpdate(String currentPassword, String newPassword) {}

    @org.springframework.web.bind.annotation.PatchMapping("/profile")
    Object profile(@AuthenticationPrincipal AuthService.Actor actor, @RequestBody ProfileUpdate entry) {
        auth.updateProfile(actor, entry.name());
        return Map.of("name", entry.name().strip(), "role", actor.role());
    }

    @PostMapping("/password")
    ResponseEntity<?> password(@AuthenticationPrincipal AuthService.Actor actor,
                               @RequestBody PasswordUpdate entry) {
        rateLimiter.enforce("password-user", actor.id().toString(), 5, Duration.ofMinutes(15));
        auth.changePassword(actor, entry.currentPassword(), entry.newPassword());
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, expiredCookie(actor.role()))
            .body(Map.of("ok", true));
    }

    private ResponseEntity<?> respond(AuthService.Session session, String mode) {
        if ("bearer".equals(mode)) return ResponseEntity.ok(session);
        return sessionResponse(session, Map.of("name", session.name(), "role", session.role()));
    }

    private ResponseEntity<?> sessionResponse(AuthService.Session session, Map<String, Object> body) {
        return ResponseEntity.ok()
            .header(HttpHeaders.SET_COOKIE, cookie(session.role(), session.token(), Duration.ofHours(12)).toString())
            .body(body);
    }

    private String expiredCookie(String role) {
        return cookie(role, "", Duration.ZERO).toString();
    }

    private ResponseCookie cookie(String role, String token, Duration age) {
        String name = "WAITER".equals(role)
            ? SessionAuthenticationFilter.WAITER_COOKIE_NAME
            : SessionAuthenticationFilter.COOKIE_NAME;
        return ResponseCookie.from(name, token)
            .httpOnly(true).secure(secureCookies).sameSite("Lax").path("/").maxAge(age).build();
    }
}
