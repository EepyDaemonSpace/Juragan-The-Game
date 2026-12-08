/**
 * Guest types (gameplay-loop.md §5.1): every arriving party has a type. Types differ in
 * budget, patience, party size, tip chance and dish preference. Location, phase,
 * weekday, weather and events set the mix. Types shift probabilities, they are not
 * stereotypes: each guest carries a small preference vector, so a student can value
 * quality and an office worker can order premium food.
 */

/** The guest types that can arrive (§5.1 table). */
import type { DishId } from "./data";

export type GuestTypeId =
  | "ojek"
  | "office"
  | "student"
  | "family"
  | "tourist"
  | "vip"
  | "foodie"
  | "begadang"
  | "delivery";

/** Dish preference categories (§5.1 "Prefers" column). */
export type DishCategory = "rice" | "noodles" | "drinks" | "soups" | "snacks" | "premium" | "specialty";

export interface GuestType {
  readonly id: GuestTypeId;
  /** Base share of arrivals (0-1), before phase/location modifiers. */
  readonly baseShare: number;
  /** Budget in Rp, multiplied by location purchasing power (§7.5). */
  readonly budget: number;
  /** Patience in seconds from being seated to food arriving. */
  readonly seatPatienceSec: number;
  /** Patience in seconds waiting in the door queue. */
  readonly queuePatienceSec: number;
  /** Party size range [min, max]. */
  readonly partySize: readonly [number, number];
  /** Chance (0-1) of leaving a tip. */
  readonly tipChance: number;
  /** Dish categories this type prefers (§5.1). */
  readonly prefers: readonly DishCategory[];
  /** Phases this type appears in; undefined = all phases. */
  readonly phases?: readonly string[];
  /** Does this type require VIP seats? */
  readonly vipOnly: boolean;
  /** Minimum rating (1-5) before this type appears; undefined = always. */
  readonly minRating?: number;
}

/**
 * Guest types from §5.1. Budgets are per location purchasing power multiplier (§7.5).
 */
export const GUEST_TYPES: Readonly<Record<GuestTypeId, GuestType>> = {
  ojek: {
    id: "ojek",
    baseShare: 0.25,
    budget: 18000,
    seatPatienceSec: 60,
    queuePatienceSec: 20,
    partySize: [1, 1],
    tipChance: 0.04,
    prefers: ["rice", "drinks", "snacks"],
    vipOnly: false,
  },
  office: {
    id: "office",
    baseShare: 0.30,
    budget: 40000,
    seatPatienceSec: 40,
    queuePatienceSec: 10,
    partySize: [1, 2],
    tipChance: 0.06,
    prefers: ["rice", "noodles", "snacks"],
    vipOnly: false,
  },
  student: {
    id: "student",
    baseShare: 0.20,
    budget: 15000,
    seatPatienceSec: 70,
    queuePatienceSec: 30,
    partySize: [2, 3],
    tipChance: 0.02,
    prefers: ["drinks", "snacks", "rice"],
    vipOnly: false,
  },
  family: {
    id: "family",
    partySize: [3, 5],
    baseShare: 0.15,
    budget: 70000,
    seatPatienceSec: 60,
    queuePatienceSec: 25,
    tipChance: 0.08,
    prefers: ["soups", "rice", "noodles", "drinks"],
    vipOnly: false,
  },
  tourist: {
    id: "tourist",
    baseShare: 0.08,
    budget: 90000,
    seatPatienceSec: 50,
    queuePatienceSec: 15,
    partySize: [2, 6],
    tipChance: 0.10,
    prefers: ["specialty", "soups", "rice"],
    vipOnly: false,
  },
  vip: {
    id: "vip",
    baseShare: 0.02,
    budget: 160000,
    seatPatienceSec: 35,
    queuePatienceSec: 5,
    partySize: [1, 3],
    tipChance: 0.25,
    prefers: ["premium", "specialty"],
    vipOnly: true,
  },
  foodie: {
    id: "foodie",
    baseShare: 0, // 0 → 6% once rating ≥ 4.0, taken from Office (§5.1)
    budget: 60000,
    seatPatienceSec: 55,
    queuePatienceSec: 20,
    partySize: [1, 2],
    tipChance: 0.12,
    prefers: ["specialty", "premium", "soups"],
    vipOnly: false,
    minRating: 4.0,
  },
  begadang: {
    id: "begadang",
    baseShare: 0, // Larut only, replaces the mix there (§5.1)
    budget: 20000,
    seatPatienceSec: 50,
    queuePatienceSec: 15,
    partySize: [1, 2],
    tipChance: 0.04,
    prefers: ["rice", "drinks", "soups"],
    vipOnly: false,
  },
  delivery: {
    id: "delivery",
    baseShare: 0, // 0 until a delivery channel opens (§7.4)
    budget: 30000,
    seatPatienceSec: 900, // order to door
    queuePatienceSec: 0,
    partySize: [1, 4],
    tipChance: 0,
    prefers: ["rice", "noodles"],
    vipOnly: false,
  },
} as const;

/** The four core T2 guest types that always participate in the mix. */
export const CORE_GUEST_TYPES: readonly GuestTypeId[] = ["ojek", "office", "student", "family"];

/** The extended types (unlocked later, or conditional). */
export const EXTENDED_GUEST_TYPES: readonly GuestTypeId[] = ["tourist", "vip", "foodie", "begadang", "delivery"];

/**
 * The mix of guest types for a given phase (§5.1 table base shares, adjusted by the
 * phase multipliers from calendar.ts §5.1). Returns shares that sum to 1.0.
 */
export function guestMixForPhase(
  phase: "pagi" | "siang" | "sore" | "malam" | "larut" | "tutup",
  guestMult: Readonly<Record<GuestTypeId, number>>,
): Readonly<Partial<Record<GuestTypeId, number>>> {
  if (phase === "tutup") return {};

  // Start with base shares, apply phase multipliers
  const entries = CORE_GUEST_TYPES.map((id) => {
    const t = GUEST_TYPES[id];
    return { id, weight: t.baseShare * guestMult[id] };
  });

  // Add foodie share if rating ≥ 4.0 (handled by caller setting guestMult)
  if (guestMult.foodie && guestMult.foodie > 0) {
    entries.push({ id: "foodie", weight: 0.06 * guestMult.foodie });
  }

  // Add tourist and vip base shares
  if (guestMult.tourist) {
    entries.push({ id: "tourist", weight: GUEST_TYPES.tourist.baseShare * guestMult.tourist });
  }
  if (guestMult.vip) {
    entries.push({ id: "vip", weight: GUEST_TYPES.vip.baseShare * guestMult.vip });
  }

  // Larut: begadang replaces the mix
  if (phase === "larut") {
    return { begadang: 1.0 };
  }

  // Normalize so shares sum to 1.0
  const total = entries.reduce((s, e) => s + e.weight, 0);
  if (total <= 0) return {};

  const mix: Partial<Record<GuestTypeId, number>> = {};
  for (const e of entries) {
    if (e.weight > 0) mix[e.id] = e.weight / total;
  }
  return mix;
}

/**
 * Budget for a guest type at a location (§5.1): base budget × location purchasing
 * power multiplier (§7.5).
 */
export function guestBudget(type: GuestTypeId, locationPurchasingPower: number): number {
  return Math.round(GUEST_TYPES[type].budget * locationPurchasingPower);
}

/**
 * Picks a random party size for a guest type (§5.1 party column).
 */
export function partySize(type: GuestTypeId, rand: () => number): number {
  const [min, max] = GUEST_TYPES[type].partySize;
  return min + Math.floor(rand() * (max - min + 1));
}

// ---------------------------------------------------------------- dish choice (§5.3)

/** Minimum dish weight; below this threshold the party leaves without ordering. */
export const MIN_DISH_WEIGHT = 0.05;

/**
 * Affordability of a dish for a guest (§5.3).
 * Formula: clamp(budget / dishPrice, 0, 1) ^ 2
 * Returns 1.0 when price ≤ budget, 0 when price ≫ budget.
 */
export function dishAffordability(budget: number, dishPrice: number): number {
  if (dishPrice <= 0) return 1.0;
  const ratio = Math.min(1, budget / dishPrice);
  return ratio * ratio; // ^2
}

/**
 * Quality multiplier for a dish (§5.3).
 * Formula: 1 + 0.1 × dishStars + 0.05 × chefSkillLevel
 * chefSkillLevel is 0 until §6.2 staff 2.0 ships; defaults to 0.
 */
export function dishQuality(dishStars: number, chefSkillLevel = 0): number {
  return 1 + 0.1 * dishStars + 0.05 * chefSkillLevel;
}

/**
 * Weight for a dish in a guest's choice (§5.3).
 * Formula: preference × affordability × quality
 * Returns 0 for unavailable dishes (not in stock, not unlocked).
 */
export function dishWeight(preference: number, budget: number, dishPrice: number, dishStars: number, chefSkillLevel = 0): number {
  return preference * dishAffordability(budget, dishPrice) * dishQuality(dishStars, chefSkillLevel);
}

/**
 * Returns true when a party leaves without ordering (§5.3).
 * This happens when every dish's weight is below MIN_DISH_WEIGHT.
 * Counts as "too pricey" in the report, not a walk-out.
 */
export function tooPriceyToOrder(weights: readonly number[]): boolean {
  return weights.every((w) => w < MIN_DISH_WEIGHT);
}

// ---------------------------------------------------------------- guests in the sim (T2 phase 7)

/** Each dish's category for the types' preferences (§5.1 "Prefers"). */
export const DISH_CATEGORY: Readonly<Record<DishId, DishCategory>> = {
  es_teh: "drinks",
  kopi_susu: "drinks",
  nasi_goreng: "rice",
  mie_goreng: "noodles",
  bakso: "soups",
  gado_gado: "snacks",
  soto_ayam: "soups",
  sate_ayam: "snacks",
  martabak: "snacks",
  rendang: "premium",
};

/** A preferred dish counts this many times in a type's choice (§5.1: types shift probabilities). */
export const PREFERENCE_BONUS = 2;

/** How much a type likes a dish (§5.3 `preference`): its categories, and the local specialty for those who seek it. */
export function preferenceFor(type: GuestTypeId, dish: DishId, isSpecialty: boolean): number {
  const prefers = GUEST_TYPES[type].prefers;
  return prefers.includes(DISH_CATEGORY[dish]) || (isSpecialty && prefers.includes("specialty")) ? PREFERENCE_BONUS : 1;
}

/** The guest types that come in T2: the core four, and *begadang* who replace them in Larut (§5.1). */
export type Phaseish = "pagi" | "siang" | "sore" | "malam" | "larut" | "tutup";

/**
 * The mix of types for a phase, with a campaign's share multipliers (§7.4: spanduk
 * students and ojek ×1.3); shares sum to 1. Tourists, VIPs and food enthusiasts wait for
 * their systems (VIP seats, rating gates, §5.1).
 */
export function phaseMix(
  phase: Phaseish,
  guestMult: Readonly<Partial<Record<GuestTypeId, number>>>,
  boost: Readonly<Partial<Record<GuestTypeId, number>>> = {},
): Partial<Record<GuestTypeId, number>> {
  if (phase === "tutup") return {};
  if (phase === "larut") return { begadang: 1 };
  const entries = CORE_GUEST_TYPES.map((id) => [id, GUEST_TYPES[id].baseShare * (guestMult[id] ?? 1) * (boost[id] ?? 1)] as const);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  const out: Partial<Record<GuestTypeId, number>> = {};
  if (total <= 0) return out;
  for (const [id, w] of entries) if (w > 0) out[id] = w / total;
  return out;
}
