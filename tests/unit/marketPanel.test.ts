/**
 * Unit tests for market panel (basic T2 version) — marketPanel.ts, GDD §5.9.
 */
import { describe, expect, it } from "vitest";
import {
  calculateGuestMix,
  calculateRivalComparison,
  buildMarketPanelData,
  type PhaseGuestMix,
} from "@game/tycoon/marketPanel";

describe("calculateGuestMix (§5.9 basic T2)", () => {
  it("returns mix for all 5 phases", () => {
    const mix = calculateGuestMix();
    expect(mix).toHaveLength(5);

    const phases = mix.map((m) => m.phase);
    expect(phases).toEqual(["pagi", "siang", "sore", "malam", "larut"]);
  });

  it("each phase has shares that sum to 1.0", () => {
    const mix = calculateGuestMix();

    for (const { phase, shares } of mix) {
      const total = Object.values(shares).reduce((s, v) => s + (v ?? 0), 0);
      expect(total).toBeCloseTo(1.0, 10);
    }
  });

  it("office workers dominate Siang", () => {
    const mix = calculateGuestMix();
    const siang = mix.find((m) => m.phase === "siang");

    expect(siang).toBeDefined();
    expect(siang!.shares.office).toBeGreaterThan(0.4); // Should be highest share
  });

  it("students and ojek are higher in Pagi", () => {
    const mix = calculateGuestMix();
    const pagi = mix.find((m) => m.phase === "pagi");

    expect(pagi).toBeDefined();
    expect(pagi!.shares.student).toBeGreaterThan(0.2);
    expect(pagi!.shares.ojek).toBeGreaterThan(0.2);
  });

  it("families have boosted share in Malam (×2 multiplier)", () => {
    const mix = calculateGuestMix();
    const malam = mix.find((m) => m.phase === "malam");

    expect(malam).toBeDefined();
    // Family base 15% × 2.0 = 30%, office base 30% × 1.0 = 30%
    // Both should be highest shares, roughly equal
    const { family, student, ojek } = malam!.shares;
    expect(family).toBeGreaterThan(student ?? 0);
    expect(family).toBeGreaterThan(ojek ?? 0);
  });

  it("Larut is 100% begadang", () => {
    const mix = calculateGuestMix();
    const larut = mix.find((m) => m.phase === "larut");

    expect(larut).toBeDefined();
    expect(larut!.shares.begadang).toBe(1.0);
  });

  it("T2 version excludes tourist/vip/foodie", () => {
    const mix = calculateGuestMix();

    for (const { phase, shares } of mix) {
      if (phase !== "larut") {
        // Core 4 types only in T2
        expect(shares.tourist).toBeUndefined();
        expect(shares.vip).toBeUndefined();
        expect(shares.foodie).toBeUndefined();
      }
    }
  });
});

describe("calculateRivalComparison (§5.9 basic T2)", () => {
  it("returns 'higher' when our rating is better", () => {
    const comp = calculateRivalComparison(4.2, 3.5);
    expect(comp.advantage).toBe("higher");
    expect(comp.ourRating).toBe(4.2);
    expect(comp.rivalRating).toBe(3.5);
  });

  it("returns 'lower' when rival rating is better", () => {
    const comp = calculateRivalComparison(3.0, 4.0);
    expect(comp.advantage).toBe("lower");
  });

  it("returns 'equal' when ratings are within 0.1", () => {
    expect(calculateRivalComparison(3.5, 3.5).advantage).toBe("equal");
    expect(calculateRivalComparison(3.5, 3.55).advantage).toBe("equal");
    expect(calculateRivalComparison(3.5, 3.45).advantage).toBe("equal");
  });

  it("threshold is exactly 0.1 stars", () => {
    // Difference > 0.1 → higher
    expect(calculateRivalComparison(3.5, 3.39).advantage).toBe("higher");
    expect(calculateRivalComparison(3.5, 3.0).advantage).toBe("higher");

    // Difference < -0.1 → lower
    expect(calculateRivalComparison(3.5, 3.61).advantage).toBe("lower");
    expect(calculateRivalComparison(3.5, 4.0).advantage).toBe("lower");

    // Difference within [-0.1, 0.1] → equal
    expect(calculateRivalComparison(3.5, 3.5).advantage).toBe("equal");
    expect(calculateRivalComparison(3.5, 3.45).advantage).toBe("equal");
    expect(calculateRivalComparison(3.5, 3.55).advantage).toBe("equal");
  });
});

describe("buildMarketPanelData (§5.9 T2)", () => {
  it("combines guest mix and rival comparison", () => {
    const data = buildMarketPanelData(3.8, 3.2);

    expect(data.guestMix).toHaveLength(5);
    expect(data.rivalComparison.ourRating).toBe(3.8);
    expect(data.rivalComparison.rivalRating).toBe(3.2);
    expect(data.rivalComparison.advantage).toBe("higher");
  });

  it("uses default rival rating 3.0 when not provided", () => {
    const data = buildMarketPanelData(3.5);

    expect(data.rivalComparison.rivalRating).toBe(3.0);
  });

  it("guest mix matches calculateGuestMix", () => {
    const data = buildMarketPanelData(4.0, 3.5);
    const expectedMix = calculateGuestMix();

    expect(data.guestMix).toEqual(expectedMix);
  });
});

describe("Market panel integration with guest types", () => {
  it("shows realistic guest distribution for a typical day", () => {
    const data = buildMarketPanelData(3.5, 3.0);

    // Pagi: students and ojek should be prominent (both ×1.5)
    const pagi = data.guestMix.find((m) => m.phase === "pagi");
    expect(pagi!.shares.student).toBeGreaterThan(pagi!.shares.office!);

    // Siang: office workers should dominate (×2.0)
    const siang = data.guestMix.find((m) => m.phase === "siang");
    expect(siang!.shares.office).toBeGreaterThan(siang!.shares.student!);
    expect(siang!.shares.office).toBeGreaterThan(siang!.shares.family!);

    // Malam: families boosted (×2.0), along with office
    const malam = data.guestMix.find((m) => m.phase === "malam");
    const { family, student } = malam!.shares;
    expect(family).toBeGreaterThan(student ?? 0);
  });

  it("matches GDD §4 phase table multipliers", () => {
    const data = buildMarketPanelData(3.5);

    // §4 table: Pagi has student ×1.5, ojek ×1.5
    const pagi = data.guestMix.find((m) => m.phase === "pagi");
    expect(pagi!.shares.student).toBeGreaterThanOrEqual(0.2);
    expect(pagi!.shares.ojek).toBeGreaterThanOrEqual(0.2);

    // §4 table: Siang has office ×2
    const siang = data.guestMix.find((m) => m.phase === "siang");
    expect(siang!.shares.office).toBeGreaterThan(0.4);
  });
});
