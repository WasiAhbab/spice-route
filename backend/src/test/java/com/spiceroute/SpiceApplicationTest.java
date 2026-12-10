package com.spiceroute;

import static org.junit.jupiter.api.Assertions.*;

import com.spiceroute.feedback.FeedbackService;
import com.spiceroute.management.DiningTableRepository;
import com.spiceroute.management.ManagementService;
import com.spiceroute.security.AuthService;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest
@org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class SpiceApplicationTest {
  @Container static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:16");

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry properties) {
    properties.add("spring.datasource.url", postgres::getJdbcUrl);
    properties.add("spring.datasource.username", postgres::getUsername);
    properties.add("spring.datasource.password", postgres::getPassword);
  }

  @Autowired AuthService auth;
  @Autowired com.spiceroute.security.UserRepository users;
  @Autowired org.springframework.test.web.servlet.MockMvc mvc;
  @Autowired com.spiceroute.subscription.RenewalNoticeJob notices;
  @Autowired ManagementService management;
  @Autowired DiningTableRepository tables;
  @Autowired FeedbackService feedback;
  @Autowired com.spiceroute.feedback.FeedbackPageService pages;
  @Autowired com.spiceroute.subscription.EntitlementService limits;
  @Autowired com.spiceroute.billing.PaymentStore payments;

  @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
  com.spiceroute.billing.SslCommerzSandbox gateway;

  @Autowired com.fasterxml.jackson.databind.ObjectMapper json;
  @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
  @Autowired com.spiceroute.orders.MenuService menus;
  @Autowired com.spiceroute.orders.OrderService orders;
  @Autowired com.spiceroute.orders.OrderTickets tickets;
  @Autowired com.spiceroute.orders.RecommendationService recommendations;
  @Autowired com.spiceroute.analytics.OverviewService overview;
  @Autowired com.spiceroute.subscription.RetentionController retention;

  @Test
  void waiterOrderingIsTenantScopedIdempotentAndOrderFeedbackIsAnonymousAndUnique()
      throws Exception {
    var owner = createOwner();
    UUID restaurant = id(management.restaurant(owner, entry("Ordering test", null, null)));
    UUID branch = id(management.branch(owner, entry("Dining", restaurant, null)));
    UUID diningTable = id(management.table(owner, entry("A1", null, branch)));
    UUID burger =
        menus.addItem(
            owner,
            restaurant,
            new com.spiceroute.orders.MenuService.ItemInput(
                "Burger",
                "Burgers",
                "",
                new java.math.BigDecimal("450.00"),
                java.util.List.of("halal")));
    UUID fries =
        menus.addItem(
            owner,
            restaurant,
            new com.spiceroute.orders.MenuService.ItemInput(
                "Fries",
                "Sides",
                "",
                new java.math.BigDecimal("120.00"),
                java.util.List.of("halal")));
    menus.pairing(
        owner,
        restaurant,
        new com.spiceroute.orders.MenuService.PairingInput(burger, fries, "Popular choice"));
    assertTrue(
        recommendations
            .suggest(branch, java.util.List.of(burger), java.util.List.of("halal"))
            .stream()
            .anyMatch(i -> fries.equals(i.get("id"))));

    UUID waiterId =
        auth.createUser(
            new AuthService.Credentials(
                UUID.randomUUID() + "@example.test", "ExamplePass123!", "Waiter"),
            "WAITER");
    jdbc.update("insert into branch_assignments(user_id,branch_id) values(?,?)", waiterId, branch);
    var waiter = new AuthService.Actor(waiterId, "WAITER", "Waiter");
    String waiterEmail =
        jdbc.queryForObject("select email from users where id=?", String.class, waiterId);
    assertEquals(
        "WAITER",
        auth.loginWaiter(new AuthService.Credentials(waiterEmail, "ExamplePass123!", null)).role());
    assertThrows(
        ResponseStatusException.class,
        () -> auth.login(new AuthService.Credentials(waiterEmail, "ExamplePass123!", null)));

    String session =
        auth.loginWaiter(new AuthService.Credentials(waiterEmail, "ExamplePass123!", null)).token();
    var get =
        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                "/api/orders/branches/{branchId}/menu", branch)
            .header("Authorization", "Bearer " + session);
    mvc.perform(get)
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                    "$[0].dietary_tags[0]")
                .value("halal"));

    var request =
        new com.spiceroute.orders.OrderService.CreateOrder(
            java.util.List.of(new com.spiceroute.orders.OrderService.RequestedItem(burger, 1)), "");
    var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
    try {
      var a =
          pool.submit(
              () -> orders.placeForStaff(waiter, branch, "same-idempotency-key-01", request));
      var b =
          pool.submit(
              () -> orders.placeForStaff(waiter, branch, "same-idempotency-key-01", request));
      assertEquals(a.get().get("id"), b.get().get("id"));
    } finally {
      pool.shutdownNow();
    }
    var order = orders.placeForStaff(waiter, branch, "feedback-idempotency-01", request);
    UUID publicToken = (UUID) order.get("public_token");
    var otherOwner = createOwner();
    UUID otherRestaurant =
        id(management.restaurant(otherOwner, entry("Other restaurant", null, null)));
    UUID otherBranch =
        id(management.branch(otherOwner, entry("Other branch", otherRestaurant, null)));
    assertThrows(ResponseStatusException.class, () -> tickets.kitchen(waiter, otherBranch));
    UUID foreignTable = id(management.table(otherOwner, entry("Other", null, otherBranch)));
    var foreignOrder =
        new com.spiceroute.orders.OrderService.CreateOrder(request.items(), "", foreignTable);
    assertThrows(
        ResponseStatusException.class,
        () -> orders.placeForStaff(waiter, branch, "foreign-table-idempotency-01", foreignOrder));
    var tableOrder =
        new com.spiceroute.orders.OrderService.CreateOrder(
            request.items(), "At table", diningTable);
    assertEquals(
        "A1",
        orders
            .placeForStaff(waiter, branch, "assigned-table-idempotency-01", tableOrder)
            .get("table_label"));

    var actorManager = new AuthService.Actor(UUID.randomUUID(), "MANAGER", "Other manager");
    assertThrows(ResponseStatusException.class, () -> menus.branchMenu(actorManager, branch));

    UUID staffOrder = (UUID) order.get("id");
    for (String step : java.util.List.of("ACCEPTED", "PREPARING", "READY", "SERVED")) {
      orders.status(waiter, staffOrder, step);
    }
    var feedbackRequest =
        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                "/api/public/feedback/order/" + publicToken)
            .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
            .content(
                json.writeValueAsString(
                    Map.of(
                        "food",
                        5,
                        "environment",
                        4,
                        "staff",
                        5,
                        "overall",
                        5,
                        "waiter",
                        5,
                        "comment",
                        "Good service")));
    mvc.perform(feedbackRequest)
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
    mvc.perform(feedbackRequest)
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                .isConflict());
    var page =
        pages.page(
            owner,
            new com.spiceroute.feedback.FeedbackPageService.Filter(
                null, branch, null, null, null, null, null, null, null),
            0);
    assertTrue(page.content().stream().anyMatch(row -> "Staff order".equals(row.table_label())));
  }

  @Test
  void itemSuggestionsStayWithTheirDishAndRespectSavedChoicesAndStock() {
    var owner = createOwner();
    UUID restaurant = id(management.restaurant(owner, entry("Suggestions test", null, null)));
    UUID branch = id(management.branch(owner, entry("Dining", restaurant, null)));
    java.util.function.BiFunction<String, String, UUID> add =
        (name, category) ->
            menus.addItem(
                owner,
                restaurant,
                new com.spiceroute.orders.MenuService.ItemInput(
                    name, category, "", java.math.BigDecimal.TEN, java.util.List.of()));
    UUID burger = add.apply("Beef Burger", "Snacks");
    UUID fries = add.apply("French Fries", "Sides");
    UUID biryani = add.apply("Chicken Biryani", "Mains");
    UUID coke = add.apply("Coke", "Drinks");
    assertEquals(java.util.Set.of(fries, coke), suggestionIds(branch, burger));
    assertEquals(java.util.Set.of(coke), suggestionIds(branch, biryani));
    assertEquals(
        java.util.List.of(coke),
        menus.itemSuggestions(owner, restaurant, biryani).get("suggestedItemIds"));

    var history =
        new com.spiceroute.orders.OrderService.CreateOrder(
            java.util.List.of(
                new com.spiceroute.orders.OrderService.RequestedItem(biryani, 1),
                new com.spiceroute.orders.OrderService.RequestedItem(fries, 1)),
            "Test order");
    for (int index = 0; index < 3; index++) {
      UUID ticket =
          (UUID)
              orders
                  .placeForStaff(owner, branch, "pairing-regression-order-" + index, history)
                  .get("id");
      for (String stage : java.util.List.of("ACCEPTED", "PREPARING", "READY", "SERVED")) {
        orders.status(owner, ticket, stage);
      }
    }
    assertEquals(java.util.Set.of(coke), suggestionIds(branch, biryani));

    menus.pairing(
        owner,
        restaurant,
        new com.spiceroute.orders.MenuService.PairingInput(biryani, coke, "Chilled with biryani"));
    var mixed = recommendations.suggest(branch, java.util.List.of(burger, biryani));
    assertEquals(2, mixed.size());
    assertTrue(
        mixed.stream()
            .anyMatch(row ->
                coke.equals(row.get("id"))
                    && biryani.equals(row.get("source_item_id"))
                    && "Chilled with biryani".equals(row.get("reason"))));
    assertTrue(
        mixed.stream()
            .anyMatch(
                row -> fries.equals(row.get("id")) && burger.equals(row.get("source_item_id"))));

    menus.removePairing(owner, restaurant, biryani, coke);
    assertTrue(suggestionIds(branch, biryani).isEmpty());
    assertTrue(suggestionIds(branch, burger).contains(coke));
    menus.pairing(
        owner,
        restaurant,
        new com.spiceroute.orders.MenuService.PairingInput(biryani, coke, "Try it chilled"));
    menus.updateStock(owner, branch, coke, false);
    assertTrue(suggestionIds(branch, biryani).isEmpty());
    menus.updateStock(owner, branch, coke, true);
    assertEquals(java.util.Set.of(coke), suggestionIds(branch, biryani));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            menus.pairing(
                owner,
                restaurant,
                new com.spiceroute.orders.MenuService.PairingInput(biryani, biryani, "")));
    assertThrows(
        ResponseStatusException.class,
        () -> menus.itemSuggestions(createOwner(), restaurant, biryani));
  }

  private java.util.Set<UUID> suggestionIds(UUID branch, UUID item) {
    return recommendations.suggest(branch, java.util.List.of(item)).stream()
        .map(row -> (UUID) row.get("id"))
        .collect(java.util.stream.Collectors.toSet());
  }

  @Test
  void checkoutRecoveryIsOwnerScopedAndArchivedLocalTestsCannotActivate() {
    var owner = createOwner();
    var stranger = createOwner();
    var plan = com.spiceroute.subscription.Plan.PRO;
    String archived = "a" + UUID.randomUUID().toString().replace("-", "").substring(0, 29);
    String hostedUrl = "https://sandbox.sslcommerz.com/test-checkout";
    jdbc.update(
        """
        INSERT INTO payment_transactions(id,owner_id,plan,amount,status,channel,checkout_url)
        VALUES (?,?,?,?,'PENDING','LOCAL',?)
        """,
        archived,
        owner.id(),
        plan.name(),
        plan.price,
        hostedUrl);

    var archivedResult = (Map<?, ?>) payments.result(owner.id(), archived).get("payment");
    assertEquals(false, archivedResult.get("resumable"));
    assertNull(archivedResult.get("checkout_url"));
    assertThrows(
        IllegalArgumentException.class,
        () -> payments.activate(archived, "fake", json.createObjectNode()));
    assertEquals("FREE", limits.overview(owner).get("plan"));

    String hosted = payments.create(owner.id(), plan);
    payments.saveHostedUrl(hosted, hostedUrl);
    var result = (Map<?, ?>) payments.result(owner.id(), hosted).get("payment");
    assertEquals(hostedUrl, result.get("checkout_url"));
    assertEquals(true, result.get("resumable"));
    assertThrows(ResponseStatusException.class, () -> payments.create(owner.id(), plan));
    assertThrows(ResponseStatusException.class, () -> payments.result(stranger.id(), hosted));
  }

  @Test
  void missingSandboxConfigurationDoesNotCreateACheckout() throws Exception {
    String email = UUID.randomUUID() + "@example.test";
    var credentials = new AuthService.Credentials(email, "ExamplePass123!", "Owner");
    UUID owner = auth.createUser(credentials, "OWNER");
    String authorization = "Bearer " + auth.login(credentials).token();
    org.mockito.Mockito.doReturn(false).when(gateway).configured();

    var status = org.springframework.test.web.servlet.result.MockMvcResultMatchers.status();
    var mode = org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.mode");
    mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/billing")
                .header("Authorization", authorization))
        .andExpect(status.isOk())
        .andExpect(mode.value("UNAVAILABLE"));
    mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                    "/api/billing/checkout")
                .header("Authorization", authorization)
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("plan", "PRO"))))
        .andExpect(status.isServiceUnavailable());
    assertTrue(payments.history(owner).isEmpty());
  }

  @Test
  void expiredCheckoutHidesTheLinkAndStillAcceptsLateVerification() {
    var owner = createOwner();
    var plan = com.spiceroute.subscription.Plan.PRO;
    String id = payments.create(owner.id(), plan);
    payments.saveHostedUrl(id, "https://sandbox.sslcommerz.com/old-checkout");
    jdbc.update(
        "UPDATE payment_transactions SET created_at=now()-interval '31 minutes' WHERE id=?", id);

    var expired = payments.history(owner.id()).getFirst();
    assertEquals("PENDING", expired.get("status"));
    assertEquals(true, expired.get("checkout_expired"));
    assertEquals(false, expired.get("resumable"));
    assertNull(expired.get("checkout_url"));
    assertNotEquals(id, payments.create(owner.id(), plan));

    var verified =
        json.createObjectNode()
            .put("status", "VALID")
            .put("tran_id", id)
            .put("val_id", "late-payment")
            .put("currency_type", "BDT")
            .put("risk_level", "0")
            .put("currency_amount", "1490.00");
    payments.activate(id, "late-payment", verified);
    var paid = (Map<?, ?>) payments.result(owner.id(), id).get("payment");
    assertEquals("PAID", paid.get("status"));
    assertEquals(false, paid.get("checkout_expired"));
    assertEquals("PRO", limits.overview(owner).get("plan"));
  }

  @Test
  void verifiedGatewayRiskIsAcknowledgedWithoutActivatingSubscription() throws Exception {
    var owner = createOwner();
    String id = payments.create(owner.id(), com.spiceroute.subscription.Plan.PRO);
    payments.saveHostedUrl(id, "https://sandbox.sslcommerz.com/risk-checkout");

    var verified =
        json.createObjectNode()
            .put("status", "VALID")
            .put("tran_id", id)
            .put("val_id", "risk-payment")
            .put("currency_type", "BDT")
            .put("risk_level", "1")
            .put("currency_amount", "1.00");
    org.mockito.Mockito.doReturn(verified).when(gateway).validate("risk-payment");
    var ipn =
        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                "/api/billing/callback/ipn")
            .param("tran_id", id)
            .param("val_id", "risk-payment");
    var status = org.springframework.test.web.servlet.result.MockMvcResultMatchers.status();
    mvc.perform(ipn).andExpect(status.isBadRequest());
    assertEquals("PENDING", payments.find(id).orElseThrow().status());

    verified.put("currency_amount", "1490.00");
    mvc.perform(ipn).andExpect(status.isOk());
    mvc.perform(ipn).andExpect(status.isOk());
    assertEquals("REVIEW_REQUIRED", payments.find(id).orElseThrow().status());
    assertEquals("FREE", limits.overview(owner).get("plan"));
    assertNull(payments.history(owner.id()).getFirst().get("checkout_url"));
  }

  @Test
  void hostedCheckoutResumesAndActivatesOnlyWithProviderVerification() throws Exception {
    var owner = createOwner();
    String email =
        jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, owner.id());
    String session =
        auth.login(new AuthService.Credentials(email, "ExamplePass123!", null)).token();
    String url = "https://sandbox.sslcommerz.com/test-checkout";
    org.mockito.Mockito.doReturn(true).when(gateway).configured();
    org.mockito.Mockito.doReturn(url)
        .when(gateway)
        .checkout(
            org.mockito.ArgumentMatchers.anyString(),
            org.mockito.ArgumentMatchers.eq(1490),
            org.mockito.ArgumentMatchers.anyString(),
            org.mockito.ArgumentMatchers.anyString(),
            org.mockito.ArgumentMatchers.anyString());

    var status = org.springframework.test.web.servlet.result.MockMvcResultMatchers.status();
    var mode = org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.mode");
    mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/billing")
                .header("Authorization", "Bearer " + session))
        .andExpect(status.isOk())
        .andExpect(mode.value("SSLCOMMERZ"));
    var checkout =
        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                "/api/billing/checkout")
            .header("Authorization", "Bearer " + session)
            .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("plan", "PRO")));
    mvc.perform(checkout)
        .andExpect(status.isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.url")
                .value(url))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.channel")
                .value("SSLCOMMERZ"));
    Map<String, Object> pending = payments.history(owner.id()).getFirst();
    String id = (String) pending.get("id");
    assertEquals(url, pending.get("checkout_url"));

    var callback =
        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                "/api/billing/callback/success")
            .header("Origin", "https://sandbox.sslcommerz.com")
            .param("tran_id", id)
            .param("val_id", "provider-test-id");
    var verified =
        json.createObjectNode()
            .put("status", "VALID")
            .put("tran_id", id)
            .put("val_id", "provider-test-id")
            .put("currency_type", "BDT")
            .put("risk_level", "0")
            .put("currency_amount", "1.00");
    org.mockito.Mockito.doReturn(verified).when(gateway).validate("provider-test-id");
    mvc.perform(callback).andExpect(status.isSeeOther());
    assertEquals("FREE", limits.overview(owner).get("plan"));

    verified.put("currency_amount", "1490.00");
    mvc.perform(callback)
        .andExpect(status.isSeeOther())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl(
                "http://localhost:3000/dashboard/billing?transaction=" + id));
    assertEquals("PRO", limits.overview(owner).get("plan"));
    assertNull(payments.history(owner.id()).getFirst().get("checkout_url"));
    Object expiry = limits.overview(owner).get("expiresAt");
    mvc.perform(callback).andExpect(status.isSeeOther());
    assertEquals(expiry, limits.overview(owner).get("expiresAt"));
  }

  @Test
  void migrationsAndRepositoriesLoad() {}

  @Test
  void archiveAndRestorePreserveQrAndRejectForeignOwner() {
    UUID ownerId =
        auth.createUser(
            new AuthService.Credentials(
                UUID.randomUUID() + "@example.test", "ExamplePass123!", "Owner"),
            "OWNER");
    var owner = new AuthService.Actor(ownerId, "OWNER", "Owner");
    var foreign = new AuthService.Actor(UUID.randomUUID(), "OWNER", "Other");
    UUID restaurant =
        id(
            management.restaurant(
                owner, new ManagementService.Entry("Restaurant", null, null, null, null, null)));
    UUID branch =
        id(
            management.branch(
                owner,
                new ManagementService.Entry("Branch", "Address", restaurant, null, null, null)));
    UUID table =
        id(
            management.table(
                owner, new ManagementService.Entry("Table 1", null, null, branch, null, null)));
    UUID token = tables.findById(table).orElseThrow().getToken();
    assertThrows(
        ResponseStatusException.class,
        () ->
            management.changeBranch(
                foreign, branch, new ManagementService.Update("Foreign rename", null, null, null)));
    management.changeBranch(owner, branch, new ManagementService.Update(null, null, null, true));
    assertThrows(ResponseStatusException.class, () -> feedback.lookup(token));
    management.changeBranch(
        owner, branch, new ManagementService.Update("Renamed", null, null, false));
    assertEquals("Renamed", feedback.lookup(token).get("branch"));
    management.updateRestaurant(
        owner, restaurant, new ManagementService.Update(null, null, null, true));
    assertThrows(ResponseStatusException.class, () -> feedback.lookup(token));
    management.updateRestaurant(
        owner, restaurant, new ManagementService.Update(null, null, null, false));
    assertEquals(table, feedback.lookup(token).get("id"));
    management.rotateQr(owner, table);
    assertThrows(ResponseStatusException.class, () -> feedback.lookup(token));
    assertEquals(table, feedback.lookup(tables.findById(table).orElseThrow().getToken()).get("id"));
  }

  @Test
  void freeLimitsAndSingleManagerAreEnforced() {
    var owner = createOwner();
    UUID restaurant = id(management.restaurant(owner, entry("First", null, null)));
    management.restaurant(owner, entry("Second", null, null));
    assertThrows(
        ResponseStatusException.class,
        () -> management.restaurant(owner, entry("Third", null, null)));
    UUID branch = id(management.branch(owner, entry("Branch A", restaurant, null)));
    assertThrows(
        ResponseStatusException.class,
        () -> management.branch(owner, entry("Branch B", restaurant, null)));
    for (int i = 0; i < 5; i++) management.table(owner, entry("T-" + i, null, branch));
    assertThrows(
        ResponseStatusException.class, () -> management.table(owner, entry("T-6", null, branch)));
    management.manager(
        owner,
        new ManagementService.Entry(
            "Manager", null, null, branch, UUID.randomUUID() + "@example.test", "ExamplePass123!"));
    assertThrows(
        ResponseStatusException.class,
        () ->
            management.manager(
                owner,
                new ManagementService.Entry(
                    "Second manager",
                    null,
                    null,
                    branch,
                    UUID.randomUUID() + "@example.test",
                    "ExamplePass123!")));
  }

  @org.junit.jupiter.params.ParameterizedTest
  @org.junit.jupiter.params.provider.CsvSource({"FREE,1,5", "PRO,3,20", "ENTERPRISE,10,50"})
  void locationCapacityMatchesThePlanAndSharesTablesAcrossRestaurants(
      String plan, int branchLimit, int tableLimit) {
    var owner = createOwner();
    if (!plan.equals("FREE")) {
      jdbc.update(
          "INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,?,now()+interval '1 month')",
          owner.id(),
          plan);
    }
    UUID first = id(management.restaurant(owner, entry("First", null, null)));
    UUID second = id(management.restaurant(owner, entry("Second", null, null)));
    UUID firstBranch = id(management.branch(owner, entry("First branch", first, null)));
    UUID secondBranch = id(management.branch(owner, entry("Second branch", second, null)));
    for (int i = 1; i < branchLimit; i++)
      management.branch(owner, entry("Branch " + i, first, null));
    var branchError =
        assertThrows(
            ResponseStatusException.class,
            () -> management.branch(owner, entry("Over branch limit", first, null)));
    assertEquals(409, branchError.getStatusCode().value());

    UUID disabled = id(management.table(owner, entry("Disabled", null, secondBranch)));
    management.toggle(owner, disabled);
    for (int i = 1; i < tableLimit; i++) {
      management.table(owner, entry("Table " + i, null, i % 2 == 0 ? firstBranch : secondBranch));
    }
    var tableError =
        assertThrows(
            ResponseStatusException.class,
            () -> management.table(owner, entry("Over workspace limit", null, firstBranch)));
    assertEquals(409, tableError.getStatusCode().value());
    var usage = limits.overview(owner);
    assertEquals(branchLimit, usage.get("branchLimit"));
    assertEquals(tableLimit, usage.get("tableLimit"));
    assertEquals((long) branchLimit + 1, usage.get("branchesUsed"));
    assertEquals((long) branchLimit * 2, usage.get("branchCapacity"));
    assertEquals((long) tableLimit, usage.get("tablesUsed"));
    assertEquals(0L, usage.get("lockedTables"));
  }

  @Test
  void concurrentTableRequestsShareTheLastWorkspaceSlot() throws Exception {
    var owner = createOwner();
    UUID first = id(management.restaurant(owner, entry("First", null, null)));
    UUID second = id(management.restaurant(owner, entry("Second", null, null)));
    UUID firstBranch = id(management.branch(owner, entry("First branch", first, null)));
    UUID secondBranch = id(management.branch(owner, entry("Second branch", second, null)));
    for (int i = 0; i < 4; i++)
      management.table(owner, entry("Existing table " + i, null, firstBranch));

    var start = new java.util.concurrent.CountDownLatch(1);
    try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      var requests =
          java.util.List.of(firstBranch, secondBranch).stream()
              .map(branch ->
                  pool.submit(() -> {
                    start.await();
                    try {
                      management.table(owner, entry("Last slot", null, branch));
                      return 200;
                    } catch (ResponseStatusException error) {
                      return error.getStatusCode().value();
                    }
                  }))
              .toList();
      start.countDown();
      var statuses = new java.util.ArrayList<Integer>();
      for (var request : requests)
        statuses.add(request.get(10, java.util.concurrent.TimeUnit.SECONDS));
      assertEquals(java.util.List.of(200, 409), statuses.stream().sorted().toList());
    }
    assertEquals(5L, limits.overview(owner).get("tablesUsed"));
  }

  @Test
  void aSavedTableCanReplaceAnotherRestaurantsTableAfterLimitsFall() {
    var owner = createOwner();
    jdbc.update(
        "INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,'PRO',now()+interval '1 month')",
        owner.id());
    UUID first = id(management.restaurant(owner, entry("First", null, null)));
    UUID second = id(management.restaurant(owner, entry("Second", null, null)));
    UUID firstBranch = id(management.branch(owner, entry("First branch", first, null)));
    UUID secondBranch = id(management.branch(owner, entry("Second branch", second, null)));
    for (int i = 0; i < 5; i++) management.table(owner, entry("Table " + i, null, firstBranch));
    UUID saved = id(management.table(owner, entry("Saved table", null, secondBranch)));
    jdbc.update("UPDATE restaurant_tables SET created_at=now()+interval '1 day' WHERE id=?", saved);
    UUID token = tables.findById(saved).orElseThrow().getToken();

    jdbc.update(
        "UPDATE subscriptions SET expires_at=now()-interval '8 days' WHERE owner_id=?", owner.id());
    assertEquals(6L, limits.overview(owner).get("tablesUsed"));
    assertEquals(1L, limits.overview(owner).get("lockedTables"));
    assertThrows(ResponseStatusException.class, () -> feedback.lookup(token));
    retention.keep(owner, "table", saved);
    assertEquals(saved, feedback.lookup(token).get("id"));
    assertEquals(1L, limits.overview(owner).get("lockedTables"));
  }

  @Test
  void overviewAggregatesOnlyAccessibleLocationsAndFiltersByTableAndRating() throws Exception {
    var owner = createOwner();
    var outsider = createOwner();
    UUID first = id(management.restaurant(owner, entry("First restaurant", null, null)));
    UUID second = id(management.restaurant(owner, entry("Second restaurant", null, null)));
    UUID privateRestaurant =
        id(management.restaurant(outsider, entry("Private restaurant", null, null)));
    UUID firstBranch = id(management.branch(owner, entry("First branch", first, null)));
    UUID secondBranch = id(management.branch(owner, entry("Second branch", second, null)));
    UUID privateBranch =
        id(management.branch(outsider, entry("Private branch", privateRestaurant, null)));
    UUID table = submitOverviewRating(owner, firstBranch, 5);
    submitOverviewRating(owner, firstBranch, 4);
    submitOverviewRating(owner, secondBranch, 2);
    submitOverviewRating(outsider, privateBranch, 1);
    var today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Dhaka"));
    var all =
        new com.spiceroute.analytics.OverviewService.Filter(
            today.minusDays(1), today.plusDays(1), null, null, null, null);
    var summary = overview.summarize(owner, all);
    assertEquals(3, summary.metrics().responses());
    assertEquals(3.67, summary.metrics().average());
    assertEquals(1, summary.metrics().attention());
    assertEquals(2, summary.metrics().positive());
    assertEquals(2, summary.locations().size());
    assertEquals(
        3,
        summary.days().stream()
            .mapToLong(com.spiceroute.analytics.OverviewService.DayCount::count)
            .sum());

    var restaurant =
        new com.spiceroute.analytics.OverviewService.Filter(
            all.from(), all.to(), first, null, null, null);
    assertEquals(2, overview.summarize(owner, restaurant).metrics().responses());
    var filtered =
        new com.spiceroute.analytics.OverviewService.Filter(
            all.from(), all.to(), first, firstBranch, table, 5);
    assertEquals(1, overview.summarize(owner, filtered).metrics().responses());
    assertThrows(ResponseStatusException.class, () -> overview.summarize(outsider, filtered));

    UUID managerId =
        auth.createUser(
            new AuthService.Credentials(
                UUID.randomUUID() + "@example.test", "ExamplePass123!", "Manager"),
            "MANAGER");
    jdbc.update(
        "INSERT INTO branch_assignments(user_id,branch_id) VALUES (?,?)", managerId, secondBranch);
    var manager = new AuthService.Actor(managerId, "MANAGER", "Manager");
    assertEquals(1, overview.summarize(manager, all).metrics().responses());
    assertThrows(ResponseStatusException.class, () -> overview.summarize(manager, restaurant));

    String email =
        jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, owner.id());
    String session =
        auth.login(new AuthService.Credentials(email, "ExamplePass123!", null)).token();
    mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                    "/api/analytics/overview")
                .param("from", all.from().toString())
                .param("to", all.to().toString())
                .header("Authorization", "Bearer " + session))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                    "$.metrics.responses")
                .value(3))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                    "$.locations.length()")
                .value(2));
  }

  private UUID submitOverviewRating(AuthService.Actor owner, UUID branch, int rating) {
    UUID table = id(management.table(owner, entry("Overview table " + rating, null, branch)));
    UUID token = tables.findById(table).orElseThrow().getToken();
    feedback.submit(
        token, new FeedbackService.Submission(rating, "Overview response", null, null, "en"));
    return table;
  }

  @Test
  void feedbackPaginationIsTenantScopedAndDefaultsToAllTime() {
    var owner = createOwner();
    UUID restaurant = id(management.restaurant(owner, entry("First", null, null)));
    UUID branch = id(management.branch(owner, entry("Branch A", restaurant, null)));
    UUID table = id(management.table(owner, entry("T-1", null, branch)));
    UUID token = tables.findById(table).orElseThrow().getToken();
    for (int i = 0; i < 16; i++)
      feedback.submit(token, new FeedbackService.Submission(5, "Good service", null, null, "en"));
    var all =
        new com.spiceroute.feedback.FeedbackPageService.Filter(
            null, null, null, null, null, null, null, null, null);
    var first = pages.page(owner, all, 0);
    assertEquals(16, first.totalElements());
    assertEquals(15, first.content().size());
    assertEquals(1, pages.page(owner, all, 1).content().size());
    assertEquals(0, pages.page(createOwner(), all, 0).totalElements());
    var admin = new AuthService.Actor(UUID.randomUUID(), "ADMIN", "Admin");
    assertThrows(ResponseStatusException.class, () -> pages.page(admin, all, 0));
  }

  @Test
  void aiReservationLimitsAreReleasedWhenGenerationFails() {
    var owner = createOwner();
    UUID restaurant = id(management.restaurant(owner, entry("First", null, null)));
    UUID branch = id(management.branch(owner, entry("Branch A", restaurant, null)));
    UUID first = limits.reserve(branch);
    for (int i = 0; i < 4; i++) limits.complete(limits.reserve(branch));
    assertThrows(ResponseStatusException.class, () -> limits.reserve(branch));
    limits.release(first);
    limits.complete(limits.reserve(branch));
    assertThrows(ResponseStatusException.class, () -> limits.reserve(branch));
  }

  @Test
  void verifiedSandboxCallbackIsIdempotentAndRejectsWrongAmount() {
    var owner = createOwner();
    String id = payments.create(owner.id(), com.spiceroute.subscription.Plan.PRO);
    var verified =
        json.createObjectNode()
            .put("status", "VALID")
            .put("tran_id", id)
            .put("val_id", "sandbox-test-validation-" + id)
            .put("currency_type", "BDT")
            .put("risk_level", "0")
            .put("currency_amount", "1.00");
    assertThrows(
        IllegalArgumentException.class,
        () -> payments.activate(id, verified.path("val_id").asText(), verified));
    assertEquals(com.spiceroute.subscription.Plan.FREE, limits.plan(owner.id()));
    verified.put("currency_amount", "1490.00");
    payments.activate(id, verified.path("val_id").asText(), verified);
    Object expiry = limits.overview(owner).get("expiresAt");
    payments.activate(id, verified.path("val_id").asText(), verified);
    assertEquals(expiry, limits.overview(owner).get("expiresAt"));
    assertEquals(com.spiceroute.subscription.Plan.PRO, limits.plan(owner.id()));
  }

  @Test
  void renewalWindowAndLatePaymentsAreEnforcedByDatabaseService() {
    var owner = createOwner();
    var plan = com.spiceroute.subscription.Plan.PRO;
    var zone = java.time.ZoneId.of("Asia/Dhaka");
    var expiry = java.time.OffsetDateTime.now(zone).plusDays(10).withNano(0);
    jdbc.update(
        "INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,?,?) ON CONFLICT(owner_id) DO UPDATE SET plan=EXCLUDED.plan,expires_at=EXCLUDED.expires_at",
        owner.id(),
        plan.name(),
        expiry);

    assertEquals(false, limits.overview(owner).get("renewalAvailable"));
    assertThrows(ResponseStatusException.class, () -> payments.create(owner.id(), plan));

    var renewalExpiry = expiry.minusDays(7);
    jdbc.update(
        "UPDATE subscriptions SET expires_at=? WHERE owner_id=?", renewalExpiry, owner.id());
    assertEquals(true, limits.overview(owner).get("renewalAvailable"));

    String first = payments.create(owner.id(), plan);
    // Simulate an abandoned session that later returns a valid gateway callback.
    jdbc.update(
        "UPDATE payment_transactions SET created_at=now()-interval '31 minutes' WHERE id=?", first);
    String second = payments.create(owner.id(), plan);
    activatePro(second);
    var renewed = limits.window(owner.id());
    assertEquals(renewalExpiry.plusMonths(1).toInstant(), renewed.expiresAt().toInstant());
    assertFalse(renewed.renewalAvailable());
    assertThrows(ResponseStatusException.class, () -> payments.create(owner.id(), plan));

    activatePro(first);
    activatePro(first);
    assertEquals("REVIEW_REQUIRED", payments.find(first).orElseThrow().status());
    assertEquals("PAID", payments.find(second).orElseThrow().status());
    assertEquals(renewed.expiresAt(), limits.window(owner.id()).expiresAt());
  }

  @Test
  void quotaLocksAreReversibleAndPaymentResultsAreOwnerScoped() {
    var owner = createOwner();
    jdbc.update(
        "INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,'PRO',now()+interval '1 day')",
        owner.id());
    UUID first = id(management.restaurant(owner, entry("First", null, null)));
    UUID second = id(management.restaurant(owner, entry("Second", null, null)));
    UUID third = id(management.restaurant(owner, entry("Third", null, null)));
    jdbc.update("UPDATE restaurants SET created_at=now()-interval '3 days' WHERE id=?", first);
    jdbc.update("UPDATE restaurants SET created_at=now()-interval '2 days' WHERE id=?", second);
    jdbc.update("UPDATE restaurants SET created_at=now()-interval '1 day' WHERE id=?", third);
    UUID branch = id(management.branch(owner, entry("Branch", third, null)));
    UUID table = id(management.table(owner, entry("Table", null, branch)));
    UUID token = tables.findById(table).orElseThrow().getToken();
    jdbc.update(
        "UPDATE subscriptions SET expires_at=now()-interval '1 day' WHERE owner_id=?", owner.id());
    assertEquals("GRACE", limits.overview(owner).get("lifecycle"));
    assertDoesNotThrow(() -> feedback.lookup(token));
    jdbc.update(
        "UPDATE subscriptions SET expires_at=now()-interval '8 days' WHERE owner_id=?", owner.id());
    assertEquals("EXPIRED", limits.overview(owner).get("lifecycle"));
    assertEquals(1L, limits.overview(owner).get("lockedRestaurants"));
    assertThrows(ResponseStatusException.class, () -> feedback.lookup(token));
    String payment = payments.create(owner.id(), com.spiceroute.subscription.Plan.PRO);
    assertThrows(ResponseStatusException.class, () -> payments.result(createOwner().id(), payment));
    activatePro(payment);
    assertDoesNotThrow(() -> feedback.lookup(token));
    assertEquals(0L, limits.overview(owner).get("lockedRestaurants"));
  }

  @Test
  void adminBootstrapDoesNotPromoteAnOwner() {
    var owner = createOwner();
    String email =
        jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, owner.id());
    var bootstrap =
        new com.spiceroute.security.AdminBootstrap(auth, users, email, "ExamplePass123!");
    assertThrows(IllegalStateException.class, () -> bootstrap.run(null));
    assertEquals("OWNER", users.findById(owner.id()).orElseThrow().getRole());
  }

  @Test
  void administratorAndWorkspaceSignInAreSeparated() throws Exception {
    String adminEmail = UUID.randomUUID() + "@example.test";
    String ownerEmail = UUID.randomUUID() + "@example.test";
    String password = "ExamplePass123!";
    auth.createUser(new AuthService.Credentials(adminEmail, password, "Admin"), "ADMIN");
    auth.createUser(new AuthService.Credentials(ownerEmail, password, "Owner"), "OWNER");

    var post =
        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                "/api/auth/admin/login")
            .contentType(org.springframework.http.MediaType.APPLICATION_JSON);
    var ownerCredentials =
        json.writeValueAsString(new AuthService.Credentials(ownerEmail, password, null));
    var adminCredentials =
        json.writeValueAsString(new AuthService.Credentials(adminEmail, password, null));
    var status = org.springframework.test.web.servlet.result.MockMvcResultMatchers.status();

    mvc.perform(post.content(ownerCredentials)).andExpect(status.isUnauthorized());
    mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                    "/api/auth/login")
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content(adminCredentials))
        .andExpect(status.isUnauthorized());

    // An existing owner cookie must not interfere with the separate administrator sign-in.
    String ownerToken = auth.login(new AuthService.Credentials(ownerEmail, password, null)).token();
    var result =
        mvc.perform(
                org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                        "/api/auth/admin/login")
                    .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                    .header("Origin", "http://localhost:3000")
                    .cookie(new jakarta.servlet.http.Cookie("spice_session", ownerToken))
                    .content(adminCredentials))
            .andExpect(status.isOk())
            .andReturn();
    assertEquals(
        "ADMIN", json.readTree(result.getResponse().getContentAsString()).path("role").asText());
    String cookie = result.getResponse().getHeader("Set-Cookie");
    assertNotNull(cookie);
    assertTrue(cookie.startsWith("spice_session="));
    String token = cookie.substring("spice_session=".length(), cookie.indexOf(';'));
    assertEquals("ADMIN", auth.require("Bearer " + token).role());
  }

  @Test
  void adminCannotReadGuestContentAndOwnerCannotOpenPlatformDirectory() throws Exception {
    var owner = createOwner();
    UUID restaurant =
        id(management.restaurant(owner, entry("Privacy test restaurant", null, null)));
    UUID branch = id(management.branch(owner, entry("Privacy test branch", restaurant, null)));
    UUID table = id(management.table(owner, entry("Privacy test table", null, branch)));
    feedback.submit(
        tables.findById(table).orElseThrow().getToken(),
        new FeedbackService.Submission(5, "private-guest-secret-marker", null, null, "en"));
    String ownerEmail =
        jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, owner.id());
    String ownerToken =
        auth.login(new AuthService.Credentials(ownerEmail, "ExamplePass123!", null)).token();
    String adminEmail = UUID.randomUUID() + "@example.test";
    auth.createUser(new AuthService.Credentials(adminEmail, "ExamplePass123!", "Admin"), "ADMIN");
    String adminToken =
        auth.loginAdmin(new AuthService.Credentials(adminEmail, "ExamplePass123!", null)).token();
    var platform = "/api/manage/admin/platform/directory?section=restaurants";
    var get = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(platform);
    mvc.perform(get.header("Authorization", "Bearer " + ownerToken))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                .isForbidden());
    String directory =
        mvc.perform(
                org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(platform)
                    .header("Authorization", "Bearer " + adminToken))
            .andExpect(
                org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();
    assertFalse(directory.contains("private-guest-secret-marker"));
    assertFalse(directory.contains("customer_name"));
    assertFalse(directory.contains("welcome_message"));
    mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                    "/api/analytics/feedback/page")
                .header("Authorization", "Bearer " + adminToken))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                .isForbidden());
    mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                    "/api/manage/subscription/backup")
                .header("Authorization", "Bearer " + adminToken))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                .isForbidden());
    String backup =
        mvc.perform(
                org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                        "/api/manage/subscription/backup")
                    .header("Authorization", "Bearer " + ownerToken))
            .andExpect(
                org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();
    assertTrue(backup.contains("private-guest-secret-marker"));
    assertFalse(backup.contains("password_hash"));
  }

  @Test
  void renewalNoticesAreUniqueAndSupersededAfterRenewal() {
    var owner = createOwner();
    jdbc.update(
        "INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,'PRO',now()+interval '2 days')",
        owner.id());
    notices.tick();
    notices.tick();
    assertEquals(
        1L,
        jdbc.queryForObject(
            "SELECT count(*) FROM renewal_notices WHERE owner_id=? AND milestone=-3",
            Long.class,
            owner.id()));
    jdbc.update(
        "UPDATE subscriptions SET expires_at=now()-interval '6 days 1 hour' WHERE owner_id=?",
        owner.id());
    notices.tick();
    assertEquals(
        1L,
        jdbc.queryForObject(
            "SELECT count(*) FROM renewal_notices WHERE owner_id=? AND milestone=7 AND status='PENDING'",
            Long.class,
            owner.id()));
    jdbc.update(
        "UPDATE subscriptions SET expires_at=now()+interval '1 month' WHERE owner_id=?",
        owner.id());
    notices.tick();
    assertEquals(
        0L,
        jdbc.queryForObject(
            "SELECT count(*) FROM renewal_notices WHERE owner_id=? AND status='PENDING'",
            Long.class,
            owner.id()));
  }

  private void activatePro(String id) {
    var verified =
        json.createObjectNode()
            .put("status", "VALID")
            .put("tran_id", id)
            .put("val_id", "sandbox-test-validation-" + id)
            .put("currency_type", "BDT")
            .put("risk_level", "0")
            .put("currency_amount", "1490.00");
    payments.activate(id, verified.path("val_id").asText(), verified);
  }

  private AuthService.Actor createOwner() {
    UUID id =
        auth.createUser(
            new AuthService.Credentials(
                UUID.randomUUID() + "@example.test", "ExamplePass123!", "Owner"),
            "OWNER");
    return new AuthService.Actor(id, "OWNER", "Owner");
  }

  private ManagementService.Entry entry(String name, UUID restaurant, UUID branch) {
    return new ManagementService.Entry(name, null, restaurant, branch, null, null);
  }

  private UUID id(Object response) {
    return (UUID) ((Map<?, ?>) response).get("id");
  }
}
