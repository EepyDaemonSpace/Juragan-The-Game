/**
 * The warung's books (design/gdd/gameplay-loop.md §7 Rules, Tier 1b): every sale books
 * its ingredient cost (COGS), and when the warung closes at 02:00 the day's running
 * costs (wages, rent, utilities, cleaning) are charged and a day statement is kept.
 *
 * Interim cost model (§7 "Interim cost model"): until recipes and stock exist (Tier 2),
 * COGS is `ingredientShare` of the dish's menu price at its level, and every cost runs
 * at today's prices. Prices, facilities and rewards are retuned only after these costs
 * are measured (§7.1), with the economy harness (harness.ts).
 */
import { CLOCK, gameTime } from "./calendar";
import { BRANCHES, BRANCH_BY_ID, DISH_BY_ID, LOTS, dishWeight, type BranchId, type DishId, type StaffRole } from "./data";
import {
  branchParams,
  dishPrice,
  isOpen,
  offlineCapHours,
  offlineRateFactor,
  ratePerMin,
  throughput,
  unlockedDishes,
  type BranchState,
  type EventMods,
  type MenuState,
} from "./economy";

/** Tuning (§7 running-cost table). Rupiah per game day unless noted; × the location's `mult`. */
export const COSTS = {
  /** Share of a dish's menu price that is ingredients (§7 example uses 0.38). */
  ingredientShare: 0.38,
  wagePerDay: { chef: 60_000, waiter: 45_000 } as Readonly<Record<StaffRole, number>>,
  /** Rent per day for each lot held: lot 1, 2, 3, 4. */
  rentPerLot: [80_000, 130_000, 250_000, 500_000] as readonly number[],
  /** Electricity, water and LPG per facility level per day. */
  utilitiesPerLevel: 5_000,
  /** Cleaning supplies per guest served (not × location). */
  cleaningPerGuest: 300,
} as const;

/** One branch's takings so far today. */
export interface BranchTake {
  readonly gross: number;
  readonly cogs: number;
  readonly tips: number;
  readonly guests: number;
  /** Real seconds of open hours the branch was open and played today: running costs follow it. */
  readonly openSec: number;
}

/** The open day's books: takings per branch, settled when the warung closes. */
export interface Ledger {
  readonly day: number;
  readonly branches: Readonly<Partial<Record<BranchId, BranchTake>>>;
}

/** One branch's line in a day statement (§7 Terms). */
export interface BranchStatement extends BranchTake {
  readonly wages: number;
  readonly rent: number;
  readonly utilities: number;
  readonly cleaning: number;
  /** Laba bersih operasional: gross − COGS + tips − running costs. */
  readonly net: number;
}

export interface DayStatement {
  readonly day: number;
  readonly branches: Readonly<Partial<Record<BranchId, BranchStatement>>>;
  readonly net: number;
}

/** The state the books read and write (a GameState satisfies it). */
interface Books {
  readonly money: number;
  readonly worldMinutes: number;
  readonly branches: Readonly<Partial<Record<BranchId, BranchState>>>;
  readonly ledger: Ledger;
  readonly lastStatement: DayStatement | null;
}

const NO_TAKE: BranchTake = { gross: 0, cogs: 0, tips: 0, guests: 0, openSec: 0 };

export function emptyLedger(day: number): Ledger {
  return { day, branches: {} };
}

/** Ingredient cost of one serving of a dish at its recipe level. */
export function dishCost(id: DishId, lvl: number): number {
  return Math.round(COSTS.ingredientShare * dishPrice(DISH_BY_ID[id], lvl));
}

/** A branch's running costs for one game day, before cleaning (which follows guests). */
export function dailyCosts(b: BranchState, branch: BranchId): { wages: number; rent: number; utilities: number } {
  const mult = BRANCH_BY_ID[branch].mult;
  const wages = (b.chefs * COSTS.wagePerDay.chef + b.waiters * COSTS.wagePerDay.waiter) * mult;
  const rent = COSTS.rentPerLot.slice(0, Math.min(b.lots, LOTS.length)).reduce((s, r) => s + r, 0) * mult;
  const levels = Object.values(b.facilities).reduce<number>((s, l) => s + (l ?? 0), 0);
  return { wages: Math.round(wages), rent: Math.round(rent), utilities: Math.round(levels * COSTS.utilitiesPerLevel * mult) };
}

/** Ingredient cost per minute of a branch earning in the background, mirroring `ratePerMin`. */
export function cogsPerMin(b: BranchState, menu: MenuState, branch: BranchId, mods?: EventMods): number {
  const served = throughput(branchParams(b, menu, branch, 1, mods)).served;
  const dishes = unlockedDishes(menu);
  const weights = dishes.reduce((s, d) => s + dishWeight(branch, d), 0);
  if (served <= 0 || weights === 0) return 0;
  const avgCost = dishes.reduce((s, d) => s + dishCost(d, menu[d] ?? 0) * dishWeight(branch, d), 0) / weights;
  return served * avgCost;
}

/** Counts `realSec` of open play for every owned branch that is open (call before the clock moves). */
export function recordOpenTime<S extends Books>(s: S, realSec: number): S {
  if (realSec <= 0 || gameTime(s.worldMinutes).phase === "tutup") return s;
  let g = s;
  for (const def of BRANCHES) {
    const b = g.branches[def.id];
    if (b && isOpen(b)) g = recordTake(g, def.id, { openSec: realSec });
  }
  return g;
}

/**
 * Adds to a branch's takings for today (the statement's lines). Cash is moved by the
 * caller (`sell`, `earnTip` in state.ts). A branch the player doesn't own records nothing.
 */
export function recordTake<S extends Books>(s: S, branch: BranchId, add: Partial<BranchTake>): S {
  if (!s.branches[branch]) return s;
  const was = s.ledger.branches[branch] ?? NO_TAKE;
  const take: BranchTake = {
    gross: was.gross + (add.gross ?? 0),
    cogs: was.cogs + (add.cogs ?? 0),
    tips: was.tips + (add.tips ?? 0),
    guests: was.guests + (add.guests ?? 0),
    openSec: was.openSec + (add.openSec ?? 0),
  };
  return { ...s, ledger: { ...s.ledger, branches: { ...s.ledger.branches, [branch]: take } } };
}

/** True once the ledger's day has closed (02:00) or passed. */
export function dayClosed(s: Books): boolean {
  const t = gameTime(s.worldMinutes);
  return t.day > s.ledger.day || (t.day === s.ledger.day && t.phase === "tutup");
}

/**
 * One branch's statement for a day with these takings. Wages, rent and utilities are for
 * the share of the open day the branch was open and played, so a warung still being set
 * up, or a save loaded mid-day, pays only for the hours it ran.
 */
export function branchStatement(b: BranchState, branch: BranchId, take: BranchTake): BranchStatement {
  const share = Math.min(1, take.openSec / CLOCK.dayLengthSec);
  const c = dailyCosts(b, branch);
  const wages = Math.round(c.wages * share);
  const rent = Math.round(c.rent * share);
  const utilities = Math.round(c.utilities * share);
  const cleaning = Math.round(take.guests * COSTS.cleaningPerGuest);
  const net = take.gross - take.cogs + take.tips - wages - rent - utilities - cleaning;
  return { ...take, wages, rent, utilities, cleaning, net };
}

/**
 * Closes the ledger's day: charges every owned branch's running costs to cash (a branch
 * with no guests still pays wages and rent, §7 edge cases), keeps the statement, and opens
 * the next day's ledger. Cash may go below zero; recovery is Tier 1g.
 */
export function closeDay<S extends Books>(s: S): { state: S; statement: DayStatement } {
  const statement = openStatement(s);
  let costs = 0;
  for (const st of Object.values(statement.branches)) costs += st.wages + st.rent + st.utilities + st.cleaning;
  const state = { ...s, money: s.money - costs, ledger: emptyLedger(s.ledger.day + 1), lastStatement: statement };
  return { state, statement };
}

/** The open day's statement so far: takings and running costs to now. */
export function openStatement(s: Books): DayStatement {
  const branches: Partial<Record<BranchId, BranchStatement>> = {};
  let net = 0;
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b) continue;
    const st = branchStatement(b, def.id, s.ledger.branches[def.id] ?? NO_TAKE);
    branches[def.id] = st;
    net += st.net;
  }
  return { day: s.ledger.day, branches, net };
}

/** Sum of every branch's lines. */
export function statementTotal(st: DayStatement): BranchStatement {
  const sum = { gross: 0, cogs: 0, tips: 0, guests: 0, openSec: 0, wages: 0, rent: 0, utilities: 0, cleaning: 0, net: 0 };
  for (const b of Object.values(st.branches)) for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += b[k];
  return sum;
}

/** Running costs per real minute of open play for every owned branch (for the HUD's net rate). */
export function costsPerMin(s: Books, guestsPerMin: number): number {
  let perDay = 0;
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b) continue;
    const c = dailyCosts(b, def.id);
    perDay += c.wages + c.rent + c.utilities;
  }
  return (perDay / CLOCK.dayLengthSec) * 60 + guestsPerMin * COSTS.cleaningPerGuest;
}

/** One branch's result while the player was away (§7.6), after the offline efficiency. */
export interface OfflineBranch {
  /** Hours counted: time away, up to the branch's offline cap. */
  readonly hours: number;
  /** Offline efficiency (0.4, more with an office). */
  readonly efficiency: number;
  readonly gross: number;
  readonly cogs: number;
  /** Wages, rent, utilities and cleaning for the hours counted. */
  readonly costs: number;
  /** max(0, gross − cogs − costs): a losing branch earns nothing offline, never a debt. */
  readonly net: number;
}

/**
 * What an open branch makes while the game is closed (§7.6): its net result per minute at
 * normal traffic and no events (none run offline), × the offline efficiency, over the
 * time away up to its cap, clamped at zero. The efficiency scales the net, never gross alone.
 */
export function offlineBranch(b: BranchState, menu: MenuState, branch: BranchId, bonus: number, hoursAway: number): OfflineBranch {
  const hours = Math.min(Math.max(0, hoursAway), offlineCapHours(b));
  const efficiency = offlineRateFactor(b);
  const minutes = hours * 60 * efficiency;
  const served = throughput(branchParams(b, menu, branch, 1)).served;
  const c = dailyCosts(b, branch);
  const costsPerMinute = ((c.wages + c.rent + c.utilities) / CLOCK.dayLengthSec) * 60 + served * COSTS.cleaningPerGuest;
  const gross = ratePerMin(b, menu, branch, bonus) * minutes;
  const cogs = cogsPerMin(b, menu, branch) * minutes;
  const costs = costsPerMinute * minutes;
  return { hours, efficiency, gross, cogs, costs, net: Math.max(0, gross - cogs - costs) };
}
