import { describe, expect, it } from "vitest";
import { DISH_BY_ID, dishWeight } from "@game/tycoon/data";
import { branchParams, type BranchState } from "@game/tycoon/economy";

const b: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 4 }, chefs: 2, waiters: 2 };

describe("analytic menu mix (A2-008)", () => {
  it("averages cook time with the same weights the sim uses to pick dishes", () => {
    // Kemang's specialty (Kopi Susu) is picked twice as often as Nasi Goreng
    const menu = { kopi_susu: 1, nasi_goreng: 1 };
    const wK = dishWeight("kemang", "kopi_susu");
    const wN = dishWeight("kemang", "nasi_goreng");
    const expected = (DISH_BY_ID.kopi_susu.cookSec * wK + DISH_BY_ID.nasi_goreng.cookSec * wN) / (wK + wN);
    expect(wK).toBeGreaterThan(wN);
    expect(branchParams(b, menu, "kemang").avgCookSec).toBeCloseTo(expected);
  });

  it("is the plain mean where no dish is a specialty", () => {
    const menu = { es_teh: 1, nasi_goreng: 1 };
    expect(branchParams(b, menu, "kotatua").avgCookSec).toBeCloseTo((DISH_BY_ID.es_teh.cookSec + DISH_BY_ID.nasi_goreng.cookSec) / 2);
  });
});
