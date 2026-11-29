package com.spiceroute;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import com.spiceroute.security.AuthService;
import com.spiceroute.management.ManagementService;
import com.spiceroute.management.DiningTableRepository;
import com.spiceroute.feedback.FeedbackService;
import java.util.Map;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest
@org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class SpiceApplicationTest {
    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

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
    @Autowired com.fasterxml.jackson.databind.ObjectMapper json;
    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test
    void migrationsAndRepositoriesLoad() {}

    @Test
    void archiveAndRestorePreserveQrAndRejectForeignOwner() {
        UUID ownerId = auth.createUser(new AuthService.Credentials(
            UUID.randomUUID() + "@example.test", "ExamplePass123!", "Owner"), "OWNER");
        var owner = new AuthService.Actor(ownerId, "OWNER", "Owner");
        var foreign = new AuthService.Actor(UUID.randomUUID(), "OWNER", "Other");
        UUID restaurant = id(management.restaurant(owner,
            new ManagementService.Entry("Restaurant", null, null, null, null, null)));
        UUID branch = id(management.branch(owner,
            new ManagementService.Entry("Branch", "Address", restaurant, null, null, null)));
        UUID table = id(management.table(owner,
            new ManagementService.Entry("Table 1", null, null, branch, null, null)));
        UUID token = tables.findById(table).orElseThrow().getToken();
        assertThrows(ResponseStatusException.class, () -> management.changeBranch(foreign, branch,
            new ManagementService.Update("Foreign rename", null, null, null)));
        management.changeBranch(owner, branch, new ManagementService.Update(null, null, null, true));
        assertThrows(ResponseStatusException.class, () -> feedback.lookup(token));
        management.changeBranch(owner, branch, new ManagementService.Update("Renamed", null, null, false));
        assertEquals("Renamed", feedback.lookup(token).get("branch"));
        management.updateRestaurant(owner, restaurant, new ManagementService.Update(null, null, null, true));
        assertThrows(ResponseStatusException.class, () -> feedback.lookup(token));
        management.updateRestaurant(owner, restaurant, new ManagementService.Update(null, null, null, false));
        assertEquals(table, feedback.lookup(token).get("id"));
        management.rotateQr(owner, table);
        assertThrows(ResponseStatusException.class, () -> feedback.lookup(token));
        assertEquals(table, feedback.lookup(tables.findById(table).orElseThrow().getToken()).get("id"));
    }


    @Test
    void freeLimitsAndSingleManagerAreEnforced() {
        var owner = createOwner();
        UUID restaurant=id(management.restaurant(owner,entry("First",null,null)));
        management.restaurant(owner,entry("Second",null,null));
        assertThrows(ResponseStatusException.class,()->management.restaurant(owner,entry("Third",null,null)));
        UUID branch=id(management.branch(owner,entry("Branch A",restaurant,null)));
        management.branch(owner,entry("Branch B",restaurant,null));
        assertThrows(ResponseStatusException.class,()->management.branch(owner,entry("Branch C",restaurant,null)));
        for(int i=0;i<15;i++) management.table(owner,entry("T-"+i,null,branch));
        assertThrows(ResponseStatusException.class,()->management.table(owner,entry("T-16",null,branch)));
        management.manager(owner,new ManagementService.Entry("Manager",null,null,branch,UUID.randomUUID()+"@example.test","ExamplePass123!"));
        assertThrows(ResponseStatusException.class,()->management.manager(owner,new ManagementService.Entry("Second manager",null,null,branch,UUID.randomUUID()+"@example.test","ExamplePass123!")));
    }

    @Test
    void feedbackPaginationIsTenantScopedAndDefaultsToAllTime() {
        var owner=createOwner();
        UUID restaurant=id(management.restaurant(owner,entry("First",null,null)));
        UUID branch=id(management.branch(owner,entry("Branch A",restaurant,null)));
        UUID table=id(management.table(owner,entry("T-1",null,branch)));
        UUID token=tables.findById(table).orElseThrow().getToken();
        for(int i=0;i<16;i++) feedback.submit(token,new FeedbackService.Submission(5,"Good service",null,null,"en"));
        var all=new com.spiceroute.feedback.FeedbackPageService.Filter(null,null,null,null,null,null,null,null,null);
        var first=pages.page(owner,all,0);
        assertEquals(16,first.totalElements());
        assertEquals(15,first.content().size());
        assertEquals(1,pages.page(owner,all,1).content().size());
        assertEquals(0,pages.page(createOwner(),all,0).totalElements());
        var admin=new AuthService.Actor(UUID.randomUUID(),"ADMIN","Admin");
        assertThrows(ResponseStatusException.class,()->pages.page(admin,all,0));
    }

    @Test
    void aiReservationLimitsAreReleasedWhenGenerationFails() {
        var owner=createOwner();
        UUID restaurant=id(management.restaurant(owner,entry("First",null,null)));
        UUID branch=id(management.branch(owner,entry("Branch A",restaurant,null)));
        UUID first=limits.reserve(branch);
        for(int i=0;i<4;i++) limits.complete(limits.reserve(branch));
        assertThrows(ResponseStatusException.class,()->limits.reserve(branch));
        limits.release(first);
        limits.complete(limits.reserve(branch));
        assertThrows(ResponseStatusException.class,()->limits.reserve(branch));
    }

    @Test
    void verifiedSandboxCallbackIsIdempotentAndRejectsWrongAmount() {
        var owner=createOwner();
        String id=payments.create(owner.id(),com.spiceroute.subscription.Plan.PRO);
        var verified=json.createObjectNode().put("status","VALID").put("tran_id",id)
            .put("val_id","sandbox-test-validation-"+id).put("currency_type","BDT")
            .put("risk_level","0").put("currency_amount","1.00");
        assertThrows(IllegalArgumentException.class,()->payments.activate(id,verified.path("val_id").asText(),verified));
        assertEquals(com.spiceroute.subscription.Plan.FREE,limits.plan(owner.id()));
        verified.put("currency_amount","1490.00");
        payments.activate(id,verified.path("val_id").asText(),verified);
        Object expiry=limits.overview(owner).get("expiresAt");
        payments.activate(id,verified.path("val_id").asText(),verified);
        assertEquals(expiry,limits.overview(owner).get("expiresAt"));
        assertEquals(com.spiceroute.subscription.Plan.PRO,limits.plan(owner.id()));
    }

    @Test
    void renewalWindowAndLatePaymentsAreEnforcedByDatabaseService() {
        var owner = createOwner();
        var plan = com.spiceroute.subscription.Plan.PRO;
        var zone = java.time.ZoneId.of("Asia/Dhaka");
        var expiry = java.time.OffsetDateTime.now(zone).plusDays(10).withNano(0);
        jdbc.update("INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,?,?) ON CONFLICT(owner_id) DO UPDATE SET plan=EXCLUDED.plan,expires_at=EXCLUDED.expires_at", owner.id(), plan.name(), expiry);

        assertEquals(false, limits.overview(owner).get("renewalAvailable"));
        assertThrows(ResponseStatusException.class, () -> payments.create(owner.id(), plan));

        var renewalExpiry = expiry.minusDays(7);
        jdbc.update("UPDATE subscriptions SET expires_at=? WHERE owner_id=?", renewalExpiry, owner.id());
        assertEquals(true, limits.overview(owner).get("renewalAvailable"));

        String first = payments.create(owner.id(), plan);
        // Simulate an abandoned session that later returns a valid gateway callback.
        jdbc.update("UPDATE payment_transactions SET created_at=now()-interval '31 minutes' WHERE id=?", first);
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
        jdbc.update("INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,'PRO',now()+interval '1 day')", owner.id());
        UUID first = id(management.restaurant(owner, entry("First", null, null)));
        UUID second = id(management.restaurant(owner, entry("Second", null, null)));
        UUID third = id(management.restaurant(owner, entry("Third", null, null)));
        jdbc.update("UPDATE restaurants SET created_at=now()-interval '3 days' WHERE id=?", first);
        jdbc.update("UPDATE restaurants SET created_at=now()-interval '2 days' WHERE id=?", second);
        jdbc.update("UPDATE restaurants SET created_at=now()-interval '1 day' WHERE id=?", third);
        UUID branch = id(management.branch(owner, entry("Branch", third, null)));
        UUID table = id(management.table(owner, entry("Table", null, branch)));
        UUID token = tables.findById(table).orElseThrow().getToken();
        jdbc.update("UPDATE subscriptions SET expires_at=now()-interval '1 day' WHERE owner_id=?", owner.id());
        assertEquals("GRACE", limits.overview(owner).get("lifecycle"));
        assertDoesNotThrow(() -> feedback.lookup(token));
        jdbc.update("UPDATE subscriptions SET expires_at=now()-interval '8 days' WHERE owner_id=?", owner.id());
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
        String email = jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, owner.id());
        var bootstrap = new com.spiceroute.security.AdminBootstrap(auth, users, email, "ExamplePass123!");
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

        var post = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/admin/login")
            .contentType(org.springframework.http.MediaType.APPLICATION_JSON);
        var ownerCredentials = json.writeValueAsString(new AuthService.Credentials(ownerEmail, password, null));
        var adminCredentials = json.writeValueAsString(new AuthService.Credentials(adminEmail, password, null));
        var status = org.springframework.test.web.servlet.result.MockMvcResultMatchers.status();

        mvc.perform(post.content(ownerCredentials)).andExpect(status.isUnauthorized());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/login")
            .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(adminCredentials))
            .andExpect(status.isUnauthorized());

        // An existing owner cookie must not interfere with the separate administrator sign-in.
        String ownerToken = auth.login(new AuthService.Credentials(ownerEmail, password, null)).token();
        var result = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/admin/login")
            .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
            .header("Origin", "http://localhost:3000")
            .cookie(new jakarta.servlet.http.Cookie("spice_session", ownerToken))
            .content(adminCredentials))
            .andExpect(status.isOk()).andReturn();
        assertEquals("ADMIN", json.readTree(result.getResponse().getContentAsString()).path("role").asText());
        String cookie = result.getResponse().getHeader("Set-Cookie");
        assertNotNull(cookie);
        assertTrue(cookie.startsWith("spice_session="));
        String token = cookie.substring("spice_session=".length(), cookie.indexOf(';'));
        assertEquals("ADMIN", auth.require("Bearer " + token).role());
    }

    @Test
    void adminCannotReadGuestContentAndOwnerCannotOpenPlatformDirectory() throws Exception {
        var owner = createOwner();
        UUID restaurant = id(management.restaurant(owner, entry("Privacy test restaurant", null, null)));
        UUID branch = id(management.branch(owner, entry("Privacy test branch", restaurant, null)));
        UUID table = id(management.table(owner, entry("Privacy test table", null, branch)));
        feedback.submit(tables.findById(table).orElseThrow().getToken(),
            new FeedbackService.Submission(5, "private-guest-secret-marker", null, null, "en"));
        String ownerEmail = jdbc.queryForObject("SELECT email FROM users WHERE id=?", String.class, owner.id());
        String ownerToken = auth.login(new AuthService.Credentials(ownerEmail, "ExamplePass123!", null)).token();
        String adminEmail = UUID.randomUUID() + "@example.test";
        auth.createUser(new AuthService.Credentials(adminEmail, "ExamplePass123!", "Admin"), "ADMIN");
        String adminToken = auth.loginAdmin(new AuthService.Credentials(adminEmail, "ExamplePass123!", null)).token();
        var platform = "/api/manage/admin/platform/directory?section=restaurants";
        var get = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(platform);
        mvc.perform(get.header("Authorization", "Bearer " + ownerToken)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
        String directory = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(platform)
            .header("Authorization", "Bearer " + adminToken)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk()).andReturn().getResponse().getContentAsString();
        assertFalse(directory.contains("private-guest-secret-marker"));
        assertFalse(directory.contains("customer_name"));
        assertFalse(directory.contains("welcome_message"));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/analytics/feedback/page")
            .header("Authorization", "Bearer " + adminToken)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/manage/subscription/backup")
            .header("Authorization", "Bearer " + adminToken)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
        String backup = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/manage/subscription/backup")
            .header("Authorization", "Bearer " + ownerToken)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk()).andReturn().getResponse().getContentAsString();
        assertTrue(backup.contains("private-guest-secret-marker"));
        assertFalse(backup.contains("password_hash"));
    }

    @Test
    void renewalNoticesAreUniqueAndSupersededAfterRenewal() {
        var owner = createOwner();
        jdbc.update("INSERT INTO subscriptions(owner_id,plan,expires_at) VALUES (?,'PRO',now()+interval '2 days')", owner.id());
        notices.tick();
        notices.tick();
        assertEquals(1L, jdbc.queryForObject("SELECT count(*) FROM renewal_notices WHERE owner_id=? AND milestone=-3", Long.class, owner.id()));
        jdbc.update("UPDATE subscriptions SET expires_at=now()-interval '6 days 1 hour' WHERE owner_id=?", owner.id());
        notices.tick();
        assertEquals(1L, jdbc.queryForObject("SELECT count(*) FROM renewal_notices WHERE owner_id=? AND milestone=7 AND status='PENDING'", Long.class, owner.id()));
        jdbc.update("UPDATE subscriptions SET expires_at=now()+interval '1 month' WHERE owner_id=?", owner.id());
        notices.tick();
        assertEquals(0L, jdbc.queryForObject("SELECT count(*) FROM renewal_notices WHERE owner_id=? AND status='PENDING'", Long.class, owner.id()));
    }

    private void activatePro(String id) {
        var verified = json.createObjectNode().put("status", "VALID").put("tran_id", id)
            .put("val_id", "sandbox-test-validation-" + id).put("currency_type", "BDT")
            .put("risk_level", "0").put("currency_amount", "1490.00");
        payments.activate(id, verified.path("val_id").asText(), verified);
    }

    private AuthService.Actor createOwner() {
        UUID id=auth.createUser(new AuthService.Credentials(UUID.randomUUID()+"@example.test","ExamplePass123!","Owner"),"OWNER");
        return new AuthService.Actor(id,"OWNER","Owner");
    }

    private ManagementService.Entry entry(String name,UUID restaurant,UUID branch) {
        return new ManagementService.Entry(name,null,restaurant,branch,null,null);
    }

    private UUID id(Object response) {
        return (UUID) ((Map<?, ?>) response).get("id");
    }
}
