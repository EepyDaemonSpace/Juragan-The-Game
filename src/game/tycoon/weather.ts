/**
 * Weather system (gameplay-loop.md §4.8).
 * T2 MVP: two weather states (rain, heat) with forecast and counters.
 * Full version: 7 weather types with location-aware effects.
 */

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
    coldDrinkMult: 0.8, // less cold drinks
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
 * Returns forecast with FORECAST_ACCURACY chance of being correct.
 */
export function generateForecast(
  actualWeather: WeatherType,
  random: number,
): WeatherForecast {
  const accurate = random < FORECAST_ACCURACY;
  const predicted = accurate ? actualWeather : rollWeather(random);

  return {
    predicted,
    actual: actualWeather,
    accurate,
  };
}

/**
 * Roll random weather for a day (§4.8).
 * Uses frequency weights from WEATHER definitions.
 */
export function rollWeather(random: number): WeatherType {
  // Weighted random selection based on frequency
  const weights = Object.entries(WEATHER).map(([id, def]) => ({
    id: id as WeatherType,
    freq: def.frequency,
  }));

  const totalWeight = weights.reduce((sum, w) => sum + w.freq, 0);
  let cumulative = 0;
  const target = random * totalWeight;

  for (const { id, freq } of weights) {
    cumulative += freq;
    if (target < cumulative) return id;
  }

  return "berawan"; // fallback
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
}

/**
 * Calculate weather modifiers for current weather (§4.8 effects).
 */
export function calculateWeatherModifiers(
  weather: WeatherType,
  hasAwning: boolean = false,
): WeatherModifiers {
  const def = WEATHER[weather];

  return {
    arrivals: def.arrivalsMult,
    coldDrinks: def.coldDrinkMult,
    takeaway: def.takeawayMult,
    deliverySlipChance: def.deliverySlipChance,
    spoilage: def.spoilageMult,
    terraceUsable: def.terraceAvailable || (hasAwning && weather === "hujan_ringan"),
    powerCutRisk: def.powerCutRisk,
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
