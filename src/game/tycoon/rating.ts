/**
 * Guest patience, reviews and branch rating (design/gdd/gameplay-loop.md §5.5).
 *
 * A seated guest waits for food up to their patience; past it they walk out without
 * paying and leave 1★. A served guest's satisfaction comes from how long they waited
 * and the dish's stars, and becomes a 1–5★ review. A branch's rating is a Bayesian
 * average of its last reviews, and it changes how many guests walk in (§5.2).
 */

/** Tuning (§5.5, §12.6). */
export const GUESTS = {
  /** Seat→food patience in seconds (§5.1: office worker 40, ojek 60; one guest type until §5.1 ships). */
  patienceSec: 45,
  vipPatienceSec: 35,
  /** Each guest's patience varies by ± this share. */
  patienceSpread: 0.15,
  /** Waiting up to this share of patience costs nothing. */
  freeWaitShare: 0.5,
  /** Satisfaction lost per unit of `waitRatio` past `freeWaitShare` (§5.5: 50 × clamp(ratio − 0.5, 0, 1)). */
  waitPenalty: 50,
  /** Satisfaction per dish star above `starPivot` (and lost per star below). */
  starWeight: 8,
  starPivot: 2,
  /** During a rush, a guest with no free seat waits at the door this long, then is turned away (§10.2.1). */
  doorPatienceSec: 12,
  /** Most guests waiting at the door at once. */
  queueMax: 6,
} as const;

export const RATING = {
  /** A new branch reads as this, until reviews outweigh it. */
  prior: 3.5,
  priorWeight: 10,
  /** Reviews kept per branch. */
  window: 50,
  /** Arrivals change by this much per star above or below 3 (1★ ×0.5, 3★ ×1, 5★ ×1.5). */
  arrivalSlope: 0.25,
} as const;

/**
 * Satisfaction 0–100 of a guest who waited `waitSec` against `patienceSec`, for a dish with
 * `dishStars`, at a price that adds `priceDelta` (§5.4 tiers: Murah +5, Mahal −5).
 */
export function guestSatisfaction(waitSec: number, patienceSec: number, dishStars: number, priceDelta = 0): number {
  const ratio = patienceSec > 0 ? waitSec / patienceSec : 1;
  const waitLoss = GUESTS.waitPenalty * Math.min(1, Math.max(0, ratio - GUESTS.freeWaitShare));
  const quality = GUESTS.starWeight * (dishStars - GUESTS.starPivot);
  return Math.min(100, Math.max(0, 100 - waitLoss + quality + priceDelta));
}

/** 1–5★ from satisfaction. */
export function reviewStars(satisfaction: number): number {
  return 1 + Math.round((4 * Math.min(100, Math.max(0, satisfaction))) / 100);
}

/** Bayesian average: a few reviews move a new branch only a little from the prior. */
export function branchRating(reviews: readonly number[] | undefined): number {
  const r = reviews ?? [];
  const sum = r.reduce((a, b) => a + b, 0);
  return (RATING.prior * RATING.priorWeight + sum) / (RATING.priorWeight + r.length);
}

/** Arrivals multiplier from rating (§5.2 `ratingFactor`). */
export function ratingFactor(rating: number): number {
  return 1 + RATING.arrivalSlope * (rating - 3);
}

/** Appends reviews and keeps the newest `RATING.window`. */
export function addReviews(reviews: readonly number[] | undefined, more: readonly number[]): number[] {
  return [...(reviews ?? []), ...more].slice(-RATING.window);
}
