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
  type BranchId,
  type CityId,
  type DishId,
  type FacilityId,
  type LotNumber,
  type StaffCandidate,
  type StaffRole,
} from "./data";
import {
  dishUpgradeCost,
  emptyBranch,
  facilityCost,
  getWeatherCounters,
  hireCost,
  level,
  lotCost,
  isOpen,
  ratePerMin,
  branchParams,
  throughput,
  staffCap,
  storageCapacity,
  spoilageRate,
  menuOf,
  menuSlots,
  DRINK_DISHES,
  paketSlots,
  dishPrice,
  tierPrice,
  type MenuPaket,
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
import { INGREDIENTS, RECIPE_INGREDIENTS, countBatchesByType, hasRecipe, receiveBatch, servingsInStock, spoilBatches, stockQty, takeServings, type StockBatch } from "./ingredients";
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
import { awardXp, candidatePool, hireStaff, rosterOf, walkIn, weakestOf, withRoster } from "./staff";
import { NO_DAILY, claimDailyGift, eraFor, profitPoints, repLevel, type DailyState, type Era } from "./progression";
import { recordTip } from "./statistics";
import { eventMods, type DisasterEvent } from "./disasters";
import { addReviews } from "./rating";
import { CLOCK, advanceClock, emptyDayStats, gameTime, seasonOfDay, secondsToDawn, isNightPhase, type DayStats } from "./calendar";
import { calculateWeatherModifiers, dayWeather, type DayWeather } from "./weather";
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
  /** Active and pending loans (§7.3, §7.3.1): family, rescue, bank, online. */
  readonly loans: readonly Loan[];
  /** Recent closed-day nets (up to last 7 closed days, oldest first) for Kredit Usaha limit (§7.3.1). */
  readonly recentNets: readonly number[];
  /** Game days the business has operated (§7.3.1: bank requires >= 14 open days). */
  readonly openDays: number;
  /** Step-up points on bank rate (+0.01 per prior bank loan or late payment, max +3, §7.3.1). */
  readonly bankSteps: number;
  /** Game day of the last missed/short bank installment (blocks bank loans for 14 days, §7.3.1). */
  readonly bankLateDay: number | null;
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

/** Loan categories (§7.3, §7.3.1). */
export type LoanType = "family" | "bank" | "online" | "rescue";

/** A loan with a weekly or daily installment (§7.3, §7.3.1). Installments are cash flow, never an expense. */
export interface Loan {
  /** Stable identifier in `loans[]`. */
  readonly id: string;
  /** Lender category: family, bank, online, or recovery rescue. */
  readonly type: LoanType;
  /** Nominal principal originally lent (default = starting balance for legacy loans). */
  readonly principal: number;
  /** What is still owed under the scheduled contract (including any accrued late fees). */
  readonly balance: number;
  /** Regular installment: weekly at Minggu close (family/bank/rescue) or daily at 02:00 (online). */
  readonly installment: number;
  /** Installments that can still be put off a week when cash is short (family loan only, no fee). */
  readonly delaysLeft: number;
  /** Remaining unearned interest waived if repaid early via Lunasi (§7.3.1). */
  readonly unbilledInterest?: number;
  /** Days (online) or weeks (bank) left in the original tenor. */
  readonly daysLeft?: number;
  /** Unpaid shortfall carried forward on online loans (§7.3.1). */
  readonly overdue?: number;
  /** Total interest + upfront fee + late fees accrued on this loan so far (online cap: <= principal). */
  readonly chargesAccrued?: number;
  /** Cumulative late fees added on overdue online payments (§7.3.1). */
  readonly lateFees?: number;
  /** True while a bank loan waits until 06:00 next morning to disburse (§7.3.1). */
  readonly pending?: boolean;
  /** Game day on which a pending bank loan was requested. */
  readonly approvedDay?: number;
}

/** §7.3.1 Bank (*Kredit Usaha*) defaults & limits. */
export const BANK = {
  minDays: 14,
  lateCooldownDays: 14,
  limitDays: 10,
  rate4w: 0.03,
  stepRate: 0.01,
  maxSteps: 3,
  tenorsWeeks: [4, 8, 12] as const,
  shares: [0.25, 0.5, 0.75, 1] as const,
  cap: { 1: 15_000_000, 2: 40_000_000, 3: 100_000_000, 4: 250_000_000, 5: 500_000_000 } satisfies Readonly<Record<Era, number>>,
} as const;

/** §7.3.1 Online lender (*Pinjaman Online*) defaults & limits. */
export const ONLINE = {
  feeUpfront: 0.03,
  ratePerDay: 0.01,
  lateFee: 0.005,
  tenorsDays: [7, 14] as const,
  amounts: {
    1: [500_000, 1_000_000, 2_000_000, 3_500_000],
    2: [1_500_000, 3_000_000, 5_000_000, 8_000_000],
    3: [3_000_000, 6_000_000, 10_000_000, 15_000_000],
    4: [5_000_000, 10_000_000, 20_000_000, 30_000_000],
    5: [10_000_000, 20_000_000, 40_000_000, 60_000_000],
  } satisfies Readonly<Record<Era, readonly number[]>>,
} as const;

export function makeFamilyLoan(balance: number, installment: number, delaysLeft = 2, id = "family"): Loan {
  return { id, type: "family", principal: balance, balance, installment, delaysLeft };
}

/** The family loan a new game starts with (§7.1, §7.3): Rp12m, interest-free, Rp600k a week for 20 weeks. */
export const FAMILY_LOAN: Loan = makeFamilyLoan(12_000_000, 600_000, 2);

/** Total outstanding debt across disbursed loans (pending next-morning bank loans aren't owed yet). */
export function totalDebt(s: GameState): number {
  return s.loans.reduce((sum, l) => (l.pending ? sum : sum + l.balance), 0);
}

/** What it costs to repay `loan` early right now (§7.3.1: remaining principal + overdue, waiving future interest). */
export function repayCost(loan: Loan): number {
  if (loan.pending) return 0;
  return Math.max(0, Math.round(loan.balance - (loan.unbilledInterest ?? 0)));
}

/** What happened to the loan when a day or week closed. */
export type LoanEvent = { readonly kind: "paid" | "delayed" | "repaid"; readonly amount: number; readonly type?: LoanType };

/** Online loan offer terms for `amount` over `tenorDays` (§7.3.1). */
export function onlineOffer(amount: number, tenorDays: 7 | 14) {
  const paidOut = Math.round(amount * (1 - ONLINE.feeUpfront));
  const total = Math.round(amount * (1 + ONLINE.ratePerDay * tenorDays));
  const daily = Math.ceil(total / tenorDays);
  const fee = amount - paidOut;
  const maxTotalCost = amount;
  return { amount, tenorDays, paidOut, fee, total, daily, maxTotalCost };
}

/** Bank loan requirements check and credit limit (§7.3.1). */
export interface BankEligibility {
  readonly eligible: boolean;
  readonly openDays: number;
  readonly hasMinDays: boolean;
  readonly avgNet7: number;
  readonly hasPositiveProfit: boolean;
  readonly noRecentLate: boolean;
  readonly notInRecovery: boolean;
  readonly noActiveBank: boolean;
  readonly limit: number;
  readonly rate4w: number;
  readonly steps: number;
}

export function bankEligibility(s: GameState): BankEligibility {
  const day = gameTime(s.worldMinutes).day;
  const hasMinDays = s.openDays >= BANK.minDays;
  const avgNet7 = s.recentNets.length > 0 ? s.recentNets.reduce((sum, x) => sum + x, 0) / s.recentNets.length : 0;
  const hasPositiveProfit = s.recentNets.length > 0 && avgNet7 > 0;
  const noRecentLate = s.bankLateDay === null || day - s.bankLateDay >= BANK.lateCooldownDays;
  const notInRecovery = !s.recovery;
  const noActiveBank = !s.loans.some((l) => l.type === "bank");
  const eligible = hasMinDays && hasPositiveProfit && noRecentLate && notInRecovery && noActiveBank;
  const era = eraOf(s);
  const raw = Math.min(BANK.limitDays * avgNet7, BANK.cap[era]);
  const limit = eligible ? Math.floor(raw / 100_000) * 100_000 : 0;
  const steps = Math.min(BANK.maxSteps, s.bankSteps);
  const rate4w = BANK.rate4w + steps * BANK.stepRate;
  return { eligible, openDays: s.openDays, hasMinDays, avgNet7, hasPositiveProfit, noRecentLate, notInRecovery, noActiveBank, limit, rate4w, steps };
}

/** Bank loan offer terms for `amount` over `tenorWeeks` at `rate4w` (§7.3.1). */
export function bankOffer(amount: number, tenorWeeks: 4 | 8 | 12, rate4w: number) {
  const total = Math.round(amount * (1 + rate4w * (tenorWeeks / 4)));
  const weekly = Math.ceil(total / tenorWeeks);
  return { amount, tenorWeeks, rate4w, total, weekly, interest: total - amount };
}

/** Apply for an instant Pinjaman Online (§7.3.1). One active online loan at a time. */
export function applyOnlineLoan(s: GameState, amount: number, tenorDays: 7 | 14): ActionResult {
  if (s.loans.some((l) => l.type === "online")) return fail("loanActive");
  const era = eraOf(s);
  if (!ONLINE.amounts[era].includes(amount) && amount <= 0) return fail("noItem");
  const o = onlineOffer(amount, tenorDays);
  const day = gameTime(s.worldMinutes).day;
  const loan: Loan = {
    id: `online-${day}-${s.loans.length + 1}`,
    type: "online",
    principal: amount,
    balance: o.total,
    installment: o.daily,
    delaysLeft: 0,
    unbilledInterest: o.total - amount,
    daysLeft: tenorDays,
    overdue: 0,
    chargesAccrued: o.fee + (o.total - amount),
    lateFees: 0,
  };
  return { ok: true, state: { ...s, money: s.money + o.paidOut, loans: [...s.loans, loan] } };
}

/** Request Kredit Usaha from the bank (§7.3.1). Arrives next morning (06:00); cancellable until then. */
export function applyBankLoan(s: GameState, amount: number, tenorWeeks: 4 | 8 | 12): ActionResult {
  const check = bankEligibility(s);
  if (!check.eligible || check.limit < 100_000) return fail("bankIneligible");
  const cleanAmount = Math.min(check.limit, Math.floor(amount / 100_000) * 100_000);
  if (cleanAmount < 100_000) return fail("noItem");
  const o = bankOffer(cleanAmount, tenorWeeks, check.rate4w);
  const day = gameTime(s.worldMinutes).day;
  const loan: Loan = {
    id: `bank-${day}`,
    type: "bank",
    principal: cleanAmount,
    balance: o.total,
    installment: o.weekly,
    delaysLeft: 0,
    unbilledInterest: o.interest,
    daysLeft: tenorWeeks,
    pending: true,
    approvedDay: day,
  };
  return { ok: true, state: { ...s, loans: [...s.loans, loan] } };
}

/** Cancel a pending bank loan before its 06:00 payout (§7.3.1). */
export function cancelPendingLoan(s: GameState, id: string): ActionResult {
  const target = s.loans.find((l) => l.id === id && l.pending);
  if (!target) return fail("noLoan");
  return { ok: true, state: { ...s, loans: s.loans.filter((l) => l.id !== id) } };
}

/** Pays out any approved bank loans whose payout morning (`day > approvedDay`) has arrived (§7.3.1). */
export function disbursePendingLoans(s: GameState, day = gameTime(s.worldMinutes).day): GameState {
  if (!s.loans.some((l) => l.pending && (l.approvedDay ?? 0) < day)) return s;
  let money = s.money;
  let bankSteps = s.bankSteps;
  const loans = s.loans.map((l) => {
    if (!l.pending || (l.approvedDay ?? 0) >= day) return l;
    money += l.principal;
    bankSteps = Math.min(BANK.maxSteps, bankSteps + 1);
    const { pending: _p, approvedDay: _d, ...live } = l;
    return live;
  });
  return { ...s, money, bankSteps, loans };
}

/** Processes daily repayments & late fees for active online loans at the 02:00 close (§7.3.1). */
export function payDailyLoans(s: GameState): { state: GameState; event: LoanEvent | null } {
  if (!s.loans.some((l) => l.type === "online")) return { state: s, event: null };
  let money = s.money;
  let event: LoanEvent | null = null;
  const nextLoans: Loan[] = [];
  for (const l of s.loans) {
    if (l.type !== "online") {
      nextLoans.push(l);
      continue;
    }
    const prevOverdue = l.overdue ?? 0;
    const accrued = l.chargesAccrued ?? 0;
    const room = Math.max(0, l.principal - accrued);
    const rawLate = prevOverdue > 0 ? Math.round(prevOverdue * ONLINE.lateFee) : 0;
    const fee = Math.min(room, rawLate);
    const daysBefore = Math.max(1, l.daysLeft ?? 1);
    const unbilled = l.unbilledInterest ?? 0;
    const earnedToday = (l.daysLeft ?? 0) > 0 && unbilled > 0 ? Math.ceil(unbilled / daysBefore) : 0;
    const newUnbilled = Math.max(0, unbilled - earnedToday);
    const scheduled = (l.daysLeft ?? 0) > 0 ? Math.min(l.installment, Math.max(0, l.balance - prevOverdue)) : 0;
    const totalBalance = l.balance + fee;
    const dueToday = Math.min(totalBalance, scheduled + prevOverdue + fee);
    const paid = Math.min(Math.max(0, Math.floor(money)), dueToday);
    money -= paid;
    const balance = Math.max(0, totalBalance - paid);
    const overdue = Math.max(0, dueToday - paid);
    const daysLeft = Math.max(0, (l.daysLeft ?? 0) - 1);
    if (paid > 0) event = { kind: balance > 0 ? "paid" : "repaid", amount: paid, type: "online" };
    else if (dueToday > 0) event = { kind: "delayed", amount: dueToday, type: "online" };
    if (balance > 0) {
      nextLoans.push({
        ...l,
        balance,
        unbilledInterest: newUnbilled,
        daysLeft,
        overdue,
        chargesAccrued: accrued + fee,
        lateFees: (l.lateFees ?? 0) + fee,
      });
    }
  }
  return { state: { ...s, money, loans: nextLoans }, event };
}

/** Pays weekly installments for family, rescue, and bank loans when Minggu closes (§7.3, §7.3.1). */
export function payInstallment(s: GameState, closedDay = gameTime(s.worldMinutes).day): { state: GameState; event: LoanEvent | null } {
  const weekly = s.loans.filter((l) => !l.pending && l.type !== "online");
  if (weekly.length === 0) return { state: s, event: null };
  let money = s.money;
  let bankLateDay = s.bankLateDay;
  let bankSteps = s.bankSteps;
  let event: LoanEvent | null = null;
  const nextLoans: Loan[] = [];
  for (const l of s.loans) {
    if (l.pending || l.type === "online") {
      nextLoans.push(l);
      continue;
    }
    const due = Math.min(l.installment, l.balance);
    if (l.type === "family" && money < due && l.delaysLeft > 0) {
      nextLoans.push({ ...l, delaysLeft: l.delaysLeft - 1 });
      event = { kind: "delayed", amount: due, type: "family" };
      continue;
    }
    if (l.type === "bank" && money < due) {
      bankLateDay = closedDay;
      bankSteps = Math.min(BANK.maxSteps, bankSteps + 1);
    }
    money -= due;
    const balance = l.balance - due;
    event = { kind: balance > 0 ? "paid" : "repaid", amount: due, type: l.type };
    if (balance > 0) {
      const weeksBefore = Math.max(1, l.daysLeft ?? 1);
      const unbilled = l.unbilledInterest ?? 0;
      const earned = unbilled > 0 ? Math.ceil(unbilled / weeksBefore) : 0;
      nextLoans.push({
        ...l,
        balance,
        ...(l.unbilledInterest !== undefined ? { unbilledInterest: Math.max(0, unbilled - earned) } : {}),
        ...(l.daysLeft !== undefined ? { daysLeft: Math.max(0, l.daysLeft - 1) } : {}),
      });
    }
  }
  return { state: { ...s, money, bankLateDay, bankSteps, loans: nextLoans }, event };
}

/** Repays a specific loan early (or the first active loan when `loanId` is omitted, §7.3, §7.3.1). */
export function repayLoan(s: GameState, loanId?: string): ActionResult {
  const target = loanId ? s.loans.find((l) => l.id === loanId) : s.loans.find((l) => !l.pending);
  if (!target) return fail("noLoan");
  if (target.pending) return cancelPendingLoan(s, target.id);
  const cost = repayCost(target);
  if (s.money < cost) return fail("noMoney");
  return { ok: true, state: { ...s, money: s.money - cost, loans: s.loans.filter((l) => l.id !== target.id) } };
}

/**
 * Cash to keep for running the warung (§7.1 working capital): two days of every branch's
 * fixed costs plus the next weekly/daily installments due soon. Spending below it is allowed, with a warning.
 */
export function workingReserve(s: GameState): number {
  const debtNext = s.loans.reduce((sum, l) => (l.pending ? sum : sum + Math.min(l.installment, l.balance)), 0);
  return RECOVERY.reserveWarnDays * fixedCostsPerDay(s) + debtNext;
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
  | "campaignRunning"
  | "menuFull"
  | "menuLast"
  | "rescueUsed"
  | "keepOne"
  | "onBreak"
  | "treated"
  | "loanActive"
  | "bankIneligible";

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
    loans: [FAMILY_LOAN],
    recentNets: [],
    openDays: 0,
    bankSteps: 0,
    bankLateDay: null,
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

/** Today's candidates for a role at a branch (§6.2): three, refreshed every in-game day; the same after a reload. */
export function staffPool(s: GameState, branchId: BranchId, role: StaffRole): StaffCandidate[] {
  const b = getBranch(s, branchId);
  const taken = new Set((b ? rosterOf(b) : []).map((m) => m.id));
  return candidatePool(`${s.sessionStartedAt}`, branchId, gameTime(s.worldMinutes).day, role, taken);
}

/** Hires a candidate from today's pool (the first when none is named) for the role's hire fee; wages are the person's own. */
export function hire(s: GameState, branchId: BranchId, role: StaffRole, candidateId?: string): ActionResult {
  // Mode Pemulihan locks spending until cash recovers (§7.2)
  if (s.recovery) return fail("recovery");
  const b = getBranch(s, branchId);
  if (!b) return fail("noBranch");
  const count = role === "chef" ? b.chefs : b.waiters;
  if (count >= staffCap(role, b)) return fail(role === "chef" ? "needStove" : "staffFull");
  const cost = hireCost(role, count, branchId);
  if (s.money < cost) return fail("noMoney");
  const pool = staffPool(s, branchId, role);
  const day = gameTime(s.worldMinutes).day;
  const candidate = candidateId === undefined ? (pool[0] ?? walkIn(role, branchId, day, rosterOf(b))) : pool.find((c) => c.id === candidateId);
  if (!candidate) return fail("noItem");
  const next = withRoster(b, [...rosterOf(b), hireStaff(candidate, day)]);
  return { ok: true, state: withBranch(s, branchId, next, cost) };
}

/**
 * Lets one staff member go (no refund): wages are a daily cost, so an overstaffed warung can
 * cut back. The named person, or the weakest of the role. A branch keeps at least one of each.
 */
export function dismiss(s: GameState, branchId: BranchId, role: StaffRole, staffId?: string): ActionResult {
  const b = getBranch(s, branchId);
  if (!b) return fail("noBranch");
  const count = role === "chef" ? b.chefs : b.waiters;
  if (count <= 1) return fail("lastStaff");
  const roster = rosterOf(b);
  const who = staffId === undefined ? weakestOf(roster, role) : roster.find((m) => m.id === staffId && m.role === role);
  if (!who) return fail("noItem");
  return { ok: true, state: withBranch(s, branchId, withRoster(b, roster.filter((m) => m !== who)), 0) };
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
  const pickSet = new Set(pick);
  const pakets = b.pakets?.filter((pk) => pickSet.has(pk.main) && pickSet.has(pk.drink));
  const { special: _special, pakets: _pakets, ...rest } = b;
  const base: BranchState = {
    ...(!on && b.special === dish ? rest : { ...rest, ...(b.special ? { special: b.special } : {}) }),
    menuPick: pick,
    ...(pakets && pakets.length > 0 ? { pakets } : {}),
  };
  return { ok: true, state: { ...s, branches: { ...s.branches, [id]: base } } };
}

/** Sets menu combos (Paket: 1 main + 1 drink, up to `paketSlots(b)` combos, §8.4). */
export function setPakets(s: GameState, id: BranchId, pakets: readonly MenuPaket[]): ActionResult {
  const b = s.branches[id];
  if (!b) return fail("noBranch");
  const onMenu = new Set(menuOf(b, s.menu));
  const cap = paketSlots(b);
  const clean: MenuPaket[] = [];
  const seenMain = new Set<DishId>();
  for (const pk of pakets) {
    if (DRINK_DISHES.has(pk.main) || !DRINK_DISHES.has(pk.drink)) return fail("noItem");
    if (!onMenu.has(pk.main) || !onMenu.has(pk.drink)) return fail("noItem");
    if (seenMain.has(pk.main)) continue;
    seenMain.add(pk.main);
    clean.push({ main: pk.main, drink: pk.drink });
    if (clean.length >= cap) break;
  }
  const { pakets: _old, ...rest } = b;
  const next: BranchState = clean.length > 0 ? { ...rest, pakets: clean } : rest;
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
  const earned = earn(s, gross, guests);
  // the crew gains experience for every guest served (§6.2)
  const b = earned.branches[branch];
  const g = guests > 0 && b ? { ...earned, branches: { ...earned.branches, [branch]: awardXp(b, guests) } } : earned;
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
    // record closed-day history for Kredit Usaha eligibility (§7.3.1)
    const operated = Object.keys(closed.statement.branches).length > 0;
    g = {
      ...g,
      recentNets: [...g.recentNets, closed.statement.net].slice(-7),
      openDays: operated ? g.openDays + 1 : g.openDays,
    };
    // a campaign that ran today is credited with the guests it brought (§7.4 report)
    g = creditCampaigns(g, closed.statement.day);
    // tonight's order for tomorrow, paid now (§9; the reorder assistant's balanced default until Persiapan has its controls)
    g = restockAll(g, closed.statement.day);
    // daily online loan repayment at 02:00 close (§7.3.1)
    g = payDailyLoans(g).state;
    // the night after Minggu, weekly installments fall due (§7.3, §7.3.1)
    if ((closed.statement.day - 1) % 7 === 6) g = payInstallment(g, closed.statement.day).state;
    // cash below zero after the close: Mode Pemulihan (§7.2)
    g = updateRecovery(g, closed.statement.day, true);
  }
  const delivered = deliverStock(g);
  return gameTime(delivered.worldMinutes).phase !== "tutup" ? disbursePendingLoans(delivered) : delivered;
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
    // storage slows spoilage (§6.1, §9: −20% per level, floor 0.2), modified by weather & cold storage (§4.8)
    const wm = calculateWeatherModifiers(weatherOn(g, def.id, day).actual, getWeatherCounters(b));
    const rate = spoilageRate(b.lots >= 2 ? level(b, "storage") : 0) * wm.spoilage;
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
  const wm = calculateWeatherModifiers(weatherOn(s, id, day).actual, getWeatherCounters(b));
  const tomorrow = (m: EventMods): EventMods => ({ ...m, arrivals: m.arrivals * wm.arrivals, cookSpeed: m.cookSpeed * wm.cookSpeed, drinks: wm.coldDrinks, terraceUsable: wm.terraceUsable });
  const analytic = overDay((m) => throughput(branchParams(all, s.menu, id, 1, tomorrow(m))).served);
  const neutral = overDay((m) => throughput(branchParams(all, s.menu, id, 1, m)).served);
  const scale = neutral > 0 ? analytic / neutral : wm.arrivals;
  // the analytic day errs low on purpose (§0.1 F); what the branch really sold is the floor
  const guests = Math.max(analytic, (b.demand ?? 0) * scale);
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
      const wm = calculateWeatherModifiers(weatherOn(g, def.id, day).actual, getWeatherCounters(b));
      const { stock: _held, ...all } = b;
      const onWeather = overDay((m) => throughput(branchParams(all, g.menu, def.id, 1, { ...m, arrivals: m.arrivals * wm.arrivals, cookSpeed: m.cookSpeed * wm.cookSpeed, drinks: wm.coldDrinks, terraceUsable: wm.terraceUsable })).served);
      const onNeutral = overDay((m) => throughput(branchParams(all, g.menu, def.id, 1, m)).served);
      const scale = onNeutral > 0 ? onWeather / onNeutral : Math.max(0.1, wm.arrivals);
      const seen = (line.guests + (line.missed ?? 0)) / Math.max(0.1, scale);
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
  const wm = calculateWeatherModifiers(weatherOn(s, id, day).actual, getWeatherCounters(b));
  const strength = campaignStrength(kind, day, b.lastCampaign);
  const boost = 1 + ((CAMPAIGNS[kind].effect.traffic ?? 1) - 1) * strength;
  const at = (m: EventMods, mult: number): EventMods => ({ ...m, arrivals: m.arrivals * wm.arrivals * mult, drinks: wm.coldDrinks, terraceUsable: wm.terraceUsable });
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

/** Stops an active campaign at a branch early (§7.2 recovery: always available). */
export function pauseCampaign(s: GameState, id: BranchId): ActionResult {
  const b = s.branches[id];
  const c = b?.campaign;
  if (!b || !c) return fail("noItem");
  const day = gameTime(s.worldMinutes).day;
  const report: CampaignReport = {
    id: c.id,
    endDay: Math.max(c.startDay, day),
    cost: c.cost,
    extraGuests: Math.round(c.extraGuests),
    contribution: Math.round(c.contribution),
  };
  const { campaign: _ended, ...rest } = b;
  return { ok: true, state: { ...s, branches: { ...s.branches, [id]: { ...rest, lastCampaign: report } } } };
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
      const wm = calculateWeatherModifiers(weatherOn(g, def.id, day).actual, getWeatherCounters(b));
      const served = (mult: number): number =>
        overDay((m) => throughput(branchParams(b, g.menu, def.id, 1, { ...m, arrivals: m.arrivals * wm.arrivals * mult, drinks: wm.coldDrinks, terraceUsable: wm.terraceUsable })).served);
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

  // Calculate current storage capacity (§9: storage facility → capacity)
  const storageLevel = level(b, "storage");
  const capacity = storageCapacity(storageLevel);
  const currentBatches = countBatchesByType(stock);

  const held: Record<string, number> = {};
  const prices: Record<string, number> = {};
  for (const ing of Object.values(INGREDIENTS)) {
    held[ing.id] = stockQty(stock, ing.id) + coming.filter((o) => o.ingredientId === ing.id).reduce((sum, o) => sum + o.qty, 0);
    // the price for tomorrow's market (§9.1 daily swing): the same on every load
    // (the supplier's ×price is applied by the reorder assistant)
    prices[ing.id] = ing.basePrice * (1 + dailySwing(`${s.sessionStartedAt}`, day + 1, ing.id) * SUPPLIERS[plan.supplier].volatility);
  }
  const lines = generateReorderSuggestions(forecastServings(s, id, day + 1), held, prices, plan.supplier, planSafety(plan));

  // Trim orders to fit capacity (§9: orders refused/trimmed when storage full)
  type ReorderLine = typeof lines[number];
  const trimmed: ReorderLine[] = [];
  const spaceLeft = {
    kering: capacity.kering - currentBatches.kering,
    dingin: capacity.dingin - currentBatches.dingin,
    beku: capacity.beku - currentBatches.beku,
  };
  for (const line of lines) {
    const ing = INGREDIENTS[line.ingredientId];
    if (!ing) continue;
    const storageType = ing.storage;
    if (spaceLeft[storageType] > 0) {
      // One batch per ingredient order
      trimmed.push(line);
      spaceLeft[storageType]--;
    }
    // else: order skipped, storage full
  }

  // Check minimum order after trimming
  const total = trimmed.reduce((sum, l) => sum + l.totalCost, 0);
  const min = SUPPLIERS[plan.supplier].minOrder;
  const scale = total > 0 && total < min ? min / total : 1;

  // counted goods (eggs) come whole; weighed ones to the hundredth
  const qty = (l: ReorderLine): number =>
    INGREDIENTS[l.ingredientId].unit === "butir" ? Math.ceil(l.recommendedQty * scale - 1e-9) : Math.ceil(l.recommendedQty * scale * 100 - 1e-9) / 100;
  return trimmed.map((l) => createPurchaseOrder(`${id}-${day}-${plan.supplier}-${l.ingredientId}`, plan.supplier, l.ingredientId, qty(l), l.unitPrice, day));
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
    const wm = calculateWeatherModifiers(weatherOn(g, def.id, t.day).actual, getWeatherCounters(b));
    for (const order of b.incoming) {
      if (order.status === "late" && sinceDawn < LATE_MINUTES) {
        still.push(order);
        continue;
      }
      const slipRng = seeded(`${s.sessionStartedAt}|slip|${order.orderId}`)();
      if (order.supplierId !== "agen" && order.status === "pending" && t.day >= order.expectedDeliveryDay && sinceDawn < LATE_MINUTES && wm.deliverySlipChance > 0 && slipRng < wm.deliverySlipChance) {
        still.push({ ...order, status: "late" });
        continue;
      }
      const check = shouldDeliver(order, t.day, seeded(`${s.sessionStartedAt}|delivery|${order.orderId}`)());
      if (!check.deliver) {
        still.push(check.order);
        continue;
      }
      const ing = INGREDIENTS[order.ingredientId];
      const stockLimitRng = seeded(`${s.sessionStartedAt}|stockLimit|${order.orderId}`)();
      const { batch } = deliverOrder(check.order, t.day, ing.shelfLifeDays, qualityVariance(`${s.sessionStartedAt}`, order), stockLimitRng);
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
  return { ...ev, arrivals: ev.arrivals * w.arrivals * campaignMods(s, id), drinks: (ev.drinks ?? 1) * (w.drinks ?? 1), guestBoost: campaignGuests(s, id), terraceUsable: w.terraceUsable ?? true };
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

/** Today's weather alone as modifiers, mitigated by owned counters (§4.8). */
export function weatherMods(s: GameState, id: BranchId): EventMods {
  const b = s.branches[id];
  const wm = calculateWeatherModifiers(weatherOn(s, id).actual, b ? getWeatherCounters(b) : {});
  return { arrivals: wm.arrivals, cookSpeed: wm.cookSpeed, drinks: wm.coldDrinks, terraceUsable: wm.terraceUsable };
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

/** Deducts ingredients consumed while away when claiming an `OfflineResult` (§7.6, §9). */
export function applyOfflineStock(s: GameState, report: OfflineResult): GameState {
  let branches: Partial<Record<BranchId, BranchState>> | undefined;
  for (const [id, r] of Object.entries(report.branches) as [BranchId, OfflineBranch][]) {
    if (r.remainingStock === undefined) continue;
    const b = s.branches[id];
    if (!b) continue;
    branches ??= { ...s.branches };
    branches[id] = { ...b, stock: r.remainingStock };
  }
  return branches ? { ...s, branches } : s;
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
  // Night phases (Malam, Larut) apply ambience/lighting appeal and electricity cost (§4)
  const isNight = isNightPhase(s.worldMinutes);
  const gross = ratePerMin(b, s.menu, id, 1, mods, isNight) - cogsPerMin(b, s.menu, id, mods, false, isNight);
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
