/**
 * Zustand store for tycoon mode. Thin wrapper over the pure actions in
 * @game/tycoon/state — all rules live there.
 */

import { create } from "zustand";
import { BRANCHES, type BranchId, type DishId, type FacilityId, type StaffRole } from "@game/tycoon/data";
import { ratePerMin } from "@game/tycoon/economy";
import { loadTycoon, writeTycoon } from "@game/tycoon/save";
import { dishStars } from "@game/tycoon/progression";
import { grantItem, type ShopItemId } from "@game/tycoon/shop";
import { emit } from "../ui/bus";
import {
  buyFacility,
  buyNextLot,
  claimDaily,
  claimGoal,
  computeOffline,
  incomeBonus,
  reputationUp,
  earn,
  hire,
  initialState,
  openBranch,
  homeBranch,
  switchBranch,
  upgradeDish,
  type ActionResult,
  type Failure,
  type GameState,
} from "@game/tycoon/state";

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
  /** Background branches earn their estimated rate while you watch another. */
  tickBackground: (dtSec: number) => void;
  claimOffline: () => void;
  claimDaily: () => boolean;
  /** Apply a purchase the payment provider confirmed; returns the in-game money it gave. */
  grantPurchase: (id: ShopItemId) => number;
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

    claimOffline() {
      const report = get().offline;
      if (!report) return;
      set({ game: settle(earn(get().game, report.amount, 0)), offline: null });
      void persistTycoon();
    },
    claimDaily: () => apply(claimDaily(get().game)),
    grantPurchase(id) {
      const before = get().game.money;
      set({ game: settle(grantItem(get().game, id)) });
      void persistTycoon();
      return get().game.money - before;
    },
  };
});

export async function persistTycoon(): Promise<void> {
  const g = { ...useTycoon.getState().game, lastOnlineAt: Date.now() };
  await writeTycoon(g);
}

export async function hydrateTycoon(): Promise<void> {
  const saved = await loadTycoon();
  if (!saved) {
    await persistTycoon();
    return;
  }
  const report = computeOffline(saved, Date.now());
  useTycoon.setState({
    game: { ...saved, lastOnlineAt: Date.now() },
    offline: report.amount > 0 ? report : null,
  });
}

let autosaveStarted = false;

export function startAutosave(): void {
  if (autosaveStarted || typeof window === "undefined") return;
  autosaveStarted = true;
  window.setInterval(() => void persistTycoon(), 15_000);
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void persistTycoon();
  });
  window.addEventListener("pagehide", () => void persistTycoon());
}
