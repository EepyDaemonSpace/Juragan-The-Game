/**
 * Rival system - Phase 2 of difficulty curve.
 * Matches players with AI competitors for "Beat Your Rival" quests.
 *
 * All config values loaded from design/difficulty-curve.yaml
 */

import type { GameState } from "./state";
import { repLevel } from "./progression";

export interface Rival {
  readonly id: string;
  readonly name: string;
  readonly repLevel: number;
  readonly weeklyEarnings: number;
  readonly lastActive: number; // timestamp
  readonly isBeaten: boolean; // has player earned more than rival this week?
}

export interface RivalQuest {
  readonly rival: Rival;
  readonly targetEarnings: number; // earnings needed to beat rival
  readonly reward: number; // Rp reward
  readonly isRevenge: boolean; // was this rival ahead of player last week?
}

export interface RivalConfig {
  readonly repTolerance: number;
  readonly earningsTolerance: number;
  readonly maxRivals: number;
  readonly inactiveDays: number;
  readonly beatRivalBonus: number;
  readonly revengeMultiplier: number;
  readonly competitorNames: readonly string[];
}

// Load config from difficulty-curve.yaml
const DEFAULT_CONFIG: RivalConfig = {
  repTolerance: 2,
  earningsTolerance: 0.5,
  maxRivals: 3,
  inactiveDays: 7,
  beatRivalBonus: 10000,
  revengeMultiplier: 1.5,
  competitorNames: [
    "Warung Bahagia",
    "Mie Sedap Pak Haji",
    "Nasi Goreng Bu Siti",
    "Kopi Kenangan",
    "Bakso Mas Yanto",
    "Sate Ayam Pak Udin",
    "Pecel Lele Mbok Jum",
    "Gado-Gado Bu Tini",
    "Soto Betawi Haji Ali",
    "Nasi Uduk Ibu Henny",
    "Rendang Minang Pak Dodi",
    "Ayam Geprek Bu Rini",
    "Es Teh Manis Mas Budi",
    "Martabak Manis Pak Eko",
    "Pempek Palembang Bu Lia",
    "Nasi Padang Pak Rudi",
    "Bubur Ayam Mbok Yem",
    "Rawon Surabaya Pak Jo",
    "Tahu Tek Bu Lastri",
    "Gudeg Jogja Pak Bagus",
  ],
};

/**
 * Find rivals for the player based on Rep level and weekly earnings.
 * In production, this would fetch from a backend API.
 */
export function findRivals(
  state: GameState,
  config: RivalConfig = DEFAULT_CONFIG
): readonly Rival[] {
  const playerRep = repLevel(state.lifetimeEarned);
  const playerWeeklyEarnings = getPlayerWeeklyEarnings(state);

  const rivals: Rival[] = [];
  const now = Date.now();
  const inactiveThreshold = now - config.inactiveDays * 24 * 60 * 60 * 1000;

  // Generate mock rivals (in production: real players from backend)
  for (let i = 0; i < config.maxRivals * 3; i++) {
    // Generate 3x candidates, pick best matches
    const rival = generateMockRival(i, playerRep, playerWeeklyEarnings, config);

    // Filter: must be active and within tolerance
    if (rival.lastActive >= inactiveThreshold) {
      rivals.push(rival);
    }
  }

  // Sort by similarity (closest rep level first, then closest earnings)
  rivals.sort((a, b) => {
    const repDiffA = Math.abs(a.repLevel - playerRep);
    const repDiffB = Math.abs(b.repLevel - playerRep);
    if (repDiffA !== repDiffB) return repDiffA - repDiffB;

    const earnDiffA = Math.abs(a.weeklyEarnings - playerWeeklyEarnings);
    const earnDiffB = Math.abs(b.weeklyEarnings - playerWeeklyEarnings);
    return earnDiffA - earnDiffB;
  });

  // Return top N rivals
  return rivals.slice(0, config.maxRivals);
}

/**
 * Generate a "Beat Your Rival" quest for a given rival.
 */
export function createRivalQuest(
  rival: Rival,
  playerWeeklyEarnings: number,
  config: RivalConfig = DEFAULT_CONFIG
): RivalQuest {
  const isRevenge = rival.weeklyEarnings > playerWeeklyEarnings;
  const reward = isRevenge
    ? Math.floor(config.beatRivalBonus * config.revengeMultiplier)
    : config.beatRivalBonus;

  return {
    rival,
    targetEarnings: rival.weeklyEarnings,
    reward,
    isRevenge,
  };
}

/**
 * Check if player has beaten a rival this week.
 */
export function hasBeatenRival(rival: Rival, playerWeeklyEarnings: number): boolean {
  return playerWeeklyEarnings > rival.weeklyEarnings;
}

function getPlayerWeeklyEarnings(state: GameState): number {
  // TODO: track weekly earnings separately (requires weekly reset logic)
  // Mock: 10% of lifetime earnings
  return Math.floor(state.lifetimeEarned * 0.1);
}

function generateMockRival(
  index: number,
  playerRep: number,
  playerWeeklyEarnings: number,
  config: RivalConfig
): Rival {
  const { repTolerance, earningsTolerance, competitorNames } = config;

  // Rep level: within tolerance
  const repVariation = -repTolerance + Math.random() * (repTolerance * 2);
  const rivalRep = Math.max(1, Math.round(playerRep + repVariation));

  // Weekly earnings: within tolerance
  const earningsVariation = 1 - earningsTolerance + Math.random() * (earningsTolerance * 2);
  const rivalEarnings = Math.max(0, Math.floor(playerWeeklyEarnings * earningsVariation));

  // Last active: random within last 7 days
  const now = Date.now();
  const daysAgo = Math.random() * 7;
  const lastActive = now - daysAgo * 24 * 60 * 60 * 1000;

  const name = competitorNames[index % competitorNames.length];

  return {
    id: `rival_${index}`,
    name: `${name}${index >= competitorNames.length ? ` ${Math.floor(index / competitorNames.length) + 1}` : ""}`.trim(),
    repLevel: rivalRep,
    weeklyEarnings: rivalEarnings,
    lastActive,
    isBeaten: false,
  };
}
