/**
 * T2 phase 1, the day loop (gameplay-loop.md §4, §4.8, §3.1): daily weather from the
 * save's seed, weather as a named modifier, shift-star points at the close, and
 * *Lanjut* opening the next day.
 */
import { describe, expect, it } from "vitest";
import { gameTime, phaseAt } from "@game/tycoon/calendar";
import { branchParams, type BranchState } from "@game/tycoon/economy";
import { addDayStats, branchMods, initialState, openBranch, startDayNow, tickClock, weatherOn, type GameState } from "@game/tycoon/state";
import { useTycoon } from "@state/tycoon-store";
import { FORECAST_ACCURACY, SEASON_WEATHER, WEATHER, dayWeather, type WeatherType } from "@game/tycoon/weather";

const DAY_SEC = 600; // CLOCK.dayLengthSec: 06:00 → 02:00

/** A state on game day `day` at 10:00 (Siang). */
function atDay(s: GameState, day: number): GameState {
  return { ...s, worldMinutes: 360 + (day - 1) * 1440 + 240 };
}

/** The first day (from 1) whose weather at kemang is `w`. */
function firstDayWith(s: GameState, w: WeatherType): number {
  for (let d = 1; d < 400; d++) if (weatherOn(s, "kemang", d).actual === w) return d;
  throw new Error(`no ${w} day`);
}

describe("dayWeather (§4.8)", () => {
  it("gives the same weather and forecast for the same seed, branch and day", () => {
    expect(dayWeather("seed", "kemang", 7, "hujan")).toEqual(dayWeather("seed", "kemang", 7, "hujan"));
  });

  it("rolls only the T2 weathers, with more rain in the rainy season", () => {
    const share = (season: "hujan" | "kemarau"): number => {
      let rain = 0;
      for (let d = 1; d <= 2000; d++) {
        const w = dayWeather("seed", "kemang", d, season).actual;
        expect(Object.keys(SEASON_WEATHER[season])).toContain(w);
        if (w === "hujan_ringan") rain++;
      }
      return rain / 2000;
    };
    expect(share("hujan")).toBeCloseTo(0.4, 1);
    expect(share("kemarau")).toBeCloseTo(0.15, 1);
  });

  it("forecasts right about FORECAST_ACCURACY of the time, and a wrong forecast names another weather", () => {
    let right = 0;
    for (let d = 1; d <= 2000; d++) {
      const w = dayWeather("seed", "kemang", d, "hujan");
      if (w.forecast === w.actual) right++;
    }
    expect(right / 2000).toBeCloseTo(FORECAST_ACCURACY, 1);
  });
});

describe("branchMods (§0.1 C, §4.8)", () => {
  const g = initialState(0);

  it("light rain cuts arrivals by its stated share", () => {
    const rainy = atDay(g, firstDayWith(g, "hujan_ringan"));
    expect(branchMods(rainy, "kemang", 0).arrivals).toBeCloseTo(WEATHER.hujan_ringan.arrivalsMult, 10);
  });

  it("a hot day raises iced-drink demand and leaves arrivals alone", () => {
    const hot = atDay(g, firstDayWith(g, "cerah"));
    const mods = branchMods(hot, "kemang", 0);
    expect(mods.arrivals).toBe(1);
    expect(mods.drinks).toBe(WEATHER.cerah.coldDrinkMult);
  });

  it("the iced-drink weight reaches the dish weights the sim picks from", () => {
    const b: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 1 }, chefs: 1, waiters: 1 };
    const p = branchParams(b, { es_teh: 1, nasi_goreng: 1 }, "kemang", 1, { arrivals: 1, cookSpeed: 1, drinks: 1.5 });
    const plain = branchParams(b, { es_teh: 1, nasi_goreng: 1 }, "kemang");
    // within each guest type iced drinks weigh exactly ×1.5; overall their order share rises
    for (const t of Object.keys(p.typeWeights) as (keyof typeof p.typeWeights)[]) {
      expect((p.typeWeights[t]?.es_teh ?? 0) / (plain.typeWeights[t]?.es_teh ?? 1)).toBeCloseTo(1.5, 10);
      expect((p.typeWeights[t]?.nasi_goreng ?? 0) / (plain.typeWeights[t]?.nasi_goreng ?? 1)).toBeCloseTo(1, 10);
    }
    expect(p.dishWeights.es_teh ?? 0).toBeGreaterThan(plain.dishWeights.es_teh ?? 0);
  });
});

describe("closing the day (§4 shift stars)", () => {
  it("adds stars × guests served × 0.5 Juragan points at 02:00", () => {
    // 100 served, no walk-outs; satisfaction 80 → 3★ (150 points), 0 → 2★ (100 points)
    const happy = tickClock(addDayStats(initialState(0), { served: 100, satisfactionSum: 8_000 }), DAY_SEC);
    const unhappy = tickClock(addDayStats(initialState(0), { served: 100, satisfactionSum: 0 }), DAY_SEC);
    expect(happy.juraganPoints - unhappy.juraganPoints).toBe(50);
  });
});

describe("startDayNow (§3.1 Lanjut)", () => {
  it("opens the next day at 06:00 from the closed window", () => {
    const closed = tickClock(initialState(0), DAY_SEC + 1);
    expect(phaseAt(closed.worldMinutes)).toBe("tutup");

    const open = startDayNow(closed);
    const t = gameTime(open.worldMinutes);
    expect(t.phase).toBe("pagi");
    expect(t.day).toBe(2);
    expect(t.hour).toBe(6);
    expect(open.dayStats.day).toBe(2);
  });

  it("does nothing while the warung is open", () => {
    const g = initialState(0);
    expect(startDayNow(g)).toBe(g);
  });
});

describe("tickBackground while closed (§4.6)", () => {
  it("does not earn for background branches during Tutup or Istirahat", () => {
    let g = { ...initialState(0), money: 50_000_000 };
    const opened = openBranch(g, "monas");
    if (!opened.ok) throw new Error("open monas failed");
    g = {
      ...opened.state,
      branches: {
        kemang: { lots: 1, facilities: { kitchen: 1, dining: 2 }, chefs: 1, waiters: 1 },
        monas: { lots: 1, facilities: { kitchen: 1, dining: 2 }, chefs: 1, waiters: 1 },
      },
      activeBranch: "kemang",
    };
    const closed = tickClock(g, DAY_SEC + 1);
    expect(phaseAt(closed.worldMinutes)).toBe("tutup");
    useTycoon.setState({ game: closed, nightHold: true });
    const moneyBefore = useTycoon.getState().game.money;
    useTycoon.getState().tickBackground(30);
    expect(useTycoon.getState().game.money).toBe(moneyBefore);
    useTycoon.setState({ nightHold: false });
  });
});
