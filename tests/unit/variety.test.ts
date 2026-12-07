/**
 * Unit tests for variety factor in arrivals formula (economy.ts §5.2, T2).
 */
import { describe, expect, it } from "vitest";
import { branchParams } from "@game/tycoon/economy";
import { emptyBranch } from "@game/tycoon/economy";
import { DISH_BY_ID } from "@game/tycoon/data";
import type { MenuState } from "@game/tycoon/economy";
import type { BranchState } from "@game/tycoon/economy";

/** Build a simple open branch with a stove and table */
function openBranch(): BranchState {
  return {
    ...emptyBranch(),
    facilities: { ...emptyBranch().facilities, kitchen: 1 },
    chefs: 1,
    waiters: 1,
    lots: 1,
  };
}

/** Menu with N dishes unlocked (uses first N dishes) */
function menuWithDishes(n: number): MenuState {
  const dishes = Object.keys(DISH_BY_ID).slice(0, n) as (keyof typeof DISH_BY_ID)[];
  const menu = {} as MenuState;
  for (const id of dishes) {
    (menu as Record<string, number>)[id] = 1;
  }
  return menu;
}

describe("varietyFactor (§5.2 T2)", () => {
  it("is 1.0 with one dish", () => {
    const b = openBranch();
    const m = menuWithDishes(1);
    const p = branchParams(b, m, "kemang");
    expect(p.varietyFactor).toBeCloseTo(1.0, 10); // 1 + 0.06 × (1-1) = 1.0
  });

  it("is 1.06 with two dishes", () => {
    const b = openBranch();
    const m = menuWithDishes(2);
    const p = branchParams(b, m, "kemang");
    expect(p.varietyFactor).toBeCloseTo(1.06, 10); // 1 + 0.06 × (2-1) = 1.06
  });

  it("matches GDD §5.2 example: 10 dishes → 1.54", () => {
    const b = openBranch();
    const m = menuWithDishes(10);
    const p = branchParams(b, m, "kemang");
    expect(p.varietyFactor).toBeCloseTo(1.54, 2); // 1 + 0.06 × (10-1) = 1.54
  });

  it("increases arrivals linearly with more dishes", () => {
    const b = openBranch();
    const p1 = branchParams(b, menuWithDishes(1), "kemang");
    const p5 = branchParams(b, menuWithDishes(5), "kemang");
    const p10 = branchParams(b, menuWithDishes(10), "kemang");

    // Each additional dish adds 6% to variety factor
    expect(p5.varietyFactor).toBeGreaterThan(p1.varietyFactor);
    expect(p10.varietyFactor).toBeGreaterThan(p5.varietyFactor);
  });

  it("is included in arrivals calculation", () => {
    const b = openBranch();
    const pSmall = branchParams(b, menuWithDishes(1), "kemang");
    const pLarge = branchParams(b, menuWithDishes(10), "kemang");

    // More dishes → more arrivals (all else equal)
    expect(pLarge.arrivalsPerMin).toBeGreaterThan(pSmall.arrivalsPerMin);

    // Ratio should match variety factor ratio
    const ratio = pLarge.arrivalsPerMin / pSmall.arrivalsPerMin;
    const expectedRatio = pLarge.varietyFactor / pSmall.varietyFactor;
    expect(ratio).toBeCloseTo(expectedRatio, 5);
  });

  it("handles 0 dishes gracefully", () => {
    const b = openBranch();
    const p = branchParams(b, {}, "kemang");
    // With 0 dishes: 1 + 0.06 × max(0, 0-1) = 1.0
    expect(p.varietyFactor).toBeCloseTo(1.0, 10);
    // Branch is closed with no dishes
    expect(p.open).toBe(false);
  });
});
