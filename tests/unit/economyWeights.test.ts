import { describe, expect, it } from "vitest";
import { DISH_BY_ID, dishWeight } from "@game/tycoon/data";
import { branchParams, type BranchState } from "@game/tycoon/economy";

const b: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 4 }, chefs: 2, waiters: 2 };

describe("analytic menu mix (A2-008)", () => {
  it("averages cook time with the order shares the sim's guests choose by", () => {
    const menu = { kopi_susu: 1, nasi_goreng: 1 };
    const p = branchParams(b, menu, "kemang");
    const sK = p.dishWeights.kopi_susu ?? 0;
    const sN = p.dishWeights.nasi_goreng ?? 0;
    expect(sK + sN).toBeCloseTo(1, 10);
    expect(p.avgCookSec).toBeCloseTo(DISH_BY_ID.kopi_susu.cookSec * sK + DISH_BY_ID.nasi_goreng.cookSec * sN, 10);
  });

  it("Kemang's specialty (Kopi Susu) weighs double for every guest type", () => {
    const p = branchParams(b, { kopi_susu: 1, nasi_goreng: 1 }, "kemang");
    expect(dishWeight("kemang", "kopi_susu")).toBeGreaterThan(dishWeight("kemang", "nasi_goreng"));
    // office workers like rice, not drinks: still, the specialty's double weight shows in their pick
    const office = p.typeWeights.office ?? {};
    expect((office.kopi_susu ?? 0) / (office.nasi_goreng ?? 1)).toBeCloseTo(dishWeight("kemang", "kopi_susu") / 2, 10);
  });
});
