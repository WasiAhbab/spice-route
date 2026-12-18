import { expect, test } from "@playwright/test";

test("offers a clearly labeled preview when the sandbox is unavailable", async ({ page }) => {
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
            ? { sandbox: true, configured: true, mode: "SSLCOMMERZ", transactions: [] }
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
  expect(checkoutRequests).toBe(1);
});
