/**
 * Unit tests for night formulas (economy.ts, §4).
 */
import { describe, expect, it } from "vitest";
import { nightAppealFactor, electricityCost } from "@game/tycoon/economy";
import { branchDayNet } from "@game/tycoon/estimate";
import { hire, initialState, tickClock } from "@game/tycoon/state";

describe("nightAppealFactor", () => {
  it("returns 1.0 during day phases", () => {
    expect(nightAppealFactor(0, 0, 1.0, false)).toBe(1.0);
    expect(nightAppealFactor(6, 2, 1.34, false)).toBe(1.0);
    expect(nightAppealFactor(12, 4, 1.5, false)).toBe(1.0);
  });

  it("calculates light level correctly", () => {
    // Light level = min(4, floor(interior / 3) + floor(terrace / 2))

    // interior 0, terrace 0 → lightLevel 0
    const level0 = nightAppealFactor(0, 0, 1.0, true);
    expect(level0).toBe(0.8); // 0.8 + 0.1 * 0 = 0.8

    // interior 3, terrace 0 → lightLevel 1
    const level1 = nightAppealFactor(3, 0, 1.0, true);
    expect(level1).toBe(0.9); // 0.8 + 0.1 * 1 = 0.9

    // interior 6, terrace 2 → lightLevel 3 (GDD example)
    const level3 = nightAppealFactor(6, 2, 1.0, true);
    expect(level3).toBe(1.1); // 0.8 + 0.1 * 3 = 1.1

    // interior 12, terrace 4 → lightLevel 4 (capped)
    const level4 = nightAppealFactor(12, 4, 1.0, true);
    expect(level4).toBeCloseTo(1.2, 10); // 0.8 + 0.1 * 4 = 1.2
  });

  it("applies ambience multiplier at night", () => {
    // GDD example (§4 line 881-884): Kemang with interior 6, terrace 2
    // lightLevel = floor(6/3) + floor(2/2) = 2 + 1 = 3
    // lightingFactor = 0.8 + 0.1 * 3 = 1.1
    // with ambienceFactor 1.34: 1.1 × 1.34 = 1.474
    const result = nightAppealFactor(6, 2, 1.34, true);
    expect(result).toBeCloseTo(1.474, 2);
  });

  it("penalizes dark warungs at night (-20%)", () => {
    // Bare warung: interior 0, terrace 0, no ambience
    // lightingFactor = 0.8
    // ambienceMult = 1.0 (no decor)
    // Result: 0.8 (20% penalty)
    expect(nightAppealFactor(0, 0, 1.0, true)).toBe(0.8);
  });

  it("rewards well-lit, decorated warungs at night", () => {
    // Max lighting (level 4) + good ambience (1.15)
    // lightingFactor = 1.2
    // Result: 1.2 × 1.15 = 1.38
    const result = nightAppealFactor(12, 4, 1.15, true);
    expect(result).toBeCloseTo(1.38, 2);
  });

  it("caps light level at 4", () => {
    // interior 15, terrace 10 would give floor(15/3) + floor(10/2) = 5 + 5 = 10
    // But capped at 4
    const result = nightAppealFactor(15, 10, 1.0, true);
    expect(result).toBeCloseTo(1.2, 10); // 0.8 + 0.1 * 4 = 1.2
  });

  it("handles fractional interior/terrace levels", () => {
    // interior 5, terrace 3 → floor(5/3) + floor(3/2) = 1 + 1 = 2
    const result = nightAppealFactor(5, 3, 1.0, true);
    expect(result).toBe(1.0); // 0.8 + 0.1 * 2 = 1.0
  });
});

describe("electricityCost", () => {
  it("returns 0 during day phases", () => {
    expect(electricityCost(0, 0, 1.0, false)).toBe(0);
    expect(electricityCost(6, 2, 1.0, false)).toBe(0);
    expect(electricityCost(12, 4, 1.5, false)).toBe(0);
  });

  it("calculates electricity cost correctly", () => {
    // Formula: ELECTRICITY_BASE × branchMult × (1 + lightLevel)
    // ELECTRICITY_BASE = 120 Rp/minute

    // Light level 0: 120 × 1.0 × (1 + 0) = 120
    expect(electricityCost(0, 0, 1.0, true)).toBe(120);

    // Light level 1: 120 × 1.0 × (1 + 1) = 240
    expect(electricityCost(3, 0, 1.0, true)).toBe(240);

    // Light level 3 (GDD example): 120 × 1.0 × (1 + 3) = 480
    expect(electricityCost(6, 2, 1.0, true)).toBe(480);

    // Light level 4 (max): 120 × 1.0 × (1 + 4) = 600
    expect(electricityCost(12, 4, 1.0, true)).toBe(600);
  });

  it("applies branch multiplier", () => {
    // Kemang branch mult = 1.5
    // Light level 2: 120 × 1.5 × (1 + 2) = 540
    expect(electricityCost(6, 0, 1.5, true)).toBe(540);

    // Ancol branch mult = 1.3
    // Light level 1: 120 × 1.3 × (1 + 1) = 312
    expect(electricityCost(3, 0, 1.3, true)).toBe(312);
  });

  it("caps light level at 4", () => {
    // interior 15, terrace 10 → capped at level 4
    // 120 × 1.0 × (1 + 4) = 600
    expect(electricityCost(15, 10, 1.0, true)).toBe(600);
  });

  it("scales with lighting upgrades", () => {
    // More lights = higher electricity cost
    const level0Cost = electricityCost(0, 0, 1.0, true);   // 120
    const level1Cost = electricityCost(3, 0, 1.0, true);   // 240
    const level2Cost = electricityCost(6, 0, 1.0, true);   // 360
    const level3Cost = electricityCost(9, 0, 1.0, true);   // 480
    const level4Cost = electricityCost(12, 0, 1.0, true);  // 600

    expect(level1Cost).toBeGreaterThan(level0Cost);
    expect(level2Cost).toBeGreaterThan(level1Cost);
    expect(level3Cost).toBeGreaterThan(level2Cost);
    expect(level4Cost).toBeGreaterThan(level3Cost);
  });
});

describe("Night formulas integration", () => {
  it("matches GDD example (§4 lines 881-884)", () => {
    // Kemang with interior 6, terrace 2, ambienceFactor 1.34
    // Night appeal: 1.1 × 1.34 = 1.474 (vs 1.34 by day, +10%)

    const dayAppeal = 1.34;
    const nightAppeal = nightAppealFactor(6, 2, 1.34, true);

    expect(nightAppeal).toBeCloseTo(1.474, 2);
    expect(nightAppeal / dayAppeal).toBeCloseTo(1.10, 2); // +10%
  });

  it("demonstrates trade-off: better appeal but higher electricity", () => {
    // Upgrading interior from 0 to 6 improves night appeal but adds cost

    // Before: interior 0, terrace 0
    const appealBefore = nightAppealFactor(0, 0, 1.0, true);    // 0.8
    const costBefore = electricityCost(0, 0, 1.0, true);        // 120

    // After: interior 6, terrace 2
    const appealAfter = nightAppealFactor(6, 2, 1.0, true);     // 1.1
    const costAfter = electricityCost(6, 2, 1.0, true);         // 480

    // Appeal improves by 37.5% (0.8 → 1.1)
    expect(appealAfter / appealBefore).toBeCloseTo(1.375, 2);

    // But electricity cost increases 4× (120 → 480)
    expect(costAfter / costBefore).toBe(4);
  });

  it("validates bare warung penalty matches spec", () => {
    // GDD: "A bare warung (interior 0, terrace 0) gets 0.8: −20% at night"
    const bareNightAppeal = nightAppealFactor(0, 0, 1.0, true);
    const bareDayAppeal = 1.0;

    expect(bareNightAppeal).toBe(0.8);
    expect((bareDayAppeal - bareNightAppeal) / bareDayAppeal).toBeCloseTo(0.2, 2); // 20% penalty
  });

  it("charges night electricity when a full day closes at 02:00 and includes it in estimates", () => {
    const h = hire(initialState(0), "kemang", "waiter");
    if (!h.ok) throw new Error("hire failed");
    const closed = tickClock(h.state, 601);
    const st = closed.lastStatement?.branches.kemang;
    // 4 real minutes of Malam+Larut at ELECTRICITY_BASE (120) × mult (1) × (1 + lightLevel 0) = 480
    expect(st?.nightSec).toBeCloseTo(240, 5);
    expect(st?.electricity).toBe(480);

    const noLights = branchDayNet(h.state, "kemang");
    const lit = { ...h.state, branches: { kemang: { ...h.state.branches.kemang!, facilities: { kitchen: 1, dining: 2, interior: 3 } } } };
    expect(branchDayNet(lit, "kemang").gross).toBeGreaterThan(noLights.gross);
  });
});
