import { describe, expect, it } from "vitest";
import { DISH_BY_ID } from "../../src/game/tycoon/data";
import { DISH_LEVEL_PRICE, dishPrice } from "../../src/game/tycoon/economy";
import {
  ERA_LEVELS,
  REP_MAX,
  REWARDS,
  STAR_MULT,
  TIP_MAX,
  TIP_MIN_GAP_SEC,
  currentWeek,
  dailyPoints,
  weekGifts,
  eraFor,
  tipRoom,
  dailyStatus,
  dayKey,
  dishStars,
  nextStarLevel,
  levelPerks,
  pointsToNext,
  profitPoints,
  repLevel,
  repProgress,
  repThreshold,
  rollTip,
} from "../../src/game/tycoon/progression";
import { claimDaily, earn, initialState, reputationUp, type GameState } from "../../src/game/tycoon/state";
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
    const linear = (lvl: number) => d.basePrice * (1 + DISH_LEVEL_PRICE * (lvl - 1));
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

describe("daily gift (GDD §7.7; the week follows the calendar)", () => {
  const claim = (g: GameState, iso: string) => {
    const r = claimDaily(g, day(iso));
    if (!r.ok) throw new Error(`no gift on ${iso}`);
    return { state: r.state, cash: r.state.money - g.money };
  };

  it("is claimable once per calendar day", () => {
    const d1 = claim(initialState(0), "2026-12-01");
    expect(d1.state.daily).toEqual({ start: "2026-12-01", last: "2026-12-01", week: weekGifts(1), claimed: [0] });
    expect(claimDaily(d1.state, day("2026-12-01")).ok).toBe(false);
    expect(claim(d1.state, "2026-12-02").state.daily.claimed).toEqual([0, 1]);
  });

  it("a skipped day is gone: day 1, skip day 2, come back on day 3 and get day 3", () => {
    const d1 = claim(initialState(0), "2026-12-01");
    const d3 = claim(d1.state, "2026-12-03");
    expect(d3.cash).toBe(weekGifts(1)[2]);
    expect(d3.state.daily.claimed).toEqual([0, 2]);
    expect(dailyStatus(d3.state.daily, day("2026-12-03"))).toMatchObject({ available: false, day: 2 });
  });

  it("a new week starts 7 days after the last one began, or after a long absence", () => {
    const d1 = claim(initialState(0), "2026-12-01");
    expect(dailyStatus(d1.state.daily, day("2026-12-07"))).toMatchObject({ day: 6, newWeek: false });
    expect(dailyStatus(d1.state.daily, day("2026-12-08"))).toMatchObject({ day: 0, newWeek: true });
    expect(claim(d1.state, "2026-12-30").state.daily).toMatchObject({ start: "2026-12-30", claimed: [0] });
    // a clock set backwards just isn't claimable yet
    expect(dailyStatus(d1.state.daily, day("2026-11-30")).available).toBe(false);
  });

  it("a week's amounts are fixed numbers, never a share of income", () => {
    expect(weekGifts(1)).toEqual([20_000, 38_000, 57_000, 77_000, 97_000, 115_000, 190_000]);
    expect(weekGifts(2)).toEqual(weekGifts(1).map((g) => g * (REWARDS.dailyEraMult[1] ?? 0)));
    expect(dayKey(day("2026-12-05"))).toBe("2026-12-05");
  });

  it("pays exactly what the calendar showed, even if the warung levels up mid-week", () => {
    const shown = currentWeek(initialState(0).daily, 1, day("2026-12-01"));
    const d1 = claim(initialState(0), "2026-12-01");
    expect(d1.cash).toBe(shown[0]);
    // now well into era 2: tomorrow still pays day 2 of the locked week
    const d2 = claim({ ...d1.state, juraganPoints: repThreshold(9) }, "2026-12-02");
    expect(d2.cash).toBe(shown[1]);
  });

  it("a new week uses the era reached", () => {
    const d1 = claim(initialState(0), "2026-12-01");
    const next = claim({ ...d1.state, juraganPoints: repThreshold(9) }, "2026-12-08");
    expect(next.state.daily.week).toEqual(weekGifts(2));
  });

  it("day 7 adds Juragan points on top of its cash", () => {
    const d1 = claim(initialState(0), "2026-12-01");
    const d7 = claim(d1.state, "2026-12-07");
    expect(d7.cash).toBe(weekGifts(1)[6]);
    expect(d7.state.juraganPoints - d1.state.juraganPoints).toBe(REWARDS.dailyPoints7);
    expect(dailyPoints(0)).toBe(0);
  });

  it("survives a save and load; an old save's claim count becomes a calendar week", () => {
    const d1 = claim(initialState(0), "2026-12-01");
    expect(parseState(JSON.parse(JSON.stringify(d1.state)), 0).daily).toEqual(d1.state.daily);
    const old = parseState({ daily: { day: 3, last: "2026-12-05" } }, 0).daily;
    expect(old).toEqual({ start: "2026-12-03", last: "2026-12-05", week: null, claimed: [0, 1, 2] });
  });
});

describe("tips", () => {
  it("respect the minimum gap and the on-screen cap", () => {
    expect(rollTip(0, false, TIP_MIN_GAP_SEC - 1, 0)).toBe(false);
    expect(rollTip(0, false, TIP_MIN_GAP_SEC, TIP_MAX)).toBe(false);
    expect(rollTip(0, false, TIP_MIN_GAP_SEC, 0)).toBe(true);
    // VIP guests tip more often
    expect(rollTip(0.07, false, 99, 0)).toBe(false);
    expect(rollTip(0.07, true, 99, 0)).toBe(true);
  });
});

describe("rewards budget (GDD §7.7, T1e)", () => {
  it("eras follow the Juragan level, branches and cities", () => {
    expect(eraFor(1, 1, 1)).toBe(1);
    expect(eraFor(7, 1, 1)).toBe(2);
    expect(eraFor(7, 2, 1)).toBe(3);
    expect(eraFor(9, 3, 2)).toBe(4);
    expect(eraFor(20, 1, 1)).toBe(5);
  });

  it("tips stop for the day once they reach 5% of the day's sales", () => {
    expect(tipRoom(100_000, 4_999)).toBe(true);
    expect(tipRoom(100_000, 5_000)).toBe(false);
    expect(tipRoom(0, 0)).toBe(false);
  });
});

describe("the level panel's numbers (GDD §8.2.1)", () => {
  it("says how many points are left to the next level, and none at the cap", () => {
    expect(pointsToNext(0)).toBe(repThreshold(2));
    const pts = repThreshold(3) + 10;
    expect(pointsToNext(pts)).toBeCloseTo(repThreshold(4) - pts);
    expect(pointsToNext(repThreshold(REP_MAX) + 1e9)).toBe(0);
  });

  it("lists each title change and both era levels once, in level order", () => {
    const perks = levelPerks();
    expect(perks.filter((p) => p.kind === "title").map((p) => p.level)).toEqual([4, 7, 10, 13, 16, 19, 22]);
    expect(perks.filter((p) => p.kind === "era").map((p) => p.level)).toEqual([ERA_LEVELS[2], ERA_LEVELS[5]]);
    expect(perks.map((p) => p.level)).toEqual([...perks.map((p) => p.level)].sort((a, b) => a - b));
  });

  it("moves rewards up an era at exactly the listed levels", () => {
    expect(eraFor(ERA_LEVELS[2] - 1, 1, 1)).toBe(1);
    expect(eraFor(ERA_LEVELS[2], 1, 1)).toBe(2);
    expect(eraFor(ERA_LEVELS[5], 1, 1)).toBe(5);
  });
});
