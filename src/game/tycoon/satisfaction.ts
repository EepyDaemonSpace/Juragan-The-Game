/**
 * Customer satisfaction system.
 *
 * Satisfaction tracks how happy customers are based on:
 * - Dish quality (stars/level)
 * - Wait time (bottleneck)
 * - Ambience (interior design level)
 * - Staff availability (overcrowding)
 *
 * Low satisfaction causes price multiplier degradation, reducing income.
 * This creates player incentive to optimize service quality.
 *
 * Values are data-driven from difficulty-curve.yaml.
 */

import type { FacilityId } from "./data";
import type { BranchState, MenuState } from "./economy";
import { level } from "./economy";

/**
 * Configuration for satisfaction calculation. Load from difficulty-curve.yaml.
 * See design/difficulty-curve.yaml for tunable values.
 */
export interface SatisfactionConfig {
  readonly threshold: number; // satisfaction % below which price multiplier degrades (default: 0.65)
  readonly weightQuality: number; // quality bonus multiplier (default: 0.20)
  readonly weightAmbience: number; // ambience bonus multiplier (default: 0.10)
  readonly weightWait: number; // wait time penalty multiplier (default: 0.15)
}

/**
 * Default satisfaction config (tuned for mid-game).
 * Override via difficulty-curve.yaml or dynamically adjust per player skill.
 */
export const DEFAULT_SATISFACTION_CONFIG: SatisfactionConfig = {
  threshold: 0.65,
  weightQuality: 0.20,
  weightAmbience: 0.10,
  weightWait: 0.15,
};

/**
 * Calculate customer satisfaction (0–100%) based on service quality.
 *
 * Formula:
 *   satisfaction = 50
 *                  + (dishQuality × 20 × weightQuality)
 *                  + (ambienceBonus × 50 × weightAmbience)
 *                  - (waitTime × 1.5 × weightWait)
 *                  - (overcrowding × 15)
 *                  clamped to [0, 100]
 *
 * @param dishQuality Dish star level (1–5); higher = happier
 * @param waitTime Seconds customer waited; higher = less happy
 * @param ambienceBonus Ambience multiplier from interior (0–1.15); higher = happier
 * @param staffCount Total staff (chefs + waiters)
 * @param guestCount Current guests being served
 * @param config Optional config override
 * @returns Satisfaction percentage 0–100
 */
export function calculateSatisfaction(
  dishQuality: number,
  waitTime: number,
  ambienceBonus: number,
  staffCount: number,
  guestCount: number,
  config: SatisfactionConfig = DEFAULT_SATISFACTION_CONFIG
): number {
  const qualityBonus = dishQuality * 20 * config.weightQuality; // 0 to 20 (5 stars × 20 × 0.20)
  const ambienceEffect = (ambienceBonus - 1) * 50 * config.weightAmbience; // -50 to +57.5 (0 to 1.15 × 50 × 0.10)
  const waitPenalty = Math.min(100, waitTime * 1.5 * config.weightWait); // 0 to ~100 (time penalty)
  const overcrowding = Math.max(0, (guestCount / Math.max(1, staffCount) - 2) * 15); // 0+ (guests/staff - 2 ratio)

  const satisfaction = 50 + qualityBonus + ambienceEffect - waitPenalty - overcrowding;
  return Math.max(0, Math.min(100, satisfaction));
}

/**
 * Calculate price multiplier based on satisfaction.
 *
 * Above threshold (default 65%): full price (1.0×)
 * Below threshold: linear degradation from 1.0× to 0.8×
 * At 0% satisfaction: 0.8× (floor to prevent free service)
 *
 * Formula:
 *   if satisfaction >= threshold: 1.0
 *   else: 0.95 + (satisfaction - 0) × 0.0012
 *
 * This incentivizes maintaining satisfaction without punishing early-game
 * or casual players who can't optimize perfectly.
 *
 * @param satisfaction Customer satisfaction 0–100
 * @param config Optional config override
 * @returns Price multiplier 0.8–1.0
 */
export function priceMultiplierFromSatisfaction(
  satisfaction: number,
  config: SatisfactionConfig = DEFAULT_SATISFACTION_CONFIG
): number {
  if (satisfaction >= config.threshold * 100) {
    return 1.0; // Full price above threshold
  }
  // Linear degradation from threshold to 0
  const thresholdPoints = config.threshold * 100; // e.g., 65
  const degradation = (thresholdPoints - satisfaction) / thresholdPoints; // 0 to 1
  return 0.95 - degradation * 0.15; // 0.95 to 0.80
}

/**
 * Estimate average dish quality (stars) from menu state.
 * Used to seed satisfaction calculations.
 *
 * @param menu MenuState (dish ID to level)
 * @returns Average stars 0–5
 */
export function averageDishStars(menu: MenuState): number {
  const levels = Object.values(menu).filter((l) => typeof l === "number") as number[];
  if (levels.length === 0) return 1;

  const totalStars = levels.reduce((sum, level) => {
    // Map level to stars: 1–4 = 0, 5–9 = 1, 10–14 = 2, etc.
    const stars = Math.floor((level - 1) / 5);
    return sum + Math.min(5, stars);
  }, 0);

  return totalStars / levels.length;
}

/**
 * Estimate ambience contribution to satisfaction from branch state.
 * Used to seed satisfaction calculations.
 *
 * @param branch BranchState
 * @returns Ambience multiplier 1.0–1.15
 */
export function estimateAmbienceBonus(branch: BranchState): number {
  const interior = level(branch, "interior" as FacilityId);
  const storage = level(branch, "storage" as FacilityId);
  const restroom = level(branch, "restroom" as FacilityId);

  // Log curves from economy.ts branchParams()
  const interiorBonus = 1 + 0.25 * Math.log2(interior + 1);
  const storageBonus = 1 + 0.08 * storage;
  const restroomBonus = 1 + 0.1 * restroom;

  // Combined ambience (capped at 1.15× by design)
  const combined = interiorBonus * storageBonus * restroomBonus;
  return Math.min(1.15, combined);
}

/**
 * Update branch satisfaction based on current service quality.
 * Call this every frame or every minute in the simulation.
 *
 * @param branch Current BranchState
 * @param menu Current MenuState
 * @param avgWaitTime Estimated average wait time (seconds)
 * @param config Optional config override
 * @returns Updated satisfaction percentage
 */
export function updateBranchSatisfaction(
  branch: BranchState,
  menu: MenuState,
  avgWaitTime: number,
  config: SatisfactionConfig = DEFAULT_SATISFACTION_CONFIG
): number {
  const dishQuality = averageDishStars(menu);
  const ambience = estimateAmbienceBonus(branch);
  const staffCount = branch.chefs + branch.waiters;
  const guestCount = 0; // TODO: wire from active sim; for now assume no overcrowding

  return calculateSatisfaction(dishQuality, avgWaitTime, ambience, staffCount, guestCount, config);
}
