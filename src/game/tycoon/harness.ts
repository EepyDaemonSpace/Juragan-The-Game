/**
 * Economy harness (design/gdd/gameplay-loop.md §12.10, Tier 1a): a deterministic,
 * headless run of whole game days from a save, with a bot strategy spending the money.
 *
 * Each day is computed analytically, phase by phase (`ratePerMin` at the phase's
 * traffic, so seating and kitchen bottlenecks still apply), the same way background
 * branches earn. It leaves out rushes, tips, missions and the daily gift: it measures
 * the economy's own curve, not the bonuses on top of it.
 */
import { CLOCK, PHASES } from "./calendar";
import { BRANCHES, DISHES, FACILITIES, type BranchId } from "./data";
import { branchParams, missingToOpen, ratePerMin, throughput, type EventMods, type MissingCode } from "./economy";
import { cogsPerMin, dailyCosts, guestCosts } from "./ledger";
import { profitPoints } from "./progression";
import {
  buyFacility,
  buyNextLot,
  hire,
  addPoints,
  openBranch,
  payInstallment,
  reputationUp,
  upgradeDish,
  type ActionResult,
  type GameState,
} from "./state";

/** Real seconds of each open phase in one game day. */
const OPEN_GAME_MINUTES = PHASES.reduce((s, p) => s + (p.end - p.start), 0);
const PHASE_SEC = PHASES.map((p) => ({ traffic: CLOCK.traffic[p.id], sec: ((p.end - p.start) / OPEN_GAME_MINUTES) * CLOCK.dayLengthSec }));

/** Sums a per-minute rate over one full game day, each phase at its traffic. */
function overDay(perMin: (mods: EventMods) => number): number {
  return PHASE_SEC.reduce((sum, p) => sum + (perMin({ arrivals: p.traffic, cookSpeed: 1 }) / 60) * p.sec, 0);
}

/** What one branch takes in during one full game day, at today's prices. */
export function branchDayGross(s: GameState, id: BranchId): number {
  const b = s.branches[id];
  if (!b) return 0;
  return overDay((m) => ratePerMin(b, s.menu, id, 1, m));
}

/** One game day's result for the whole chain. */
export interface DayResult {
  readonly gross: number;
  /** What reaches cash: gross today, net once running costs exist (Tier 1b). */
  readonly kept: number;
}

/** A day's money model: the harness asks it what a state takes in and keeps per day. */
export type DayModel = (s: GameState) => DayResult;

/** Today's economy: every rupiah of gross sales goes to cash (§7.0). */
export const grossModel: DayModel = (s) => {
  const gross = BRANCHES.reduce((sum, def) => sum + branchDayGross(s, def.id), 0);
  return { gross, kept: gross };
};

type Bought = { readonly state: GameState };

const OPEN_STEP: Record<MissingCode, (s: GameState, id: BranchId) => ActionResult> = {
  kitchen: (s, id) => buyFacility(s, id, "kitchen"),
  dining: (s, id) => buyFacility(s, id, "dining"),
  chef: (s, id) => hire(s, id, "chef"),
  waiter: (s, id) => hire(s, id, "waiter"),
};

/** Buys what an owned branch still lacks to open, as the first goals guide a player to. */
function openOwned(s: GameState): GameState {
  let g = s;
  for (const def of BRANCHES) {
    for (;;) {
      const b = g.branches[def.id];
      const next = b ? missingToOpen(b)[0] : undefined;
      if (!next) break;
      const r = OPEN_STEP[next](g, def.id);
      if (!r.ok) break;
      g = r.state;
    }
  }
  return g;
}

/** With the books (ledger.ts, Tier 1b): gross − ingredients − wages, rent, utilities and cleaning. */
export const netModel: DayModel = (s) => {
  let gross = 0;
  let kept = 0;
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b) continue;
    const g = branchDayGross(s, def.id);
    const cogs = overDay((m) => cogsPerMin(b, s.menu, def.id, m));
    const guests = overDay((m) => throughput(branchParams(b, s.menu, def.id, 1, m)).served);
    const c = dailyCosts(b, def.id);
    const v = guestCosts(b, def.id, guests, 1);
    gross += g;
    kept += g - cogs - c.wages - c.rent - c.utilities - c.maintenance - v.overtime - v.utilities - v.cleaning;
  }
  return { gross, kept };
};

/** Everything a player could buy right now, as tried actions. */
function candidates(s: GameState): Bought[] {
  const out: ActionResult[] = [];
  for (const def of BRANCHES) {
    if (!s.branches[def.id]) {
      out.push(openBranch(s, def.id));
      continue;
    }
    for (const f of FACILITIES) out.push(buyFacility(s, def.id, f.id));
    out.push(buyNextLot(s, def.id), hire(s, def.id, "chef"), hire(s, def.id, "waiter"));
  }
  for (const d of DISHES) out.push(upgradeDish(s, d.id));
  // openBranch switches the active branch; keep the player where they were
  return out.flatMap((r) => (r.ok ? [{ ok: true as const, state: { ...r.state, activeBranch: s.activeBranch } }] : []));
}

/** A bot policy: given a state at the start of a day, what it buys. */
export type Strategy = (s: GameState, model: DayModel) => GameState;

/**
 * §12.10 strategy 2 ("rushes everything, no cost control"): buys the cheapest thing it
 * can afford, again and again, whether or not it pays back.
 */
export const buyCheapest: Strategy = (s) => {
  let g = openOwned(s);
  for (let i = 0; i < 200; i++) {
    const options = candidates(g);
    let best = options[0];
    if (!best) return g;
    for (const o of options) if (o.state.money > best.state.money) best = o;
    g = best.state;
  }
  return g;
};

/**
 * §12.10 strategy 6 ("one-branch optimiser"): buys whatever raises the kept money per
 * day the most per rupiah spent, while it pays back within `paybackDays`.
 */
export function bestPayback(paybackDays = 10): Strategy {
  return (s, model) => {
    let g = openOwned(s);
    for (let i = 0; i < 200; i++) {
      const base = model(g).kept;
      let best: GameState | null = null;
      let bestScore = 0;
      for (const o of candidates(g)) {
        const cost = g.money - o.state.money;
        const gain = model(o.state).kept - base;
        if (cost <= 0 || gain <= 0 || cost / gain > paybackDays) continue;
        const score = gain / cost;
        if (score > bestScore) {
          bestScore = score;
          best = o.state;
        }
      }
      if (!best) return g;
      g = best;
    }
    return g;
  };
}

/** One recorded day of a harness run. */
export interface HarnessDay {
  readonly day: number;
  readonly cash: number;
  /** Family loan still owed after the day (0 once repaid or with no loan). */
  readonly debt: number;
  readonly gross: number;
  readonly kept: number;
  readonly branches: number;
  readonly repLevel: number;
}

/**
 * Plays `days` game days from `start`: each day the strategy buys first, then the day
 * is earned and reputation levels (with their gifts) are claimed, as in play.
 */
export function runHarness(start: GameState, strategy: Strategy, days: number, model: DayModel = grossModel): HarnessDay[] {
  let g = start;
  const out: HarnessDay[] = [];
  for (let day = 1; day <= days; day++) {
    g = strategy(g, model);
    const r = model(g);
    // cash moves by what the day kept, losses included (earn() only adds); lifetime counts gross sales
    g = { ...g, money: g.money + Math.round(r.kept), lifetimeEarned: g.lifetimeEarned + Math.round(r.gross) };
    g = addPoints(g, profitPoints(r.kept)); // the Juragan level follows what the warung keeps (§8.2)
    if (day % 7 === 0) g = payInstallment(g).state; // day 7 is a Minggu: the loan installment (§7.3)
    for (let up = reputationUp(g); up; up = reputationUp(g)) g = up.state;
    out.push({ day, cash: g.money, debt: g.loan?.balance ?? 0, gross: r.gross, kept: r.kept, branches: Object.keys(g.branches).length, repLevel: g.repClaimed });
  }
  return out;
}
