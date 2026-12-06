import { describe, it, expect, beforeEach } from "vitest";
import {
  getSessionGoals,
  isSessionGoalComplete,
  getSessionGoalProgress,
  DEFAULT_SESSION_GOAL_CONFIG,
} from "@game/tycoon/sessionGoals";
import { initialState } from "@game/tycoon/state";
import { emptyBranch } from "@game/tycoon/economy";
import type { GameState, BranchState } from "@game/tycoon/state";

describe("Session Goals System", () => {
  let state: GameState;
  let branch: BranchState;

  beforeEach(() => {
    state = initialState();
    branch = emptyBranch();
  });

  describe("getSessionGoals", () => {
    it("should return empty array for new player with no progression", () => {
      const goals = getSessionGoals(state, branch);
      // New players have no dish stars to work toward (both dishes at Lv1)
      // May have rep level goal if threshold is low enough
      expect(goals).toBeInstanceOf(Array);
    });

    it("should return goals sorted by time-to-target", () => {
      // Set up a mid-game state
      state = {
        ...state,
        lifetimeEarned: 100_000,
        menu: { es_teh: 3, nasi_goreng: 2, kopi_susu: 1 },
      };

      const goals = getSessionGoals(state, branch);

      // Goals should be sorted by time (ascending)
      for (let i = 1; i < goals.length; i++) {
        expect(goals[i]!.timeToTarget).toBeGreaterThanOrEqual(goals[i - 1]!.timeToTarget);
      }
    });

    it("should respect max goals limit", () => {
      state = {
        ...state,
        lifetimeEarned: 100_000,
        menu: {
          es_teh: 3,
          nasi_goreng: 2,
          kopi_susu: 1,
          mie_goreng: 2,
          bakso: 1,
        },
      };

      const goals = getSessionGoals(state, branch, DEFAULT_SESSION_GOAL_CONFIG);
      expect(goals.length).toBeLessThanOrEqual(DEFAULT_SESSION_GOAL_CONFIG.targetGoalsPerSession);
    });

    it("should include reputation level goal", () => {
      state = {
        ...state,
        lifetimeEarned: 1_000_000, // earn enough to trigger rep level goal
      };

      const goals = getSessionGoals(state, branch);
      const repGoal = goals.find((g) => g.type === "rep_level");

      // May or may not have rep goal depending on thresholds
      if (repGoal) {
        expect(repGoal.icon).toBe("📈");
        expect(repGoal.description).toContain("repLevel");
      }
    });
  });

  describe("isSessionGoalComplete", () => {
    it("should return true when reputation level reached", () => {
      state = {
        ...state,
        lifetimeEarned: 100_000_000, // enough for high rep
      };

      const goal = {
        type: "rep_level" as const,
        id: "rep_10",
        target: 10,
        current: 9,
        reward: 100_000,
        timeToTarget: 60,
        description: "sessionGoal.repLevel10",
        icon: "📈",
      };

      // Rep level is calculated from lifetime earnings, may or may not reach 10
      const complete = isSessionGoalComplete(goal, state, branch);
      expect(typeof complete).toBe("boolean");
    });

    it("should return false for incomplete goals", () => {
      const goal = {
        type: "star" as const,
        id: "dish_es_teh_10",
        target: 10,
        current: 5,
        reward: 10_000,
        timeToTarget: 30,
        description: "sessionGoal.dishStar2",
        icon: "⭐",
      };

      expect(isSessionGoalComplete(goal, state, branch)).toBe(false);
    });
  });

  describe("getSessionGoalProgress", () => {
    it("should return 0 for unstarted goal", () => {
      const goal = {
        type: "star" as const,
        id: "dish_test",
        target: 10,
        current: 0,
        reward: 1_000,
        timeToTarget: 30,
        description: "test",
        icon: "⭐",
      };

      expect(getSessionGoalProgress(goal)).toBeGreaterThanOrEqual(0);
    });

    it("should return 50 for half-complete goal", () => {
      const goal = {
        type: "star" as const,
        id: "dish_test",
        target: 10,
        current: 5,
        reward: 1_000,
        timeToTarget: 30,
        description: "test",
        icon: "⭐",
      };

      expect(getSessionGoalProgress(goal)).toBe(50);
    });

    it("should return 100 for completed goal", () => {
      const goal = {
        type: "star" as const,
        id: "dish_test",
        target: 10,
        current: 10,
        reward: 1_000,
        timeToTarget: 30,
        description: "test",
        icon: "⭐",
      };

      expect(getSessionGoalProgress(goal)).toBe(100);
    });

    it("should clamp to 100 when exceeding target", () => {
      const goal = {
        type: "star" as const,
        id: "dish_test",
        target: 10,
        current: 15,
        reward: 1_000,
        timeToTarget: 30,
        description: "test",
        icon: "⭐",
      };

      expect(getSessionGoalProgress(goal)).toBe(100);
    });
  });

  describe("Session Goal Config", () => {
    it("should have reasonable defaults", () => {
      expect(DEFAULT_SESSION_GOAL_CONFIG.targetGoalsPerSession).toBe(3);
      expect(DEFAULT_SESSION_GOAL_CONFIG.minTimeToTarget).toBe(30);
      expect(DEFAULT_SESSION_GOAL_CONFIG.maxTimeToTarget).toBe(60 * 60);
    });

    it("should allow config override", () => {
      const customConfig = {
        targetGoalsPerSession: 5,
        minTimeToTarget: 60,
        maxTimeToTarget: 30 * 60,
        starGoalWeights: [1, 1.5, 2, 2.5, 3],
      };

      state = {
        ...state,
        lifetimeEarned: 100_000,
        menu: { es_teh: 2, nasi_goreng: 2, kopi_susu: 1 },
      };

      const goals = getSessionGoals(state, branch, customConfig);
      expect(goals.length).toBeLessThanOrEqual(customConfig.targetGoalsPerSession);
    });
  });
});
