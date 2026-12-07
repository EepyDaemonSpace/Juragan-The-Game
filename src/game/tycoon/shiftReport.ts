/**
 * Shift report and shift stars (gameplay-loop.md §4, lines 888-896).
 * The shift report summarizes a day's performance and awards 1-3 stars based on
 * walkout rate and guest satisfaction.
 */

/** Shift stars tuning (§4). */
export const SHIFT_STARS = {
  /** Max walkout rate for the bonus star (0-1). */
  walkoutThreshold: 0.08,
  /** Min average satisfaction for the bonus star (0-100). */
  satisfactionThreshold: 75,
  /** Reputation points per star per guest served (§8.2). */
  repPointsPerStarPerGuest: 0.5,
} as const;

/**
 * Calculates shift stars for a day (§4 line 888-891).
 * Formula: 1 + [walkOutRate ≤ 0.08] + [avgSatisfaction ≥ 75]
 * Range: 1-3 stars for days with guests; 0 stars for days with no guests.
 */
export function calculateShiftStars(served: number, walkouts: number, avgSatisfaction: number): 0 | 1 | 2 | 3 {
  // A day with no guests gets 0 stars (§4 line 890)
  if (served === 0 && walkouts === 0) return 0;

  // Start with 1 star
  let stars = 1;

  // Walkout rate = walkouts / (served + walkouts)
  const total = served + walkouts;
  const walkoutRate = total > 0 ? walkouts / total : 0;

  // +1 star if walkout rate ≤ 8%
  if (walkoutRate <= SHIFT_STARS.walkoutThreshold) stars++;

  // +1 star if average satisfaction ≥ 75
  if (avgSatisfaction >= SHIFT_STARS.satisfactionThreshold) stars++;

  return stars as 1 | 2 | 3;
}

/**
 * Reputation points earned from shift stars (§4 line 893-896).
 * Formula: shiftStars × dayServed × 0.5
 */
export function shiftStarsRepPoints(shiftStars: number, served: number): number {
  return Math.round(shiftStars * served * SHIFT_STARS.repPointsPerStarPerGuest);
}

/**
 * Data for the shift report (§4 lines 863-869).
 * Shown at day close (02:00) with the day's performance summary.
 */
export interface ShiftReport {
  /** Guests who paid for food. */
  readonly served: number;
  /** Guests who left without being served. */
  readonly walkouts: number;
  /** Average guest satisfaction (0-100). */
  readonly avgSatisfaction: number;
  /** Average wait time in seconds. */
  readonly avgWaitSec: number;
  /** Shift grade: 1-3 stars (0 for no guests). */
  readonly stars: 0 | 1 | 2 | 3;
  /** Reputation points earned from shift stars. */
  readonly repPoints: number;
  /** Walkout rate (0-1) for display. */
  readonly walkoutRate: number;
}

/**
 * Creates a shift report from a day's counters.
 */
export function createShiftReport(
  served: number,
  walkouts: number,
  avgSatisfaction: number,
  avgWaitSec: number,
): ShiftReport {
  const stars = calculateShiftStars(served, walkouts, avgSatisfaction);
  const repPoints = shiftStarsRepPoints(stars, served);
  const total = served + walkouts;
  const walkoutRate = total > 0 ? walkouts / total : 0;

  return {
    served,
    walkouts,
    avgSatisfaction,
    avgWaitSec,
    stars,
    repPoints,
    walkoutRate,
  };
}

/**
 * Creates a shift report directly from DayStats (for integration with game state).
 */
export function createShiftReportFromDayStats(stats: { served: number; walkouts: number; satisfactionSum: number; waitTimeSum: number }): ShiftReport {
  const avgSatisfaction = stats.served > 0 ? stats.satisfactionSum / stats.served : 0;
  const avgWaitSec = stats.served > 0 ? stats.waitTimeSum / stats.served : 0;
  return createShiftReport(stats.served, stats.walkouts, avgSatisfaction, avgWaitSec);
}
