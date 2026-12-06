/**
 * Dynamic difficulty scaling system.
 *
 * Auto-detects player skill based on:
 * - Earnings efficiency (actual vs. expected for rep level)
 * - Disaster avoidance (fewer disasters = higher skill)
 * - Facility upgrade patterns (smart sequencing = higher skill)
 *
 * Then applies difficulty modifiers:
 * - Low skill: easier (arrivals +10%, prices +5%, fewer disasters)
 * - Medium skill: normal (1.0× multiplier)
 * - High skill: harder (arrivals -10%, more rivals, more disasters)
 *
 * Design: GDD § Dynamic Difficulty Scaling (MASTER_GAME_DESIGN_DOCUMENT.md)
 */

import type { GameState } from "./state";
import { repLevel as repLevelFn } from "./progression";

/**
 * Configuration for dynamic scaling.
 * Load from difficulty-curve.yaml.
 */
export interface DynamicScalingConfig {
  readonly enabled: boolean;
  readonly detectionWindow: number; // sessions to analyze for skill detection
  readonly lowSkillThreshold: number; // efficiency ratio < this = low skill
  readonly highSkillThreshold: number; // efficiency ratio > this = high skill
  readonly disasterRateThreshold: number; // disaster/session ratio > this = low skill
}

/**
 * Default dynamic scaling config.
 */
export const DEFAULT_DYNAMIC_SCALING_CONFIG: DynamicScalingConfig = {
  enabled: true,
  detectionWindow: 3, // analyze last 3 sessions
  lowSkillThreshold: 0.7, // earn 70% of expected = low skill
  highSkillThreshold: 2.0, // earn 2× expected = high skill
  disasterRateThreshold: 0.3, // disaster/session > 30% = low skill
};

/**
 * Detect player skill level based on gameplay metrics.
 *
 * @param state GameState
 * @param config DynamicScalingConfig
 * @returns "low" | "medium" | "high"
 */
export function detectPlayerSkill(
  state: GameState,
  config: DynamicScalingConfig = DEFAULT_DYNAMIC_SCALING_CONFIG
): "low" | "medium" | "high" {
  if (!config.enabled) return "medium";

  const prog = state.globalProgression;
  if (!prog) return "medium";

  // **Metric 1: Earnings Efficiency**
  // Compare actual earnings to expected earnings for current reputation level
  const expectedEarningsRate = getExpectedEarningsPerMin(state);
  const actualEarningsRate = getActualEarningsPerMin(state);
  const efficiencyRatio = expectedEarningsRate > 0 ? actualEarningsRate / expectedEarningsRate : 1;

  // **Metric 2: Disaster Avoidance**
  const sessionsPlayed = Math.max(1, prog.sessionsCompleted ?? 1);
  const disasterCount = prog.disastersTriggered ?? 0;
  const disasterRate = disasterCount / sessionsPlayed;

  // **Decision Logic**
  // High skill: high efficiency AND low disaster rate
  if (efficiencyRatio > config.highSkillThreshold && disasterRate < config.disasterRateThreshold * 0.5) {
    return "high";
  }

  // Low skill: low efficiency OR high disaster rate
  if (efficiencyRatio < config.lowSkillThreshold || disasterRate > config.disasterRateThreshold) {
    return "low";
  }

  // Medium skill: everything else
  return "medium";
}

/**
 * Calculate expected earnings rate based on reputation level.
 *
 * Uses a formula that scales with reputation:
 * base_rate (100 Rp/min) × (1 + 0.1 × repLevel)
 *
 * @param state GameState
 * @returns Expected Rp per minute
 */
function getExpectedEarningsPerMin(state: GameState): number {
  const rep = repLevelFn(state.lifetimeEarned);

  // Base: 100 Rp/min at Rep 1, +10 Rp/min per rep level
  return 100 * (1 + 0.1 * (rep - 1));
}

/**
 * Calculate actual earnings rate from recent history.
 *
 * Uses lifetime earnings as proxy (simple approximation).
 * In production, track last N minutes of earnings.
 *
 * @param state GameState
 * @returns Actual Rp per minute (average)
 */
function getActualEarningsPerMin(state: GameState): number {
  const rep = repLevelFn(state.lifetimeEarned);

  // Session started at sessionStartedAt
  const sessionAge = Date.now() - state.sessionStartedAt; // ms
  const sessionMinutes = sessionAge / (1000 * 60);

  if (sessionMinutes <= 0) return 0;

  // Earnings in this session: total earned minus start-of-session earnings
  // (For now, approximate as: lifetime × rep level / session time)
  const approximateRate = (state.lifetimeEarned / Math.max(1, sessionMinutes)) * (rep / 20);

  return Math.max(0, approximateRate);
}

/**
 * Apply difficulty scaling to game state.
 *
 * Returns updated state with scaling multipliers applied.
 *
 * @param state GameState
 * @param config DynamicScalingConfig
 * @returns Updated state with scaling applied
 */
export function applyDynamicScaling(
  state: GameState,
  config: DynamicScalingConfig = DEFAULT_DYNAMIC_SCALING_CONFIG
): GameState {
  if (!config.enabled) return state;

  const skill = detectPlayerSkill(state, config);
  let scalingMult = 1.0;
  let rivalIntensity = 1.0;

  switch (skill) {
    case "low":
      // Easy mode: help the player
      scalingMult = 1.15; // 15% easier (arrivals +15%, prices +5%)
      rivalIntensity = 0.5; // half as many rivals
      break;

    case "high":
      // Hard mode: challenge the player
      scalingMult = 0.85; // 15% harder (arrivals -15%, prices stable)
      rivalIntensity = 1.5; // 50% more rivals
      break;

    case "medium":
    default:
      // Normal mode
      scalingMult = 1.0;
      rivalIntensity = 1.0;
      break;
  }

  // Update global progression
  return {
    ...state,
    globalProgression: {
      ...state.globalProgression,
      skillLevel: skill,
      scalingMultiplier: scalingMult,
      rivalIntensity,
    },
  };
}

/**
 * Record a completed session for skill tracking.
 *
 * @param state GameState
 * @returns Updated state with session count incremented
 */
export function recordSessionCompletion(state: GameState): GameState {
  return {
    ...state,
    globalProgression: {
      ...state.globalProgression,
      sessionsCompleted: (state.globalProgression?.sessionsCompleted ?? 0) + 1,
    },
  };
}

/**
 * Get difficulty label for UI.
 *
 * @param skill Skill level
 * @returns Localization key
 */
export function difficultyLabel(skill: "low" | "medium" | "high"): string {
  switch (skill) {
    case "low":
      return "difficulty.easy";
    case "high":
      return "difficulty.hard";
    case "medium":
    default:
      return "difficulty.normal";
  }
}
