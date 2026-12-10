/**
 * Full-day estimates (gameplay-loop.md §3.6, §12.10): what a branch should take in, how
 * many guests it should serve and what it should keep over one game day, phase by phase
 * at each phase's traffic. The economy harness, the purchase previews and the day
 * statement's "estimate vs actual" all read the same numbers.
 */
import { CLOCK, PHASES } from "./calendar";
import { branchParams, electricityCost, isOpen, level, ratePerMin, throughput, type BranchState, type EventMods, type MenuState } from "./economy";
import { BRANCHES, BRANCH_BY_ID, type BranchId } from "./data";
import { cogsPerMin, dailyCosts, guestCosts } from "./ledger";
import { merchantTier, paymentFees, permitsPerDay, type MerchantTier } from "./costs";

/** What the estimates read (a GameState satisfies it). */
export interface Estimable {
  readonly branches: Readonly<Partial<Record<BranchId, BranchState>>>;
  readonly menu: MenuState;
}

/** Real seconds of each open phase in one game day. */
const OPEN_GAME_MINUTES = PHASES.reduce((s, p) => s + (p.end - p.start), 0);
const PHASE_SEC = PHASES.map((p) => ({
  id: p.id,
  traffic: CLOCK.traffic[p.id],
  sec: ((p.end - p.start) / OPEN_GAME_MINUTES) * CLOCK.dayLengthSec,
  isNight: p.id === "malam" || p.id === "larut",
}));
const NIGHT_MIN = PHASE_SEC.filter((p) => p.isNight).reduce((s, p) => s + p.sec, 0) / 60;

/** Sums a per-minute rate over one full game day, each phase at its traffic. */
export function overDay(perMin: (mods: EventMods, isNight: boolean) => number): number {
  // each phase at its traffic and its guest mix (§4, §5.1)
  return PHASE_SEC.reduce((sum, p) => sum + (perMin({ arrivals: p.traffic, cookSpeed: 1, phase: p.id }, p.isNight) / 60) * p.sec, 0);
}

/** What one branch takes in during one full game day, at today's prices. */
export function branchDayGross(s: Estimable, id: BranchId): number {
  const b = s.branches[id];
  if (!b) return 0;
  return overDay((m, isNight) => ratePerMin(b, s.menu, id, 1, m, isNight));
}

/** Guests one branch serves in a full game day. */
export function branchDayGuests(s: Estimable, id: BranchId): number {
  const b = s.branches[id];
  if (!b) return 0;
  return overDay((m, isNight) => throughput(branchParams(b, s.menu, id, 1, m, isNight)).served);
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
  const cogs = overDay((m, isNight) => cogsPerMin(b, s.menu, id, m, false, isNight));
  const v = guestCosts(b, id, branchDayGuests(s, id), 1);
  const electricity = Math.round(electricityCost(level(b, "interior"), level(b, "terrace"), BRANCH_BY_ID[id].mult, true) * NIGHT_MIN);
  const fixed = c.wages + c.rent + c.utilities + c.maintenance + electricity + permitsPerDay(tier);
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
