package com.spiceroute.common;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class RegistrationEmailLayoutTest {
  @Test
  void rendersBrandedMessageWithConfirmationButtonAndFallback() {
    String html = RegistrationEmailLayout.render("https://example.test/confirm-email#sample");
    assertTrue(html.contains("Welcome to Spice Route"));
    assertTrue(html.contains("Confirm email address"));
    assertTrue(html.contains("Open the confirmation link"));
    assertTrue(html.contains("width=\"100%\""));
    assertEquals(
        2, html.split("href=\"https://example.test/confirm-email#sample\"", -1).length - 1);
  }

  @Test
  void escapesSpecialCharactersInTheDisplayedLink() {
    String html = RegistrationEmailLayout.render("https://example.test/?a=1&b=\"x\"");
    assertTrue(html.contains("&amp;b=&quot;x&quot;"));
  }
}
