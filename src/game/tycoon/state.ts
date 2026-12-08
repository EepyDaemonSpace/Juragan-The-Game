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
  DISHES,
  DISH_BY_ID,
  DISH_MAX_LEVEL,
  FACILITY_BY_ID,
  LOTS,
  STARTING_MONEY,
  localPriceMult,
  BANK,
  ONLINE,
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
  menuOf,
  menuSlots,
  VENUE,
  dishPrice,
  tierPrice,
  type MenuState,
} from "./economy";
import type { BranchParams, BranchState, EventMods, PriceTier } from "./economy";
import { GOALS } from "./goals";
import { offlineMult } from "./shop";
import { checkName, isGender, type Profile } from "./profile";
import { chainDayNet, chainTier, overDay } from "./estimate";
import { permitsPerDay } from "./costs";
import type { GuestTypeId } from "./guests";
import { CAMPAIGNS, CAMPAIGN_RULES, campaignBoost, campaignCost, campaignStrength, type CampaignReport, type RunningCampaign, type T2Campaign } from "./campaigns";
import { INGREDIENTS, RECIPE_INGREDIENTS, hasRecipe, receiveBatch, servingsInStock, spoilBatches, stockQty, takeServings, type StockBatch } from "./ingredients";
import {
  DEFAULT_ORDER_PLAN,
  EMERGENCY_SERVINGS,
  LATE_MINUTES,
  SUPPLIERS,
  createPurchaseOrder,
  dailySwing,
  deliverOrder,
  generateReorderSuggestions,
  planSafety,
  qualityVariance,
  shouldDeliver,
  type OrderPlan,
  type PurchaseOrder,
} from "./suppliers";
import { seeded } from "./seeded";
import { NO_DAILY, claimDailyGift, eraFor, profitPoints, repLevel, type DailyState, type Era } from "./progression";
import { recordTip } from "./statistics";
import { eventMods, type DisasterEvent } from "./disasters";
import { addReviews } from "./rating";
import { CLOCK, advanceClock, emptyDayStats, gameTime, seasonOfDay, secondsToDawn, isNightPhase, type DayStats } from "./calendar";
import { WEATHER, dayWeather, type DayWeather } from "./weather";
import { calculateShiftStars, shiftStarsRepPoints } from "./shiftReport";
import { branchCostsPerMin, closeDay, cogsPerMin, dailyCosts, dayClosed, emptyLedger, offlineBranch, recordOpenTime, recordTake, type DayStatement, type DishTake, type Ledger, type OfflineBranch } from "./ledger";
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
  const permits = permitsPerDay(chainTier(s));
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b) continue;
    const c = dailyCosts(b, def.id);
    if (b.paused) fixed += c.rent + c.maintenance + permits;
    else if (isOpen(b)) fixed += c.wages + c.rent + c.utilities + c.maintenance + permits;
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

/** A loan with a weekly or daily installment (§7.3). Installments are cash flow, never an expense. */
export interface Loan {
  /** What is still owed. */
  readonly balance: number;
  /** Paid at the close of each Minggu (the night into Senin) for bank loans, daily for online. */
  readonly installment: number;
  /** Installments that can still be put off a week when cash is short (family loan only, no fee). */
  readonly delaysLeft: number;
  /** Loan type: "family" (default), "bank" (§7.3.1), or "online" (§7.3.1). */
  readonly type?: "family" | "bank" | "online";
  /** Days of tenor remaining (online loans only). */
  readonly daysLeft?: number;
  /** Late fees accrued (online loans only). */
  readonly lateFees?: number;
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

/** Check eligibility for a bank loan and calculate terms (§7.3.1). */
export function bankLoanEligibility(s: GameState): { eligible: boolean; reason?: string; principal?: number; rate?: number; installment?: number; tenor?: number } {
  // Must have no active loan
  if (s.loan) return { eligible: false, reason: "hasLoan" };
  // Must be open at least 14 days
  if (s.ledger.day < BANK.minDaysOpen) return { eligible: false, reason: "tooEarlyBank" };
  // Must have positive average net profit over last 7 days
  const recentDays = Math.min(7, s.ledger.day);
  const recentNet = Object.values(s.lastStatement?.branches ?? {}).reduce((sum, b) => sum + (b?.net ?? 0), 0) * recentDays;
  const avgDaily = recentNet / recentDays;
  if (avgDaily <= 0) return { eligible: false, reason: "negativeAvgNet" };
  // Calculate max principal: 10 days of avg net profit
  const maxPrincipal = Math.floor(avgDaily * BANK.maxTenorDays);
  // Count earlier bank loans for penalty
  const tenorWeeks = 4; // MVP: fixed 4-week tenor
  const earlyLoanCount = 0; // TODO: track bank loan history
  const rate = BANK.rate4w + earlyLoanCount * BANK.penaltyPerEarlierLoan;
  const interest = maxPrincipal * rate;
  const totalOwed = maxPrincipal + interest;
  const installment = Math.round(totalOwed / tenorWeeks);
  return { eligible: true, principal: maxPrincipal, rate, installment, tenor: tenorWeeks };
}

/** Check eligibility for an online loan and calculate terms (§7.3.1). */
export function onlineLoanEligibility(s: GameState): { eligible: boolean; reason?: string; principal?: number; tenor?: number; daily?: number; fee?: number } {
  // Can't have multiple online loans
  if (s.loan?.type === "online") return { eligible: false, reason: "hasOnlineLoan" };
  // Calculate max principal: 10 days of avg net profit (last 7 days or fewer if new)
  const recentDays = Math.min(7, Math.max(1, s.ledger.day - 1));
  const recentNet = Object.values(s.lastStatement?.branches ?? {}).reduce((sum, b) => sum + (b?.net ?? 0), 0);
  const avgDaily = recentNet / Math.max(1, recentDays);
  const maxPrincipal = Math.floor(Math.max(100_000, avgDaily * ONLINE.maxTenorDays)); // MVP: min 100k
  // Online loans are instant, calculate daily payment and tenor
  const tenor = 7; // MVP: fixed 7-day tenor
  const dailyRate = ONLINE.ratePerDay;
  const totalInterest = maxPrincipal * dailyRate * tenor;
  const upfrontFee = Math.round(maxPrincipal * ONLINE.feeUpfront);
  const totalOwed = maxPrincipal + totalInterest;
  const dailyPayment = Math.round(totalOwed / tenor);
  return { eligible: true, principal: maxPrincipal, tenor, daily: dailyPayment, fee: upfrontFee };
}

/** Take a bank loan (4 weeks, weekly payment, requires eligibility check). */
export function takeBankLoan(s: GameState, principal: number): ActionResult {
  const eligibility = bankLoanEligibility(s);
  if (!eligibility.eligible) return fail("bankLoanIneligible");
  if (!eligibility.principal || eligibility.principal < principal) return fail("loanTooLarge");
  const loan: Loan = {
    balance: principal + Math.round(principal * (eligibility.rate ?? 0)),
    installment: eligibility.installment ?? 0,
    delaysLeft: 0,
    type: "bank",
  };
  return { ok: true, state: { ...s, money: s.money + principal, loan } };
}

/** Take an online loan (instant, daily payment, up to 7 days). */
export function takeOnlineLoan(s: GameState, principal: number): ActionResult {
  const eligibility = onlineLoanEligibility(s);
  if (!eligibility.eligible) return fail("onlineLoanIneligible");
  if (!eligibility.principal || eligibility.principal < principal) return fail("loanTooLarge");
  const upfrontFee = Math.round(principal * ONLINE.feeUpfront);
  const totalOwed = principal + Math.round(principal * ONLINE.ratePerDay * (eligibility.tenor ?? 7));
  const dailyPayment = eligibility.daily ?? 0;
  const loan: Loan = {
    balance: totalOwed,
    installment: dailyPayment,
    delaysLeft: 0,
    type: "online",
    daysLeft: eligibility.tenor ?? 7,
    lateFees: 0,
  };
  return { ok: true, state: { ...s, money: s.money + (principal - upfrontFee), loan } };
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
  | "bankLoanIneligible"
  | "onlineLoanIneligible"
  | "loanTooLarge"
  | "hasLoan"
  | "tooEarlyBank"
  | "negativeAvgNet"
  | "hasOnlineLoan"
  | "badSpot"
  | "noItem"
  | "rerollUsed"
  | "notTired"
  | "lastStaff"
  | "noLoan"
  | "recovery"
  | "notInRecovery"
  | "campaignRunning"
  | "menuFull"
  | "menuLast"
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
  let branches = s.branches;
  // a newly unlocked dish joins every chosen menu with a free slot (§8.4); automatic menus re-pick themselves
  if (lvl === 0) {
    for (const def of BRANCHES) {
      const b = branches[def.id];
      if (b?.menuPick && menuOf(b, s.menu).length < menuSlots(b)) branches = { ...branches, [def.id]: { ...b, menuPick: [...b.menuPick, id] } };
    }
  }
  return {
    ok: true,
    state: { ...s, money: s.money - cost, menu: { ...s.menu, [id]: lvl + 1 }, branches },
  };
}

/**
 * Puts an unlocked dish on a branch's menu or takes it off (§8.4). The menu then becomes
 * the player's own pick; a full menu refuses a new dish, and the last dish stays.
 */
export function setOnMenu(s: GameState, id: BranchId, dish: DishId, on: boolean): ActionResult {
  const b = s.branches[id];
  if (!b) return fail("noBranch");
  if ((s.menu[dish] ?? 0) <= 0) return fail("noItem");
  const current = menuOf(b, s.menu);
  if (on === current.includes(dish)) return { ok: true, state: s };
  if (on && current.length >= menuSlots(b)) return fail("menuFull");
  if (!on && current.length <= 1) return fail("menuLast");
  const pick = DISHES.map((d) => d.id).filter((d) => (d === dish ? on : current.includes(d)));
  const { special: _special, ...rest } = b;
  const next: BranchState = !on && b.special === dish ? { ...rest, menuPick: pick } : { ...b, menuPick: pick };
  return { ok: true, state: { ...s, branches: { ...s.branches, [id]: next } } };
}

/** Sets today's special at a branch (§8.4), a dish on its menu, or none; it carries over until changed. */
export function setSpecial(s: GameState, id: BranchId, dish: DishId | null): ActionResult {
  const b = s.branches[id];
  if (!b) return fail("noBranch");
  if (dish && !menuOf(b, s.menu).includes(dish)) return fail("noItem");
  const { special: _special, ...rest } = b;
  return { ok: true, state: { ...s, branches: { ...s.branches, [id]: dish ? { ...b, special: dish } : rest } } };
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
    // stock that won't last into tomorrow is thrown out first, so it's on this day's books (§9)
    g = spoilStock(g, g.ledger.day);
    const closed = closeDay(g);
    g = addPoints({ ...closed.state, lastStatement: { ...closed.statement, estimate } }, profitPoints(closed.statement.net) + shiftPoints(g, closed.statement.day));
    // a campaign that ran today is credited with the guests it brought (§7.4 report)
    g = creditCampaigns(g, closed.statement.day);
    // tonight's order for tomorrow, paid now (§9; the reorder assistant's balanced default until Persiapan has its controls)
    g = restockAll(g, closed.statement.day);
    // the night after Minggu, the week's loan installment falls due (§7.3)
    if ((closed.statement.day - 1) % 7 === 6) g = payInstallment(g).state;
    // cash below zero after the close: Mode Pemulihan (§7.2)
    g = updateRecovery(g, closed.statement.day, true);
  }
  return deliverStock(g);
}

// ------------------------------------------------------------ stock (§9, T2 phase 2)

/**
 * A guest's order takes one serving from the branch's stock (§0.1 D `orderPlaced`, §9).
 * Its cost goes on the day's books but not on cash: the stock was paid for when bought.
 * Not in stock: `ok` false and the dish is listed as sold out today; the caller offers
 * another dish or the guest leaves. A dish without a recipe, or a branch not tracking
 * stock yet, always succeeds.
 */
export function takeStock(s: GameState, id: BranchId, dish: DishId): { readonly state: GameState; readonly ok: boolean } {
  const b = s.branches[id];
  if (!b?.stock || !hasRecipe(dish)) return { state: s, ok: true };
  if (servingsInStock(dish, b.stock) < 1) {
    const soldOut = s.dayStats.soldOut ?? [];
    return { state: soldOut.includes(dish) ? s : { ...s, dayStats: { ...s.dayStats, soldOut: [...soldOut, dish] } }, ok: false };
  }
  const t = takeServings(dish, b.stock, 1);
  return { state: recordTake({ ...s, branches: { ...s.branches, [id]: { ...b, stock: t.batches } } }, id, { cogs: t.cogs }), ok: true };
}

/**
 * A branch off screen serves `guests` analytically (§7.6): their dishes, split by the
 * branch's dish weights, come out of stock as far as it lasts. Returns the state and the
 * stock's cost (already on the books, not cash).
 */
export function takeStockBackground(s: GameState, id: BranchId, guests: number, weights: Readonly<Partial<Record<DishId, number>>>): GameState {
  const b = s.branches[id];
  if (!b?.stock || guests <= 0) return s;
  const total = Object.values(weights).reduce((sum: number, w) => sum + (w ?? 0), 0);
  if (total <= 0) return s;
  let stock = b.stock;
  let cogs = 0;
  let missed = 0;
  for (const [dish, w] of Object.entries(weights) as [DishId, number][]) {
    if (!hasRecipe(dish)) continue;
    const want = (guests * w) / total;
    const t = takeServings(dish, stock, want);
    stock = t.batches;
    cogs += t.cogs;
    missed += want - t.made;
  }
  return recordTake({ ...s, branches: { ...s.branches, [id]: { ...b, stock } } }, id, { cogs, ...(missed > 1e-9 ? { missed } : {}) });
}

/** At the close of `day`: every branch throws out stock that won't be usable tomorrow, booked as waste. */
function spoilStock(s: GameState, day: number): GameState {
  let g = s;
  for (const def of BRANCHES) {
    const b = g.branches[def.id];
    if (!b?.stock) continue;
    // a better storeroom slows spoilage (§6.1: −20% a level)
    const rate = Math.max(VENUE.spoilageFloor, 1 - VENUE.spoilagePerStorage * (b.lots >= 2 ? level(b, "storage") : 0));
    const { kept, waste } = spoilBatches(b.stock, day + 1, rate);
    if (waste <= 0) continue;
    g = recordTake({ ...g, branches: { ...g.branches, [def.id]: { ...b, stock: kept } } }, def.id, { waste });
  }
  return g;
}

/**
 * Tomorrow's guests at a branch, dish by dish (§9 forecast): a full day at tomorrow's
 * weather, as if every unlocked dish were in stock (an empty shelf must not forecast zero).
 */
export function forecastServings(s: GameState, id: BranchId, day: number): Partial<Record<DishId, number>> {
  const b = s.branches[id];
  if (!b) return {};
  const { stock: _held, ...all } = b; // forecast as if every unlocked dish were in stock
  const w = WEATHER[weatherOn(s, id, day).actual];
  const tomorrow = (m: EventMods): EventMods => ({ ...m, arrivals: m.arrivals * w.arrivalsMult, drinks: w.coldDrinkMult });
  // the analytic day errs low on purpose (§0.1 F); what the branch really sold is the floor
  const guests = Math.max(overDay((m) => throughput(branchParams(all, s.menu, id, 1, tomorrow(m))).served), (b.demand ?? 0) * w.arrivalsMult);
  const weights = branchParams(all, s.menu, id, 1, tomorrow(NO_EVENT_MODS)).dishWeights;
  const total = Object.values(weights).reduce((sum: number, v) => sum + (v ?? 0), 0);
  const out: Partial<Record<DishId, number>> = {};
  if (total <= 0) return out;
  for (const [dish, v] of Object.entries(weights) as [DishId, number][]) if (hasRecipe(dish)) out[dish] = (guests * v) / total;
  return out;
}

const NO_EVENT_MODS: EventMods = { arrivals: 1, cookSpeed: 1 };

/** How much the demand memory follows the latest day (§9 forecast): half the last day, half before. */
export const DEMAND_MEMORY = 0.5;

/**
 * After the close of `day`: every open branch learns the day's demand (guests served
 * plus those lost to *Habis*, weather taken out), then places tomorrow's order by its
 * plan. A branch closed for now orders nothing. A day it wasn't played for at least half
 * of, or with no guests at all, isn't learned from: its count says little about demand.
 */
function restockAll(s: GameState, day: number): GameState {
  let g = s;
  for (const def of BRANCHES) {
    let b = g.branches[def.id];
    if (!b || !isOpen(b)) continue;
    const line = g.lastStatement?.day === day ? g.lastStatement.branches[def.id] : undefined;
    if (line && line.openSec >= CLOCK.dayLengthSec / 2 && line.guests + (line.missed ?? 0) > 0) {
      const seen = (line.guests + (line.missed ?? 0)) / WEATHER[weatherOn(g, def.id, day).actual].arrivalsMult;
      b = { ...b, demand: b.demand === undefined ? seen : b.demand * (1 - DEMAND_MEMORY) + seen * DEMAND_MEMORY };
      g = { ...g, branches: { ...g.branches, [def.id]: b } };
    }
    g = placeOrder(g, def.id, day, orderPlanOf(b));
  }
  return g;
}

// ------------------------------------------------------------ campaigns (§7.4, T2 phase 5)

/**
 * Launches a campaign at a branch (§7.4): paid now and booked as marketing on the day it
 * starts, today by day, tomorrow from the closed window. One at a time per branch.
 */
export function launchCampaign(s: GameState, id: BranchId, kind: T2Campaign): ActionResult {
  const b = s.branches[id];
  if (!b || !isOpen(b)) return fail("noBranch");
  if (b.campaign) return fail("campaignRunning");
  const cost = campaignCost(kind, BRANCH_BY_ID[id].mult);
  if (s.money < cost) return fail("noMoney");
  const t = gameTime(s.worldMinutes);
  const startDay = t.phase === "tutup" ? t.day + 1 : t.day;
  // whether a promo goes viral is decided by the save's seed: the same after a reload
  const viral = kind === "promo_medsos" && seeded(`${s.sessionStartedAt}|viral|${id}|${startDay}`)() < CAMPAIGN_RULES.viralChance;
  const campaign: RunningCampaign = {
    id: kind,
    startDay,
    endDay: startDay + CAMPAIGNS[kind].duration - 1,
    strength: campaignStrength(kind, startDay, b.lastCampaign),
    ...(viral ? { viralDay: startDay } : {}),
    cost,
    extraGuests: 0,
    contribution: 0,
  };
  const g: GameState = { ...s, money: s.money - cost, branches: { ...s.branches, [id]: { ...b, campaign } } };
  return { ok: true, state: recordTake(g, id, { marketing: cost }) };
}

/** A campaign's forecast before launch (§7.4): extra guests served, its cost, and the demand the warung can't serve. */
export interface CampaignForecast {
  readonly cost: number;
  /** Extra guests served over the whole campaign: a range around the estimate. */
  readonly low: number;
  readonly high: number;
  /** Extra guests a day that would come but can't be seated or cooked for: queues and walk-outs. */
  readonly lost: number;
  readonly capacityWarning: boolean;
}

/** Share of a campaign's extra demand that may go unserved before the forecast warns (§3.6, §7.4). */
export const CAPACITY_WARN_SHARE = 0.25;

export function campaignForecast(s: GameState, id: BranchId, kind: T2Campaign): CampaignForecast {
  const b = s.branches[id];
  const cost = campaignCost(kind, BRANCH_BY_ID[id].mult);
  if (!b) return { cost, low: 0, high: 0, lost: 0, capacityWarning: false };
  const t = gameTime(s.worldMinutes);
  const day = t.phase === "tutup" ? t.day + 1 : t.day;
  const w = WEATHER[weatherOn(s, id, day).actual];
  const strength = campaignStrength(kind, day, b.lastCampaign);
  const boost = 1 + ((CAMPAIGNS[kind].effect.traffic ?? 1) - 1) * strength;
  const at = (m: EventMods, mult: number): EventMods => ({ ...m, arrivals: m.arrivals * w.arrivalsMult * mult, drinks: w.coldDrinkMult });
  const served = (mult: number): number => overDay((m) => throughput(branchParams(b, s.menu, id, 1, at(m, mult))).served);
  const demand = (mult: number): number => overDay((m) => branchParams(b, s.menu, id, 1, at(m, mult)).arrivalsPerMin);
  const perDay = served(boost) - served(1);
  const lost = Math.max(0, demand(boost) - demand(1) - perDay);
  const days = CAMPAIGNS[kind].duration;
  // a promo may go viral on its first day: the range's top includes it
  const viralExtra = kind === "promo_medsos" ? served(1 + (boost - 1) * CAMPAIGN_RULES.viralMult) - served(boost) : 0;
  return {
    cost,
    low: Math.round(perDay * days * 0.8),
    high: Math.round(perDay * days * 1.2 + viralExtra),
    lost: Math.round(lost),
    capacityWarning: lost > CAPACITY_WARN_SHARE * (demand(boost) - demand(1)),
  };
}

/**
 * After the close of `day`: each campaign that ran is credited with the guests its boost
 * brought, the share of the day's guests the warung wouldn't have served without it at
 * that day's weather and capacity (§7.4 "attributable extra guests"), and what they
 * contributed. On its last day it becomes the report.
 */
function creditCampaigns(s: GameState, day: number): GameState {
  let g = s;
  for (const def of BRANCHES) {
    const b = g.branches[def.id];
    const c = b?.campaign;
    if (!b || !c || day < c.startDay) continue;
    const line = g.lastStatement?.day === day ? g.lastStatement.branches[def.id] : undefined;
    const boost = campaignBoost(c, day);
    let credited = c;
    if (line && line.guests > 0 && boost > 1) {
      const w = WEATHER[weatherOn(g, def.id, day).actual];
      const served = (mult: number): number =>
        overDay((m) => throughput(branchParams(b, g.menu, def.id, 1, { ...m, arrivals: m.arrivals * w.arrivalsMult * mult, drinks: w.coldDrinkMult })).served);
      const withBoost = served(boost);
      const extra = withBoost > 0 ? line.guests * (1 - served(1) / withBoost) : 0;
      credited = { ...c, extraGuests: c.extraGuests + extra, contribution: c.contribution + (extra * (line.gross - line.cogs)) / line.guests };
    }
    const done = day >= c.endDay;
    const report: CampaignReport = { id: c.id, endDay: c.endDay, cost: c.cost, extraGuests: Math.round(credited.extraGuests), contribution: Math.round(credited.contribution) };
    const { campaign: _ended, ...rest } = b;
    g = { ...g, branches: { ...g.branches, [def.id]: done ? { ...rest, lastCampaign: report } : { ...b, campaign: credited } } };
  }
  return g;
}

/**
 * An off-screen branch's analytic guests and sales split by dish (§8.4 menu report): by
 * the dishes' choice weights, each dish's sales in proportion to its price there.
 */
export function dishSplit(b: BranchState, menu: MenuState, id: BranchId, p: BranchParams, guests: number, gross: number): Partial<Record<DishId, DishTake>> {
  const entries = Object.entries(p.dishWeights) as [DishId, number][];
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  if (total <= 0 || guests <= 0) return {};
  const price = (d: DishId): number => dishPrice(DISH_BY_ID[d], menu[d] ?? 0) * tierPrice(b, d) * localPriceMult(id, d);
  const sales = entries.reduce((sum, [d, w]) => sum + w * price(d), 0);
  const out: Partial<Record<DishId, DishTake>> = {};
  for (const [d, w] of entries) out[d] = { n: (guests * w) / total, gross: sales > 0 ? (gross * w * price(d)) / sales : 0 };
  return out;
}

/** A guest at a branch left because everything they'd order was sold out: demand the stock missed (§9). */
export function recordMissed(s: GameState, id: BranchId): GameState {
  return recordTake(s, id, { missed: 1 });
}

/** A branch's order plan (§9 reorder assistant), or the default *seimbang* from the agen. */
export function orderPlanOf(b: BranchState): OrderPlan {
  return b.orderPlan ?? DEFAULT_ORDER_PLAN;
}

/**
 * The order a branch would place after the close of `day` (§9 formula): tomorrow's
 * forecast × usage × the plan's safety factor, less what it holds and has coming, at the
 * plan supplier's price for tomorrow. `skipTonight` leaves out orders placed that night
 * (they're being replaced). Agen orders below its minimum are raised to it.
 */
export function planOrder(s: GameState, id: BranchId, day: number, plan: OrderPlan, skipTonight = false): PurchaseOrder[] {
  const b = s.branches[id];
  if (!b) return [];
  const stock = b.stock ?? [];
  const coming = (b.incoming ?? []).filter((o) => !(skipTonight && o.orderedDay === day && o.status === "pending"));
  const held: Record<string, number> = {};
  const prices: Record<string, number> = {};
  for (const ing of Object.values(INGREDIENTS)) {
    held[ing.id] = stockQty(stock, ing.id) + coming.filter((o) => o.ingredientId === ing.id).reduce((sum, o) => sum + o.qty, 0);
    // the price for tomorrow's market (§9.1 daily swing): the same on every load
    // (the supplier's ×price is applied by the reorder assistant)
    prices[ing.id] = ing.basePrice * (1 + dailySwing(`${s.sessionStartedAt}`, day + 1, ing.id) * SUPPLIERS[plan.supplier].volatility);
  }
  const lines = generateReorderSuggestions(forecastServings(s, id, day + 1), held, prices, plan.supplier, planSafety(plan));
  const total = lines.reduce((sum, l) => sum + l.totalCost, 0);
  const min = SUPPLIERS[plan.supplier].minOrder;
  const scale = total > 0 && total < min ? min / total : 1;
  // counted goods (eggs) come whole; weighed ones to the hundredth
  const qty = (l: (typeof lines)[number]): number =>
    INGREDIENTS[l.ingredientId].unit === "butir" ? Math.ceil(l.recommendedQty * scale - 1e-9) : Math.ceil(l.recommendedQty * scale * 100 - 1e-9) / 100;
  return lines.map((l) => createPurchaseOrder(`${id}-${day}-${plan.supplier}-${l.ingredientId}`, plan.supplier, l.ingredientId, qty(l), l.unitPrice, day));
}

/** Places a branch's order for after the close of `day`: paid now, and shown on the closing card. */
function placeOrder(s: GameState, id: BranchId, day: number, plan: OrderPlan): GameState {
  const b = s.branches[id];
  if (!b) return s;
  const orders = planOrder(s, id, day, plan);
  const cost = Math.round(orders.reduce((sum, o) => sum + o.totalCost, 0));
  // a branch that didn't track stock starts here (§9 migration: no grant needed)
  let g: GameState = { ...s, money: s.money - cost, branches: { ...s.branches, [id]: { ...b, stock: b.stock ?? [], incoming: [...(b.incoming ?? []), ...orders] } } };
  const st = g.lastStatement;
  const line = st?.day === day ? st.branches[id] : undefined;
  if (st && line) g = { ...g, lastStatement: { ...st, branches: { ...st.branches, [id]: { ...line, restock: (line.restock ?? 0) + cost } } } };
  return g;
}

/**
 * Persiapan (§4, §9): sets a branch's order plan. In the closed window tonight's order
 * hasn't been delivered yet, so it is cancelled, refunded and placed again by the new
 * plan (§9 "change an order before it's dispatched"); by day the plan is for tonight.
 */
export function setOrderPlan(s: GameState, id: BranchId, plan: OrderPlan): ActionResult {
  const b = s.branches[id];
  if (!b) return fail("noBranch");
  let g: GameState = { ...s, branches: { ...s.branches, [id]: { ...b, orderPlan: plan } } };
  const t = gameTime(s.worldMinutes);
  if (t.phase !== "tutup" || !isOpen(b) || !b.incoming) return { ok: true, state: g };
  const tonight = b.incoming.filter((o) => o.orderedDay === t.day && o.status === "pending");
  const refund = Math.round(tonight.reduce((sum, o) => sum + o.totalCost, 0));
  const nb = g.branches[id] as BranchState;
  g = { ...g, money: g.money + refund, branches: { ...g.branches, [id]: { ...nb, incoming: (nb.incoming ?? []).filter((o) => !tonight.includes(o)) } } };
  const st = g.lastStatement;
  const line = st?.day === t.day ? st.branches[id] : undefined;
  if (st && line) g = { ...g, lastStatement: { ...st, branches: { ...st.branches, [id]: { ...line, restock: Math.max(0, (line.restock ?? 0) - refund) } } } };
  return { ok: true, state: placeOrder(g, id, t.day, plan) };
}

/**
 * What a plan's order costs (§9: the cost is shown before approving): tonight's, replacing
 * it, in the closed window; by day, an estimate after what's left of today's forecast sells.
 */
export function orderCost(s: GameState, id: BranchId, plan: OrderPlan): number {
  const t = gameTime(s.worldMinutes);
  const b = s.branches[id];
  let at = s;
  // by day, what's still expected to sell today leaves the shelf first, so tonight's cost isn't shown as nothing
  if (t.phase !== "tutup" && b?.stock) {
    let stock = b.stock;
    for (const [dish, n] of Object.entries(forecastServings(s, id, t.day)) as [DishId, number][]) stock = takeServings(dish, stock, n * (1 - t.dayProgress)).batches;
    at = { ...s, branches: { ...s.branches, [id]: { ...b, stock } } };
  }
  return Math.round(planOrder(at, id, t.day, plan, t.phase === "tutup").reduce((sum, o) => sum + o.totalCost, 0));
}

/** What an emergency buy of `EMERGENCY_SERVINGS` of a dish costs (§9.1 darurat ×1.6). */
export function emergencyCost(dish: DishId): number {
  return Math.round(RECIPE_INGREDIENTS[dish].reduce((sum, r) => sum + r.qtyPerServing * EMERGENCY_SERVINGS * INGREDIENTS[r.ingredientId].basePrice * SUPPLIERS.darurat.priceMult, 0));
}

/**
 * *Beli darurat* (§9 stock-out response, §9.1): ingredients for `EMERGENCY_SERVINGS` of
 * a dish arrive at once at ×1.6. Only for a branch tracking stock and a dish with a recipe.
 */
export function emergencyBuy(s: GameState, id: BranchId, dish: DishId): ActionResult {
  const b = s.branches[id];
  if (!b?.stock || !hasRecipe(dish)) return fail("noBranch");
  const cost = emergencyCost(dish);
  if (s.money < cost) return fail("noMoney");
  const day = gameTime(s.worldMinutes).day;
  let stock = b.stock;
  for (const r of RECIPE_INGREDIENTS[dish]) {
    const ing = INGREDIENTS[r.ingredientId];
    stock = receiveBatch(stock, {
      ingredientId: r.ingredientId,
      quantity: r.qtyPerServing * EMERGENCY_SERVINGS,
      quality: 1,
      receivedDay: day,
      expiresDay: day + ing.shelfLifeDays,
      storageType: ing.storage,
      unitCost: ing.basePrice * SUPPLIERS.darurat.priceMult,
    });
  }
  return { ok: true, state: { ...s, money: s.money - cost, branches: { ...s.branches, [id]: { ...b, stock } } } };
}

/** Orders due by today arrive once the warung opens (§9 lifecycle); a late pasar order half a phase later (§9.1). */
function deliverStock(s: GameState): GameState {
  const t = gameTime(s.worldMinutes);
  if (t.phase === "tutup") return s;
  let g = s;
  for (const def of BRANCHES) {
    const b = g.branches[def.id];
    if (!b?.incoming?.length) continue;
    let stock = b.stock ?? [];
    const still: PurchaseOrder[] = [];
    const sinceDawn = t.hour * 60 + t.minute - 360;
    for (const order of b.incoming) {
      if (order.status === "late" && sinceDawn < LATE_MINUTES) {
        still.push(order);
        continue;
      }
      const check = shouldDeliver(order, t.day, seeded(`${s.sessionStartedAt}|delivery|${order.orderId}`)());
      if (!check.deliver) {
        still.push(check.order);
        continue;
      }
      const ing = INGREDIENTS[order.ingredientId];
      const { batch } = deliverOrder(check.order, t.day, ing.shelfLifeDays, qualityVariance(`${s.sessionStartedAt}`, order));
      const received: StockBatch = { ingredientId: order.ingredientId, quantity: batch.qty, quality: batch.quality, receivedDay: t.day, expiresDay: batch.expiresDay, storageType: ing.storage, unitCost: batch.unitCost };
      stock = receiveBatch(stock, received);
    }
    if (still.length === b.incoming.length) continue;
    g = { ...g, branches: { ...g.branches, [def.id]: { ...b, stock, incoming: still } } };
  }
  return g;
}

/** Shift stars' Juragan points for the day just closed (§4: stars × guests served × 0.5); 0 if its counters are gone. */
function shiftPoints(s: GameState, day: number): number {
  const d = s.dayStats;
  if (d.day !== day || d.served <= 0) return 0;
  return shiftStarsRepPoints(calculateShiftStars(d.served, d.walkouts, d.satisfactionSum / d.served), d.served);
}

/** *Lanjut* in the closing card (§3.1, §4): skip the rest of the closed window and open at 06:00. */
export function startDayNow(s: GameState): GameState {
  const sec = secondsToDawn(s.worldMinutes);
  return sec > 0 ? tickClock(s, sec) : s;
}

/** A branch's weather on `day` (today by default) and its forecast (§4.8); the same on every load. */
export function weatherOn(s: GameState, id: BranchId, day = gameTime(s.worldMinutes).day): DayWeather {
  return dayWeather(`${s.sessionStartedAt}`, id, day, seasonOfDay(day));
}

/**
 * A branch's live modifiers (§0.1 C): its active events and today's weather. Every
 * estimate, the sim and background income read this one function.
 */
export function branchMods(s: GameState, id: BranchId, now: number): EventMods {
  const ev = eventMods(s.activeDisasters, id, now);
  const w = weatherMods(s, id);
  return { ...ev, arrivals: ev.arrivals * w.arrivals * campaignMods(s, id), drinks: (ev.drinks ?? 1) * (w.drinks ?? 1), guestBoost: campaignGuests(s, id) };
}

/** A running campaign's boost on the branch's arrivals today (§7.4), as a named modifier. */
function campaignMods(s: GameState, id: BranchId): number {
  return campaignBoost(s.branches[id]?.campaign, gameTime(s.worldMinutes).day);
}

/** A running campaign's guest-type share boost today (§7.4: spanduk students and ojek ×1.3), scaled by its strength. */
function campaignGuests(s: GameState, id: BranchId): Partial<Record<GuestTypeId, number>> {
  const c = s.branches[id]?.campaign;
  if (!c || campaignBoost(c, gameTime(s.worldMinutes).day) <= 1) return {};
  const out: Partial<Record<GuestTypeId, number>> = {};
  for (const [t, m] of Object.entries(CAMPAIGNS[c.id].effect.guestShare ?? {}) as [GuestTypeId, number][]) out[t] = 1 + (m - 1) * c.strength;
  return out;
}

/** Today's weather alone as modifiers. Offline uses it too: the clock stands still while away, so so does the weather (§0.1 F). */
export function weatherMods(s: GameState, id: BranchId): EventMods {
  const w = WEATHER[weatherOn(s, id).actual];
  return { arrivals: w.arrivalsMult, cookSpeed: 1, drinks: w.coldDrinkMult };
}

/** Night appeal factor for a branch's ambience-based arrivals (§4). */
function nightAppealForBranch(b: BranchState): number {
  const interior = b.facilities["interior"] ?? 0;
  const terrace = b.facilities["terrace"] ?? 0;
  // For simplicity, assume average ambience; the actual value depends on the branch's look
  const avgAmbience = 1.0;
  const lightLevel = Math.min(4, Math.floor(interior / 3) + Math.floor(terrace / 2));
  const lightingFactor = 0.8 + 0.1 * lightLevel;
  return lightingFactor * avgAmbience;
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
    const r = offlineBranch(b, s.menu, def.id, 1, hours, weatherMods(s, def.id));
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
    if (b) r += ratePerMin(b, s.menu, def.id, 1, now === undefined ? undefined : branchMods(s, def.id, now));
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
  const mods = branchMods(s, id, now);
  // Night phases (Malam, Larut) apply ambience bonus to arrivals (§4)
  const isNight = isNightPhase(s.worldMinutes);
  const nightMod: EventMods = isNight ? { ...mods, arrivals: mods.arrivals * nightAppealForBranch(b) } : mods;
  const gross = ratePerMin(b, s.menu, id, 1, nightMod) - cogsPerMin(b, s.menu, id, mods);
  return gross - branchCostsPerMin(b, id, throughput(branchParams(b, s.menu, id, 1, mods, isNight)).served, isNight);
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
