/**
 * Cost lines (gameplay-loop.md §7).
 * T2 MVP: packaging, payment fees, waste, permits.
 */

import type { OrderChannel } from "./data";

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
  const qualityMult: Record<string, number> = {
    basic: 1.0,
    better: 1.5,
    best: 2.0,
  };

  // Delivery has slightly higher packaging (box)
  const deliveryMult = channel === "delivery" ? 1.2 : 1.0;

  return Math.round(baseRate * tierMult * qualityMult[quality] * deliveryMult);
}

/**
 * Calculate payment fee (T2 MVP).
 * Cash: 0%, QRIS: variable by merchant tier, Card: fixed.
 * T2: simplified to per-transaction fee.
 *
 * Order channels map to payment channels:
 * - takeaway, delivery → QRIS (digital payments)
 * - cash → cash
 * - direct → QRIS (direct order)
 */
export function calculatePaymentFee(
  channel: OrderChannel,
  amount: number,
  merchantTier: number = 1,
): number {
  // Map order channel to payment channel
  const paymentChannel: Record<string, string> = {
    takeaway: "qris",
    delivery: "qris",
    direct: "qris",
    cash: "cash",
    card: "card",
    qris: "qris",
  };

  const mappedChannel = paymentChannel[channel] || "qris";

  // T2 MVP: simplified payment fees
  switch (mappedChannel) {
    case "cash":
      return 0; // Cash has no fee

    case "qris":
      // QRIS: 0% for UMI (small) merchants up to Rp500k
      // Simplified: small fee based on tier
      const baseFee = 200; // Rp 200 base
      return Math.round(baseFee * merchantTier);

    case "card":
      // Card: fixed fee + percentage
      const fixedFee = 300; // Rp 300 fixed
      const percent = 0.02; // 2% of transaction
      return Math.round(fixedFee + amount * percent);

    default:
      return 0;
  }
}

/**
 * Calculate waste cost (T2 MVP).
 * Waste = spoiled stock + leftover prep + burnt dishes.
 * Cost = wasteQuantity × ingredientCost.
 */
export function calculateWasteCost(
  spoiledQty: number,
  ingredientBasePrice: number,
  qualityAdjust: number = 1.0,
): number {
  // Cost = quantity × base price × quality factor
  return Math.round(spoiledQty * ingredientBasePrice * qualityAdjust);
}

/**
 * Calculate permit cost (T2 MVP).
 * Monthly fee based on business size (branch count, rating).
 */
export function calculatePermitCost(
  branchCount: number = 1,
  avgRating: number = 3.0,
  businessSize: "UMI" | "Kecil" | "Sedang" | "Besar" = "UMI",
): number {
  // T2 MVP: simplified permit fees
  const baseRates: Record<string, number> = {
    UMI: 50_000, // Rp 50k/month for micro
    Kecil: 100_000, // Rp 100k
    Sedang: 250_000, // Rp 250k
    Besar: 500_000, // Rp 500k
  };

  // Rating bonus (bad rating = lower cost)
  const ratingMult = 1 + (avgRating - 3) * 0.05; // -5% to +10% based on rating

  const baseRate = baseRates[businessSize] || baseRates["UMI"];

  return Math.round(baseRate * ratingMult * branchCount);
}

// ------------------------------------------------------------ cost summary

/** Daily cost summary (§7). */
export interface DailyCostSummary {
  readonly ingredients: number;
  readonly packaging: number;
  readonly payment: number;
  readonly wages: number;
  readonly rent: number;
  readonly utilities: number;
  readonly cleaning: number;
  readonly maintenance: number;
  readonly marketing: number;
  readonly delivery: number;
  readonly permits: number;
  readonly total: number;
}

/**
 * Calculate all daily costs (T2 MVP).
 * Returns summary of all costs for the day statement.
 */
export function calculateDailyCosts(
  orders: readonly {
    readonly channel: OrderChannel;
    readonly amount: number;
    readonly hasPackaging: boolean;
  }[],
  branch: {
    readonly branchTier?: number;
    readonly merchantTier?: number;
    readonly staffCost?: number;
    readonly rentPerDay?: number;
    readonly electricityCost?: number;
    readonly cleaningCost?: number;
  },
  waste: {
    readonly spoiledQty?: number;
    readonly ingredientBasePrice?: number;
  },
): DailyCostSummary {
  // Packaging: per takeaway/delivery order
  const packaging = orders
    .filter((o) => o.hasPackaging)
    .reduce((sum, o) => sum + calculatePackagingCost(o.channel, branch.branchTier), 0);

  // Payment fees: per transaction
  const payment = orders.reduce((sum, o) => sum + calculatePaymentFee(o.channel, o.amount, branch.merchantTier), 0);

  // Wages: per day (fixed rate)
  const wages = branch.staffCost ?? 0;

  // Rent: per day (accrued from weekly)
  const rent = branch.rentPerDay ?? 0;

  // Utilities: per day (based on hours open, night lighting)
  const utilities = branch.electricityCost ?? 0;

  // Cleaning: daily
  const cleaning = branch.cleaningCost ?? 0;

  // Maintenance: not tracked daily in T2 MVP
  const maintenance = 0;

  // Marketing: cost of active campaigns (T2: track per campaign)
  const marketing = 0;

  // Delivery commission: not tracked in T2 MVP
  const delivery = 0;

  // Permits: monthly, but can show in daily statement (pro-rated)
  const permits = calculatePermitCost(1, 3.0, "UMI") / 30; // pro-rated

  // Waste: when stock spoils
  const ingredients = waste.spoiledQty ? calculateWasteCost(waste.spoiledQty, waste.ingredientBasePrice ?? 0) : 0;

  const total = packaging + payment + wages + rent + utilities + cleaning + maintenance + marketing + delivery + permits + ingredients;

  return {
    ingredients,
    packaging,
    payment,
    wages,
    rent,
    utilities,
    cleaning,
    maintenance,
    marketing,
    delivery,
    permits,
    total,
  };
}
