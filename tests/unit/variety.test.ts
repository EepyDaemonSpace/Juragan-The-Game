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

  it("counts the dishes served, up to the menu slots (§8.4): a kitchen-6 branch with 10 unlocked → 6 → 1.30", () => {
    const b = { ...openBranch(), facilities: { ...openBranch().facilities, kitchen: 6 } };
    const p = branchParams(b, menuWithDishes(10), "kemang");
    expect(p.varietyFactor).toBeCloseTo(1.3, 10); // 1 + 0.06 × (6 − 1)
  });

  it("grows with each dish until the slots are full", () => {
    const b = openBranch(); // kitchen 1: 3 slots
    const p1 = branchParams(b, menuWithDishes(1), "kemang");
    const p3 = branchParams(b, menuWithDishes(3), "kemang");
    const p10 = branchParams(b, menuWithDishes(10), "kemang");
    expect(p3.varietyFactor).toBeGreaterThan(p1.varietyFactor);
    expect(p10.varietyFactor).toBe(p3.varietyFactor);
  });

  it("is included in arrivals calculation", () => {
    const b = openBranch();
    const pSmall = branchParams(b, menuWithDishes(1), "kemang");
    // three cheap dishes fill a kitchen-1 menu (3 slots); ten unlocked would auto-pick the priciest
    const pLarge = branchParams(b, menuWithDishes(3), "kemang");

    // More dishes → more arrivals (all else equal)
    expect(pLarge.arrivalsPerMin).toBeGreaterThan(pSmall.arrivalsPerMin);

    // the ratio is the variety ratio, after each menu's price fit for the guests (§5.4)
    const ratio = pLarge.arrivalsPerMin / pSmall.arrivalsPerMin;
    const expectedRatio = (pLarge.varietyFactor * pLarge.demandFactor) / (pSmall.varietyFactor * pSmall.demandFactor);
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
