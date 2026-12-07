/**
 * Tycoon economy math. Pure functions over plain state.
 *
 * The visual simulation in the active branch and the analytic estimate used
 * for background branches / offline earnings share these same parameters, so
 * the "income per minute" the player sees roughly matches what the sim pays.
 */

import { starMult } from "./progression";
import { branchRating, ratingFactor } from "./rating";
import { ambienceMult, type BranchLook } from "./designCatalog";
import {
  BRANCH_BY_ID,
  DISHES,
  DISH_BY_ID,
  FACILITY_BY_ID,
  LOTS,
  dishWeight,
  localPriceMult,
  STAFF,
  type BranchId,
  type DishDef,
  type DishId,
  type FacilityId,
  type LotNumber,
  type StaffRole,
} from "./data";
import type { StockBatch, StockOutPolicy } from "./ingredients";

export interface BranchState {
  /** Number of lots owned, 1..4. Lots are bought in order. */
  readonly lots: number;
  readonly facilities: Readonly<Partial<Record<FacilityId, number>>>;
  readonly chefs: number;
  readonly waiters: number;
  /** The player's own look and layout for this branch (designCatalog.ts). */
  readonly look?: BranchLook;
  /** Newest guest reviews, 1–5★ (rating.ts); the branch rating and its pull on arrivals come from these. */
  readonly reviews?: readonly number[];
  /** Runs from the owner's home kitchen (the Jualan dari rumah start, §7.1): no rent on its first lot. */
  readonly homeKitchen?: boolean;
  /** Closed for now by the player (§7.2 recovery): no guests and no wages; rent and upkeep continue. */
  readonly paused?: boolean;
  /** Each dish's price tier at this branch (§5.4); a dish not listed is Normal. */
  readonly priceTiers?: Readonly<Partial<Record<DishId, PriceTier>>>;
  /** Ingredient stock batches (§9 T2 MVP); empty array = no stock tracking yet. */
  readonly stock?: readonly StockBatch[];
  /** Stock-out policy per dish (§9); default "stop_selling". */
  readonly stockOutPolicy?: Readonly<Partial<Record<DishId, StockOutPolicy>>>;
}

/** A dish's price tier (gameplay-loop.md §5.4), chosen per branch. */
export type PriceTier = "murah" | "normal" | "mahal";

/**
 * Tuning (§5.4): the price multiplier and the satisfaction a guest gets from the price.
 * Ingredients cost the same at any tier, so Mahal earns more per plate and Murah less;
 * guests answer through the budget (fewer above it) and their reviews.
 */
export const PRICE_TIERS: Readonly<Record<PriceTier, { readonly price: number; readonly satisfaction: number }>> = {
  murah: { price: 0.8, satisfaction: 5 },
  normal: { price: 1, satisfaction: 0 },
  mahal: { price: 1.25, satisfaction: -5 },
};

/** Stars at which a dish is good enough that Mahal no longer disappoints guests (§5.5). */
export const MAHAL_OK_STARS = 3;

export function tierOf(b: BranchState, dish: DishId): PriceTier {
  return b.priceTiers?.[dish] ?? "normal";
}

/** The price multiplier a dish sells at in this branch. */
export function tierPrice(b: BranchState, dish: DishId): number {
  return PRICE_TIERS[tierOf(b, dish)].price;
}

/** What the dish's price adds to or takes from a guest's satisfaction (Mahal is fine at 3★+). */
export function tierSatisfaction(b: BranchState, dish: DishId, stars: number): number {
  const t = tierOf(b, dish);
  return t === "mahal" && stars >= MAHAL_OK_STARS ? 0 : PRICE_TIERS[t].satisfaction;
}

export type MenuState = Readonly<Partial<Record<DishId, number>>>;

/** Multipliers from a branch's active events (disasters.ts `eventMods`); GDD §0.1 C. */
export interface EventMods {
  readonly arrivals: number;
  readonly cookSpeed: number;
}

export const NO_MODS: EventMods = { arrivals: 1, cookSpeed: 1 };

/** Seconds a guest spends eating once food arrives. */
export const EAT_SEC = 7;
/** Seconds of walking in/out and ordering per guest (sim average). */
export const SEAT_OVERHEAD_SEC = 9;
/** Seconds a waiter needs per delivery at speed 1. */
export const DELIVER_SEC = 6;
/** Base guests per minute walking in when the restaurant is open. */
export const BASE_ARRIVALS_PER_MIN = 6;
export const VIP_PRICE_MULT = 1.5;
export const OFFLINE_BASE_RATE = 0.4;
/** Price added by each recipe level (§8.1). */
export const DISH_LEVEL_PRICE = 0.08;

/**
 * What guests will spend (gameplay-loop.md §5.4, a first version before price tiers and
 * guest types): an average bill above the budget loses guests, so a price that only goes up
 * can lower profit (player decision, T1f).
 */
export const GUEST_BUDGET = {
  /**
   * What guests will pay over the menu's own base prices, × the location's multiplier: a
   * menu of Es Teh and Nasi Goreng (Rp9.5k on average) gives a Kemang budget of about Rp13k,
   * and a pricier dish brings a matching budget, so a bigger menu is never punished.
   */
  tolerance: 1.35,
  /** Budget added per rating star above 3.5 (a well-loved warung can charge more). */
  perStar: 0.15,
  /** How much of the venue's price lift (interior, storage, restroom, decor) and of the menu's stars wealthier guests follow. */
  standardPower: 0.5,
  /** How sharply guests fall away above the budget: arrivals × (budget / bill)^elasticity. */
  elasticity: 2,
} as const;

/**
 * The guests' budget for this branch, and the share of guests who still come at this average
 * bill. `menuBase` is the menu's average base price (level 1, before any multiplier).
 */
export function priceDemand(avgBill: number, menuBase: number, branch: BranchId, rating: number, venueMult: number, starQuality: number): { budget: number; factor: number } {
  const standard = Math.pow(venueMult * starQuality, GUEST_BUDGET.standardPower);
  const ratingAdj = Math.max(0.5, 1 + GUEST_BUDGET.perStar * (rating - 3.5));
  // fully in step with the menu: a weaker link traps a warung whose recipe levels (which can't be
  // undone) priced it out, until price tiers give the player a way back (§5.4, T2)
  const budget = menuBase * GUEST_BUDGET.tolerance * BRANCH_BY_ID[branch].mult * ratingAdj * standard;
  const factor = avgBill <= budget || avgBill <= 0 ? 1 : Math.pow(budget / avgBill, GUEST_BUDGET.elasticity);
  return { budget, factor };
}
export const OFFLINE_BASE_CAP_HOURS = 2;

/** Tuning for night-time electricity cost (§4). */
export const ELECTRICITY_BASE = 120; // Rp per minute

/**
 * Night appeal factor (§4): lighting quality and ambience during Malam and Larut.
 * Ambience counts double at night, and poorly lit warungs suffer a penalty.
 * Returns 1.0 during day phases (Pagi, Siang, Sore).
 */
export function nightAppealFactor(interior: number, terrace: number, ambienceMult: number, isNight: boolean): number {
  if (!isNight) return 1.0;

  // Light level 0-4 based on interior and terrace lighting (§4 line 875)
  const lightLevel = Math.min(4, Math.floor(interior / 3) + Math.floor(terrace / 2));

  // Lighting factor: 0.8 (dark) to 1.2 (well-lit) (§4 line 876)
  const lightingFactor = 0.8 + 0.1 * lightLevel;

  // At night, ambience counts double (applies to the ambience multiplier)
  // A well-lit, decorated warung gets up to +20% at night
  // A bare, dark warung gets -20% at night
  return lightingFactor * ambienceMult;
}

/**
 * Electricity cost per minute during night phases (§4 line 877).
 * Base cost × branch multiplier × (1 + lightLevel).
 */
export function electricityCost(interior: number, terrace: number, branchMult: number, isNight: boolean): number {
  if (!isNight) return 0;

  const lightLevel = Math.min(4, Math.floor(interior / 3) + Math.floor(terrace / 2));
  return ELECTRICITY_BASE * branchMult * (1 + lightLevel);
}

export function emptyBranch(): BranchState {
  return { lots: 1, facilities: {}, chefs: 0, waiters: 0 };
}

export function level(b: BranchState, id: FacilityId): number {
  return b.facilities[id] ?? 0;
}

export function facilityCost(id: FacilityId, currentLevel: number, branch: BranchId): number {
  const def = FACILITY_BY_ID[id];
  return Math.round(def.baseCost * Math.pow(def.growth, currentLevel) * BRANCH_BY_ID[branch].mult);
}

export function lotCost(lot: LotNumber, branch: BranchId): number {
  const def = LOTS[lot - 1];
  if (!def) return Number.POSITIVE_INFINITY;
  return Math.round(def.baseCost * BRANCH_BY_ID[branch].mult);
}

export function hireCost(role: StaffRole, currentCount: number, branch: BranchId): number {
  const def = STAFF[role];
  return Math.round(def.baseCost * Math.pow(def.growth, currentCount) * BRANCH_BY_ID[branch].mult);
}

/** Max staff of a role the branch can employ right now. */
export function staffCap(role: StaffRole, b: BranchState): number {
  if (role === "chef") return Math.min(STAFF.chef.max, level(b, "kitchen"));
  return STAFF.waiter.max;
}

export function dishPrice(dish: DishDef, lvl: number): number {
  if (lvl <= 0) return 0;
  // +8% per level, and ×STAR_MULT for each star (levels 5, 10, 15, 20, 25): a recipe level
  // raises quality more than price, so prices stay in guests' budgets (gameplay-loop.md §8.1)
  return Math.round(dish.basePrice * (1 + DISH_LEVEL_PRICE * (lvl - 1)) * starMult(lvl));
}

/** Cost to go from `lvl` → `lvl + 1` (lvl 0 = unlock). */
export function dishUpgradeCost(dish: DishDef, lvl: number): number {
  if (lvl <= 0) return dish.unlockCost;
  return Math.round(dish.upgradeBase * Math.pow(1.55, lvl - 1));
}

export function unlockedDishes(menu: MenuState): DishId[] {
  return DISHES.filter((d) => (menu[d.id] ?? 0) > 0).map((d) => d.id);
}

export interface SeatCounts {
  readonly dining: number;
  readonly vip: number;
  readonly terrace: number;
  readonly total: number;
}

export function seatCounts(b: BranchState): SeatCounts {
  const dining = level(b, "dining") * 2;
  const vip = b.lots >= 2 ? level(b, "vip") * 2 : 0;
  const terrace = b.lots >= 3 ? level(b, "terrace") * 2 : 0;
  return { dining, vip, terrace, total: dining + vip + terrace };
}

export type MissingCode = "kitchen" | "dining" | "chef" | "waiter";

export function missingToOpen(b: BranchState): MissingCode[] {
  const missing: MissingCode[] = [];
  if (level(b, "kitchen") < 1) missing.push("kitchen");
  if (level(b, "dining") < 1) missing.push("dining");
  if (b.chefs < 1) missing.push("chef");
  if (b.waiters < 1) missing.push("waiter");
  return missing;
}

export function isOpen(b: BranchState): boolean {
  return missingToOpen(b).length === 0 && !b.paused;
}

export interface BranchParams {
  readonly open: boolean;
  readonly arrivalsPerMin: number;
  /** Multiplier on cooking speed (higher = faster). */
  readonly cookSpeed: number;
  /** Multiplier on staff walking / delivery speed. */
  readonly staffSpeed: number;
  /** Multiplier on dish prices (interior, storage, city, tips). */
  readonly priceMult: number;
  readonly activeChefs: number;
  readonly waiters: number;
  readonly seats: SeatCounts;
  readonly avgPrice: number;
  readonly avgCookSec: number;
  /** What the branch's guests will spend per visit (§5.4). */
  readonly budget: number;
  /** Share of guests who still come at today's average bill (1 at or under budget). */
  readonly demandFactor: number;
  /** Variety bonus on arrivals from the number of available dishes (§5.2, T2). */
  readonly varietyFactor: number;
}

/**
 * `bonus` multiplies every price: the player's reputation bonus (progression.ts).
 * `mods` carries active events; the live sim, background income and the HUD all pass them.
 */
export function branchParams(b: BranchState, menu: MenuState, branch: BranchId, bonus = 1, mods: EventMods = NO_MODS): BranchParams {
  const dishes = unlockedDishes(menu).map((id) => DISH_BY_ID[id]);
  // Guests favour the local specialty and it sells for more, so weight the average the same way the sim does.
  const weightSum = dishes.reduce((s, d) => s + dishWeight(branch, d.id), 0);
  const avgPrice =
    weightSum === 0
      ? 0
      : dishes.reduce((s, d) => s + dishPrice(d, menu[d.id] ?? 0) * tierPrice(b, d.id) * localPriceMult(branch, d.id) * dishWeight(branch, d.id), 0) /
        weightSum;
  // cook time weighted like dish choice, so the estimate matches the sim's menu mix (A2-008)
  const avgCookSec = weightSum === 0 ? 0 : dishes.reduce((s, d) => s + d.cookSec * dishWeight(branch, d.id), 0) / weightSum;

  const has2 = b.lots >= 2;
  const has3 = b.lots >= 3;
  const has4 = b.lots >= 4;

  // Use rebalanced logarithmic curves for better progression feel
  // (front-loaded benefits, visible diminishing returns)
  const parkingMult = has3 ? 1 + 0.6 * Math.log2(level(b, "parking") + 1) : 1;
  const billboardMult = has4 ? 1 + 0.5 * Math.log2(level(b, "billboard") + 1) : 1;
  const interiorArrivalsMult = 1 + 0.12 * Math.log2(level(b, "interior") + 1);

  // a well-rated warung draws more guests, a badly rated one fewer (gameplay-loop.md §5.2)
  const rating = branchRating(b.reviews);
  const ratingMult = ratingFactor(rating);

  const staffSpeed = has4 ? 1 + 0.35 * Math.log2(level(b, "staffroom") + 1) : 1;
  const cookSpeed = (1 + 0.4 * Math.log2(level(b, "tools") + 1)) * staffSpeed * mods.cookSpeed;

  const interiorPriceMult = 1 + 0.25 * Math.log2(level(b, "interior") + 1);
  const storageMult = has2 ? 1 + 0.08 * level(b, "storage") : 1; // Keep linear (max 3 levels)
  const restroomMult = has2 ? 1 + 0.1 * level(b, "restroom") : 1; // Keep linear (max 3 levels)

  // decor ambience: diminishing returns, capped at +15% (designCatalog.ts)
  const venueMult = interiorPriceMult * storageMult * restroomMult * ambienceMult(b.look);
  const priceMult = venueMult * BRANCH_BY_ID[branch].mult * bonus;

  // guests past their budget stay away (§5.4): the bill against what this crowd spends
  const starQuality = weightSum === 0 ? 1 : dishes.reduce((s, d) => s + starMult(menu[d.id] ?? 0) * dishWeight(branch, d.id), 0) / weightSum;
  // the menu's own base prices (specialty included), so a pricier dish brings a matching budget
  const menuBase = weightSum === 0 ? 0 : dishes.reduce((s, d) => s + d.basePrice * localPriceMult(branch, d.id) * dishWeight(branch, d.id), 0) / weightSum;
  const demand = priceDemand(avgPrice * priceMult, menuBase, branch, rating, venueMult, starQuality);

  // variety raises arrivals instead of averaging bills down (§5.2): 1 + 0.06 × (availableDishes − 1)
  const varietyFactor = 1 + 0.06 * Math.max(0, dishes.length - 1);
  const arrivalsPerMin =
    BASE_ARRIVALS_PER_MIN * parkingMult * billboardMult * interiorArrivalsMult * ratingMult * varietyFactor * demand.factor * mods.arrivals;

  return {
    open: isOpen(b) && dishes.length > 0,
    arrivalsPerMin,
    cookSpeed,
    staffSpeed,
    priceMult,
    activeChefs: Math.min(b.chefs, level(b, "kitchen")),
    waiters: b.waiters,
    seats: seatCounts(b),
    avgPrice,
    avgCookSec,
    budget: demand.budget,
    demandFactor: demand.factor,
    varietyFactor,
  };
}

/** Bill paid by one guest for one dish. */
export function guestBill(dishBasePrice: number, params: BranchParams, vip: boolean): number {
  return Math.round(dishBasePrice * params.priceMult * (vip ? VIP_PRICE_MULT : 1));
}

export interface Throughput {
  readonly arrivals: number;
  readonly seating: number;
  readonly kitchen: number;
  readonly service: number;
  readonly served: number;
  readonly bottleneck: "arrivals" | "seating" | "kitchen" | "service" | "closed";
}

/** Guests per minute each stage can handle; served = the slowest stage. */
export function throughput(p: BranchParams): Throughput {
  if (!p.open) {
    return { arrivals: 0, seating: 0, kitchen: 0, service: 0, served: 0, bottleneck: "closed" };
  }
  const cookSec = p.avgCookSec / p.cookSpeed;
  const deliverSec = DELIVER_SEC / p.staffSpeed;
  const seatSec = SEAT_OVERHEAD_SEC + cookSec + deliverSec + EAT_SEC;
  const stages = {
    arrivals: p.arrivalsPerMin,
    seating: (p.seats.total * 60) / seatSec,
    kitchen: (p.activeChefs * 60) / cookSec,
    service: (p.waiters * 60) / deliverSec,
  };
  let bottleneck: Throughput["bottleneck"] = "arrivals";
  let served = stages.arrivals;
  for (const key of ["seating", "kitchen", "service"] as const) {
    if (stages[key] < served) {
      served = stages[key];
      bottleneck = key;
    }
  }
  return { ...stages, served, bottleneck };
}

/** Estimated rupiah per minute for a branch. */
export function ratePerMin(b: BranchState, menu: MenuState, branch: BranchId, bonus = 1, mods: EventMods = NO_MODS): number {
  const p = branchParams(b, menu, branch, bonus, mods);
  const t = throughput(p);
  if (t.served <= 0) return 0;
  const vipShare = p.seats.total > 0 ? p.seats.vip / p.seats.total : 0;
  const avgBill = p.avgPrice * p.priceMult * (1 + vipShare * (VIP_PRICE_MULT - 1));
  return t.served * avgBill;
}

export function offlineCapHours(b: BranchState): number {
  return OFFLINE_BASE_CAP_HOURS + 3 * (b.lots >= 4 ? level(b, "office") : 0);
}

export function offlineRateFactor(b: BranchState): number {
  return OFFLINE_BASE_RATE + 0.15 * (b.lots >= 4 ? level(b, "office") : 0);
}
