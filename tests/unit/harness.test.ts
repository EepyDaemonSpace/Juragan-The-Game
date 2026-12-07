import { describe, expect, it } from "vitest";
import { isOpen } from "@game/tycoon/economy";
import { bestPayback, branchDayGross, buyCheapest, netModel, runHarness } from "@game/tycoon/harness";
import { REWARD_CASH_SHARE, eraFor, maxRewardCashPerDay, type Era } from "@game/tycoon/progression";
import { initialState } from "@game/tycoon/state";

describe("economy harness (GDD §12.10)", () => {
  it("is deterministic: the same save and strategy give the same days", () => {
    expect(runHarness(initialState(0), bestPayback(10), 20)).toEqual(runHarness(initialState(0), bestPayback(10), 20));
  });

  it("a fresh save opens its warung on day 1 and earns", () => {
    const [day1] = runHarness(initialState(0), buyCheapest, 1);
    expect(day1?.gross).toBeGreaterThan(0);
    expect(day1?.cash).toBeGreaterThan(initialState(0).money);
  });

  it("a branch that isn't open takes nothing in", () => {
    const g = initialState(0);
    expect(isOpen(g.branches.kemang ?? { lots: 1, facilities: {}, chefs: 0, waiters: 0 })).toBe(false);
    expect(branchDayGross(g, "kemang")).toBe(0);
  });
});

describe("rewards budget (GDD §7.7)", () => {
  it("in each era a well-run warung reaches, a real day's most reward cash stays under 15% of a game day's average net", () => {
    const days = runHarness(initialState(0), bestPayback(10), 30, netModel);
    const byEra = new Map<Era, number[]>();
    for (const d of days) {
      const era = eraFor(d.repLevel, d.branches, 1);
      byEra.set(era, [...(byEra.get(era) ?? []), d.kept]);
    }
    expect(byEra.size).toBeGreaterThanOrEqual(2);
    for (const [era, kept] of byEra) {
      const avgNet = kept.reduce((a, b) => a + b, 0) / kept.length;
      expect(maxRewardCashPerDay(era), `era ${era}`).toBeLessThanOrEqual(REWARD_CASH_SHARE * avgNet);
    }
  });
});
