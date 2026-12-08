/**
 * Full-day estimates (gameplay-loop.md §3.6, §12.10): what a branch should take in, how
 * many guests it should serve and what it should keep over one game day, phase by phase
 * at each phase's traffic. The economy harness, the purchase previews and the day
 * statement's "estimate vs actual" all read the same numbers.
 */
import { CLOCK, PHASES } from "./calendar";
import { BRANCHES, type BranchId } from "./data";
import { branchParams, isOpen, ratePerMin, throughput, type BranchState, type EventMods, type MenuState } from "./economy";
import { cogsPerMin, dailyCosts, guestCosts } from "./ledger";
import { merchantTier, paymentFees, permitsPerDay, type MerchantTier } from "./costs";

/** What the estimates read (a GameState satisfies it). */
export interface Estimable {
  readonly branches: Readonly<Partial<Record<BranchId, BranchState>>>;
  readonly menu: MenuState;
}

/** Real seconds of each open phase in one game day. */
const OPEN_GAME_MINUTES = PHASES.reduce((s, p) => s + (p.end - p.start), 0);
const PHASE_SEC = PHASES.map((p) => ({ id: p.id, traffic: CLOCK.traffic[p.id], sec: ((p.end - p.start) / OPEN_GAME_MINUTES) * CLOCK.dayLengthSec }));

/** Sums a per-minute rate over one full game day, each phase at its traffic. */
export function overDay(perMin: (mods: EventMods) => number): number {
  // each phase at its traffic and its guest mix (§4, §5.1)
  return PHASE_SEC.reduce((sum, p) => sum + (perMin({ arrivals: p.traffic, cookSpeed: 1, phase: p.id }) / 60) * p.sec, 0);
}

/** What one branch takes in during one full game day, at today's prices. */
export function branchDayGross(s: Estimable, id: BranchId): number {
  const b = s.branches[id];
  if (!b) return 0;
  return overDay((m) => ratePerMin(b, s.menu, id, 1, m));
}

/** Guests one branch serves in a full game day. */
export function branchDayGuests(s: Estimable, id: BranchId): number {
  const b = s.branches[id];
  if (!b) return 0;
  return overDay((m) => throughput(branchParams(b, s.menu, id, 1, m)).served);
}

/** One game day's result. */
export interface DayResult {
  readonly gross: number;
  /** What reaches cash after ingredients and running costs. */
  readonly kept: number;
}

/**
 * One branch's full day, charged the way the ledger charges it: an open branch pays every
 * running cost, a branch closed for now its rent and upkeep, one not yet open nothing.
 */
export function branchDayNet(s: Estimable, id: BranchId, tier: MerchantTier = chainTier(s)): DayResult {
  const b = s.branches[id];
  if (!b) return { gross: 0, kept: 0 };
  const c = dailyCosts(b, id);
  if (b.paused) return { gross: 0, kept: -(c.rent + c.maintenance + permitsPerDay(tier)) };
  if (!isOpen(b)) return { gross: 0, kept: 0 };
  const gross = branchDayGross(s, id);
  const cogs = overDay((m) => cogsPerMin(b, s.menu, id, m));
  const v = guestCosts(b, id, branchDayGuests(s, id), 1);
  const fixed = c.wages + c.rent + c.utilities + c.maintenance + permitsPerDay(tier);
  return { gross, kept: gross - cogs - fixed - v.overtime - v.utilities - v.cleaning - paymentFees(gross, tier) };
}

/** The business's size from a full day's sales at every branch (§7 fees and permits). */
export function chainTier(s: Estimable): MerchantTier {
  return merchantTier(BRANCHES.reduce((sum, def) => sum + branchDayGross(s, def.id), 0));
}

/** The whole chain's full day (the harness's `netModel`). */
export function chainDayNet(s: Estimable): DayResult {
  let gross = 0;
  let kept = 0;
  const tier = chainTier(s);
  for (const def of BRANCHES) {
    const r = branchDayNet(s, def.id, tier);
    gross += r.gross;
    kept += r.kept;
  }
  return { gross, kept };
}
