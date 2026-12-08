import { expect, test } from "@playwright/test";

const table = "a1111111-1111-4111-8111-111111111111";
const main = { id: "biryani", name: "Chicken biryani", category: "Mains", price: 245 };
const starter = { id: "samosa", name: "Samosa", category: "Appetizers", price: 100 };
const dessert = { id: "kheer", name: "Kheer", category: "Dessert", price: 120 };
const owner = { id: "owner", name: "Spice Owner", role: "OWNER" };

test("follows the same Spice Quest order from the guest to the kitchen and waiter", async ({
  page,
}) => {
  await page.goto("/tutorial#demo-shift");
  const demo = page.getByRole("region", { name: "Run a demo shift" });
  for (const label of [
    "Start demo shift",
    "Place the order",
    "Switch to Kitchen",
    "Accept ticket",
    "Start preparing",
    "Mark ready",
    "Switch to Waiter",
    "Mark served",
    "Switch to Guest",
    "Flag missing lime soda",
    "Switch to Waiter",
    "Deliver the missing drink",
  ]) {
    await demo.getByRole("button", { name: label, exact: true }).click();
  }
  await expect(demo.getByText("7 / 7 steps complete")).toBeVisible();
  await expect(demo.getByRole("heading", { name: "SR-104" })).toBeVisible();
  await expect(demo.getByRole("status")).toHaveText("Drink delivered");
  await demo.getByRole("button", { name: "Restart demo" }).click();
  await expect(demo.getByText("0 / 7 steps complete")).toBeVisible();
});

test("orders menu courses and lets a guest claim an item from the shared check", async ({
  page,
}) => {
  let mode: "ITEMS" | null = null;
  let seat = 0;
  let claimed = 0;
  await page.route("**/api/spice/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/spice", "");
    if (path === `/public/menu/${table}`) return route.fulfill({ json: [dessert, main, starter] });
    if (path === `/public/feedback/${table}`)
      return route.fulfill({ json: { restaurant: "Saffron", branch: "Dhaka", label: "04" } });
    if (path.endsWith("/check")) {
      return route.fulfill({
        json: {
          restaurant: "Saffron",
          branch: "Dhaka",
          label: "04",
          items: [{ ...main, quantity: 1 }],
          total: 245,
        },
      });
    }
    if (path.endsWith("/split")) {
      const body = route.request().postDataJSON();
      expect(body.code).toBe("637123");
      expect(body.guestKey).toMatch(/^[a-f\d-]{36}$/i);
      if (body.action === "configure") {
        expect(body.mode).toBe("ITEMS");
        mode = "ITEMS";
      }
      if (body.action === "join") seat = 1;
      if (body.action === "claim") claimed = body.quantity;
      return route.fulfill({
        json: {
          mode,
          guests: 2,
          mySeat: seat,
          closed: false,
          unassigned: claimed ? 0 : main.price,
          items: [{ ...main, quantity: 1, order: "SR-104", claimed, mine: claimed }],
          shares: [
            { seat: 1, amount: claimed ? 245 : 0, settled: false },
            { seat: 2, amount: 0, settled: false },
          ],
        },
      });
    }
    return route.fulfill({ json: { qr_orders_paused: false, suggestions: [] } });
  });
  await page.goto(`/menu/${table}`);
  const labels = page.locator(".menu-group h2");
  await expect(labels).toHaveText(["Appetizers", "Mains", "Dessert"]);
  await page.getByText("Table check & service", { exact: true }).click();
  await page.getByLabel("Table code", { exact: true }).fill("637123");
  await page.getByRole("button", { name: "View check", exact: true }).click();
  const split = page.getByRole("region", { name: "Split the check" });
  await split.getByRole("button", { name: "Open split check" }).click();
  await split.getByLabel("How to split").selectOption("ITEMS");
  await split.getByRole("button", { name: "Start split" }).click();
  await split.getByRole("button", { name: "Join to claim dishes" }).click();
  await split.getByRole("button", { name: "Claim one Chicken biryani" }).click();
  await expect(split.getByLabel("Your portions of Chicken biryani")).toHaveText("1");
});

test("opens a replay ticket and shows explicitly attributed dish feedback", async ({ page }) => {
  await page.route("**/api/spice/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/spice", "");
    if (path === "/auth/me") return route.fulfill({ json: owner });
    if (path === "/manage")
      return route.fulfill({
        json: {
          restaurants: [{ id: "demo", name: "Saffron" }],
          branches: [{ id: "branch", restaurant_id: "demo", name: "Dhaka" }],
        },
      });
    if (path.endsWith("/shift-replay"))
      return route.fulfill({
        json: {
          start: "2026-12-08T00:00:00+06:00",
          end: "2026-12-09T00:00:00+06:00",
          tickets: [
            {
              id: "order",
              order_token: "SR-104",
              status: "SERVED",
              source: "QR",
              table_label: "04",
              created_at: "2026-12-08T18:00:00+06:00",
              accepted_at: "2026-12-08T18:03:00+06:00",
              preparing_at: "2026-12-08T18:05:00+06:00",
              ready_at: "2026-12-08T18:21:00+06:00",
              served_at: "2026-12-08T18:24:00+06:00",
            },
          ],
        },
      });
    if (path.endsWith("/dish-performance"))
      return route.fulfill({
        json: url.searchParams.has("item")
          ? {
              dish: { ...main, active: true },
              stats: { portions: 1, orders: 1, prep_minutes: 16, timed_orders: 1 },
              dayparts: [{ period: 4, portions: 1, prep_minutes: 16 }],
              pairings: [],
              reviewStats: { count: 1, average: 4 },
              reviews: [
                { rating: 4, comment: "Great spices", created_at: "2026-12-08T19:00:00+06:00" },
              ],
            }
          : [{ ...main, active: true }],
      });
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard/replay");
  const slider = page.getByRole("slider");
  await slider.focus();
  await slider.press("Home");
  await expect(page.getByText("Move the timeline forward to see the first ticket.")).toBeVisible();
  await slider.press("End");
  await page.getByRole("button", { name: /SR-104.*Served/ }).click();
  await expect(page.getByRole("heading", { name: "Ticket SR-104" })).toBeFocused();
  await expect(page.getByText("16 min", { exact: true })).toBeVisible();
  await page.goto("/dashboard/dishes");
  await expect(page.getByRole("heading", { name: "Chicken biryani" })).toBeVisible();
  await expect(page.getByText("Dinner · after 6 pm")).toBeVisible();
  await expect(page.getByText("Great spices")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(1);
});
