import { expect, test } from "@playwright/test";

test("opens the admin workspace, filters directories and edits a record on any screen", async ({
  page,
  isMobile,
}) => {
  const admin = { id: "test-admin", name: "Platform Operator", role: "ADMIN" };
  const owner = {
    id: "test-owner",
    name: "Saffron Table",
    email: "owner@example.test",
    plan: "PRO",
    lifecycle: "ACTIVE",
    active: true,
    restaurants: 1,
  };
  await page.route("**/api/spice/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace("/api/spice", "");
    if (path === "/auth/admin/login") {
      expect(request.postDataJSON()).toEqual({
        email: "operator@example.test",
        password: "LocalAdminFixture123!",
      });
      return route.fulfill({ json: admin });
    }
    if (path === "/auth/me") return route.fulfill({ json: admin });
    if (path === "/manage/admin/platform/overview") {
      return route.fulfill({
        json: {
          metrics: {
            owners: 1,
            restaurants: 1,
            branches: 2,
            tables: 9,
            paid_active: 1,
            reconciliation: 1,
            notice_failures: 1,
            ai_this_month: 4,
            sandbox_collections: 1490,
          },
          plans: [{ plan: "PRO", total: 1 }],
          integrations: {
            database: true,
            sandboxConfigured: true,
            aiConfigured: false,
            emailConfigured: true,
          },
        },
      });
    }
    if (path === "/manage/admin/platform/directory") {
      const section = url.searchParams.get("section");
      const search = url.searchParams.get("search") ?? "";
      const status = url.searchParams.get("status") ?? "";
      const rows =
        section === "owners" && !status && owner.name.toLowerCase().includes(search.toLowerCase())
          ? [owner]
          : section === "payments" && status === "REVIEW_REQUIRED"
            ? [
                {
                  id: "payment-1234567890",
                  name: owner.name,
                  plan: "PRO",
                  amount: 1490,
                  status,
                  created_at: "2026-12-05T12:00:00Z",
                },
              ]
            : [];
      return route.fulfill({ json: { rows, total: rows.length, page: 0, size: 25 } });
    }
    if (path === "/manage/admin/users/test-owner/name" && request.method() === "PATCH") {
      owner.name = request.postDataJSON().name;
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ json: {} });
  });

  const noHorizontalOverflow = async () => {
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);
  };
  const openSection = async (name: string) => {
    if (isMobile) await page.getByRole("button", { name: "Open platform navigation" }).click();
    await page
      .getByRole("navigation", { name: "Platform sections" })
      .getByRole("link", { name, exact: true })
      .click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Platform navigation" })).toBeHidden();
    await noHorizontalOverflow();
  };

  await page.goto("/admin/login");
  await page.getByLabel("Administrator email").fill("operator@example.test");
  await page.getByLabel("Password", { exact: true }).fill("LocalAdminFixture123!");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await page.getByRole("button", { name: "Sign in to platform" }).click();
  await expect(page.getByRole("heading", { name: "Platform overview", level: 1 })).toBeVisible();
  await noHorizontalOverflow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".admin-hero")).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });

  const help = page.getByRole("button", { name: "Help", exact: true });
  await help.click();
  const coach = page.getByRole("complementary", { name: "Restaurant guide" });
  await expect(coach).toBeVisible();
  await noHorizontalOverflow();
  await help.click();
  await expect(coach).toBeHidden();

  await page.getByRole("link", { name: /Payments to reconcile/ }).click();
  await expect(page).toHaveURL(/#payments\?status=REVIEW_REQUIRED$/);
  await expect(page.getByLabel("Payment status")).toHaveValue("REVIEW_REQUIRED");
  await expect(page.getByRole("cell", { name: "Needs review" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Platform overview", level: 1 })).toBeVisible();

  await openSection("Owners");
  const search = page.getByRole("searchbox");
  await search.fill("missing");
  await expect(page.getByRole("heading", { name: "No matching records" })).toBeVisible();
  await search.fill("Saffron");
  await expect(page.getByRole("rowheader", { name: owner.name })).toBeVisible();
  await page.getByRole("button", { name: `Edit ${owner.name}` }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Saffron Table" });
  await dialog.getByLabel("Name", { exact: true }).fill("Saffron Garden");
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("rowheader", { name: "Saffron Garden" })).toBeVisible();

  for (const section of [
    "Restaurants",
    "Subscriptions",
    "Renewal notices",
    "Audit log",
    "Settings",
  ]) {
    await openSection(section);
  }
  await expect(page.getByRole("heading", { name: "Sign-in & security" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
});
