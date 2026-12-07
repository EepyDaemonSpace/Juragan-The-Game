/**
 * Guided goals. The first unclaimed goal is shown as the player's next step,
 * which walks a new player from an empty plot to a nationwide chain.
 * Titles live in the i18n strings, keyed by goal id.
 */

import { BRANCHES, BRANCH_BY_ID, cityReleased, featureReleased, type CityId, type Feature } from "./data";
import { dishStars } from "./progression";
import { level, type BranchState } from "./economy";
import type { GameState } from "./state";

export type GoalId =
  | "build_kitchen"
  | "build_dining"
  | "hire_chef"
  | "hire_waiter"
  | "serve_25"
  | "decor_1"
  | "dish_star"
  | "tables_4"
  | "tools_3"
  | "lot_2"
  | "vip_1"
  | "serve_500"
  | "lot_3"
  | "branch_2"
  | "parking_1"
  | "lot_4"
  | "office_1"
  | "city_bandung"
  | "branches_6"
  | "city_yogyakarta"
  | "city_surabaya"
  | "city_bali"
  | "branch_all";

export interface Goal {
  readonly id: GoalId;
  readonly reward: number;
  readonly done: (s: GameState) => boolean;
  /** Cities this goal needs; while any is "coming soon" the goal waits. */
  readonly needs?: readonly CityId[];
  /** A game feature this goal needs; while it is "coming soon" the goal waits. */
  readonly feature?: Feature;
}

function anyBranch(s: GameState, pred: (b: BranchState) => boolean): boolean {
  return Object.values(s.branches).some((b) => b !== undefined && pred(b));
}

function owned(s: GameState): number {
  return Object.keys(s.branches).length;
}

function inCity(s: GameState, city: CityId): boolean {
  return Object.keys(s.branches).some((id) => BRANCH_BY_ID[id as keyof typeof BRANCH_BY_ID]?.city === city);
}

export const GOALS: readonly Goal[] = [
  { id: "build_kitchen", reward: 2_000, done: (s) => anyBranch(s, (b) => level(b, "kitchen") >= 1) },
  { id: "build_dining", reward: 2_000, done: (s) => anyBranch(s, (b) => level(b, "dining") >= 1) },
  { id: "hire_chef", reward: 2_000, done: (s) => anyBranch(s, (b) => b.chefs >= 1) },
  { id: "hire_waiter", reward: 3_000, done: (s) => anyBranch(s, (b) => b.waiters >= 1) },
  { id: "serve_25", reward: 10_000, done: (s) => s.customersServed >= 25 },
  // first taste of making the warung your own (design/GAME_DESIGN.md §3)
  // while Design is gated, a first interior level stands in for the first decor item (JUR-024)
  {
    id: "decor_1",
    reward: 20_000,
    done: (s) => anyBranch(s, (b) => (b.look?.decor?.length ?? 0) >= 1 || (!featureReleased("design") && level(b, "interior") >= 1)),
  },
  // was "add a third dish", which lowered income while dish choice averages the bill (P-3, JUR-024)
  { id: "dish_star", reward: 15_000, done: (s) => Object.values(s.menu).some((lvl) => dishStars(lvl ?? 0) >= 1) },
  { id: "tables_4", reward: 25_000, done: (s) => anyBranch(s, (b) => level(b, "dining") >= 4) },
  { id: "tools_3", reward: 60_000, done: (s) => anyBranch(s, (b) => level(b, "tools") >= 3) },
  { id: "lot_2", reward: 120_000, done: (s) => anyBranch(s, (b) => b.lots >= 2) },
  { id: "vip_1", reward: 200_000, done: (s) => anyBranch(s, (b) => b.lots >= 2 && level(b, "vip") >= 1) },
  { id: "serve_500", reward: 400_000, done: (s) => s.customersServed >= 500 },
  { id: "lot_3", reward: 1_000_000, done: (s) => anyBranch(s, (b) => b.lots >= 3) },
  { id: "branch_2", reward: 3_000_000, done: (s) => owned(s) >= 2 },
  { id: "parking_1", reward: 2_000_000, done: (s) => anyBranch(s, (b) => b.lots >= 3 && level(b, "parking") >= 1) },
  { id: "lot_4", reward: 8_000_000, done: (s) => anyBranch(s, (b) => b.lots >= 4) },
  { id: "office_1", reward: 10_000_000, done: (s) => anyBranch(s, (b) => b.lots >= 4 && level(b, "office") >= 1) },
  { id: "city_bandung", reward: 40_000_000, done: (s) => inCity(s, "bandung"), needs: ["bandung"] },
  // Jakarta has 4 locations, so a 6th branch needs Bandung
  { id: "branches_6", reward: 150_000_000, done: (s) => owned(s) >= 6, needs: ["bandung"] },
  { id: "city_yogyakarta", reward: 300_000_000, done: (s) => inCity(s, "yogyakarta"), needs: ["yogyakarta"] },
  { id: "city_surabaya", reward: 2_000_000_000, done: (s) => inCity(s, "surabaya"), needs: ["surabaya"] },
  { id: "city_bali", reward: 10_000_000_000, done: (s) => inCity(s, "bali"), needs: ["bali"] },
  {
    id: "branch_all",
    reward: 100_000_000_000,
    done: (s) => owned(s) >= BRANCHES.length,
    needs: ["bandung", "yogyakarta", "surabaya", "bali"],
  },
];

/** False while a goal needs a city or feature that is still "coming soon" (unless it is already done). */
export function goalAvailable(g: Goal, s: GameState): boolean {
  const ready = (!g.needs || g.needs.every(cityReleased)) && (!g.feature || featureReleased(g.feature));
  return ready || g.done(s);
}

/** The first unclaimed goal the player can work towards; waiting goals are skipped. */
export function nextGoal(s: GameState): Goal | undefined {
  return GOALS.find((g) => !s.claimedGoals.includes(g.id) && goalAvailable(g, s));
}
