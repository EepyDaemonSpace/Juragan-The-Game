import { describe, expect, it } from "vitest";
import { isOpen } from "@game/tycoon/economy";
import { bestPayback, branchDayGross, buyCheapest, runHarness } from "@game/tycoon/harness";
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
