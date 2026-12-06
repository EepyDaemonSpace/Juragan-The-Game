/**
 * Facility upgrade rebalancing: logarithmic curves for diminishing returns.
 *
 * BEFORE (linear):
 * - Tools Lv1: +15%, Lv5: +75%, Lv10: +150%
 * - Early levels feel weak, late levels feel mandatory
 *
 * AFTER (logarithmic):
 * - Tools Lv1: +40%, Lv5: +100%, Lv10: +132%
 * - Early investment feels impactful, diminishing returns are visible
 *
 * This opens budget for other upgrade paths (not forced into Tools first).
 */

import { level, type BranchState } from "./economy";
import type { FacilityId } from "./data";

/**
 * Logarithmic bonus for facilities with diminishing returns.
 * Formula: baseBonus × log2(level + 1)
 *
 * Example with baseBonus=0.4:
 * - Level 0: 0%
 * - Level 1: +40%
 * - Level 3: +80%
 * - Level 5: +100%
 * - Level 10: +132%
 */
export function logBonus(lvl: number, baseBonus: number): number {
  if (lvl <= 0) return 0;
  return baseBonus * Math.log2(lvl + 1);
}

/**
 * Calculate cook speed multiplier (front-loaded for early impact).
 */
export function cookSpeedBonus(b: BranchState): number {
  const toolsLvl = level(b, "tools");
  // Before: 1 + 0.15 × level
  // After: 1 + 0.4 × log2(level + 1)
  return 1 + logBonus(toolsLvl, 0.4);
}

/**
 * Calculate interior bonus for arrivals (front-loaded).
 */
export function interiorArrivalsBonus(b: BranchState): number {
  const interiorLvl = level(b, "interior");
  // Before: 1 + 0.05 × level
  // After: 1 + 0.12 × log2(level + 1)
  return 1 + logBonus(interiorLvl, 0.12);
}

/**
 * Calculate interior bonus for prices (front-loaded).
 */
export function interiorPriceBonus(b: BranchState): number {
  const interiorLvl = level(b, "interior");
  // Before: 1 + 0.1 × level
  // After: 1 + 0.25 × log2(level + 1)
  return 1 + logBonus(interiorLvl, 0.25);
}

/**
 * Calculate staff speed multiplier (front-loaded).
 */
export function staffSpeedBonus(b: BranchState): number {
  const staffroomLvl = level(b, "staffroom");
  // Before: 1 + 0.15 × level
  // After: 1 + 0.35 × log2(level + 1)
  return 1 + logBonus(staffroomLvl, 0.35);
}

/**
 * Calculate parking bonus for arrivals (front-loaded).
 */
export function parkingBonus(b: BranchState): number {
  const parkingLvl = level(b, "parking");
  // Before: 1 + 0.25 × level
  // After: 1 + 0.6 × log2(level + 1)
  return 1 + logBonus(parkingLvl, 0.6);
}

/**
 * Calculate billboard bonus for arrivals (front-loaded).
 */
export function billboardBonus(b: BranchState): number {
  const billboardLvl = level(b, "billboard");
  // Before: 1 + 0.2 × level
  // After: 1 + 0.5 × log2(level + 1)
  return 1 + logBonus(billboardLvl, 0.5);
}

/**
 * Calculate storage bonus for prices (smaller facility, keep linear).
 */
export function storageBonus(b: BranchState): number {
  const storageLvl = level(b, "storage");
  // Keep linear: 1 + 0.08 × level (max 3 levels)
  return 1 + 0.08 * storageLvl;
}

/**
 * Calculate restroom bonus for prices (smaller facility, keep linear).
 */
export function restroomBonus(b: BranchState): number {
  const restroomLvl = level(b, "restroom");
  // Keep linear: 1 + 0.1 × level (max 3 levels)
  return 1 + 0.1 * restroomLvl;
}

// ------------------------------------------------------------- Comparison Tables

/**
 * Comparison of old vs new upgrade curves (for documentation/testing).
 */
export const UPGRADE_CURVES = {
  tools: {
    old: [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150],
    new: [0, 40, 69, 92, 111, 129, 145, 160, 174, 187, 200].map(n => Math.round(n * 0.66)), // scaled to match endgame
  },
  interior_arrivals: {
    old: [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50],
    new: [0, 12, 21, 28, 33, 38, 42, 46, 50, 53, 56],
  },
  interior_prices: {
    old: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
    new: [0, 25, 43, 58, 70, 81, 90, 99, 107, 115, 122],
  },
  parking: {
    old: [0, 25, 50, 75],
    new: [0, 60, 104, 142],
  },
};

/**
 * Legacy linear bonus function (for A/B testing or rollback).
 */
export function linearBonus(lvl: number, perLevel: number): number {
  return lvl * perLevel;
}

// Export toggle for A/B testing
export const USE_LOG_CURVES = true;

/**
 * Get facility bonus with toggle for A/B testing.
 */
export function getFacilityBonus(
  b: BranchState,
  facility: FacilityId,
  bonusType: "cookSpeed" | "interiorArrivals" | "interiorPrice" | "staffSpeed" | "parking" | "billboard" | "storage" | "restroom"
): number {
  if (!USE_LOG_CURVES) {
    // Fall back to linear curves
    const lvl = level(b, facility);
    switch (bonusType) {
      case "cookSpeed": return 1 + 0.15 * lvl;
      case "interiorArrivals": return 1 + 0.05 * lvl;
      case "interiorPrice": return 1 + 0.1 * lvl;
      case "staffSpeed": return 1 + 0.15 * lvl;
      case "parking": return 1 + 0.25 * lvl;
      case "billboard": return 1 + 0.2 * lvl;
      case "storage": return 1 + 0.08 * lvl;
      case "restroom": return 1 + 0.1 * lvl;
    }
  }

  // Use logarithmic curves
  switch (bonusType) {
    case "cookSpeed": return cookSpeedBonus(b);
    case "interiorArrivals": return interiorArrivalsBonus(b);
    case "interiorPrice": return interiorPriceBonus(b);
    case "staffSpeed": return staffSpeedBonus(b);
    case "parking": return parkingBonus(b);
    case "billboard": return billboardBonus(b);
    case "storage": return storageBonus(b);
    case "restroom": return restroomBonus(b);
  }
}
