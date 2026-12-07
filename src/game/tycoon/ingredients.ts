/**
 * Ingredients, stock and suppliers (gameplay-loop.md §9).
 * T2 MVP: tracks only the 5-7 ingredients the starter dishes use (beras, telur, minyak,
 * bumbu for Nasi Goreng; teh, gula, es for Es Teh).
 */

import type { DishId } from "./data";

// ------------------------------------------------------------ types

/** Ingredient categories (§9). */
export type IngredientCategory =
  | "protein" // daging, ayam, telur
  | "sayuran" // vegetables
  | "bahan_pokok" // staples: beras, mie
  | "bumbu" // seasonings
  | "susu" // dairy
  | "minuman" // beverages: teh, kopi
  | "kemasan" // packaging
  | "kebersihan"; // cleaning supplies

/** Storage types (§9): determines spoilage rate and capacity pool. */
export type StorageType =
  | "kering" // dry pantry
  | "dingin" // chilled fridge
  | "beku"; // frozen

/** Unit of measure. */
export type Unit = "kg" | "gram" | "liter" | "ml" | "butir" | "pak";

export type IngredientId =
  | "beras"
  | "telur"
  | "minyak"
  | "bumbu"
  | "teh"
  | "gula"
  | "es";

/** Ingredient definition (§9 ingredient model). */
export interface IngredientDef {
  readonly id: IngredientId;
  readonly name: string;
  readonly category: IngredientCategory;
  readonly unit: Unit;
  /** Base market price (Rp per unit). */
  readonly basePrice: number;
  /** Price volatility (±% daily swing). */
  readonly volatility: number;
  /** Shelf life in days. */
  readonly shelfLifeDays: number;
  /** Storage type required. */
  readonly storage: StorageType;
  /** Quality grade baseline (affects dish quality). */
  readonly quality: number;
}

/**
 * T2 MVP ingredients (§9 lines 3122-3124).
 * Full catalogue arrives with their dishes.
 */
export const INGREDIENTS: Readonly<Record<IngredientId, IngredientDef>> = {
  // Nasi Goreng ingredients
  beras: {
    id: "beras",
    name: "Beras",
    category: "bahan_pokok",
    unit: "kg",
    basePrice: 12_000,
    volatility: 0.03, // ±3%
    shelfLifeDays: 90, // dry goods keep long
    storage: "kering",
    quality: 1.0,
  },
  telur: {
    id: "telur",
    name: "Telur",
    category: "protein",
    unit: "butir",
    basePrice: 2_500,
    volatility: 0.05, // ±5%
    shelfLifeDays: 21,
    storage: "dingin",
    quality: 1.0,
  },
  minyak: {
    id: "minyak",
    name: "Minyak Goreng",
    category: "bahan_pokok",
    unit: "liter",
    basePrice: 15_000,
    volatility: 0.04, // ±4%
    shelfLifeDays: 180,
    storage: "kering",
    quality: 1.0,
  },
  bumbu: {
    id: "bumbu",
    name: "Bumbu Dasar",
    category: "bumbu",
    unit: "pak",
    basePrice: 8_000,
    volatility: 0.03,
    shelfLifeDays: 60,
    storage: "kering",
    quality: 1.0,
  },

  // Es Teh ingredients
  teh: {
    id: "teh",
    name: "Teh",
    category: "minuman",
    unit: "pak",
    basePrice: 10_000,
    volatility: 0.02, // ±2%
    shelfLifeDays: 365, // dry tea keeps very long
    storage: "kering",
    quality: 1.0,
  },
  gula: {
    id: "gula",
    name: "Gula Pasir",
    category: "bahan_pokok",
    unit: "kg",
    basePrice: 13_000,
    volatility: 0.03,
    shelfLifeDays: 365, // sugar keeps indefinitely
    storage: "kering",
    quality: 1.0,
  },
  es: {
    id: "es",
    name: "Es Batu",
    category: "minuman",
    unit: "kg",
    basePrice: 5_000,
    volatility: 0.01, // very stable
    shelfLifeDays: 90, // doesn't spoil when frozen, but can sublimate
    storage: "beku",
    quality: 1.0,
  },
} as const;

// ------------------------------------------------------------ recipe usage

/** Ingredient usage per serving (§9). */
export interface RecipeIngredient {
  readonly ingredientId: IngredientId;
  /** Quantity consumed per serving. */
  readonly qtyPerServing: number;
}

/**
 * Recipe ingredient requirements (§8.1 + §9).
 * T2 MVP: starter dishes only.
 */
export const RECIPE_INGREDIENTS: Readonly<Record<DishId, readonly RecipeIngredient[]>> = {
  nasi_goreng: [
    { ingredientId: "beras", qtyPerServing: 0.15 }, // 150g rice per plate
    { ingredientId: "telur", qtyPerServing: 1 }, // 1 egg
    { ingredientId: "minyak", qtyPerServing: 0.02 }, // 20ml oil
    { ingredientId: "bumbu", qtyPerServing: 0.1 }, // 1/10 pack
  ],
  es_teh: [
    { ingredientId: "teh", qtyPerServing: 0.01 }, // 10g tea per glass
    { ingredientId: "gula", qtyPerServing: 0.03 }, // 30g sugar
    { ingredientId: "es", qtyPerServing: 0.1 }, // 100g ice
  ],
  // Other dishes have no ingredients in T2 MVP
  kopi_susu: [],
  mie_goreng: [],
  bakso: [],
  gado_gado: [],
  soto_ayam: [],
  sate_ayam: [],
  martabak: [],
  rendang: [],
} as const;

// ------------------------------------------------------------ stock batch

/** A batch of ingredient stock (§9 batches). */
export interface StockBatch {
  readonly ingredientId: IngredientId;
  /** Quantity remaining (in ingredient's unit). */
  quantity: number;
  /** Quality 0-1 (affects dish quality). */
  quality: number;
  /** Day received (for FEFO). */
  receivedDay: number;
  /** Day this batch expires. */
  expiresDay: number;
  /** Storage type this batch is in. */
  storageType: StorageType;
  /** Unit cost (Rp per unit, for COGS tracking). */
  unitCost: number;
}

/** Stock-out policy per dish (§9 lines 3154-3162). */
export type StockOutPolicy =
  | "stop_selling" // Show "Habis", guests pick another
  | "substitute" // Use allowed substitute (T4)
  | "limit" // Limit to N portions (T4)
  | "emergency_buy"; // Emergency supplier (T4)

// ------------------------------------------------------------ constants

/** Maximum batches per ingredient (§9). */
export const MAX_BATCHES = 6;

/** FEFO: first expiring, first out (§9). */
export function sortBatchesFEFO(batches: StockBatch[]): StockBatch[] {
  return [...batches].sort((a, b) => a.expiresDay - b.expiresDay);
}

/**
 * Calculate batch quality degradation over time (§9 lines 3172-3173).
 * quality(batch, t) = q0 × max(0, 1 − ageDays / shelfLifeDays × storageMismatch)
 * storageMismatch = 1 (correct storage) or 2 (wrong storage)
 */
export function batchQuality(
  batch: StockBatch,
  currentDay: number,
  correctStorage: StorageType,
): number {
  const ageDays = currentDay - batch.receivedDay;
  const ingredient = INGREDIENTS[batch.ingredientId];
  const shelfLife = ingredient.shelfLifeDays;
  const storageMismatch = batch.storageType === correctStorage ? 1 : 2;

  const degradation = (ageDays / shelfLife) * storageMismatch;
  return batch.quality * Math.max(0, 1 - degradation);
}

/**
 * Check if a batch is usable (quality > 0).
 */
export function batchUsable(batch: StockBatch, currentDay: number): boolean {
  const ingredient = INGREDIENTS[batch.ingredientId];
  return batchQuality(batch, currentDay, ingredient.storage) > 0;
}

// ------------------------------------------------------------ stock consumption

/**
 * Result of consuming ingredients from stock.
 */
export interface ConsumeResult {
  /** Whether the consumption succeeded. */
  readonly success: boolean;
  /** Batches after consumption (mutated). */
  readonly batches: StockBatch[];
  /** Average quality of consumed ingredients (0-1). */
  readonly avgQuality: number;
  /** Total cost of goods sold (COGS) for this consumption. */
  readonly cogs: number;
  /** Missing ingredients that prevented consumption. */
  readonly missing?: readonly IngredientId[];
}

/**
 * Consume ingredients for one dish serving using FEFO (§9).
 * Returns updated batches and consumption result.
 *
 * FEFO: consumes from earliest-expiring usable batch first.
 * Stock never goes negative (§9 edge cases).
 */
export function consumeIngredients(
  dishId: DishId,
  batches: StockBatch[],
  currentDay: number,
): ConsumeResult {
  const recipe = RECIPE_INGREDIENTS[dishId];
  if (!recipe || recipe.length === 0) {
    // Dish has no ingredients in T2 MVP
    return { success: true, batches, avgQuality: 1.0, cogs: 0 };
  }

  // Check availability first
  const missing: IngredientId[] = [];
  for (const { ingredientId, qtyPerServing } of recipe) {
    const available = availableStock(batches, ingredientId, currentDay);
    if (available < qtyPerServing) {
      missing.push(ingredientId);
    }
  }

  if (missing.length > 0) {
    return { success: false, batches, avgQuality: 0, cogs: 0, missing };
  }

  // Consume from batches using FEFO
  let totalQuality = 0;
  let totalCogs = 0;
  const updatedBatches = [...batches];

  for (const { ingredientId, qtyPerServing } of recipe) {
    let remaining = qtyPerServing;
    const ingredient = INGREDIENTS[ingredientId];

    // Sort usable batches by expiry (FEFO)
    const usableBatches = updatedBatches
      .filter((b) => b.ingredientId === ingredientId && batchUsable(b, currentDay))
      .sort((a, b) => a.expiresDay - b.expiresDay);

    for (const batch of usableBatches) {
      if (remaining <= 0) break;

      const consume = Math.min(remaining, batch.quantity);
      batch.quantity -= consume;
      remaining -= consume;

      // Track quality and COGS
      const quality = batchQuality(batch, currentDay, ingredient.storage);
      totalQuality += quality * consume;
      totalCogs += batch.unitCost * consume;
    }
  }

  // Remove empty batches
  const filtered = updatedBatches.filter((b) => b.quantity > 0);

  // Average quality weighted by quantity consumed
  const totalQtyConsumed = recipe.reduce((sum, r) => sum + r.qtyPerServing, 0);
  const avgQuality = totalQtyConsumed > 0 ? totalQuality / totalQtyConsumed : 1.0;

  return { success: true, batches: filtered, avgQuality, cogs: totalCogs };
}

/**
 * Calculate available usable stock for an ingredient (§9).
 */
export function availableStock(
  batches: readonly StockBatch[],
  ingredientId: IngredientId,
  currentDay: number,
): number {
  return batches
    .filter((b) => b.ingredientId === ingredientId && batchUsable(b, currentDay))
    .reduce((sum, b) => sum + b.quantity, 0);
}

/**
 * Check if a dish can be made with current stock (§9 honest Habis).
 */
export function canMakeDish(
  dishId: DishId,
  batches: readonly StockBatch[],
  currentDay: number,
): boolean {
  const recipe = RECIPE_INGREDIENTS[dishId];
  if (!recipe || recipe.length === 0) return true; // No ingredients needed

  for (const { ingredientId, qtyPerServing } of recipe) {
    const available = availableStock(batches, ingredientId, currentDay);
    if (available < qtyPerServing) return false;
  }

  return true;
}

/**
 * Count how many servings of a dish can be made (§9 limit policy).
 */
export function countServingsAvailable(
  dishId: DishId,
  batches: readonly StockBatch[],
  currentDay: number,
): number {
  const recipe = RECIPE_INGREDIENTS[dishId];
  if (!recipe || recipe.length === 0) return Infinity;

  let minServings = Infinity;

  for (const { ingredientId, qtyPerServing } of recipe) {
    const available = availableStock(batches, ingredientId, currentDay);
    const servings = Math.floor(available / qtyPerServing);
    minServings = Math.min(minServings, servings);
  }

  return minServings;
}

// ------------------------------------------------------------ reorder calculation

/**
 * Safety factor levels (§9 lines 3170-3171).
 */
export type SafetyLevel = "hemat" | "seimbang" | "aman";

/**
 * Reorder recommendation (§9 reorder assistant).
 */
export interface ReorderRecommendation {
  readonly ingredientId: IngredientId;
  /** Recommended quantity to order. */
  readonly qty: number;
  /** Estimated cost (basePrice × qty, before supplier). */
  readonly estimatedCost: number;
  /** Usable stock currently available. */
  readonly currentStock: number;
}

/**
 * Calculate recommended order quantity (§9 lines 3170-3171).
 *
 * recommendedQty = forecastServings × usagePerServing × safetyFactor − usableStock − confirmedIncoming
 * safetyFactor = 1.0 (hemat) | 1.15 (seimbang) | 1.35 (aman)
 */
export function recommendReorder(
  dishId: DishId,
  forecastServings: number,
  batches: readonly StockBatch[],
  currentDay: number,
  safetyLevel: SafetyLevel = "seimbang",
  confirmedIncoming: number = 0,
): readonly ReorderRecommendation[] {
  const recipe = RECIPE_INGREDIENTS[dishId];
  if (!recipe || recipe.length === 0) return [];

  const safetyFactors: Record<SafetyLevel, number> = {
    hemat: 1.0,
    seimbang: 1.15,
    aman: 1.35,
  };
  const safetyFactor = safetyFactors[safetyLevel];

  const recommendations: ReorderRecommendation[] = [];

  for (const { ingredientId, qtyPerServing } of recipe) {
    const usableStock = availableStock(batches, ingredientId, currentDay);
    const required = forecastServings * qtyPerServing * safetyFactor;
    const qty = Math.max(0, required - usableStock - confirmedIncoming);

    const ingredient = INGREDIENTS[ingredientId];
    const estimatedCost = ingredient.basePrice * qty;

    recommendations.push({
      ingredientId,
      qty: Math.ceil(qty * 100) / 100, // Round to 2 decimals
      estimatedCost: Math.round(estimatedCost),
      currentStock: usableStock,
    });
  }

  return recommendations;
}

// ------------------------------------------------------------ branch integration

/**
 * Get stock batches from branch state (§9 T2 MVP integration).
 */
export function getBranchStock(branch: { readonly stock?: readonly StockBatch[] }): StockBatch[] {
  return branch.stock ? [...branch.stock] : [];
}

/**
 * Update branch stock after consumption (§9).
 * Returns new branch state with updated stock.
 */
export function updateBranchStock<T extends { readonly stock?: readonly StockBatch[] }>(
  branch: T,
  newBatches: readonly StockBatch[],
): T {
  return { ...branch, stock: newBatches };
}

/**
 * Get stock-out policy for a dish (§9).
 */
export function getStockOutPolicy(
  branch: { readonly stockOutPolicy?: Readonly<Partial<Record<DishId, StockOutPolicy>>> },
  dishId: DishId,
): StockOutPolicy {
  return branch.stockOutPolicy?.[dishId] ?? "stop_selling";
}

/**
 * Check if a dish should show "Habis" (sold out) on the menu (§9 honest Habis).
 * Returns true if stock-out policy is "stop_selling" and ingredients are insufficient.
 */
export function isDishHabis(
  dishId: DishId,
  branch: { readonly stock?: readonly StockBatch[]; readonly stockOutPolicy?: Readonly<Partial<Record<DishId, StockOutPolicy>>> },
  currentDay: number,
): boolean {
  const policy = getStockOutPolicy(branch, dishId);
  if (policy !== "stop_selling") return false;

  const batches = getBranchStock(branch);
  return !canMakeDish(dishId, batches, currentDay);
}
