import { describe, expect, it } from "vitest";
import { DISH_BY_ID } from "../../src/game/tycoon/data";
import { dishPrice } from "../../src/game/tycoon/economy";
import {
  DAILY_FLOOR,
  DAILY_MINUTES,
  STAR_MULT,
  TIP_MAX,
  TIP_MIN_GAP_SEC,
  dailyGift,
  dailyStatus,
  dayKey,
  dishStars,
  nextStarLevel,
  profitPoints,
  repLevel,
  repProgress,
  repThreshold,
  rollTip,
} from "../../src/game/tycoon/progression";
import { claimDaily, earn, initialState, reputationUp } from "../../src/game/tycoon/state";
import { parseState } from "../../src/game/tycoon/save";

const day = (iso: string) => new Date(`${iso}T10:00:00`).getTime();

describe("dish stars", () => {
  it("earns a star at levels 5, 10, 15, 20 and 25", () => {
    expect([1, 4, 5, 9, 10, 25].map(dishStars)).toEqual([0, 0, 1, 1, 2, 5]);
    expect(nextStarLevel(3)).toBe(5);
    expect(nextStarLevel(10)).toBe(15);
    expect(nextStarLevel(25)).toBeNull();
  });

  it("each star multiplies the dish price", () => {
    const d = DISH_BY_ID.nasi_goreng;
    const linear = (lvl: number) => d.basePrice * (1 + 0.15 * (lvl - 1));
    expect(dishPrice(d, 4)).toBe(Math.round(linear(4)));
    expect(dishPrice(d, 5)).toBe(Math.round(linear(5) * STAR_MULT));
    expect(dishPrice(d, 10)).toBe(Math.round(linear(10) * STAR_MULT * STAR_MULT));
  });
});

describe("Juragan level (GDD §8.2, T1d)", () => {
  it("levels rise with Juragan points and never skip a threshold", () => {
    expect(repLevel(0)).toBe(1);
    expect(repLevel(repThreshold(2) - 1)).toBe(1);
    expect(repLevel(repThreshold(2))).toBe(2);
    expect(repLevel(repThreshold(7))).toBe(7);
    expect(repProgress(repThreshold(3))).toBe(0);
  });

  it("1 point per Rp1,000 of net profit; a loss takes nothing away", () => {
    expect(profitPoints(450_000)).toBe(450);
    expect(profitPoints(-200_000)).toBe(0);
  });

  it("celebrates each level once, one at a time, with no cash gift", () => {
    let s = { ...initialState(0), juraganPoints: repThreshold(4) };
    const levels: number[] = [];
    for (let up = reputationUp(s); up; up = reputationUp(s)) {
      levels.push(up.level);
      expect(up.state.money).toBe(s.money);
      s = up.state;
    }
    expect(levels).toEqual([2, 3, 4]);
    expect(reputationUp(s)).toBeNull();
  });

  it("gross sales alone no longer raise the level", () => {
    expect(reputationUp(earn(initialState(0), 100_000_000, 0))).toBeNull();
  });

  it("old saves convert lifetime earnings at 1 point per Rp1,000 and never lose a level", () => {
    const loaded = parseState({ lifetimeEarned: repThreshold(6) * 1_000, money: 100 }, 0);
    expect(loaded.juraganPoints).toBeCloseTo(repThreshold(6));
    expect(loaded.repClaimed).toBe(6);
    expect(reputationUp(loaded)).toBeNull();
    // a save just under the line by rounding keeps the level it already celebrated
    const edge = parseState({ lifetimeEarned: repThreshold(6) * 1_000 - 1, repClaimed: 6, money: 100 }, 0);
    expect(repLevel(edge.juraganPoints)).toBe(6);
  });
});

describe("daily gift", () => {
  it("is claimable once per calendar day and advances the cycle", () => {
    const s0 = initialState(0);
    const r1 = claimDaily(s0, day("2026-12-01"));
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.daily).toEqual({ day: 1, last: "2026-12-01" });
    expect(claimDaily(r1.state, day("2026-12-01")).ok).toBe(false);
    const r2 = claimDaily(r1.state, day("2026-12-02"));
    expect(r2.ok && r2.state.daily.day).toBe(2);
  });

  it("forgives one missed day, restarts the week after a longer gap", () => {
    const d = { day: 3, last: "2026-12-01" };
    expect(dailyStatus(d, day("2026-12-03"))).toEqual({ available: true, day: 3 });
    expect(dailyStatus(d, day("2026-12-04"))).toEqual({ available: true, day: 0 });
    // a clock set backwards just isn't claimable yet
    expect(dailyStatus(d, day("2026-11-30")).available).toBe(false);
  });

  it("is worth minutes of income, with a floor, and wraps after day 7", () => {
    expect(dailyGift(0, 0)).toBe(DAILY_FLOOR);
    expect(dailyGift(6, 10_000)).toBe(10_000 * (DAILY_MINUTES[6] ?? 0));
    expect(dailyGift(7, 10_000)).toBe(dailyGift(0, 10_000));
    expect(dayKey(day("2026-12-05"))).toBe("2026-12-05");
  });
});

describe("tips", () => {
  it("respect the minimum gap and the on-screen cap", () => {
    expect(rollTip(0, false, TIP_MIN_GAP_SEC - 1, 0)).toBe(false);
    expect(rollTip(0, false, TIP_MIN_GAP_SEC, TIP_MAX)).toBe(false);
    expect(rollTip(0, false, TIP_MIN_GAP_SEC, 0)).toBe(true);
    // VIP guests tip more often
    expect(rollTip(0.1, false, 99, 0)).toBe(false);
    expect(rollTip(0.1, true, 99, 0)).toBe(true);
  });
});
