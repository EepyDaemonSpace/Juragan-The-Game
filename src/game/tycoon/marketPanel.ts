/**
 * Market panel (basic T2 version) — gameplay-loop.md §5.9, §13 T2.
 * Shows guest mix by phase and simple rival comparison.
 * Full version (foot-traffic map, demand generators, positioning) comes in T4.
 */

import type { GuestTypeId } from "./guests";
import { phaseMix } from "./guests";
import type { Phase } from "./calendar";
import { CLOCK, PHASES } from "./calendar";

// ------------------------------------------------------------ types

/** Guest mix for one phase: which types appear and their shares. */
export interface PhaseGuestMix {
  readonly phase: Phase;
  /** Guest type shares (0-1), sum to 1.0. */
  readonly shares: Readonly<Partial<Record<GuestTypeId, number>>>;
}

/** Basic market data for a branch (T2 version). */
export interface MarketPanelData {
  /** Guest mix across all phases. */
  readonly guestMix: readonly PhaseGuestMix[];
  /** Simple rival comparison (T2: just rating difference). */
  readonly rivalComparison: {
    readonly ourRating: number;
    readonly rivalRating: number;
    readonly advantage: "higher" | "equal" | "lower";
  };
}

// ------------------------------------------------------------ guest mix calculation

/**
 * Calculate guest mix for all phases (§5.1 phase multipliers).
 * T2 version uses the 4 core types; T4 adds extended types conditionally.
 */
export function calculateGuestMix(boost: Readonly<Partial<Record<GuestTypeId, number>>> = {}): readonly PhaseGuestMix[] {
  // the same mix the sim draws its guests from (§5.1): the core four, and begadang in Larut
  return PHASES.map((p) => ({ phase: p.id, shares: phaseMix(p.id, CLOCK.guestMult[p.id], boost) }));
}

// ------------------------------------------------------------ rival comparison

/**
 * Simple rival comparison (T2 version).
 * Just compares ratings. Full T4 version adds per-type appeal breakdown.
 */
export function calculateRivalComparison(
  ourRating: number,
  rivalRating: number,
): MarketPanelData["rivalComparison"] {
  const diff = ourRating - rivalRating;
  const advantage = diff > 0.1 ? "higher" : diff < -0.1 ? "lower" : "equal";

  return {
    ourRating,
    rivalRating,
    advantage,
  };
}

// ------------------------------------------------------------ main panel data builder

/**
 * Build market panel data for a branch (T2 basic version).
 * T4 adds: spending ranges, top categories, foot traffic, demand generators, events.
 */
export function buildMarketPanelData(
  branchRating: number,
  rivalRating: number = 3.0, // Default rival rating until rivals ship (T4)
): MarketPanelData {
  return {
    guestMix: calculateGuestMix(),
    rivalComparison: calculateRivalComparison(branchRating, rivalRating),
  };
}
