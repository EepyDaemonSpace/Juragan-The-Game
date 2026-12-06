import { describe, expect, it } from "vitest";
import { BURNOUT, DisasterType, FATIGUE, breakSpeed, eventMods, nextFatigue, startBurnout, treatCost, type DisasterEvent } from "@game/tycoon/disasters";
import { branchParams, ratePerMin, type BranchState } from "@game/tycoon/economy";
import { canRestBreak, restBreak, treatTeam } from "@game/tycoon/staffCare";
import { SYSTEM_TICK_SEC, advanceSystems } from "@game/tycoon/systems";
import { computeOffline, initialState, totalIncomePerMin, type GameState } from "@game/tycoon/state";

const fullKitchen: BranchState = { lots: 1, facilities: { kitchen: 6, dining: 4 }, chefs: 6, waiters: 4 };
const never = () => 0.999;

function game(now = 0, b: BranchState = fullKitchen): GameState {
  return { ...initialState(now), money: 1_000_000, branches: { kemang: b } };
}

/** Runs systems ticks for `minutes` with the live kitchen at `load`. */
function run(g: GameState, minutes: number, load: number, from = 0) {
  let state = g;
  const started: DisasterEvent[] = [];
  const warnings: number[] = [];
  for (let t = 0; t < minutes * 60; t += SYSTEM_TICK_SEC) {
    const r = advanceSystems(state, from + t * 1000, never, { branch: "kemang", load });
    state = r.state;
    started.push(...r.started);
    warnings.push(...r.warnings.map((w) => w.level));
  }
  return { state, started, warnings };
}

describe("kitchen fatigue", () => {
  it("never fills in a quiet kitchen, so an empty warung can't burn out", () => {
    for (const load of [0, 0.15, 0.4, 0.59]) {
      const r = run(game(), 60, load);
      expect(r.started).toEqual([]);
      expect(r.state.kitchenFatigue.kemang ?? 0).toBe(0);
    }
  });

  it("a flat-out kitchen burns out after 2.5 minutes, warning at 70 and 90 first", () => {
    const r = run(game(), 2.5 + SYSTEM_TICK_SEC / 60, 1);
    expect(r.warnings).toEqual([70, 90]);
    expect(r.started).toHaveLength(1);
    expect(r.started[0]?.type).toBe(DisasterType.STAFF_BURNOUT);
    expect(run(game(), 2.4, 1).started).toEqual([]);
  });

  it("fills at half speed at load 0.8 and drains when the rush is over", () => {
    expect(nextFatigue(0, 0.8, 60)).toBeCloseTo(FATIGUE.fillPerMin / 2);
    expect(nextFatigue(50, 0.2, 60)).toBeCloseTo(50 - FATIGUE.drainPerMin);
    expect(nextFatigue(50, 0.5, 60)).toBeCloseTo(50 - FATIGUE.drainPerMin / 2);
  });

  it("a staff room slows filling and speeds draining", () => {
    expect(nextFatigue(0, 1, 60, 2)).toBeLessThan(nextFatigue(0, 1, 60, 0));
    expect(nextFatigue(50, 0, 60, 2)).toBeLessThan(nextFatigue(50, 0, 60, 0));
  });

  it("a branch with no chefs never fills", () => {
    const r = run(game(0, { ...fullKitchen, chefs: 0 }), 10, 1);
    expect(r.started).toEqual([]);
  });

  it("when a burnout ends the meter drops to its after-burnout level", () => {
    const burnt = { ...game(), activeDisasters: [startBurnout("kemang", 0)], kitchenFatigue: { kemang: 100 } };
    const after = advanceSystems(burnt, BURNOUT.durationMs, never, { branch: "kemang", load: 0 }).state;
    expect(after.activeDisasters).toEqual([]);
    // the same tick then rests one tick's worth
    expect(after.kitchenFatigue.kemang).toBeCloseTo(FATIGUE.afterBurnout - (FATIGUE.drainPerMin * SYSTEM_TICK_SEC) / 60);
  });
});

describe("answering fatigue and burnout", () => {
  it("a rotating break is offered from 70% fatigue, ends a burnout, and slows the kitchen only by one resting chef", () => {
    expect(canRestBreak({ ...game(), kitchenFatigue: { kemang: 50 } }, "kemang", 0)).toBe(false);
    const tired = { ...game(), kitchenFatigue: { kemang: 75 } };
    expect(canRestBreak(tired, "kemang", 0)).toBe(true);

    const burnt = { ...game(), activeDisasters: [startBurnout("kemang", 0)], kitchenFatigue: { kemang: 100 } };
    const r = restBreak(burnt, "kemang", 1_000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.activeDisasters.map((e) => e.type)).toEqual([DisasterType.STAFF_BREAK]);
    expect(r.state.kitchenFatigue.kemang).toBe(100 - FATIGUE.breakRelief);
    expect(eventMods(r.state.activeDisasters, "kemang", 2_000).cookSpeed).toBeCloseTo(5 / 6);
    expect(eventMods(r.state.activeDisasters, "kemang", 1_000 + FATIGUE.breakMs).cookSpeed).toBe(1);
    expect(restBreak(r.state, "kemang", 2_000)).toMatchObject({ ok: false, reason: "onBreak" });
  });

  it("a lone chef's break halves cooking rather than stopping it", () => {
    expect(breakSpeed(1)).toBe(FATIGUE.breakSpeedFloor);
    expect(breakSpeed(4)).toBeCloseTo(0.75);
  });

  it("treating the team halves the time left once, for its price, and clears the meter when it ends", () => {
    const burnt = { ...game(), activeDisasters: [startBurnout("kemang", 0)], kitchenFatigue: { kemang: 100 } };
    const r = treatTeam(burnt, "kemang", 60_000, 50_000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.money).toBe(burnt.money - treatCost(50_000));
    expect(r.state.activeDisasters[0]?.endsAt).toBe(60_000 + 60_000);
    expect(treatTeam(r.state, "kemang", 61_000, 50_000)).toMatchObject({ ok: false, reason: "treated" });
    const ended = advanceSystems(r.state, 120_000, never, { branch: "kemang", load: 0 }).state;
    expect(ended.kitchenFatigue.kemang).toBe(0);
  });

  it("treating needs money and a burnout", () => {
    expect(treatTeam(game(), "kemang", 0, 50_000)).toMatchObject({ ok: false, reason: "notTired" });
    const broke = { ...game(), money: 0, activeDisasters: [startBurnout("kemang", 0)] };
    expect(treatTeam(broke, "kemang", 1, 50_000)).toMatchObject({ ok: false, reason: "noMoney" });
  });
});

describe("events and income", () => {
  it("burnout slows cooking in its own branch only, through the shared params", () => {
    const events = [startBurnout("kemang", 0)];
    expect(eventMods(events, "kemang", 10).cookSpeed).toBeCloseTo(BURNOUT.cookSpeedMult);
    expect(eventMods(events, "monas", 10).cookSpeed).toBe(1);
    const g = game();
    const calm = branchParams(fullKitchen, g.menu, "kemang", 1);
    const tired = branchParams(fullKitchen, g.menu, "kemang", 1, eventMods(events, "kemang", 10));
    expect(tired.cookSpeed).toBeCloseTo(calm.cookSpeed * BURNOUT.cookSpeedMult);
    expect(ratePerMin(fullKitchen, g.menu, "kemang", 1, eventMods(events, "kemang", 10))).toBeLessThanOrEqual(ratePerMin(fullKitchen, g.menu, "kemang", 1));
  });

  it("the live rate includes events; reward sizing and offline earnings do not", () => {
    const g = { ...game(0), activeDisasters: [startBurnout("kemang", 0)] };
    expect(totalIncomePerMin(g, 10)).toBeLessThanOrEqual(totalIncomePerMin(g));
    const away = { ...g, lastOnlineAt: 0 };
    const calm = { ...away, activeDisasters: [] };
    expect(computeOffline(away, 3_600_000).amount).toBe(computeOffline(calm, 3_600_000).amount);
  });

  it("changes nothing else: money, menu and stats come through untouched", () => {
    const before = { ...game(0), money: 123_456, customersServed: 77 };
    const after = advanceSystems(before, 0, never, { branch: "kemang", load: 1 }).state;
    expect(after.money).toBe(123_456);
    expect(after.menu).toBe(before.menu);
    expect(after.stats).toBe(before.stats);
  });
});
