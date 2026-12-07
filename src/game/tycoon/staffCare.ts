/**
 * What the player can do about kitchen fatigue and burnout besides waiting or hiring
 * (design/gdd/gameplay-loop.md §10.3.1): a rotating break, and treating the team.
 */

import type { BranchId } from "./data";
import { DisasterType, FATIGUE, breakSpeed, isEventActive, treatCost, workingChefs, type DisasterEvent } from "./disasters";
import { fail, type ActionResult, type GameState } from "./state";

function activeOf(s: GameState, branchId: BranchId, type: DisasterType, now: number): DisasterEvent | undefined {
  return s.activeDisasters.find((e) => e.branchId === branchId && e.type === type && isEventActive(e, now));
}

/** True while a rotating break can start: tired enough or burnt out, and no break running. */
export function canRestBreak(s: GameState, branchId: BranchId, now: number): boolean {
  const b = s.branches[branchId];
  if (!b || workingChefs(b) === 0 || activeOf(s, branchId, DisasterType.STAFF_BREAK, now)) return false;
  return Boolean(activeOf(s, branchId, DisasterType.STAFF_BURNOUT, now)) || (s.kitchenFatigue[branchId] ?? 0) >= (FATIGUE.warnAt[0] ?? 70);
}

/**
 * One chef rests for `FATIGUE.breakMs`: the kitchen runs at `breakSpeed(chefs)` meanwhile,
 * fatigue drops by `breakRelief`, and a running burnout ends (the break replaces it).
 */
export function restBreak(s: GameState, branchId: BranchId, now: number): ActionResult {
  const b = s.branches[branchId];
  if (!b) return fail("noBranch");
  if (activeOf(s, branchId, DisasterType.STAFF_BREAK, now)) return fail("onBreak");
  if (!canRestBreak(s, branchId, now)) return fail("notTired");
  const brk: DisasterEvent = {
    type: DisasterType.STAFF_BREAK,
    branchId,
    triggeredAt: now,
    endsAt: now + FATIGUE.breakMs,
    cookSpeed: breakSpeed(workingChefs(b)),
  };
  const others = s.activeDisasters.filter((e) => !(e.branchId === branchId && e.type === DisasterType.STAFF_BURNOUT));
  const fatigue = Math.max(0, (s.kitchenFatigue[branchId] ?? 0) - FATIGUE.breakRelief);
  return { ok: true, state: { ...s, activeDisasters: [...others, brk], kitchenFatigue: { ...s.kitchenFatigue, [branchId]: fatigue } } };
}

/** Pays to lift the team's spirits: a running burnout's remaining time halves, once, and the meter clears when it ends. */
export function treatTeam(s: GameState, branchId: BranchId, now: number, incomePerMin: number): ActionResult {
  const burn = activeOf(s, branchId, DisasterType.STAFF_BURNOUT, now);
  if (!burn) return fail("notTired");
  if (burn.treated) return fail("treated");
  const cost = treatCost(incomePerMin);
  if (s.money < cost) return fail("noMoney");
  const halved: DisasterEvent = { ...burn, endsAt: now + Math.round((burn.endsAt - now) / 2), treated: true };
  return { ok: true, state: { ...s, money: s.money - cost, activeDisasters: s.activeDisasters.map((e) => (e === burn ? halved : e)) } };
}
