import { test, expect, type Page } from "@playwright/test";

/** Open the game as a brand-new player and fill in the first-play profile. */
async function start(page: Page, name = "Warung Uji", gender: "pria" | "wanita" = "wanita"): Promise<void> {
  await page.goto("/");
  const input = page.locator("#profile-name");
  await expect(input).toBeVisible({ timeout: 15_000 });
  await input.fill(name);
  await page.locator(`.hud-profile__gender:has(input[value=${gender}])`).click();
  await page.locator('[data-action="onboard-next"]').click();
  await page.locator(".hud-profile button[type=submit]").click();
  await expect(page.locator(".hud-modal")).toHaveAttribute("aria-hidden", "true");
}

async function giveMoney(page: Page, amount: number): Promise<void> {
  await page.waitForFunction(() => "__tycoon" in window);
  await page.evaluate((amt) => {
    const t = (window as unknown as { __tycoon: { getState: () => { game: object }; setState: (s: object) => void } }).__tycoon;
    t.setState({ game: { ...t.getState().game, money: amt } });
  }, amount);
}

test("a new player can build and open their first restaurant (Indonesian by default)", async ({ page }) => {
  await start(page);
  const status = page.locator("[data-status]");
  await expect(status).toContainText("TUTUP", { timeout: 15_000 });

  await page.locator(".hud-dock__btn[data-tab=build]").click();
  await page.locator("[data-card=kitchen] button").click();
  await page.locator("[data-card=dining] button").click();
  await expect(page.locator("[data-card=kitchen] .hud-card__meta")).toHaveText("Lv 1/6");

  await page.locator(".hud-dock__btn[data-tab=staff]").click();
  await page.locator("[data-card=chef] button").click();
  await page.locator("[data-card=waiter] button").click();

  await expect(status).toContainText("BUKA");
  await expect(status).not.toContainText("TUTUP");
});

test("finished goals pay out their reward", async ({ page }) => {
  await start(page);
  await page.locator(".hud-dock__btn[data-tab=build]").click();
  await page.locator("[data-card=kitchen] button").click();

  const money = page.locator("[data-money]");
  const before = await money.textContent();
  const claim = page.locator(".hud-goal [data-action=claim-goal]");
  await expect(claim).toBeVisible();
  await claim.click();
  await expect(money).not.toHaveText(before ?? "");
  await expect(page.locator("[data-goal-title]")).toHaveText("Siapkan ruang makan");
});

test("the language can be switched to English and stays switched", async ({ page }) => {
  await start(page);
  await expect(page.locator(".hud-dock__btn[data-tab=build] small")).toHaveText("Bangun", { timeout: 15_000 });
  await page.locator("[data-action=settings]").click();
  await page.locator("[data-action=lang][data-id=en]").click();
  await expect(page.locator(".hud-dock__btn[data-tab=build] small")).toHaveText("Build");
  await expect(page.locator("[data-status]")).toContainText("CLOSED");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.reload();
  await expect(page.locator(".hud-dock__btn[data-tab=build] small")).toHaveText("Build", { timeout: 15_000 });
});

test("the city map opens a branch at a new location and travels there", async ({ page }) => {
  // each location bakes its full-size scenery on arrival, which is slow in headless browsers without a GPU
  test.slow();
  await start(page);
  await giveMoney(page, 100_000_000);

  await page.locator(".hud-dock__btn[data-tab=branches]").click();
  const map = page.locator(".hud-map");
  await expect(map).toHaveAttribute("aria-hidden", "false");
  await expect(map.locator(".hud-pin")).toHaveCount(4);

  // Bandung is coming soon: its map can be browsed but shows the note.
  await map.locator("[data-action=map-city][data-id=bandung]").click();
  await expect(map.locator(".hud-map__lock.is-soon")).toBeVisible();
  await map.locator("[data-action=map-city][data-id=jakarta]").click();

  await map.locator("[data-card=monas] > button.btn:not(.hud-card__look)").click();
  await expect(map).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("[data-branch]")).toContainText("Gambir", { timeout: 20_000 });

  await page.locator(".hud-dock__btn[data-tab=branches]").click();
  await expect(map).toHaveAttribute("aria-hidden", "false", { timeout: 20_000 });
  await map.locator("[data-card=kemang] > button.btn:not(.hud-card__look)").click();
  await expect(page.locator("[data-branch]")).toContainText("Kemang", { timeout: 20_000 });
});

test("cities other than Jakarta are coming soon and can't be visited", async ({ page }) => {
  await start(page);
  await page.locator(".hud-dock__btn[data-tab=branches]").click();
  const map = page.locator(".hud-map");
  const bali = map.locator("[data-action=map-city][data-id=bali]");
  await expect(bali).toContainText("Segera hadir");
  await bali.click();
  await expect(map.locator(".hud-map__lock.is-soon")).toContainText("Bali segera hadir");
  // every location card is a preview with nothing to press
  const look = map.locator("[data-card=uluwatu] .hud-card__look");
  await expect(look).toBeDisabled();
  await expect(look).toHaveText("Segera hadir");
  await expect(map.locator("[data-card=uluwatu] > button.btn:not(.hud-card__look)")).toBeHidden();
  await expect(page.locator("[data-branch]")).toContainText("Kemang");
});

test("a Jakarta location can be visited without a branch, then you can go home", async ({ page }) => {
  await start(page);
  await page.locator(".hud-dock__btn[data-tab=branches]").click();
  const map = page.locator(".hud-map");
  await map.locator("[data-card=ancol] .hud-card__look").click();

  await expect(map).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("[data-branch]")).toContainText("Ancol");
  await expect(page.locator("[data-status]")).toContainText("BERKUNJUNG");
  await expect(page.locator(".hud-visit")).toBeVisible();

  await page.locator(".hud-dock__btn[data-tab=build]").click();
  await expect(page.locator(".hud-panel__body")).toContainText("Ancol");
  await page.locator(".hud-panel [data-action=home]").click();
  await expect(page.locator("[data-branch]")).toContainText("Kemang");
  await expect(page.locator("[data-status]")).toContainText("TUTUP");
});

test("every location's landmarks fit their layout", async ({ page }) => {
  // Visits all 16 locations; each one bakes its real-size scenery on arrival,
  // which is slow in headless browsers without a GPU.
  test.slow();
  const blocked: string[] = [];
  page.on("console", (m) => {
    if (m.text().startsWith("[city]")) blocked.push(m.text());
  });
  await start(page);
  await page.waitForFunction(() => "__tycoon" in window && "__game" in window);
  await page.evaluate(async () => {
    // Sets the location directly: travel refuses "coming soon" cities, but their
    // scenery must still fit for when they launch.
    type Store = { setState: (fn: (s: { game: Record<string, unknown> }) => unknown) => void };
    const store = (window as unknown as { __tycoon: Store }).__tycoon;
    const { BRANCHES } = (await import("/src/game/tycoon/data.ts")) as { BRANCHES: readonly { id: string }[] };
    for (const b of BRANCHES) {
      store.setState((s) => ({ game: { ...s.game, activeBranch: b.id } }));
      await new Promise((r) => setTimeout(r, 300));
    }
  });
  expect(blocked).toEqual([]);
});

test("a new player names their warung and picks the owner; it shows and is remembered", async ({ page }) => {
  await page.goto("/");
  const input = page.locator("#profile-name");
  await expect(input).toBeVisible({ timeout: 15_000 });
  // too short, and no owner chosen yet: the sheet explains and stays on Tab 1
  await input.fill("A");
  await page.locator('[data-action="onboard-next"]').click();
  await expect(page.locator("#profile-error")).not.toBeEmpty();
  await input.fill("Warung Bu Sari");
  await page.locator('[data-action="onboard-next"]').click();
  await expect(page.locator("#profile-error")).not.toBeEmpty();
  await page.locator(".hud-profile__gender:has(input[value=wanita])").click();
  await page.locator('[data-action="onboard-next"]').click();
  await page.locator(".hud-profile button[type=submit]").click();
  await expect(page.locator("[data-warung-name]")).toHaveText("Warung Bu Sari");

  // saved on this device: no sheet again after a reload
  await page.reload();
  await expect(page.locator("[data-warung-name]")).toHaveText("Warung Bu Sari", { timeout: 15_000 });
  await expect(page.locator("#profile-name")).toHaveCount(0);

  // settings: guest account notice, the profile, and the Google button
  await page.locator("[data-action=settings]").click();
  await expect(page.locator(".hud-settings")).toContainText("Warung Bu Sari");
  await expect(page.locator("[data-action=google-login]")).toBeVisible();
});
