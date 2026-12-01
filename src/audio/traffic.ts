/**
 * Street traffic voices. Each on-screen vehicle that drives into view plays a
 * short pass-by for its family (engine body + tyre/road noise), panned across
 * the stereo field in its direction of travel, with a Doppler pitch drop.
 * Horns and bells are occasional extras.
 */

import { clamp, type Synth } from "./synth";

export type VehicleFamily = "car" | "motor" | "bajaj" | "bus" | "truck" | "becak" | "andong" | "bike";

/** Maps a vehicle texture key ("ojek_2", "angkot_1_x_r", "bus_tj") to its sound family. */
export function vehicleFamily(key: string): VehicleFamily {
  const k = key.toLowerCase();
  if (k.startsWith("ojek") || k.startsWith("motor")) return "motor";
  if (k.startsWith("bajaj")) return "bajaj";
  if (k.startsWith("bus")) return "bus";
  if (k.startsWith("truck")) return "truck";
  if (k.startsWith("becak")) return "becak";
  if (k.startsWith("andong")) return "andong";
  if (k.startsWith("sepeda")) return "bike";
  return "car";
}

/** Engine-driven vehicles feed the continuous traffic hum; pedal and horse power does not. */
export function isMotorized(f: VehicleFamily): boolean {
  return f !== "becak" && f !== "andong" && f !== "bike";
}

/** Seconds a pass-by lasts, used to release the voice slot. */
export const PASS_DURATION_S: Readonly<Record<VehicleFamily, number>> = {
  car: 2.2,
  motor: 1.7,
  bajaj: 2.2,
  bus: 3.2,
  truck: 3.4,
  becak: 2.0,
  andong: 2.4,
  bike: 1.6,
};

/** Chance that a pass also sounds its horn or bell. */
export const HORN_CHANCE: Readonly<Record<VehicleFamily, number>> = {
  car: 0.06,
  motor: 0.12,
  bajaj: 0.1,
  bus: 0.08,
  truck: 0.07,
  becak: 0.35,
  andong: 0.3,
  bike: 0.3,
};

/** Stereo position for a screen x within a view of half-width `halfWidth`. */
export function panFor(x: number, centerX: number, halfWidth: number): number {
  if (halfWidth <= 0) return 0;
  return clamp(((x - centerX) / halfWidth) * 0.8, -0.85, 0.85);
}

export interface PassOpts {
  /** Stereo position where the vehicle appears, -1..1. */
  readonly pan: number;
  /** Screen direction of travel: -1 leftwards, 1 rightwards. */
  readonly dir: -1 | 1;
  /** Overall loudness 0..1 (zoom and distance from the view centre). */
  readonly level: number;
  readonly horn: boolean;
}

type Recipe = (s: Synth, d: AudioNode, pan: readonly [number, number], lv: number, horn: boolean) => void;

function bell(s: Synth, d: AudioNode, pan: readonly [number, number], lv: number, f: number, rings: number, delay: number): void {
  for (let k = 0; k < rings; k++) {
    const t = delay + k * 0.14;
    s.note({ f0: f, dur: 0.35, peak: 0.07 * lv, delay: t, pan }, d);
    s.note({ f0: f * 1.5, dur: 0.25, peak: 0.03 * lv, delay: t + 0.01, pan }, d);
  }
}

function hooves(s: Synth, d: AudioNode, pan: readonly [number, number], lv: number, dur: number): void {
  // Trotting clip-clop: pairs of short knocks, alternating pitch.
  for (let t = 0.1, k = 0; t < dur - 0.2; t += 0.26, k++) {
    const f = k % 2 === 0 ? 1500 : 1150;
    const fade = Math.sin((t / dur) * Math.PI);
    s.sweep({ f0: f, f1: f * 0.9, q: 6, filter: "bandpass", dur: 0.05, rise: 0.1, peak: 0.35 * lv * fade, delay: t, pan }, d);
  }
}

const RECIPES: Readonly<Record<VehicleFamily, Recipe>> = {
  car: (s, d, pan, lv, horn) => {
    s.sweep({ f0: 380, f1: 260, q: 0.9, filter: "bandpass", dur: 2.2, rise: 0.5, peak: 0.2 * lv, pan }, d);
    s.note({ f0: 92, f1: 78, dur: 2.0, peak: 0.05 * lv, type: "sawtooth", lp: 260, attack: 0.9, pan }, d);
    if (horn) {
      for (const f of [415, 523]) s.note({ f0: f, dur: 0.32, peak: 0.025 * lv, type: "square", lp: 1800, delay: 0.7, pan }, d);
    }
  },
  motor: (s, d, pan, lv, horn) => {
    // Small single-cylinder buzz with a Doppler drop.
    s.note({ f0: 150, f1: 112, dur: 1.6, peak: 0.07 * lv, type: "sawtooth", lp: 1100, amHz: 32, amDepth: 0.6, attack: 0.6, pan }, d);
    s.sweep({ f0: 1400, f1: 800, q: 1.6, filter: "bandpass", dur: 1.5, rise: 0.45, peak: 0.06 * lv, pan }, d);
    if (horn) {
      // The classic double "tin-tin".
      for (const t of [0.5, 0.68]) s.note({ f0: 620, dur: 0.12, peak: 0.03 * lv, type: "square", lp: 2400, delay: t, pan }, d);
    }
  },
  bajaj: (s, d, pan, lv, horn) => {
    // Two-stroke putter: slow, uneven amplitude chop.
    s.note({ f0: 88, f1: 72, dur: 2.1, peak: 0.09 * lv, type: "square", lp: 650, amHz: 13, amDepth: 0.9, attack: 0.7, pan }, d);
    s.sweep({ f0: 900, f1: 600, q: 1.2, filter: "bandpass", dur: 2.0, rise: 0.45, peak: 0.05 * lv, pan }, d);
    if (horn) s.note({ f0: 470, dur: 0.4, peak: 0.03 * lv, type: "square", lp: 1500, delay: 0.8, vibHz: 7, vibDepth: 10, pan }, d);
  },
  bus: (s, d, pan, lv, horn) => {
    s.note({ f0: 58, f1: 49, dur: 3.1, peak: 0.12 * lv, type: "sawtooth", lp: 320, attack: 1.1, pan }, d);
    s.sweep({ f0: 260, f1: 160, q: 0.8, filter: "lowpass", dur: 3.1, rise: 0.5, peak: 0.28 * lv, pan }, d);
    // Air brake hiss as it slows for the halte.
    s.sweep({ f0: 5200, f1: 3800, q: 0.7, filter: "highpass", dur: 0.6, rise: 0.05, peak: 0.05 * lv, delay: 1.6, pan }, d);
    if (horn) {
      for (const f of [196, 247]) s.note({ f0: f, dur: 0.7, peak: 0.035 * lv, type: "sawtooth", lp: 900, delay: 0.6, pan }, d);
    }
  },
  truck: (s, d, pan, lv, horn) => {
    s.note({ f0: 46, f1: 40, dur: 3.3, peak: 0.13 * lv, type: "sawtooth", lp: 260, attack: 1.2, amHz: 9, amDepth: 0.3, pan }, d);
    s.sweep({ f0: 220, f1: 140, q: 0.7, filter: "lowpass", dur: 3.3, rise: 0.5, peak: 0.3 * lv, pan }, d);
    s.sweep({ f0: 900, f1: 700, q: 4, filter: "bandpass", dur: 1.2, rise: 0.3, peak: 0.03 * lv, delay: 1.0, pan }, d);
    if (horn) s.note({ f0: 165, dur: 0.9, peak: 0.04 * lv, type: "sawtooth", lp: 700, delay: 0.9, pan }, d);
  },
  becak: (s, d, pan, lv, horn) => {
    s.sweep({ f0: 2200, f1: 1800, q: 0.8, filter: "bandpass", dur: 2.0, rise: 0.5, peak: 0.03 * lv, pan }, d);
    // Chain and seat creak.
    s.note({ f0: 620, f1: 560, dur: 0.25, peak: 0.02 * lv, type: "triangle", vibHz: 30, vibDepth: 25, delay: 0.7, pan }, d);
    if (horn) bell(s, d, pan, lv, 2700, 2, 0.5);
  },
  andong: (s, d, pan, lv, horn) => {
    hooves(s, d, pan, lv, 2.4);
    // Wooden wheels on the road.
    s.sweep({ f0: 500, f1: 380, q: 1, filter: "bandpass", dur: 2.4, rise: 0.5, peak: 0.05 * lv, pan }, d);
    if (horn) {
      // The little brass bells on the harness.
      for (let k = 0; k < 4; k++) s.note({ f0: 3300 + k * 120, dur: 0.18, peak: 0.025 * lv, delay: 0.6 + k * 0.09, pan }, d);
    }
  },
  bike: (s, d, pan, lv, horn) => {
    s.sweep({ f0: 2600, f1: 2100, q: 0.8, filter: "bandpass", dur: 1.5, rise: 0.5, peak: 0.025 * lv, pan }, d);
    s.note({ f0: 4200, dur: 0.6, peak: 0.006 * lv, type: "triangle", amHz: 18, amDepth: 1, delay: 0.3, pan }, d);
    if (horn) bell(s, d, pan, lv, 3100, 2, 0.4);
  },
};

/** Plays one vehicle pass-by into `dest`. */
export function playPass(s: Synth, dest: AudioNode, family: VehicleFamily, o: PassOpts): void {
  const lv = clamp(o.level, 0, 1);
  const from = clamp(o.pan, -0.95, 0.95);
  const to = clamp(o.pan + 0.55 * o.dir, -0.95, 0.95);
  RECIPES[family](s, dest, [from, to], lv, o.horn);
}
