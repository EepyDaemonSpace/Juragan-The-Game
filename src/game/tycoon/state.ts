/**
 * Tycoon game state + pure actions. Every action returns a new state or a
 * reason code it could not be done; the Zustand store just wraps these and
 * the HUD translates reason codes for the player.
 */

import {
  BRANCHES,
  BRANCH_BY_ID,
  CITIES,
  cityReleased,
  DISH_BY_ID,
  DISH_MAX_LEVEL,
  FACILITY_BY_ID,
  LOTS,
  STARTING_MONEY,
  type BranchId,
  type CityId,
  type DishId,
  type FacilityId,
  type LotNumber,
  type StaffRole,
} from "./data";
import {
  dishUpgradeCost,
  emptyBranch,
  facilityCost,
  hireCost,
  level,
  lotCost,
  isOpen,
  ratePerMin,
  branchParams,
  throughput,
  staffCap,
  type MenuState,
} from "./economy";
import type { BranchState, PriceTier } from "./economy";
import { GOALS } from "./goals";
import { offlineMult } from "./shop";
import { checkName, isGender, type Profile } from "./profile";
import { chainDayNet } from "./estimate";
import { NO_DAILY, claimDailyGift, eraFor, profitPoints, repLevel, type DailyState, type Era } from "./progression";
import { recordTip } from "./statistics";
import { eventMods, type DisasterEvent } from "./disasters";
import { addReviews } from "./rating";
import { CLOCK, advanceClock, emptyDayStats, gameTime, type DayStats } from "./calendar";
import { branchCostsPerMin, closeDay, cogsPerMin, dailyCosts, dayClosed, emptyLedger, offlineBranch, recordOpenTime, recordTake, type DayStatement, type Ledger, type OfflineBranch } from "./ledger";
import type { SpotIssue } from "./layout";
import type { Signature } from "./designCatalog";
import type { MissionDay } from "./missions";

export interface GameStatistics {
  /** Total tips collected (money from tip bubbles). */
  readonly tipsCollected: number;
  /** Total play time in seconds. */
  readonly playTimeSeconds: number;
  /** Best-selling dish ID and count. */
  readonly bestSeller: { readonly dish: DishId; readonly count: number } | null;
  /** Sales per dish ID (for tracking best seller). */
  readonly dishSales: Readonly<Partial<Record<DishId, number>>>;
  /** Orders per hour (0-23) for busiest hour tracking. */
  readonly ordersByHour: readonly number[];
  /** Fastest order completion time in seconds. */
  readonly fastestOrderSec: number | null;
  /** Number of dishes at 5 stars. */
  readonly dishesMastered: number;
}

export interface GameState {
  readonly money: number;
  readonly lifetimeEarned: number;
  readonly customersServed: number;
  readonly activeBranch: BranchId;
  readonly branches: Readonly<Partial<Record<BranchId, BranchState>>>;
  readonly menu: MenuState;
  readonly claimedGoals: readonly string[];
  readonly lastOnlineAt: number;
  /** Highest reputation level already celebrated (its gift paid). */
  readonly repClaimed: number;
  /** The daily gift calendar. */
  readonly daily: DailyState;
  /** One-time shop items the player owns (shop.ts). */
  readonly iapOwned: readonly string[];
  /** Looks the player has bought, as "kind:id" (designCatalog.ts styleKey); usable in every branch. */
  readonly styles: readonly string[];
  /** Saved signature looks the player can apply and share. */
  readonly signatures: readonly Signature[];
  /** Warung name and gender, set on first play; null until then. */
  readonly profile: Profile | null;
  /** Player statistics for dashboard. */
  readonly stats: GameStatistics;
  /** Session start timestamp for speed leaderboard calculation. */
  readonly sessionStartedAt: number;
  /** Events running in branches now (disasters.ts); ended ones are removed. */
  readonly activeDisasters: readonly DisasterEvent[];
  /** When each "branch:type" event may return (cooldownKey, ms). */
  readonly eventCooldownUntil: Readonly<Record<string, number>>;
  /** When branches next roll for events (ms). */
  readonly nextEventCheckAt: number;
  /** Today's Misi Harian (missions.ts); null until the first systems tick makes a set. */
  readonly missions: MissionDay | null;
  /** The chain's game clock: minutes since 00:00 on day 1 (calendar.ts, gameplay-loop.md §4.6). */
  readonly worldMinutes: number;
  /** The current game day's counters for the day summary. */
  readonly dayStats: DayStats;
  /** Kitchen fatigue 0–100 per branch; burnout when full (disasters.ts, §10.3.1). */
  readonly kitchenFatigue: Readonly<Partial<Record<BranchId, number>>>;
  /** Play time (s) when reputation level 10 was first reached, for the speed board; null until then (JUR-022). */
  readonly level10PlaySec: number | null;
  /** The open day's takings per branch, settled at 02:00 (ledger.ts, §7). */
  readonly ledger: Ledger;
  /** The last closed day's statement; null before the first close. */
  readonly lastStatement: DayStatement | null;
  /** Juragan points (§8.2): 1 per Rp1,000 of net profit, plus missions; they set the Juragan level. */
  readonly juraganPoints: number;
  /** The family loan (§7.3); null when there is none (older saves) or it is repaid. */
  readonly loan: Loan | null;
  /** Mode Pemulihan (§7.2): set when cash is below zero at a day's close; null otherwise. */
  readonly recovery: Recovery | null;
}

/** A recovery episode (§7.2). Purchases are locked until cash covers a day of fixed costs again. */
export interface Recovery {
  /** The game day it began. */
  readonly since: number;
  /** The one rescue loan an episode allows has been taken. */
  readonly rescueUsed: boolean;
}

/** Tuning (§7.2). */
export const RECOVERY = {
  /** Cash under this many days of fixed costs shows the low-cash warning. */
  reserveWarnDays: 2,
  /** Recovery ends once cash covers this many days of fixed costs. */
  exitDays: 1,
} as const;

/** Every branch's fixed running costs for one game day: open branches in full, closed-for-now ones their rent and upkeep. */
export function fixedCostsPerDay(s: GameState): number {
  let fixed = 0;
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b) continue;
    const c = dailyCosts(b, def.id);
    if (b.paused) fixed += c.rent + c.maintenance;
    else if (isOpen(b)) fixed += c.wages + c.rent + c.utilities + c.maintenance;
  }
  return fixed;
}

/**
 * Enters recovery when a day closes with cash below zero (`settling`), and leaves it as soon as
 * cash covers a day of fixed costs. A save is never deleted; nothing is taken away.
 */
export function updateRecovery(s: GameState, day: number, settling: boolean): GameState {
  if (s.recovery) return s.money >= RECOVERY.exitDays * fixedCostsPerDay(s) ? { ...s, recovery: null } : s;
  return settling && s.money < 0 ? { ...s, recovery: { since: day, rescueUsed: false } } : s;
}

/** A loan with a weekly installment (§7.3). Installments are cash flow, never an expense. */
export interface Loan {
  /** What is still owed. */
  readonly balance: number;
  /** Paid at the close of each Minggu (the night into Senin). */
  readonly installment: number;
  /** Installments that can still be put off a week when cash is short (no fee). */
  readonly delaysLeft: number;
}

/** The family loan a new game starts with (§7.1, §7.3): Rp12m, interest-free, Rp600k a week for 20 weeks. */
export const FAMILY_LOAN: Loan = { balance: 12_000_000, installment: 600_000, delaysLeft: 2 };

/** What happened to the loan when a week closed. */
export type LoanEvent = { readonly kind: "paid" | "delayed" | "repaid"; readonly amount: number };

/** Pays (or, when short and allowed, puts off) the week's installment. */
export function payInstallment(s: GameState): { state: GameState; event: LoanEvent | null } {
  const loan = s.loan;
  if (!loan) return { state: s, event: null };
  const due = Math.min(loan.installment, loan.balance);
  if (s.money < due && loan.delaysLeft > 0) return { state: { ...s, loan: { ...loan, delaysLeft: loan.delaysLeft - 1 } }, event: { kind: "delayed", amount: due } };
  // short with no delays left: it is paid anyway and cash can dip below zero (recovery, §7.2)
  const balance = loan.balance - due;
  return { state: { ...s, money: s.money - due, loan: balance > 0 ? { ...loan, balance } : null }, event: { kind: balance > 0 ? "paid" : "repaid", amount: due } };
}

/** Repays the whole loan early, if the cash covers it (§7.3: early repayment is allowed). */
export function repayLoan(s: GameState): ActionResult {
  if (!s.loan) return fail("noLoan");
  if (s.money < s.loan.balance) return fail("noMoney");
  return { ok: true, state: { ...s, money: s.money - s.loan.balance, loan: null } };
}

/**
 * Cash to keep for running the warung (§7.1 working capital): two days of every branch's
 * fixed costs plus the next loan installment. Spending below it is allowed, with a warning.
 */
export function workingReserve(s: GameState): number {
  return RECOVERY.reserveWarnDays * fixedCostsPerDay(s) + (s.loan ? Math.min(s.loan.installment, s.loan.balance) : 0);
}

export type ReasonCode =
  | "noBranch"
  | "needLot"
  | "maxLevel"
  | "noMoney"
  | "allLand"
  | "needStove"
  | "staffFull"
  | "mastered"
  | "alreadyOpen"
  | "cityLocked"
  | "comingSoon"
  | "unknownGoal"
  | "claimed"
  | "notDone"
  | "dailyTaken"
  | "nameShort"
  | "nameLong"
  | "noGender"
  | "repLow"
  | "styleLocked"
  | "badSpot"
  | "noItem"
  | "rerollUsed"
  | "notTired"
  | "lastStaff"
  | "noLoan"
  | "recovery"
  | "notInRecovery"
  | "rescueUsed"
  | "keepOne"
  | "onBreak"
  | "treated";

export interface Failure {
  readonly ok: false;
  readonly reason: ReasonCode;
  readonly lot?: LotNumber;
  readonly city?: CityId;
  /** For "badSpot": why the spot was refused. */
  readonly spot?: SpotIssue;
  /** For "repLow": the reputation level needed. */
  readonly rep?: number;
}

export type ActionResult = { readonly ok: true; readonly state: GameState } | Failure;

export const START_BRANCH: BranchId = "kemang";
/** The level the speed board times (§12.7). */
export const SPEED_BOARD_LEVEL = 10;

/**
 * The tiny rented stall a new game starts with (§7.1): one stove, a few seats, and the owner
 * at the stove as the first cook. Hiring a helper opens the doors.
 */
export function startingStall(): BranchState {
  return { lots: 1, facilities: { kitchen: 1, dining: 2 }, chefs: 1, waiters: 0 };
}

export function initialState(now: number = Date.now()): GameState {
  return {
    money: STARTING_MONEY,
    lifetimeEarned: 0,
    customersServed: 0,
    activeBranch: START_BRANCH,
    branches: { [START_BRANCH]: startingStall() },
    menu: { es_teh: 1, nasi_goreng: 1 },
    claimedGoals: [],
    lastOnlineAt: now,
    repClaimed: 1,
    daily: NO_DAILY,
    iapOwned: [],
    styles: [],
    signatures: [],
    profile: null,
    stats: {
      tipsCollected: 0,
      playTimeSeconds: 0,
      bestSeller: null,
      dishSales: {},
      ordersByHour: Array(24).fill(0),
      fastestOrderSec: null,
      dishesMastered: 0,
    },
    sessionStartedAt: now,
    activeDisasters: [],
    eventCooldownUntil: {},
    nextEventCheckAt: now,
    missions: null,
    worldMinutes: CLOCK.startMinutes,
    dayStats: emptyDayStats(1),
    kitchenFatigue: {},
    level10PlaySec: null,
    ledger: emptyLedger(1),
    lastStatement: null,
    juraganPoints: 0,
    loan: FAMILY_LOAN,
    recovery: null,
  };
}

export function fail(reason: ReasonCode, extra: { lot?: LotNumber; city?: CityId; spot?: SpotIssue; rep?: number } = {}): Failure {
  return { ok: false, reason, ...extra };
}

function getBranch(s: GameState, id: BranchId): BranchState | undefined {
  return s.branches[id];
}

function withBranch(s: GameState, id: BranchId, b: BranchState, cost: number): GameState {
  return { ...s, money: s.money - cost, branches: { ...s.branches, [id]: b } };
}

export function buyFacility(s: GameState, branchId: BranchId, id: FacilityId): ActionResult {
  // Mode Pemulihan locks spending until cash recovers (§7.2)
  if (s.recovery) return fail("recovery");
  const b = getBranch(s, branchId);
  if (!b) return fail("noBranch");
  const def = FACILITY_BY_ID[id];
  if (b.lots < def.lot) return fail("needLot", { lot: def.lot });
  const lvl = level(b, id);
  if (lvl >= def.maxLevel) return fail("maxLevel");
  const cost = facilityCost(id, lvl, branchId);
  if (s.money < cost) return fail("noMoney");
  const next: BranchState = { ...b, facilities: { ...b.facilities, [id]: lvl + 1 } };
  return { ok: true, state: withBranch(s, branchId, next, cost) };
}

export function buyNextLot(s: GameState, branchId: BranchId): ActionResult {
  // Mode Pemulihan locks spending until cash recovers (§7.2)
  if (s.recovery) return fail("recovery");
  const b = getBranch(s, branchId);
  if (!b) return fail("noBranch");
  if (b.lots >= LOTS.length) return fail("allLand");
  const lot = (b.lots + 1) as LotNumber;
  const cost = lotCost(lot, branchId);
  if (s.money < cost) return fail("noMoney");
  return { ok: true, state: withBranch(s, branchId, { ...b, lots: lot }, cost) };
}

export function hire(s: GameState, branchId: BranchId, role: StaffRole): ActionResult {
  // Mode Pemulihan locks spending until cash recovers (§7.2)
  if (s.recovery) return fail("recovery");
  const b = getBranch(s, branchId);
  if (!b) return fail("noBranch");
  const count = role === "chef" ? b.chefs : b.waiters;
  if (count >= staffCap(role, b)) return fail(role === "chef" ? "needStove" : "staffFull");
  const cost = hireCost(role, count, branchId);
  if (s.money < cost) return fail("noMoney");
  const next: BranchState =
    role === "chef" ? { ...b, chefs: b.chefs + 1 } : { ...b, waiters: b.waiters + 1 };
  return { ok: true, state: withBranch(s, branchId, next, cost) };
}

/**
 * Lets one staff member of a role go (no refund): wages are a daily cost now, so an
 * overstaffed warung can cut back. A branch keeps at least one of each, so it stays open.
 */
export function dismiss(s: GameState, branchId: BranchId, role: StaffRole): ActionResult {
  const b = getBranch(s, branchId);
  if (!b) return fail("noBranch");
  const count = role === "chef" ? b.chefs : b.waiters;
  if (count <= 1) return fail("lastStaff");
  const next: BranchState = role === "chef" ? { ...b, chefs: b.chefs - 1 } : { ...b, waiters: b.waiters - 1 };
  return { ok: true, state: withBranch(s, branchId, next, 0) };
}

/**
 * Sets a dish's price tier at a branch (§5.4): free, any time, recovery included (it is a
 * price, not a purchase). Only for a dish on the menu.
 */
export function setPriceTier(s: GameState, branchId: BranchId, dish: DishId, tier: PriceTier): ActionResult {
  const b = getBranch(s, branchId);
  if (!b) return fail("noBranch");
  if ((s.menu[dish] ?? 0) <= 0) return fail("noItem");
  const tiers: Partial<Record<DishId, PriceTier>> = { ...b.priceTiers, [dish]: tier };
  if (tier === "normal") delete tiers[dish];
  const { priceTiers: _old, ...rest } = b;
  const next: BranchState = Object.keys(tiers).length > 0 ? { ...rest, priceTiers: tiers } : rest;
  return { ok: true, state: withBranch(s, branchId, next, 0) };
}

export function upgradeDish(s: GameState, id: DishId): ActionResult {
  // Mode Pemulihan locks spending until cash recovers (§7.2)
  if (s.recovery) return fail("recovery");
  const def = DISH_BY_ID[id];
  const lvl = s.menu[id] ?? 0;
  if (lvl >= DISH_MAX_LEVEL) return fail("mastered");
  const cost = dishUpgradeCost(def, lvl);
  if (s.money < cost) return fail("noMoney");
  return {
    ok: true,
    state: { ...s, money: s.money - cost, menu: { ...s.menu, [id]: lvl + 1 } },
  };
}

export function branchCount(s: GameState, city?: CityId): number {
  return BRANCHES.filter((b) => s.branches[b.id] && (!city || b.city === city)).length;
}

/** A city opens once you run enough branches in the city before it (and it has been released). */
export function cityUnlocked(s: GameState, city: CityId): boolean {
  if (!cityReleased(city)) return false;
  const idx = CITIES.findIndex((c) => c.id === city);
  const def = CITIES[idx];
  const prev = CITIES[idx - 1];
  if (!def || !prev) return true;
  return branchCount(s, prev.id) >= def.unlockBranches;
}

export function openBranch(s: GameState, id: BranchId): ActionResult {
  // Mode Pemulihan locks spending until cash recovers (§7.2)
  if (s.recovery) return fail("recovery");
  if (s.branches[id]) return fail("alreadyOpen");
  const def = BRANCH_BY_ID[id];
  if (!cityReleased(def.city)) return fail("comingSoon");
  if (!cityUnlocked(s, def.city)) {
    const idx = CITIES.findIndex((c) => c.id === def.city);
    const prev = CITIES[idx - 1];
    return fail("cityLocked", prev ? { city: prev.id } : {});
  }
  if (s.money < def.openCost) return fail("noMoney");
  return {
    ok: true,
    state: {
      ...s,
      money: s.money - def.openCost,
      branches: { ...s.branches, [id]: emptyBranch() },
      activeBranch: id,
    },
  };
}

/**
 * Travel to any location on the map. You don't need a branch there (or even an
 * unlocked city) to look around; building still requires opening a branch.
 * Cities that are still "coming soon" can't be visited yet.
 */
export function switchBranch(s: GameState, id: BranchId): ActionResult {
  const def = BRANCH_BY_ID[id];
  if (!def) return fail("noBranch");
  if (!cityReleased(def.city)) return fail("comingSoon");
  return { ok: true, state: { ...s, activeBranch: id } };
}

/** True while looking around a location where you don't own a branch. */
export function isVisiting(s: GameState): boolean {
  return !s.branches[s.activeBranch];
}

/** An owned branch to return to from a visit (preferring `preferred`). */
export function homeBranch(s: GameState, preferred?: BranchId): BranchId {
  const reachable = (id: BranchId): boolean => Boolean(s.branches[id]) && cityReleased(BRANCH_BY_ID[id].city);
  if (preferred && reachable(preferred)) return preferred;
  return BRANCHES.find((b) => reachable(b.id))?.id ?? START_BRANCH;
}

export function earn(s: GameState, amount: number, guests: number): GameState {
  if (amount <= 0 && guests <= 0) return s;
  return {
    ...s,
    money: s.money + amount,
    lifetimeEarned: s.lifetimeEarned + Math.max(0, amount),
    customersServed: s.customersServed + guests,
  };
}

/**
 * Guests paid `gross` for food whose ingredients cost `cogs`: cash keeps the difference
 * (§7 accounting flow), lifetime sales and guests count the gross, and the day's
 * takings record both for the statement.
 */
export function sell(s: GameState, branch: BranchId, gross: number, cogs: number, guests: number): GameState {
  const g = earn(s, gross, guests);
  return recordTake({ ...g, money: g.money - cogs }, branch, { gross, cogs, guests });
}

/** Advances the game clock by `realSec` of play; a new day (06:00) starts fresh day counters, and 02:00 closes the books. */
export function tickClock(s: GameState, realSec: number): GameState {
  if (realSec <= 0) return s;
  const worldMinutes = advanceClock(s.worldMinutes, realSec);
  const day = gameTime(worldMinutes).day;
  let g: GameState = { ...recordOpenTime(s, realSec), worldMinutes, dayStats: day !== s.dayStats.day ? emptyDayStats(day) : s.dayStats };
  // the warung closes at 02:00: settle the day's books (a long catch-up can pass more than one close)
  for (let i = 0; i < 7 && dayClosed(g); i++) {
    // the full-day estimate for this setup, kept beside the actual result (§3.6)
    const estimate = Math.round(chainDayNet(g).kept);
    const closed = closeDay(g);
    g = addPoints({ ...closed.state, lastStatement: { ...closed.statement, estimate } }, profitPoints(closed.statement.net));
    // the night after Minggu, the week's loan installment falls due (§7.3)
    if ((closed.statement.day - 1) % 7 === 6) g = payInstallment(g).state;
    // cash below zero after the close: Mode Pemulihan (§7.2)
    g = updateRecovery(g, closed.statement.day, true);
  }
  return g;
}

/** Adds to today's counters (served and earned from play, walk-outs). */
export function addDayStats(s: GameState, add: { served?: number; earned?: number; walkouts?: number; satisfactionSum?: number; waitTimeSum?: number }): GameState {
  const d = s.dayStats;
  return {
    ...s,
    dayStats: {
      ...d,
      served: d.served + (add.served ?? 0),
      earned: d.earned + (add.earned ?? 0),
      walkouts: d.walkouts + (add.walkouts ?? 0),
      satisfactionSum: d.satisfactionSum + (add.satisfactionSum ?? 0),
      waitTimeSum: d.waitTimeSum + (add.waitTimeSum ?? 0),
    },
  };
}

/** New guest reviews for a branch (rating.ts); a branch the player doesn't own keeps none. */
export function recordReviews(s: GameState, branchId: BranchId, stars: readonly number[]): GameState {
  const b = s.branches[branchId];
  if (!b || stars.length === 0) return s;
  return { ...s, branches: { ...s.branches, [branchId]: { ...b, reviews: addReviews(b.reviews, stars) } } };
}

/** Earn money from a tip bubble (also records to statistics). */
export function earnTip(s: GameState, amount: number, branch: BranchId = s.activeBranch): GameState {
  return recordTake(recordTip(earn(s, amount, 0), amount), branch, { tips: amount });
}

export function claimGoal(s: GameState, goalId: string): ActionResult {
  const goal = GOALS.find((g) => g.id === goalId);
  if (!goal) return fail("unknownGoal");
  if (s.claimedGoals.includes(goalId)) return fail("claimed");
  if (!goal.done(s)) return fail("notDone");
  return {
    ok: true,
    state: earn({ ...s, claimedGoals: [...s.claimedGoals, goalId] }, goal.reward, 0),
  };
}

/** What the chain made while the player was away (§7.6, T1c). */
export interface OfflineResult {
  /** Cash to collect: the branches' net × the shop's offline multiplier, floored. */
  readonly amount: number;
  readonly hours: number;
  /** Each open branch's result; empty when the player was away under a minute. */
  readonly branches: Readonly<Partial<Record<BranchId, OfflineBranch>>>;
  /** The shop's offline multiplier applied to the total (1 without the item). */
  readonly mult: number;
}

/** Net earnings across every open branch for time spent away: never gross, never negative. */
export function computeOffline(s: GameState, now: number): OfflineResult {
  const hours = Math.max(0, (now - s.lastOnlineAt) / 3_600_000);
  const mult = offlineMult(s);
  if (hours < 1 / 60) return { amount: 0, hours, branches: {}, mult };
  const branches: Partial<Record<BranchId, OfflineBranch>> = {};
  let net = 0;
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b || !isOpen(b)) continue;
    const r = offlineBranch(b, s.menu, def.id, 1, hours);
    branches[def.id] = r;
    net += r.net;
  }
  return { amount: Math.floor(net * mult), hours, branches, mult };
}

/** The Juragan level (§8.2), from Juragan points. */
export function juraganLevel(s: GameState): number {
  return repLevel(s.juraganPoints);
}

/** The player's era (§3.2), which sizes reward cash (§7.7). */
export function eraOf(s: GameState): Era {
  const owned = BRANCHES.filter((b) => s.branches[b.id]);
  return eraFor(juraganLevel(s), owned.length, new Set(owned.map((b) => b.city)).size);
}

/** Adds Juragan points (net profit, missions). */
export function addPoints(s: GameState, points: number): GameState {
  return points > 0 ? { ...s, juraganPoints: s.juraganPoints + points } : s;
}

/**
 * Estimated rupiah per minute across every open branch. With `now`, active events
 * count (what is earned right now); without, it is the branch's normal rate, used
 * to size rewards so a passing event never shrinks them.
 */
export function totalIncomePerMin(s: GameState, now?: number): number {
  let r = 0;
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (b) r += ratePerMin(b, s.menu, def.id, 1, now === undefined ? undefined : eventMods(s.activeDisasters, def.id, now));
  }
  return r;
}

/**
 * Estimated net profit per minute of play across every owned branch (the HUD's rate):
 * sales minus ingredients, minus each day's running costs spread over the day (§7).
 */
export function netIncomePerMin(s: GameState, now: number): number {
  return BRANCHES.reduce((sum, def) => sum + branchNetPerMin(s, def.id, now), 0);
}

/** One branch's estimated net profit per minute of play (0 unless owned and open: a closed warung is charged nothing). */
export function branchNetPerMin(s: GameState, id: BranchId, now: number): number {
  const b = s.branches[id];
  if (!b || !isOpen(b)) return 0;
  const mods = eventMods(s.activeDisasters, id, now);
  const gross = ratePerMin(b, s.menu, id, 1, mods) - cogsPerMin(b, s.menu, id, mods);
  return gross - branchCostsPerMin(b, id, throughput(branchParams(b, s.menu, id, 1, mods)).served);
}

/**
 * Celebrate the next uncelebrated Juragan level, if the points have reached it, and
 * remember it. No cash gift (§8.2, §7.7). Call repeatedly to catch up.
 */
export function reputationUp(s: GameState): { state: GameState; level: number } | null {
  const reached = juraganLevel(s);
  if (reached <= s.repClaimed) return null;
  const level = s.repClaimed + 1;
  // the speed board's clock: play time, not wall-clock time since the save was made (JUR-022)
  const level10PlaySec = level === SPEED_BOARD_LEVEL && s.level10PlaySec === null ? s.stats.playTimeSeconds : s.level10PlaySec;
  return { state: { ...s, repClaimed: level, level10PlaySec }, level };
}

/** Claim today's gift from the daily calendar. */
export function claimDaily(s: GameState, now: number = Date.now()): ActionResult {
  const r = claimDailyGift(s.daily, eraOf(s), now);
  if (!r) return fail("dailyTaken");
  return { ok: true, state: addPoints({ ...s, money: s.money + r.cash, daily: r.daily }, r.points) };
}

/** Set (or change) the warung's name and the owner's gender. */
export function setProfile(s: GameState, rawName: string, gender: unknown): ActionResult {
  const checked = checkName(rawName);
  if (!checked.ok) return fail(checked.error);
  if (!isGender(gender)) return fail("noGender");
  return { ok: true, state: { ...s, profile: { name: checked.name, gender } } };
}
