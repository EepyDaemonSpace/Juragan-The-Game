/**
 * Weather system (gameplay-loop.md §4.8).
 * T2 MVP: two weather states (rain, heat) with forecast and counters.
 * Full version: 7 weather types with location-aware effects.
 */

import type { DishId } from "./data";
import { seeded } from "./seeded";

// ------------------------------------------------------------ types

/** Weather types (§4.8 table). */
export type WeatherType =
  | "cerah" // Clear/hot
  | "berawan" // Cloudy
  | "hujan_ringan" // Light rain
  | "hujan_deras" // Heavy rain
  | "badai" // Storm
  | "gelombang_panas" // Heatwave
  | "banjir"; // Local flood

/** Weather definition (§4.8). */
export interface WeatherDef {
  readonly id: WeatherType;
  readonly name: string;
  /** Effect on walk-in arrivals (1.0 = neutral). */
  readonly arrivalsMult: number;
  /** Effect on cold drink demand (1.0 = neutral). */
  readonly coldDrinkMult: number;
  /** Effect on delivery/takeaway demand (1.0 = neutral). */
  readonly takeawayMult: number;
  /** Chance supplier delivery is late by half phase (0-1). */
  readonly deliverySlipChance: number;
  /** Effect on fresh stock spoilage rate (1.0 = normal). */
  readonly spoilageMult: number;
  /** Whether terrace seating is available. */
  readonly terraceAvailable: boolean;
  /** Whether power cut risk exists (storm only). */
  readonly powerCutRisk: boolean;
  /** Rarity (0 = never, 1 = common). */
  readonly frequency: number;
}

/**
 * T2 MVP weather definitions (§4.8 table).
 * T2: cerah (heat), hujan_ringan (light rain).
 * Full: all 7 types.
 */
export const WEATHER: Readonly<Record<WeatherType, WeatherDef>> = {
  cerah: {
    id: "cerah",
    name: "Cerah / Panas",
    arrivalsMult: 1.0, // weekend tourists +, but T2 MVP simplified
    coldDrinkMult: 1.5, // ×1.5 cold drinks
    takeawayMult: 1.0,
    deliverySlipChance: 0,
    spoilageMult: 1.0,
    terraceAvailable: true,
    powerCutRisk: false,
    frequency: 0.4, // 40% of days
  },
  berawan: {
    id: "berawan",
    name: "Berawan",
    arrivalsMult: 1.0,
    coldDrinkMult: 1.0,
    takeawayMult: 1.0,
    deliverySlipChance: 0,
    spoilageMult: 1.0,
    terraceAvailable: true,
    powerCutRisk: false,
    frequency: 0.3, // 30% neutral
  },
  hujan_ringan: {
    id: "hujan_ringan",
    name: "Hujan Ringan",
    arrivalsMult: 0.85, // -15% walk-ins
    coldDrinkMult: 1.0, // §4.8 names no drink change for light rain
    takeawayMult: 1.2, // +20% takeaway
    deliverySlipChance: 0,
    spoilageMult: 1.0,
    terraceAvailable: false, // unless awning
    powerCutRisk: false,
    frequency: 0.2, // 20% light rain
  },
  hujan_deras: {
    id: "hujan_deras",
    name: "Hujan Deras",
    arrivalsMult: 0.65, // -35% walk-ins
    coldDrinkMult: 0.7,
    takeawayMult: 1.3,
    deliverySlipChance: 0.15, // 15% chance delivery slips
    spoilageMult: 1.0,
    terraceAvailable: false,
    powerCutRisk: false,
    frequency: 0.08, // 8% heavy rain
  },
  badai: {
    id: "badai",
    name: "Badai Petir",
    arrivalsMult: 0.5, // -50% walk-ins
    coldDrinkMult: 0.6,
    takeawayMult: 1.1,
    deliverySlipChance: 0.25,
    spoilageMult: 1.0,
    terraceAvailable: false,
    powerCutRisk: true, // short power cut risk
    frequency: 0.015, // 1.5% rare
  },
  gelombang_panas: {
    id: "gelombang_panas",
    name: "Gelombang Panas",
    arrivalsMult: 0.9, // slightly less (terrace uncomfortable)
    coldDrinkMult: 2.0, // ×2 cold drinks
    takeawayMult: 1.0,
    deliverySlipChance: 0,
    spoilageMult: 1.3, // +30% spoilage rate
    terraceAvailable: true,
    powerCutRisk: false,
    frequency: 0.03, // 3% heatwave
  },
  banjir: {
    id: "banjir",
    name: "Banjir Lokal",
    arrivalsMult: 0.5, // -50% access
    coldDrinkMult: 0.8,
    takeawayMult: 1.0,
    deliverySlipChance: 0.4, // 40% delivery issues
    spoilageMult: 1.0,
    terraceAvailable: false,
    powerCutRisk: false,
    frequency: 0.005, // 0.5% rare, location-specific
  },
};

// ------------------------------------------------------------ forecast

/** Forecast accuracy (§4.1, §4.8). */
export const FORECAST_ACCURACY = 0.85; // 85% accurate

/**
 * Weather forecast (§4.8).
 * Shown in Persiapan for the upcoming day.
 */
export interface WeatherForecast {
  /** Forecasted weather. */
  readonly predicted: WeatherType;
  /** Actual weather (revealed at day start). */
  readonly actual: WeatherType;
  /** Whether forecast was accurate. */
  readonly accurate: boolean;
}

/**
 * Generate weather forecast (§4.8).
 * Correct with FORECAST_ACCURACY. Two independent rolls in [0, 1): one decides
 * accuracy, the other picks a wrong forecast from the other weathers by frequency.
 */
export function generateForecast(
  actualWeather: WeatherType,
  accuracyRoll: number,
  weatherRoll: number,
  weights: WeatherWeights = FREQUENCIES,
): WeatherForecast {
  const accurate = accuracyRoll < FORECAST_ACCURACY;
  const predicted = accurate ? actualWeather : pickWeather(weights, weatherRoll, actualWeather);

  return {
    predicted,
    actual: actualWeather,
    accurate,
  };
}

/**
 * Roll random weather for a day (§4.8).
 * Uses frequency weights from WEATHER definitions; `exclude` leaves one weather out.
 */
export function rollWeather(random: number, exclude?: WeatherType): WeatherType {
  return pickWeather(FREQUENCIES, random, exclude);
}

/** Relative weights of the weathers that can be picked. */
export type WeatherWeights = Readonly<Partial<Record<WeatherType, number>>>;

const FREQUENCIES: WeatherWeights = Object.fromEntries(Object.values(WEATHER).map((d) => [d.id, d.frequency]));

/** Weighted pick from `weights` for a roll in [0, 1); `exclude` leaves one weather out. */
function pickWeather(weights: WeatherWeights, random: number, exclude?: WeatherType): WeatherType {
  const pool = (Object.entries(weights) as [WeatherType, number][]).filter(([id, w]) => id !== exclude && w > 0);
  const total = pool.reduce((sum, [, w]) => sum + w, 0);
  const target = random * total;
  let cumulative = 0;
  for (const [id, w] of pool) {
    cumulative += w;
    if (target < cumulative) return id;
  }
  return pool[pool.length - 1]?.[0] ?? "berawan"; // random >= 1
}

// ------------------------------------------------------------ daily weather (T2)

/**
 * What a T2 day can roll, by season (§4.6 seasons, §4.8 "rolled from the season"):
 * heat, a neutral cloudy day, or light rain. Severe weather waits until its counters
 * (awning, indoor seats, backup power) exist, since §4.8 asks for two viable responses.
 */
export const SEASON_WEATHER: Readonly<Record<"hujan" | "kemarau", WeatherWeights>> = {
  hujan: { cerah: 0.25, berawan: 0.28, hujan_ringan: 0.37, hujan_deras: 0.06, badai: 0.02, banjir: 0.02 },
  kemarau: { cerah: 0.5, berawan: 0.3, hujan_ringan: 0.14, gelombang_panas: 0.05, hujan_deras: 0.01 },
};

/** Dishes served iced, so a hot day's cold-drink demand applies to them (§4.8). */
export const COLD_DRINKS: readonly DishId[] = ["es_teh", "kopi_susu"];

/** A branch's weather on one day, and the forecast shown for it the night before. */
export interface DayWeather {
  readonly actual: WeatherType;
  readonly forecast: WeatherType;
}

/**
 * A branch's weather on `day` (§4.8). Rolled from the save's seed, the branch, the day
 * and the season, so it is the same after a reload and needs no save field; the
 * forecast is right with FORECAST_ACCURACY.
 */
export function dayWeather(seedKey: string, branch: string, day: number, season: "hujan" | "kemarau"): DayWeather {
  const rand = seeded(`${seedKey}|weather|${branch}|${day}`);
  const weights = SEASON_WEATHER[season];
  const actual = pickWeather(weights, rand());
  return { actual, forecast: generateForecast(actual, rand(), rand(), weights).predicted };
}

// ------------------------------------------------------------ modifiers

/**
 * Weather modifiers applied to game systems (§0.1 C, §4.8).
 */
export interface WeatherModifiers {
  /** Multiplier on base arrivals. */
  readonly arrivals: number;
  /** Multiplier on cold drink demand. */
  readonly coldDrinks: number;
  /** Multiplier on takeaway/delivery orders. */
  readonly takeaway: number;
  /** Chance supplier delivery is late. */
  readonly deliverySlipChance: number;
  /** Multiplier on fresh stock spoilage rate. */
  readonly spoilage: number;
  /** Whether terrace is usable. */
  readonly terraceUsable: boolean;
  /** Whether power cut can occur. */
  readonly powerCutRisk: boolean;
  /** Cook speed multiplier (slows during storm outages without backup power). */
  readonly cookSpeed: number;
}

/**
 * Calculate weather modifiers for current weather (§4.8 effects).
 */
export function calculateWeatherModifiers(
  weather: WeatherType,
  counters: Partial<WeatherCounters> = {},
): WeatherModifiers {
  const def = WEATHER[weather];

  // Base effects
  let terraceUsable = def.terraceAvailable;
  let arrivals = def.arrivalsMult;
  let spoilage = def.spoilageMult;
  let powerCutRisk = def.powerCutRisk;

  // Counters mitigate effects
  if (counters.awning && weather === "hujan_ringan") {
    terraceUsable = true; // awning makes terrace usable in light rain
  }

  if (counters.indoorSeating) {
    // Indoor seating reduces weather impact on arrivals
    arrivals = Math.min(arrivals + 0.15, 1.0);
  }

  if (counters.drainage && weather === "banjir") {
    arrivals = Math.min(arrivals + 0.2, 1.0); // drainage helps flood accessibility
  }

  if (counters.backupPower && powerCutRisk) {
    powerCutRisk = false; // backup power prevents outages
  }

  if (counters.coldStorage && weather === "gelombang_panas") {
    spoilage = spoilage * 0.5; // cold storage halves heatwave spoilage
  }

  return {
    arrivals,
    coldDrinks: def.coldDrinkMult,
    takeaway: def.takeawayMult,
    deliverySlipChance: def.deliverySlipChance,
    spoilage,
    terraceUsable,
    powerCutRisk,
    cookSpeed: powerCutRisk ? 0.85 : 1,
  };
}

// ------------------------------------------------------------ counters

/**
 * Investments/upgrades that counter weather (§4.8 responses).
 */
export interface WeatherCounters {
  /** Awning: terrace usable in light rain. */
  readonly awning: boolean;
  /** Drainage: reduces flood impact. */
  readonly drainage: boolean;
  /** Backup power: prevents power cuts. */
  readonly backupPower: boolean;
  /** Cold storage upgrade: reduces heatwave spoilage. */
  readonly coldStorage: boolean;
  /** Indoor seating: less weather dependence. */
  readonly indoorSeating: boolean;
}

/**
 * Check if player has adequate counters for severe weather (§4.8 preparation).
 * Returns list of missing counters that would help.
 */
export function suggestCounters(
  weather: WeatherType,
  counters: WeatherCounters,
): readonly string[] {
  const suggestions: string[] = [];

  switch (weather) {
    case "hujan_ringan":
      if (!counters.awning) suggestions.push("awning");
      if (!counters.indoorSeating) suggestions.push("indoor_seating");
      break;

    case "hujan_deras":
    case "badai":
      if (!counters.indoorSeating) suggestions.push("indoor_seating");
      if (weather === "badai" && !counters.backupPower) {
        suggestions.push("backup_power");
      }
      break;

    case "gelombang_panas":
      if (!counters.coldStorage) suggestions.push("cold_storage");
      break;

    case "banjir":
      if (!counters.drainage) suggestions.push("drainage");
      break;

    default:
      // cerah, berawan: no counters needed
      break;
  }

  return suggestions;
}

// ------------------------------------------------------------ constants

/** T2 MVP weather types (simplified from full 7). */
export const T2_WEATHER_TYPES: readonly WeatherType[] = ["cerah", "hujan_ringan"];

/**
 * Check if weather is severe (needs preparation, §4.8 acceptance).
 */
export function isSevereWeather(weather: WeatherType): boolean {
  return weather === "hujan_deras" || weather === "badai" || weather === "banjir" || weather === "gelombang_panas";
}
