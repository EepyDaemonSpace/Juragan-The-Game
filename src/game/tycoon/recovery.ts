/**
 * Cash flow, reserve and recovery (gameplay-loop.md §7.2, Tier 1g): the ways a warung that
 * runs short of cash can cut back or raise money, and the plan the game recommends. A bad
 * week is always recoverable by sensible actions; a save is never deleted.
 */
import { CLOCK, gameTime } from "./calendar";
import { rosterOf, weakestOf } from "./staff";
import { BRANCHES, BRANCH_BY_ID, FACILITY_BY_ID, type BranchId, type DishId, type FacilityId, type StaffRole } from "./data";
import { branchParams, facilityCost, isOpen, level, menuOf, throughput, type BranchState } from "./economy";
import type { T2Campaign } from "./campaigns";
import { COSTS, dailyCosts, guestCosts } from "./ledger";
import { chainDayNet } from "./estimate";
import { orderCost, orderPlanOf } from "./state";
import { SUPPLIERS } from "./suppliers";
import {
  RECOVERY,
  applyBankLoan,
  bankEligibility,
  branchNetPerMin,
  dismiss,
  fail,
  fixedCostsPerDay,
  pauseCampaign,
  setOnMenu,
  setOrderPlan,
  updateRecovery,
  type ActionResult,
  type GameState,
  type Loan,
} from "./state";

/** Tuning (§7.2, §7.3). */
export const RESCUE = {
  /** Selling equipment returns this share of what the level cost. */
  sellBack: 0.5,
  /** A rescue loan covers the deficit plus this many days of fixed costs, rounded up to Rp100k. */
  cushionDays: 2,
  /** Its one fixed fee (no interest), shown in full before accepting. */
  fee: 0.1,
  /** Repaid in this many weekly installments, alongside any family loan. */
  weeks: 4,
} as const;

/** Facilities sold first in a recovery plan: they add price or comfort, not seats or stoves. */
const NON_CAPACITY: readonly FacilityId[] = ["interior", "tools", "storage", "restroom", "billboard", "parking", "office", "staffroom"];

const dayMinutes = CLOCK.dayLengthSec / 60;

function today(s: GameState): number {
  return gameTime(s.worldMinutes).day;
}

/** Recovery may end after a move that raised cash or cut costs. */
function settle(s: GameState): GameState {
  return updateRecovery(s, today(s), false);
}

function withBranch(s: GameState, id: BranchId, b: BranchState, cash: number): GameState {
  return { ...s, money: s.money + cash, branches: { ...s.branches, [id]: b } };
}

/** What selling one level of a facility returns. */
export function sellValue(id: FacilityId, currentLevel: number, branch: BranchId): number {
  return currentLevel <= 0 ? 0 : Math.round(RESCUE.sellBack * facilityCost(id, currentLevel - 1, branch));
}

/** Whether a level can be sold: the warung keeps a stove and a table, and every cook keeps a stove. */
function canSell(b: BranchState, id: FacilityId): boolean {
  const lvl = level(b, id);
  if (lvl <= 0) return false;
  if (id === "kitchen") return lvl - 1 >= 1 && b.chefs <= lvl - 1;
  if (id === "dining") return lvl - 1 >= 1;
  return true;
}

/** Sells one level of equipment for half what it cost (§7.2: always available, not only in recovery). */
export function sellFacility(s: GameState, branchId: BranchId, id: FacilityId): ActionResult {
  const b = s.branches[branchId];
  if (!b) return fail("noBranch");
  if (level(b, id) <= 0) return fail("noItem");
  if (!canSell(b, id)) return fail("keepOne");
  const lvl = level(b, id);
  const facilities = { ...b.facilities, [id]: lvl - 1 };
  if (lvl - 1 === 0) delete facilities[id];
  return { ok: true, state: settle(withBranch(s, branchId, { ...b, facilities }, sellValue(id, lvl, branchId))) };
}

/** Closes a branch for now, or opens it again (§7.2): closed, it has no guests and no wages, but rent and upkeep continue. */
export function setPaused(s: GameState, branchId: BranchId, paused: boolean): ActionResult {
  const b = s.branches[branchId];
  if (!b) return fail("noBranch");
  const next: BranchState = paused ? { ...b, paused: true } : (({ paused: _p, ...rest }) => rest)(b);
  return { ok: true, state: settle(withBranch(s, branchId, next, 0)) };
}

/**
 * Whether closing this branch would close the last one open (§7.2, §14 T1-8): all income
 * stops while rent and upkeep go on, so the finance sheet asks first.
 */
export function isLastOpen(s: GameState, branchId: BranchId): boolean {
  const open = BRANCHES.filter((d) => s.branches[d.id] && !s.branches[d.id]?.paused).map((d) => d.id);
  return open.length === 1 && open[0] === branchId;
}

/** The rescue loan on offer now: what it pays out and what it costs in total. */
export function rescueOffer(s: GameState): { amount: number; total: number; installment: number } {
  const need = Math.max(0, -s.money) + RESCUE.cushionDays * fixedCostsPerDay(s);
  const amount = Math.max(100_000, Math.ceil(need / 100_000) * 100_000);
  const total = Math.round(amount * (1 + RESCUE.fee));
  return { amount, total, installment: Math.ceil(total / RESCUE.weeks) };
}

/** Takes the rescue loan: only in recovery, once per episode; it sits as its own row in `loans` (§7.2, §7.3.1). */
export function rescueLoan(s: GameState): ActionResult {
  if (!s.recovery) return fail("notInRecovery");
  if (s.recovery.rescueUsed) return fail("rescueUsed");
  const o = rescueOffer(s);
  const day = gameTime(s.worldMinutes).day;
  const id = s.loans.some((l) => l.id === "rescue") ? `rescue-${day}` : "rescue";
  const loan: Loan = {
    id,
    type: "rescue",
    principal: o.amount,
    balance: o.total,
    installment: o.installment,
    delaysLeft: 0,
  };
  return { ok: true, state: settle({ ...s, money: s.money + o.amount, loans: [...s.loans, loan], recovery: { ...s.recovery, rescueUsed: true } }) };
}

/** One recommended move in the recovery plan (§7.2). */
export type RecoveryAction =
  | { readonly kind: "pause"; readonly branch: BranchId; readonly perDay: number }
  | { readonly kind: "dismiss"; readonly branch: BranchId; readonly role: StaffRole; readonly perDay: number }
  | { readonly kind: "sell"; readonly branch: BranchId; readonly facility: FacilityId; readonly cash: number }
  | { readonly kind: "supplier"; readonly branch: BranchId; readonly perDay: number }
  | { readonly kind: "shrink-menu"; readonly branch: BranchId; readonly dish: DishId; readonly perDay: number }
  | { readonly kind: "stop-campaign"; readonly branch: BranchId; readonly id: T2Campaign; readonly perDay: number }
  | { readonly kind: "bank-loan"; readonly limit: number }
  | { readonly kind: "rescue"; readonly cash: number; readonly total: number };

/** Guests a branch serves in a full day at normal traffic. */
function guestsPerDay(s: GameState, id: BranchId, b: BranchState): number {
  return throughput(branchParams(b, s.menu, id)).served * dayMinutes;
}

/** Up to three recommended moves, the strongest first: close a losing branch, let idle staff go, sell equipment, then a rescue loan. */
export function recoveryPlan(s: GameState, now: number = Date.now()): RecoveryAction[] {
  const open = BRANCHES.filter((def) => {
    const b = s.branches[def.id];
    return b && isOpen(b);
  });
  const pauses: RecoveryAction[] = [];
  const dismissals: RecoveryAction[] = [];
  const switches: RecoveryAction[] = [];
  const shrinks: RecoveryAction[] = [];
  const stops: RecoveryAction[] = [];
  let sell: RecoveryAction | null = null;
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b) continue;
    const c = dailyCosts(b, def.id);
    if (isOpen(b)) {
      // a branch that loses more open than its rent and upkeep cost while closed (keep one open)
      const net = branchNetPerMin(s, def.id, now) * dayMinutes;
      const closedCost = c.rent + c.maintenance;
      if (open.length > 1 && -net > closedCost) pauses.push({ kind: "pause", branch: def.id, perDay: -net - closedCost });
      // staff beyond the day's guests: their wage, less any overtime the others pick up
      const guests = guestsPerDay(s, def.id, b);
      for (const role of ["chef", "waiter"] as const) {
        const count = role === "chef" ? b.chefs : b.waiters;
        if (count <= 1) continue;
        const fewer = role === "chef" ? { ...b, chefs: count - 1 } : { ...b, waiters: count - 1 };
        const overtime = guestCosts(fewer, def.id, guests, 1).overtime - guestCosts(b, def.id, guests, 1).overtime;
        const perDay = (weakestOf(rosterOf(b), role)?.baseWage ?? COSTS.wagePerDay[role]) * BRANCH_BY_ID[def.id].mult - overtime;
        if (perDay > 0) dismissals.push({ kind: "dismiss", branch: def.id, role, perDay });
      }
      // T2 supplier switch (§7.2): switching from agen (1.0×) to pasar (0.85×) saves ~15% of COGS
      const plan = orderPlanOf(b);
      if (b.stock && plan.supplier === "agen") {
        const { stock: _held, ...stocked } = b;
        const p = branchParams(stocked, s.menu, def.id);
        const estGuests = throughput(p).served * dayMinutes;
        const estCogs = estGuests * COSTS.ingredientShare * p.avgPrice;
        const save = Math.round(estCogs * (1 - SUPPLIERS.pasar.priceMult));
        if (save > 0) switches.push({ kind: "supplier", branch: def.id, perDay: save });
      }
      // T2 shrink menu (§7.2): drop an extra dish when doing so improves chain net profit or cuts nightly restock cost
      const onMenu = menuOf(b, s.menu);
      if (onMenu.length > 1) {
        const baseNet = chainDayNet(s).kept;
        const baseOrder = b.stock ? orderCost(s, def.id, plan) : 0;
        let bestDish: { dish: DishId; gain: number } | null = null;
        for (const dish of onMenu) {
          const r = setOnMenu(s, def.id, dish, false);
          if (!r.ok) continue;
          const netGain = Math.round(chainDayNet(r.state).kept - baseNet);
          const orderSave = b.stock ? Math.max(0, baseOrder - orderCost(r.state, def.id, plan)) : 0;
          const gain = Math.max(netGain, orderSave);
          if (gain > 0 && (!bestDish || gain > bestDish.gain)) bestDish = { dish, gain };
        }
        if (bestDish) shrinks.push({ kind: "shrink-menu", branch: def.id, dish: bestDish.dish, perDay: bestDish.gain });
      }
      // T2 pause marketing (§7.2): stop an active campaign when cash is short or over capacity
      if (b.campaign && (s.recovery || branchParams(b, s.menu, def.id).arrivalsPerMin > guests / dayMinutes)) {
        stops.push({ kind: "stop-campaign", branch: def.id, id: b.campaign.id, perDay: 1 });
      }
    }
    // the dearest level that adds no seats or stoves
    for (const id of NON_CAPACITY) {
      if (!FACILITY_BY_ID[id] || !canSell(b, id)) continue;
      const cash = sellValue(id, level(b, id), def.id);
      if (!sell || (sell.kind === "sell" && cash > sell.cash)) sell = { kind: "sell", branch: def.id, facility: id, cash };
    }
  }
  const byValue = (a: RecoveryAction, b: RecoveryAction): number => ("perDay" in b ? b.perDay : 0) - ("perDay" in a ? a.perDay : 0);
  const plan: RecoveryAction[] = [
    ...pauses.sort(byValue).slice(0, 1),
    ...dismissals.sort(byValue).slice(0, 1),
    ...shrinks.sort(byValue).slice(0, 1),
    ...switches.sort(byValue).slice(0, 1),
  ];
  if (sell) plan.push(sell);
  const bank = bankEligibility(s);
  if (bank.eligible && bank.limit >= 100_000) {
    plan.push({ kind: "bank-loan", limit: bank.limit });
  } else if (s.recovery && !s.recovery.rescueUsed) {
    const o = rescueOffer(s);
    plan.push({ kind: "rescue", cash: o.amount, total: o.total });
  }
  plan.push(...stops, ...dismissals.slice(1));
  return plan.slice(0, 3);
}

/** Carries out one recommended move. */
export function applyRecoveryAction(s: GameState, a: RecoveryAction): ActionResult {
  switch (a.kind) {
    case "pause":
      return setPaused(s, a.branch, true);
    case "dismiss": {
      const r = dismiss(s, a.branch, a.role);
      return r.ok ? { ok: true, state: settle(r.state) } : r;
    }
    case "sell":
      return sellFacility(s, a.branch, a.facility);
    case "supplier":
      return setOrderPlan(s, a.branch, { ...orderPlanOf(s.branches[a.branch]!), supplier: "pasar" });
    case "shrink-menu":
      return setOnMenu(s, a.branch, a.dish, false);
    case "stop-campaign":
      return pauseCampaign(s, a.branch);
    case "bank-loan": {
      const amount = Math.max(100_000, Math.floor((a.limit * 0.5) / 100_000) * 100_000);
      return applyBankLoan(s, Math.min(a.limit, amount), 8);
    }
    case "rescue":
      return rescueLoan(s);
  }
}

/** The three biggest running costs across the chain for a full day, for the low-cash warning (§7.2). */
export function biggestCosts(s: GameState): { line: "wages" | "rent" | "utilities" | "maintenance"; amount: number }[] {
  const sums = { wages: 0, rent: 0, utilities: 0, maintenance: 0 };
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b || (!isOpen(b) && !b.paused)) continue;
    const c = dailyCosts(b, def.id);
    if (!b.paused) {
      sums.wages += c.wages;
      sums.utilities += c.utilities;
    }
    sums.rent += c.rent;
    sums.maintenance += c.maintenance;
  }
  return (Object.entries(sums) as [keyof typeof sums, number][])
    .map(([line, amount]) => ({ line, amount }))
    .filter((x) => x.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);
}

/** Days of fixed costs the cash covers (Infinity with none). */
export function cashDays(s: GameState): number {
  const fixed = fixedCostsPerDay(s);
  return fixed > 0 ? s.money / fixed : Infinity;
}

/** Cash under the reserve, but not yet in recovery: the low-cash warning (§7.2). */
export function lowCash(s: GameState): boolean {
  return !s.recovery && cashDays(s) < RECOVERY.reserveWarnDays;
}

/** What the cash chip warns about (§3.7 U2), most serious first: red for recovery and low cash, amber for a branch closed for now. */
export type CashAlert = "recovery" | "low" | "paused";

/** The cash chip's warning, or null when there is nothing to warn about. */
export function cashAlert(s: GameState): CashAlert | null {
  if (s.recovery) return "recovery";
  if (lowCash(s)) return "low";
  return BRANCHES.some((d) => s.branches[d.id]?.paused) ? "paused" : null;
}
