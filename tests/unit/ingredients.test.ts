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
  availableStock,
  canMakeDish,
  countServingsAvailable,
  consumeIngredients,
  recommendReorder,
  getBranchStock,
  updateBranchStock,
  getStockOutPolicy,
  isDishHabis,
  type StockBatch,
  type IngredientId,
} from "@game/tycoon/ingredients";

describe("INGREDIENTS definitions (§9 T2)", () => {
  it("has all 13 ingredients (7 starter + 6 menu expansion)", () => {
    const ids = Object.keys(INGREDIENTS);
    expect(ids).toHaveLength(13);
    expect(ids).toContain("beras");
    expect(ids).toContain("telur");
    expect(ids).toContain("minyak");
    expect(ids).toContain("bumbu");
    expect(ids).toContain("teh");
    expect(ids).toContain("gula");
    expect(ids).toContain("es");
    expect(ids).toContain("kopi");
    expect(ids).toContain("susu");
    expect(ids).toContain("mie");
    expect(ids).toContain("ayam");
    expect(ids).toContain("daging");
    expect(ids).toContain("sayur");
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
    expect(sorted[0]?.expiresDay).toBe(10);
    expect(sorted[1]?.expiresDay).toBe(20);
    expect(sorted[2]?.expiresDay).toBe(30);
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

describe("availableStock (§9)", () => {
  const batches: StockBatch[] = [
    {
      ingredientId: "beras",
      quantity: 10,
      quality: 1.0,
      receivedDay: 1,
      expiresDay: 91,
      storageType: "kering",
      unitCost: 12_000,
    },
    {
      ingredientId: "beras",
      quantity: 5,
      quality: 1.0,
      receivedDay: 1,
      expiresDay: 91,
      storageType: "kering",
      unitCost: 12_000,
    },
    {
      ingredientId: "telur",
      quantity: 20,
      quality: 1.0,
      receivedDay: 1,
      expiresDay: 22,
      storageType: "dingin",
      unitCost: 2_500,
    },
  ];

  it("sums quantity across all usable batches", () => {
    expect(availableStock(batches, "beras", 1)).toBe(15); // 10 + 5
    expect(availableStock(batches, "telur", 1)).toBe(20);
  });

  it("excludes expired batches", () => {
    // 200 days later, beras is expired
    expect(availableStock(batches, "beras", 200)).toBe(0);
  });

  it("returns 0 for ingredient with no batches", () => {
    expect(availableStock(batches, "gula", 1)).toBe(0);
  });
});

describe("canMakeDish (§9 honest Habis)", () => {
  const batches: StockBatch[] = [
    { ingredientId: "beras", quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 },
    { ingredientId: "telur", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
    { ingredientId: "minyak", quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
    { ingredientId: "bumbu", quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
  ];

  it("returns true when all ingredients available", () => {
    // Nasi Goreng needs: 0.15 beras, 1 telur, 0.02 minyak, 0.1 bumbu
    expect(canMakeDish("nasi_goreng", batches, 1)).toBe(true);
  });

  it("returns false when any ingredient missing", () => {
    const insufficientBatches: StockBatch[] = [
      { ingredientId: "beras", quantity: 0.1, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 },
      { ingredientId: "telur", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
      { ingredientId: "minyak", quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
      { ingredientId: "bumbu", quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
    ];
    // Only 0.1 kg beras, need 0.15 kg
    expect(canMakeDish("nasi_goreng", insufficientBatches, 1)).toBe(false);
  });

  it("returns false when all dishes have recipes and stock is empty", () => {
    expect(canMakeDish("kopi_susu", [], 1)).toBe(false);
  });
});

describe("countServingsAvailable (§9 limit policy)", () => {
  const batches: StockBatch[] = [
    { ingredientId: "beras", quantity: 1.5, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 }, // 1.5 kg
    { ingredientId: "telur", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
    { ingredientId: "minyak", quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
    { ingredientId: "bumbu", quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
  ];

  it("counts servings limited by scarcest ingredient", () => {
    // Nasi Goreng needs: 0.15 beras, 1 telur, 0.02 minyak, 0.1 bumbu
    // Beras: 1.5 / 0.15 = 10 servings
    // Telur: 50 / 1 = 50 servings
    // Minyak: 2 / 0.02 = 100 servings
    // Bumbu: 5 / 0.1 = 50 servings
    // Min = 10
    expect(countServingsAvailable("nasi_goreng", batches, 1)).toBe(10);
  });

  it("returns 0 when any ingredient is missing", () => {
    const noBeras: StockBatch[] = batches.filter((b) => b.ingredientId !== "beras");
    expect(countServingsAvailable("nasi_goreng", noBeras, 1)).toBe(0);
  });

  it("returns 0 when stock is empty for a recipe dish", () => {
    expect(countServingsAvailable("kopi_susu", [], 1)).toBe(0);
  });
});

describe("consumeIngredients (§9 FEFO consumption)", () => {
  it("successfully consumes ingredients using FEFO", () => {
    const batches: StockBatch[] = [
      { ingredientId: "beras", quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 },
      { ingredientId: "telur", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
      { ingredientId: "minyak", quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
      { ingredientId: "bumbu", quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
    ];

    const result = consumeIngredients("nasi_goreng", batches, 1);

    expect(result.success).toBe(true);
    expect(result.avgQuality).toBeGreaterThan(0);
    expect(result.cogs).toBeGreaterThan(0);
    expect(result.missing).toBeUndefined();

    // Check quantities decreased
    const berasAfter = result.batches.find((b) => b.ingredientId === "beras");
    expect(berasAfter?.quantity).toBeCloseTo(10 - 0.15, 10); // 9.85 kg left
  });

  it("leaves the caller's batches unchanged", () => {
    const batches: StockBatch[] = [
      { ingredientId: "beras", quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 },
      { ingredientId: "telur", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
      { ingredientId: "minyak", quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
      { ingredientId: "bumbu", quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
    ];

    consumeIngredients("nasi_goreng", batches, 1);

    expect(batches.map((b) => b.quantity)).toEqual([10, 50, 2, 5]);
  });

  it("fails when ingredients insufficient", () => {
    const batches: StockBatch[] = [
      { ingredientId: "beras", quantity: 0.1, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 },
    ];

    const result = consumeIngredients("nasi_goreng", batches, 1);

    expect(result.success).toBe(false);
    expect(result.missing).toBeDefined();
    expect(result.missing).toContain("telur");
    expect(result.missing).toContain("minyak");
    expect(result.missing).toContain("bumbu");
  });

  it("consumes from earliest-expiring batch first (FEFO)", () => {
    const batches: StockBatch[] = [
      { ingredientId: "beras", quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 100, storageType: "kering", unitCost: 12_000 }, // expires later
      { ingredientId: "beras", quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 50, storageType: "kering", unitCost: 12_000 }, // expires sooner
      { ingredientId: "telur", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
      { ingredientId: "minyak", quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
      { ingredientId: "bumbu", quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
    ];

    const result = consumeIngredients("nasi_goreng", batches, 1);

    // Should consume from batch expiring day 50 first
    const earlierBatch = result.batches.find((b) => b.ingredientId === "beras" && b.expiresDay === 50);
    const laterBatch = result.batches.find((b) => b.ingredientId === "beras" && b.expiresDay === 100);

    expect(earlierBatch?.quantity).toBeCloseTo(10 - 0.15, 10); // consumed from this one
    expect(laterBatch?.quantity).toBe(10); // untouched
  });

  it("removes empty batches", () => {
    const batches: StockBatch[] = [
      { ingredientId: "beras", quantity: 0.15, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 }, // exact amount
      { ingredientId: "telur", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
      { ingredientId: "minyak", quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
      { ingredientId: "bumbu", quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
    ];

    const result = consumeIngredients("nasi_goreng", batches, 1);

    // Beras batch should be removed (0 quantity left)
    const berasBatch = result.batches.find((b) => b.ingredientId === "beras");
    expect(berasBatch).toBeUndefined();
  });

  it("tracks COGS correctly", () => {
    const batches: StockBatch[] = [
      { ingredientId: "beras", quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 },
      { ingredientId: "telur", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
      { ingredientId: "minyak", quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
      { ingredientId: "bumbu", quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
    ];

    const result = consumeIngredients("nasi_goreng", batches, 1);

    // COGS = 0.15×12000 + 1×2500 + 0.02×15000 + 0.1×8000
    //      = 1800 + 2500 + 300 + 800 = 5400
    expect(result.cogs).toBeCloseTo(5400, 0);
  });
});

describe("recommendReorder (§9 lines 3170-3171)", () => {
  const batches: StockBatch[] = [
    { ingredientId: "beras", quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 },
    { ingredientId: "telur", quantity: 20, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
    { ingredientId: "minyak", quantity: 1, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
    { ingredientId: "bumbu", quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
  ];

  it("calculates reorder for forecast servings", () => {
    // Forecast 100 servings of Nasi Goreng
    const recommendations = recommendReorder("nasi_goreng", 100, batches, 1, "seimbang");

    expect(recommendations).toHaveLength(4);

    // Beras: 100 × 0.15 × 1.15 - 5 = 17.25 - 5 = 12.25 kg
    const beras = recommendations.find((r) => r.ingredientId === "beras");
    expect(beras?.qty).toBeCloseTo(12.25, 1);
    expect(beras?.currentStock).toBe(5);
  });

  it("safety levels affect quantities", () => {
    const hemat = recommendReorder("nasi_goreng", 100, batches, 1, "hemat");
    const seimbang = recommendReorder("nasi_goreng", 100, batches, 1, "seimbang");
    const aman = recommendReorder("nasi_goreng", 100, batches, 1, "aman");

    // Hemat (1.0) < Seimbang (1.15) < Aman (1.35)
    const berasHemat = hemat.find((r) => r.ingredientId === "beras")?.qty ?? 0;
    const berasSeimbang = seimbang.find((r) => r.ingredientId === "beras")?.qty ?? 0;
    const berasAman = aman.find((r) => r.ingredientId === "beras")?.qty ?? 0;

    expect(berasHemat).toBeLessThan(berasSeimbang);
    expect(berasSeimbang).toBeLessThan(berasAman);
  });

  it("subtracts confirmed incoming stock", () => {
    const recommendations = recommendReorder("nasi_goreng", 100, batches, 1, "seimbang", 10);

    // Beras: 100 × 0.15 × 1.15 - 5 - 10 = 2.25 kg
    const beras = recommendations.find((r) => r.ingredientId === "beras");
    expect(beras?.qty).toBeCloseTo(2.25, 1);
  });

  it("never recommends negative quantities", () => {
    const largeBatches: StockBatch[] = [
      { ingredientId: "beras", quantity: 100, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 },
      { ingredientId: "telur", quantity: 200, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
      { ingredientId: "minyak", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering", unitCost: 15_000 },
      { ingredientId: "bumbu", quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering", unitCost: 8_000 },
    ];

    const recommendations = recommendReorder("nasi_goreng", 10, largeBatches, 1, "seimbang");

    for (const rec of recommendations) {
      expect(rec.qty).toBeGreaterThanOrEqual(0);
    }
  });

  it("estimates cost based on base price", () => {
    const recommendations = recommendReorder("nasi_goreng", 100, batches, 1, "seimbang");

    const beras = recommendations.find((r) => r.ingredientId === "beras");
    // Beras needs ~12.25 kg × 12000 Rp/kg ≈ 147,000 Rp
    expect(beras?.estimatedCost).toBeGreaterThan(140_000);
    expect(beras?.estimatedCost).toBeLessThan(160_000);
  });
});

describe("Branch integration (§9 T2 MVP)", () => {
  describe("getBranchStock", () => {
    it("returns stock array from branch", () => {
      const branch = {
        stock: [
          { ingredientId: "beras" as const, quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering" as const, unitCost: 12_000 },
        ],
      };

      const stock = getBranchStock(branch);
      expect(stock).toHaveLength(1);
      expect(stock[0]?.ingredientId).toBe("beras");
    });

    it("returns empty array when no stock", () => {
      const branch = {};
      expect(getBranchStock(branch)).toEqual([]);
    });

    it("returns a copy, not the original array", () => {
      const original: StockBatch[] = [
        { ingredientId: "beras", quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering", unitCost: 12_000 },
      ];
      const branch = { stock: original };

      const stock = getBranchStock(branch);
      stock.push({ ingredientId: "telur", quantity: 20, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 });

      expect(branch.stock).toHaveLength(1); // original unchanged
    });
  });

  describe("updateBranchStock", () => {
    it("returns new branch with updated stock", () => {
      const branch = {
        lots: 1,
        stock: [
          { ingredientId: "beras" as const, quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering" as const, unitCost: 12_000 },
        ],
      };

      const newBatches: StockBatch[] = [
        { ingredientId: "telur", quantity: 20, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin", unitCost: 2_500 },
      ];

      const updated = updateBranchStock(branch, newBatches);

      expect(updated.stock).toHaveLength(1);
      expect(updated.stock?.[0]?.ingredientId).toBe("telur");
      expect(updated.lots).toBe(1); // other fields preserved
    });

    it("does not mutate original branch", () => {
      const branch = {
        lots: 1,
        stock: [
          { ingredientId: "beras" as const, quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering" as const, unitCost: 12_000 },
        ],
      };

      const newBatches: StockBatch[] = [];
      updateBranchStock(branch, newBatches);

      expect(branch.stock).toHaveLength(1); // unchanged
    });
  });

  describe("getStockOutPolicy", () => {
    it("returns dish-specific policy", () => {
      const branch = {
        stockOutPolicy: {
          nasi_goreng: "emergency_buy" as const,
        },
      };

      expect(getStockOutPolicy(branch, "nasi_goreng")).toBe("emergency_buy");
    });

    it("returns default stop_selling when not set", () => {
      const branch = {};
      expect(getStockOutPolicy(branch, "nasi_goreng")).toBe("stop_selling");
    });

    it("returns default for dish not in policy map", () => {
      const branch = {
        stockOutPolicy: {
          nasi_goreng: "emergency_buy" as const,
        },
      };

      expect(getStockOutPolicy(branch, "es_teh")).toBe("stop_selling");
    });
  });

  describe("isDishHabis (§9 honest Habis)", () => {
    it("returns true when stop_selling and ingredients insufficient", () => {
      const branch = {
        stock: [
          { ingredientId: "beras" as const, quantity: 0.1, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering" as const, unitCost: 12_000 },
        ],
        stockOutPolicy: {
          nasi_goreng: "stop_selling" as const,
        },
      };

      // Nasi Goreng needs 0.15 beras, only 0.1 available
      expect(isDishHabis("nasi_goreng", branch, 1)).toBe(true);
    });

    it("returns false when ingredients sufficient", () => {
      const branch = {
        stock: [
          { ingredientId: "beras" as const, quantity: 10, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering" as const, unitCost: 12_000 },
          { ingredientId: "telur" as const, quantity: 50, quality: 1.0, receivedDay: 1, expiresDay: 22, storageType: "dingin" as const, unitCost: 2_500 },
          { ingredientId: "minyak" as const, quantity: 2, quality: 1.0, receivedDay: 1, expiresDay: 181, storageType: "kering" as const, unitCost: 15_000 },
          { ingredientId: "bumbu" as const, quantity: 5, quality: 1.0, receivedDay: 1, expiresDay: 61, storageType: "kering" as const, unitCost: 8_000 },
        ],
        stockOutPolicy: {
          nasi_goreng: "stop_selling" as const,
        },
      };

      expect(isDishHabis("nasi_goreng", branch, 1)).toBe(false);
    });

    it("returns false when policy is not stop_selling", () => {
      const branch = {
        stock: [
          { ingredientId: "beras" as const, quantity: 0.1, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering" as const, unitCost: 12_000 },
        ],
        stockOutPolicy: {
          nasi_goreng: "emergency_buy" as const,
        },
      };

      // Insufficient stock, but emergency buy policy means no Habis
      expect(isDishHabis("nasi_goreng", branch, 1)).toBe(false);
    });

    it("marks a dish Habis when stock is empty and stop_selling is set", () => {
      const branch = {
        stock: [],
        stockOutPolicy: {
          kopi_susu: "stop_selling" as const,
        },
      };

      expect(isDishHabis("kopi_susu", branch, 1)).toBe(true);
    });

    it("uses default stop_selling policy when not specified", () => {
      const branch = {
        stock: [
          { ingredientId: "beras" as const, quantity: 0.05, quality: 1.0, receivedDay: 1, expiresDay: 91, storageType: "kering" as const, unitCost: 12_000 },
        ],
      };

      // No policy specified = default stop_selling, insufficient stock = Habis
      expect(isDishHabis("nasi_goreng", branch, 1)).toBe(true);
    });
  });
});
