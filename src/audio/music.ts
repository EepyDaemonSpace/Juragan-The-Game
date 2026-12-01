/**
 * Procedural background music: cheerful, bouncy and wide. Each city has an
 * original style with its own regional colour, all in bright major-leaning keys:
 *   Jakarta    keroncong-pop plucks over a I–vi–IV–V shuffle with hand claps
 *   Bandung    a sunny suling (bamboo flute) tune over kacapi arpeggios
 *   Yogyakarta a lively lancaran-style slendro gamelan with gong and kenong
 *   Surabaya   a quick, clappy I–V–vi–IV street groove
 *   Bali       sparkling kebyar-style bells with "ombak" shimmer
 *
 * Playful touches: swing on the off-beats, octave-bouncing bass, a catchy
 * one-bar motif that repeats and climbs, a kolintang (marimba) answering the
 * melody, little runs at phrase ends. Immersion: a warm chord pad, every
 * instrument at its own place in the stereo field, an echo on the melody, and
 * reverb on the music bus (see soundscape.ts).
 *
 * `composePhrase` is pure and deterministic per seed (unit tested); the
 * `MusicPlayer` schedules it with a lookahead clock on the AudioContext time
 * line, alternating two phrases (A A B A) and composing fresh ones every few
 * loops so the music keeps evolving.
 */

import { BRANCH_BY_ID, type BranchId, type CityId } from "../game/tycoon/data";
import { clamp, type Synth } from "./synth";

export type MusicStyleId = CityId;
export type Inst =
  | "bass"
  | "pad"
  | "pluck"
  | "bell"
  | "flute"
  | "marimba"
  | "kendangLo"
  | "kendangHi"
  | "hat"
  | "clap"
  | "gong"
  | "kenong";

export interface MusicStyle {
  readonly id: MusicStyleId;
  readonly bpm: number;
  /** Frequency of scale degree 0, in Hz. */
  readonly root: number;
  /** Melody scale: semitone offsets within one octave, ascending, starting at 0 (may be fractional). */
  readonly scale: readonly number[];
  readonly lead: "pluck" | "bell" | "flute";
  /** One chord per bar: semitone offsets from the root, chord root first. */
  readonly progression: readonly (readonly number[])[];
  /** One bar of percussion, 8 eighth-note steps: D kendang low, t kendang high, h shaker, c clap, n kenong, . rest. */
  readonly drums: string;
  /** Chance of a lead note on a beat (off-beats are rarer). */
  readonly density: number;
  /** Delay of off-beat eighths as a fraction of a step (shuffle feel). */
  readonly swing: number;
  readonly arp: boolean;
  readonly gong: boolean;
  readonly ombak: boolean;
}

export interface MusicEvent {
  readonly step: number;
  readonly inst: Inst;
  readonly freq: number;
  /** Length in steps. */
  readonly len: number;
  readonly vel: number;
  /** Extra start offset within the step, 0..1 of a step (for sixteenth-note runs). */
  readonly nudge?: number;
  /** Part of the main melody (goes through the echo). */
  readonly lead?: boolean;
}

export const STEPS_PER_BAR = 8;
export const BARS = 4;
export const PHRASE_STEPS = STEPS_PER_BAR * BARS;
/** The step where every phrase lands on its closing note. */
export const CLOSE_STEP = PHRASE_STEPS - 4;

const MAJOR_PENTA: readonly number[] = [0, 2, 4, 7, 9];
const I = [0, 4, 7];
const IV = [5, 9, 12];
const V = [7, 11, 14];
const vi = [9, 12, 16];

export const STYLES: Readonly<Record<MusicStyleId, MusicStyle>> = {
  jakarta: {
    id: "jakarta",
    bpm: 116,
    root: 220,
    scale: MAJOR_PENTA,
    lead: "pluck",
    progression: [I, vi, IV, V],
    drums: "DhctDhct",
    density: 0.6,
    swing: 0.16,
    arp: true,
    gong: false,
    ombak: false,
  },
  bandung: {
    id: "bandung",
    bpm: 98,
    root: 293.66,
    scale: MAJOR_PENTA,
    lead: "flute",
    progression: [I, IV, V, I],
    drums: "Dhc.Dtch",
    density: 0.45,
    swing: 0.12,
    arp: true,
    gong: false,
    ombak: false,
  },
  yogyakarta: {
    id: "yogyakarta",
    bpm: 92,
    root: 220,
    scale: [0, 2.4, 4.8, 7.2, 9.6],
    lead: "bell",
    progression: [
      [0, 4.8, 7.2],
      [2.4, 7.2, 9.6],
      [4.8, 9.6, 14.4],
      [0, 4.8, 7.2],
    ],
    drums: "Dhnt.hnc",
    density: 0.65,
    swing: 0,
    arp: false,
    gong: true,
    ombak: false,
  },
  surabaya: {
    id: "surabaya",
    bpm: 124,
    root: 233.08,
    scale: MAJOR_PENTA,
    lead: "pluck",
    progression: [I, V, vi, IV],
    drums: "DhctDtct",
    density: 0.55,
    swing: 0.2,
    arp: true,
    gong: false,
    ombak: false,
  },
  bali: {
    id: "bali",
    bpm: 110,
    root: 261.63,
    scale: [0, 2, 4, 7, 11],
    lead: "bell",
    progression: [I, [4, 7, 11], vi, V],
    drums: "DhthDhtc",
    density: 0.75,
    swing: 0,
    arp: false,
    gong: true,
    ombak: true,
  },
};

/** The music style for a branch id (its city); unknown ids fall back to Jakarta. */
export function musicStyleFor(branchId: string): MusicStyleId {
  const def = (BRANCH_BY_ID as Readonly<Record<string, { city: CityId } | undefined>>)[branchId as BranchId];
  return def?.city ?? "jakarta";
}

/** Frequency of a scale degree; degrees outside 0..n-1 wrap into other octaves. */
export function degreeFreq(style: MusicStyle, degree: number): number {
  const n = style.scale.length;
  const oct = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return style.root * 2 ** (((style.scale[idx] ?? 0) + 12 * oct) / 12);
}

/** Frequency of a semitone offset from the root. */
export function semiFreq(style: MusicStyle, semitones: number): number {
  return style.root * 2 ** (semitones / 12);
}

/** Small seeded PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DRUM_INST: Readonly<Record<string, Inst>> = { D: "kendangLo", t: "kendangHi", h: "hat", c: "clap", n: "kenong" };
/** Melody moves: mostly steps, some leaps, a slight upward lean (sounds brighter). */
const LEAD_MOVES: readonly number[] = [-2, -1, -1, 1, 1, 1, 2, 2];
const ARP_ORDER: readonly number[] = [0, 1, 2, 1];

/**
 * Composes one 4-bar phrase. Bars 1 and 3 share a catchy rhythm (bar 3 a step
 * higher); bar 2 is a half-bar call that the marimba answers; bar 4 lands on
 * the root. Odd seeds end with a little marimba run. Deterministic per seed.
 */
export function composePhrase(style: MusicStyle, seed: number): MusicEvent[] {
  const rand = rng(seed);
  const n = style.scale.length;
  const ev: MusicEvent[] = [];
  const push = (e: MusicEvent): void => {
    ev.push(e);
  };

  // --- harmony and groove ---
  for (let b = 0; b < BARS; b++) {
    const s0 = b * STEPS_PER_BAR;
    const chord = style.progression[b % style.progression.length] ?? [0];
    const root = chord[0] ?? 0;
    const fifth = chord[2] ?? root + 7;
    // Bouncy bass: low root, octave hop, low fifth, octave hop.
    push({ step: s0, inst: "bass", freq: semiFreq(style, root - 12), len: 2, vel: 1 });
    push({ step: s0 + 2, inst: "bass", freq: semiFreq(style, root), len: 1, vel: 0.55 });
    push({ step: s0 + 4, inst: "bass", freq: semiFreq(style, fifth - 24 + (fifth >= 12 ? 0 : 12)), len: 2, vel: 0.85 });
    push({ step: s0 + 6, inst: "bass", freq: semiFreq(style, root), len: 1, vel: 0.55 });
    // Warm sustained chord.
    for (const c of chord) push({ step: s0, inst: "pad", freq: semiFreq(style, c), len: STEPS_PER_BAR, vel: 0.6 });
    if (style.arp) {
      [1, 3, 5, 7].forEach((o, i) => {
        const tone = chord[ARP_ORDER[i] ?? 0] ?? root;
        push({ step: s0 + o, inst: "pluck", freq: semiFreq(style, tone + 12), len: 1, vel: 0.4 });
      });
    }
    for (let i = 0; i < STEPS_PER_BAR; i++) {
      const inst = DRUM_INST[style.drums[i] ?? "."];
      if (!inst) continue;
      const freq = inst === "kenong" ? semiFreq(style, root) : 0;
      push({ step: s0 + i, inst, freq, len: 1, vel: i === 0 ? 1 : 0.75 });
    }
  }
  if (style.gong) push({ step: 0, inst: "gong", freq: style.root / 4, len: 16, vel: 1 });

  // --- melody ---
  const flute = style.lead === "flute";
  // One-bar rhythm motif, always starting on the downbeat.
  const motif: number[] = [];
  for (let i = 0; i < STEPS_PER_BAR; i++) {
    const on = i === 0 || rand() < (i % 2 === 0 ? style.density + 0.15 : style.density * 0.45);
    if (on) motif.push(i);
  }
  // Pitches for the motif: a random walk around the middle register.
  const lo = n - 1;
  const hi = 2 * n + 2;
  let pos = n + Math.floor(rand() * 3);
  const pitches = motif.map(() => {
    pos = clamp(pos + (LEAD_MOVES[Math.floor(rand() * LEAD_MOVES.length)] ?? 0), lo, hi);
    return pos;
  });
  const lead = (bar: number, shift: number, upTo: number): void => {
    motif.forEach((i, k) => {
      if (i >= upTo) return;
      const step = bar * STEPS_PER_BAR + i;
      const next = motif[k + 1] ?? STEPS_PER_BAR;
      const gap = Math.min(next, upTo) - i;
      const len = flute ? gap : Math.min(gap, 2);
      if (len <= 0 || step + len > CLOSE_STEP) return;
      push({ step, inst: style.lead, freq: degreeFreq(style, (pitches[k] ?? n) + shift), len, vel: i % 2 === 0 ? 0.9 : 0.7, lead: true });
    });
  };
  lead(0, 0, STEPS_PER_BAR); // the motif
  lead(1, 1, 4); // a half-bar call, a step higher...
  // ...answered by the marimba, echoing the motif's opening an octave up
  motif
    .filter((i) => i < 4)
    .forEach((i, k) => {
      push({ step: STEPS_PER_BAR + 4 + i, inst: "marimba", freq: degreeFreq(style, (pitches[k] ?? n) + n), len: 1, vel: 0.6 });
    });
  lead(2, 2, STEPS_PER_BAR); // the motif again, climbing
  lead(3, 1, 4); // run-in to the cadence
  push({ step: CLOSE_STEP, inst: style.lead, freq: degreeFreq(style, n), len: 4, vel: 0.9, lead: true });

  // A little rising sixteenth-note run to finish every other phrase.
  if (seed % 2 !== 0) {
    for (let k = 0; k < 4; k++) {
      push({ step: CLOSE_STEP + 2 + Math.floor(k / 2), nudge: (k % 2) * 0.5, inst: "marimba", freq: degreeFreq(style, n + 1 + k), len: 1, vel: 0.5 + k * 0.1 });
    }
  }

  return ev.sort((a, b) => a.step - b.step);
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------

const LOOKAHEAD_S = 0.3;
const TICK_MS = 40;
const PHRASE_ORDER: readonly number[] = [0, 0, 1, 0];
/** Melody echo: a dotted-quarter delay with gentle feedback, darkened each repeat. */
const ECHO_STEPS = 3;
const ECHO_FEEDBACK = 0.3;
const ECHO_WET = 0.32;

export class MusicPlayer {
  private readonly out: GainNode;
  private readonly leadBus: GainNode;
  private readonly echo: DelayNode;
  private timer: ReturnType<typeof setInterval> | null = null;
  private phrases: MusicEvent[][][] = [];
  private seed: number;
  private step = 0;
  private loop = 0;
  private next = 0;
  private rush = false;

  constructor(
    private readonly ctx: AudioContext,
    private readonly synth: Synth,
    dest: AudioNode,
    readonly style: MusicStyle,
    seed: number,
  ) {
    this.seed = seed;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);

    // Lead → dry, and → echo (delay ⇄ lowpassed feedback) → out.
    this.leadBus = ctx.createGain();
    this.leadBus.connect(this.out);
    this.echo = ctx.createDelay(2);
    this.echo.delayTime.value = ECHO_STEPS * this.stepDur;
    const fb = ctx.createGain();
    fb.gain.value = ECHO_FEEDBACK;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2600;
    const wet = ctx.createGain();
    wet.gain.value = ECHO_WET;
    this.leadBus.connect(this.echo);
    this.echo.connect(tone);
    tone.connect(fb);
    fb.connect(this.echo);
    tone.connect(wet);
    wet.connect(this.out);

    this.compose();
  }

  start(fadeS: number): void {
    const t = this.ctx.currentTime;
    this.out.gain.setValueAtTime(0, t);
    this.out.gain.linearRampToValueAtTime(1, t + fadeS);
    this.next = t + 0.1;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(fadeS: number): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const g = this.out.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + fadeS);
    // let the echo tail ring out before tearing down
    setTimeout(
      () => {
        this.leadBus.disconnect();
        this.echo.disconnect();
        this.out.disconnect();
      },
      (fadeS + 2) * 1000,
    );
  }

  setRush(on: boolean): void {
    this.rush = on;
    this.echo.delayTime.setTargetAtTime(ECHO_STEPS * this.stepDur, this.ctx.currentTime, 0.2);
  }

  private get stepDur(): number {
    return 60 / this.style.bpm / 2 / (this.rush ? 1.12 : 1);
  }

  /** Two phrases indexed by step, so scheduling is a lookup. */
  private compose(): void {
    this.phrases = [0, 1].map((k) => {
      const byStep: MusicEvent[][] = Array.from({ length: PHRASE_STEPS }, () => []);
      for (const e of composePhrase(this.style, this.seed + k)) byStep[e.step]?.push(e);
      return byStep;
    });
  }

  private tick(): void {
    const now = this.ctx.currentTime;
    // After a long suspend the clock may have lagged; skip ahead instead of bursting.
    if (this.next < now - 0.2) this.next = now + 0.05;
    while (this.next < now + LOOKAHEAD_S) {
      this.playStep(this.next - now);
      this.next += this.stepDur;
      this.step += 1;
      if (this.step >= PHRASE_STEPS) {
        this.step = 0;
        this.loop += 1;
        if (this.loop % 8 === 0) {
          this.seed += 2;
          this.compose();
        }
      }
    }
  }

  private playStep(delay: number): void {
    const phrase = this.phrases[PHRASE_ORDER[this.loop % PHRASE_ORDER.length] ?? 0];
    const sd = this.stepDur;
    const swing = this.step % 2 === 1 ? this.style.swing * sd : 0;
    for (const e of phrase?.[this.step] ?? []) {
      this.voice(e, e.len * sd, delay + swing + (e.nudge ?? 0) * sd);
    }
    if (this.rush) {
      // Rush hour: a busier shaker and extra claps drive the groove.
      this.voice({ step: this.step, inst: "hat", freq: 0, len: 1, vel: this.step % 2 === 0 ? 0.8 : 0.5 }, sd, delay + swing);
      if (this.step % 4 === 3) this.voice({ step: this.step, inst: "clap", freq: 0, len: 1, vel: 0.6 }, sd, delay + swing);
    }
  }

  /** Stereo place for a pitched voice: low notes centre, high notes spread out like a gamelan row. */
  private pitchPan(f: number, width: number): readonly [number, number] {
    const p = clamp((Math.log2(f / this.style.root) - 1) * width, -0.7, 0.7);
    return [p, p];
  }

  private voice(e: MusicEvent, dur: number, delay: number): void {
    const s = this.synth;
    const d = e.lead ? this.leadBus : this.out;
    const { freq: f, vel } = e;
    switch (e.inst) {
      case "bass":
        s.note({ f0: f, dur: Math.max(0.12, dur * 0.8), peak: 0.16 * vel, type: "triangle", lp: 600, attack: 0.006, delay }, d);
        break;
      case "pad": {
        // Two slightly detuned voices, one each side: a wide, warm chord.
        const o = { dur: dur * 1.02, peak: 0.018 * vel, type: "triangle" as const, lp: 1400, attack: dur * 0.3, delay };
        s.note({ ...o, f0: f * 0.998, pan: [-0.5, -0.5] }, d);
        s.note({ ...o, f0: f * 1.002, pan: [0.5, 0.5] }, d);
        break;
      }
      case "pluck": {
        const pan: readonly [number, number] = e.lead ? [-0.2, -0.2] : [0.35, 0.35];
        s.note({ f0: f, dur: Math.min(0.55, dur + 0.2), peak: (e.lead ? 0.075 : 0.045) * vel, type: "triangle", attack: 0.003, pan, delay }, d);
        s.note({ f0: f * 2, dur: 0.16, peak: 0.015 * vel, attack: 0.002, pan, delay }, d);
        break;
      }
      case "bell": {
        const pan = this.pitchPan(f, 0.5);
        s.note({ f0: f, dur: 1.1, peak: 0.06 * vel, attack: 0.002, pan, delay }, d);
        s.note({ f0: f * 2.76, dur: 0.3, peak: 0.012 * vel, attack: 0.002, pan, delay }, d);
        if (this.style.ombak) s.note({ f0: f + 5, dur: 1.1, peak: 0.04 * vel, attack: 0.002, pan: [-pan[0], -pan[1]], delay }, d);
        break;
      }
      case "flute":
        s.note({ f0: f * 0.985, f1: f, dur: Math.max(0.25, dur * 1.05), peak: 0.055 * vel, attack: 0.05, vibHz: 6, vibDepth: f * 0.008, pan: [-0.15, -0.15], delay }, d);
        s.sweep({ f0: f * 2, f1: f * 2, q: 2, filter: "bandpass", dur: 0.16, rise: 0.2, peak: 0.012 * vel, pan: [-0.15, -0.15], delay }, d);
        break;
      case "marimba": {
        // Kolintang: woody sine with a quick bright overtone.
        const side = e.step % 2 === 0 ? 0.45 : -0.45;
        const pan: readonly [number, number] = [side, side];
        s.note({ f0: f, dur: 0.45, peak: 0.07 * vel, attack: 0.002, pan, delay }, d);
        s.note({ f0: f * 4, dur: 0.06, peak: 0.02 * vel, attack: 0.001, pan, delay }, d);
        break;
      }
      case "kendangLo":
        s.note({ f0: 130, f1: 70, dur: 0.2, peak: 0.2 * vel, attack: 0.003, pan: [-0.05, -0.05], delay }, d);
        break;
      case "kendangHi":
        s.sweep({ f0: 2300, f1: 1700, q: 3, filter: "bandpass", dur: 0.05, rise: 0.1, peak: 0.15 * vel, pan: [0.2, 0.2], delay }, d);
        s.note({ f0: 360, f1: 270, dur: 0.07, peak: 0.05 * vel, attack: 0.002, pan: [0.2, 0.2], delay }, d);
        break;
      case "hat":
        s.sweep({ f0: 7500, f1: 7000, q: 0.7, filter: "highpass", dur: 0.04, rise: 0.1, peak: 0.035 * vel, pan: [0.3, 0.3], delay }, d);
        break;
      case "clap":
        // A few hands clapping slightly apart.
        for (const [k, p] of [
          [0, -0.25],
          [0.012, 0.2],
          [0.024, 0],
        ] as const) {
          s.sweep({ f0: 1500, f1: 1200, q: 1.2, filter: "bandpass", dur: 0.06, rise: 0.05, peak: 0.08 * vel, pan: [p, p], delay: delay + k }, d);
        }
        break;
      case "gong":
        s.note({ f0: f, dur: 4.5, peak: 0.13 * vel, attack: 0.02, vibHz: 0.9, vibDepth: 1.2, delay }, d);
        s.note({ f0: f * 2.02, dur: 3, peak: 0.035 * vel, attack: 0.02, delay }, d);
        break;
      case "kenong": {
        const pan = this.pitchPan(f * 2, 0.4);
        s.note({ f0: f, dur: 1.2, peak: 0.045 * vel, attack: 0.004, pan, delay }, d);
        s.note({ f0: f * 3.01, dur: 0.35, peak: 0.008 * vel, attack: 0.002, pan, delay }, d);
        break;
      }
    }
  }
}
