import { describe, expect, it } from "vitest";
import { isOpen } from "@game/tycoon/economy";
import { bestPayback, borrowToGrow, branchDayGross, buyCheapest, netModel, runHarness } from "@game/tycoon/harness";
import { GAME_DAYS_PER_REAL_DAY, REWARD_CASH_SHARE, eraFor, rewardCashPerRealDay, type Era } from "@game/tycoon/progression";
import { initialState } from "@game/tycoon/state";

describe("economy harness (GDD §12.10)", () => {
  it("is deterministic: the same save and strategy give the same days", () => {
    expect(runHarness(initialState(0), bestPayback(10), 20)).toEqual(runHarness(initialState(0), bestPayback(10), 20));
  });

  it("a fresh save opens its stall on day 1 and takes money in", () => {
    const [day1] = runHarness(initialState(0), bestPayback(10), 1, netModel);
    expect(day1?.gross).toBeGreaterThan(0);
  });

  it("the stall isn't open until a helper is hired, and takes nothing in", () => {
    const g = initialState(0);
    expect(isOpen(g.branches.kemang ?? { lots: 1, facilities: {}, chefs: 0, waiters: 0 })).toBe(false);
    expect(branchDayGross(g, "kemang")).toBe(0);
  });

  it("an untouched stall breaks even; a well-run one makes a margin; a reckless one loses money (§7)", () => {
    const margin = (d: { kept: number; gross: number } | undefined) => (d ? d.kept / d.gross : NaN);
    expect(margin(runHarness(initialState(0), bestPayback(10), 7, netModel)[6])).toBeGreaterThanOrEqual(-0.02);
    // the GDD's 8–18% band needs waste, fees and price tiers (Tier 2); today a well-run warung sits above it
    expect(margin(runHarness(initialState(0), bestPayback(30), 30, netModel)[29])).toBeGreaterThan(0.1);
    expect(margin(runHarness(initialState(0), buyCheapest, 7, netModel)[6])).toBeLessThan(0);
  });

  it("borrow-to-grow bot uses profitable credit safely and grows richer over 42 days (§7.3.1 L5)", () => {
    const start = { ...initialState(0), loans: [], money: 2_000_000 };
    const noLoan = runHarness(start, bestPayback(12), 42, netModel);
    const withLoan = runHarness(start, borrowToGrow(12), 42, netModel);
    const finalNo = noLoan[noLoan.length - 1]!;
    const finalLoan = withLoan[withLoan.length - 1]!;
    expect(finalLoan.cash - finalLoan.debt).toBeGreaterThanOrEqual(finalNo.cash - finalNo.debt - 500_000);
    expect(finalLoan.cash).toBeGreaterThan(start.money);
  });
});

describe("rewards budget (GDD §7.7)", () => {
  it("in each era a well-run warung reaches, rewards per game day stay under the ceiling (25%) of its average net", () => {
    const days = runHarness(initialState(0), bestPayback(30), 60, netModel);
    const byEra = new Map<Era, number[]>();
    for (const d of days) {
      const era = eraFor(d.repLevel, d.branches, 1);
      byEra.set(era, [...(byEra.get(era) ?? []), d.kept]);
    }
    expect(byEra.size).toBeGreaterThanOrEqual(2);
    for (const [era, kept] of byEra) {
      const avgNet = kept.reduce((a, b) => a + b, 0) / kept.length;
      expect(rewardCashPerRealDay(era) / GAME_DAYS_PER_REAL_DAY, `era ${era}`).toBeLessThanOrEqual(REWARD_CASH_SHARE * avgNet);
    }
  });
});
