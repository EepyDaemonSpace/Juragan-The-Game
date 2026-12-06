/**
 * Branch events (design/gdd/gameplay-loop.md §10.3). An event changes a branch's
 * conditions for a while, shows its fix, never runs offline, and can't repeat in
 * that branch until its cooldown has passed.
 *
 * Only events whose inputs the game tracks are live (§10.3, §13 Phase 0b): staff
 * burnout (staff count). Health inspections return with cleanliness (§6.3) and
 * market competition with weekly earnings.
 */

import type { BranchId } from "./data";
import type { BranchState, EventMods } from "./economy";

export enum DisasterType {
  STAFF_BURNOUT = "staff_burnout",
}

/** An event affecting one branch from `triggeredAt` until `endsAt` (ms). */
export interface DisasterEvent {
  readonly type: DisasterType;
  readonly branchId: BranchId;
  readonly triggeredAt: number;
  readonly endsAt: number;
}

/** Tuning (§12.6). */
export const EVENT_CHECK_MS = 60_000;
/** One in-game day (`DAY_LENGTH_SEC` = 600, §4) until the same event can return to a branch. */
export const EVENT_COOLDOWN_MS = 600_000;
export const BURNOUT = {
  /** Chance per staff member per check. */
  chancePerStaff: 0.005,
  durationMs: 180_000,
  cookSpeedMult: 0.8,
} as const;

export function isEventActive(e: DisasterEvent, now: number): boolean {
  return now < e.endsAt;
}

/** Overworked staff: the more people on shift, the likelier one burns out. */
export function checkStaffBurnout(branch: BranchState, branchId: BranchId, now: number, rand: () => number): DisasterEvent | null {
  const staff = branch.chefs + branch.waiters;
  if (staff === 0 || rand() >= BURNOUT.chancePerStaff * staff) return null;
  return { type: DisasterType.STAFF_BURNOUT, branchId, triggeredAt: now, endsAt: now + BURNOUT.durationMs };
}

/** Combined effect of a branch's active events; effects of the same kind multiply (§0.1 C). */
export function eventMods(events: readonly DisasterEvent[], branchId: BranchId, now: number): EventMods {
  let cookSpeed = 1;
  for (const e of events) {
    if (e.branchId !== branchId || !isEventActive(e, now)) continue;
    if (e.type === DisasterType.STAFF_BURNOUT) cookSpeed *= BURNOUT.cookSpeedMult;
  }
  return { arrivals: 1, cookSpeed };
}

export function cooldownKey(branchId: BranchId, type: DisasterType): string {
  return `${branchId}:${type}`;
}
