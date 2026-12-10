package com.spiceroute.tutorial;

import com.spiceroute.common.RateLimiter;
import com.spiceroute.security.AuthService;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth/tutorial-progress")
public class QuestProgressController {
  private final JdbcTemplate jdbc;
  private final RateLimiter limits;

  public QuestProgressController(JdbcTemplate jdbc, RateLimiter limits) {
    this.jdbc = jdbc;
    this.limits = limits;
  }

  record Progress(int generation, List<String> completed, String lesson) {}

  record Update(int generation, List<String> completed, String lesson) {}

  @GetMapping
  public Progress get(@AuthenticationPrincipal AuthService.Actor actor) {
    return jdbc
        .query(
            "select generation, completed, current_lesson from spice_quest_progress where user_id = ?",
            QuestProgressController::row,
            actor.id())
        .stream()
        .findFirst()
        .orElse(new Progress(0, List.of(), null));
  }

  @PatchMapping
  @Transactional
  public Progress update(
      @AuthenticationPrincipal AuthService.Actor actor, @RequestBody Update change) {
    limits.enforce("spice-quest-progress", actor.id().toString(), 120, Duration.ofMinutes(1));
    if (change.generation() < 0
        || change.completed() == null
        || change.completed().size() > 120
        || change.completed().stream()
            .anyMatch(id -> id == null || !id.matches("(guided|verified|skipped):[a-z0-9-]{1,48}"))
        || (change.lesson() != null && !change.lesson().matches("[a-z0-9-]{1,48}"))) {
      throw new IllegalArgumentException("Invalid tutorial progress");
    }
    initialize(actor.id());
    return jdbc
        .query(
            """
            update spice_quest_progress
            set completed = array(select distinct id from
                unnest(completed || string_to_array(?, ',')) as entry(id) order by id),
                current_lesson = coalesce(?, current_lesson)
            where user_id = ? and generation = ?
            returning generation, completed, current_lesson
            """,
            QuestProgressController::row,
            String.join(",", change.completed()),
            change.lesson(),
            actor.id(),
            change.generation())
        .stream()
        .findFirst()
        .orElseThrow(() ->
            new ResponseStatusException(
                HttpStatus.CONFLICT, "Tutorial progress was reset. Reload the latest progress."));
  }

  @PostMapping("/reset")
  @Transactional
  public Progress reset(@AuthenticationPrincipal AuthService.Actor actor) {
    limits.enforce("spice-quest-reset", actor.id().toString(), 8, Duration.ofMinutes(15));
    initialize(actor.id());
    return jdbc.queryForObject(
        """
        update spice_quest_progress set generation = generation + 1, completed = '{}', current_lesson = null
        where user_id = ? returning generation, completed, current_lesson
        """,
        QuestProgressController::row,
        actor.id());
  }

  private void initialize(UUID userId) {
    jdbc.update(
        "insert into spice_quest_progress(user_id) values (?) on conflict do nothing", userId);
  }

  private static Progress row(ResultSet result, int index) throws SQLException {
    String[] completed = (String[]) result.getArray("completed").getArray();
    return new Progress(
        result.getInt("generation"), Arrays.asList(completed), result.getString("current_lesson"));
  }
}
