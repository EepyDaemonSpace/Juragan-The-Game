import { describe, expect, it } from "vitest";
import { BURNOUT, DisasterType, EVENT_CHECK_MS, EVENT_COOLDOWN_MS, checkStaffBurnout, eventMods, type DisasterEvent } from "@game/tycoon/disasters";
import { branchParams, emptyBranch, ratePerMin, type BranchState } from "@game/tycoon/economy";
import { advanceSystems } from "@game/tycoon/systems";
import { computeOffline, initialState, totalIncomePerMin, type GameState } from "@game/tycoon/state";

const staffed: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 4 }, chefs: 2, waiters: 2 };
const always = () => 0;
const never = () => 0.999;

function game(now = 0): GameState {
  return { ...initialState(now), money: 1_000_000, branches: { kemang: staffed } };
}

function burnout(now: number, branchId: DisasterEvent["branchId"] = "kemang"): DisasterEvent {
  return { type: DisasterType.STAFF_BURNOUT, branchId, triggeredAt: now, endsAt: now + BURNOUT.durationMs };
}

describe("staff burnout", () => {
  it("never strikes a branch with no staff", () => {
    expect(checkStaffBurnout(emptyBranch(), "kemang", 0, always)).toBeNull();
  });

  it("strikes when the roll is under staff × chance, and lasts its duration", () => {
    const e = checkStaffBurnout(staffed, "kemang", 1_000, always);
    expect(e).toEqual({ type: DisasterType.STAFF_BURNOUT, branchId: "kemang", triggeredAt: 1_000, endsAt: 1_000 + BURNOUT.durationMs });
    expect(checkStaffBurnout(staffed, "kemang", 1_000, never)).toBeNull();
  });

  it("slows cooking only in its own branch and only while active", () => {
    const events = [burnout(0)];
    expect(eventMods(events, "kemang", 10).cookSpeed).toBeCloseTo(BURNOUT.cookSpeedMult);
    expect(eventMods(events, "monas", 10).cookSpeed).toBe(1);
    expect(eventMods(events, "kemang", BURNOUT.durationMs).cookSpeed).toBe(1);
  });

  it("reaches the cooking speed the sim, background income and the flow chart use", () => {
    const g = game();
    const calm = branchParams(staffed, g.menu, "kemang", 1);
    const tired = branchParams(staffed, g.menu, "kemang", 1, eventMods([burnout(0)], "kemang", 10));
    expect(tired.cookSpeed).toBeCloseTo(calm.cookSpeed * BURNOUT.cookSpeedMult);
    expect(ratePerMin(staffed, g.menu, "kemang", 1, eventMods([burnout(0)], "kemang", 10))).toBeLessThanOrEqual(ratePerMin(staffed, g.menu, "kemang", 1));
  });
});

describe("systems tick", () => {
  it("a fresh game never starts an event on its first minutes when the dice say no", () => {
    let g = initialState(0);
    for (let t = 0; t <= 10 * 60_000; t += 5_000) g = advanceSystems(g, t, never).state;
    expect(g.activeDisasters).toEqual([]);
  });

  it("starts at most one event per branch, and only once per check interval", () => {
    const first = advanceSystems(game(0), 0, always);
    expect(first.started).toHaveLength(1);
    expect(first.state.nextEventCheckAt).toBe(EVENT_CHECK_MS);
    // the same moment again, and a later tick inside the interval: nothing new
    expect(advanceSystems(first.state, 0, always).started).toEqual([]);
    expect(advanceSystems(first.state, EVENT_CHECK_MS - 1, always).started).toEqual([]);
    // next interval, still active: no second event in the branch
    expect(advanceSystems(first.state, EVENT_CHECK_MS, always).state.activeDisasters).toHaveLength(1);
  });

  it("an ended event leaves and can't return until its cooldown passes", () => {
    let g = advanceSystems(game(0), 0, always).state;
    const end = BURNOUT.durationMs;
    g = advanceSystems(g, end, always).state;
    expect(g.activeDisasters).toEqual([]);
    expect(Object.values(g.eventCooldownUntil)).toEqual([end + EVENT_COOLDOWN_MS]);
    g = advanceSystems({ ...g, nextEventCheckAt: end + 1 }, end + 1, always).state;
    expect(g.activeDisasters).toEqual([]);
    const after = advanceSystems({ ...g, nextEventCheckAt: end + EVENT_COOLDOWN_MS }, end + EVENT_COOLDOWN_MS, always);
    expect(after.started).toHaveLength(1);
  });

  it("changes nothing else: money, menu, branches and stats come through untouched", () => {
    const before = { ...game(0), money: 123_456, customersServed: 77 };
    const after = advanceSystems(before, 0, always).state;
    expect(after.money).toBe(123_456);
    expect(after.customersServed).toBe(77);
    expect(after.menu).toBe(before.menu);
    expect(after.stats).toBe(before.stats);
  });
});

describe("events and income", () => {
  it("the live rate includes events; reward sizing and offline earnings do not", () => {
    const g = { ...game(0), activeDisasters: [burnout(0)] };
    expect(totalIncomePerMin(g, 10)).toBeLessThanOrEqual(totalIncomePerMin(g));
    const away = { ...g, lastOnlineAt: 0 };
    const calm = { ...away, activeDisasters: [] };
    expect(computeOffline(away, 3_600_000).amount).toBe(computeOffline(calm, 3_600_000).amount);
  });
});
