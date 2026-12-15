package com.spiceroute.analytics;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spiceroute.common.RateLimiter;
import com.spiceroute.feedback.FeedbackView;
import com.spiceroute.security.AuthService;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SummaryService {
  private static final int MIN_COMMENTS = 5;
  private static final int MAX_COMMENTS = 500;
  private static final int MAX_CHARACTERS = 100_000;

  private final AnalyticsService analytics;
  private final AiSummaryRepository summaries;
  private final ObjectMapper json;
  private final CommentRedactor redactor;
  private final SummaryValidator validator;
  private final GeminiClient gemini;
  private final RateLimiter rateLimiter;
  private final com.spiceroute.subscription.EntitlementService limits;
  private final AiReportWriter writer;
  private final Semaphore providerSlots = new Semaphore(4, true);
  private final java.util.Set<String> inFlight = ConcurrentHashMap.newKeySet();

  public SummaryService(
      AnalyticsService analytics,
      AiSummaryRepository summaries,
      ObjectMapper json,
      CommentRedactor redactor,
      SummaryValidator validator,
      GeminiClient gemini,
      RateLimiter rateLimiter,
      com.spiceroute.subscription.EntitlementService limits,
      AiReportWriter writer) {
    this.analytics = analytics;
    this.summaries = summaries;
    this.json = json;
    this.redactor = redactor;
    this.validator = validator;
    this.gemini = gemini;
    this.rateLimiter = rateLimiter;
    this.limits = limits;
    this.writer = writer;
  }

  public record SavedReport(
      UUID id, Instant createdAt, LocalDate from, LocalDate to, SummaryReport report) {}

  public record Readiness(
      boolean configured, int commentCount, int responseCount, boolean rangeTooLarge) {}

  public record GuestComment(int rating, Instant createdAt, String text) {}

  public record ReportWindow(
      List<SavedReport> reports, Readiness readiness, List<GuestComment> recentComments) {}

  public List<SavedReport> history(AuthService.Actor actor, UUID branch) {
    analytics.checkBranch(actor, branch);
    return summaries.findTop50ByBranchIdOrderByCreatedAtDesc(branch).stream()
        .map(this::view)
        .toList();
  }

  public ReportWindow latest(AuthService.Actor actor, UUID branch, LocalDate from, LocalDate to) {
    var feedback = analytics.feedback(actor, branch, from, to, null, null);
    var comments = comments(feedback);
    var readiness =
        new Readiness(gemini.configured(), comments.size(), feedback.size(), tooLarge(comments));
    var reports =
        summaries
            .findFirstByBranchIdAndDateFromAndDateToOrderByCreatedAtDesc(branch, from, to)
            .map(this::view)
            .stream()
            .toList();
    var recent =
        feedback.stream()
            .map(row -> new GuestComment(row.rating(), row.createdAt(), redactor.redact(row)))
            .filter(row -> redactor.meaningful(row.text()))
            .limit(3)
            .toList();
    return new ReportWindow(reports, readiness, recent);
  }

  private SavedReport view(AiSummary summary) {
    try {
      return new SavedReport(
          summary.getId(),
          summary.getCreatedAt(),
          summary.getDateFrom(),
          summary.getDateTo(),
          json.readValue(summary.getResult(), SummaryReport.class));
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("Saved report could not be read", e);
    }
  }

  public SummaryReport generate(AuthService.Actor actor, UUID branch, LocalDate from, LocalDate to)
      throws JsonProcessingException {
    List<String> comments = comments(analytics.feedback(actor, branch, from, to, null, null));
    if (comments.size() < MIN_COMMENTS)
      throw new IllegalArgumentException("At least five meaningful comments are required");
    if (tooLarge(comments))
      throw new IllegalArgumentException("Choose a shorter date range for this report.");
    String hash =
        AuthService.hash(json.writeValueAsString(List.of("report-v2", from, to, comments)));
    var cached = summaries.findByBranchIdAndInputHash(branch, hash);
    if (cached.isPresent()) {
      AiSummary existing = cached.get();
      if (existing.getDateFrom() == null) {
        existing.setRange(from, to);
        summaries.save(existing);
      }
      return json.readValue(existing.getResult(), SummaryReport.class);
    }
    if (!gemini.configured())
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE,
          "AI Insights is not connected. Add a Gemini API key on the server.");

    String requestKey = branch + ":" + hash;
    if (!inFlight.add(requestKey))
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "This report is already being generated");
    try {
      if (!providerSlots.tryAcquire())
        throw new ResponseStatusException(
            HttpStatus.TOO_MANY_REQUESTS, "AI is busy. Try again shortly.");
      try {
        rateLimiter.enforce("ai-user", actor.id().toString(), 5, Duration.ofMinutes(1));
        UUID reservation = limits.reserve(branch);
        try {
          SummaryReport report = gemini.analyze(comments, validator);
          try {
            AiSummary saved =
                new AiSummary(
                    UUID.randomUUID(),
                    branch,
                    hash,
                    json.writeValueAsString(report),
                    Instant.now());
            saved.setRange(from, to);
            writer.save(saved, reservation);
          } catch (DataIntegrityViolationException exception) {
            var winner = summaries.findByBranchIdAndInputHash(branch, hash);
            if (winner.isPresent())
              return json.readValue(winner.get().getResult(), SummaryReport.class);
            throw exception;
          }
          return report;
        } finally {
          // Completed reservations remain; failed calls release quota.
          limits.release(reservation);
        }
      } finally {
        providerSlots.release();
      }
    } finally {
      inFlight.remove(requestKey);
    }
  }

  private List<String> comments(List<FeedbackView> feedback) {
    return feedback.stream()
        .map(redactor::redact)
        .filter(redactor::meaningful)
        .limit(MAX_COMMENTS + 1)
        .toList();
  }

  private boolean tooLarge(List<String> comments) {
    return comments.size() > MAX_COMMENTS
        || comments.stream().mapToInt(String::length).sum() > MAX_CHARACTERS;
  }
}
