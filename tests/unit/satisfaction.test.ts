import { describe, it, expect } from "vitest";
import {
  calculateSatisfaction,
  priceMultiplierFromSatisfaction,
  averageDishStars,
  estimateAmbienceBonus,
} from "@game/tycoon/satisfaction";
import { emptyBranch } from "@game/tycoon/economy";
import type { MenuState } from "@game/tycoon/economy";

describe("Satisfaction System", () => {
  describe("calculateSatisfaction", () => {
    it("should return around 50 as baseline with neutral inputs", () => {
      const satisfaction = calculateSatisfaction(
        1, // 1 star quality
        0, // no wait
        1, // neutral ambience
        2, // 2 staff
        2 // 2 guests
      );
      // Expected: 50 (base) + 20*0.20 (quality) = 54
      expect(satisfaction).toBeCloseTo(54, 1);
    });

    it("should increase with higher dish quality", () => {
      const low = calculateSatisfaction(1, 0, 1, 2, 2);
      const high = calculateSatisfaction(5, 0, 1, 2, 2);
      expect(high).toBeGreaterThan(low);
    });

    it("should decrease with longer wait times", () => {
      const noWait = calculateSatisfaction(3, 0, 1, 2, 2);
      const longWait = calculateSatisfaction(3, 60, 1, 2, 2);
      expect(longWait).toBeLessThan(noWait);
    });

    it("should increase with better ambience", () => {
      const poorAmbience = calculateSatisfaction(3, 10, 1.0, 2, 2);
      const goodAmbience = calculateSatisfaction(3, 10, 1.15, 2, 2);
      expect(goodAmbience).toBeGreaterThan(poorAmbience);
    });

    it("should penalize overcrowding", () => {
      const relaxed = calculateSatisfaction(3, 10, 1, 4, 2); // 4 staff, 2 guests (0.5 ratio)
      const crowded = calculateSatisfaction(3, 10, 1, 1, 10); // 1 staff, 10 guests (10 ratio)
      expect(crowded).toBeLessThan(relaxed);
    });

    it("should clamp to [0, 100]", () => {
      const perfect = calculateSatisfaction(5, 0, 1.15, 10, 1);
      const terrible = calculateSatisfaction(1, 300, 1, 1, 100);
      expect(perfect).toBeLessThanOrEqual(100);
      expect(terrible).toBeGreaterThanOrEqual(0);
    });

    it("should respect config overrides", () => {
      const config = {
        threshold: 0.5,
        weightQuality: 0.5, // doubled
        weightAmbience: 0.1,
        weightWait: 0.15,
      };
      const withConfig = calculateSatisfaction(5, 0, 1, 2, 2, config);
      const withDefault = calculateSatisfaction(5, 0, 1, 2, 2);
      expect(withConfig).toBeGreaterThan(withDefault);
    });
  });

  describe("priceMultiplierFromSatisfaction", () => {
    it("should return 1.0 above threshold", () => {
      const mult = priceMultiplierFromSatisfaction(70);
      expect(mult).toBeCloseTo(1.0, 2);
    });

    it("should return 0.8 at 0% satisfaction", () => {
      const mult = priceMultiplierFromSatisfaction(0);
      expect(mult).toBeCloseTo(0.8, 2);
    });

    it("should degrade linearly below threshold", () => {
      const high = priceMultiplierFromSatisfaction(60);
      const mid = priceMultiplierFromSatisfaction(30);
      const low = priceMultiplierFromSatisfaction(0);

      expect(high).toBeGreaterThan(mid);
      expect(mid).toBeGreaterThan(low);
      expect(high - mid).toBeCloseTo(mid - low, 1); // linear
    });

    it("should respect config threshold override", () => {
      const config = { threshold: 0.9, weightQuality: 0.2, weightAmbience: 0.1, weightWait: 0.15 };
      const mult = priceMultiplierFromSatisfaction(80, config); // below 90% threshold
      expect(mult).toBeLessThan(1.0);
    });
  });

  describe("averageDishStars", () => {
    it("should return 1 for empty menu (default)", () => {
      const stars = averageDishStars({});
      expect(stars).toEqual(1);
    });

    it("should calculate stars correctly from levels", () => {
      const menu: MenuState = {
        es_teh: 5, // floor((5-1)/5) = 0 stars
        kopi_susu: 10, // floor((10-1)/5) = 1 star
        nasi_goreng: 15, // floor((15-1)/5) = 2 stars
      };
      const stars = averageDishStars(menu);
      // (0 + 1 + 2) / 3 = 1
      expect(stars).toBeCloseTo(1, 0);
    });

    it("should cap stars at 5", () => {
      const menu: MenuState = {
        es_teh: 25, // 5 stars
      };
      const stars = averageDishStars(menu);
      expect(stars).toBeLessThanOrEqual(5);
    });
  });

  describe("estimateAmbienceBonus", () => {
    it("should return 1.0 for empty branch", () => {
      const branch = emptyBranch();
      const bonus = estimateAmbienceBonus(branch);
      expect(bonus).toBeGreaterThanOrEqual(1.0);
    });

    it("should increase with higher interior level", () => {
      const low = { ...emptyBranch(), facilities: { interior: 0 } };
      const high = { ...emptyBranch(), facilities: { interior: 3 } };
      const lowBonus = estimateAmbienceBonus(low);
      const highBonus = estimateAmbienceBonus(high);
      expect(highBonus).toBeGreaterThan(lowBonus);
    });

    it("should cap at 1.15", () => {
      const branch = {
        ...emptyBranch(),
        facilities: { interior: 100, storage: 100, restroom: 100 },
      };
      const bonus = estimateAmbienceBonus(branch);
      expect(bonus).toBeLessThanOrEqual(1.15);
    });
  });
});
