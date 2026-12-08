/**
 * Static content tables for the restaurant tycoon mode.
 * Pure data — no Phaser, no DOM.
 */

export type FacilityId =
  | "kitchen"
  | "dining"
  | "tools"
  | "interior"
  | "restroom"
  | "storage"
  | "vip"
  | "parking"
  | "terrace"
  | "staffroom"
  | "office"
  | "billboard";

export type LotNumber = 1 | 2 | 3 | 4;

export interface FacilityDef {
  readonly id: FacilityId;
  readonly icon: string;
  /** Lot that must be owned before this can be built. */
  readonly lot: LotNumber;
  readonly maxLevel: number;
  /** Cost of level 0 → 1, before the branch cost multiplier. */
  readonly baseCost: number;
  /** Cost growth per level. */
  readonly growth: number;
}

export const FACILITIES: readonly FacilityDef[] = [
  {
    id: "kitchen",
    icon: "🔥",
    lot: 1,
    maxLevel: 6,
    baseCost: 1_500_000,
    growth: 2.1,
  },
  {
    id: "dining",
    icon: "🍽️",
    lot: 1,
    maxLevel: 8,
    baseCost: 800_000,
    growth: 1.75,
  },
  {
    id: "tools",
    icon: "🍳",
    lot: 1,
    maxLevel: 10,
    baseCost: 600_000,
    growth: 1.8,
  },
  {
    id: "interior",
    icon: "🪴",
    lot: 1,
    maxLevel: 10,
    baseCost: 2_000_000,
    growth: 1.8,
  },
  {
    id: "restroom",
    icon: "🚻",
    lot: 2,
    maxLevel: 3,
    baseCost: 5_000_000,
    growth: 2.4,
  },
  {
    id: "storage",
    icon: "📦",
    lot: 2,
    maxLevel: 3,
    baseCost: 3_000_000,
    growth: 2.4,
  },
  {
    id: "vip",
    icon: "💎",
    lot: 2,
    maxLevel: 6,
    baseCost: 8_000_000,
    growth: 1.8,
  },
  {
    id: "parking",
    icon: "🚗",
    lot: 3,
    maxLevel: 3,
    baseCost: 15_000_000,
    growth: 2.5,
  },
  {
    id: "terrace",
    icon: "🌳",
    lot: 3,
    maxLevel: 6,
    baseCost: 10_000_000,
    growth: 1.7,
  },
  {
    id: "staffroom",
    icon: "🛋️",
    lot: 4,
    maxLevel: 3,
    baseCost: 25_000_000,
    growth: 2.5,
  },
  {
    id: "office",
    icon: "💼",
    lot: 4,
    maxLevel: 3,
    baseCost: 30_000_000,
    growth: 2.5,
  },
  {
    id: "billboard",
    icon: "📣",
    lot: 4,
    maxLevel: 3,
    baseCost: 40_000_000,
    growth: 2.5,
  },
];

export const FACILITY_BY_ID: Readonly<Record<FacilityId, FacilityDef>> = Object.fromEntries(
  FACILITIES.map((f) => [f.id, f]),
) as Record<FacilityId, FacilityDef>;

export interface LotDef {
  readonly number: LotNumber;
  readonly baseCost: number;
}

export const LOTS: readonly LotDef[] = [
  { number: 1, baseCost: 0 },
  // a lot is a lease deposit plus renovation; its rent is a running cost (ledger.ts)
  { number: 2, baseCost: 15_000_000 },
  { number: 3, baseCost: 60_000_000 },
  { number: 4, baseCost: 200_000_000 },
];

export type DishId =
  | "es_teh"
  | "nasi_goreng"
  | "kopi_susu"
  | "mie_goreng"
  | "bakso"
  | "gado_gado"
  | "soto_ayam"
  | "sate_ayam"
  | "martabak"
  | "rendang";

export interface DishDef {
  readonly id: DishId;
  readonly name: string;
  readonly icon: string;
  readonly basePrice: number;
  readonly cookSec: number;
  readonly unlockCost: number;
  readonly upgradeBase: number;
}

export const DISH_MAX_LEVEL = 25;

export const DISHES: readonly DishDef[] = [
  { id: "es_teh", name: "Es Teh Manis", icon: "🧋", basePrice: 4_000, cookSec: 2, unlockCost: 0, upgradeBase: 40_000 },
  { id: "nasi_goreng", name: "Nasi Goreng", icon: "🍛", basePrice: 15_000, cookSec: 5, unlockCost: 0, upgradeBase: 150_000 },
  { id: "kopi_susu", name: "Kopi Susu", icon: "☕", basePrice: 8_000, cookSec: 2.5, unlockCost: 300_000, upgradeBase: 80_000 },
  { id: "mie_goreng", name: "Mie Goreng", icon: "🍜", basePrice: 16_000, cookSec: 5, unlockCost: 600_000, upgradeBase: 160_000 },
  { id: "bakso", name: "Bakso", icon: "🥣", basePrice: 20_000, cookSec: 5.5, unlockCost: 1_200_000, upgradeBase: 200_000 },
  { id: "gado_gado", name: "Gado-Gado", icon: "🥗", basePrice: 22_000, cookSec: 5, unlockCost: 1_800_000, upgradeBase: 250_000 },
  { id: "soto_ayam", name: "Soto Ayam", icon: "🍲", basePrice: 26_000, cookSec: 6, unlockCost: 2_500_000, upgradeBase: 300_000 },
  { id: "sate_ayam", name: "Sate Ayam", icon: "🍢", basePrice: 32_000, cookSec: 7, unlockCost: 3_500_000, upgradeBase: 400_000 },
  { id: "martabak", name: "Martabak Manis", icon: "🥞", basePrice: 45_000, cookSec: 8, unlockCost: 5_000_000, upgradeBase: 600_000 },
  { id: "rendang", name: "Rendang", icon: "🥘", basePrice: 65_000, cookSec: 9, unlockCost: 8_000_000, upgradeBase: 900_000 },
];

export const DISH_BY_ID: Readonly<Record<DishId, DishDef>> = Object.fromEntries(
  DISHES.map((d) => [d.id, d]),
) as Record<DishId, DishDef>;

export type CityId = "jakarta" | "bandung" | "yogyakarta" | "surabaya" | "bali";

export interface CityDef {
  readonly id: CityId;
  readonly name: string;
  /** Branches needed in the previous city before this one unlocks. */
  readonly unlockBranches: number;
  /**
   * Not released yet. The city shows on the map as "coming soon" (you can look
   * at its map and locations), but you can't open a branch there or travel to
   * it, and goals that need it wait. Release a city by removing the flag.
   */
  readonly comingSoon?: boolean;
}

export const CITIES: readonly CityDef[] = [
  { id: "jakarta", name: "Jakarta", unlockBranches: 0 },
  { id: "bandung", name: "Bandung", unlockBranches: 2, comingSoon: true },
  { id: "yogyakarta", name: "Yogyakarta", unlockBranches: 2, comingSoon: true },
  { id: "surabaya", name: "Surabaya", unlockBranches: 2, comingSoon: true },
  { id: "bali", name: "Bali", unlockBranches: 2, comingSoon: true },
];

export const CITY_BY_ID: Readonly<Record<CityId, CityDef>> = Object.fromEntries(
  CITIES.map((c) => [c.id, c]),
) as Record<CityId, CityDef>;

/** False for a city that is still "coming soon". */
export function cityReleased(id: CityId): boolean {
  return !CITY_BY_ID[id].comingSoon;
}

/** Game features that can ship "coming soon": the HUD shows a teaser, goals that need them wait. */
export type Feature = "design";
const FEATURES: Readonly<Record<Feature, boolean>> = {
  // the Design menu (decor, floors, walls, furniture) is not ready to ship yet
  design: false,
};

export function featureReleased(f: Feature): boolean {
  return FEATURES[f];
}

/** A location inside a city. Each location can hold one branch. */
export type BranchId =
  | "kemang"
  | "monas"
  | "kotatua"
  | "ancol"
  | "dago"
  | "braga"
  | "lembang"
  | "malioboro"
  | "kraton"
  | "prambanan"
  | "tunjungan"
  | "perak"
  | "kenjeran"
  | "seminyak"
  | "ubud"
  | "uluwatu";

export interface BranchDef {
  readonly id: BranchId;
  readonly city: CityId;
  /** Proper name, same in every language. */
  readonly name: string;
  readonly icon: string;
  readonly openCost: number;
  /** Multiplies menu prices AND every cost in this branch. */
  readonly mult: number;
  /** Pin position on the city map, in % of the map's width/height. */
  readonly map: { readonly x: number; readonly y: number };
}

export const BRANCHES: readonly BranchDef[] = [
  { id: "kemang", city: "jakarta", name: "Kemang", icon: "🌿", openCost: 0, mult: 1, map: { x: 36, y: 74 } },
  { id: "monas", city: "jakarta", name: "Gambir", icon: "🗼", openCost: 30_000_000, mult: 1.3, map: { x: 56, y: 54 } },
  { id: "kotatua", city: "jakarta", name: "Kota Tua", icon: "🏛️", openCost: 80_000_000, mult: 1.5, map: { x: 34, y: 34 } },
  { id: "ancol", city: "jakarta", name: "Ancol", icon: "🎡", openCost: 180_000_000, mult: 1.7, map: { x: 70, y: 30 } },
  { id: "dago", city: "bandung", name: "Dago", icon: "🌲", openCost: 320_000_000, mult: 2, map: { x: 58, y: 48 } },
  { id: "braga", city: "bandung", name: "Braga", icon: "🎨", openCost: 600_000_000, mult: 2.3, map: { x: 34, y: 66 } },
  { id: "lembang", city: "bandung", name: "Lembang", icon: "🍵", openCost: 1_100_000_000, mult: 2.6, map: { x: 72, y: 26 } },
  { id: "malioboro", city: "yogyakarta", name: "Malioboro", icon: "🛺", openCost: 2_000_000_000, mult: 3.1, map: { x: 52, y: 44 } },
  { id: "kraton", city: "yogyakarta", name: "Kraton", icon: "👑", openCost: 3_600_000_000, mult: 3.5, map: { x: 40, y: 70 } },
  { id: "prambanan", city: "yogyakarta", name: "Prambanan", icon: "🛕", openCost: 6_400_000_000, mult: 4, map: { x: 78, y: 36 } },
  { id: "tunjungan", city: "surabaya", name: "Tunjungan", icon: "🏙️", openCost: 12_000_000_000, mult: 5, map: { x: 46, y: 66 } },
  { id: "perak", city: "surabaya", name: "Tanjung Perak", icon: "⚓", openCost: 22_000_000_000, mult: 5.7, map: { x: 28, y: 36 } },
  { id: "kenjeran", city: "surabaya", name: "Kenjeran", icon: "🌉", openCost: 40_000_000_000, mult: 6.5, map: { x: 72, y: 40 } },
  { id: "seminyak", city: "bali", name: "Seminyak", icon: "🏖️", openCost: 80_000_000_000, mult: 8.5, map: { x: 30, y: 56 } },
  { id: "ubud", city: "bali", name: "Ubud", icon: "🌾", openCost: 150_000_000_000, mult: 9.8, map: { x: 56, y: 36 } },
  { id: "uluwatu", city: "bali", name: "Uluwatu", icon: "🌅", openCost: 280_000_000_000, mult: 11.5, map: { x: 46, y: 70 } },
];

export const BRANCH_BY_ID: Readonly<Record<BranchId, BranchDef>> = Object.fromEntries(
  BRANCHES.map((b) => [b.id, b]),
) as Record<BranchId, BranchDef>;

export function branchesInCity(city: CityId): BranchDef[] {
  return BRANCHES.filter((b) => b.city === city);
}

/** Old saves used one branch per city; map them to that city's first location. */
export const LEGACY_BRANCH_IDS: Readonly<Record<string, BranchId>> = {
  jakarta: "kemang",
  bandung: "dago",
  yogyakarta: "malioboro",
  surabaya: "tunjungan",
  bali: "seminyak",
};

export type StaffRole = "chef" | "waiter";

export const STAFF = {
  // a recruitment and training fee; their pay is a daily wage (ledger.ts)
  chef: { icon: "👨‍🍳", baseCost: 250_000, growth: 1.15, max: 6 },
  waiter: { icon: "🤵", baseCost: 150_000, growth: 1.15, max: 10 },
} as const satisfies Record<StaffRole, { icon: string; baseCost: number; growth: number; max: number }>;

/**
 * Cash in hand at the start (gameplay-loop.md §7.1): Rp30m of capital (Rp18m savings, Rp12m
 * family loan), Rp19.5m already in the stall, leaving Rp7.5m working capital and Rp3m spare.
 */
export const STARTING_MONEY = 10_500_000;

// ---------------------------------------------------------------- local character

/** Price multiplier for a branch's local specialty dish. */
export const SPECIALTY_PRICE_MULT = 1.25;
/** How much more often guests pick the local specialty (relative choice weight). */
export const SPECIALTY_CHOICE_WEIGHT = 2;

export type RushId =
  | "malam_minggu"
  | "makan_siang"
  | "rombongan_turis"
  | "libur_akhir_pekan"
  // added with the calendar's rush schedule (calendar.ts, gameplay-loop.md §4.6)
  | "sarapan_kilat"
  | "car_free_day"
  | "pulang_sekolah"
  | "keluarga_besar";

export interface RushDef {
  readonly id: RushId;
  /** Arrival-rate multiplier range [min, max] rolled when the rush starts. */
  readonly arrivalMult: readonly [number, number];
  /** Chance (0..1) a guest takes a free VIP seat when one exists (VIP bills pay more). */
  readonly vipBoost: number;
  /** Tour-group style: guests arrive together in bursts instead of just faster. */
  readonly burst?: {
    /** Group size range [min, max], inclusive. */
    readonly size: readonly [number, number];
    /** Seconds between groups (the first group arrives ~1 s after the rush starts). */
    readonly everySec: number;
  };
}

export interface BranchTraits {
  readonly specialty: DishId;
  /** Events this location can roll; one is picked at random each time. */
  readonly rushes: readonly RushDef[];
}

/** Rush timing shared by every location: wait range and length, in seconds. */
export const RUSH_TIMING = {
  gapSec: [150, 240],
  durationSec: [35, 45],
} as const;

/** Local character per location. Add entries here to give other cities their own flavour. */
export const LOCAL: Readonly<Partial<Record<BranchId, BranchTraits>>> = {
  kemang: {
    specialty: "kopi_susu",
    rushes: [{ id: "malam_minggu", arrivalMult: [1.6, 1.9], vipBoost: 0.3 }],
  },
  monas: {
    specialty: "nasi_goreng",
    rushes: [{ id: "makan_siang", arrivalMult: [1.8, 2.0], vipBoost: 0.15 }],
  },
  kotatua: {
    specialty: "gado_gado",
    rushes: [
      { id: "rombongan_turis", arrivalMult: [1.2, 1.4], vipBoost: 0.2, burst: { size: [4, 6], everySec: 12 } },
    ],
  },
  ancol: {
    specialty: "sate_ayam",
    rushes: [{ id: "libur_akhir_pekan", arrivalMult: [1.7, 2.0], vipBoost: 0.25 }],
  },
};

/** Price multiplier for `dish` sold at `branch` (1 unless it is the local specialty). */
export function localPriceMult(branch: BranchId | undefined, dish: DishId): number {
  return branch !== undefined && LOCAL[branch]?.specialty === dish ? SPECIALTY_PRICE_MULT : 1;
}

/** Relative chance a guest orders `dish` at `branch`. */
export function dishWeight(branch: BranchId | undefined, dish: DishId): number {
  return branch !== undefined && LOCAL[branch]?.specialty === dish ? SPECIALTY_CHOICE_WEIGHT : 1;
}

// ========== Loan configuration (§7.3.1 Pinjaman: bank and online loans) ==========

/** Bank loan terms (Kredit Usaha, weekly payment). */
export const BANK = {
  /** Base rate for 4 weeks of tenor (3%). */
  rate4w: 0.03,
  /** Penalty: +1% rate point per earlier bank loan (max +3%). */
  penaltyPerEarlierLoan: 0.01,
  /** Maximum tenor in days of average net profit (10 days). */
  maxTenorDays: 10,
  /** Minimum days open to apply (14 days). */
  minDaysOpen: 14,
  /** Minimum average net profit requirement over last 7 days (positive). */
  minAvgNetProfit: 1,
} as const;

/** Online loan terms (Pinjaman Online, daily payment). */
export const ONLINE = {
  /** Upfront fee taken from payout (3%). */
  feeUpfront: 0.03,
  /** Daily interest rate (1% per day of tenor). */
  ratePerDay: 0.01,
  /** Late fee accrual (0.5% per day, capped at loan amount). */
  lateFee: 0.005,
  /** Maximum tenor in days of average net profit (10 days). */
  maxTenorDays: 10,
} as const;
