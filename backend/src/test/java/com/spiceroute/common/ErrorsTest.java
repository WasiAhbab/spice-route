package com.spiceroute.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class ErrorsTest {
  @Test
  void databaseFailureReturnsAnActionableMessage() {
    var response = new Errors().databaseUnavailable();

    assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.getStatusCode());
    assertFalse(response.getBody().toString().contains("password"));
  }
}
