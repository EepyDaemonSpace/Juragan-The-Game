/**
 * Session goals recommender system.
 *
 * Tracks short-term engagement goals (5–10 min checkpoints) that keep players
 * engaged during active sessions. Goals are calculated per-session and updated
 * every minute based on current progress.
 *
 * Session goals are distinct from the main Goals system (goals.ts):
 * - Goals: Long-term milestone progression (tutorial-driven, 24 total)
 * - SessionGoals: Moment-to-moment engagement targets (dish stars, rep levels, challenges)
 *
 * Design: GDD § Engagement Loops (MASTER_GAME_DESIGN_DOCUMENT.md)
 */

import type { DishId } from "./data";
import { DISH_BY_ID } from "./data";
import type { GameState, BranchState } from "./state";
import { totalIncomePerMin } from "./state";
import { repLevel, dishStars } from "./progression";
import { dishUpgradeCost } from "./economy";

/**
 * A single session goal (5–30 min engagement target).
 */
export interface SessionGoal {
  readonly type: "star" | "rep_level" | "weekly_challenge" | "rush_event";
  readonly id: string; // unique key for tracking
  readonly target: number; // goal value
  readonly current: number; // current progress
  readonly reward: number; // Rp reward on completion
  readonly timeToTarget: number; // estimated minutes to completion
  readonly description: string; // localization key (e.g., "sessionGoal.dishStarL5")
  readonly icon: string; // emoji or icon for UI
}

/**
 * Configuration for session goal generation.
 * Load from difficulty-curve.yaml.
 */
export interface SessionGoalConfig {
  readonly targetGoalsPerSession: number; // how many goals to recommend (default: 3)
  readonly minTimeToTarget: number; // don't show goals under this (seconds, default: 30s)
  readonly maxTimeToTarget: number; // don't show goals over this (seconds, default: 60min)
  readonly starGoalWeights: readonly number[]; // weight for each star level (default: [1, 1.5, 2, 2.5, 3])
}

/**
 * Default session goal config.
 */
export const DEFAULT_SESSION_GOAL_CONFIG: SessionGoalConfig = {
  targetGoalsPerSession: 3,
  minTimeToTarget: 30,
  maxTimeToTarget: 60 * 60,
  starGoalWeights: [1, 1.5, 2, 2.5, 3], // increasingly harder to level up dishes
};

/**
 * Generate session goals for the current session.
 *
 * Returns 3–5 goals ranked by time-to-target (5-min goals first).
 * Goals cover: dish stars, reputation levels, weekly challenges.
 *
 * @param state Current GameState
 * @param branch Current BranchState
 * @param config Optional config override
 * @returns Array of session goals, sorted by time-to-target
 */
export function getSessionGoals(
  state: GameState,
  _branch: BranchState,
  config: SessionGoalConfig = DEFAULT_SESSION_GOAL_CONFIG
): SessionGoal[] {
  const goals: SessionGoal[] = [];

  // **Goal Type 1: Dish Star Milestones**
  // Players work toward the next star level for dishes they're actively selling
  const dishGoals = generateDishStarGoals(state, config);
  goals.push(...dishGoals);

  // **Goal Type 2: Reputation Level Up**
  // Players track progress toward the next reputation tier
  const repGoal = generateRepLevelGoal(state);
  if (repGoal) goals.push(repGoal);

  // **Goal Type 3: Weekly Challenge Progress**
  // If a weekly challenge is active, show progress (e.g., "Serve 500 customers")
  // (Placeholder: implement after weekly challenge system)

  // Sort by time-to-target (shortest first)
  goals.sort((a, b) => a.timeToTarget - b.timeToTarget);

  // Filter by config constraints and return top N
  const filtered = goals.filter((g) => {
    const withinTime =
      g.timeToTarget >= config.minTimeToTarget && g.timeToTarget <= config.maxTimeToTarget;
    return withinTime;
  });

  return filtered.slice(0, config.targetGoalsPerSession);
}

/**
 * Generate dish star goals for all dishes at < Lv25.
 *
 * @param state GameState
 * @param branch BranchState
 * @param config SessionGoalConfig
 * @returns Array of dish star goals
 */
function generateDishStarGoals(
  state: GameState,
  _config: SessionGoalConfig
): SessionGoal[] {
  const goals: SessionGoal[] = [];

  // Calculate earn rate safely
  let earnPerMin = 0;
  try {
    earnPerMin = totalIncomePerMin(state);
  } catch {
    earnPerMin = 100; // fallback for new players
  }

  for (const [dishId, level] of Object.entries(state.menu)) {
    if (typeof level !== "number" || level >= 25) continue;

    const nextLevel = level + 1;
    const nextStar = dishStars(nextLevel);
    const currentStar = dishStars(level);

    // Only suggest goal if it's a star milestone (5, 10, 15, 20, 25)
    if (nextStar > currentStar) {
      const timeMin = estimateTimeToLevel(dishId, nextLevel, earnPerMin);
      const reward = estimateLevelUpGift(state);

      goals.push({
        type: "star",
        id: `dish_${dishId}_${nextLevel}`,
        target: nextLevel,
        current: level,
        reward,
        timeToTarget: timeMin,
        description: `sessionGoal.dishStar${nextStar}`,
        icon: "⭐",
      });
    }
  }

  return goals;
}

/**
 * Generate a reputation level up goal.
 *
 * @param state GameState
 * @param branch BranchState
 * @returns SessionGoal if next rep is achievable, null otherwise
 */
function generateRepLevelGoal(state: GameState): SessionGoal | null {
  const currentRep = repLevel(state.lifetimeEarned);
  let earnPerMin = 0;

  try {
    earnPerMin = totalIncomePerMin(state);
  } catch {
    earnPerMin = 100; // fallback for new players
  }

  if (currentRep >= 25) return null; // max rep reached

  const nextRep = currentRep + 1;
  const timeMin = estimateTimeToRep(state, nextRep, earnPerMin);

  // Only suggest if achievable within session window
  if (timeMin > 60 * 10) return null; // over 10 hours, too far

  return {
    type: "rep_level",
    id: `rep_${nextRep}`,
    target: nextRep,
    current: currentRep,
    reward: 100_000,
    timeToTarget: timeMin,
    description: `sessionGoal.repLevel${nextRep}`,
    icon: "📈",
  };
}

/**
 * Estimate time to reach a dish level.
 *
 * Uses the upgrade cost and player's current earning rate.
 * Formula: cost ÷ (earnPerMin × 0.1) = rough minutes to earn cost
 * (Assumes 10% of income goes to dish upgrades, rough average)
 *
 * @param dishId DishId
 * @param targetLevel Target level (1–25)
 * @param state GameState (for upgrade costs)
 * @param branch BranchState (for context)
 * @param earnPerMin Current income per minute
 * @returns Estimated minutes to reach level
 */
function estimateTimeToLevel(
  dishId: string,
  targetLevel: number,
  earnPerMin: number
): number {
  const dish = DISH_BY_ID[dishId as DishId];
  if (!dish) return 999;

  const cost = dishUpgradeCost(dish, targetLevel);
  const upgradeAllocation = earnPerMin * 0.1; // rough: 10% of income to upgrades
  const minutes = Math.round(cost / Math.max(1, upgradeAllocation));

  return Math.max(1, minutes);
}

/**
 * Estimate time to reach a reputation level.
 *
 * Uses the rep threshold and player's earning rate.
 * Formula: threshold ÷ earnPerMin = minutes to earn threshold
 *
 * @param state GameState
 * @param targetRep Target reputation level (1–25)
 * @param earnPerMin Current income per minute
 * @returns Estimated minutes to reach level
 */
function estimateTimeToRep(state: GameState, targetRep: number, earnPerMin: number): number {
  // Simplified: use basic threshold calculation
  const REP_BASE = 10_000;
  const REP_GROWTH = 1.8;

  const targetThreshold = REP_BASE * Math.pow(REP_GROWTH, targetRep - 1);
  const neededEarned = targetThreshold - state.lifetimeEarned;

  const minutes = Math.round(neededEarned / Math.max(1, earnPerMin));
  return Math.max(1, minutes);
}

function estimateLevelUpGift(state: GameState): number {
  const rep = repLevel(state.lifetimeEarned);
  const base = 5_000; // baseline reward
  return Math.round(base * (1 + 0.03 * (rep - 1)));
}

/**
 * Check if a session goal has been completed.
 *
 * @param goal SessionGoal
 * @param state Current GameState
 * @param branch Current BranchState
 * @returns true if goal is complete
 */
export function isSessionGoalComplete(goal: SessionGoal, state: GameState, _branch: BranchState): boolean {
  switch (goal.type) {
    case "star": {
      const dishId = goal.id.split("_")[1] as DishId;
      const level = state.menu[dishId] ?? 0;
      return level >= goal.target;
    }

    case "rep_level": {
      const currentRep = repLevel(state.lifetimeEarned);
      return currentRep >= goal.target;
    }

    case "weekly_challenge":
      // TODO: implement when weekly challenge system is added
      return false;

    case "rush_event":
      // TODO: implement when rush event system is added
      return false;

    default:
      return false;
  }
}

/**
 * Calculate progress percentage for a session goal.
 *
 * @param goal SessionGoal
 * @returns Progress 0–100 (clamped)
 */
export function getSessionGoalProgress(goal: SessionGoal): number {
  if (goal.target <= goal.current) return 100;
  const range = goal.target - 0;
  const progress = goal.current - 0;
  return Math.round((progress / Math.max(1, range)) * 100);
}
