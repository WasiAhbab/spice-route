package com.spiceroute.subscription;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spiceroute.security.AuthService;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/manage/subscription")
public class WorkspaceBackupController {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public WorkspaceBackupController(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @GetMapping("/backup")
    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public void backup(@AuthenticationPrincipal AuthService.Actor actor, HttpServletResponse response) throws IOException {
        if (!"OWNER".equals(actor.role())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        response.setContentType("application/json");
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Content-Disposition", "attachment; filename=spice-route-backup.json");

        // Export the owner's original data, not only the rows currently inside plan limits.
        try (JsonGenerator out = json.getFactory().createGenerator(response.getOutputStream())) {
            out.writeStartObject();
            out.writeNumberField("formatVersion", 1);
            UUID owner = actor.id();
            rows(out, "restaurants", "SELECT to_jsonb(r)::text FROM restaurants r WHERE r.owner_id=?", owner);
            rows(out, "branches", "SELECT to_jsonb(b)::text FROM branches b JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?", owner);
            rows(out, "tables", "SELECT to_jsonb(t)::text FROM restaurant_tables t JOIN branches b ON b.id=t.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?", owner);
            rows(out, "feedback", "SELECT to_jsonb(f)::text FROM feedback f JOIN restaurant_tables t ON t.id=f.table_id JOIN branches b ON b.id=t.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?", owner);
            rows(out, "aiReports", "SELECT to_jsonb(a)::text FROM ai_summaries a JOIN branches b ON b.id=a.branch_id JOIN restaurants r ON r.id=b.restaurant_id WHERE r.owner_id=?", owner);
            out.writeEndObject();
        }
    }

    private void rows(JsonGenerator out, String key, String sql, UUID owner) throws IOException {
        out.writeArrayFieldStart(key);
        try {
            jdbc.query(connection -> {
                var statement = connection.prepareStatement(sql);
                statement.setObject(1, owner);
                statement.setFetchSize(200);
                return statement;
            }, (org.springframework.jdbc.core.RowCallbackHandler) row -> {
                try { out.writeRawValue(row.getString(1)); }
                catch (IOException failure) { throw new java.io.UncheckedIOException(failure); }
            });
        } catch (java.io.UncheckedIOException failure) {
            throw failure.getCause();
        }
        out.writeEndArray();
    }
}
