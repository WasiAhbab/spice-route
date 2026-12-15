import { expect, test, type Page } from "@playwright/test";

const restaurant = { id: "restaurant", name: "Saffron Table" };
const branch = { id: "branch", name: "Gulshan", restaurant_id: restaurant.id };

async function workspace(page: Page, role = "OWNER") {
  const completed = new Set<string>();
  let lesson: string | null = null;
  const tables = [{ id: "table-1", label: "Window", active: true }];
  await page.route("**/api/spice/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/spice", "");
    switch (path) {
      case "/auth/me":
        return route.fulfill({ json: { id: role, name: "Test User", role } });
      case "/auth/tutorial-progress":
        if (request.method() === "PATCH") {
          const body = request.postDataJSON();
          for (const task of body.completed) completed.add(task);
          lesson = body.lesson ?? lesson;
        }
        return route.fulfill({ json: { generation: 0, completed: [...completed], lesson } });
      case "/orders/my-branches":
        return route.fulfill({ json: [{ ...branch, restaurant: restaurant.name }] });
      case "/orders/branches/branch/visits":
        return route.fulfill({ json: tables });
      case "/qr/table/table-1":
        expect(request.headers()["x-workspace-scope"]).toBe(
          role === "WAITER" ? "waiter" : undefined,
        );
        return route.fulfill({
          contentType: "image/png",
          body: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
            "base64",
          ),
        });
      case "/manage":
        return route.fulfill({ json: { restaurants: [restaurant], branches: [branch] } });
      case "/manage/tables/branch":
        return route.fulfill({ json: tables });
      case "/manage/tables": {
        const label = request.postDataJSON().name;
        if (label === "Window")
          return route.fulfill({ status: 409, json: { message: "Table already exists" } });
        tables.push({ id: "new", label, active: true });
        return route.fulfill({ json: { id: "new" } });
      }
      case "/analytics/overview":
        return route.fulfill({
          json: {
            metrics: { average: null, responses: 0, positive: 0, attention: 0 },
            ratings: [],
            days: [],
            locations: [],
          },
        });
      case "/analytics/summary/latest":
        return route.fulfill({
          json: {
            reports: [],
            readiness: {
              configured: false,
              commentCount: 1,
              responseCount: 1,
              rangeTooLarge: false,
            },
            recentComments: [
              { text: "The biryani arrived hot.", rating: 5, createdAt: "2026-07-02T10:00:00Z" },
            ],
          },
        });
      default:
        return route.fulfill({ json: [] });
    }
  });
}

test("starts a role-specific tour, highlights the next task and respects close and minimize", async ({
  page,
  isMobile,
}) => {
  await workspace(page);
  if (isMobile) await page.setViewportSize({ width: 320, height: 670 });
  await page.goto("/dashboard");
  const guide = page.getByRole("complementary", { name: "Restaurant guide" });
  await expect(page.getByRole("button", { name: "Start tour" })).toBeVisible();
  await page.getByRole("button", { name: "Start tour" }).click();
  await expect(guide).toBeVisible();
  await expect(guide.getByText("FAQ")).toHaveCount(0);
  await guide.getByRole("button", { name: "Show remaining steps" }).click();
  await expect(guide.getByText(/Open Feedback snapshot to filter/)).toBeVisible();
  await guide.getByRole("button", { name: /mark as read/i }).click();
  await guide.getByRole("button", { name: /Checklist/ }).click();
  await expect(guide.getByText("Check today’s activity")).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
  const current = guide.locator('[aria-current="step"]');
  await expect(current).toContainText("Put a dish on the menu");
  await expect(guide.getByText("Review a shift")).toHaveCount(1);
  await expect(guide.getByText("Compare dishes")).toHaveCount(1);
  await expect(guide.evaluate((el) => el.scrollWidth <= el.clientWidth)).resolves.toBeTruthy();
  await current.getByRole("link").click();
  await expect(page).toHaveURL(/dashboard\/menu$/);
  await guide.getByRole("button", { name: "Show me where" }).click();
  await expect(page.getByRole("button", { name: "Add item", exact: true })).toHaveAttribute(
    "data-tutorial-highlight",
    "",
  );
  await page.keyboard.press("Escape");
  await guide.getByRole("button", { name: "Expand guide" }).click();
  await guide.getByRole("button", { name: "Minimize guide" }).click();
  await expect(guide.getByRole("button", { name: "Expand guide" })).toBeVisible();
  await page.goto("/dashboard/insights");
  await expect(guide.getByRole("heading", { name: "Turn reviews into a report" })).toBeVisible();
  await guide.getByRole("button", { name: "Close help" }).click();
  await expect(guide).toBeHidden();
  const feedback = page.getByRole("region", { name: "Latest guest comments" });
  await expect(feedback).toContainText("The biryani arrived hot.");
  await expect(feedback).toContainText("5/5");
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Help", exact: true })).toBeVisible();
  await expect(guide).toBeHidden();
  await expect(page.getByRole("button", { name: "Start tour" })).toHaveCount(0);
});

test("skipping the tour leaves Help available and only a successful save completes the table task", async ({
  page,
}) => {
  await workspace(page);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.goto("/dashboard/tables");
  const directory = page.getByRole("region", { name: "Table directory" });
  const guide = page.getByRole("complementary", { name: "Restaurant guide" });
  const tableQr = directory
    .getByRole("article", { name: "Window" })
    .getByRole("button", { name: "View QR", exact: true });
  await tableQr.click();
  const sign = page.getByRole("dialog", { name: "Window — QR code" });
  await expect(sign.getByRole("heading", { name: "Scan to order" })).toBeVisible();
  await expect(sign.getByAltText("Menu QR for Window")).toBeVisible();
  await sign.getByRole("button", { name: "Close preview" }).click();
  await expect(guide).toBeHidden();
  await page.getByRole("button", { name: "Help", exact: true }).click();
  await guide.getByRole("button", { name: "Show me where" }).click();
  const add = directory.getByRole("button", { name: "Add table", exact: true });
  await expect(add).toHaveAttribute("data-tutorial-highlight", "");
  await add.click();
  const save = directory.getByRole("button", { name: "Save table" });
  await directory.getByLabel("Table label", { exact: true }).fill("Window");
  await save.click();
  await expect(directory.getByText("Table already exists")).toBeVisible();
  await directory.getByLabel("Table label", { exact: true }).fill("Garden");
  await save.click();
  await expect(directory.getByRole("article", { name: "Garden" })).toBeVisible();
  await guide.getByRole("button", { name: "Expand guide" }).click();
  await expect(guide.getByText("Action completed in Spice Route")).toBeVisible();
  await guide.getByRole("button", { name: /Checklist/ }).click();
  await expect(guide.getByText("Add a table")).toHaveCSS("text-decoration-line", "line-through");
  await expect(guide.locator('[aria-current="step"]')).toContainText("Set up waiters");
});

test("manager can see table QR options without owner-only setup tasks", async ({ page }) => {
  await workspace(page, "MANAGER");
  await page.goto("/dashboard/tables");
  await expect(page.getByRole("button", { name: "View QR", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "View QR sheet" })).toBeEnabled();
  await page.getByRole("button", { name: "Help", exact: true }).click();
  await page.getByRole("button", { name: /Checklist/ }).click();
  await expect(page.getByText("Put a dish on the menu")).toHaveCount(0);
  await expect(page.getByText("Find your branch", { exact: true })).toHaveCount(1);
});

test("previews, clears and saves an image alongside the new menu item", async ({ page }) => {
  await workspace(page);
  await page.goto("/dashboard/menu");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a menu item" });
  await dialog.getByLabel("Item name").fill("Chicken biryani");
  await dialog.getByRole("combobox", { name: /Category/ }).selectOption({ label: "Mains" });
  await dialog.getByLabel("Catalog price in taka").fill("390");
  const file = dialog.locator('input[type="file"]');
  const photo = "public/images/restaurant-service-hero.webp";
  await file.setInputFiles(photo);
  await expect(dialog.getByAltText("Selected dish preview")).toBeVisible();
  await dialog.getByRole("button", { name: "Clear selection" }).click();
  await expect(dialog.getByAltText("Selected dish preview")).toHaveCount(0);
  await file.setInputFiles(photo);
  const upload = page.waitForRequest(
    (req) => req.method() === "POST" && req.url().endsWith("/menu/restaurants/restaurant"),
  );
  await dialog.getByRole("button", { name: "Add item" }).click();
  const sent = await upload;
  expect(sent.headers()["content-type"]).toContain("multipart/form-data");
  const data = sent.postDataBuffer()?.toString("latin1");
  expect(data).toContain("Chicken biryani");
  expect(data).toContain('name="photo"');
  expect(data).toContain("image/jpeg");
  await expect(dialog).toBeHidden();
});

test("waiter sees the table QR in their own workspace and the guide follows their current task", async ({
  page,
}) => {
  await workspace(page, "WAITER");
  await page.goto("/waiter/orders");
  await page.getByRole("button", { name: "Start tour" }).click();
  const guide = page.getByRole("complementary", { name: "Restaurant guide" });
  await expect(guide.getByRole("heading", { name: "Claim and serve a ticket" })).toBeVisible();
  await guide.getByRole("button", { name: "Minimize guide" }).click();
  await page.getByRole("button", { name: "Tables", exact: true }).click();
  await expect(guide.getByRole("heading", { name: "Open a table for guests" })).toBeVisible();
  await guide.getByRole("button", { name: "Close help" }).click();
  await page.getByRole("button", { name: "View QR for Window" }).click();
  await expect(page.getByRole("dialog").getByAltText("Menu QR for Window")).toBeVisible();
});

test("public FAQ can be browsed before typing a question", async ({ page }) => {
  await page.goto("/tutorial");
  await page.getByRole("link", { name: "FAQ", exact: true }).click();
  await page.getByText("Why can’t I order after scanning?").click();
  await expect(page.getByText(/No PIN is needed/)).toBeVisible();
});
