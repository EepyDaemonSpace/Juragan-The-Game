import { test, expect, type Page } from "@playwright/test";

type SceneHandle = {
  scene: { getScene: (key: string) => Record<string, unknown> };
};

/** The scene's sim and challenge as the page sees them (dev builds expose `__game`). */
async function sceneState(page: Page): Promise<{ rush: { id: string } | null; challenge: { status: string } | null }> {
  return page.evaluate(() => {
    const w = window as unknown as { __game: SceneHandle };
    const scene = w.__game.scene.getScene("RestaurantScene");
    const sim = scene["sim"] as { rush: { id: string } | null };
    return { rush: sim.rush, challenge: (scene["challenge"] as { status: string } | null) ?? null };
  });
}

/** Open the game as a brand-new player, with one waiter so the warung serves. */
async function start(page: Page): Promise<void> {
  await page.goto("/");
  const input = page.locator("#profile-name");
  await expect(input).toBeVisible({ timeout: 15_000 });
  await input.fill("Warung Uji");
  await page.locator(`.hud-profile__gender:has(input[value=wanita])`).click();
  await page.locator('[data-action="onboard-next"]').click();
  await page.locator(".hud-profile button[type=submit]").click();
  await expect(page.locator(".hud-modal")).toHaveAttribute("aria-hidden", "true");

  await page.waitForFunction(() => "__tycoon" in window && "__game" in window);
  await page.evaluate(() => {
    const t = (window as unknown as { __tycoon: { getState: () => Record<string, any> } }).__tycoon;
    const g = t.getState().game;
    if (!g.branches[g.activeBranch].waiters) t.getState().hire("waiter");
  });
  // serving only once the branch is open (a kitchen, a room, a chef and a waiter)
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __game?: SceneHandle };
      const scene = w.__game?.scene.getScene("RestaurantScene") as
        | { sim?: { config: { params: { open: boolean } } } }
        | undefined;
      return Boolean(scene?.sim?.config.params.open);
    },
    undefined,
    { timeout: 20_000 },
  );
}

/** Starts the lunch rush now, as the calendar would (§4.6). */
async function startRush(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __game: SceneHandle };
    const scene = w.__game.scene.getScene("RestaurantScene");
    scene["rushPlan"] = { id: "makan_siang", at: 0, durationSec: 40, arrivalMult: 1.8 };
  });
}

test("a rush and its challenge card come back after a reload", async ({ page }) => {
  test.slow();
  await start(page);
  await startRush(page);

  const banner = page.locator(".hud-rush");
  await expect(banner).toBeVisible({ timeout: 15_000 });
  await expect(banner).toContainText("Jam makan siang kantor");
  expect(await sceneState(page)).toMatchObject({ rush: { id: "makan_siang" }, challenge: { status: "offered" } });

  await page.reload();

  // the reload keeps the guests, the rush and the challenge (§0.1 E, state/resume.ts) …
  await page.waitForFunction(() => "__game" in window, undefined, { timeout: 20_000 });
  await expect.poll(async () => (await sceneState(page)).rush?.id, { timeout: 20_000 }).toBe("makan_siang");
  await expect.poll(async () => (await sceneState(page)).challenge, { timeout: 20_000 }).not.toBeNull();
  // … and the card is back over the restaurant, even though the HUD can mount after the scene
  await expect(banner).toBeVisible({ timeout: 20_000 });
  await expect(banner).toContainText("Jam makan siang kantor");
});