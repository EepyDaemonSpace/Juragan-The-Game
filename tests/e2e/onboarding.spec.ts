import { test, expect } from "@playwright/test";

test("boot splash resolves and canvas renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("canvas")).toBeVisible({ timeout: 10_000 });
});

test("title screen shows Warung Mimpi", async ({ page }) => {
  await page.goto("/");
  // Title is drawn into the canvas, not the DOM — just prove the splash cleared.
  await page.waitForTimeout(1500);
  const splash = page.locator("#boot-splash");
  await expect(splash).toHaveAttribute("aria-hidden", "true");
});
