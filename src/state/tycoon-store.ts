/**
 * Zustand store for tycoon mode. Thin wrapper over the pure actions in
 * @game/tycoon/state — all rules live there.
 */

import { create } from "zustand";
import { BRANCHES, type BranchId, type DishId, type FacilityId, type StaffRole } from "@game/tycoon/data";
import { ratePerMin } from "@game/tycoon/economy";
import { loadTycoon, parseState, writeTycoon } from "@game/tycoon/save";
import { pullTycoonCloud, pushTycoonCloud } from "@sb/tycoonCloud";
import { syncLeaderboards } from "@sb/leaderboards";
import { dishStars } from "@game/tycoon/progression";
import { grantItem, type ShopItemId } from "@game/tycoon/shop";
import { pushProfile } from "@sb/profile";
import { emit } from "../ui/bus";
import {
  buyFacility,
  buyNextLot,
  claimDaily,
  claimGoal,
  computeOffline,
  incomeBonus,
  reputationUp,
  setProfile,
  earn,
  earnTip,
  hire,
  initialState,
  openBranch,
  homeBranch,
  switchBranch,
  upgradeDish,
  recordSessionCompletion,
  type ActionResult,
  type Failure,
  type GameState,
} from "@game/tycoon/state";
import { updatePlayTime } from "@game/tycoon/statistics";
import { applySignature, applyStyle, buyStyle, deleteSignature, moveDecor, moveStove, moveTable, placeDecor, removeDecor, resetLayout, saveSignature } from "@game/tycoon/design";
import type { DecorId, DesignRoom, GridPt, StyleKind, TableRoom } from "@game/tycoon/designCatalog";
import { updateBranchSatisfaction } from "@game/tycoon/satisfaction";
import { checkAllDisasters } from "@game/tycoon/disasters";
import { applyDynamicScaling, DEFAULT_DYNAMIC_SCALING_CONFIG } from "@game/tycoon/dynamicScaling";
import { getSessionGoals, isSessionGoalComplete } from "@game/tycoon/sessionGoals";

export interface OfflineReport {
  readonly amount: number;
  readonly hours: number;
}

interface StoreShape {
  game: GameState;
  offline: OfflineReport | null;
  /** Last rejected action, for toasts. */
  lastError: { failure: Failure; at: number } | null;

  buyFacility: (id: FacilityId) => boolean;
  buyLot: () => boolean;
  hire: (role: StaffRole) => boolean;
  upgradeDish: (id: DishId) => boolean;
  openBranch: (id: BranchId) => boolean;
  /** Travel to any location (owned or not). */
  switchBranch: (id: BranchId) => boolean;
  /** Go back to the last owned branch after visiting. */
  goHome: () => boolean;
  /** Last owned branch the player was at (not persisted). */
  lastOwned: BranchId | null;
  claimGoal: (id: string) => boolean;
  earn: (amount: number, guests: number) => void;
  earnTip: (amount: number) => void;
  /** Background branches earn their estimated rate while you watch another. */
  tickBackground: (dtSec: number) => void;
  /** Update play time statistics. */
  tickPlayTime: (dtSec: number) => void;
  /** Update difficulty systems: satisfaction, disasters, dynamic scaling. */
  tickDifficulty: (dtSec: number) => void;
  claimOffline: () => void;
  claimDaily: () => boolean;
  /** Apply a purchase the payment provider confirmed; returns the in-game money it gave. */
  grantPurchase: (id: ShopItemId) => number;
  /** Set the warung name and gender (first play, or editing later). */
  setProfile: (name: string, gender: unknown) => boolean;

  // restaurant customization (design/GAME_DESIGN.md), all on the active branch
  buyStyle: (kind: StyleKind, id: string) => boolean;
  applyStyle: (room: DesignRoom, kind: StyleKind, id: string) => boolean;
  moveTable: (room: TableRoom, index: number, to: GridPt) => boolean;
  moveStove: (index: number, x: number) => boolean;
  placeDecor: (id: DecorId, at: GridPt) => boolean;
  moveDecor: (index: number, at: GridPt) => boolean;
  removeDecor: (index: number) => boolean;
  resetLayout: (room: DesignRoom) => boolean;
  saveSignature: (name: string) => boolean;
  applySignature: (code: string) => boolean;
  deleteSignature: (code: string) => boolean;
}

export const useTycoon = create<StoreShape>((set, get) => {
  function apply(result: ActionResult): boolean {
    if (!result.ok) {
      set({ lastError: { failure: result, at: Date.now() } });
      return false;
    }
    set({ game: settle(result.state) });
    void persistTycoon();
    return true;
  }

  /** Pay out any reputation levels just reached, one celebration each. */
  function settle(g: GameState): GameState {
    let s = g;
    for (let up = reputationUp(s); up; up = reputationUp(s)) {
      s = up.state;
      emit("rep-up", { level: up.level, gift: up.gift });
    }
    return s;
  }

  return {
    game: initialState(),
    offline: null,
    lastError: null,

    buyFacility: (id) => apply(buyFacility(get().game, get().game.activeBranch, id)),
    buyLot: () => apply(buyNextLot(get().game, get().game.activeBranch)),
    hire: (role) => apply(hire(get().game, get().game.activeBranch, role)),
    upgradeDish: (id) => {
      const before = dishStars(get().game.menu[id] ?? 0);
      const ok = apply(upgradeDish(get().game, id));
      const after = dishStars(get().game.menu[id] ?? 0);
      if (ok && after > before) emit("star-up", { dish: id, stars: after });
      return ok;
    },
    openBranch: (id) => apply(openBranch(get().game, id)),
    switchBranch: (id) => {
      const g = get().game;
      if (g.branches[g.activeBranch]) set({ lastOwned: g.activeBranch });
      return apply(switchBranch(g, id));
    },
    goHome: () => apply(switchBranch(get().game, homeBranch(get().game, get().lastOwned ?? undefined))),
    lastOwned: null,
    claimGoal: (id) => apply(claimGoal(get().game, id)),

    earn(amount, guests) {
      set({ game: settle(earn(get().game, amount, guests)) });
    },

    earnTip(amount) {
      set({ game: settle(earnTip(get().game, amount)) });
    },

    tickBackground(dtSec) {
      const g = get().game;
      let amount = 0;
      for (const def of BRANCHES) {
        const b = g.branches[def.id];
        if (!b || def.id === g.activeBranch) continue;
        amount += (ratePerMin(b, g.menu, def.id, incomeBonus(g)) / 60) * dtSec;
      }
      if (amount > 0) set({ game: settle(earn(g, amount, 0)) });
    },

    tickPlayTime(dtSec) {
      set({ game: updatePlayTime(get().game, dtSec) });
    },

    tickDifficulty(_dtSec) {
      const g = get().game;
      const branch = g.branches[g.activeBranch];
      if (!branch) return;

      // **1. Update satisfaction every ~5 seconds**
      // Estimate average wait time based on bottleneck (simplified for now)
      const avgWaitTime = 30; // TODO: Calculate from actual sim metrics
      const newSatisfaction = updateBranchSatisfaction(branch, g.menu, avgWaitTime);

      // Update branch satisfaction if changed significantly (>1%)
      if (Math.abs((branch.satisfaction ?? 100) - newSatisfaction) > 1) {
        set({
          game: {
            ...g,
            branches: {
              ...g.branches,
              [g.activeBranch]: {
                ...branch,
                satisfaction: newSatisfaction,
                satisfactionLastUpdated: Date.now(),
              },
            },
          },
        });
      }

      // **2. Check for disasters (once per game day ~60 seconds real time)**
      // Simple check: run every ~60 seconds
      const lastCheck = (g as any).lastDisasterCheck ?? 0;
      const timeSinceCheck = Date.now() - lastCheck;
      if (timeSinceCheck > 60_000) {
        const disasters = checkAllDisasters(branch, g.activeBranch);
        if (disasters.length > 0) {
          // Add disasters to state
          const currentDisasters = g.activeDisasters ?? [];
          set({
            game: {
              ...g,
              activeDisasters: [...currentDisasters, ...disasters],
              globalProgression: {
                ...g.globalProgression,
                disastersTriggered: (g.globalProgression?.disastersTriggered ?? 0) + disasters.length,
              },
              lastDisasterCheck: Date.now(),
            } as any,
          });

          // Emit event for each disaster
          for (const disaster of disasters) {
            emit("disaster", { type: disaster.type });
          }
        } else {
          // Update check timestamp even if no disasters
          set({
            game: {
              ...g,
              lastDisasterCheck: Date.now(),
            } as any,
          });
        }
      }

      // **3. Check for session goal completions (every ~10 seconds)**
      const goals = getSessionGoals(g, branch);
      for (const goal of goals) {
        if (isSessionGoalComplete(goal, g, branch)) {
          // Grant reward automatically
          const newGame = earn(g, goal.reward, 0);
          set({ game: settle(newGame) });
          emit("goal-complete", { goal: goal.id, reward: goal.reward });
          // Only process one goal per tick to avoid flooding
          break;
        }
      }

      // **4. Apply dynamic scaling (run once at session start, then after major milestones)**
      // Check if we need to recalculate skill level
      const shouldRecalculate = !g.globalProgression?.skillLevel ||
                                 (g.globalProgression.sessionsCompleted ?? 0) % 3 === 0;

      if (shouldRecalculate) {
        const scaledState = applyDynamicScaling(g, DEFAULT_DYNAMIC_SCALING_CONFIG);
        set({ game: scaledState });
      }
    },

    claimOffline() {
      const report = get().offline;
      if (!report) return;
      set({ game: settle(earn(get().game, report.amount, 0)), offline: null });
      void persistTycoon();
    },
    claimDaily: () => apply(claimDaily(get().game)),
    setProfile(name, gender) {
      const ok = apply(setProfile(get().game, name, gender));
      const p = get().game.profile;
      if (ok && p) void pushProfile(p);
      return ok;
    },
    grantPurchase(id) {
      const before = get().game.money;
      set({ game: settle(grantItem(get().game, id)) });
      void persistTycoon();
      return get().game.money - before;
    },
    buyStyle: (kind, id) => apply(buyStyle(get().game, kind, id)),
    applyStyle: (room, kind, id) => apply(applyStyle(get().game, get().game.activeBranch, room, kind, id)),
    moveTable: (room, index, to) => apply(moveTable(get().game, get().game.activeBranch, room, index, to)),
    moveStove: (index, x) => apply(moveStove(get().game, get().game.activeBranch, index, x)),
    placeDecor: (id, at) => apply(placeDecor(get().game, get().game.activeBranch, id, at)),
    moveDecor: (index, at) => apply(moveDecor(get().game, get().game.activeBranch, index, at)),
    removeDecor: (index) => apply(removeDecor(get().game, get().game.activeBranch, index)),
    resetLayout: (room) => apply(resetLayout(get().game, get().game.activeBranch, room)),
    saveSignature: (name) => apply(saveSignature(get().game, get().game.activeBranch, name)),
    applySignature: (code) => apply(applySignature(get().game, get().game.activeBranch, code)),
    deleteSignature: (code) => apply(deleteSignature(get().game, code)),
  };
});

/** Save on this device; signed-in players are also saved online (throttled, or now with `forceCloud`). */
export async function persistTycoon(forceCloud = false): Promise<boolean> {
  const g = { ...useTycoon.getState().game, lastOnlineAt: Date.now() };
  await writeTycoon(g);

  // Sync leaderboards (uses sessionStartedAt from state)
  if (g.sessionStartedAt) {
    void syncLeaderboards(g, g.sessionStartedAt);
  }

  return pushTycoonCloud(g, forceCloud);
}

export async function hydrateTycoon(): Promise<void> {
  const local = await loadTycoon();
  // a signed-in player may have played more recently on another device
  const online = await pullTycoonCloud();
  const saved = online && (!local || online.playedAt > local.lastOnlineAt) ? parseState(online.state) : local;
  if (!saved) {
    await persistTycoon(true);
    return;
  }
  const report = computeOffline(saved, Date.now());
  useTycoon.setState({
    game: { ...saved, lastOnlineAt: Date.now() },
    offline: report.amount > 0 ? report : null,
  });
  // e.g. the first visit after a guest linked Google: their device save goes online now
  await persistTycoon(true);
}

let autosaveStarted = false;

export function startAutosave(): void {
  if (autosaveStarted || typeof window === "undefined") return;
  autosaveStarted = true;
  window.setInterval(() => void persistTycoon(), 15_000);
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void persistTycoon();
  });
  window.addEventListener("pagehide", () => {
    // Record session completion when player closes the game
    const current = useTycoon.getState().game;
    useTycoon.setState({ game: recordSessionCompletion(current) });
    void persistTycoon();
  });
}
