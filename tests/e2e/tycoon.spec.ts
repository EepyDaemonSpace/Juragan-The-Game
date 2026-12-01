import { test, expect, type Page } from "@playwright/test";

async function giveMoney(page: Page, amount: number): Promise<void> {
  await page.waitForFunction(() => "__tycoon" in window);
  await page.evaluate((amt) => {
    const t = (window as unknown as { __tycoon: { getState: () => { game: object }; setState: (s: object) => void } }).__tycoon;
    t.setState({ game: { ...t.getState().game, money: amt } });
  }, amount);
}

test("a new player can build and open their first restaurant (Indonesian by default)", async ({ page }) => {
  await page.goto("/");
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
  await page.goto("/");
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
  await page.goto("/");
  await expect(page.locator(".hud-dock__btn[data-tab=build] small")).toHaveText("Bangun", { timeout: 15_000 });
  await page.locator("[data-action=lang][data-id=en]").click();
  await expect(page.locator(".hud-dock__btn[data-tab=build] small")).toHaveText("Build");
  await expect(page.locator("[data-status]")).toContainText("CLOSED");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.reload();
  await expect(page.locator(".hud-dock__btn[data-tab=build] small")).toHaveText("Build", { timeout: 15_000 });
});

test("the city map opens a branch at a new location and travels there", async ({ page }) => {
  await page.goto("/");
  await giveMoney(page, 100_000_000);

  await page.locator(".hud-dock__btn[data-tab=branches]").click();
  const map = page.locator(".hud-map");
  await expect(map).toHaveAttribute("aria-hidden", "false");
  await expect(map.locator(".hud-pin")).toHaveCount(4);

  // Bandung stays locked until 2 Jakarta branches run.
  await map.locator("[data-action=map-city][data-id=bandung]").click();
  await expect(map.locator(".hud-map__lock")).toBeVisible();
  await map.locator("[data-action=map-city][data-id=jakarta]").click();

  await map.locator("[data-card=monas] > button.btn:not(.hud-card__look)").click();
  await expect(map).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("[data-branch]")).toContainText("Gambir");

  await page.locator(".hud-dock__btn[data-tab=branches]").click();
  await map.locator("[data-card=kemang] > button.btn:not(.hud-card__look)").click();
  await expect(page.locator("[data-branch]")).toContainText("Kemang");
});

test("any location can be visited, even in a locked city, then you can go home", async ({ page }) => {
  await page.goto("/");
  await page.locator(".hud-dock__btn[data-tab=branches]").click();
  const map = page.locator(".hud-map");
  await map.locator("[data-action=map-city][data-id=bali]").click();
  await map.locator("[data-card=uluwatu] .hud-card__look").click();

  await expect(map).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("[data-branch]")).toContainText("Uluwatu");
  await expect(page.locator("[data-status]")).toContainText("BERKUNJUNG");
  const banner = page.locator(".hud-visit");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Surabaya");

  await page.locator(".hud-dock__btn[data-tab=build]").click();
  await expect(page.locator(".hud-panel__body")).toContainText("Uluwatu");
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
  await page.goto("/");
  await page.waitForFunction(() => "__tycoon" in window && "__game" in window);
  await page.evaluate(async () => {
    type Store = { getState: () => { switchBranch: (id: string) => void } };
    const store = (window as unknown as { __tycoon: Store }).__tycoon;
    const { BRANCHES } = (await import("/src/game/tycoon/data.ts")) as { BRANCHES: readonly { id: string }[] };
    for (const b of BRANCHES) {
      store.getState().switchBranch(b.id);
      await new Promise((r) => setTimeout(r, 300));
    }
  });
  expect(blocked).toEqual([]);
});
