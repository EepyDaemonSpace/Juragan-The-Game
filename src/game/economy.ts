/**
 * Economy helpers. Pure functions — easy to unit-test.
 * Spec: blueprint/02_MECHANICS.md §4
 */

export function finalPrice(basePrice: number, tipMultiplier: number, quality: 0 | 0.5 | 1): number {
  return Math.floor(basePrice * (1 + tipMultiplier * quality));
}

export function compositeScore(input: {
  totalRupiahLifetime: number;
  prestigeCount: number;
  highestStreak: number;
}): number {
  return (
    input.totalRupiahLifetime +
    input.prestigeCount * 1_000_000 +
    input.highestStreak * 5_000
  );
}

/**
 * Rolling earnings sample used by the stall HUD rate indicator.
 */
export interface EarningSample {
  readonly amount: number;
  readonly at: number; // epoch ms
}

/**
 * Rupiah-per-minute over the last `windowMs`. Drops samples older than the
 * window so the indicator reflects the current pace, not historical total.
 */
export function rupiahPerMinute(
  samples: readonly EarningSample[],
  now: number,
  windowMs = 60_000,
): number {
  if (samples.length === 0) return 0;
  const cutoff = now - windowMs;
  let total = 0;
  let earliest = now;
  for (const s of samples) {
    if (s.at >= cutoff) {
      total += s.amount;
      if (s.at < earliest) earliest = s.at;
    }
  }
  const spanMs = Math.max(1, now - earliest);
  return (total / spanMs) * 60_000;
}

/**
 * Trim samples older than `windowMs`. Keeps the array bounded for save/perf.
 */
export function trimSamples(
  samples: readonly EarningSample[],
  now: number,
  windowMs = 120_000,
): readonly EarningSample[] {
  const cutoff = now - windowMs;
  return samples.filter((s) => s.at >= cutoff);
}

/**
 * Streak scoring. A serve with quality > 0 extends the streak; a bad serve
 * (quality = 0) or an eviction resets it. Pure — caller holds the counter.
 */
export function nextStreak(current: number, quality: 0 | 0.5 | 1): number {
  return quality > 0 ? current + 1 : 0;
}
