/**
 * Unit tests for suppliers system (suppliers.ts, GDD §9.1 T2 MVP).
 */
import { describe, expect, it } from "vitest";
import {
  SUPPLIERS,
  calculatePurchasePrice,
  createPurchaseOrder,
  shouldDeliver,
  deliverOrder,
  generateReorderSuggestions,
} from "@game/tycoon/suppliers";

describe("SUPPLIERS definitions (§9.1 table)", () => {
  it("has all 6 supplier types", () => {
    const ids = Object.keys(SUPPLIERS);
    expect(ids).toHaveLength(6);
    expect(ids).toContain("pasar");
    expect(ids).toContain("agen");
    expect(ids).toContain("darurat");
    expect(ids).toContain("premium");
    expect(ids).toContain("petani");
    expect(ids).toContain("koperasi");
  });

  it("every supplier has required fields", () => {
    for (const supplier of Object.values(SUPPLIERS)) {
      expect(supplier.id).toBeDefined();
      expect(supplier.name).toBeTruthy();
      expect(supplier.priceMult).toBeGreaterThan(0);
      expect(supplier.volatility).toBeGreaterThanOrEqual(0);
      expect(supplier.reliability).toBeGreaterThan(0);
      expect(supplier.reliability).toBeLessThanOrEqual(1);
      expect(supplier.deliveryPhases).toBeGreaterThanOrEqual(0);
      expect(supplier.minOrder).toBeGreaterThanOrEqual(0);
      expect(supplier.unlockEra).toBeGreaterThanOrEqual(1);
    }
  });

  describe("pasar (traditional market)", () => {
    const pasar = SUPPLIERS.pasar;

    it("is cheapest at 0.85× base price", () => {
      expect(pasar.priceMult).toBe(0.85);
    });

    it("has highest volatility at ±8%", () => {
      expect(pasar.volatility).toBe(0.08);
    });

    it("has 90% reliability (10% chance late)", () => {
      expect(pasar.reliability).toBe(0.9);
    });

    it("delivers same day (0 phases)", () => {
      expect(pasar.deliveryPhases).toBe(0);
    });

    it("has no minimum order", () => {
      expect(pasar.minOrder).toBe(0);
    });

    it("unlocks at start (Era 1)", () => {
      expect(pasar.unlockEra).toBe(1);
    });
  });

  describe("agen (wholesaler, Pak Joko)", () => {
    const agen = SUPPLIERS.agen;

    it("sells at base price (1.0×)", () => {
      expect(agen.priceMult).toBe(1.0);
    });

    it("has ±3% volatility", () => {
      expect(agen.volatility).toBe(0.03);
    });

    it("is 100% reliable (always on time)", () => {
      expect(agen.reliability).toBe(1.0);
    });

    it("delivers next-day (1 phase)", () => {
      expect(agen.deliveryPhases).toBe(1);
    });

    it("has minimum order 50k", () => {
      expect(agen.minOrder).toBe(50_000);
    });

    it("unlocks at start (Era 1)", () => {
      expect(agen.unlockEra).toBe(1);
    });
  });

  describe("darurat (emergency)", () => {
    const darurat = SUPPLIERS.darurat;

    it("is most expensive at 1.6× base price", () => {
      expect(darurat.priceMult).toBe(1.6);
    });

    it("has no price swing", () => {
      expect(darurat.volatility).toBe(0);
    });

    it("delivers same phase (0 phases)", () => {
      expect(darurat.deliveryPhases).toBe(0);
    });

    it("has no minimum order (small quantities)", () => {
      expect(darurat.minOrder).toBe(0);
    });
  });
});

describe("calculatePurchasePrice (§9.1)", () => {
  it("applies supplier price multiplier", () => {
    const basePrice = 12_000; // beras
    const pasar = SUPPLIERS.pasar;

    const price = calculatePurchasePrice(basePrice, pasar, 0);
    // 12000 × 0.85 = 10200
    expect(price).toBe(10_200);
  });

  it("applies daily swing", () => {
    const basePrice = 12_000;
    const pasar = SUPPLIERS.pasar;

    // +50% of volatility range = +4%
    const priceUp = calculatePurchasePrice(basePrice, pasar, 0.5);
    // 12000 × 0.85 × 1.04 = 10608
    expect(priceUp).toBeCloseTo(10_608, 0);

    // -50% of volatility range = -4%
    const priceDown = calculatePurchasePrice(basePrice, pasar, -0.5);
    // 12000 × 0.85 × 0.96 = 9792
    expect(priceDown).toBeCloseTo(9_792, 0);
  });

  it("darurat has no swing", () => {
    const basePrice = 12_000;
    const darurat = SUPPLIERS.darurat;

    const price1 = calculatePurchasePrice(basePrice, darurat, 0);
    const price2 = calculatePurchasePrice(basePrice, darurat, 1);

    // 12000 × 1.6 = 19200, no swing
    expect(price1).toBe(19_200);
    expect(price2).toBe(19_200);
  });

  it("rounds to nearest Rp", () => {
    const basePrice = 2_501; // odd base price
    const pasar = SUPPLIERS.pasar;

    const price = calculatePurchasePrice(basePrice, pasar, 0);
    expect(Number.isInteger(price)).toBe(true);
  });
});

describe("createPurchaseOrder (§9 lifecycle)", () => {
  it("creates order with correct fields", () => {
    const order = createPurchaseOrder(
      "ord-001",
      "agen",
      "beras",
      10, // 10 kg
      12_000, // unit price
      1, // current day
    );

    expect(order.orderId).toBe("ord-001");
    expect(order.supplierId).toBe("agen");
    expect(order.ingredientId).toBe("beras");
    expect(order.qty).toBe(10);
    expect(order.unitPrice).toBe(12_000);
    expect(order.totalCost).toBe(120_000); // 10 × 12000
    expect(order.orderedDay).toBe(1);
    expect(order.status).toBe("pending");
  });

  it("calculates expected delivery day based on supplier", () => {
    // Pasar: same day (0 phases)
    const pasarOrder = createPurchaseOrder("ord-001", "pasar", "beras", 10, 10_000, 5);
    expect(pasarOrder.expectedDeliveryDay).toBe(5);

    // Agen: next day (1 phase)
    const agenOrder = createPurchaseOrder("ord-002", "agen", "beras", 10, 12_000, 5);
    expect(agenOrder.expectedDeliveryDay).toBe(6);
  });

  it("sets status to pending", () => {
    const order = createPurchaseOrder("ord-001", "agen", "beras", 10, 12_000, 1);
    expect(order.status).toBe("pending");
    expect(order.deliveredDay).toBeUndefined();
  });
});

describe("shouldDeliver (§9.1 reliability)", () => {
  it("does not deliver before the expected day", () => {
    const order = createPurchaseOrder("ord-001", "agen", "beras", 10, 12_000, 1);
    // Expected day 2, current day 1
    expect(shouldDeliver(order, 1, 0.5).deliver).toBe(false);
  });

  it("delivers on the expected day from a reliable supplier", () => {
    const order = createPurchaseOrder("ord-001", "agen", "beras", 10, 12_000, 1);
    expect(shouldDeliver(order, 2, 0.5).deliver).toBe(true);
  });

  it("marks an unlucky pasar order late without changing the original", () => {
    const order = createPurchaseOrder("ord-001", "pasar", "beras", 10, 10_000, 1);
    expect(shouldDeliver(order, 1, 0.5).deliver).toBe(true); // random < 0.9 = on time

    const lateOrder = createPurchaseOrder("ord-002", "pasar", "beras", 10, 10_000, 1);
    const result = shouldDeliver(lateOrder, 1, 0.95);
    expect(result.deliver).toBe(false);
    expect(result.order.status).toBe("late");
    expect(lateOrder.status).toBe("pending");
  });

  it("delivers a late order at the next check, never late twice", () => {
    const order = createPurchaseOrder("ord-001", "pasar", "beras", 10, 10_000, 1);
    const late = shouldDeliver(order, 1, 0.95).order;
    expect(shouldDeliver(late, 2, 0.99).deliver).toBe(true);
  });

  it("does not deliver an order already delivered", () => {
    const order = { ...createPurchaseOrder("ord-001", "agen", "beras", 10, 12_000, 1), status: "delivered" as const };
    expect(shouldDeliver(order, 2, 0.5).deliver).toBe(false);
  });
});

describe("deliverOrder (§9 lifecycle)", () => {
  it("returns the order marked delivered without changing the original", () => {
    const order = createPurchaseOrder("ord-001", "agen", "beras", 10, 12_000, 1);
    const { order: delivered } = deliverOrder(order, 2, 90);

    expect(delivered.status).toBe("delivered");
    expect(delivered.deliveredDay).toBe(2);
    expect(order.status).toBe("pending");
  });

  it("returns batch details with correct qty and cost", () => {
    const order = createPurchaseOrder("ord-001", "agen", "beras", 10, 12_000, 1);
    const { batch } = deliverOrder(order, 2, 90);

    expect(batch.qty).toBe(10);
    expect(batch.unitCost).toBe(12_000);
  });

  it("calculates expiry day from shelf life", () => {
    const order = createPurchaseOrder("ord-001", "agen", "beras", 10, 12_000, 1);
    const { batch } = deliverOrder(order, 2, 90); // 90-day shelf life

    expect(batch.expiresDay).toBe(92); // 2 + 90
  });

  it("applies supplier quality adjustment", () => {
    // Premium supplier: +0.10 quality, but clamped to 1.0
    const order = createPurchaseOrder("ord-001", "premium", "beras", 10, 15_000, 1);
    const { batch } = deliverOrder(order, 2, 90);

    // 1.0 + 0.10 = 1.10, clamped to 1.0
    expect(batch.quality).toBe(1.0);
  });

  it("applies quality variance (pasar)", () => {
    const order = createPurchaseOrder("ord-001", "pasar", "beras", 10, 10_000, 1);

    // +0.05 variance: 1.0 + 0 + 0.05 = 1.05, clamped to 1.0
    expect(deliverOrder(order, 2, 90, 0.05).batch.quality).toBe(1.0);

    // -0.05 variance: 1.0 + 0 - 0.05 = 0.95
    const order2 = createPurchaseOrder("ord-002", "pasar", "beras", 10, 10_000, 1);
    expect(deliverOrder(order2, 2, 90, -0.05).batch.quality).toBeCloseTo(0.95, 10);
  });

  it("clamps quality to 0-1 range", () => {
    const order = createPurchaseOrder("ord-001", "premium", "beras", 10, 15_000, 1);
    // Premium +0.10, variance +0.10 = 1.20, clamped to 1.0
    expect(deliverOrder(order, 2, 90, 0.10).batch.quality).toBe(1.0);
  });
});

describe("generateReorderSuggestions (§9 reorder assistant)", () => {
  it("suggests reorder when stock insufficient", () => {
    const currentStock = {
      beras: 5,
      telur: 20,
      minyak: 1,
      bumbu: 2,
      teh: 0,
      gula: 0,
      es: 0,
    };

    const basePrices = {
      beras: 12_000,
      telur: 2_500,
      minyak: 15_000,
      bumbu: 8_000,
      teh: 10_000,
      gula: 13_000,
      es: 5_000,
    };

    const suggestions = generateReorderSuggestions({ nasi_goreng: 100 }, currentStock, basePrices, "agen", 1.15);

    // §9: forecastServings × usagePerServing × safetyFactor − usableStock
    // beras: 100 × 0.15 kg × 1.15 − 5 = 12.25 kg; telur: 100 × 1 × 1.15 − 20 = 95
    expect(suggestions.find((s) => s.ingredientId === "beras")?.recommendedQty).toBeCloseTo(12.25, 2);
    expect(suggestions.find((s) => s.ingredientId === "telur")?.recommendedQty).toBeCloseTo(95, 2);
    // es_teh is not forecast, so none of its ingredients are suggested
    expect(suggestions.find((s) => s.ingredientId === "teh")).toBeUndefined();
  });

  it("includes supplier and pricing", () => {
    const currentStock = { beras: 0, telur: 0, minyak: 0, bumbu: 0, teh: 0, gula: 0, es: 0 };
    const basePrices = { beras: 12_000, telur: 2_500, minyak: 15_000, bumbu: 8_000, teh: 10_000, gula: 13_000, es: 5_000 };

    const suggestions = generateReorderSuggestions({ nasi_goreng: 10, es_teh: 10 }, currentStock, basePrices, "agen");

    expect(suggestions.length).toBeGreaterThan(0);
    for (const suggestion of suggestions) {
      expect(suggestion.supplier).toBe("agen");
      expect(suggestion.unitPrice).toBeGreaterThan(0);
      expect(suggestion.totalCost).toBeGreaterThan(0);
    }
  });

  it("calculates projected stock", () => {
    const currentStock = { beras: 5, telur: 0, minyak: 0, bumbu: 0, teh: 0, gula: 0, es: 0 };
    const basePrices = { beras: 12_000, telur: 2_500, minyak: 15_000, bumbu: 8_000, teh: 10_000, gula: 13_000, es: 5_000 };

    const suggestions = generateReorderSuggestions({ nasi_goreng: 100 }, currentStock, basePrices, "agen", 1.0);

    const beras = suggestions.find((s) => s.ingredientId === "beras");
    expect(beras?.projectedStock).toBeGreaterThan(5); // current + recommended
  });

  it("does not suggest when stock sufficient", () => {
    const currentStock = { beras: 1000, telur: 1000, minyak: 1000, bumbu: 1000, teh: 1000, gula: 1000, es: 1000 };
    const basePrices = { beras: 12_000, telur: 2_500, minyak: 15_000, bumbu: 8_000, teh: 10_000, gula: 13_000, es: 5_000 };

    const suggestions = generateReorderSuggestions({ nasi_goreng: 10, es_teh: 10 }, currentStock, basePrices, "agen");

    expect(suggestions).toHaveLength(0);
  });
});
