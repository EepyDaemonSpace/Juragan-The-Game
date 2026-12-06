import { describe, expect, it } from "vitest";
import {
  billboardBonus,
  cookSpeedBonus,
  interiorArrivalsBonus,
  interiorPriceBonus,
  logBonus,
  parkingBonus,
  staffSpeedBonus,
} from "../../src/game/tycoon/rebalance";
import type { BranchState } from "../../src/game/tycoon/economy";

describe("facility rebalancing", () => {
  it("logarithmic bonus provides front-loaded growth", () => {
    // With baseBonus=0.4:
    expect(logBonus(0, 0.4)).toBe(0); // Level 0: no bonus
    expect(logBonus(1, 0.4)).toBeCloseTo(0.4); // Level 1: +40%
    expect(logBonus(3, 0.4)).toBeCloseTo(0.8); // Level 3: +80%
    expect(logBonus(5, 0.4)).toBeCloseTo(1.0, 1); // Level 5: ~+100%
    expect(logBonus(10, 0.4)).toBeCloseTo(1.38, 1); // Level 10: ~+138%
  });

  it("cook speed bonus (tools) is front-loaded", () => {
    const branch = (toolsLvl: number): BranchState => ({
      lots: 1,
      facilities: { tools: toolsLvl },
      chefs: 0,
      waiters: 0,
    });

    // Old linear: Lv1=1.15, Lv5=1.75, Lv10=2.5
    // New log: Lv1=1.4, Lv5=2.0, Lv10=2.32
    expect(cookSpeedBonus(branch(0))).toBe(1);
    expect(cookSpeedBonus(branch(1))).toBeCloseTo(1.4);
    expect(cookSpeedBonus(branch(5))).toBeCloseTo(2.0, 1);
    expect(cookSpeedBonus(branch(10))).toBeGreaterThan(2.3);
  });

  it("interior bonuses are front-loaded", () => {
    const branch = (interiorLvl: number): BranchState => ({
      lots: 1,
      facilities: { interior: interiorLvl },
      chefs: 0,
      waiters: 0,
    });

    // Arrivals bonus
    expect(interiorArrivalsBonus(branch(0))).toBe(1);
    expect(interiorArrivalsBonus(branch(1))).toBeCloseTo(1.12);
    expect(interiorArrivalsBonus(branch(5))).toBeGreaterThan(1.3);

    // Price bonus
    expect(interiorPriceBonus(branch(0))).toBe(1);
    expect(interiorPriceBonus(branch(1))).toBeCloseTo(1.25);
    expect(interiorPriceBonus(branch(5))).toBeGreaterThan(1.6);
  });

  it("staff speed bonus (staffroom) is front-loaded", () => {
    const branch = (staffroomLvl: number): BranchState => ({
      lots: 4,
      facilities: { staffroom: staffroomLvl },
      chefs: 0,
      waiters: 0,
    });

    expect(staffSpeedBonus(branch(0))).toBe(1);
    expect(staffSpeedBonus(branch(1))).toBeCloseTo(1.35);
    expect(staffSpeedBonus(branch(3))).toBeGreaterThan(1.6);
  });

  it("parking and billboard bonuses are front-loaded", () => {
    const branchParking = (parkingLvl: number): BranchState => ({
      lots: 3,
      facilities: { parking: parkingLvl },
      chefs: 0,
      waiters: 0,
    });

    const branchBillboard = (billboardLvl: number): BranchState => ({
      lots: 4,
      facilities: { billboard: billboardLvl },
      chefs: 0,
      waiters: 0,
    });

    // Parking
    expect(parkingBonus(branchParking(0))).toBe(1);
    expect(parkingBonus(branchParking(1))).toBeCloseTo(1.6);
    expect(parkingBonus(branchParking(3))).toBeGreaterThan(2.0);

    // Billboard
    expect(billboardBonus(branchBillboard(0))).toBe(1);
    expect(billboardBonus(branchBillboard(1))).toBeCloseTo(1.5);
    expect(billboardBonus(branchBillboard(3))).toBeGreaterThan(1.8);
  });

  it("demonstrates diminishing returns at higher levels", () => {
    const branch = (toolsLvl: number): BranchState => ({
      lots: 1,
      facilities: { tools: toolsLvl },
      chefs: 0,
      waiters: 0,
    });

    const bonus = (lvl: number) => cookSpeedBonus(branch(lvl));

    // Compare gains per level
    const gain1to2 = bonus(2) - bonus(1); // ~0.29
    const gain5to6 = bonus(6) - bonus(5); // ~0.14
    const gain9to10 = bonus(10) - bonus(9); // ~0.08

    expect(gain1to2).toBeGreaterThan(gain5to6);
    expect(gain5to6).toBeGreaterThan(gain9to10);
  });
});
