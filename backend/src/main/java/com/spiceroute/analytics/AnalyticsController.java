package com.spiceroute.analytics;

import com.spiceroute.security.AuthService;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {

  private final AnalyticsService analytics;
  private final OverviewService overview;
  private final SummaryService summaries;

  public AnalyticsController(
      AnalyticsService analytics, OverviewService overview, SummaryService summaries) {
    this.analytics = analytics;
    this.overview = overview;
    this.summaries = summaries;
  }

  @GetMapping("/overview")
  Object overview(
      @AuthenticationPrincipal AuthService.Actor actor,
      @RequestParam LocalDate from,
      @RequestParam LocalDate to,
      @RequestParam(required = false) UUID restaurant,
      @RequestParam(required = false) UUID branch,
      @RequestParam(required = false) UUID table,
      @RequestParam(required = false) Integer rating) {
    return overview.summarize(
        actor, new OverviewService.Filter(from, to, restaurant, branch, table, rating));
  }

  @GetMapping("/feedback")
  Object feedback(
      @AuthenticationPrincipal AuthService.Actor actor,
      @RequestParam UUID branch,
      @RequestParam LocalDate from,
      @RequestParam LocalDate to,
      @RequestParam(required = false) Integer rating,
      @RequestParam(required = false) UUID table) {
    return analytics.feedback(actor, branch, from, to, rating, table);
  }

  @PatchMapping("/feedback/{id}/review")
  Object review(
      @AuthenticationPrincipal AuthService.Actor actor,
      @RequestParam UUID branch,
      @PathVariable UUID id,
      @RequestBody AnalyticsService.Review entry) {
    analytics.review(actor, branch, id, entry);
    return java.util.Map.of("ok", true);
  }

  @GetMapping("/comparison")
  Object compare(@AuthenticationPrincipal AuthService.Actor actor) {
    return analytics.comparison(actor);
  }

  @GetMapping("/summary/latest")
  Object latest(
      @AuthenticationPrincipal AuthService.Actor actor,
      @RequestParam UUID branch,
      @RequestParam LocalDate from,
      @RequestParam LocalDate to) {
    return summaries.latest(actor, branch, from, to);
  }

  @GetMapping("/summary/history")
  Object history(@AuthenticationPrincipal AuthService.Actor actor, @RequestParam UUID branch) {
    return summaries.history(actor, branch);
  }

  @PostMapping("/summary")
  Object summary(
      @AuthenticationPrincipal AuthService.Actor actor,
      @RequestParam UUID branch,
      @RequestParam LocalDate from,
      @RequestParam LocalDate to)
      throws Exception {
    return summaries.generate(actor, branch, from, to);
  }
}
