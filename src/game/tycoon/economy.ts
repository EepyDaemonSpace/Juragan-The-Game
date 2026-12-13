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
  STORAGE,
  dishWeight,
  localPriceMult,
  STAFF,
  type BranchId,
  type DishDef,
  type DishId,
  type FacilityId,
  type LotNumber,
  type StaffRole,
  type StaffMember,
} from "./data";
import { crewAvgSpeed } from "./staff";
import { servingsInStock, type StockBatch, type StockOutPolicy, type StorageType } from "./ingredients";
import type { OrderPlan, PurchaseOrder } from "./suppliers";
import type { CampaignReport, RunningCampaign } from "./campaigns";
import { COLD_DRINKS } from "./weather";
import { CLOCK, PHASES, type Phase } from "./calendar";
import { GUEST_TYPES, dishAffordability, dishQuality, phaseMix, preferenceFor, type GuestTypeId } from "./guests";
import { dishStars } from "./progression";
import { type WeatherCounters } from "./weather";

/** Extract weather counters from branch facilities (§4.8). */
export function getWeatherCounters(b: BranchState): Partial<WeatherCounters> {
  return {
    awning: level(b, "awning") > 0,
    drainage: level(b, "drainage") > 0,
    backupPower: level(b, "backup_power") > 0,
    coldStorage: level(b, "cold_storage") > 0,
    indoorSeating: level(b, "dining") >= 3 || level(b, "vip") >= 2, // significant indoor capacity
  };
}

export interface BranchState {
  /** Number of lots owned, 1..4. Lots are bought in order. */
  readonly lots: number;
  readonly facilities: Readonly<Partial<Record<FacilityId, number>>>;
  readonly chefs: number;
  readonly waiters: number;
  /** The people (§6.2); `chefs` and `waiters` always equal their count (staff.ts `withRoster`). Missing = an old save: the headcounts stand for average workers. */
  readonly staff?: readonly StaffMember[];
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
  /**
   * Ingredient stock batches (§9). Missing = not tracked yet (an old save or a new branch
   * before its first close): recipe dishes sell at the interim cost until the first order.
   */
  readonly stock?: readonly StockBatch[];
  /** Orders placed and not yet delivered (§9 lifecycle); usable only once they arrive. */
  readonly incoming?: readonly PurchaseOrder[];
  /** How much to order each night and from whom (Persiapan, §9); missing = seimbang from the agen. */
  readonly orderPlan?: OrderPlan;
  /** Recent daily demand (guests served + missed for stock), weather taken out: the forecast's floor (§9). */
  readonly demand?: number;
  /**
   * The dishes this branch serves, in its menu slots (§8.4). Missing = automatic: the
   * highest-priced unlocked dishes that fit.
   */
  readonly menuPick?: readonly DishId[];
  /** Today's special (§8.4): one dish on the menu draws +20% choice. */
  readonly special?: DishId;
  /** The marketing campaign running or booked here (§7.4); one at a time. */
  readonly campaign?: RunningCampaign;
  /** The last finished campaign's result, for its report and the repeat rule (§7.4). */
  readonly lastCampaign?: CampaignReport;
  /** Stock-out policy per dish (§9); default "stop_selling". */
  readonly stockOutPolicy?: Readonly<Partial<Record<DishId, StockOutPolicy>>>;
  /** Menu combos pairing a main and a drink (§8.4). */
  readonly pakets?: readonly MenuPaket[];
  /** Weather counters (§4.8): awning, drainage, backup power, cold storage, indoor seating. */
  readonly weatherCounters?: Readonly<Partial<Record<keyof WeatherCounters, boolean>>>;
}

/** A menu combo pairing a main dish with a drink at −10% (§8.4). */
export interface MenuPaket {
  readonly main: DishId;
  readonly drink: DishId;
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
  /** Choice weight of iced drinks (§4.8 weather: a hot day ×1.5); missing = 1. */
  readonly drinks?: number;
  /** The phase being simulated, for its guest mix (§5.1); missing = the day's average mix. */
  readonly phase?: Phase;
  /** Guest-type share multipliers from a campaign (§7.4); missing = none. */
  readonly guestBoost?: Readonly<Partial<Record<GuestTypeId, number>>>;
  /** Whether outdoor terrace seating is usable under current weather & counters (§4.8); default true. */
  readonly terraceUsable?: boolean;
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
 * Price sensitivity (§5.4 per guest type, retune 2026-12-08): each type has its §5.1
 * budget × the location's purchasing power, and past it that type stays away by
 * (budget / its bill)^elasticity. Budgets don't follow the menu or the player's wealth
 * (§5.1); the T1 single budget that did is retired.
 */
export const GUEST_BUDGET = {
  /** How sharply a type falls away above its budget. */
  elasticity: 2,
} as const;

/** §6.1 venue effects that replaced price multipliers (retune 2026-12-08). */
export const VENUE = {
  /** Interior: guests wait this much longer per level. */
  patiencePerInterior: 0.04,
  /** Restroom: satisfaction added per level. */
  satisfactionPerRestroom: 2,
  /** Storage: spoilage slows by this much per level, down to `spoilageFloor`. */
  spoilagePerStorage: 0.2,
  spoilageFloor: 0.4,
} as const;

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
  return { lots: 1, facilities: {}, chefs: 0, waiters: 0, staff: [] };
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

/** Storage capacity in batches by type (GDD §9: storage facility → capacity).
 * Base: 15 batches each type. +40%/level.
 * Note: All types available from start since starter recipes need eggs (dingin) and ice (beku).
 */
export function storageCapacity(storageLevel: number): Record<StorageType, number> {
  const mult = 1 + storageLevel * STORAGE.capacityGrowthPerLevel;
  return {
    kering: Math.floor(STORAGE.baseCapacity.kering * mult),
    dingin: Math.floor(STORAGE.baseCapacity.dingin * mult),
    beku: Math.floor(STORAGE.baseCapacity.beku * mult),
  };
}

/** Spoilage rate multiplier based on storage level (GDD §9: -20%/level). */
export function spoilageRate(storageLevel: number): number {
  return Math.max(0.2, 1 - storageLevel * STORAGE.spoilageReductionPerLevel);
}

/** Max staff of a role the branch can employ right now. */
export function staffCap(role: StaffRole, b: BranchState): number {
  if (role === "chef") return Math.min(STAFF.chef.max, level(b, "kitchen"));
  if (role === "waiter") return STAFF.waiter.max;
  return STAFF[role].max;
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

/** §8.4 menu tuning. */
export const MENU = {
  /** Each empty slot speeds the kitchen up (a focused menu). */
  emptySlotSpeed: 0.04,
  /** The daily special's extra choice weight. */
  specialWeight: 1.2,
  /** Combo discount on paired main + drink (§8.4). */
  paketDiscount: 0.1,
  /** Probability a guest ordering a paired main adds the combo drink (§8.4). */
  paketAddonChance: 0.6,
  /** Satisfaction bonus when a favorite pairing is served (§8.4). */
  paketSatisfaction: 5,
} as const;

/** Drink dishes eligible as the drink half of a MenuPaket (§8.4). */
export const DRINK_DISHES: ReadonlySet<DishId> = new Set(["es_teh", "kopi_susu"]);

/** Classic Indonesian pairings rewarded with +5 satisfaction (§8.4). */
const FAVORITE_PAKETS: ReadonlySet<string> = new Set([
  "nasi_goreng:es_teh",
  "martabak:kopi_susu",
  "sate_ayam:es_teh",
  "bakso:es_teh",
  "mie_goreng:es_teh",
]);

export function isFavoritePaket(main: DishId, drink: DishId): boolean {
  return FAVORITE_PAKETS.has(`${main}:${drink}`);
}

/** Combo slots at a branch (§8.4): one combo slot per 2 menu slots (1–3). */
export function paketSlots(b: BranchState): number {
  return Math.floor(menuSlots(b) / 2);
}

/** Valid active pakets at a branch (both dishes unlocked, on the menu, and optionally in stock). */
export function activePakets(b: BranchState, menu: MenuState, inStockOnly = true): MenuPaket[] {
  if (!b.pakets?.length) return [];
  const onMenu = new Set(menuOf(b, menu));
  const avail = new Set(inStockOnly ? availableDishes(b, menu) : onMenu);
  return b.pakets
    .filter((pk) => !DRINK_DISHES.has(pk.main) && DRINK_DISHES.has(pk.drink) && onMenu.has(pk.main) && onMenu.has(pk.drink) && avail.has(pk.main) && avail.has(pk.drink))
    .slice(0, paketSlots(b));
}

/** Menu slots at a branch (§8.4): `3 + floor(kitchenLevel / 2)`, 3–6. */
export function menuSlots(b: BranchState): number {
  return Math.min(6, 3 + Math.floor(level(b, "kitchen") / 2));
}

/**
 * The dishes a branch serves (§8.4): its own pick (still unlocked, within its slots), or
 * by default the highest-priced unlocked dishes that fit, in menu order.
 */
export function menuOf(b: BranchState, menu: MenuState): DishId[] {
  const unlocked = unlockedDishes(menu);
  const slots = menuSlots(b);
  if (b.menuPick) return b.menuPick.filter((id) => unlocked.includes(id)).slice(0, slots);
  if (unlocked.length <= slots) return unlocked;
  const price = (id: DishId): number => dishPrice(DISH_BY_ID[id], menu[id] ?? 0);
  const best = new Set([...unlocked].sort((x, y) => price(y) - price(x)).slice(0, slots));
  return unlocked.filter((id) => best.has(id));
}

/**
 * Dishes this branch can serve now: on its menu, and in stock for at least one serving
 * (§9 honest menu: a dish that can't be made shows *Habis* and isn't offered). A branch
 * that doesn't track stock yet offers its whole menu.
 */
export function availableDishes(b: BranchState, menu: MenuState): DishId[] {
  const stock = b.stock;
  const onMenu = menuOf(b, menu);
  return stock ? onMenu.filter((id) => servingsInStock(id, stock) >= 1) : onMenu;
}

export interface SeatCounts {
  readonly dining: number;
  readonly vip: number;
  readonly terrace: number;
  readonly total: number;
}

export function seatCounts(b: BranchState, terraceUsable = true): SeatCounts {
  const dining = level(b, "dining") * 2;
  const vip = b.lots >= 2 ? level(b, "vip") * 2 : 0;
  const terrace = terraceUsable && b.lots >= 3 ? level(b, "terrace") * 2 : 0;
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
  /** The guest mix's average budget per visit (§5.1 × location, §5.4). */
  readonly budget: number;
  /** Share of guests who still come at today's prices, each type against its own budget (§5.4). */
  readonly demandFactor: number;
  /** How long guests wait, from the interior (§6.1). */
  readonly patienceMult: number;
  /** Satisfaction added to every guest, from the restroom (§6.1). */
  readonly satisfactionBonus: number;
  /** Variety bonus on arrivals from the number of available dishes (§5.2, T2). */
  readonly varietyFactor: number;
  /** Each dish's share of orders (types, specialty, weather, special); the sim and estimates share it. */
  readonly dishWeights: Readonly<Partial<Record<DishId, number>>>;
  /** The guest types arriving and their shares (§5.1). */
  readonly guestMix: Readonly<Partial<Record<GuestTypeId, number>>>;
  /** Each type's dish weights (§5.3: preference × quality; affordability waits for the retune). */
  readonly typeWeights: Readonly<Partial<Record<GuestTypeId, Readonly<Partial<Record<DishId, number>>>>>>;
}

/**
 * `bonus` multiplies every price: the player's reputation bonus (progression.ts).
 * `mods` carries active events; the live sim, background income and the HUD all pass them.
 */
export function branchParams(b: BranchState, menu: MenuState, branch: BranchId, bonus = 1, mods: EventMods = NO_MODS, isNight = false): BranchParams {
  const dishes = availableDishes(b, menu).map((id) => DISH_BY_ID[id]);
  // Guests favour the local specialty (it sells for more) and iced drinks on a hot day; the sim picks by the same weights.
  const dishWeights: Partial<Record<DishId, number>> = {};
  for (const d of dishes)
    dishWeights[d.id] = dishWeight(branch, d.id) * (COLD_DRINKS.includes(d.id) ? (mods.drinks ?? 1) : 1) * (b.special === d.id ? MENU.specialWeight : 1);
  const w = (id: DishId): number => dishWeights[id] ?? 0;
  const weightSum = dishes.reduce((s, d) => s + w(d.id), 0);
  const avgPrice =
    weightSum === 0 ? 0 : dishes.reduce((s, d) => s + dishPrice(d, menu[d.id] ?? 0) * tierPrice(b, d.id) * localPriceMult(branch, d.id) * w(d.id), 0) / weightSum;
  // cook time weighted like dish choice, so the estimate matches the sim's menu mix (A2-008)
  const avgCookSec = weightSum === 0 ? 0 : dishes.reduce((s, d) => s + d.cookSec * w(d.id), 0) / weightSum;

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

  // the people matter (§6.2): stats, traits and tiredness move the crew's average, ×1.0 for an average crew
  const roomSpeed = has4 ? 1 + 0.35 * Math.log2(level(b, "staffroom") + 1) : 1;
  const staffSpeed = roomSpeed * crewAvgSpeed(b, "waiter");
  // a focused menu cooks faster: each empty slot +4% (§8.4)
  const focus = 1 + MENU.emptySlotSpeed * Math.max(0, menuSlots(b) - menuOf(b, menu).length);
  const cookSpeed = (1 + 0.4 * Math.log2(level(b, "tools") + 1)) * roomSpeed * crewAvgSpeed(b, "chef", level(b, "kitchen")) * mods.cookSpeed * focus;

  // §6.1: venue upgrades don't raise prices; interior and decor ambience bring guests (§5.2),
  // interior adds patience, restroom satisfaction, storage slower spoilage (retune 2026-12-08)
  const priceMult = BRANCH_BY_ID[branch].mult * bonus;
  const patienceMult = 1 + VENUE.patiencePerInterior * level(b, "interior");
  const satisfactionBonus = has2 ? VENUE.satisfactionPerRestroom * level(b, "restroom") : 0;

  // guest types (§5.1–§5.3): the phase sets who comes, each type weighs dishes by its
  // preference × quality; the sim picks per type, the estimates by the mix. Affordability per
  // type waits for the retune, which sets type budgets and prices together (player decision
  // 2026-12-08): until then the branch budget above is the one price check.
  const mix = mods.phase ? phaseMix(mods.phase, CLOCK.guestMult[mods.phase], mods.guestBoost) : dayMix(mods.guestBoost);
  const specialty = (id: DishId): boolean => dishWeight(branch, id) > 1;
  const typeWeights: Partial<Record<GuestTypeId, Partial<Record<DishId, number>>>> = {};
  const choice: Partial<Record<DishId, number>> = {};
  const bill = (d: DishDef): number => dishPrice(d, menu[d.id] ?? 0) * tierPrice(b, d.id) * localPriceMult(branch, d.id) * priceMult;
  let typeDemand = 0;
  let mixBudget = 0;
  for (const [t, share] of Object.entries(mix) as [GuestTypeId, number][]) {
    const tw: Partial<Record<DishId, number>> = {};
    const typeBudget = GUEST_TYPES[t].budget * BRANCH_BY_ID[branch].mult;
    const afford = (d: DishDef): number => dishAffordability(typeBudget, bill(d));
    for (const d of dishes) tw[d.id] = w(d.id) * preferenceFor(t, d.id, specialty(d.id)) * afford(d) * dishQuality(dishStars(menu[d.id] ?? 0));
    typeWeights[t] = tw;
    const sum = dishes.reduce((s, d) => s + (tw[d.id] ?? 0), 0);
    if (sum > 0) for (const d of dishes) choice[d.id] = (choice[d.id] ?? 0) + (share * (tw[d.id] ?? 0)) / sum;
    // §5.4 per type: past its budget a type stays away, by (budget / its bill)²
    const typeBill = sum > 0 ? dishes.reduce((s, d) => s + (bill(d) * (tw[d.id] ?? 0)) / sum, 0) : 0;
    typeDemand += share * (typeBill <= typeBudget || typeBill <= 0 ? 1 : Math.pow(typeBudget / typeBill, GUEST_BUDGET.elasticity));
    mixBudget += share * typeBudget;
  }
  // the estimates follow the types' choice from here (avg bill, cook time, COGS)
  const chosen = dishes.reduce((s, d) => s + (choice[d.id] ?? 0), 0);
  const orderShare: Partial<Record<DishId, number>> = chosen > 0 ? choice : dishWeights;
  const share = (id: DishId): number => orderShare[id] ?? 0;
  const shareSum = dishes.reduce((s, d) => s + share(d.id), 0);
  const typedPriceBase = shareSum === 0 ? avgPrice : dishes.reduce((s, d) => s + dishPrice(d, menu[d.id] ?? 0) * tierPrice(b, d.id) * localPriceMult(branch, d.id) * share(d.id), 0) / shareSum;
  // Paket add-ons (§8.4): main guests add the paired drink 60% of the time at -10% of the combo sum
  let paketDelta = 0;
  if (shareSum > 0) {
    const pakets = activePakets(b, menu, true);
    const seenMain = new Set<DishId>();
    for (const pk of pakets) {
      if (seenMain.has(pk.main)) continue;
      seenMain.add(pk.main);
      const mainDef = DISH_BY_ID[pk.main];
      const drinkDef = DISH_BY_ID[pk.drink];
      const mainP = dishPrice(mainDef, menu[pk.main] ?? 0) * tierPrice(b, pk.main) * localPriceMult(branch, pk.main);
      const drinkP = dishPrice(drinkDef, menu[pk.drink] ?? 0) * tierPrice(b, pk.drink) * localPriceMult(branch, pk.drink);
      paketDelta += (share(pk.main) / shareSum) * MENU.paketAddonChance * ((1 - MENU.paketDiscount) * (mainP + drinkP) - mainP);
    }
  }
  const typedPrice = typedPriceBase + paketDelta;
  const typedCookSec = shareSum === 0 ? avgCookSec : dishes.reduce((s, d) => s + d.cookSec * share(d.id), 0) / shareSum;

  // variety raises arrivals instead of averaging bills down (§5.2): 1 + 0.06 × (availableDishes − 1)
  const varietyFactor = 1 + 0.06 * Math.max(0, dishes.length - 1);
  // Night phases (Malam, Larut) reward ambience: ambience counts double and lighting factor applies (§4)
  // Ambience contribution at night: ambienceMult × nightAppealFactor
  const ambience = ambienceMult(b.look);
  const nightAppeal = isNight ? nightAppealFactor(level(b, "interior"), level(b, "terrace"), ambience, true) : 1.0;
  const arrivalsPerMin =
    BASE_ARRIVALS_PER_MIN * parkingMult * billboardMult * interiorArrivalsMult * ambience * ratingMult * varietyFactor * typeDemand * mods.arrivals * nightAppeal;

  return {
    open: isOpen(b) && dishes.length > 0,
    arrivalsPerMin,
    cookSpeed,
    staffSpeed,
    priceMult,
    activeChefs: Math.min(b.chefs, level(b, "kitchen")),
    waiters: b.waiters,
    seats: seatCounts(b, mods.terraceUsable !== false),
    avgPrice: typedPrice,
    avgCookSec: typedCookSec,
    budget: mixBudget,
    demandFactor: typeDemand,
    patienceMult,
    satisfactionBonus,
    varietyFactor,
    dishWeights: orderShare,
    guestMix: mix,
    typeWeights,
  };
}

/** The day's guest mix: each open phase's mix weighted by its length and traffic (§4, §5.1). */
export function dayMix(boost: Readonly<Partial<Record<GuestTypeId, number>>> = {}): Partial<Record<GuestTypeId, number>> {
  const out: Partial<Record<GuestTypeId, number>> = {};
  let total = 0;
  for (const p of PHASES) {
    const w = (p.end - p.start) * CLOCK.traffic[p.id];
    total += w;
    for (const [t, share] of Object.entries(phaseMix(p.id, CLOCK.guestMult[p.id], boost)) as [GuestTypeId, number][]) out[t] = (out[t] ?? 0) + share * w;
  }
  for (const t of Object.keys(out) as GuestTypeId[]) out[t] = (out[t] ?? 0) / total;
  return out;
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

/** Estimated rupiah per minute for a branch (includes tips by guest type). */
export function ratePerMin(b: BranchState, menu: MenuState, branch: BranchId, bonus = 1, mods: EventMods = NO_MODS, isNight = false): number {
  const p = branchParams(b, menu, branch, bonus, mods, isNight);
  const t = throughput(p);
  if (t.served <= 0) return 0;
  const vipShare = p.seats.total > 0 ? p.seats.vip / p.seats.total : 0;
  const avgBill = p.avgPrice * p.priceMult * (1 + vipShare * (VIP_PRICE_MULT - 1));

  // Tips by guest type (§5.1): weighted average tip chance × average bill
  const avgTipChance = Object.entries(p.guestMix).reduce((sum, [typeId, share]) => {
    const type = GUEST_TYPES[typeId as GuestTypeId];
    return sum + (type?.tipChance ?? 0) * share;
  }, 0);
  const avgTip = avgBill * avgTipChance;

  return t.served * (avgBill + avgTip);
}

export function offlineCapHours(b: BranchState): number {
  return OFFLINE_BASE_CAP_HOURS + 3 * (b.lots >= 4 ? level(b, "office") : 0);
}

export function offlineRateFactor(b: BranchState): number {
  return OFFLINE_BASE_RATE + 0.15 * (b.lots >= 4 ? level(b, "office") : 0);
}
