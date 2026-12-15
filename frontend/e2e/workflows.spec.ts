import { expect, test, type Page, type Route } from "@playwright/test";

const owner = { id: "test-owner", name: "Demo Owner", role: "OWNER" };
const restaurant = { id: "test-restaurant", name: "Saffron Table" };
const branch = { id: "test-branch", restaurant_id: restaurant.id, name: "Old Town" };
const table = "a1111111-1111-4111-8111-111111111111";
const receipt = "a2222222-2222-4222-8222-222222222222";
const dish = {
  id: "a3333333-3333-4333-8333-333333333333",
  name: "Chicken Biryani",
  category: "Mains",
  price: 350,
  available: true,
};
const ticket = {
  id: "test-ticket",
  order_token: "SR-104",
  public_token: receipt,
  items: [{ name: dish.name, quantity: 1, price: dish.price }],
  restaurant_name: restaurant.name,
  branch_name: branch.name,
  table_label: "04",
  source: "QR",
  status: "NEW",
  subtotal: dish.price,
  created_at: "2026-12-05T12:00:00Z",
};

type ApiHandlers = Record<string, (route: Route) => Promise<void>>;

async function mockApi(page: Page, handlers: ApiHandlers) {
  await page.route("**/api/spice/**", (route) => {
    const request = route.request();
    const key = `${request.method()} ${new URL(request.url()).pathname.replace("/api/spice", "")}`;
    return (
      handlers[key]?.(route) ??
      route.fulfill({ status: 404, json: { message: `Unmocked route: ${key}` } })
    );
  });
}

test("requests a sign-up link and checks the password before creating an account", async ({
  page,
}) => {
  const email = "new-owner@example.test";
  const token = "a".repeat(43);
  const password = "LocalBrowserFixture123!";
  let confirmationCalls = 0;
  await mockApi(page, {
    "POST /auth/register": (route) => {
      expect(route.request().postDataJSON()).toEqual({ email });
      return route.fulfill({ status: 202, json: { ok: true, localInbox: false } });
    },
    "POST /auth/confirm-registration": (route) => {
      confirmationCalls++;
      expect(route.request().postDataJSON()).toEqual({ token, name: owner.name, password });
      return route.fulfill({ json: { name: owner.name, role: owner.role } });
    },
    "GET /auth/me": (route) => route.fulfill({ json: owner }),
    "GET /manage": (route) => route.fulfill({ json: { restaurants: [], branches: [] } }),
  });

  await page.goto("/register");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a confirmation link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email." })).toBeVisible();
  await page.goto(`/confirm-email#${token}`);
  await page.getByLabel("Full name").fill(owner.name);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill("WrongConfirmation123!");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "passwords don’t match" })).toBeVisible();
  expect(confirmationCalls).toBe(0);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(confirmationCalls).toBe(1);
});

test("reuses the original order request after a dropped connection", async ({ page }) => {
  const attempts: string[] = [];
  await mockApi(page, {
    [`GET /public/menu/${table}`]: (route) => route.fulfill({ json: [dish] }),
    [`GET /public/menu/${table}/service`]: (route) =>
      route.fulfill({
        json: { qr_orders_paused: false, order_key: "33281f90-f666-4050-9a00-c04465f801d9" },
      }),
    [`GET /public/menu/${table}/suggestions`]: (route) =>
      route.fulfill({ json: { suggestions: [] } }),
    [`GET /public/feedback/${table}`]: (route) =>
      route.fulfill({ json: { restaurant: restaurant.name, branch: branch.name, label: "04" } }),
    [`POST /public/orders/table/${table}`]: (route) => {
      const data = route.request().postDataJSON();
      expect(data).toMatchObject({
        items: [{ itemId: dish.id, quantity: 1, optionIds: [] }],
        expectedTotal: dish.price,
        visitCode: "33281f90-f666-4050-9a00-c04465f801d9",
      });
      const key = route.request().headers()["idempotency-key"];
      expect(key).toBeTruthy();
      attempts.push(key);
      return attempts.length === 1
        ? route.abort("failed")
        : route.fulfill({ json: { order_token: ticket.order_token, public_token: receipt } });
    },
    [`GET /public/orders/${receipt}`]: (route) => route.fulfill({ json: ticket }),
  });

  await page.goto(`/menu/${table}`);
  await page.getByRole("button", { name: `Add ${dish.name}`, exact: true }).click();
  await page.getByRole("button", { name: "Review order" }).click();
  const checkout = page.getByRole("dialog", { name: "Review your order" });
  await expect(checkout.getByLabel("Table code", { exact: true })).toHaveCount(0);
  await checkout.getByRole("button", { name: "Place order" }).click();
  const review = page.getByRole("dialog", { name: "Check your submission" });
  await expect(review.getByRole("alert")).toContainText("kitchen may have received this order");
  await page.reload();
  await page.getByRole("button", { name: "Check submission", exact: true }).click();
  await review.getByRole("button", { name: "Check submission" }).click();
  await expect(page.getByRole("heading", { name: "Order SR-104" })).toBeVisible();
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toBe(attempts[0]);
});

test("keeps each dish reachable in the cart on narrow and wide screens", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  const dishes = Array.from({ length: 7 }, (_, index) => ({
    ...dish,
    id: `dish-${index + 1}`,
    name: `House special ${index + 1} with roasted vegetables`,
  }));

  await mockApi(page, {
    [`GET /public/menu/${table}`]: (route) => route.fulfill({ json: dishes }),
    [`GET /public/menu/${table}/service`]: (route) =>
      route.fulfill({
        json: { qr_orders_paused: false, order_key: "33281f90-f666-4050-9a00-c04465f801d9" },
      }),
    [`GET /public/menu/${table}/suggestions`]: (route) =>
      route.fulfill({ json: { suggestions: [] } }),
  });

  await page.goto(`/menu/${table}`);
  for (const { name } of dishes) {
    await page.getByRole("button", { name: `Add ${name}`, exact: true }).click();
  }

  const cart = page.getByRole("region", { name: "Your order" });
  const items = cart.getByRole("list", { name: "Items in your order" });
  await expect(items.getByRole("listitem")).toHaveCount(dishes.length);
  await expect(cart).toContainText("7 items");
  await items.focus();
  await page.keyboard.press("End");
  await expect(items.getByRole("listitem").last()).toBeInViewport();
  await expect
    .poll(() => cart.evaluate((element) => element.scrollWidth - element.clientWidth))
    .toBe(0);

  await cart.getByRole("button", { name: "Review order" }).click();
  const checkout = page.getByRole("dialog", { name: "Review your order" });
  await expect(checkout.getByText(dishes[6].name, { exact: true })).toBeVisible();
});

test("keeps broken choices local and updates the price for valid choices", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const broken = {
    ...dish,
    id: "broken",
    name: "Broken special",
    allergen_note: "Contains dairy.",
    modifier_groups: [{ id: "large", name: "Size", min: 1, max: 1, options: [null] }],
  };
  const valid = {
    ...dish,
    modifier_groups: [
      {
        id: "size",
        name: "Size",
        min: 1,
        max: 1,
        options: [{ id: "large", name: "Large", price: 50 }],
      },
    ],
  };
  await mockApi(page, {
    [`GET /public/menu/${table}`]: (route) => route.fulfill({ json: [broken, valid] }),
    [`GET /public/menu/${table}/suggestions`]: (route) =>
      route.fulfill({ json: { suggestions: [] } }),
  });

  await page.goto(`/menu/${table}`);
  await page.getByRole("button", { name: "View Broken special details" }).click();
  const brokenDetail = page.getByRole("dialog", { name: broken.name });
  await expect(brokenDetail.getByText("Contains dairy.")).toBeVisible();
  await brokenDetail.getByRole("button", { name: "Back to menu" }).click();

  await page.getByRole("button", { name: `Choose options for ${valid.name}` }).click();
  const detail = page.getByRole("dialog", { name: valid.name });
  await detail.getByRole("button", { name: /Add to order/ }).click();
  await expect(detail.getByRole("alert")).toContainText("Choose 1 in Size.");
  await detail.getByRole("radio", { name: /Large/ }).check();
  const add = detail.getByRole("button", { name: /Add to order/ });
  await expect(add).toContainText("৳400");
  await add.click();

  const cart = page.getByRole("region", { name: "Your order" });
  await expect(cart.getByText("Large", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("keeps a waiter’s draft while retrying table loading", async ({ page }) => {
  const branchPath = `/orders/branches/${branch.id}`;
  let tableRequests = 0;
  let submittedTable: string | undefined;
  await mockApi(page, {
    "GET /auth/me": (route) => route.fulfill({ json: { ...owner, role: "WAITER" } }),
    "GET /orders/my-branches": (route) =>
      route.fulfill({ json: [{ ...branch, restaurant: restaurant.name }] }),
    [`GET ${branchPath}/menu`]: (route) => route.fulfill({ json: [dish] }),
    [`GET ${branchPath}/service`]: (route) => route.fulfill({ json: [] }),
    [`GET ${branchPath}/suggestions`]: (route) => route.fulfill({ json: { suggestions: [] } }),
    [`GET ${branchPath}/tables`]: (route) => {
      tableRequests++;
      return tableRequests === 1
        ? route.fulfill({ status: 503, json: { message: "Unavailable" } })
        : route.fulfill({ json: [{ id: table, label: "Table 4" }] });
    },
    [`POST ${branchPath}`]: (route) => {
      submittedTable = route.request().postDataJSON().tableId;
      return route.fulfill({ json: { order_token: ticket.order_token, public_token: receipt } });
    },
  });

  await page.goto("/waiter/orders");
  await page.getByRole("button", { name: "New order" }).click();
  await page.getByRole("button", { name: `Add ${dish.name}`, exact: true }).click();
  await page.getByRole("button", { name: "Review order" }).click();

  const checkout = page.getByRole("dialog", { name: "Review this ticket" });
  const submit = checkout.getByRole("button", { name: "Send order" });
  await expect(submit).toBeDisabled();
  await checkout.getByRole("button", { name: "Retry tables" }).click();
  await checkout.getByRole("combobox", { name: "Table", exact: true }).selectOption(table);
  await expect(checkout.getByText(dish.name, { exact: true })).toBeVisible();
  await submit.click();
  await expect(page.getByText("Order SR-104 sent to the kitchen.", { exact: false })).toBeVisible();
  expect(submittedTable).toBe(table);
});

test("moves a kitchen ticket through accepted, preparing, and ready", async ({ page }) => {
  let current = ticket.status;
  const stages: string[] = [];
  await mockApi(page, {
    "GET /auth/me": (route) => route.fulfill({ json: owner }),
    "GET /manage": (route) =>
      route.fulfill({ json: { restaurants: [restaurant], branches: [branch] } }),
    [`GET /orders/branches/${branch.id}/kitchen`]: (route) =>
      route.fulfill({ json: [{ ...ticket, status: current }] }),
    [`PATCH /orders/${ticket.id}/status`]: (route) => {
      current = route.request().postDataJSON().status;
      stages.push(current);
      return route.fulfill({ json: { ok: true } });
    },
  });

  await page.goto("/dashboard/kitchen");
  await page.getByRole("button", { name: "Accept order" }).click();
  await page.getByRole("button", { name: "Start preparing" }).click();
  await page.getByRole("button", { name: "Mark ready" }).click();
  await expect(page.getByRole("region", { name: "Ready to serve" })).toContainText(
    ticket.order_token,
  );
  expect(stages).toEqual(["ACCEPTED", "PREPARING", "READY"]);
});

test("keeps Restaurant guide progress across language changes and reload", async ({ page }) => {
  await mockApi(page, {});
  await page.goto("/tutorial");
  await page.getByRole("button", { name: "Start practice", exact: true }).click();
  await page.getByRole("button", { name: "Use sample", exact: true }).click();
  await page.getByRole("button", { name: "Request practice link", exact: true }).click();
  await page.getByRole("button", { name: "Next task", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Open the confirmation" })).toBeVisible();
  await page.getByRole("button", { name: "বাংলা", exact: true }).click();
  await expect(page.getByRole("heading", { name: "নিশ্চিতকরণের ইমেইল খুলুন" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "নিশ্চিতকরণের ইমেইল খুলুন" })).toBeVisible();
  await expect(page.getByRole("button", { name: "বাংলা", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
