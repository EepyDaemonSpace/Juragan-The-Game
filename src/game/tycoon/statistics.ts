/**
 * Statistics tracking and update functions.
 * These pure functions update GameStatistics based on game events.
 */

import type { DishId } from "./data";
import type { GameState, GameStatistics } from "./state";
import { dishStars } from "./progression";

/**
 * Record a tip collected.
 */
export function recordTip(s: GameState, tipAmount: number): GameState {
  return {
    ...s,
    stats: {
      ...s.stats,
      tipsCollected: s.stats.tipsCollected + tipAmount,
    },
  };
}

/**
 * Record a dish sale (for best seller tracking).
 */
export function recordDishSale(s: GameState, dishId: DishId): GameState {
  const currentCount = s.stats.dishSales[dishId] ?? 0;
  const newCount = currentCount + 1;
  const dishSales = { ...s.stats.dishSales, [dishId]: newCount };

  // Update best seller
  let bestSeller = s.stats.bestSeller;
  if (!bestSeller || newCount > bestSeller.count) {
    bestSeller = { dish: dishId, count: newCount };
  }

  return {
    ...s,
    stats: {
      ...s.stats,
      dishSales,
      bestSeller,
    },
  };
}

/**
 * Record an order completion time.
 */
export function recordOrderTime(s: GameState, orderTimeSec: number): GameState {
  const fastest = s.stats.fastestOrderSec;
  if (fastest === null || orderTimeSec < fastest) {
    return {
      ...s,
      stats: { ...s.stats, fastestOrderSec: orderTimeSec },
    };
  }
  return s;
}

/**
 * Record an order placed during a specific hour (0-23).
 */
export function recordOrderByHour(s: GameState, hour: number): GameState {
  const ordersByHour = [...s.stats.ordersByHour];
  ordersByHour[hour] = (ordersByHour[hour] ?? 0) + 1;
  return {
    ...s,
    stats: { ...s.stats, ordersByHour },
  };
}

/**
 * Update play time (call periodically, e.g., every minute or on save).
 */
export function updatePlayTime(s: GameState, deltaSeconds: number): GameState {
  return {
    ...s,
    stats: {
      ...s.stats,
      playTimeSeconds: s.stats.playTimeSeconds + deltaSeconds,
    },
  };
}

/**
 * Recount dishes mastered (call when menu changes).
 */
export function recountMasteredDishes(s: GameState): GameState {
  const dishesMastered = Object.values(s.menu).filter((lvl) => dishStars(lvl) >= 5).length;
  return {
    ...s,
    stats: { ...s.stats, dishesMastered },
  };
}

/**
 * Get busiest hour (0-23) based on order counts.
 */
export function busiestHour(stats: GameStatistics): number {
  let maxHour = 0;
  let maxCount = stats.ordersByHour[0] ?? 0;
  for (let h = 1; h < 24; h++) {
    const count = stats.ordersByHour[h] ?? 0;
    if (count > maxCount) {
      maxCount = count;
      maxHour = h;
    }
  }
  return maxHour;
}

/**
 * Get total branches opened (count of owned branches).
 */
export function branchesOpened(s: GameState): number {
  return Object.keys(s.branches).length;
}
