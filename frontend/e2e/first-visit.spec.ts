import { expect, test } from "@playwright/test";

test("starts the practice shift and previews a guest review from the homepage", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Try a demo shift" }).click();
  await expect(page).toHaveURL(/#demo$/);
  const shift = page.getByRole("region", { name: "Run a demo shift" });
  await shift.getByRole("button", { name: "Start demo shift" }).click();
  await shift.getByRole("button", { name: "Place the order" }).click();
  await shift.getByRole("button", { name: "Switch to Kitchen" }).click();
  await shift.getByRole("button", { name: "Accept ticket" }).click();
  await expect(shift.getByRole("status")).toHaveText("Kitchen accepted");
  await expect(shift.getByText("2 / 7 steps complete")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(page.viewportSize()!.width);

  await page.getByText("Try leaving a guest review", { exact: true }).click();
  await page.getByText("Excellent", { exact: true }).click();
  await expect(page.getByRole("radio", { name: "Excellent, 5 out of 5" })).toBeChecked();
  await page.getByLabel("Tell us more (optional)").fill("Our biryani arrived hot.");
  await page.getByRole("button", { name: "Send practice review" }).click();
  await page.getByRole("tab", { name: "Owner" }).click();
  await expect(page.getByText("Our biryani arrived hot.")).toBeVisible();
  await expect(shift.getByRole("status")).toHaveText("Kitchen accepted");
  await page.getByRole("button", { name: "বাংলা", exact: true }).click();
  await expect(page.locator("#demo-shift")).toHaveAttribute("lang", "bn");
  await expect(page.locator("#demo-shift").getByRole("status")).toHaveText("রান্নাঘর গ্রহণ করেছে");
});

test("shows the next step for a new owner and removes it when the menu and table exist", async ({
  page,
}) => {
  const restaurant = { id: "restaurant", name: "Saffron Table" };
  const branch = { id: "branch", name: "Gulshan", restaurant_id: restaurant.id };
  let stage = 0;
  await page.route("**/api/spice/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/spice", "");
    const data =
      path === "/auth/me"
        ? { id: "owner", name: "Spice Owner", role: "OWNER" }
        : path === "/manage"
          ? { restaurants: stage > 0 ? [restaurant] : [], branches: stage > 1 ? [branch] : [] }
          : path === "/menu/branches/branch"
            ? [{ id: "biryani", available: stage > 2 }]
            : path === "/manage/tables/branch"
              ? [{ id: "table-1", active: stage > 3 }]
              : path === "/analytics/overview"
                ? {
                    metrics: { average: null, responses: 0, positive: 0, attention: 0 },
                    ratings: [],
                    days: [],
                    locations: [],
                  }
                : [];
    return route.fulfill({ json: data });
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Add a restaurant" })).toHaveAttribute(
    "href",
    "/dashboard/restaurants",
  );
  await expect(page.getByRole("heading", { name: "Feedback snapshot" })).toHaveCount(0);
  stage++;
  await page.reload();
  await expect(page.getByRole("link", { name: "Add a branch" })).toHaveAttribute(
    "href",
    "/dashboard/restaurants",
  );
  stage++;
  await page.reload();
  await expect(page.getByRole("region", { name: "Put a dish on your menu" })).toContainText(
    "Gulshan",
  );
  await expect(page.getByRole("link", { name: "Open menu", exact: true })).toHaveAttribute(
    "href",
    "/dashboard/menu",
  );
  stage++;
  await page.reload();
  await expect(page.getByRole("link", { name: "Open Tables & QR" })).toHaveAttribute(
    "href",
    "/dashboard/tables",
  );
  stage++;
  const menu = page.waitForResponse("**/api/spice/menu/branches/branch");
  const tables = page.waitForResponse("**/api/spice/manage/tables/branch");
  await page.reload();
  await Promise.all([menu, tables]);
  await expect(page.getByRole("heading", { name: "Feedback snapshot" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Service shortcuts" })).toHaveCount(0);
  await expect(page.locator(".overview-next")).toHaveCount(0);
});
