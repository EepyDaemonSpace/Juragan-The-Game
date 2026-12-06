/**
 * Branch events (design/gdd/gameplay-loop.md §10.3). An event changes a branch's
 * conditions for a while, shows its fix, never runs offline, and can't repeat in
 * that branch until its cooldown has passed.
 *
 * Staff burnout (§10.3.1) comes from a kitchen fatigue meter that fills only while the
 * cooks are actually busy, never from a random roll, and the player can answer it with
 * a rotating break or by treating the team. Health inspections return with cleanliness
 * (§6.3) and market competition with weekly earnings.
 */

import type { BranchId } from "./data";
import type { BranchState, EventMods } from "./economy";

export enum DisasterType {
  STAFF_BURNOUT = "staff_burnout",
  /** A rotating break: one chef rests for a moment (§10.3.1). */
  STAFF_BREAK = "staff_break",
}

/** An event affecting one branch from `triggeredAt` until `endsAt` (ms). */
export interface DisasterEvent {
  readonly type: DisasterType;
  readonly branchId: BranchId;
  readonly triggeredAt: number;
  readonly endsAt: number;
  /** Cooking speed while it runs (a break's resting-chef share); defaults by type. */
  readonly cookSpeed?: number;
  /** Burnout only: the team was treated (time halved, fatigue clears fully when it ends). */
  readonly treated?: boolean;
}

/** Tuning (§12.6). */
/** One in-game day (`DAY_LENGTH_SEC` = 600, §4) until the same event can return to a branch. */
export const EVENT_COOLDOWN_MS = 600_000;
export const BURNOUT = {
  durationMs: 180_000,
  cookSpeedMult: 0.8,
} as const;

/** The kitchen fatigue meter (§10.3.1). */
export const FATIGUE = {
  max: 100,
  /** Points a minute at full kitchen load, and the load where filling starts. */
  fillPerMin: 40,
  loadStart: 0.6,
  /** Points a minute drained below `loadRest` (half that between rest and start). */
  drainPerMin: 20,
  loadRest: 0.4,
  /** Warnings shown at these levels. */
  warnAt: [70, 90] as readonly number[],
  /** Where the meter lands when a burnout ends (0 if the team was treated). */
  afterBurnout: 30,
  /** Staff room: slower filling and faster draining per level. */
  staffRoomFill: 0.15,
  staffRoomDrain: 0.25,
  /** Rotating break: length, fatigue relief, slowest kitchen it allows. */
  breakMs: 30_000,
  breakRelief: 40,
  breakSpeedFloor: 0.5,
  /** Treat the team: minutes of the branch's income it costs, with a floor. */
  treatMinutes: 1,
  treatFloor: 5_000,
} as const;

export function isEventActive(e: DisasterEvent, now: number): boolean {
  return now < e.endsAt;
}

/**
 * The meter after `dtSec` of play at kitchen `load` (0–1: share of the cooks' time spent
 * cooking). An idle or quiet kitchen only drains, so a warung without guests can't burn out.
 */
export function nextFatigue(meter: number, load: number, dtSec: number, staffRoomLevel = 0): number {
  const min = dtSec / 60;
  let m = meter;
  if (load >= FATIGUE.loadStart) {
    const share = Math.min(1, (load - FATIGUE.loadStart) / (1 - FATIGUE.loadStart));
    m += FATIGUE.fillPerMin * share * Math.max(0, 1 - FATIGUE.staffRoomFill * staffRoomLevel) * min;
  } else {
    const drain = FATIGUE.drainPerMin * (1 + FATIGUE.staffRoomDrain * staffRoomLevel) * min;
    m -= load < FATIGUE.loadRest ? drain : drain / 2;
  }
  return Math.min(FATIGUE.max, Math.max(0, m));
}

/** The warning level the meter just crossed upwards, if any. */
export function crossedWarning(before: number, after: number): number | null {
  for (const w of [...FATIGUE.warnAt].reverse()) if (before < w && after >= w) return w;
  return null;
}

export function startBurnout(branchId: BranchId, now: number): DisasterEvent {
  return { type: DisasterType.STAFF_BURNOUT, branchId, triggeredAt: now, endsAt: now + BURNOUT.durationMs };
}

/** Cooking speed while one of `chefs` rests. */
export function breakSpeed(chefs: number): number {
  return Math.max(FATIGUE.breakSpeedFloor, chefs > 1 ? (chefs - 1) / chefs : 0);
}

export function treatCost(incomePerMin: number): number {
  return Math.max(FATIGUE.treatFloor, Math.round(incomePerMin * FATIGUE.treatMinutes));
}

/** Combined effect of a branch's active events; effects of the same kind multiply (§0.1 C). */
export function eventMods(events: readonly DisasterEvent[], branchId: BranchId, now: number): EventMods {
  let cookSpeed = 1;
  for (const e of events) {
    if (e.branchId !== branchId || !isEventActive(e, now)) continue;
    if (e.type === DisasterType.STAFF_BURNOUT) cookSpeed *= e.cookSpeed ?? BURNOUT.cookSpeedMult;
    else if (e.type === DisasterType.STAFF_BREAK) cookSpeed *= e.cookSpeed ?? FATIGUE.breakSpeedFloor;
  }
  return { arrivals: 1, cookSpeed };
}

export function cooldownKey(branchId: BranchId, type: DisasterType): string {
  return `${branchId}:${type}`;
}

/** Chefs actually working in a branch (one per stove level). */
export function workingChefs(b: BranchState): number {
  return Math.min(b.chefs, b.facilities.kitchen ?? 0);
}
