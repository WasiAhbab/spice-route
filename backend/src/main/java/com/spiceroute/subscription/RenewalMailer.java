package com.spiceroute.subscription;

import com.spiceroute.common.ResendSender;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class RenewalMailer {
  private final ResendSender resend;
  private final String apiKey;
  private final String sender;
  private final String publicUrl;

  public RenewalMailer(
      ResendSender resend,
      @Value("${app.renewal-email-key:}") String apiKey,
      @Value("${app.renewal-email-from:}") String sender,
      @Value("${app.public-url}") String publicUrl) {
    this.resend = resend;
    this.apiKey = apiKey;
    this.sender = sender;
    this.publicUrl = publicUrl.replaceAll("/+$", "");
  }

  public boolean configured() {
    return !apiKey.isBlank() && !sender.isBlank();
  }

  public boolean send(UUID owner, String email, String plan, OffsetDateTime expiry, int milestone) {
    var formatter =
        DateTimeFormatter.ofPattern("dd MMM yyyy, h:mm a z").withZone(ZoneId.of("Asia/Dhaka"));
    String due = formatter.format(expiry);
    String lock = formatter.format(expiry.plusHours(168));
    String subject =
        switch (milestone) {
          case -3 -> "Spice Route: your subscription expires soon";
          case 1 -> "Spice Route: your subscription is overdue";
          case 3 -> "Spice Route: grace period reminder";
          default -> "Spice Route: final renewal notice";
        };
    boolean ended = !expiry.plusHours(168).isAfter(OffsetDateTime.now());
    String text =
        "Your "
            + plan
            + " subscription expires/expired on "
            + due
            + ".\n\n"
            + (ended
                ? "The Free plan limits now apply. Excess resources are locked, not deleted. "
                : "Your grace period ends on "
                    + lock
                    + ". After that, Free limits apply and excess resources are locked. ")
            + "Renew to regain or retain paid access, or download an owner-only backup.\n\n"
            + "Billing and backup: "
            + publicUrl
            + "/dashboard/billing\n"
            + "This is a subscription service notice from Spice Route. Sandbox payments do not charge real money.";
    return resend.send(
        apiKey,
        new ResendSender.Email(
            sender,
            email,
            subject,
            text,
            "renewal/" + owner + "/" + expiry.toInstant().getEpochSecond() + "/" + milestone));
  }
}
