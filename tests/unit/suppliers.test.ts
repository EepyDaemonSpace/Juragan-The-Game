/**
 * Supplier features tests: bulk discounts and limited stock (GDD §9.1, T2).
 */

import { describe, it, expect } from "vitest";
import { generateReorderSuggestions, deliverOrder, createPurchaseOrder, SUPPLIERS, BULK_DISCOUNT } from "../../src/game/tycoon/suppliers";
import { INGREDIENTS, type IngredientId } from "../../src/game/tycoon/ingredients";

describe("Agen bulk discount (§9.1)", () => {
  const basePrices = {
    ...Object.fromEntries(Object.values(INGREDIENTS).map((i) => [i.id, i.basePrice])),
    beras: 12000, telur: 2500, minyak: 20000, bumbu: 5000, teh: 8000, gula: 10000, es: 3000,
  } as Record<IngredientId, number>;
  const stock = Object.fromEntries(Object.keys(INGREDIENTS).map((id) => [id, 0])) as Record<IngredientId, number>;

  it("applies 0.92× discount when order ≥ Rp200k", () => {
    // Large forecast to trigger bulk
    const bigForecast = { nasi_goreng: 100 }; // Will need lots of ingredients
    const suggestions = generateReorderSuggestions(bigForecast, stock, basePrices, "agen", 1.15);

    const total = suggestions.reduce((sum, s) => sum + s.totalCost, 0);
    expect(total).toBeGreaterThanOrEqual(BULK_DISCOUNT.threshold);

    // Check that unit prices reflect bulk discount
    for (const s of suggestions) {
      const basePrice = basePrices[s.ingredientId];
      const expectedNormalPrice = Math.round(basePrice * SUPPLIERS.agen.priceMult);
      const expectedBulkPrice = Math.round(expectedNormalPrice * BULK_DISCOUNT.discountMult);
      expect(s.unitPrice).toBe(expectedBulkPrice);
    }
  });

  it("no discount when order < Rp200k", () => {
    // Small forecast
    const smallForecast = { es_teh: 5 }; // Just a few drinks
    const suggestions = generateReorderSuggestions(smallForecast, stock, basePrices, "agen", 1.0);

    const total = suggestions.reduce((sum, s) => sum + s.totalCost, 0);
    expect(total).toBeLessThan(BULK_DISCOUNT.threshold);

    // Unit prices should be normal rate (1.0×)
    for (const s of suggestions) {
      const basePrice = basePrices[s.ingredientId];
      const expectedPrice = Math.round(basePrice * SUPPLIERS.agen.priceMult);
      expect(s.unitPrice).toBe(expectedPrice);
    }
  });

  it("pasar never gets bulk discount", () => {
    const bigForecast = { nasi_goreng: 100 };
    const suggestions = generateReorderSuggestions(bigForecast, stock, basePrices, "pasar", 1.15);

    // Pasar uses 0.85× regardless of order size
    for (const s of suggestions) {
      const basePrice = basePrices[s.ingredientId];
      const expectedPrice = Math.round(basePrice * SUPPLIERS.pasar.priceMult);
      expect(s.unitPrice).toBe(expectedPrice);
    }
  });
});

describe("Pasar limited stock (§9.1)", () => {
  it("delivers full order when stock is available (90% of time)", () => {
    const order = createPurchaseOrder("test-1", "pasar", "beras", 10, 10200, 1);
    const rng = 0.5; // Above 0.1 threshold = no limit

    const result = deliverOrder(order, 2, 90, 0, rng);
    expect(result.batch.qty).toBe(10); // Full qty delivered
  });

  it("delivers 50% when stock is limited (10% of time)", () => {
    const order = createPurchaseOrder("test-2", "pasar", "telur", 20, 2550, 1);
    const rng = 0.05; // Below 0.1 threshold = limited

    const result = deliverOrder(order, 2, 14, 0, rng);
    expect(result.batch.qty).toBe(10); // 50% of 20 = 10
  });

  it("agen always delivers full order", () => {
    const order = createPurchaseOrder("test-3", "agen", "beras", 10, 12000, 1);
    const rng = 0.05; // Even with low RNG, agen delivers full

    const result = deliverOrder(order, 2, 90, 0, rng);
    expect(result.batch.qty).toBe(10); // Full qty
  });
});
