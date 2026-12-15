import { expect, test } from "@playwright/test";

const restaurant = { id: "restaurant", name: "Saffron Table" };
const branch = {
  id: "branch",
  name: "Gulshan",
  restaurant_id: restaurant.id,
};
const views = [
  {
    title: "Feedback snapshot",
    path: "/dashboard",
    api: "/analytics/overview",
    response: {
      metrics: { average: null, responses: 0, positive: 0, attention: 0 },
      ratings: [],
      days: [],
      locations: [],
    },
  },
  {
    title: "Choose a location and date range",
    path: "/dashboard/insights",
    api: "/analytics/summary/latest",
    response: {
      reports: [],
      readiness: { configured: true, commentCount: 12, responseCount: 12, rangeTooLarge: false },
    },
  },
] as const;

for (const view of views) {
  test(`${view.title} keeps date inputs readable and applies the range`, async ({
    page,
    isMobile,
  }) => {
    await page.route("**/api/spice/**", (route) => {
      const path = new URL(route.request().url()).pathname.replace("/api/spice", "");
      const data =
        path === "/auth/me"
          ? { id: "owner", name: "Demo Owner", role: "OWNER" }
          : path === "/manage"
            ? { restaurants: [restaurant], branches: [branch] }
            : path === view.api
              ? view.response
              : [];
      return route.fulfill({ json: data });
    });

    await page.goto(view.path);
    const card = page
      .locator(".panel")
      .filter({ has: page.getByRole("heading", { name: view.title }) });
    const from = card.getByLabel("From", { exact: true });
    const to = card.getByLabel("To", { exact: true });
    if (isMobile && view.path === "/dashboard") {
      await expect(from).toBeHidden();
      await card.getByRole("button", { name: "Filters", exact: true }).click();
    }
    await expect(from).toBeVisible();
    await expect(to).toBeVisible();

    for (const width of isMobile ? [390, 320, 667] : [1280]) {
      await page.setViewportSize({ width, height: width === 667 ? 375 : 840 });
      const [start, end, bounds] = await Promise.all([
        from.boundingBox(),
        to.boundingBox(),
        card.boundingBox(),
      ]);
      if (!start || !end || !bounds) throw new Error("Date filter bounds are unavailable");
      for (const input of [start, end]) {
        expect(input.x).toBeGreaterThan(bounds.x);
        expect(input.x + input.width).toBeLessThan(bounds.x + bounds.width);
        expect(input.height).toBeGreaterThanOrEqual(44);
      }
      if (width <= 390) {
        expect(start.y + start.height).toBeLessThan(end.y);
        expect(Math.abs(start.width - end.width)).toBeLessThan(1);
        await expect(from).toHaveCSS("font-size", "16px");
      } else {
        expect(Math.abs(start.y - end.y)).toBeLessThan(1);
        expect(start.x + start.width).toBeLessThan(end.x);
      }
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
    }

    await from.fill("2024-04-28");
    const result = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === "/api/spice" + view.api &&
        url.searchParams.get("from") === "2024-04-28" &&
        url.searchParams.get("to") === "2024-05-08"
      );
    });
    await to.fill("2024-05-08");
    expect((await result).ok()).toBe(true);
    if (isMobile && view.path === "/dashboard") {
      await card.getByRole("button", { name: "Filters", exact: true }).click();
      await expect(from).toBeHidden();
      await expect(card.getByText(/28 Apr.*8 May 2024/)).toBeVisible();
    }
  });
}
