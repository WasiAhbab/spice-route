import { expect, test, type Page } from "@playwright/test";

function mockWorkspace(page: Page, role: "OWNER" | "MANAGER" = "OWNER") {
  return page.route("**/api/spice/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/spice", "");
    const response =
      path === "/auth/me"
        ? { id: "workspace-user", name: "Amira Rahman", role }
        : path === "/manage"
          ? { restaurants: [], branches: [] }
          : [];
    return route.fulfill({ json: response });
  });
}

test("keeps workspace pages reachable through the desktop rail or phone drawer", async ({
  page,
  isMobile,
}) => {
  await mockWorkspace(page);
  await page.goto("/dashboard");
  const opener = page.getByRole("button", { name: "Open workspace navigation" });
  const drawer = page.getByRole("dialog", { name: "Workspace navigation" });
  const navigation = page.getByRole("navigation", { name: "Workspace navigation" });

  if (isMobile) {
    await opener.click();
    await expect(opener).toHaveAttribute("aria-expanded", "true");
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Close navigation" })).toBeFocused();
  }
  await expect(navigation.getByRole("link")).toHaveCount(15);
  await expect(
    navigation.getByRole("group", { name: "During service" }).getByRole("link"),
  ).toHaveText(["Overview", "Table service", "Kitchen board", "Order history"]);
  await expect(navigation.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  if (!isMobile) {
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(page.locator(".route-dashboard")).toHaveAttribute("data-compact", "true");
    await expect(navigation.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "title",
      "Settings",
    );
  }
  await navigation.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/dashboard\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();

  if (isMobile) {
    await expect(drawer).toBeHidden();
    await expect(opener).toHaveAttribute("aria-expanded", "false");
    await opener.click();
  } else {
    await page.reload();
    await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  }
  await expect(navigation.getByRole("link", { name: "Settings" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(navigation.getByRole("link", { name: "Settings" })).toBeInViewport();

  if (isMobile) {
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();
    await opener.click();
    await page.mouse.click(page.viewportSize()!.width - 4, 150);
    await expect(drawer).toBeHidden();
    await opener.click();
    await page.setViewportSize({ width: 1024, height: 760 });
    await expect(drawer).toBeHidden();
    await expect(navigation.getByRole("link", { name: "Settings" })).toBeInViewport();
  } else {
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await expect(page.locator(".route-dashboard")).toHaveAttribute("data-compact", "false");
  }
});

test("keeps the manager navigation limited to the manager’s pages", async ({ page, isMobile }) => {
  await mockWorkspace(page, "MANAGER");
  await page.goto("/dashboard");
  if (isMobile) await page.getByRole("button", { name: "Open workspace navigation" }).click();
  const navigation = page.getByRole("navigation", { name: "Workspace navigation" });
  await expect(navigation.getByRole("link")).toHaveCount(11);
  await expect(navigation.getByRole("link", { name: "Tables & QR" })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Guest feedback" })).toBeVisible();
  for (const name of ["Menu", "Managers", "Staff & service", "Subscription"]) {
    await expect(navigation.getByRole("link", { name, exact: true })).toHaveCount(0);
  }
});
