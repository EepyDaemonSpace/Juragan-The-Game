/**
 * The game's slow systems, advanced as one state transition (design/gdd/gameplay-loop.md
 * §0.1 A–B): the store calls this every `SYSTEM_TICK_SEC` of simulated time and commits
 * the result once, so no update can overwrite another.
 */

import { BRANCHES, type BranchId } from "./data";
import { CLOCK, phaseAt } from "./calendar";
import {
  DisasterType,
  EVENT_COOLDOWN_MS,
  FATIGUE,
  cooldownKey,
  crossedWarning,
  isEventActive,
  nextFatigue,
  startBurnout,
  type DisasterEvent,
} from "./disasters";
import { branchParams, level, throughput } from "./economy";
import { rollMissionDay } from "./missions";
import { tickCrew } from "./staff";
import { branchMods, type GameState } from "./state";

/** Seconds of simulated time between system ticks (`SAT_TICK_SEC`, §12.6). */
export const SYSTEM_TICK_SEC = 5;

/** Kitchen load measured in the branch on screen over the last tick (busy chef time ÷ chef time). */
export interface LiveLoad {
  readonly branch: BranchId;
  readonly load: number;
}

export interface FatigueWarning {
  readonly branchId: BranchId;
  readonly level: number;
}

export interface SystemsResult {
  readonly state: GameState;
  /** Events that began on this tick, for the HUD to announce. */
  readonly started: readonly DisasterEvent[];
  /** Fatigue warnings crossed on this tick (§10.3.1). */
  readonly warnings: readonly FatigueWarning[];
}

/** Work load of a branch's kitchen and floor: served ÷ capacity at the current phase traffic (§10.3.1, §6.2). */
function analyticLoads(g: GameState, id: BranchId, now: number): { readonly chef: number; readonly waiter: number } {
  const b = g.branches[id];
  if (!b) return { chef: 0, waiter: 0 };
  const ev = branchMods(g, id, now);
  const p = branchParams(b, g.menu, id, 1, { ...ev, arrivals: ev.arrivals * CLOCK.traffic[phaseAt(g.worldMinutes)] });
  const t = throughput(p);
  return { chef: t.kitchen > 0 ? Math.min(1, t.served / t.kitchen) : 0, waiter: t.service > 0 ? Math.min(1, t.served / t.service) : 0 };
}

export function advanceSystems(s: GameState, now: number, _rand: () => number, live?: LiveLoad): SystemsResult {
  // a new Misi Harian set at local midnight (only when the date changed)
  let g = rollMissionDay(s, now);

  // ended events leave; a burnout leaves the meter low, other events start a cooldown
  const ended = g.activeDisasters.filter((e) => !isEventActive(e, now));
  if (ended.length > 0) {
    const cooldowns = { ...g.eventCooldownUntil };
    const fatigue = { ...g.kitchenFatigue };
    for (const e of ended) {
      if (e.type === DisasterType.STAFF_BURNOUT) fatigue[e.branchId] = e.treated ? 0 : FATIGUE.afterBurnout;
      else if (e.type !== DisasterType.STAFF_BREAK) cooldowns[cooldownKey(e.branchId, e.type)] = e.endsAt + EVENT_COOLDOWN_MS;
    }
    g = { ...g, activeDisasters: g.activeDisasters.filter((e) => isEventActive(e, now)), eventCooldownUntil: cooldowns, kitchenFatigue: fatigue };
  }

  // people tire with real work and rest the rest of the time (§6.2): the kitchen's load for chefs, the floor's for waiters
  for (const def of BRANCHES) {
    const b = g.branches[def.id];
    if (!b || b.chefs + b.waiters === 0) continue;
    const a = analyticLoads(g, def.id, now);
    const next = tickCrew(b, { chef: live && live.branch === def.id ? live.load : a.chef, waiter: a.waiter }, SYSTEM_TICK_SEC, level(b, "staffroom"));
    if (next !== b) g = { ...g, branches: { ...g.branches, [def.id]: next } };
  }

  // kitchen fatigue: fills only with real work; burnout when it is full (§10.3.1)
  const started: DisasterEvent[] = [];
  const warnings: FatigueWarning[] = [];
  const fatigue = { ...g.kitchenFatigue };
  let changed = false;
  for (const def of BRANCHES) {
    const b = g.branches[def.id];
    if (!b) continue;
    const burning = g.activeDisasters.some((e) => e.branchId === def.id && e.type === DisasterType.STAFF_BURNOUT);
    if (burning) continue; // the meter waits at full until the burnout ends
    const before = fatigue[def.id] ?? 0;
    const load = live && live.branch === def.id ? live.load : analyticLoads(g, def.id, now).chef;
    const after = b.chefs > 0 ? nextFatigue(before, load, SYSTEM_TICK_SEC, level(b, "staffroom")) : 0;
    if (after === before) continue;
    changed = true;
    fatigue[def.id] = after;
    const warn = crossedWarning(before, after);
    if (warn !== null && after < FATIGUE.max) warnings.push({ branchId: def.id, level: warn });
    if (after >= FATIGUE.max) started.push(startBurnout(def.id, now));
  }
  if (changed) g = { ...g, kitchenFatigue: fatigue };
  if (started.length > 0) {
    // a running break gives way to the burnout it couldn't prevent
    const startedIn = new Set(started.map((e) => e.branchId));
    g = { ...g, activeDisasters: [...g.activeDisasters.filter((e) => !startedIn.has(e.branchId)), ...started] };
  }

  // drop cooldowns that have passed so the save stays small
  const stale = Object.entries(g.eventCooldownUntil).filter(([, until]) => until <= now);
  if (stale.length > 0) {
    g = { ...g, eventCooldownUntil: Object.fromEntries(Object.entries(g.eventCooldownUntil).filter(([, until]) => until > now)) };
  }

  return { state: g, started, warnings };
}
