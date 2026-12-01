import { describe, expect, test } from "vitest";
import {
  finalPrice,
  compositeScore,
  nextStreak,
  rupiahPerMinute,
  trimSamples,
  type EarningSample,
} from "../../src/game/economy";

describe("finalPrice", () => {
  test("perfect serve applies full tip multiplier", () => {
    expect(finalPrice(10_000, 1.0, 1)).toBe(20_000);
  });

  test("okay serve applies half tip", () => {
    expect(finalPrice(10_000, 1.0, 0.5)).toBe(15_000);
  });

  test("bad serve applies no tip", () => {
    expect(finalPrice(10_000, 1.0, 0)).toBe(10_000);
  });
});

describe("compositeScore", () => {
  test("baseline rupiah-only", () => {
    expect(
      compositeScore({ totalRupiahLifetime: 1_234_000, prestigeCount: 0, highestStreak: 0 }),
    ).toBe(1_234_000);
  });

  test("prestige heavily outweighs streak", () => {
    const s1 = compositeScore({ totalRupiahLifetime: 0, prestigeCount: 1, highestStreak: 0 });
    const s2 = compositeScore({ totalRupiahLifetime: 0, prestigeCount: 0, highestStreak: 100 });
    expect(s1).toBeGreaterThan(s2);
  });
});

describe("nextStreak", () => {
  test("extends streak on quality > 0", () => {
    expect(nextStreak(3, 1)).toBe(4);
    expect(nextStreak(3, 0.5)).toBe(4);
  });

  test("resets streak on bad serve", () => {
    expect(nextStreak(7, 0)).toBe(0);
  });
});

describe("rupiahPerMinute", () => {
  test("empty samples → 0", () => {
    expect(rupiahPerMinute([], 1_000)).toBe(0);
  });

  test("one sample 60s ago at 10k → 10k/minute", () => {
    const now = 60_000;
    const samples: EarningSample[] = [{ amount: 10_000, at: 0 }];
    expect(rupiahPerMinute(samples, now, 60_000)).toBe(10_000);
  });

  test("samples outside the window are dropped", () => {
    const now = 120_000;
    const samples: EarningSample[] = [
      { amount: 999_999, at: 0 }, // outside 60s window
      { amount: 5_000, at: 90_000 },
    ];
    const rate = rupiahPerMinute(samples, now, 60_000);
    expect(rate).toBeGreaterThan(0);
    expect(rate).toBeLessThan(999_999);
  });
});

describe("trimSamples", () => {
  test("keeps samples inside window, drops older", () => {
    const now = 70_000;
    const samples: EarningSample[] = [
      { amount: 1, at: 0 },       // out (cutoff = 10_000)
      { amount: 2, at: 30_000 },  // in
      { amount: 3, at: 50_000 },  // in
    ];
    const kept = trimSamples(samples, now, 60_000);
    expect(kept.length).toBe(2);
  });
});
