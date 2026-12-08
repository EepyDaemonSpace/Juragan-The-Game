/**
 * Cost lines (gameplay-loop.md §7).
 * T2 MVP: packaging, payment fees, waste, permits.
 */

/** How an order is placed or paid; maps to a packaging and a payment-fee rule. */
export type OrderChannel = "direct" | "takeaway" | "delivery" | "cash" | "card" | "qris";

// ------------------------------------------------------------ types

/** Cost category (§7 running-cost table). */
export type CostCategory =
  | "ingredients" // COGS - per order
  | "packaging" // packaging quality, supplier
  | "payment" // QRIS/QRIS, cash, card
  | "wages" // per shift
  | "rent" // per week
  | "utilities" // electricity, water, LPG
  | "cleaning" // daily
  | "maintenance" // when serviced
  | "marketing" // per campaign
  | "delivery" // per delivery
  | "permits"; // monthly

/** Cost definition (§7 running-cost table). */
export interface CostDef {
  readonly id: CostCategory;
  readonly name: string;
  readonly chargedWhen: string; // when in game cadence
  readonly drivenBy: string; // what triggers it
  readonly playerControl: string; // what player can control
}

/**
 * T2 MVP cost definitions (§7 running-cost table).
 * Full list in GDD lines 2268-2282.
 */
export const COSTS: Readonly<Record<CostCategory, CostDef>> = {
  ingredients: {
    id: "ingredients",
    name: "HPP / COGS",
    chargedWhen: "per order (at consumption)",
    drivenBy: "recipes sold, supplier price",
    playerControl: "supplier, menu, reorder levels",
  },
  packaging: {
    id: "packaging",
    name: "Kemasan (Packaging)",
    chargedWhen: "per takeaway or delivery order",
    drivenBy: "order channel",
    playerControl: "packaging quality, supplier",
  },
  payment: {
    id: "payment",
    name: "Biaya Pembayaran",
    chargedWhen: "per transaction",
    drivenBy: "payment channel and merchant tier",
    playerControl: "channel mix (cash has no fee)",
  },
  wages: {
    id: "wages",
    name: "Gaji",
    chargedWhen: "end of each game day, per shift worked",
    drivenBy: "head-count, role, skill, shift length",
    playerControl: "hiring, shifts, training, overtime",
  },
  rent: {
    id: "rent",
    name: "Sewa (Rent)",
    chargedWhen: "weekly (Senin 06:00), accrued per day",
    drivenBy: "location, lot size",
    playerControl: "location, lots",
  },
  utilities: {
    id: "utilities",
    name: "Utilitas",
    chargedWhen: "per game hour open + per dish cooked",
    drivenBy: "equipment, opening hours, night lighting",
    playerControl: "equipment, hours, staying open late",
  },
  cleaning: {
    id: "cleaning",
    name: "Kebersihan (Cleaning)",
    chargedWhen: "daily",
    drivenBy: "floor area, guests",
    playerControl: "cleaning schedule, staff",
  },
  maintenance: {
    id: "maintenance",
    name: "Perawatan (Maintenance)",
    chargedWhen: "when serviced or repaired",
    drivenBy: "equipment wear",
    playerControl: "preventive service (§6.3)",
  },
  marketing: {
    id: "marketing",
    name: "Pemasaran",
    chargedWhen: "when a campaign runs",
    drivenBy: "campaign",
    playerControl: "campaign choice and timing",
  },
  delivery: {
    id: "delivery",
    name: "Komisi Antar",
    chargedWhen: "per delivery order",
    drivenBy: "delivery share",
    playerControl: "channel, contract",
  },
  permits: {
    id: "permits",
    name: "Izin & Pajak",
    chargedWhen: "monthly (game estimate)",
    drivenBy: "business size",
    playerControl: "- (game estimate)",
  },
};

// ------------------------------------------------------------ cost calculations

/**
 * Calculate packaging cost (T2 MVP).
 * T2: flat per takeaway/delivery order.
 * Future: tiered (plastik, kertas, box), eco options.
 */
export function calculatePackagingCost(
  channel: OrderChannel,
  branchTier: number = 1,
  quality: "basic" | "better" | "best" = "basic",
): number {
  // T2 MVP: flat rates per order
  const baseRate = 500; // Rp 500 base

  // Tier multiplier
  const tierMult = 1 + (branchTier - 1) * 0.1; // +10% per tier

  // Quality multiplier
  const qualityMult: Record<"basic" | "better" | "best", number> = {
    basic: 1.0,
    better: 1.5,
    best: 2.0,
  };

  // Delivery has slightly higher packaging (box)
  const deliveryMult = channel === "delivery" ? 1.2 : 1.0;

  return Math.round(baseRate * tierMult * qualityMult[quality] * deliveryMult);
}

// ------------------------------------------------------------ fees and permits (T2 phase 4)

/** Business size, from yearly sales (PP 7/2021: micro ≤ Rp2bn, small ≤ Rp15bn, medium above). */
export type MerchantTier = "mikro" | "kecil" | "menengah";

/** Game days in a game year: 12 months of 28 days (§4.6). */
export const GAME_YEAR_DAYS = 336;

/** Yearly sales limits of each tier (Rp). */
export const TIER_LIMITS: Readonly<Record<Exclude<MerchantTier, "menengah">, number>> = { mikro: 2_000_000_000, kecil: 15_000_000_000 };

/** The chain's tier, from one game day's sales across every branch as a yearly rate. */
export function merchantTier(chainDayGross: number): MerchantTier {
  const year = chainDayGross * GAME_YEAR_DAYS;
  return year <= TIER_LIMITS.mikro ? "mikro" : year <= TIER_LIMITS.kecil ? "kecil" : "menengah";
}

/** Share of guests who pay by QRIS; the rest pay cash, which has no fee (§7). Game estimate. */
export const QRIS_SHARE = 0.4;

/**
 * QRIS merchant discount rate by tier (§7 "payment fees are real": Bank Indonesia, 0% for
 * micro merchants on bills up to Rp500,000, 0.3% above; 0.7% for larger merchants).
 * Every guest bill in the game is far under Rp500,000, so a micro merchant pays nothing.
 */
export const QRIS_MDR: Readonly<Record<MerchantTier, number>> = { mikro: 0, kecil: 0.007, menengah: 0.007 };

/** A day's payment fees on a branch's gross sales: the QRIS share at its tier's rate. */
export function paymentFees(gross: number, tier: MerchantTier): number {
  return Math.round(gross * QRIS_SHARE * QRIS_MDR[tier]);
}

/** Permits and simplified tax per branch per game month, by tier (§7: labelled a game estimate; never a % of sales). */
export const PERMITS_MONTHLY: Readonly<Record<MerchantTier, number>> = { mikro: 50_000, kecil: 300_000, menengah: 1_000_000 };

/** One branch's permits for one game day (a 28-day month). */
export function permitsPerDay(tier: MerchantTier): number {
  return Math.round(PERMITS_MONTHLY[tier] / 28);
}
