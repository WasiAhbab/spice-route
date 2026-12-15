package com.spiceroute.security;

import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class SecurityConfig {

  @Bean
  BCryptPasswordEncoder encoder() {
    return new BCryptPasswordEncoder();
  }

  private List<String> allowedOrigins(String origins) {
    return Arrays.stream(origins.split(","))
        .map(String::trim)
        .filter(value -> !value.isEmpty())
        .toList();
  }

  @Bean
  SecurityFilterChain chain(
      HttpSecurity http,
      AuthService auth,
      @Qualifier("corsConfigurationSource") CorsConfigurationSource cors,
      @Value("${app.allowed-origins}") String origins)
      throws Exception {
    return http
        // Cookie mutations are protected by explicit origin checks in the session filter.
        .csrf(config -> config.disable())
        .cors(config -> config.configurationSource(cors))
        .sessionManagement(config -> config.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .requestCache(config -> config.disable())
        .formLogin(config -> config.disable())
        .httpBasic(config -> config.disable())
        .logout(config -> config.disable())
        .exceptionHandling(config ->
            config
                .authenticationEntryPoint((request, response, exception) -> {
                  response.setStatus(401);
                  response.setContentType("application/json");
                  response.getWriter().write("{\"message\":\"Sign in to continue\"}");
                })
                .accessDeniedHandler((request, response, exception) -> {
                  response.setStatus(403);
                  response.setContentType("application/json");
                  response.getWriter().write("{\"message\":\"Access denied\"}");
                }))
        .authorizeHttpRequests(rules ->
            rules
                .requestMatchers(HttpMethod.OPTIONS, "/**")
                .permitAll()
                .requestMatchers(
                    HttpMethod.POST,
                    "/api/auth/register",
                    "/api/auth/login",
                    "/api/auth/admin/login",
                    "/api/auth/waiter/login",
                    "/api/auth/confirm-registration",
                    "/api/auth/forgot-password",
                    "/api/auth/reset-password")
                .permitAll()
                .requestMatchers(
                    "/api/public/feedback/**",
                    "/api/public/menu/**",
                    "/api/public/orders/**",
                    "/actuator/health",
                    "/error")
                .permitAll()
                .requestMatchers(HttpMethod.POST, "/api/billing/callback/*")
                .permitAll()
                .requestMatchers("/api/billing/admin")
                .hasRole("ADMIN")
                .requestMatchers("/api/billing/**")
                .hasRole("OWNER")
                .requestMatchers("/api/manage/admin/**")
                .hasRole("ADMIN")
                .requestMatchers("/api/manage/subscription/**")
                .hasRole("OWNER")
                .requestMatchers(HttpMethod.GET, "/api/qr/table/*")
                .hasAnyRole("OWNER", "MANAGER", "WAITER")
                .requestMatchers(HttpMethod.GET, "/api/qr/branch/*")
                .hasAnyRole("OWNER", "MANAGER")
                .requestMatchers("/api/manage/**", "/api/analytics/**", "/api/menu/**")
                .hasAnyRole("OWNER", "MANAGER")
                .requestMatchers("/api/staff/**")
                .hasAnyRole("OWNER", "MANAGER")
                .requestMatchers("/api/orders/**")
                .hasAnyRole("OWNER", "MANAGER", "WAITER")
                .requestMatchers(
                    "/api/auth/me",
                    "/api/auth/logout",
                    "/api/auth/profile",
                    "/api/auth/password",
                    "/api/auth/tutorial-progress",
                    "/api/auth/tutorial-progress/reset")
                .authenticated()
                .anyRequest()
                .denyAll())
        .addFilterBefore(
            new SessionAuthenticationFilter(auth, allowedOrigins(origins)),
            UsernamePasswordAuthenticationFilter.class)
        .build();
  }

  @Bean
  CorsConfigurationSource corsConfigurationSource(@Value("${app.allowed-origins}") String origins) {
    CorsConfiguration configuration = new CorsConfiguration();
    configuration.setAllowedOrigins(allowedOrigins(origins));
    configuration.setAllowedMethods(List.of("GET", "POST", "PATCH", "DELETE", "OPTIONS"));
    configuration.setAllowedHeaders(
        List.of(
            "Authorization",
            "Content-Type",
            "X-Session-Mode",
            SessionAuthenticationFilter.WORKSPACE_HEADER,
            "Idempotency-Key"));
    configuration.setAllowCredentials(true);
    configuration.setMaxAge(600L);
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    CorsConfiguration callback = new CorsConfiguration();
    callback.setAllowedOrigins(List.of("https://sandbox.sslcommerz.com"));
    callback.setAllowedMethods(List.of("POST", "OPTIONS"));
    callback.setAllowedHeaders(List.of("Content-Type"));
    callback.setAllowCredentials(false);
    source.registerCorsConfiguration("/api/billing/callback/**", callback);
    source.registerCorsConfiguration("/**", configuration);
    return source;
  }
}
