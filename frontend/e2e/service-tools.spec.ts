import { expect, test } from "@playwright/test";

const table = "a1111111-1111-4111-8111-111111111111";
const main = { id: "biryani", name: "Chicken biryani", category: "Mains", price: 245 };
const starter = { id: "samosa", name: "Samosa", category: "Appetizers", price: 100 };
const dessert = { id: "kheer", name: "Kheer", category: "Dessert", price: 120 };
const owner = { id: "owner", name: "Spice Owner", role: "OWNER" };

test("keeps the guest menu compact even when a category has one dish", async ({
  page,
  isMobile,
}) => {
  const burger = {
    id: "burger",
    name: "House burger",
    category: "Snacks",
    price: 300,
    photo_version: "dish-photo",
    description: "A grilled beef patty with pickled onions and the house sauce.",
    allergen_note: "Contains wheat and milk.",
    dietary_tags: ["halal", "spicy", "high protein"],
    modifier_groups: [
      {
        id: "cheese",
        name: "Cheese",
        min: 1,
        max: 1,
        options: [{ id: "extra-cheese", name: "Extra cheese", price: 30 }],
      },
    ],
  };
  const secondMain = { ...main, id: "curry", name: "Chicken curry", available: false };
  await page.route("**/api/spice/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/photos/dish-photo")) {
      return route.fulfill({ path: "public/images/restaurant-service-hero.webp" });
    }
    const data = path.endsWith(`/menu/${table}`)
      ? [burger, main, secondMain]
      : path.endsWith(`/feedback/${table}`)
        ? { restaurant: "Saffron", branch: "Dhaka", label: "04" }
        : { qr_orders_paused: false, suggestions: [] };
    return route.fulfill({ json: data });
  });

  await page.goto(`/menu/${table}`);
  const mains = page.getByRole("region", { name: "Mains", exact: true }).getByRole("article");
  await expect(mains).toHaveCount(2);
  const firstMain = await mains.first().boundingBox();
  const lastMain = await mains.last().boundingBox();
  expect(firstMain).not.toBeNull();
  expect(lastMain).not.toBeNull();
  if (isMobile) expect(lastMain!.y).toBeGreaterThan(firstMain!.y);
  else expect(lastMain!.x).toBeGreaterThan(firstMain!.x);
  await expect(mains.last().getByText("Out of stock")).toBeVisible();
  await expect(mains.last().getByRole("button", { name: "Add Chicken curry" })).toHaveCount(0);

  const categories = page.getByRole("navigation", { name: "Menu categories" });
  await categories.getByRole("button", { name: "Snacks", exact: true }).click();
  await expect(mains).toHaveCount(0);
  const card = page.getByRole("region", { name: "Snacks", exact: true }).getByRole("article");
  const picture = card.locator(".menu-photo");
  await expect(picture.locator("img")).toBeVisible();
  const cardBox = await card.boundingBox();
  const pictureBox = await picture.boundingBox();
  expect(cardBox!.width).toBeCloseTo(firstMain!.width, 0);
  expect(cardBox!.height).toBeLessThanOrEqual(205);
  expect(pictureBox!.height).toBeLessThanOrEqual(110);
  await expect(card.getByText("Allergen info")).toBeVisible();

  await picture.click({ force: true });
  const details = page.getByRole("dialog", { name: burger.name });
  await expect(details.getByText(burger.allergen_note)).toBeVisible();
  await expect(details.getByText("high protein")).toBeVisible();
  await details.getByLabel("Extra cheese").check();
  await details.getByRole("button", { name: "Add to order" }).click();
  await expect(page.getByRole("button", { name: "Review order" })).toBeVisible();
});

test("follows the same Restaurant guide order from the guest to the kitchen and waiter", async ({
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
  const visit = "33281f90-f666-4050-9a00-c04465f801d9";
  const receipt = "12345678-9876-4012-bbef-9a00c04465f8";
  await page.addInitScript(
    ({ table, visit, receipt }) => {
      sessionStorage.setItem(`spice:check:${table}:${visit}`, "pending");
      sessionStorage.setItem(`spice:check:${table}:${visit}:previous`, receipt);
    },
    { table, visit, receipt },
  );
  let mode: "ITEMS" | null = null;
  let seat = 0;
  let claimed = 0;
  await page.route("**/api/spice/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/spice", "");
    if (path === `/public/menu/${table}`) return route.fulfill({ json: [dessert, main, starter] });
    if (path === `/public/feedback/${table}`)
      return route.fulfill({ json: { restaurant: "Saffron", branch: "Dhaka", label: "04" } });
    if (path.endsWith("/check")) {
      if (route.request().postDataJSON().code !== receipt)
        return route.fulfill({ status: 403, json: { message: "Waiting for acceptance" } });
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
      expect(body.code).toBe(receipt);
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
    return route.fulfill({ json: { qr_orders_paused: false, suggestions: [], order_key: visit } });
  });
  await page.goto(`/menu/${table}`);
  const labels = page.locator(".menu-group h2");
  await expect(labels).toHaveText(["Appetizers", "Mains", "Dessert"]);
  await page.getByText("Table check & service", { exact: true }).click();
  await expect(page.getByLabel("Table code", { exact: true })).toHaveCount(0);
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
