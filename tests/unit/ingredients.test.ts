/**
 * Unit tests for ingredients system (ingredients.ts, GDD §9 T2 MVP).
 */
import { describe, expect, it } from "vitest";
import {
  INGREDIENTS,
  RECIPE_INGREDIENTS,
  MAX_BATCHES,
  sortBatchesFEFO,
  batchQuality,
  batchUsable,
  type StockBatch,
  type IngredientId,
} from "@game/tycoon/ingredients";

describe("INGREDIENTS definitions (§9 T2 MVP)", () => {
  it("has all 7 starter ingredients", () => {
    const ids = Object.keys(INGREDIENTS);
    expect(ids).toHaveLength(7);
    expect(ids).toContain("beras");
    expect(ids).toContain("telur");
    expect(ids).toContain("minyak");
    expect(ids).toContain("bumbu");
    expect(ids).toContain("teh");
    expect(ids).toContain("gula");
    expect(ids).toContain("es");
  });

  it("every ingredient has required fields", () => {
    for (const ing of Object.values(INGREDIENTS)) {
      expect(ing.id).toBeDefined();
      expect(ing.name).toBeTruthy();
      expect(ing.category).toBeDefined();
      expect(ing.unit).toBeDefined();
      expect(ing.basePrice).toBeGreaterThan(0);
      expect(ing.volatility).toBeGreaterThanOrEqual(0);
      expect(ing.shelfLifeDays).toBeGreaterThan(0);
      expect(ing.storage).toBeDefined();
      expect(ing.quality).toBeGreaterThan(0);
    }
  });

  it("dry goods (beras, minyak, bumbu, teh, gula) use kering storage", () => {
    expect(INGREDIENTS.beras.storage).toBe("kering");
    expect(INGREDIENTS.minyak.storage).toBe("kering");
    expect(INGREDIENTS.bumbu.storage).toBe("kering");
    expect(INGREDIENTS.teh.storage).toBe("kering");
    expect(INGREDIENTS.gula.storage).toBe("kering");
  });

  it("telur uses dingin (chilled) storage", () => {
    expect(INGREDIENTS.telur.storage).toBe("dingin");
  });

  it("es uses beku (frozen) storage", () => {
    expect(INGREDIENTS.es.storage).toBe("beku");
  });

  it("dry goods have long shelf life (60+ days)", () => {
    expect(INGREDIENTS.beras.shelfLifeDays).toBeGreaterThanOrEqual(60);
    expect(INGREDIENTS.minyak.shelfLifeDays).toBeGreaterThanOrEqual(60);
    expect(INGREDIENTS.teh.shelfLifeDays).toBeGreaterThanOrEqual(60);
    expect(INGREDIENTS.gula.shelfLifeDays).toBeGreaterThanOrEqual(60);
  });

  it("telur has realistic shelf life (~21 days)", () => {
    expect(INGREDIENTS.telur.shelfLifeDays).toBe(21);
  });
});

describe("RECIPE_INGREDIENTS (§8.1 + §9)", () => {
  it("nasi_goreng requires 4 ingredients", () => {
    const recipe = RECIPE_INGREDIENTS.nasi_goreng;
    expect(recipe).toHaveLength(4);

    const ids = recipe.map((r) => r.ingredientId);
    expect(ids).toContain("beras");
    expect(ids).toContain("telur");
    expect(ids).toContain("minyak");
    expect(ids).toContain("bumbu");
  });

  it("es_teh requires 3 ingredients", () => {
    const recipe = RECIPE_INGREDIENTS.es_teh;
    expect(recipe).toHaveLength(3);

    const ids = recipe.map((r) => r.ingredientId);
    expect(ids).toContain("teh");
    expect(ids).toContain("gula");
    expect(ids).toContain("es");
  });

  it("every recipe ingredient has positive qty per serving", () => {
    for (const recipe of Object.values(RECIPE_INGREDIENTS)) {
      for (const ing of recipe) {
        expect(ing.qtyPerServing).toBeGreaterThan(0);
      }
    }
  });

  it("nasi_goreng uses 1 whole egg per serving", () => {
    const telur = RECIPE_INGREDIENTS.nasi_goreng.find((r) => r.ingredientId === "telur");
    expect(telur?.qtyPerServing).toBe(1);
  });

  it("nasi_goreng uses 150g rice per serving", () => {
    const beras = RECIPE_INGREDIENTS.nasi_goreng.find((r) => r.ingredientId === "beras");
    expect(beras?.qtyPerServing).toBe(0.15); // 0.15 kg = 150g
  });
});

describe("sortBatchesFEFO (§9 FEFO policy)", () => {
  const makeBatch = (ingredientId: IngredientId, expiresDay: number): StockBatch => ({
    ingredientId,
    quantity: 10,
    quality: 1.0,
    receivedDay: 1,
    expiresDay,
    storageType: "kering",
    unitCost: 1000,
  });

  it("sorts batches by expiry day ascending", () => {
    const batches: StockBatch[] = [
      makeBatch("beras", 30),
      makeBatch("beras", 10),
      makeBatch("beras", 20),
    ];

    const sorted = sortBatchesFEFO(batches);
    expect(sorted[0].expiresDay).toBe(10);
    expect(sorted[1].expiresDay).toBe(20);
    expect(sorted[2].expiresDay).toBe(30);
  });

  it("does not mutate original array", () => {
    const batches: StockBatch[] = [
      makeBatch("beras", 30),
      makeBatch("beras", 10),
    ];
    const original = [...batches];

    sortBatchesFEFO(batches);
    expect(batches).toEqual(original);
  });

  it("handles empty array", () => {
    expect(sortBatchesFEFO([])).toEqual([]);
  });
});

describe("batchQuality (§9 lines 3172-3173)", () => {
  const makeBatch = (receivedDay: number, storage: "kering" | "dingin" | "beku"): StockBatch => ({
    ingredientId: "beras",
    quantity: 10,
    quality: 1.0,
    receivedDay,
    expiresDay: receivedDay + 90,
    storageType: storage,
    unitCost: 12_000,
  });

  it("returns 1.0 for fresh batch in correct storage", () => {
    const batch = makeBatch(1, "kering");
    // Beras needs kering storage, shelf life 90 days
    expect(batchQuality(batch, 1, "kering")).toBe(1.0);
  });

  it("degrades linearly over shelf life", () => {
    const batch = makeBatch(1, "kering");
    const shelfLife = INGREDIENTS.beras.shelfLifeDays; // 90

    // Halfway through shelf life → 50% quality
    const halfLife = 1 + shelfLife / 2;
    expect(batchQuality(batch, halfLife, "kering")).toBeCloseTo(0.5, 10);

    // Near expiry → near 0
    const nearEnd = 1 + shelfLife - 1;
    expect(batchQuality(batch, nearEnd, "kering")).toBeLessThan(0.1);
  });

  it("wrong storage doubles degradation rate", () => {
    const correctBatch = makeBatch(1, "kering");
    const wrongBatch = makeBatch(1, "dingin"); // wrong storage for beras

    const currentDay = 46; // 45 days old

    // Correct storage: 45/90 = 0.5 degradation → 0.5 quality
    expect(batchQuality(correctBatch, currentDay, "kering")).toBeCloseTo(0.5, 10);

    // Wrong storage: 45/90 × 2 = 1.0 degradation → 0 quality
    expect(batchQuality(wrongBatch, currentDay, "kering")).toBe(0);
  });

  it("quality never goes negative", () => {
    const batch = makeBatch(1, "kering");
    const wayPastExpiry = 1 + 200; // 200 days old

    expect(batchQuality(batch, wayPastExpiry, "kering")).toBe(0);
  });

  it("matches GDD formula: q0 × max(0, 1 − ageDays / shelfLife × storageMismatch)", () => {
    const batch: StockBatch = {
      ingredientId: "telur",
      quantity: 10,
      quality: 1.0,
      receivedDay: 1,
      expiresDay: 22,
      storageType: "dingin",
      unitCost: 2_500,
    };

    const currentDay = 8; // 7 days old
    const shelfLife = INGREDIENTS.telur.shelfLifeDays; // 21
    const ageDays = 7;
    const storageMismatch = 1; // correct storage

    const expectedQuality = 1.0 * Math.max(0, 1 - (ageDays / shelfLife) * storageMismatch);
    // = 1.0 * (1 - 7/21 * 1) = 1.0 * (1 - 0.333) = 0.667

    expect(batchQuality(batch, currentDay, "dingin")).toBeCloseTo(expectedQuality, 10);
  });
});

describe("batchUsable (§9 usability check)", () => {
  it("returns true for fresh batch", () => {
    const batch: StockBatch = {
      ingredientId: "beras",
      quantity: 10,
      quality: 1.0,
      receivedDay: 1,
      expiresDay: 91,
      storageType: "kering",
      unitCost: 12_000,
    };

    expect(batchUsable(batch, 1)).toBe(true);
  });

  it("returns false for expired batch", () => {
    const batch: StockBatch = {
      ingredientId: "beras",
      quantity: 10,
      quality: 1.0,
      receivedDay: 1,
      expiresDay: 91,
      storageType: "kering",
      unitCost: 12_000,
    };

    // 200 days old → quality = 0
    expect(batchUsable(batch, 201)).toBe(false);
  });

  it("returns false for batch in wrong storage past half-life", () => {
    const batch: StockBatch = {
      ingredientId: "beras",
      quantity: 10,
      quality: 1.0,
      receivedDay: 1,
      expiresDay: 91,
      storageType: "dingin", // wrong storage
      unitCost: 12_000,
    };

    // 45 days old in wrong storage → quality = 0 (doubles degradation)
    expect(batchUsable(batch, 46)).toBe(false);
  });
});

describe("MAX_BATCHES constant (§9)", () => {
  it("is 6 as per GDD", () => {
    expect(MAX_BATCHES).toBe(6);
  });
});

describe("Ingredient pricing and volatility (§9)", () => {
  it("all ingredients have realistic base prices", () => {
    // Beras ~12k/kg is realistic
    expect(INGREDIENTS.beras.basePrice).toBe(12_000);
    // Telur ~2.5k/butir is realistic
    expect(INGREDIENTS.telur.basePrice).toBe(2_500);
    // Minyak ~15k/liter is realistic
    expect(INGREDIENTS.minyak.basePrice).toBe(15_000);
  });

  it("volatility is reasonable (1-5% typical)", () => {
    for (const ing of Object.values(INGREDIENTS)) {
      expect(ing.volatility).toBeGreaterThanOrEqual(0.01);
      expect(ing.volatility).toBeLessThanOrEqual(0.08);
    }
  });
});
