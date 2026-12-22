import { expect, test, type Page } from "@playwright/test";

async function mockBilling(page: Page, configured: boolean) {
  let checkoutRequests = 0;
  await page.route("**/api/spice/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/spice", "");

    if (path === "/billing/checkout") {
      checkoutRequests++;
      return route.fulfill({
        status: 504,
        json: { message: "SSLCOMMERZ sandbox did not respond in time." },
      });
    }

    const data =
      path === "/auth/me"
        ? { id: "owner", name: "Demo Owner", role: "OWNER" }
        : path === "/manage"
          ? { restaurants: [], branches: [] }
          : path === "/billing"
            ? {
                sandbox: true,
                configured,
                mode: configured ? "SSLCOMMERZ" : "UNAVAILABLE",
                transactions: [],
              }
            : path === "/manage/subscription"
              ? {
                  plan: "FREE",
                  lifecycle: "FREE",
                  price: 0,
                  renewalAvailable: false,
                  restaurantsUsed: 0,
                  lockedRestaurants: 0,
                  lockedBranches: 0,
                  lockedTables: 0,
                }
              : [];
    return route.fulfill({ json: data });
  });

  return () => checkoutRequests;
}

test("offers a clearly labeled preview when the sandbox times out", async ({ page }) => {
  const checkoutRequests = await mockBilling(page, true);
  await page.goto("/dashboard/billing?plan=PRO");
  await page.getByRole("button", { name: "View sandbox payment options" }).click();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("did not respond");
  await page.getByRole("button", { name: "Preview demo checkout" }).click();
  await expect(page.getByRole("heading", { name: "Activate Pro demo" })).toBeVisible();
  await page.getByRole("button", { name: "Activate Pro demo" }).click();
  await expect(page.getByRole("heading", { name: "Pro demo is active" })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Pro demo active", { exact: true })).toBeVisible();
  expect(checkoutRequests()).toBe(1);
});

test("previews a plan without a configured gateway or checkout request", async ({ page }) => {
  const checkoutRequests = await mockBilling(page, false);
  await page.goto("/dashboard/billing?plan=PRO");
  await expect(page.getByRole("button", { name: "Continue to payment" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Activate Pro demo" })).toBeVisible();
  await page.getByRole("button", { name: "Activate Pro demo" }).click();
  await expect(page.getByRole("heading", { name: "Pro demo is active" })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Pro demo active", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pro workspace preview" })).toBeVisible();
  await page.getByRole("button", { name: "Locations" }).click();
  await page.getByRole("button", { name: /Banani/ }).click();
  await expect(page.getByText("Showing sample activity for", { exact: false })).toContainText(
    "Banani",
  );
  await page.getByRole("button", { name: "Enterprise", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Enterprise workspace preview" })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\/billing$/);
  await page.reload();
  await expect(page.getByText("Enterprise demo active", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "End demo" }).click();
  await expect(page.getByText("Enterprise demo active", { exact: true })).toHaveCount(0);
  expect(checkoutRequests()).toBe(0);
});
