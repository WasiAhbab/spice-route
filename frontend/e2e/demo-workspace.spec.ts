import { expect, test } from "@playwright/test";

test("explores sample workspace sections and switches plans", async ({ page }) => {
  await page.goto("/demo-workspace?plan=PRO");
  await expect(page.getByRole("heading", { name: "Pro workspace" })).toBeVisible();
  await page.getByRole("button", { name: "Locations" }).click();
  await page.getByRole("button", { name: /Banani/ }).click();
  await expect(page.getByRole("status")).toContainText("Banani");
  await page.getByRole("button", { name: "Guest feedback" }).click();
  await expect(page.getByRole("heading", { name: "Guest feedback" })).toBeVisible();
  await page.getByRole("button", { name: "AI insights" }).click();
  await expect(page.getByRole("heading", { name: "Sample AI insights" })).toBeVisible();
  await page.getByRole("link", { name: "Enterprise" }).click();
  await expect(page.getByRole("heading", { name: "Enterprise workspace" })).toBeVisible();
  await expect(page.getByText("300", { exact: true })).toBeVisible();
});
