/**
 * Guided goals. The first unclaimed goal is shown as the player's next step,
 * which walks a new player from an empty plot to a nationwide chain.
 * Titles live in the i18n strings, keyed by goal id.
 */

import { BRANCHES, BRANCH_BY_ID, type CityId } from "./data";
import { level, type BranchState } from "./economy";
import type { GameState } from "./state";

export type GoalId =
  | "build_kitchen"
  | "build_dining"
  | "hire_chef"
  | "hire_waiter"
  | "serve_25"
  | "menu_3"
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
  { id: "menu_3", reward: 15_000, done: (s) => Object.values(s.menu).filter((v) => (v ?? 0) > 0).length >= 3 },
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
  { id: "city_bandung", reward: 40_000_000, done: (s) => inCity(s, "bandung") },
  { id: "branches_6", reward: 150_000_000, done: (s) => owned(s) >= 6 },
  { id: "city_yogyakarta", reward: 300_000_000, done: (s) => inCity(s, "yogyakarta") },
  { id: "city_surabaya", reward: 2_000_000_000, done: (s) => inCity(s, "surabaya") },
  { id: "city_bali", reward: 10_000_000_000, done: (s) => inCity(s, "bali") },
  { id: "branch_all", reward: 100_000_000_000, done: (s) => owned(s) >= BRANCHES.length },
];

export function nextGoal(s: GameState): Goal | undefined {
  return GOALS.find((g) => !s.claimedGoals.includes(g.id));
}
