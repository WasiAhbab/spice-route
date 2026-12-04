package com.spiceroute.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.server.ResponseStatusException;

public class SessionAuthenticationFilter extends OncePerRequestFilter {

    public static final String COOKIE_NAME = "spice_session";
    public static final String WAITER_COOKIE_NAME = "spice_waiter_session";
    public static final String WORKSPACE_HEADER = "X-Workspace-Scope";
    private final AuthService auth;
    private final List<String> allowedOrigins;

    public SessionAuthenticationFilter(AuthService auth, List<String> allowedOrigins) {
        this.auth = auth;
        this.allowedOrigins = allowedOrigins;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        // Gateway callbacks carry no session privileges; the billing service verifies them independently.
        if ("POST".equals(request.getMethod()) &&
                request.getRequestURI().matches("/api/billing/callback/(success|fail|cancel|ipn)")) {
            chain.doFilter(request,response);
            return;
        }
        String path = request.getRequestURI();
        String authorization = request.getHeader("Authorization");
        String cookieToken = cookieToken(request);
        boolean cookieSession = authorization == null && cookieToken != null;
        boolean mutation = !List.of("GET", "HEAD", "OPTIONS").contains(request.getMethod());
        String origin = request.getHeader("Origin");
        if (mutation && ((origin != null && !allowedOrigins.contains(origin))
                || "cross-site".equals(request.getHeader("Sec-Fetch-Site"))
                || (cookieSession && origin == null))) {
            reject(response, 403, "Request origin is not allowed");
            return;
        }
        if (cookieSession) authorization = "Bearer " + cookieToken;
        // A stale session must not prevent signing in again or using a public feedback link.
        boolean publicRoute = path.startsWith("/api/public/feedback/")
            || path.startsWith("/api/public/menu/photos/")
            || path.equals("/api/auth/login")
            || path.equals("/api/auth/admin/login")
            || path.equals("/api/auth/waiter/login")
            || path.equals("/api/auth/register")
            || path.equals("/api/auth/confirm-registration")
            || path.equals("/api/auth/forgot-password")
            || path.equals("/api/auth/reset-password");
        if (authorization != null && !publicRoute) {
            boolean optionalGuestCookie = cookieSession && path.startsWith("/api/public/");
            try {
                AuthService.Actor actor = auth.require(authorization);
                if (cookieSession && waiterWorkspace(request) != "WAITER".equals(actor.role())) {
                    if (!optionalGuestCookie) {
                        reject(response, 401, "Sign in again to continue in this workspace.");
                        return;
                    }
                } else {
                    var authentication = new UsernamePasswordAuthenticationToken(actor, null,
                        List.of(new SimpleGrantedAuthority("ROLE_" + actor.role())));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            } catch (ResponseStatusException exception) {
                if (!optionalGuestCookie) {
                    reject(response, 401, "Session expired. Sign in again.");
                    return;
                }
            }
        }
        chain.doFilter(request, response);
    }

    public static String cookieToken(HttpServletRequest request) {
        if (request.getCookies() != null) {
            String cookieName = sessionCookieName(request);
            for (Cookie cookie : request.getCookies()) {
                if (cookieName.equals(cookie.getName())) return cookie.getValue();
            }
        }
        return null;
    }

    private static String sessionCookieName(HttpServletRequest request) {
        return waiterWorkspace(request) ? WAITER_COOKIE_NAME : COOKIE_NAME;
    }

    private static boolean waiterWorkspace(HttpServletRequest request) {
        return "waiter".equals(request.getHeader(WORKSPACE_HEADER));
    }

    private void reject(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"message\":\"" + message + "\"}");
    }
}
