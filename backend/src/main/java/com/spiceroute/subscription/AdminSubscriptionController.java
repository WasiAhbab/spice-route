package com.spiceroute.subscription;

import com.spiceroute.security.AuthService;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/manage/admin/subscriptions")
public class AdminSubscriptionController {
    private final JdbcTemplate jdbc;
    public AdminSubscriptionController(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    @GetMapping
    List<Map<String,Object>> list(@AuthenticationPrincipal AuthService.Actor actor,
                                  @RequestParam(defaultValue="0") int page) {
        if(!"ADMIN".equals(actor.role())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if(page<0) throw new IllegalArgumentException("Invalid page");
        return jdbc.queryForList("""
            SELECT u.id,u.name,e.plan,e.lifecycle,
                s.expires_at,u.active
            FROM users u LEFT JOIN subscriptions s ON s.owner_id=u.id
            JOIN workspace_entitlements e ON e.owner_id=u.id
            WHERE u.role='OWNER' ORDER BY u.name,u.id LIMIT 50 OFFSET ?
            """,(long)page*50);
    }
}
