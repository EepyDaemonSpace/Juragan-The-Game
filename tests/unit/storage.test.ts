/**
 * Storage capacity and spoilage tests (GDD §9, T2).
 */

import { describe, it, expect } from "vitest";
import { storageCapacity, spoilageRate } from "../../src/game/tycoon/economy";
import { countBatchesByType, type StockBatch } from "../../src/game/tycoon/ingredients";

describe("Storage capacity (§9)", () => {
  it("Level 0: 6 batches pantry only", () => {
    const cap = storageCapacity(0);
    expect(cap.kering).toBe(6);
    expect(cap.dingin).toBe(0); // no fridge
    expect(cap.beku).toBe(0);   // no freezer
  });

  it("Level 1: +40% capacity, fridge unlocked", () => {
    const cap = storageCapacity(1);
    expect(cap.kering).toBe(8);  // 6 × 1.4 = 8.4 → 8
    expect(cap.dingin).toBe(8);  // fridge unlocked at Lv 1
    expect(cap.beku).toBe(0);    // freezer not yet
  });

  it("Level 2: +80% capacity, freezer unlocked", () => {
    const cap = storageCapacity(2);
    expect(cap.kering).toBe(10);  // 6 × 1.8 = 10.8 → 10
    expect(cap.dingin).toBe(10);
    expect(cap.beku).toBe(10);    // freezer unlocked at Lv 2
  });

  it("Level 3: +120% capacity", () => {
    const cap = storageCapacity(3);
    expect(cap.kering).toBe(13);  // 6 × 2.2 = 13.2 → 13
    expect(cap.dingin).toBe(13);
    expect(cap.beku).toBe(13);
  });
});

describe("Spoilage rate (§9, §6.1)", () => {
  it("Level 0: 100% spoilage rate", () => {
    expect(spoilageRate(0)).toBe(1.0);
  });

  it("Level 1: 80% spoilage rate (-20%)", () => {
    expect(spoilageRate(1)).toBe(0.8);
  });

  it("Level 2: 60% spoilage rate (-40%)", () => {
    expect(spoilageRate(2)).toBe(0.6);
  });

  it("Level 3: 40% spoilage rate (-60%)", () => {
    expect(spoilageRate(3)).toBeCloseTo(0.4, 10);
  });

  it("Floor: never below 20%", () => {
    expect(spoilageRate(10)).toBe(0.2); // 1 - 10×0.2 = -1 → clamped to 0.2
  });
});

describe("Batch counting by type", () => {
  it("counts batches by storage type", () => {
    const batches: StockBatch[] = [
      { ingredientId: "beras", quantity: 10, quality: 1, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12000 },
      { ingredientId: "telur", quantity: 20, quality: 1, receivedDay: 1, expiresDay: 15, storageType: "dingin", unitCost: 2500 },
      { ingredientId: "minyak", quantity: 5, quality: 1, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 20000 },
      { ingredientId: "es", quantity: 10, quality: 1, receivedDay: 1, expiresDay: 31, storageType: "beku", unitCost: 3000 },
    ];

    const counts = countBatchesByType(batches);
    expect(counts.kering).toBe(2);  // beras, minyak
    expect(counts.dingin).toBe(1);  // telur
    expect(counts.beku).toBe(1);    // es
  });

  it("empty stock returns zero counts", () => {
    const counts = countBatchesByType([]);
    expect(counts.kering).toBe(0);
    expect(counts.dingin).toBe(0);
    expect(counts.beku).toBe(0);
  });
});
