/**
 * Suppliers (gameplay-loop.md §9.1).
 * T2 MVP: pasar tradisional, agen/grosir, darurat (emergency).
 * Era 2+: premium, direct farm, cooperative.
 */

import type { IngredientId } from "./ingredients";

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
    priceMult: 1.0,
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
  status: OrderStatus;
  /** Actual delivery day (when delivered). */
  deliveredDay?: number;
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
 * Check if an order is ready for delivery (§9.1 reliability).
 * Returns true if delivery should happen, false if late.
 */
export function shouldDeliver(order: PurchaseOrder, currentDay: number, random: number): boolean {
  if (order.status !== "pending") return false;
  if (currentDay < order.expectedDeliveryDay) return false;

  const supplier = SUPPLIERS[order.supplierId];

  // Check reliability: random [0,1) < reliability = on time
  const onTime = random < supplier.reliability;

  if (!onTime && order.status === "pending") {
    // Mark as late (will deliver next day)
    order.status = "late";
    return false;
  }

  return true;
}

/**
 * Deliver an order, returning the received batch details.
 */
export function deliverOrder(
  order: PurchaseOrder,
  currentDay: number,
  shelfLifeDays: number,
  qualityVariance: number = 0, // -0.05 to +0.05 for pasar
): {
  readonly qty: number;
  readonly quality: number;
  readonly unitCost: number;
  readonly expiresDay: number;
} {
  order.status = "delivered";
  order.deliveredDay = currentDay;

  const supplier = SUPPLIERS[order.supplierId];
  const quality = Math.max(0, Math.min(1, 1.0 + supplier.qualityAdjust + qualityVariance));
  const expiresDay = currentDay + shelfLifeDays;

  return {
    qty: order.qty,
    quality,
    unitCost: order.unitPrice,
    expiresDay,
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
 * T2 MVP: manual suggestions shown in Persiapan.
 * Era 2: auto-order with rules.
 */
export function generateReorderSuggestions(
  forecastServings: number,
  currentStock: Record<IngredientId, number>,
  ingredientBasePrices: Record<IngredientId, number>,
  preferredSupplier: SupplierId = "agen",
  safetyFactor: number = 1.15, // seimbang
): readonly ReorderSuggestion[] {
  // T2 MVP: simple suggestion per ingredient
  // Full implementation: per-ingredient suppliers, standing orders, safety stock

  const suggestions: ReorderSuggestion[] = [];
  const supplier = SUPPLIERS[preferredSupplier];

  for (const [ingredientId, basePrice] of Object.entries(ingredientBasePrices)) {
    const stock = currentStock[ingredientId as IngredientId] ?? 0;
    const required = forecastServings * safetyFactor; // simplified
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

  return suggestions;
}
