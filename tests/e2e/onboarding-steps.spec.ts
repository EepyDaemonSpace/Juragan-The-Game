import { test, expect } from "@playwright/test";

test("onboarding uses two tabs and fits without scrolling", async ({ page }) => {
  await page.goto("/");
  const step1 = page.locator('[data-step="1"]');
  const step2 = page.locator('[data-step="2"]');
  await expect(step1).toBeVisible({ timeout: 15_000 });
  await expect(step2).toBeHidden();

  // Tab 1 fits inside the viewport with no vertical scrollbar on the card body
  const overflow1 = await page.locator(".hud-profile__body").evaluate((el) => el.scrollHeight > el.clientHeight);
  expect(overflow1).toBe(false);

  // Cannot move to Tab 2 until name and gender are filled
  await page.locator('[data-action="onboard-next"]').click();
  await expect(page.locator("#profile-error")).not.toBeEmpty();
  await expect(step1).toBeVisible();

  await page.locator("#profile-name").fill("Test Warung");
  await page.locator('label:has(input[name=gender][value=pria])').click();
  await page.locator('[data-action="onboard-next"]').click();

  await expect(step1).toBeHidden();
  await expect(step2).toBeVisible();
  const overflow2 = await page.locator(".hud-profile__body").evaluate((el) => el.scrollHeight > el.clientHeight);
  expect(overflow2).toBe(false);
});
