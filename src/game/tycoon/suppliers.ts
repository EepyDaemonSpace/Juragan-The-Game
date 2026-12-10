/**
 * Suppliers (gameplay-loop.md §9.1).
 * T2 MVP: pasar tradisional, agen/grosir, darurat (emergency).
 * Era 2+: premium, direct farm, cooperative.
 */

import type { DishId } from "./data";
import { RECIPE_INGREDIENTS, type IngredientId, type SafetyLevel } from "./ingredients";
import { seeded } from "./seeded";

// ------------------------------------------------------------ types

export type SupplierId =
  | "pasar" // Traditional market
  | "agen" // Wholesaler (Pak Joko)
  | "darurat" // Emergency
  | "premium" // Era 2
  | "petani" // Direct farm, Era 3
  | "koperasi"; // Cooperative, Era 3

/** Supplier definition (§9.1 table). */
export interface SupplierDef {
  readonly id: SupplierId;
  readonly name: string;
  /** Price multiplier vs base ingredient price. */
  readonly priceMult: number;
  /** Daily price swing (±%). */
  readonly volatility: number;
  /** Quality adjustment to dish quality. */
  readonly qualityAdjust: number;
  /** Reliability 0-1 (1 = always on time). */
  readonly reliability: number;
  /** Delivery time in phases (0 = same day, 1 = next day). */
  readonly deliveryPhases: number;
  /** Minimum order value (Rp), 0 = no minimum. */
  readonly minOrder: number;
  /** Era when this supplier unlocks. */
  readonly unlockEra: number;
}

/**
 * T2 MVP suppliers (§9.1 lines 3197-3200).
 * Pasar: cheap, variable quality, 10% late = 0.9 reliability.
 * Agen: base price, reliable, next-day.
 * Darurat: expensive, same-phase, small quantities only.
 */
export const SUPPLIERS: Readonly<Record<SupplierId, SupplierDef>> = {
  pasar: {
    id: "pasar",
    name: "Pasar Tradisional",
    priceMult: 0.85,
    volatility: 0.08, // ±8%
    qualityAdjust: 0, // variable -0.05 to +0.05 (handled per batch)
    reliability: 0.9, // 10% chance late by half phase
    deliveryPhases: 0, // same day
    minOrder: 0,
    unlockEra: 1,
  },
  agen: {
    id: "agen",
    name: "Agen / Grosir (Pak Joko)",
    priceMult: 1.0, // 0.92 in bulk (see BULK_DISCOUNT)
    volatility: 0.03, // ±3%
    qualityAdjust: 0, // good quality baseline
    reliability: 1.0, // always on time
    deliveryPhases: 1, // next-day
    minOrder: 50_000, // minimum order
    unlockEra: 1,
  },
  darurat: {
    id: "darurat",
    name: "Darurat (Emergency)",
    priceMult: 1.6,
    volatility: 0, // no swing
    qualityAdjust: 0, // variable
    reliability: 1.0, // within the phase
    deliveryPhases: 0, // same phase
    minOrder: 0,
    unlockEra: 1,
  },
  premium: {
    id: "premium",
    name: "Premium Supplier",
    priceMult: 1.3,
    volatility: 0.02, // ±2%
    qualityAdjust: 0.1, // +0.10 dish quality
    reliability: 1.0,
    deliveryPhases: 1,
    minOrder: 100_000,
    unlockEra: 2,
  },
  petani: {
    id: "petani",
    name: "Langsung Petani / Nelayan",
    priceMult: 0.8, // at volume
    volatility: 0.05, // seasonal
    qualityAdjust: 0.15, // high, fresh
    reliability: 0.95, // seasonal supply
    deliveryPhases: 2, // needs planning
    minOrder: 200_000,
    unlockEra: 3,
  },
  koperasi: {
    id: "koperasi",
    name: "Koperasi",
    priceMult: 0.9,
    volatility: 0.01, // ±1%, stable
    qualityAdjust: 0.05, // good
    reliability: 0.98,
    deliveryPhases: 1,
    minOrder: 75_000,
    unlockEra: 3,
  },
};

// ------------------------------------------------------------ supplier constants

/** Agen bulk discount threshold (§9.1: ×0.92 in bulk). */
export const BULK_DISCOUNT = {
  /** Order value threshold for bulk pricing (Rp). */
  threshold: 200_000,
  /** Price multiplier when bulk threshold met (instead of 1.0). */
  discountMult: 0.92,
} as const;

/** Pasar limited stock (§9.1: sometimes can't fulfill full orders). */
export const PASAR_STOCK = {
  /** Chance per ingredient that pasar has limited stock today (10%). */
  limitedChance: 0.1,
  /** Stock limit multiplier when limited (50% of requested). */
  limitMult: 0.5,
} as const;

// ------------------------------------------------------------ purchase orders

/** Purchase order status. */
export type OrderStatus =
  | "pending" // Placed, not delivered
  | "delivered" // Received
  | "late" // Delivery delayed
  | "cancelled"; // Cancelled before delivery

/** A purchase order (§9 lifecycle). */
export interface PurchaseOrder {
  readonly orderId: string;
  readonly supplierId: SupplierId;
  readonly ingredientId: IngredientId;
  /** Quantity ordered (in ingredient's unit). */
  readonly qty: number;
  /** Unit price agreed (Rp per unit). */
  readonly unitPrice: number;
  /** Total cost (qty × unitPrice). */
  readonly totalCost: number;
  /** Day ordered. */
  readonly orderedDay: number;
  /** Expected delivery day. */
  readonly expectedDeliveryDay: number;
  /** Current status. */
  readonly status: OrderStatus;
  /** Actual delivery day (when delivered). */
  readonly deliveredDay?: number;
}

/**
 * Calculate purchase price for an ingredient from a supplier (§9.1).
 * Returns unit price in Rp.
 */
export function calculatePurchasePrice(
  basePrice: number,
  supplier: SupplierDef,
  dailySwing: number = 0, // -1 to +1 random factor
): number {
  const priceMult = supplier.priceMult;
  const swing = dailySwing * supplier.volatility;
  return Math.round(basePrice * priceMult * (1 + swing));
}

/**
 * Create a purchase order (§9 lifecycle).
 */
export function createPurchaseOrder(
  orderId: string,
  supplierId: SupplierId,
  ingredientId: IngredientId,
  qty: number,
  unitPrice: number,
  currentDay: number,
): PurchaseOrder {
  const supplier = SUPPLIERS[supplierId];
  const totalCost = qty * unitPrice;
  const expectedDeliveryDay = currentDay + supplier.deliveryPhases;

  return {
    orderId,
    supplierId,
    ingredientId,
    qty,
    unitPrice,
    totalCost,
    orderedDay: currentDay,
    expectedDeliveryDay,
    status: "pending",
  };
}

/**
 * Check if an order arrives now (§9.1 reliability). Pure: returns the order with its
 * new status instead of changing it. An unreliable supplier may be late once; a late
 * order always arrives at the next check.
 */
export function shouldDeliver(
  order: PurchaseOrder,
  currentDay: number,
  random: number,
): { readonly deliver: boolean; readonly order: PurchaseOrder } {
  if (order.status === "late") return { deliver: true, order };
  if (order.status !== "pending" || currentDay < order.expectedDeliveryDay) return { deliver: false, order };

  // random [0,1) < reliability = on time
  if (random < SUPPLIERS[order.supplierId].reliability) return { deliver: true, order };
  return { deliver: false, order: { ...order, status: "late" } };
}

/**
 * Deliver an order, returning the received batch details.
 */
export function deliverOrder(
  order: PurchaseOrder,
  currentDay: number,
  shelfLifeDays: number,
  qualityVariance: number = 0, // -0.05 to +0.05 for pasar
  /** Seeded RNG for pasar stock limits (0-1). */
  stockLimitRng: number = 0,
): {
  readonly order: PurchaseOrder;
  readonly batch: {
    readonly qty: number;
    readonly quality: number;
    readonly unitCost: number;
    readonly expiresDay: number;
  };
} {
  const supplier = SUPPLIERS[order.supplierId];
  const quality = Math.max(0, Math.min(1, 1.0 + supplier.qualityAdjust + qualityVariance));
  const expiresDay = currentDay + shelfLifeDays;

  // Pasar limited stock (§9.1: sometimes can't fulfill full orders)
  let qty = order.qty;
  if (order.supplierId === "pasar" && stockLimitRng < PASAR_STOCK.limitedChance) {
    qty = Math.ceil(order.qty * PASAR_STOCK.limitMult);
  }

  return {
    order: { ...order, status: "delivered", deliveredDay: currentDay },
    batch: { qty, quality, unitCost: order.unitPrice, expiresDay },
  };
}

// ------------------------------------------------------------ reorder assistant

/** Reorder assistant suggestion (§9 T2 manual order). */
export interface ReorderSuggestion {
  readonly ingredientId: IngredientId;
  readonly recommendedQty: number;
  readonly supplier: SupplierId;
  readonly unitPrice: number;
  readonly totalCost: number;
  /** Stock level after this order arrives. */
  readonly projectedStock: number;
}

/**
 * Generate reorder suggestions for a forecast (§9 reorder assistant).
 * Per ingredient: Σ forecastServings(dish) × usagePerServing × safetyFactor − stock.
 * T2 MVP: manual suggestions shown in Persiapan. Era 2: auto-order with rules.
 */
export function generateReorderSuggestions(
  forecastServings: Partial<Record<DishId, number>>,
  currentStock: Record<IngredientId, number>,
  ingredientBasePrices: Record<IngredientId, number>,
  preferredSupplier: SupplierId = "agen",
  safetyFactor: number = 1.15, // seimbang
): readonly ReorderSuggestion[] {
  const usage: Partial<Record<IngredientId, number>> = {};
  for (const [dishId, servings] of Object.entries(forecastServings) as [DishId, number][]) {
    for (const { ingredientId, qtyPerServing } of RECIPE_INGREDIENTS[dishId] ?? []) {
      usage[ingredientId] = (usage[ingredientId] ?? 0) + servings * qtyPerServing;
    }
  }

  const suggestions: ReorderSuggestion[] = [];
  const supplier = SUPPLIERS[preferredSupplier];

  for (const [ingredientId, basePrice] of Object.entries(ingredientBasePrices)) {
    const stock = currentStock[ingredientId as IngredientId] ?? 0;
    const required = (usage[ingredientId as IngredientId] ?? 0) * safetyFactor;
    const qty = Math.max(0, required - stock);

    if (qty > 0) {
      const unitPrice = calculatePurchasePrice(basePrice, supplier);
      suggestions.push({
        ingredientId: ingredientId as IngredientId,
        recommendedQty: Math.ceil(qty * 100) / 100,
        supplier: preferredSupplier,
        unitPrice,
        totalCost: Math.round(qty * unitPrice),
        projectedStock: stock + qty,
      });
    }
  }

  // Apply bulk discount for agen orders (§9.1: ×0.92 in bulk when total ≥ Rp200k)
  if (preferredSupplier === "agen") {
    const totalBeforeDiscount = suggestions.reduce((sum, s) => sum + s.totalCost, 0);
    if (totalBeforeDiscount >= BULK_DISCOUNT.threshold) {
      // Recalculate with bulk discount multiplier
      return suggestions.map((s) => {
        const discountedUnit = Math.round(s.unitPrice * BULK_DISCOUNT.discountMult);
        return {
          ...s,
          unitPrice: discountedUnit,
          totalCost: Math.round(s.recommendedQty * discountedUnit),
        };
      });
    }
  }

  return suggestions;
}

// ------------------------------------------------------------ the order plan (T2 phase 3)

/** Who the nightly order goes to in T2 (§9.1: the two start suppliers). */
export type PlanSupplier = "agen" | "pasar";

/** A branch's standing order choice, set in Persiapan; skipped nights keep the last one (§4). */
export interface OrderPlan {
  readonly level: SafetyLevel;
  readonly supplier: PlanSupplier;
}

export const DEFAULT_ORDER_PLAN: OrderPlan = { level: "seimbang", supplier: "agen" };

/** §9 safety factors: hemat / seimbang / aman. */
export const SAFETY_FACTORS: Readonly<Record<SafetyLevel, number>> = { hemat: 1.0, seimbang: 1.15, aman: 1.35 };

/** §9: `safetyFactor × (1 + 0.1 × (1 − supplierReliability))`: an unreliable supplier asks for a little more. */
export function planSafety(plan: OrderPlan): number {
  return SAFETY_FACTORS[plan.level] * (1 + 0.1 * (1 - SUPPLIERS[plan.supplier].reliability));
}

/** A pasar order that comes late arrives this many minutes after 06:00: half of Pagi (§9.1 "late by half a phase"). */
export const LATE_MINUTES = 120;

/** Servings an emergency buy brings (§9.1 darurat: "small quantities"). */
export const EMERGENCY_SERVINGS = 10;

/** Today's price swing for an ingredient, −1…1 of the supplier's volatility; the same on every load. */
export function dailySwing(seedKey: string, day: number, ingredientId: IngredientId): number {
  return seeded(`${seedKey}|price|${day}|${ingredientId}`)() * 2 - 1;
}

/** Pasar quality varies ±0.05 per delivery (§9.1); other suppliers 0. */
export function qualityVariance(seedKey: string, order: PurchaseOrder): number {
  return order.supplierId === "pasar" ? (seeded(`${seedKey}|quality|${order.orderId}`)() * 2 - 1) * 0.05 : 0;
}
