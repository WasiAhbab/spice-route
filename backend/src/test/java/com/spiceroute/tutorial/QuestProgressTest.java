package com.spiceroute.tutorial;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.spiceroute.security.AuthService;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class QuestProgressTest {
  private static final String PATH = "/api/auth/tutorial-progress";

  @Container static final PostgreSQLContainer pg = new PostgreSQLContainer("postgres:16");

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry properties) {
    properties.add("spring.datasource.url", pg::getJdbcUrl);
    properties.add("spring.datasource.username", pg::getUsername);
    properties.add("spring.datasource.password", pg::getPassword);
  }

  @Autowired MockMvc mvc;
  @Autowired AuthService auth;
  @Autowired ObjectMapper json;

  @Test
  void savesAccountProgressAcrossSessionsAndRejectsWritesFromBeforeReset() throws Exception {
    var first =
        new AuthService.Credentials(
            UUID.randomUUID() + "@example.test", "QuestTestPass42!", "First owner");
    auth.createUser(first, "OWNER");
    String firstDevice = "Bearer " + auth.login(first).token();
    String secondDevice = "Bearer " + auth.login(first).token();

    var waiter =
        new AuthService.Credentials(
            UUID.randomUUID() + "@example.test", "QuestTestPass42!", "Waiter");
    auth.createUser(waiter, "WAITER");
    String waiterDevice = "Bearer " + auth.loginWaiter(waiter).token();

    mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
    mvc.perform(
            patch(PATH)
                .header("Authorization", firstDevice)
                .contentType("application/json")
                .content(
                    json.writeValueAsString(
                        Map.of(
                            "generation",
                            0,
                            "completed",
                            java.util.List.of("verified:restaurant"),
                            "lesson",
                            "branch"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.completed[0]").value("verified:restaurant"));

    mvc.perform(get(PATH).header("Authorization", secondDevice))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.lesson").value("branch"));
    mvc.perform(get(PATH).header("Authorization", waiterDevice))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.completed").isEmpty());

    mvc.perform(
            patch(PATH)
                .header("Authorization", secondDevice)
                .contentType("application/json")
                .content("{\"generation\":0,\"completed\":[\"skipped:branch\"]}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.completed.length()").value(2))
        .andExpect(jsonPath("$.lesson").value("branch"));

    mvc.perform(post(PATH + "/reset").header("Authorization", secondDevice))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.generation").value(1))
        .andExpect(jsonPath("$.completed").isEmpty());

    mvc.perform(
            patch(PATH)
                .header("Authorization", firstDevice)
                .contentType("application/json")
                .content("{\"generation\":0,\"completed\":[\"verified:menu\"]}"))
        .andExpect(status().isConflict());
    mvc.perform(
            patch(PATH)
                .header("Authorization", waiterDevice)
                .contentType("application/json")
                .content("{\"generation\":0,\"completed\":[\"not tutorial data\"]}"))
        .andExpect(status().isBadRequest());
  }
}
