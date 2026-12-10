/**
 * Unit tests for weather system (weather.ts, GDD §4.8 T2 MVP).
 */
import { describe, expect, it } from "vitest";
import { seatCounts } from "@game/tycoon/economy";
import { seatsFor } from "@game/tycoon/layout";
import { buyFacility, initialState, weatherMods, weatherOn } from "@game/tycoon/state";
import {
  WEATHER,
  generateForecast,
  rollWeather,
  calculateWeatherModifiers,
  suggestCounters,
  isSevereWeather,
  T2_WEATHER_TYPES,
} from "@game/tycoon/weather";

describe("WEATHER definitions (§4.8)", () => {
  it("has all 7 weather types", () => {
    const ids = Object.keys(WEATHER);
    expect(ids).toHaveLength(7);
    expect(ids).toContain("cerah");
    expect(ids).toContain("berawan");
    expect(ids).toContain("hujan_ringan");
    expect(ids).toContain("hujan_deras");
    expect(ids).toContain("badai");
    expect(ids).toContain("gelombang_panas");
    expect(ids).toContain("banjir");
  });

  it("every weather type has required fields", () => {
    for (const weather of Object.values(WEATHER)) {
      expect(weather.id).toBeDefined();
      expect(weather.name).toBeTruthy();
      expect(weather.arrivalsMult).toBeGreaterThanOrEqual(0);
      expect(weather.coldDrinkMult).toBeGreaterThanOrEqual(0);
      expect(weather.takeawayMult).toBeGreaterThanOrEqual(0);
      expect(weather.deliverySlipChance).toBeGreaterThanOrEqual(0);
      expect(weather.deliverySlipChance).toBeLessThanOrEqual(1);
      expect(weather.spoilageMult).toBeGreaterThanOrEqual(0);
      expect(typeof weather.terraceAvailable).toBe("boolean");
      expect(typeof weather.powerCutRisk).toBe("boolean");
      expect(weather.frequency).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("Weather modifiers", () => {
  it("cerah increases cold drinks", () => {
    const modifiers = calculateWeatherModifiers("cerah");
    expect(modifiers.coldDrinks).toBe(1.5);
    expect(modifiers.terraceUsable).toBe(true);
  });

  it("hujan_ringan reduces walk-ins and terrace", () => {
    const modifiers = calculateWeatherModifiers("hujan_ringan");
    expect(modifiers.arrivals).toBe(0.85);
    expect(modifiers.takeaway).toBe(1.2);
    expect(modifiers.terraceUsable).toBe(false);
  });

  it("hujan_ringan with awning keeps terrace usable", () => {
    const modifiers = calculateWeatherModifiers("hujan_ringan", { awning: true });
    expect(modifiers.terraceUsable).toBe(true);
  });

  it("hujan_deras severely reduces arrivals", () => {
    const modifiers = calculateWeatherModifiers("hujan_deras");
    expect(modifiers.arrivals).toBe(0.65);
    expect(modifiers.takeaway).toBe(1.3);
  });

  it("badai has power cut risk and delivery slip", () => {
    const modifiers = calculateWeatherModifiers("badai");
    expect(modifiers.powerCutRisk).toBe(true);
    expect(modifiers.deliverySlipChance).toBe(0.25);
  });

  it("gelombang_panas increases cold drinks ×2 and spoilage", () => {
    const modifiers = calculateWeatherModifiers("gelombang_panas");
    expect(modifiers.coldDrinks).toBe(2.0);
    expect(modifiers.spoilage).toBe(1.3);
  });

  it("berawan is neutral", () => {
    const modifiers = calculateWeatherModifiers("berawan");
    expect(modifiers.arrivals).toBe(1.0);
    expect(modifiers.coldDrinks).toBe(1.0);
    expect(modifiers.takeaway).toBe(1.0);
    expect(modifiers.terraceUsable).toBe(true);
  });
});

describe("suggestCounters (§4.8 responses)", () => {
  it("hujan_ringan suggests awning", () => {
    const counters = { awning: false, drainage: false, backupPower: false, coldStorage: false, indoorSeating: false };
    const suggestions = suggestCounters("hujan_ringan", counters);
    expect(suggestions).toContain("awning");
  });

  it("hujan_ringan with awning and indoor seating has no suggestions", () => {
    const counters = { awning: true, drainage: false, backupPower: false, coldStorage: false, indoorSeating: true };
    const suggestions = suggestCounters("hujan_ringan", counters);
    expect(suggestions).toHaveLength(0);
  });

  it("hujan_deras suggests indoor seating", () => {
    const counters = { awning: false, drainage: false, backupPower: false, coldStorage: false, indoorSeating: false };
    const suggestions = suggestCounters("hujan_deras", counters);
    expect(suggestions).toContain("indoor_seating");
  });

  it("badai suggests backup power", () => {
    const counters = { awning: false, drainage: false, backupPower: false, coldStorage: false, indoorSeating: false };
    const suggestions = suggestCounters("badai", counters);
    expect(suggestions).toContain("backup_power");
  });

  it("gelombang_panas suggests cold storage", () => {
    const counters = { awning: false, drainage: false, backupPower: false, coldStorage: false, indoorSeating: false };
    const suggestions = suggestCounters("gelombang_panas", counters);
    expect(suggestions).toContain("cold_storage");
  });
});

describe("isSevereWeather (§4.8 acceptance)", () => {
  it("severe weather returns true", () => {
    expect(isSevereWeather("hujan_deras")).toBe(true);
    expect(isSevereWeather("badai")).toBe(true);
    expect(isSevereWeather("banjir")).toBe(true);
    expect(isSevereWeather("gelombang_panas")).toBe(true);
  });

  it("non-severe weather returns false", () => {
    expect(isSevereWeather("cerah")).toBe(false);
    expect(isSevereWeather("berawan")).toBe(false);
    expect(isSevereWeather("hujan_ringan")).toBe(false);
  });
});

describe("T2_WEATHER_TYPES", () => {
  it("contains only cerah and hujan_ringan", () => {
    expect(T2_WEATHER_TYPES).toEqual(["cerah", "hujan_ringan"]);
  });
});

describe("generateForecast (§4.1, §4.8)", () => {
  it("correctly forecasts with FORECAST_ACCURACY", () => {
    // Test with known random values
    // random < 0.85 → accurate
    const accurateForecast = generateForecast("hujan_deras", 0.5, 0);
    expect(accurateForecast.predicted).toBe("hujan_deras");
    expect(accurateForecast.accurate).toBe(true);

    // random >= 0.85 → inaccurate
    const inaccurateForecast = generateForecast("cerah", 0.9, 0.5);
    expect(inaccurateForecast.accurate).toBe(false);
    expect(inaccurateForecast.predicted).not.toBe("cerah");
  });

  it("a wrong forecast can predict clear or cloudy weather", () => {
    // The accuracy roll and the weather roll are independent: a low weather roll lands on cerah
    expect(generateForecast("berawan", 0.9, 0.1).predicted).toBe("cerah");
  });

  it("a wrong forecast never names the actual weather", () => {
    for (const roll of [0, 0.25, 0.5, 0.75, 0.99]) {
      expect(generateForecast("hujan_ringan", 0.86, roll).predicted).not.toBe("hujan_ringan");
    }
  });

  it("actual weather is always correct", () => {
    const forecast = generateForecast("hujan_deras", 0.5, 0);
    expect(forecast.actual).toBe("hujan_deras");
  });
});

describe("rollWeather (§4.8 frequency)", () => {
  it("rolls based on frequency weights", () => {
    // Test multiple times to verify distribution
    const results: Record<string, number> = {};

    for (let i = 0; i < 100; i++) {
      const weather = rollWeather(Math.random());
      results[weather] = (results[weather] || 0) + 1;
    }

    // All weather types should appear
    expect(results.cerah).toBeGreaterThan(0);
    expect(results.berawan).toBeGreaterThan(0);
    expect(results.hujan_ringan).toBeGreaterThan(0);
  });
});

describe("Weather modifier integration", () => {
  it("weather affects arrivals multiplier", () => {
    const modifiers = {
      cerah: calculateWeatherModifiers("cerah"),
      berawan: calculateWeatherModifiers("berawan"),
      hujan_ringan: calculateWeatherModifiers("hujan_ringan"),
      hujan_deras: calculateWeatherModifiers("hujan_deras"),
    };

    // Heavy rain should have lowest arrivals
    expect(modifiers.hujan_deras.arrivals).toBeLessThan(modifiers.hujan_ringan.arrivals);
    expect(modifiers.hujan_ringan.arrivals).toBeLessThan(modifiers.berawan.arrivals);
  });

  it("weather affects takeaway/delivery", () => {
    const modifiers = {
      cerah: calculateWeatherModifiers("cerah"),
      hujan_ringan: calculateWeatherModifiers("hujan_ringan"),
      hujan_deras: calculateWeatherModifiers("hujan_deras"),
    };

    // Rain should increase takeaway (more people want to go home)
    expect(modifiers.hujan_ringan.takeaway).toBeGreaterThan(modifiers.cerah.takeaway);
    expect(modifiers.hujan_deras.takeaway).toBeGreaterThan(modifiers.hujan_ringan.takeaway);
  });
});

describe("T2 MVP weather selection", () => {
  it("T2 uses only cerah and hujan_ringan", () => {
    // In a real implementation, T2 would only use these two types
    const t2Weather = T2_WEATHER_TYPES;
    expect(t2Weather).toHaveLength(2);

    // Verify they have the expected properties
    const cerah = WEATHER.cerah;
    const hujan = WEATHER.hujan_ringan;

    expect(cerah.frequency).toBeGreaterThan(0);
    expect(hujan.frequency).toBeGreaterThan(0);
    expect(cerah.id).toBe("cerah");
    expect(hujan.id).toBe("hujan_ringan");
  });

  it("weatherMods and terrace seating respond to owned awning and indoor seating", () => {
    let s = { ...initialState(0), money: 1_000_000_000 };
    s = { ...s, branches: { ...s.branches, kemang: { ...s.branches.kemang!, lots: 3, facilities: { ...s.branches.kemang!.facilities, dining: 3, terrace: 2 } } } };
    // Find a seed that gives hujan_ringan on day 1
    let rainy = s;
    for (let seed = 1; seed < 200; seed++) {
      const candidate = { ...s, sessionStartedAt: seed };
      if (weatherOn(candidate, "kemang", 1).actual === "hujan_ringan") {
        rainy = candidate;
        break;
      }
    }
    expect(weatherOn(rainy, "kemang", 1).actual).toBe("hujan_ringan");
    const mods = weatherMods(rainy, "kemang");
    expect(mods.arrivals).toBe(1.0); // dining >= 3 -> indoorSeating counter recovers arrivals
    expect(mods.terraceUsable).toBe(false);
    expect(seatCounts(rainy.branches.kemang!, mods.terraceUsable).terrace).toBe(0);
    expect(seatsFor(rainy.branches.kemang!, mods.terraceUsable).some((x) => x.room === "terrace")).toBe(false);

    const withAwning = buyFacility(rainy, "kemang", "awning");
    expect(withAwning.ok).toBe(true);
    if (!withAwning.ok) return;
    const modsAwning = weatherMods(withAwning.state, "kemang");
    expect(modsAwning.terraceUsable).toBe(true);
    expect(seatCounts(withAwning.state.branches.kemang!, modsAwning.terraceUsable).terrace).toBe(4);
    expect(seatsFor(withAwning.state.branches.kemang!, modsAwning.terraceUsable).some((x) => x.room === "terrace")).toBe(true);
  });

  it("backup_power protects cookSpeed during badai storm", () => {
    const s = { ...initialState(0), money: 1_000_000_000 };
    const noPower = calculateWeatherModifiers("badai", {});
    expect(noPower.powerCutRisk).toBe(true);
    expect(noPower.cookSpeed).toBe(0.85);

    const withPower = calculateWeatherModifiers("badai", { backupPower: true });
    expect(withPower.powerCutRisk).toBe(false);
    expect(withPower.cookSpeed).toBe(1);

    // Find a rainy-season day rolling badai
    let stormDay = 0;
    for (let d = 1; d <= 336; d++) {
      if (weatherOn(s, "kemang", d).actual === "badai") {
        stormDay = d;
        break;
      }
    }
    if (stormDay > 0) {
      const stormState = { ...s, worldMinutes: (stormDay - 1) * 1440 + 600 };
      expect(weatherMods(stormState, "kemang").cookSpeed).toBe(0.85);
      const gen = buyFacility({ ...stormState, branches: { ...stormState.branches, kemang: { ...stormState.branches.kemang!, lots: 2 } } }, "kemang", "backup_power");
      expect(gen.ok).toBe(true);
      if (gen.ok) expect(weatherMods(gen.state, "kemang").cookSpeed).toBe(1);
    }
  });
});
