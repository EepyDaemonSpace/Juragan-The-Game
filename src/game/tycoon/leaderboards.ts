/**
 * Competitive leaderboard system - Phase 2 of difficulty curve.
 * 5 leaderboard types with weekly resets and player ranking.
 *
 * All config values loaded from design/difficulty-curve.yaml
 */

import type { GameState } from "./state";

export enum LeaderboardType {
  LIFETIME_REVENUE = "lifetime_revenue",
  WEEKLY_EARNERS = "weekly_earners",
  PRESTIGE_RANK = "prestige_rank",
  SPEED_RUN = "speed_run",
  FRANCHISE_COUNT = "franchise_count",
}

export interface LeaderboardEntry {
  readonly playerId: string;
  readonly playerName: string;
  readonly value: number; // earnings, prestige points, branches, or minutes
  readonly rank: number;
  readonly isCurrentPlayer?: boolean;
}

export interface LeaderboardState {
  readonly type: LeaderboardType;
  readonly entries: readonly LeaderboardEntry[];
  readonly playerRank: number | null; // null if not ranked
  readonly lastUpdated: number; // timestamp
  readonly nextReset: number | undefined; // for weekly boards
}

export interface LeaderboardConfig {
  readonly mockCompetitorCount: number;
  readonly mockVariance: number;
  readonly weeklyResetDay: number;
  readonly competitorNames: readonly string[];
}

// Load config from difficulty-curve.yaml
// In production, this would use a proper YAML parser or be loaded at build time
const DEFAULT_CONFIG: LeaderboardConfig = {
  mockCompetitorCount: 25,
  mockVariance: 0.5,
  weeklyResetDay: 0, // Sunday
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
 * Generate mock leaderboard data for a given type.
 * In production, this would fetch from a backend API.
 */
export function getLeaderboard(
  type: LeaderboardType,
  currentPlayer: { id: string; name: string },
  state: GameState,
  config: LeaderboardConfig = DEFAULT_CONFIG
): LeaderboardState {
  const now = Date.now();
  const entries: LeaderboardEntry[] = [];

  // Player's own value
  const playerValue = getPlayerValue(type, state);

  // Generate mock competitors (in production: real players from backend)
  const mockPlayers = generateMockPlayers(type, playerValue, config);

  // Add current player
  mockPlayers.push({
    playerId: currentPlayer.id,
    playerName: currentPlayer.name,
    value: playerValue,
    isCurrentPlayer: true,
  });

  // Sort by value (descending)
  mockPlayers.sort((a, b) => b.value - a.value);

  // Assign ranks
  mockPlayers.forEach((p, i) => {
    entries.push({ ...p, rank: i + 1 });
  });

  const playerRank = entries.find((e) => e.isCurrentPlayer)?.rank ?? null;

  // Weekly boards reset based on config
  const nextReset =
    type === LeaderboardType.WEEKLY_EARNERS ? getNextResetTime(config.weeklyResetDay) : undefined;

  return {
    type,
    entries,
    playerRank,
    lastUpdated: now,
    nextReset,
  };
}

function getPlayerValue(type: LeaderboardType, state: GameState): number {
  switch (type) {
    case LeaderboardType.LIFETIME_REVENUE:
      return state.lifetimeEarned;
    case LeaderboardType.WEEKLY_EARNERS:
      // TODO: track weekly earnings separately (requires weekly reset logic)
      return Math.floor(state.lifetimeEarned * 0.1); // mock: 10% of lifetime
    case LeaderboardType.PRESTIGE_RANK:
      // TODO: implement prestige system
      return Math.floor(state.lifetimeEarned / 1_000_000); // mock: 1 prestige per 1M
    case LeaderboardType.SPEED_RUN:
      // Minutes to reach Rep Level 10
      // TODO: track time-to-milestone
      return 240; // mock: 4 hours
    case LeaderboardType.FRANCHISE_COUNT:
      return Object.keys(state.branches).length;
    default:
      return 0;
  }
}

function generateMockPlayers(
  _type: LeaderboardType,
  playerValue: number,
  config: LeaderboardConfig
): Array<{ playerId: string; playerName: string; value: number; isCurrentPlayer?: boolean }> {
  const players: Array<{ playerId: string; playerName: string; value: number; isCurrentPlayer?: boolean }> = [];
  const { mockCompetitorCount, mockVariance, competitorNames } = config;

  for (let i = 0; i < mockCompetitorCount; i++) {
    const name = competitorNames[i % competitorNames.length];
    // Values spread by config variance around player value
    const variation = 1 - mockVariance + Math.random() * (mockVariance * 2); // e.g., 0.5 to 1.5
    const value = Math.floor(playerValue * variation);

    players.push({
      playerId: `mock_${i}`,
      playerName: `${name}${i >= competitorNames.length ? ` ${Math.floor(i / competitorNames.length) + 1}` : ""}`.trim(),
      value: Math.max(0, value),
    });
  }

  return players;
}

function getNextResetTime(resetDay: number): number {
  const now = new Date();
  const dayOfWeek = now.getUTCDay(); // 0 = Sunday
  const daysUntilReset = resetDay === dayOfWeek ? 7 : (7 + resetDay - dayOfWeek) % 7 || 7;

  const nextReset = new Date(now);
  nextReset.setUTCDate(now.getUTCDate() + daysUntilReset);
  nextReset.setUTCHours(0, 0, 0, 0);

  return nextReset.getTime();
}

/**
 * Get a human-readable label for a leaderboard type.
 */
export function leaderboardTypeLabel(type: LeaderboardType): string {
  switch (type) {
    case LeaderboardType.LIFETIME_REVENUE:
      return "leaderboard.lifetimeRevenue";
    case LeaderboardType.WEEKLY_EARNERS:
      return "leaderboard.weeklyEarners";
    case LeaderboardType.PRESTIGE_RANK:
      return "leaderboard.prestigeRank";
    case LeaderboardType.SPEED_RUN:
      return "leaderboard.speedRun";
    case LeaderboardType.FRANCHISE_COUNT:
      return "leaderboard.franchiseCount";
  }
}

/**
 * Get description text for a leaderboard type.
 */
export function leaderboardDescription(type: LeaderboardType): string {
  switch (type) {
    case LeaderboardType.LIFETIME_REVENUE:
      return "Total earnings across all branches and time.";
    case LeaderboardType.WEEKLY_EARNERS:
      return "Who earned the most this week? Resets every Sunday.";
    case LeaderboardType.PRESTIGE_RANK:
      return "Prestige points from completing milestones.";
    case LeaderboardType.SPEED_RUN:
      return "Fastest time to reach Reputation Level 10.";
    case LeaderboardType.FRANCHISE_COUNT:
      return "Who owns the most warung branches?";
  }
}
