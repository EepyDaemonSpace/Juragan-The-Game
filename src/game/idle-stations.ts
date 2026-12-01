/**
 * Idle restaurant tycoon station math. Pure functions.
 *
 * Each dish is a stand-alone "business" (station):
 *  - tap the card to start one cycle
 *  - a cycle fills a progress bar over cycleTimeMs
 *  - on completion, earn revenuePerCycle and reset
 *  - with manager owned, auto-restart on completion
 *  - upgrade = level++, cost scales 1.6× per level, revenue scales linearly
 *    with milestone 2× multipliers at every 10 levels
 */

import { DISHES, type DishId } from "@data/dishes";

export interface StationDef {
  readonly dishId: DishId;
  readonly displayName: string;
  readonly cycleTimeMs: number;
  readonly baseRevenue: number;
  readonly baseUpgradeCost: number;
  readonly managerCost: number;
}

export const STATIONS: readonly StationDef[] = [
  {
    dishId: "nasi_goreng",
    displayName: DISHES.nasi_goreng.displayName,
    cycleTimeMs: 3000,
    baseRevenue: 15_000,
    baseUpgradeCost: 500,
    managerCost: 50_000,
  },
  {
    dishId: "mie_goreng",
    displayName: DISHES.mie_goreng.displayName,
    cycleTimeMs: 3200,
    baseRevenue: 15_000,
    baseUpgradeCost: 500,
    managerCost: 50_000,
  },
  {
    dishId: "es_teh",
    displayName: DISHES.es_teh.displayName,
    cycleTimeMs: 1500,
    baseRevenue: 5_000,
    baseUpgradeCost: 250,
    managerCost: 20_000,
  },
  {
    dishId: "kopi_tubruk",
    displayName: DISHES.kopi_tubruk.displayName,
    cycleTimeMs: 2000,
    baseRevenue: 7_000,
    baseUpgradeCost: 300,
    managerCost: 30_000,
  },
];

export const STATION_BY_ID: Readonly<Record<DishId, StationDef>> = Object.fromEntries(
  STATIONS.map((s) => [s.dishId, s]),
) as Record<DishId, StationDef>;

/** Revenue per cycle at a given level. Linear + milestone-10 2× multipliers. */
export function revenuePerCycle(def: StationDef, level: number): number {
  if (level <= 0) return 0;
  const linear = def.baseRevenue * (1 + 0.25 * (level - 1));
  const milestones = Math.floor(level / 10);
  const mult = Math.pow(2, milestones);
  return Math.floor(linear * mult);
}

/** Upgrade cost to go from `level` → `level + 1`. */
export function upgradeCost(def: StationDef, level: number): number {
  return Math.floor(def.baseUpgradeCost * Math.pow(1.6, level));
}

/** Cycle time at a level. Light speed-up every 25 levels so very late game
 *  prints faster. Capped at 40% of base. */
export function cycleTimeMs(def: StationDef, level: number): number {
  const speedTier = Math.floor(level / 25);
  const mult = Math.max(0.4, 1 - speedTier * 0.15);
  return Math.floor(def.cycleTimeMs * mult);
}

/** Rupiah per minute this station produces at a given level and manager state. */
export function stationRatePerMinute(
  def: StationDef,
  level: number,
  hasManager: boolean,
): number {
  if (level <= 0 || !hasManager) return 0;
  const rev = revenuePerCycle(def, level);
  const ct = cycleTimeMs(def, level);
  if (ct <= 0) return 0;
  return (rev * 60_000) / ct;
}
