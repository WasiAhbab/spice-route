package com.spiceroute.feedback;

import com.spiceroute.security.AuthService;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/analytics/feedback")
public class FeedbackPageController {
  private final FeedbackPageService service;

  public FeedbackPageController(FeedbackPageService service) {
    this.service = service;
  }

  @GetMapping("/page")
  Object page(
      @AuthenticationPrincipal AuthService.Actor actor,
      @RequestParam(required = false) UUID restaurant,
      @RequestParam(required = false) UUID branch,
      @RequestParam(required = false) LocalDate from,
      @RequestParam(required = false) LocalDate to,
      @RequestParam(required = false) Integer rating,
      @RequestParam(required = false) UUID table,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String search,
      @RequestParam(required = false) Boolean attention,
      @RequestParam(defaultValue = "0") int page) {
    return service.page(
        actor,
        new FeedbackPageService.Filter(
            restaurant, branch, from, to, rating, table, status, search, attention),
        page);
  }

  @GetMapping("/export")
  void export(
      @AuthenticationPrincipal AuthService.Actor actor,
      @RequestParam(required = false) UUID restaurant,
      @RequestParam(required = false) UUID branch,
      @RequestParam(required = false) LocalDate from,
      @RequestParam(required = false) LocalDate to,
      @RequestParam(required = false) Integer rating,
      @RequestParam(required = false) UUID table,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String search,
      @RequestParam(required = false) Boolean attention,
      HttpServletResponse response)
      throws IOException {
    response.setContentType("text/csv;charset=UTF-8");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Content-Disposition", "attachment; filename=feedback.csv");
    service.csv(
        actor,
        new FeedbackPageService.Filter(
            restaurant, branch, from, to, rating, table, status, search, attention),
        response.getWriter());
  }
}
