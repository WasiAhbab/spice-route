package com.spiceroute;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.client.j2se.BufferedImageLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import com.spiceroute.management.ManagementService;
import com.spiceroute.orders.MenuModifiers;
import com.spiceroute.orders.MenuService;
import com.spiceroute.orders.OrderService;
import com.spiceroute.orders.OrderTickets;
import com.spiceroute.orders.TableVisitService;
import com.spiceroute.security.AuthService;
import jakarta.servlet.http.Cookie;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class ShiftWorkflowTest {
  @Container static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:16");

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry properties) {
    properties.add("spring.datasource.url", postgres::getJdbcUrl);
    properties.add("spring.datasource.username", postgres::getUsername);
    properties.add("spring.datasource.password", postgres::getPassword);
  }

  @Autowired AuthService auth;
  @Autowired ManagementService locations;
  @Autowired MenuService menu;
  @Autowired MenuModifiers modifiers;
  @Autowired OrderService orders;
  @Autowired OrderTickets tickets;
  @Autowired TableVisitService visits;
  @Autowired JdbcTemplate db;
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;

  @Test
  void splitClaimsStayPrivateAndCounterSettlementKeepsExactCents() throws Exception {
    var fixture = restaurant();
    var owner = fixture.owner();
    var visit = visits.open(owner.actor(), fixture.branch(), fixture.table());
    UUID visitId = (UUID) visit.get("id");
    String code = (String) visit.get("code");
    menu.branchUpdate(
        owner.actor(),
        fixture.branch(),
        fixture.item(),
        new MenuService.BranchItemUpdate(true, new BigDecimal("200.01")));
    UUID order =
        id(
            orders.placeForStaff(
                owner.actor(),
                fixture.branch(),
                "split-fixture",
                new OrderService.CreateOrder(
                    List.of(new OrderService.RequestedItem(fixture.item(), 1)),
                    "",
                    fixture.table())));
    UUID line = db.queryForObject("SELECT id FROM order_items WHERE order_id=?", UUID.class, order);
    UUID first = UUID.randomUUID();
    UUID second = UUID.randomUUID();
    String guest = "/api/public/orders/table/{token}/split";
    String staff = "/api/orders/branches/{branch}/checks/{visit}/split";

    for (var payload :
        List.of(
            Map.of("code", code, "action", "configure", "mode", "ITEMS", "guests", 2),
            Map.of("code", code, "action", "join", "guestKey", first),
            Map.of("code", code, "action", "join", "guestKey", second))) {
      mvc.perform(
              post(guest, fixture.token())
                  .contentType(MediaType.APPLICATION_JSON)
                  .content(json.writeValueAsString(payload)))
          .andExpect(status().isOk());
    }
    mvc.perform(
            post(guest, fixture.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    json.writeValueAsString(
                        Map.of(
                            "code",
                            code,
                            "action",
                            "claim",
                            "guestKey",
                            first,
                            "item",
                            line,
                            "quantity",
                            1))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.mySeat").value(1))
        .andExpect(jsonPath("$.items[0].mine").value(1))
        .andExpect(jsonPath("$.unassigned").value(0));
    mvc.perform(
            post(guest, fixture.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    json.writeValueAsString(
                        Map.of(
                            "code",
                            code,
                            "action",
                            "claim",
                            "guestKey",
                            second,
                            "item",
                            line,
                            "quantity",
                            1))))
        .andExpect(status().isConflict());
    mvc.perform(
            post(guest, fixture.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    json.writeValueAsString(
                        Map.of("code", code, "action", "view", "guestKey", second))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].mine").value(0))
        .andExpect(jsonPath("$.guestKey").doesNotExist());
    mvc.perform(
            get(staff, fixture.branch(), visitId)
                .header("Authorization", restaurant().owner().session()))
        .andExpect(status().isForbidden());
    mvc.perform(
            post(staff, fixture.branch(), visitId)
                .header("Authorization", owner.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"settle\",\"seat\":1}"))
        .andExpect(status().isConflict());

    markServed(owner.actor(), order);
    visits.update(owner.actor(), fixture.branch(), fixture.table(), visitId, "close");
    var waiter = waiter(fixture.branch());
    mvc.perform(
            get("/api/orders/branches/{branch}/visits", fixture.branch())
                .header("Authorization", waiter.session()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].closed_split_id").value(visitId.toString()));
    var backup =
        mvc.perform(get("/api/manage/subscription/backup").header("Authorization", owner.session()))
            .andExpect(status().isOk())
            .andReturn();
    var exported = json.readTree(backup.getResponse().getContentAsString());
    assertEquals(2, exported.get("checkSplitGuests").size());
    assertFalse(exported.get("checkSplitGuests").get(0).has("guest_key"));
    mvc.perform(
            post(staff, fixture.branch(), visitId)
                .header("Authorization", waiter.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"even\",\"guests\":2}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.shares[0].amount").value(100.01))
        .andExpect(jsonPath("$.shares[1].amount").value(100));
    for (int retry = 0; retry < 2; retry++) {
      mvc.perform(
              post(staff, fixture.branch(), visitId)
                  .header("Authorization", waiter.session())
                  .contentType(MediaType.APPLICATION_JSON)
                  .content("{\"action\":\"settle\",\"seat\":1}"))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.shares[0].settled").value(true));
    }
    assertEquals(
        1,
        db.queryForObject(
            "SELECT count(*) FROM check_split_settlements WHERE visit_id=?",
            Integer.class,
            visitId));
    mvc.perform(
            post(staff, fixture.branch(), visitId)
                .header("Authorization", waiter.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"even\",\"guests\":3}"))
        .andExpect(status().isConflict());
  }

  @Test
  void dishFeedbackUsesTheServedLineAndReportsStayInTheBranch() throws Exception {
    var fixture = restaurant();
    var owner = fixture.owner();
    UUID order =
        id(
            orders.placeForStaff(
                owner.actor(),
                fixture.branch(),
                "dish-report-fixture",
                new OrderService.CreateOrder(
                    List.of(new OrderService.RequestedItem(fixture.item(), 2)),
                    "",
                    fixture.table())));
    markServed(owner.actor(), order);
    UUID token =
        db.queryForObject(
            "SELECT public_token FROM restaurant_orders WHERE id=?", UUID.class, order);
    UUID line = db.queryForObject("SELECT id FROM order_items WHERE order_id=?", UUID.class, order);
    String date = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Dhaka")).toString();
    String feedback = "/api/public/feedback/order/{token}";
    String dish = "/api/analytics/branches/{branch}/dish-performance";
    String replay = "/api/analytics/branches/{branch}/shift-replay";
    mvc.perform(
            post(feedback, token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    json.writeValueAsString(
                        Map.of("overall", 5, "dishItem", UUID.randomUUID(), "dishRating", 3))))
        .andExpect(status().isBadRequest());
    mvc.perform(
            post(feedback, token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    json.writeValueAsString(
                        Map.of(
                            "overall",
                            5,
                            "dishItem",
                            line,
                            "dishRating",
                            4,
                            "dishComment",
                            "Great spices"))))
        .andExpect(status().isOk());
    mvc.perform(
            get(dish, fixture.branch())
                .param("from", date)
                .param("to", date)
                .param("item", fixture.item().toString())
                .header("Authorization", owner.session()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.stats.portions").value(2))
        .andExpect(jsonPath("$.stats.timed_orders").value(1))
        .andExpect(jsonPath("$.dayparts[0].portions").value(2))
        .andExpect(jsonPath("$.reviewStats.average").value(4))
        .andExpect(jsonPath("$.reviews[0].comment").value("Great spices"));
    mvc.perform(
            get(replay, fixture.branch())
                .param("date", date)
                .header("Authorization", owner.session()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tickets[0].accepted_at").exists())
        .andExpect(jsonPath("$.tickets[0].served_at").exists());
    mvc.perform(
            get(replay, fixture.branch())
                .param("date", date)
                .header("Authorization", waiter(fixture.branch()).session()))
        .andExpect(status().isForbidden());
  }

  @Test
  void stockControlsKeepBranchPricingAndExposeUnavailableItemsOnlyWhenRequested() throws Exception {
    var fixture = restaurant();
    var owner = fixture.owner();
    String branchItem = "/api/menu/branches/{branch}/items/{item}";
    String publicMenu = "/api/public/menu/{token}";
    menu.branchUpdate(
        owner.actor(),
        fixture.branch(),
        fixture.item(),
        new MenuService.BranchItemUpdate(true, new BigDecimal("225.50")));

    mvc.perform(
            patch(branchItem + "/stock", fixture.branch(), fixture.item())
                .header("Authorization", owner.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"available\":false}"))
        .andExpect(status().isOk());
    mvc.perform(get(publicMenu, fixture.token()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(0));
    mvc.perform(get(publicMenu, fixture.token()).param("includeOutOfStock", "true"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].available").value(false))
        .andExpect(jsonPath("$[0].price").value(225.5));

    var lines = List.of(new OrderService.RequestedItem(fixture.item(), 1));
    assertEquals(
        409,
        assertThrows(
                ResponseStatusException.class,
                () ->
                    orders.placeForStaff(
                        owner.actor(),
                        fixture.branch(),
                        "out-of-stock-order",
                        new OrderService.CreateOrder(lines, "")))
            .getStatusCode()
            .value());
    mvc.perform(
            patch(branchItem + "/stock", fixture.branch(), fixture.item())
                .header("Authorization", restaurant().owner().session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"available\":true}"))
        .andExpect(status().isForbidden());
    mvc.perform(
            patch(branchItem + "/stock", fixture.branch(), fixture.item())
                .header("Authorization", owner.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"available\":true}"))
        .andExpect(status().isOk());
    mvc.perform(get(publicMenu, fixture.token()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].available").value(true))
        .andExpect(jsonPath("$[0].price").value(225.5));
  }

  @Test
  void visitSharesRoundsCorrectsTotalsAndRecoversTheOriginalSubmissionAfterClose()
      throws Exception {
    var fixture = restaurant();
    var owner = fixture.owner().actor();
    var waiter = waiter(fixture.branch());
    UUID option = UUID.randomUUID();
    modifiers.save(
        owner,
        fixture.item(),
        new MenuModifiers.Settings(
            List.of(
                new MenuModifiers.Group(
                    UUID.randomUUID(),
                    "Size",
                    1,
                    1,
                    List.of(new MenuModifiers.Option(option, "Large", new BigDecimal("20.00"))))),
            "Contains wheat"));
    var lines =
        List.of(
            new OrderService.RequestedItem(fixture.item(), 1, List.of(option), "Serve with spoon"));
    var request = new OrderService.CreateOrder(lines, "", null, "000000", new BigDecimal("220.00"));
    assertEquals(
        403,
        assertThrows(
                ResponseStatusException.class,
                () -> orders.placeFromQr(fixture.token(), "guest-round-first", request))
            .getStatusCode()
            .value());

    var opened = visits.open(waiter.actor(), fixture.branch(), fixture.table());
    String code = (String) opened.get("code");
    UUID visit = (UUID) opened.get("id");
    assertEquals(visit, visits.open(owner, fixture.branch(), fixture.table()).get("id"));
    assertEquals(
        403,
        assertThrows(
                ResponseStatusException.class,
                () -> visits.staffCheck(account("OWNER").actor(), fixture.branch(), visit))
            .getStatusCode()
            .value());
    var guestRequest =
        new OrderService.CreateOrder(lines, "", null, code, new BigDecimal("220.00"));
    var withoutOptions =
        new OrderService.CreateOrder(
            List.of(new OrderService.RequestedItem(fixture.item(), 1)), "", null, code, null);
    assertEquals(
        409,
        assertThrows(
                ResponseStatusException.class,
                () -> orders.placeFromQr(fixture.token(), "invalid-modifier-order", withoutOptions))
            .getStatusCode()
            .value());
    var stalePrice = new OrderService.CreateOrder(lines, "", null, code, new BigDecimal("200.00"));
    assertEquals(
        409,
        assertThrows(
                ResponseStatusException.class,
                () -> orders.placeFromQr(fixture.token(), "stale-price-order", stalePrice))
            .getStatusCode()
            .value());

    var guest = orders.placeFromQr(fixture.token(), "guest-round-first", guestRequest);
    assertFalse(guest.containsKey("timeline"));
    var guestToken = (UUID) guest.get("public_token");
    UUID first =
        db.queryForObject(
            "SELECT id FROM restaurant_orders WHERE public_token=?", UUID.class, guestToken);
    assertEquals(
        visit,
        db.queryForObject("SELECT visit_id FROM restaurant_orders WHERE id=?", UUID.class, first));
    assertEquals(
        guestToken,
        orders.placeFromQr(fixture.token(), "guest-round-first", guestRequest).get("public_token"));
    assertEquals(
        409,
        assertThrows(
                ResponseStatusException.class,
                () -> orders.placeFromQr(fixture.token(), "guest-round-first", request))
            .getStatusCode()
            .value());

    UUID second =
        id(
            orders.placeForStaff(
                waiter.actor(),
                fixture.branch(),
                "waiter-second-round",
                new OrderService.CreateOrder(lines, "", fixture.table())));
    assertEquals(
        new BigDecimal("440.00"), visits.guestCheck(fixture.token(), code, "bill").get("total"));
    assertEquals(
        true, visits.guestCheck(fixture.token(), code, "service").get("service_requested"));
    assertEquals(
        409,
        assertThrows(
                ResponseStatusException.class,
                () -> visits.update(owner, fixture.branch(), fixture.table(), visit, "close"))
            .getStatusCode()
            .value());

    visits.setGuestOrdering(owner, fixture.branch(), true, "Please ask a waiter");
    assertEquals(
        409,
        assertThrows(
                ResponseStatusException.class,
                () -> orders.placeFromQr(fixture.token(), "blocked-during-pause", guestRequest))
            .getStatusCode()
            .value());
    assertEquals(
        guestToken,
        orders.placeFromQr(fixture.token(), "guest-round-first", guestRequest).get("public_token"));
    UUID secondLine =
        db.queryForObject("SELECT id FROM order_items WHERE order_id=?", UUID.class, second);
    assertEquals(
        403,
        assertThrows(
                ResponseStatusException.class,
                () -> orders.voidLine(waiter.actor(), second, secondLine, "Guest changed mind"))
            .getStatusCode()
            .value());
    orders.voidLine(owner, second, secondLine, "Guest changed mind");
    assertEquals("CANCELLED", tickets.detail(owner, second).get("status"));
    assertEquals(
        new BigDecimal("220.00"), visits.staffCheck(owner, fixture.branch(), visit).get("total"));
    markServed(waiter.actor(), first);
    visits.update(waiter.actor(), fixture.branch(), fixture.table(), visit, "close");
    assertNotNull(visits.staffCheck(owner, fixture.branch(), visit).get("closed_at"));
    assertEquals(
        guestToken,
        orders.placeFromQr(fixture.token(), "guest-round-first", guestRequest).get("public_token"));
    assertEquals(
        410,
        assertThrows(
                ResponseStatusException.class,
                () -> visits.guestCheck(fixture.token(), code, "view"))
            .getStatusCode()
            .value());
    assertNotEquals(code, visits.open(owner, fixture.branch(), fixture.table()).get("code"));
    assertEquals(
        2,
        ((List<?>) db.queryForList("SELECT id FROM restaurant_orders WHERE visit_id=?", visit))
            .size());
  }

  @Test
  void exportIncludesNoTableOrderFeedbackAndStaffScoresUseOnlyWaiterSpecificRatings()
      throws Exception {
    var fixture = restaurant();
    var waiter = waiter(fixture.branch());
    var ownerSession = fixture.owner().session();
    var request =
        new OrderService.CreateOrder(
            List.of(new OrderService.RequestedItem(fixture.item(), 1)), "");
    for (int i = 0; i < 2; i++) {
      var order =
          orders.placeForStaff(
              waiter.actor(), fixture.branch(), "waiter-feedback-order-" + i, request);
      markServed(waiter.actor(), id(order));
      var response =
          i == 0
              ? Map.of("food", 5, "environment", 5, "staff", 5, "overall", 5, "waiter", 2)
              : Map.of(
                  "food",
                  4,
                  "environment",
                  4,
                  "staff",
                  4,
                  "overall",
                  4,
                  "comment",
                  "Fresh bread. Email guest@example.com");
      mvc.perform(
              post("/api/public/feedback/order/{token}", order.get("public_token"))
                  .contentType(MediaType.APPLICATION_JSON)
                  .content(json.writeValueAsString(response)))
          .andExpect(status().isOk());
    }
    var other = restaurant();
    mvc.perform(
            get("/api/staff/branches/{branch}", fixture.branch())
                .header("Authorization", ownerSession))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].average_rating").value(2.0))
        .andExpect(jsonPath("$[0].feedback_count").value(1));
    String serviceDate = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Dhaka")).toString();
    mvc.perform(
            get("/api/analytics/summary/latest")
                .header("Authorization", ownerSession)
                .param("branch", fixture.branch().toString())
                .param("from", serviceDate)
                .param("to", serviceDate))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.readiness.responseCount").value(2))
        .andExpect(jsonPath("$.readiness.commentCount").value(1))
        .andExpect(jsonPath("$.recentComments.length()").value(1))
        .andExpect(jsonPath("$.recentComments[0].rating").value(4))
        .andExpect(jsonPath("$.recentComments[0].text").value("Fresh bread. Email [redacted]"))
        .andExpect(jsonPath("$.recentComments[0].createdAt").isString());
    mvc.perform(
            get("/api/analytics/summary/latest")
                .header("Authorization", other.owner().session())
                .param("branch", fixture.branch().toString())
                .param("from", serviceDate)
                .param("to", serviceDate))
        .andExpect(status().isForbidden());
    mvc.perform(get("/api/manage/subscription/backup").header("Authorization", ownerSession))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.formatVersion").value(2))
        .andExpect(jsonPath("$.orders.length()").value(2))
        .andExpect(jsonPath("$.orderItems.length()").value(2))
        .andExpect(jsonPath("$.feedback.length()").value(2))
        .andExpect(jsonPath("$.menuItems.length()").value(1))
        .andExpect(jsonPath("$.orders[0].public_token").doesNotExist());
    mvc.perform(
            get("/api/manage/subscription/backup").header("Authorization", other.owner().session()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.orders.length()").value(0))
        .andExpect(jsonPath("$.feedback.length()").value(0));
  }

  @Test
  void orderFeedbackAcceptsEitherOptionalContactFieldAndKeepsBothPrivate() throws Exception {
    var fixture = restaurant();
    var owner = fixture.owner().actor();
    var request =
        new OrderService.CreateOrder(
            List.of(new OrderService.RequestedItem(fixture.item(), 1)), "");
    String path = "/api/public/feedback/order/{token}";
    var payloads =
        List.of(
            Map.of("overall", 5),
            Map.of("overall", 5, "name", "নুসরাত"),
            Map.of("overall", 5, "phone", "+12025550123"),
            Map.of("overall", 5, "name", " Marie   Nguyen ", "phone", "+8801712345678"),
            Map.of("overall", 5, "name", "Ignored", "phone", "+12025550123"));
    var names = java.util.Arrays.asList(null, "নুসরাত", null, "Marie Nguyen", null);
    var phones = java.util.Arrays.asList(null, null, "+12025550123", "+8801712345678", null);

    for (int i = 0; i < payloads.size(); i++) {
      boolean collect = i < payloads.size() - 1;
      if (!collect)
        db.update("update restaurants set collect_contact=false where owner_id=?", owner.id());
      var order = orders.placeForStaff(owner, fixture.branch(), "contact-review-" + i, request);
      markServed(owner, id(order));
      Object token = order.get("public_token");
      mvc.perform(get(path, token))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.collectContact").value(collect));
      if (i == 0) {
        mvc.perform(
                post(path, token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"overall\":5,\"name\":\"Marie9\"}"))
            .andExpect(status().isBadRequest());
        mvc.perform(
                post(path, token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"overall\":5,\"phone\":\"+1202ABC0123\"}"))
            .andExpect(status().isBadRequest());
      }
      mvc.perform(
              post(path, token)
                  .contentType(MediaType.APPLICATION_JSON)
                  .content(json.writeValueAsString(payloads.get(i))))
          .andExpect(status().isOk());
      var saved =
          db.queryForMap("select customer_name,phone from feedback where order_id=?", id(order));
      assertEquals(names.get(i), saved.get("customer_name"));
      assertEquals(phones.get(i), saved.get("phone"));
      mvc.perform(get(path, token))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.reviewed").value(true))
          .andExpect(jsonPath("$.name").doesNotExist())
          .andExpect(jsonPath("$.customer_name").doesNotExist())
          .andExpect(jsonPath("$.phone").doesNotExist());
    }
  }

  @Test
  void ownerPerformanceCountsWaiterAndManagerRecordedDeliveriesWithReviewProgress()
      throws Exception {
    var fixture = restaurant();
    var owner = fixture.owner();
    var assigned = waiter(fixture.branch());
    var server = waiter(fixture.branch());
    var manager = account("MANAGER");
    db.update(
        "insert into branch_assignments(user_id,branch_id) values (?,?)",
        manager.actor().id(),
        fixture.branch());
    var secondManager = account("MANAGER");
    assertThrows(
        org.springframework.dao.DuplicateKeyException.class,
        () ->
            db.update(
                "insert into branch_assignments(user_id,branch_id) values (?,?)",
                secondManager.actor().id(),
                fixture.branch()));
    var lines = List.of(new OrderService.RequestedItem(fixture.item(), 1));
    var order =
        orders.placeForStaff(
            assigned.actor(),
            fixture.branch(),
            "different-serving-waiter",
            new OrderService.CreateOrder(lines, ""));
    markServed(owner.actor(), id(order));
    mvc.perform(
            post("/api/public/feedback/order/{token}", order.get("public_token"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"overall\":5,\"waiter\":3}"))
        .andExpect(status().isOk());

    var visit = visits.open(owner.actor(), fixture.branch(), fixture.table());
    var guestOrder =
        orders.placeFromQr(
            fixture.token(),
            "qr-serving-waiter",
            new OrderService.CreateOrder(lines, "", null, (String) visit.get("code"), null));
    var guestToken = guestOrder.get("public_token");
    UUID guestId =
        db.queryForObject(
            "select id from restaurant_orders where public_token=?", UUID.class, guestToken);
    markServed(server.actor(), guestId);
    mvc.perform(get("/api/public/feedback/order/{token}", guestToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.waiterName").value(server.actor().name()));
    mvc.perform(
            post("/api/public/feedback/order/{token}", guestToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"overall\":3,\"waiter\":5}"))
        .andExpect(status().isOk());
    UUID feedbackId =
        db.queryForObject("select id from feedback where order_id=?", UUID.class, guestId);
    mvc.perform(
            patch("/api/analytics/feedback/{id}/review", feedbackId)
                .param("branch", fixture.branch().toString())
                .header("Authorization", owner.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"IN_REVIEW\",\"version\":0}"))
        .andExpect(status().isOk());

    String path = "/api/staff/branches/{branch}/performance";
    var result =
        mvc.perform(get(path, fixture.branch()).header("Authorization", owner.session()))
            .andExpect(status().isOk())
            .andReturn();
    var byWaiter = new java.util.HashMap<UUID, JsonNode>();
    for (var row : json.readTree(result.getResponse().getContentAsByteArray())) {
      byWaiter.put(UUID.fromString(row.path("id").asText()), row);
    }
    var entry = byWaiter.get(assigned.actor().id());
    assertEquals(1, entry.path("delivered_orders").asInt());
    assertEquals(1, entry.path("reviews_received").asInt());
    assertEquals(0, entry.path("reviews_reviewed").asInt());
    assertEquals(1, entry.path("rating_3").asInt());
    var dispatched = byWaiter.get(server.actor().id());
    assertEquals(1, dispatched.path("delivered_orders").asInt());
    assertEquals(1, dispatched.path("reviews_received").asInt());
    assertEquals(1, dispatched.path("reviews_reviewed").asInt());
    assertEquals(5.0, dispatched.path("average_rating").asDouble());
    assertEquals(1, dispatched.path("rating_5").asInt());

    db.update(
        "update restaurant_orders set created_at=now()-interval '7 days' where id=?", guestId);
    String today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Dhaka")).toString();
    mvc.perform(
            get(path, fixture.branch())
                .header("Authorization", owner.session())
                .param("from", today)
                .param("to", today))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[*].delivered_orders", org.hamcrest.Matchers.contains(1, 1)))
        .andExpect(jsonPath("$[*].reviews_received", org.hamcrest.Matchers.contains(1, 1)));
    mvc.perform(get(path, fixture.branch()).header("Authorization", manager.session()))
        .andExpect(status().isForbidden());
    mvc.perform(get(path, fixture.branch()).header("Authorization", restaurant().owner().session()))
        .andExpect(status().isForbidden());
  }

  @Test
  void waiterLoginAndLogoutKeepTheOwnerSessionAndAssignmentAvailable() throws Exception {
    var fixture = restaurant();
    var waiter = waiter(fixture.branch(), "Amina Rahman");
    String email =
        db.queryForObject("select email from users where id=?", String.class, waiter.actor().id());
    String origin = "http://localhost:3000";
    var ownerCookie =
        new Cookie("spice_session", fixture.owner().session().substring("Bearer ".length()));
    var login =
        mvc.perform(
                post("/api/auth/waiter/login")
                    .cookie(ownerCookie)
                    .header(HttpHeaders.ORIGIN, origin)
                    .header("X-Workspace-Scope", "waiter")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        json.writeValueAsString(
                            Map.of("email", email, "password", "ExamplePass123!"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.role").value("WAITER"))
            .andReturn();
    var waiterCookie = login.getResponse().getCookie("spice_waiter_session");
    assertNotNull(waiterCookie);
    assertTrue(waiterCookie.isHttpOnly());
    assertNull(login.getResponse().getCookie("spice_session"));

    mvc.perform(get("/api/auth/me").cookie(ownerCookie, waiterCookie))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.role").value("OWNER"));
    mvc.perform(
            get("/api/auth/me")
                .cookie(ownerCookie, waiterCookie)
                .header("X-Workspace-Scope", "waiter"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.role").value("WAITER"));
    var legacyWaiterCookie = new Cookie("spice_session", waiterCookie.getValue());
    mvc.perform(get("/api/auth/me").cookie(legacyWaiterCookie))
        .andExpect(status().isUnauthorized());

    String roster = "/api/orders/branches/{branchId}/waiters";
    mvc.perform(get(roster, fixture.branch()).cookie(ownerCookie, waiterCookie))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].id").value(waiter.actor().id().toString()));
    mvc.perform(
            get(roster, fixture.branch())
                .cookie(ownerCookie, waiterCookie)
                .header("X-Workspace-Scope", "waiter"))
        .andExpect(status().isForbidden());

    var lines = List.of(new OrderService.RequestedItem(fixture.item(), 1));
    var placed =
        orders.placeForStaff(
            fixture.owner().actor(),
            fixture.branch(),
            "workspace-session-assignment",
            new OrderService.CreateOrder(lines, ""));
    mvc.perform(
            patch("/api/orders/{orderId}/service-waiter", id(placed))
                .cookie(ownerCookie, waiterCookie)
                .header(HttpHeaders.ORIGIN, origin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("waiterId", waiter.actor().id()))))
        .andExpect(status().isOk());
    mvc.perform(
            get("/api/public/orders/{token}", placed.get("public_token"))
                .cookie(legacyWaiterCookie))
        .andExpect(status().isOk());

    var logout =
        mvc.perform(
                post("/api/auth/logout")
                    .cookie(ownerCookie, waiterCookie)
                    .header(HttpHeaders.ORIGIN, origin)
                    .header("X-Workspace-Scope", "waiter"))
            .andExpect(status().isOk())
            .andReturn();
    assertEquals(0, logout.getResponse().getCookie("spice_waiter_session").getMaxAge());
    assertNull(logout.getResponse().getCookie("spice_session"));
    mvc.perform(
            get("/api/auth/me")
                .cookie(ownerCookie, waiterCookie)
                .header("X-Workspace-Scope", "waiter"))
        .andExpect(status().isUnauthorized());
    mvc.perform(get("/api/auth/me").cookie(ownerCookie))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.role").value("OWNER"));
  }

  @Test
  void confirmedGuestOrdersAreClaimedOnceAndReviewsFollowTheRecordedDelivery() throws Exception {
    var fixture = restaurant();
    var owner = fixture.owner();
    var first = waiter(fixture.branch(), "Amina Rahman");
    var second = waiter(fixture.branch(), "Sam Chowdhury");
    var outside = waiter(restaurant().branch());
    var visit = visits.open(owner.actor(), fixture.branch(), fixture.table());
    var lines = List.of(new OrderService.RequestedItem(fixture.item(), 1));
    var placed =
        orders.placeFromQr(
            fixture.token(),
            "service-queue-guest",
            new OrderService.CreateOrder(lines, "", null, (String) visit.get("code"), null));
    var token = placed.get("public_token");
    UUID order =
        db.queryForObject(
            "select id from restaurant_orders where public_token=?", UUID.class, token);
    String queue = "/api/orders/branches/{branchId}/service";
    String assignment = "/api/orders/{orderId}/service-waiter";
    String feedback = "/api/public/feedback/order/{token}";
    mvc.perform(get(queue, fixture.branch()).header("Authorization", first.session()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(0));
    assertEquals(
        409,
        assertThrows(
                ResponseStatusException.class,
                () -> orders.assignService(first.actor(), order, first.actor().id()))
            .getStatusCode()
            .value());
    orders.status(owner.actor(), order, "ACCEPTED");

    for (var account : List.of(first, second)) {
      mvc.perform(get(queue, fixture.branch()).header("Authorization", account.session()))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$[0].status").value("ACCEPTED"))
          .andExpect(jsonPath("$[0].source").value("QR"));
    }
    mvc.perform(get(queue, fixture.branch()).header("Authorization", outside.session()))
        .andExpect(status().isForbidden());
    mvc.perform(
            patch(assignment, order)
                .header("Authorization", owner.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("waiterId", outside.actor().id()))))
        .andExpect(status().isBadRequest());

    var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
    int a;
    int b;
    try {
      var claimA = pool.submit(() -> claimResult(first.actor(), order));
      var claimB = pool.submit(() -> claimResult(second.actor(), order));
      a = claimA.get(8, java.util.concurrent.TimeUnit.SECONDS);
      b = claimB.get(8, java.util.concurrent.TimeUnit.SECONDS);
    } finally {
      pool.shutdownNow();
    }
    assertEquals(java.util.Set.of(200, 409), new java.util.HashSet<>(List.of(a, b)));
    var winner = a == 200 ? first : second;
    var next = a == 200 ? second : first;
    mvc.perform(get(queue, fixture.branch()).header("Authorization", winner.session()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].waiter_name").value(winner.actor().name()));
    mvc.perform(get(queue, fixture.branch()).header("Authorization", next.session()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(0));
    mvc.perform(
            patch(assignment, order)
                .header("Authorization", owner.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("waiterId", next.actor().id()))))
        .andExpect(status().isOk());

    orders.status(owner.actor(), order, "PREPARING");
    orders.status(owner.actor(), order, "READY");
    mvc.perform(
            post(feedback, token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"overall\":5,\"waiter\":4}"))
        .andExpect(status().isConflict());
    assertEquals(
        409,
        assertThrows(
                ResponseStatusException.class, () -> orders.status(winner.actor(), order, "SERVED"))
            .getStatusCode()
            .value());
    orders.status(next.actor(), order, "SERVED");
    mvc.perform(get(queue, fixture.branch()).header("Authorization", next.session()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(0));
    mvc.perform(get("/api/public/orders/{token}", token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.service_waiter_id").doesNotExist())
        .andExpect(jsonPath("$.waiter_name").doesNotExist());
    mvc.perform(get(feedback, token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.waiterName").value(next.actor().name()));
    mvc.perform(
            post(feedback, token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"overall\":5,\"waiter\":4}"))
        .andExpect(status().isOk());
    assertEquals(
        next.actor().id(),
        db.queryForObject(
            "select waiter_user_id from feedback where order_id=?", UUID.class, order));
    assertEquals(
        409,
        assertThrows(
                ResponseStatusException.class,
                () -> orders.assignService(owner.actor(), order, winner.actor().id()))
            .getStatusCode()
            .value());
  }

  @Test
  void firstQrOrderOpensTheVisitAndNeedsAnAcceptedReceiptToReadTheBill() {
    var dining = restaurant();
    var owner = dining.owner().actor();
    var settings = visits.guestSettings(dining.token());
    assertNull(visits.list(owner, dining.branch()).getFirst().get("visit_id"));
    assertFalse(settings.containsKey("code"));
    String key = settings.get("order_key").toString();
    var input =
        new OrderService.CreateOrder(
            List.of(new OrderService.RequestedItem(dining.item(), 1)), "", null, key, null);

    assertThrows(
        ResponseStatusException.class, () -> visits.guestCheck(dining.token(), key, "view"));
    var outdatedPrice = new OrderService.CreateOrder(input.items(), "", null, key, BigDecimal.ONE);
    assertThrows(
        ResponseStatusException.class,
        () -> orders.placeFromQr(dining.token(), "order-old-price", outdatedPrice));
    assertNull(visits.list(owner, dining.branch()).getFirst().get("visit_id"));
    assertEquals(key, visits.guestSettings(dining.token()).get("order_key").toString());

    var placed = orders.placeFromQr(dining.token(), "order-after-scan", input);
    UUID visit = (UUID) visits.list(owner, dining.branch()).getFirst().get("visit_id");
    assertNotNull(visit);
    assertNull(
        db.queryForObject("SELECT opened_by FROM table_visits WHERE id=?", UUID.class, visit));
    assertEquals(key, visits.guestSettings(dining.token()).get("order_key").toString());

    String receipt = placed.get("public_token").toString();
    UUID ticket =
        db.queryForObject(
            "SELECT id FROM restaurant_orders WHERE public_token=?",
            UUID.class,
            UUID.fromString(receipt));
    assertThrows(
        ResponseStatusException.class, () -> visits.guestCheck(dining.token(), receipt, "view"));
    markServed(owner, ticket);
    assertEquals(
        new BigDecimal("200.00"), visits.guestCheck(dining.token(), receipt, "view").get("total"));

    visits.update(owner, dining.branch(), dining.table(), visit, "close");
    String nextKey = visits.guestSettings(dining.token()).get("order_key").toString();
    assertNotEquals(key, nextKey);
    assertEquals(
        410,
        assertThrows(
                ResponseStatusException.class,
                () -> orders.placeFromQr(dining.token(), "closed-visit-key", input))
            .getStatusCode()
            .value());

    visits.open(owner, dining.branch(), dining.table());
    assertEquals(nextKey, visits.guestSettings(dining.token()).get("order_key").toString());
    assertThrows(
        ResponseStatusException.class, () -> visits.guestCheck(dining.token(), receipt, "view"));
    assertThrows(
        ResponseStatusException.class,
        () -> orders.placeFromQr(dining.token(), "old-visit-key", input));
    assertEquals(
        placed.get("public_token"),
        orders.placeFromQr(dining.token(), "order-after-scan", input).get("public_token"));
  }

  @Test
  void tableQrSignsAreAvailableToOwnersAndAssignedStaff() throws Exception {
    var dining = restaurant();
    var server = waiter(dining.branch());
    var manager = account("MANAGER");
    db.update(
        "INSERT INTO branch_assignments(user_id,branch_id) VALUES (?,?)",
        manager.actor().id(),
        dining.branch());
    String path = "/api/qr/table/{id}";
    mvc.perform(get(path, dining.table())).andExpect(status().isUnauthorized());
    byte[] png =
        mvc.perform(get(path, dining.table()).header("Authorization", dining.owner().session()))
            .andExpect(status().isOk())
            .andExpect(content().contentType(MediaType.IMAGE_PNG))
            .andReturn()
            .getResponse()
            .getContentAsByteArray();
    var bitmap =
        new BinaryBitmap(
            new HybridBinarizer(
                new BufferedImageLuminanceSource(ImageIO.read(new ByteArrayInputStream(png)))));
    URI menuLink = URI.create(new QRCodeReader().decode(bitmap).getText());
    assertEquals("/menu/" + dining.token(), menuLink.getPath());
    assertNull(menuLink.getQuery());
    mvc.perform(get(path, restaurant().table()).header("Authorization", dining.owner().session()))
        .andExpect(status().isForbidden());
    mvc.perform(get(path, dining.table()).header("Authorization", manager.session()))
        .andExpect(status().isOk());
    mvc.perform(get(path, dining.table()).header("Authorization", server.session()))
        .andExpect(status().isOk());
    mvc.perform(get(path, restaurant().table()).header("Authorization", server.session()))
        .andExpect(status().isForbidden());
    mvc.perform(
            get("/api/qr/branch/{id}", dining.branch()).header("Authorization", server.session()))
        .andExpect(status().isForbidden());
    mvc.perform(
            get("/api/qr/branch/{id}", dining.branch())
                .header("Authorization", dining.owner().session()))
        .andExpect(status().isOk());
  }

  @Test
  void newDishAndPhotoAreSavedTogether() throws Exception {
    var dining = restaurant();
    UUID restaurant =
        db.queryForObject(
            "select restaurant_id from branches where id=?", UUID.class, dining.branch());
    var item =
        new MockMultipartFile(
            "item",
            "item.json",
            "application/json",
            json.writeValueAsBytes(
                new MenuService.ItemInput("Korma", "Mains", "", new BigDecimal("180"), List.of())));
    String path = "/api/menu/restaurants/{id}";
    mvc.perform(
            multipart(path, restaurant)
                .file(item)
                .file(new MockMultipartFile("photo", "bad.jpg", "image/jpeg", new byte[] {1, 2, 3}))
                .header("Authorization", dining.owner().session()))
        .andExpect(status().isBadRequest());
    assertEquals(
        1,
        db.queryForObject(
            "select count(*) from menu_items where restaurant_id=?", Integer.class, restaurant));
    mvc.perform(
            multipart(path, restaurant)
                .file(item)
                .file(markedPhoto(320, 240, "dish.png"))
                .header("Authorization", dining.owner().session()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.photo_version").exists());
    mvc.perform(get("/api/public/menu/{token}", dining.token()))
        .andExpect(jsonPath("$[?(@.name == 'Korma')].photo_version").isNotEmpty());
  }

  @Test
  void catalogPhotoIsOwnerManagedPublishedAndReplacedWithoutKeepingTheUpload() throws Exception {
    var fixture = restaurant();
    var other = restaurant();
    var waiter = waiter(fixture.branch());
    var photo = markedPhoto(320, 640, "portrait.png");
    String write = "/api/menu/items/{id}/photo";
    String published = "/api/public/menu/photos/{id}";

    mvc.perform(
            multipart(write, fixture.item())
                .file(photo)
                .header("Authorization", other.owner().session()))
        .andExpect(status().isForbidden());
    mvc.perform(
            multipart(write, fixture.item()).file(photo).header("Authorization", waiter.session()))
        .andExpect(status().isForbidden());
    mvc.perform(
            multipart(write, fixture.item())
                .file(
                    new MockMultipartFile("photo", "fake.jpg", "image/jpeg", new byte[] {1, 2, 3}))
                .header("Authorization", fixture.owner().session()))
        .andExpect(status().isBadRequest());

    String initial = photoVersion(fixture, photo);
    mvc.perform(get("/api/public/menu/{token}", fixture.token()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].photo_version").value(initial));
    mvc.perform(get("/api/public/menu/{token}", other.token()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].photo_version").isEmpty());
    var response =
        mvc.perform(get(published, initial))
            .andExpect(status().isOk())
            .andExpect(content().contentType(MediaType.IMAGE_JPEG))
            .andReturn()
            .getResponse();
    var delivered = ImageIO.read(new ByteArrayInputStream(response.getContentAsByteArray()));
    assertEquals(320, delivered.getWidth());
    assertEquals(640, delivered.getHeight());
    assertTrue(new Color(delivered.getRGB(160, 10)).getRed() > 225);
    assertTrue(new Color(delivered.getRGB(160, 630)).getBlue() > 225);
    mvc.perform(get(published, initial).header("If-None-Match", response.getHeader("ETag")))
        .andExpect(status().isNotModified());

    String replacement = photoVersion(fixture, markedPhoto(1800, 600, "landscape.png"));
    assertNotEquals(initial, replacement);
    mvc.perform(get(published, initial)).andExpect(status().isNotFound());
    var wide =
        mvc.perform(get(published, replacement))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse();
    var resized = ImageIO.read(new ByteArrayInputStream(wide.getContentAsByteArray()));
    assertEquals(1200, resized.getWidth());
    assertEquals(400, resized.getHeight());
    mvc.perform(delete(write, fixture.item()).header("Authorization", fixture.owner().session()))
        .andExpect(status().isOk());
    mvc.perform(get(published, replacement)).andExpect(status().isNotFound());
  }

  private MockMultipartFile markedPhoto(int width, int height, String filename) throws Exception {
    var image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
    var graphics = image.createGraphics();
    try {
      graphics.setColor(Color.RED);
      graphics.fillRect(0, 0, width, height / 8);
      graphics.setColor(Color.BLUE);
      graphics.fillRect(0, height * 7 / 8, width, height / 8);
    } finally {
      graphics.dispose();
    }
    var bytes = new ByteArrayOutputStream();
    ImageIO.write(image, "png", bytes);
    return new MockMultipartFile("photo", filename, "image/png", bytes.toByteArray());
  }

  @Test
  void serviceEstimateFollowsBranchQueueKitchenStagesAndStaffCorrections() throws Exception {
    var fixture = restaurant();
    var other = restaurant();
    var owner = fixture.owner().actor();
    var waiter = waiter(fixture.branch());
    var request =
        new OrderService.CreateOrder(
            List.of(new OrderService.RequestedItem(fixture.item(), 1)), "");
    db.update("UPDATE menu_items SET prep_minutes=25 WHERE id=?", fixture.item());
    var older =
        orders.placeForStaff(waiter.actor(), fixture.branch(), "older-wait-ticket", request);
    var order = orders.placeForStaff(waiter.actor(), fixture.branch(), "estimated-ticket", request);
    UUID id = id(order);
    Instant placed = ((java.sql.Timestamp) order.get("created_at")).toInstant();
    UUID token = (UUID) order.get("public_token");
    db.update("UPDATE menu_items SET prep_minutes=60 WHERE id=?", fixture.item());

    JsonNode estimate = receipt(token).path("service_estimate");
    // 25 minutes snapshotted at order placement, plus 2 queued, 3 for service and 5 for the window.
    assertEquals(35, Duration.between(placed, time(estimate, "latest_at")).toMinutes());
    orders.status(owner, id(older), "CANCELLED", "Test removed the older ticket");
    assertEquals(
        33,
        Duration.between(placed, time(receipt(token).path("service_estimate"), "latest_at"))
            .toMinutes());

    String timing = "/api/orders/{id}/estimate";
    mvc.perform(
            patch(timing, id)
                .header("Authorization", other.owner().session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"minutes\":40}"))
        .andExpect(status().isForbidden());
    mvc.perform(
            patch(timing, id)
                .header("Authorization", waiter.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"minutes\":40}"))
        .andExpect(status().isOk());
    var override = receipt(token).path("service_estimate");
    long remaining =
        Duration.between(time(override, "server_time"), time(override, "latest_at")).toMinutes();
    assertTrue(remaining >= 42 && remaining <= 43);

    orders.status(owner, id, "ACCEPTED");
    orders.status(owner, id, "PREPARING");
    orders.status(owner, id, "READY");
    var ready = receipt(token);
    assertEquals("READY", ready.path("status").asText());
    assertFalse(ready.has("branch_id"));
    assertFalse(ready.has("service_estimate_at"));
    var readyEstimate = ready.path("service_estimate");
    assertTrue(
        Duration.between(time(readyEstimate, "server_time"), time(readyEstimate, "latest_at"))
                .toMinutes()
            <= 5);

    orders.status(owner, id, "SERVED");
    var served = receipt(token).path("service_estimate");
    assertNotNull(time(served, "served_at"));
    assertTrue(served.path("latest_at").isNull());
    mvc.perform(
            patch(timing, id)
                .header("Authorization", waiter.session())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"minutes\":10}"))
        .andExpect(status().isConflict());
    assertTrue(receipt((UUID) older.get("public_token")).path("service_estimate").isNull());
  }

  private String photoVersion(Fixture fixture, MockMultipartFile photo) throws Exception {
    var result =
        mvc.perform(
                multipart("/api/menu/items/{id}/photo", fixture.item())
                    .file(photo)
                    .header("Authorization", fixture.owner().session()))
            .andExpect(status().isOk())
            .andReturn();
    return json.readTree(result.getResponse().getContentAsByteArray())
        .path("photo_version")
        .asText();
  }

  private JsonNode receipt(UUID token) throws Exception {
    var result =
        mvc.perform(get("/api/public/orders/{token}", token))
            .andExpect(status().isOk())
            .andReturn();
    return json.readTree(result.getResponse().getContentAsByteArray());
  }

  private Instant time(JsonNode timing, String field) {
    return Instant.parse(timing.path(field).asText());
  }

  private void markServed(AuthService.Actor actor, UUID order) {
    for (String status : List.of("ACCEPTED", "PREPARING", "READY", "SERVED"))
      orders.status(actor, order, status);
  }

  private Fixture restaurant() {
    var owner = account("OWNER");
    UUID restaurant =
        id(
            locations.restaurant(
                owner.actor(),
                new ManagementService.Entry("Restaurant", null, null, null, null, null)));
    UUID branch =
        id(
            locations.branch(
                owner.actor(),
                new ManagementService.Entry("Dining", "", restaurant, null, null, null)));
    UUID table =
        id(
            locations.table(
                owner.actor(), new ManagementService.Entry("A1", null, null, branch, null, null)));
    UUID token =
        db.queryForObject("SELECT token FROM restaurant_tables WHERE id=?", UUID.class, table);
    UUID item =
        menu.addItem(
            owner.actor(),
            restaurant,
            new MenuService.ItemInput("Biryani", "Mains", "", new BigDecimal("200.00"), List.of()));
    return new Fixture(owner, branch, table, token, item);
  }

  private Account waiter(UUID branch) {
    return waiter(branch, "WAITER");
  }

  private Account waiter(UUID branch, String name) {
    var waiter = account("WAITER", name);
    db.update(
        "INSERT INTO branch_assignments(user_id,branch_id) VALUES (?,?)",
        waiter.actor().id(),
        branch);
    return waiter;
  }

  private Account account(String role) {
    return account(role, role);
  }

  private Account account(String role, String name) {
    var credentials =
        new AuthService.Credentials(UUID.randomUUID() + "@example.test", "ExamplePass123!", name);
    UUID id = auth.createUser(credentials, role);
    String session =
        switch (role) {
          case "OWNER", "MANAGER" -> "Bearer " + auth.login(credentials).token();
          case "WAITER" -> "Bearer " + auth.loginWaiter(credentials).token();
          default -> "";
        };
    return new Account(new AuthService.Actor(id, role, name), session);
  }

  private int claimResult(AuthService.Actor actor, UUID order) {
    try {
      orders.assignService(actor, order, actor.id());
      return 200;
    } catch (ResponseStatusException error) {
      return error.getStatusCode().value();
    }
  }

  private static UUID id(Object row) {
    return (UUID) ((Map<?, ?>) row).get("id");
  }

  record Account(AuthService.Actor actor, String session) {}

  record Fixture(Account owner, UUID branch, UUID table, UUID token, UUID item) {}
}
