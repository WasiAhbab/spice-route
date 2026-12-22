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
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("did not respond");
  await page.getByRole("button", { name: "Preview demo checkout" }).click();
  await expect(page.getByRole("heading", { name: "Demo checkout preview" })).toBeVisible();
  await page.getByRole("button", { name: "Finish preview" }).click();
  await expect(
    page.getByText("No payment was made and your subscription has not changed.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close preview" }).click();
  expect(checkoutRequests()).toBe(1);
});

test("previews a plan without a configured gateway or checkout request", async ({ page }) => {
  const checkoutRequests = await mockBilling(page, false);
  await page.goto("/dashboard/billing?plan=PRO");
  await expect(page.getByRole("button", { name: "Continue to payment" })).toHaveCount(0);
  await page.getByRole("button", { name: "Preview demo checkout" }).click();
  await expect(page.getByRole("heading", { name: "Demo checkout preview" })).toBeVisible();
  await page.getByRole("button", { name: "Finish preview" }).click();
  await expect(page.getByRole("heading", { name: "Demo preview complete" })).toBeVisible();
  await page.getByRole("button", { name: "Close preview" }).click();
  expect(checkoutRequests()).toBe(0);
});
