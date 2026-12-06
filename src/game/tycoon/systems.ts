/**
 * The game's slow systems, advanced as one state transition (design/gdd/gameplay-loop.md
 * §0.1 A–B): the store calls this every `SYSTEM_TICK_SEC` of simulated time and commits
 * the result once, so no update can overwrite another.
 */

import { BRANCHES } from "./data";
import { EVENT_CHECK_MS, EVENT_COOLDOWN_MS, checkStaffBurnout, cooldownKey, isEventActive, type DisasterEvent } from "./disasters";
import { rollMissionDay } from "./missions";
import { updateBranchSatisfaction } from "./satisfaction";
import type { GameState } from "./state";

/** Seconds of simulated time between system ticks (`SAT_TICK_SEC`, §12.6). */
export const SYSTEM_TICK_SEC = 5;

/** Placeholder wait until the sim reports real waits (§13 Phase 0b, JUR-005). */
const ASSUMED_WAIT_SEC = 30;

export interface SystemsResult {
  readonly state: GameState;
  /** Events that began on this tick, for the HUD to announce. */
  readonly started: readonly DisasterEvent[];
}

export function advanceSystems(s: GameState, now: number, rand: () => number): SystemsResult {
  // a new Misi Harian set at local midnight (only when the date changed)
  let g = rollMissionDay(s, now);

  // satisfaction of the branch on screen (all branches with real metrics: Phase 0b)
  const here = g.branches[g.activeBranch];
  if (here) {
    const next = updateBranchSatisfaction(here, g.menu, ASSUMED_WAIT_SEC);
    if (Math.abs((here.satisfaction ?? 100) - next) > 1) {
      g = { ...g, branches: { ...g.branches, [g.activeBranch]: { ...here, satisfaction: next, satisfactionLastUpdated: now } } };
    }
  }

  // ended events leave, and start their cooldown
  const ended = g.activeDisasters.filter((e) => !isEventActive(e, now));
  if (ended.length > 0) {
    const cooldowns = { ...g.eventCooldownUntil };
    for (const e of ended) cooldowns[cooldownKey(e.branchId, e.type)] = e.endsAt + EVENT_COOLDOWN_MS;
    g = { ...g, activeDisasters: g.activeDisasters.filter((e) => isEventActive(e, now)), eventCooldownUntil: cooldowns };
  }

  // roll for new events once per interval, at most one active per branch
  const started: DisasterEvent[] = [];
  if (now >= g.nextEventCheckAt) {
    for (const def of BRANCHES) {
      const b = g.branches[def.id];
      if (!b || g.activeDisasters.some((e) => e.branchId === def.id)) continue;
      const e = checkStaffBurnout(b, def.id, now, rand);
      if (e && now >= (g.eventCooldownUntil[cooldownKey(def.id, e.type)] ?? 0)) started.push(e);
    }
    g = { ...g, activeDisasters: [...g.activeDisasters, ...started], nextEventCheckAt: now + EVENT_CHECK_MS };
  }

  // drop cooldowns that have passed so the save stays small
  const stale = Object.entries(g.eventCooldownUntil).filter(([, until]) => until <= now);
  if (stale.length > 0) {
    g = { ...g, eventCooldownUntil: Object.fromEntries(Object.entries(g.eventCooldownUntil).filter(([, until]) => until > now)) };
  }

  return { state: g, started };
}
