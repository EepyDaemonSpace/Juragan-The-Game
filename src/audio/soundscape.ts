/**
 * Procedural Web Audio soundscape: background music, per-location ambient
 * beds, live street traffic and short SFX one-shots for every game action.
 * Everything is synthesised at runtime (no audio files).
 *
 * Signal flow: voice → bus (music / bed / street / sfx) → master → compressor → speakers.
 * Mute is the master gain, so nothing has to restart.
 *
 * Every export is a safe no-op when Web Audio is unavailable (node, vitest,
 * very old browsers). Browsers keep the AudioContext suspended until a user
 * gesture, so the context is resumed on pointerdown/keydown.
 */

import { MusicPlayer, STYLES, musicStyleFor } from "./music";
import { Synth, clamp, makeImpulse, makeNoise, type NoteOpts, type Rig, type SweepOpts } from "./synth";
import { HORN_CHANCE, PASS_DURATION_S, playPass, vehicleFamily, type VehicleFamily } from "./traffic";

export type SfxName =
  // kitchen and floor
  | "coin"
  | "order"
  | "sizzle"
  | "grill"
  | "pour"
  | "simmer"
  | "chop"
  | "ready"
  | "serve"
  | "arrive"
  | "eat"
  | "cashier"
  | "tipPop"
  | "tip"
  // events and progress
  | "build"
  | "rush"
  | "rushEnd"
  | "hire"
  | "upgrade"
  | "levelup"
  | "goal"
  | "fanfare"
  | "travel"
  // interface
  | "click"
  | "open"
  | "close"
  | "deny"
  // street life
  | "shutter"
  | "flock"
  | "meow"
  | "cluck"
  | "neigh"
  | "coo"
  | "monkey"
  | "deer";

export type BedKey =
  | "kemang"
  | "monas"
  | "kotatua"
  | "ancol"
  | "city"
  | "farm"
  | "temple"
  | "harbour"
  | "beach"
  | "cliff"
  | "jungle"
  | "default";

export interface SfxOpts {
  /** Stereo position -1..1. */
  readonly pan?: number;
  /** Loudness multiplier 0..1. */
  readonly gain?: number;
}

/** Player volume channels; ambience covers the location beds and street traffic. */
export type VolumeChannel = "master" | "music" | "sfx" | "ambient";
export type Volumes = Readonly<Record<VolumeChannel, number>>;
export const VOLUME_CHANNELS: readonly VolumeChannel[] = ["master", "music", "sfx", "ambient"];
export const DEFAULT_VOLUMES: Volumes = { master: 1, music: 1, sfx: 1, ambient: 1 };

const STORAGE_KEY = "wm.sound";
const MUSIC_STORAGE_KEY = "wm.music";
const VOLUME_STORAGE_KEY = "wm.volume";
const MASTER_LEVEL = 0.9;
const BED_BUS_LEVEL = 0.35;
const SFX_BUS_LEVEL = 0.5;
const MUSIC_BUS_LEVEL = 0.34;
const MUSIC_REVERB_WET = 0.35;
const STREET_BUS_LEVEL = 0.55;
const BED_FADE_S = 1.5;
const MUSIC_FADE_S = 2;
const MAX_SFX_VOICES = 14;
const MAX_TRAFFIC_VOICES = 5;

export const SFX_MIN_GAP_MS: Readonly<Record<SfxName, number>> = {
  coin: 60,
  order: 120,
  sizzle: 400,
  grill: 500,
  pour: 400,
  simmer: 500,
  chop: 400,
  ready: 250,
  serve: 150,
  arrive: 400,
  eat: 350,
  cashier: 300,
  tipPop: 200,
  tip: 150,
  build: 80,
  rush: 300,
  rushEnd: 300,
  hire: 200,
  upgrade: 150,
  levelup: 400,
  goal: 400,
  fanfare: 800,
  travel: 300,
  click: 40,
  open: 80,
  close: 80,
  deny: 200,
  shutter: 300,
  flock: 1500,
  meow: 2500,
  cluck: 2000,
  neigh: 4000,
  coo: 1500,
  monkey: 2500,
  deer: 5000,
};

export const SFX_DURATION_S: Readonly<Record<SfxName, number>> = {
  coin: 0.5,
  order: 1.2,
  sizzle: 0.8,
  grill: 1.2,
  pour: 1.1,
  simmer: 1.2,
  chop: 0.7,
  ready: 1.1,
  serve: 0.3,
  arrive: 1.0,
  eat: 0.3,
  cashier: 0.9,
  tipPop: 0.15,
  tip: 0.8,
  build: 0.4,
  rush: 0.7,
  rushEnd: 0.8,
  hire: 0.5,
  upgrade: 0.7,
  levelup: 1.1,
  goal: 1.3,
  fanfare: 2.2,
  travel: 0.9,
  click: 0.06,
  open: 0.2,
  close: 0.2,
  deny: 0.4,
  shutter: 0.2,
  flock: 1.0,
  meow: 0.7,
  cluck: 0.8,
  neigh: 1.2,
  coo: 0.9,
  monkey: 0.8,
  deer: 0.7,
};

const TRAFFIC_GAPS: Readonly<Record<VehicleFamily, number>> = {
  car: 180,
  motor: 150,
  bajaj: 300,
  bus: 900,
  truck: 900,
  becak: 400,
  andong: 600,
  bike: 400,
};

// ---------------------------------------------------------------------------
// Pure helpers (unit tested)
// ---------------------------------------------------------------------------

const BED_FOR_LOCATION: Readonly<Record<string, BedKey>> = {
  kemang: "kemang",
  monas: "monas",
  kotatua: "kotatua",
  ancol: "ancol",
  dago: "city",
  braga: "city",
  malioboro: "city",
  tunjungan: "city",
  lembang: "farm",
  kraton: "temple",
  prambanan: "temple",
  perak: "harbour",
  kenjeran: "beach",
  seminyak: "beach",
  uluwatu: "cliff",
  ubud: "jungle",
};

/** Maps a location id to the ambient bed that should play for it. */
export function resolveBedKey(id: string): BedKey {
  return Object.prototype.hasOwnProperty.call(BED_FOR_LOCATION, id) ? (BED_FOR_LOCATION[id] ?? "default") : "default";
}

/** Slider position 0..1 to gain: squared, so equal slider steps sound like equal loudness steps. */
export function volumeGain(v: number): number {
  const c = Number.isFinite(v) ? clamp(v, 0, 1) : 1;
  return c * c;
}

/** Reads stored volumes, keeping defaults for anything missing or malformed. */
export function parseVolumes(raw: string | null | undefined): Volumes {
  if (!raw) return DEFAULT_VOLUMES;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    console.debug("[soundscape] bad stored volumes", err);
    return DEFAULT_VOLUMES;
  }
  if (typeof data !== "object" || data === null) return DEFAULT_VOLUMES;
  const rec = data as Record<string, unknown>;
  const out: Record<VolumeChannel, number> = { ...DEFAULT_VOLUMES };
  for (const ch of VOLUME_CHANNELS) {
    const v = rec[ch];
    if (typeof v === "number" && Number.isFinite(v)) out[ch] = clamp(v, 0, 1);
  }
  return out;
}

/** Random delay in milliseconds between minS and maxS seconds. */
export function nextDelayMs(rand: () => number, minS: number, maxS: number): number {
  return (minS + rand() * (maxS - minS)) * 1000;
}

/** Loudness of the continuous traffic hum for a number of motor vehicles in view. */
export function trafficHumLevel(motorInView: number): number {
  if (motorInView <= 0) return 0;
  return clamp(0.08 + 0.05 * motorInView, 0, 0.55);
}

/**
 * Caps simultaneous voices and enforces a minimum gap between starts of the
 * same sound. Time is in milliseconds, supplied by the caller.
 */
export class VoiceLimiter<K extends string = SfxName> {
  private readonly lastStart = new Map<K, number>();
  private voices = 0;

  constructor(
    private readonly maxVoices: number,
    private readonly minGapMs: Readonly<Record<K, number>>,
  ) {}

  tryAcquire(name: K, nowMs: number): boolean {
    if (this.voices >= this.maxVoices) return false;
    const last = this.lastStart.get(name);
    const gap = this.minGapMs[name];
    if (last !== undefined && nowMs - last < gap) return false;
    this.lastStart.set(name, nowMs);
    this.voices += 1;
    return true;
  }

  release(): void {
    this.voices = Math.max(0, this.voices - 1);
  }

  get active(): number {
    return this.voices;
  }
}

// ---------------------------------------------------------------------------
// Engine state
// ---------------------------------------------------------------------------

interface Engine extends Rig {
  readonly master: GainNode;
  readonly sfxBus: GainNode;
  readonly bedBus: GainNode;
  readonly musicBus: GainNode;
  readonly streetBus: GainNode;
  readonly hum: GainNode;
  readonly water: GainNode;
  readonly synth: Synth;
}

interface Bed {
  readonly key: BedKey;
  readonly builder: BedBuilder;
}

let engine: Engine | null = null;
let engineFailed = false;
let soundOn = readFlag(STORAGE_KEY);
let musicOn = readFlag(MUSIC_STORAGE_KEY);
let volumes: Volumes = readVolumes();
let rushOn = false;
let currentId: string | null = null;
let currentBed: Bed | null = null;
let music: MusicPlayer | null = null;
let musicSeed = Math.floor(Math.random() * 1_000_000);
const limiter = new VoiceLimiter<SfxName>(MAX_SFX_VOICES, SFX_MIN_GAP_MS);
const trafficLimiter = new VoiceLimiter<VehicleFamily>(MAX_TRAFFIC_VOICES, TRAFFIC_GAPS);
let gestureListenersInstalled = false;

function readFlag(key: string): boolean {
  try {
    const v = globalThis.localStorage?.getItem(key);
    return v === null || v === undefined ? true : v !== "0";
  } catch (err) {
    console.debug("[soundscape] localStorage read failed", err);
    return true;
  }
}

function readVolumes(): Volumes {
  try {
    return parseVolumes(globalThis.localStorage?.getItem(VOLUME_STORAGE_KEY));
  } catch (err) {
    console.debug("[soundscape] localStorage read failed", err);
    return DEFAULT_VOLUMES;
  }
}

function writeVolumes(v: Volumes): void {
  try {
    globalThis.localStorage?.setItem(VOLUME_STORAGE_KEY, JSON.stringify(v));
  } catch (err) {
    console.debug("[soundscape] localStorage write failed", err);
  }
}

/** Target gain of each bus for the current volumes and mute state. */
function busTargets(): Readonly<Record<"master" | "music" | "sfx" | "bed" | "street", number>> {
  const amb = volumeGain(volumes.ambient);
  return {
    master: soundOn ? MASTER_LEVEL * volumeGain(volumes.master) : 0,
    music: MUSIC_BUS_LEVEL * volumeGain(volumes.music),
    sfx: SFX_BUS_LEVEL * volumeGain(volumes.sfx),
    bed: BED_BUS_LEVEL * amb,
    street: STREET_BUS_LEVEL * amb,
  };
}

/** Glides every bus to its target (a short ramp so dragging a slider doesn't zipper). */
function applyVolumes(e: Engine): void {
  const t = e.ctx.currentTime;
  const g = busTargets();
  const glide = (p: AudioParam, v: number): void => {
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.setTargetAtTime(v, t, 0.03);
  };
  glide(e.master.gain, g.master);
  glide(e.musicBus.gain, g.music);
  glide(e.sfxBus.gain, g.sfx);
  glide(e.bedBus.gain, g.bed);
  glide(e.streetBus.gain, g.street);
}

function writeFlag(key: string, on: boolean): void {
  try {
    globalThis.localStorage?.setItem(key, on ? "1" : "0");
  } catch (err) {
    console.debug("[soundscape] localStorage write failed", err);
  }
}

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

type ContextCtor = typeof AudioContext;

function getContextCtor(): ContextCtor | null {
  const g = globalThis as unknown as {
    AudioContext?: ContextCtor;
    webkitAudioContext?: ContextCtor;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function bus(ctx: AudioContext, level: number, dest: AudioNode): GainNode {
  const g = ctx.createGain();
  g.gain.value = level;
  g.connect(dest);
  return g;
}

/**
 * The music bus (its gain is the music volume) feeding `dest` dry and through
 * a roomy reverb, so the band sounds like it plays in a space rather than in
 * your ear. Falls back to dry only if the convolver can't be built.
 */
function musicChain(ctx: AudioContext, level: number, dest: AudioNode): GainNode {
  const g = bus(ctx, level, dest);
  try {
    const verb = ctx.createConvolver();
    verb.buffer = makeImpulse(ctx, 2.4, 3);
    const lowCut = ctx.createBiquadFilter();
    lowCut.type = "highpass";
    lowCut.frequency.value = 220; // keep the bass and kendang out of the tail
    const wet = ctx.createGain();
    wet.gain.value = MUSIC_REVERB_WET;
    g.connect(lowCut);
    lowCut.connect(verb);
    verb.connect(wet);
    wet.connect(dest);
  } catch (err) {
    console.debug("[soundscape] music reverb unavailable", err);
  }
  return g;
}

/** A continuous filtered noise loop feeding `dest` through its own (initially silent) gain. */
function streetLoop(rig: Rig, kind: "brown" | "white", filter: BiquadFilterType, freq: number, q: number, dest: AudioNode): GainNode {
  const ctx = rig.ctx;
  const src = ctx.createBufferSource();
  src.buffer = kind === "brown" ? rig.brown : rig.white;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = 0;
  src.connect(f);
  f.connect(g);
  g.connect(dest);
  src.start(ctx.currentTime, Math.random() * 1.5);
  return g;
}

function ensureEngine(): Engine | null {
  if (engine) return engine;
  if (engineFailed) return null;
  const Ctor = getContextCtor();
  if (!Ctor) {
    engineFailed = true;
    return null;
  }
  try {
    const ctx = new Ctor();
    const levels = busTargets();
    const master = ctx.createGain();
    master.gain.value = levels.master;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    master.connect(comp);
    comp.connect(ctx.destination);
    const rig: Rig = {
      ctx,
      brown: makeNoise(ctx, "brown"),
      white: makeNoise(ctx, "white"),
    };
    const streetBus = bus(ctx, levels.street, master);
    engine = {
      ...rig,
      master,
      sfxBus: bus(ctx, levels.sfx, master),
      bedBus: bus(ctx, levels.bed, master),
      musicBus: musicChain(ctx, levels.music, master),
      streetBus,
      hum: streetLoop(rig, "brown", "lowpass", 330, 0.6, streetBus),
      water: streetLoop(rig, "white", "bandpass", 1900, 0.5, streetBus),
      synth: new Synth(rig),
    };
    return engine;
  } catch (err) {
    console.debug("[soundscape] Web Audio unavailable", err);
    engineFailed = true;
    return null;
  }
}

// ---------------------------------------------------------------------------
// Ambient bed builder
// ---------------------------------------------------------------------------

interface LoopNodes {
  readonly filter: BiquadFilterNode;
  readonly gain: GainNode;
}

class BedBuilder {
  readonly nodes: AudioScheduledSourceNode[] = [];
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly synth: Synth;
  alive = true;

  constructor(
    private readonly rig: Rig,
    readonly out: GainNode,
    private readonly isOn: () => boolean,
  ) {
    this.synth = new Synth(rig);
  }

  range(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  panPos(): [number, number] {
    const p = this.range(-0.7, 0.7);
    return [p, p];
  }

  /** Continuous filtered noise loop, started now. */
  loop(kind: "brown" | "white", filter: BiquadFilterType, freq: number, q: number, gain: number): LoopNodes {
    const ctx = this.rig.ctx;
    const src = ctx.createBufferSource();
    src.buffer = kind === "brown" ? this.rig.brown : this.rig.white;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f);
    f.connect(g);
    g.connect(this.out);
    src.start(ctx.currentTime, Math.random() * 1.5);
    this.nodes.push(src);
    return { filter: f, gain: g };
  }

  /** Continuous sine/triangle tone, started now. */
  drone(type: OscillatorType, freq: number, gain: number): void {
    const ctx = this.rig.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    osc.connect(g);
    g.connect(this.out);
    osc.start();
    this.nodes.push(osc);
  }

  /** Slow sine LFO modulating an AudioParam with a given depth. */
  lfo(param: AudioParam, rateHz: number, depth: number): void {
    const ctx = this.rig.ctx;
    const osc = ctx.createOscillator();
    osc.frequency.value = rateHz;
    const g = ctx.createGain();
    g.gain.value = depth;
    osc.connect(g);
    g.connect(param);
    osc.start();
    this.nodes.push(osc);
  }

  /** Chord pad (sine stack through a lowpass). Returns a function that glides to new chords. */
  pad(gain: number, initial: readonly number[]): (freqs: readonly number[]) => void {
    const ctx = this.rig.ctx;
    const g = ctx.createGain();
    g.gain.value = gain;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    g.connect(lp);
    lp.connect(this.out);
    const oscs = initial.map((f) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      o.connect(g);
      o.start();
      this.nodes.push(o);
      return o;
    });
    return (freqs: readonly number[]): void => {
      const t = ctx.currentTime;
      oscs.forEach((o, i) => {
        const f = freqs[i];
        if (f !== undefined) o.frequency.setTargetAtTime(f, t, 1.5);
      });
    };
  }

  /** Recurring event with a random interval. Paused (but still re-armed) while sound is off. */
  every(minS: number, maxS: number, fn: () => void, firstS: number = this.range(0, maxS)): void {
    const arm = (delayS: number): void => {
      const id = setTimeout(() => {
        this.timers.delete(id);
        if (!this.alive) return;
        if (this.isOn()) {
          try {
            fn();
          } catch (err) {
            console.debug("[soundscape] bed event failed", err);
          }
        }
        arm(this.range(minS, maxS));
      }, delayS * 1000);
      this.timers.add(id);
    };
    arm(firstS);
  }

  note(o: NoteOpts): void {
    this.synth.note(o, this.out);
  }

  sweep(o: SweepOpts): void {
    this.synth.sweep(o, this.out);
  }

  /** Distant vehicle pass: bandpass noise sweeping in frequency and across the stereo field. */
  pass(dur: number, from: number, to: number, q: number, peak: number): void {
    const d = Math.random() < 0.5 ? -1 : 1;
    this.sweep({ f0: from, f1: to, q, filter: "bandpass", dur, peak, pan: [-0.8 * d, 0.8 * d] });
  }

  horn(freqs: readonly [number, number], delay: number): void {
    const pan = this.panPos();
    for (const f of freqs) {
      this.note({ f0: f, dur: 0.6, peak: 0.02, type: "square", lp: 1500, delay, pan });
    }
  }

  chirps(): void {
    const n = 2 + Math.floor(Math.random() * 2);
    const pan = this.panPos();
    for (let k = 0; k < n; k++) {
      this.note({
        f0: this.range(2800, 3200),
        f1: this.range(3300, 3800),
        dur: 0.12,
        peak: 0.025,
        delay: k * 0.16 + this.range(0, 0.05),
        pan,
      });
    }
  }

  /** Night insects: a pulsing high tone. */
  crickets(gain: number): void {
    this.every(2, 5, () => {
      const pan = this.panPos();
      const f = this.range(4200, 4800);
      this.note({ f0: f, dur: this.range(0.8, 1.6), peak: gain, amHz: this.range(28, 40), amDepth: 1, attack: 0.1, pan });
    });
  }

  /** Waves: brown noise swelling on a slow period with a sweeping lowpass. */
  surf(periodS: number, gain: number, depth: number): void {
    const waves = this.loop("brown", "lowpass", 500, 0.5, gain);
    this.lfo(waves.gain.gain, 1 / periodS, depth);
    this.lfo(waves.filter.frequency, 1 / periodS, 220);
  }

  gulls(minS: number, maxS: number): void {
    this.every(minS, maxS, () => {
      const pan = this.panPos();
      this.note({ f0: 1200, f1: 1700, dur: 0.6, peak: 0.05, type: "triangle", vibHz: 22, vibDepth: 40, pan });
      this.note({ f0: 1700, f1: 1300, dur: 0.4, peak: 0.04, type: "triangle", vibHz: 22, vibDepth: 40, delay: 0.65, pan });
    });
  }

  /** Street vendors: the bakso seller's bowl knock "tok-tok" or the es dung-dung chime. */
  vendors(minS: number, maxS: number): void {
    this.every(minS, maxS, () => {
      const pan = this.panPos();
      if (Math.random() < 0.5) {
        for (let k = 0; k < 4; k++) {
          this.sweep({ f0: 1300, f1: 1200, q: 8, filter: "bandpass", dur: 0.06, rise: 0.1, peak: 0.22, delay: k * 0.18, pan });
        }
      } else {
        [1046.5, 1318.5, 1046.5, 1568].forEach((f, i) => this.note({ f0: f, dur: 0.3, peak: 0.025, type: "triangle", delay: i * 0.2, pan }));
      }
    });
  }

  stop(fadeS: number): void {
    this.alive = false;
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    const gain = this.out.gain;
    const t = this.rig.ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value, t);
    gain.linearRampToValueAtTime(0, t + fadeS);
    setTimeout(
      () => {
        for (const n of this.nodes) {
          try {
            n.stop();
          } catch (err) {
            console.debug("[soundscape] stop failed", err);
          }
        }
        this.out.disconnect();
      },
      (fadeS + 0.2) * 1000,
    );
  }
}

// --- Bed definitions ------------------------------------------------------
// Close-by vehicles are voiced live from the screen (see vehiclePass); beds
// only carry the distant city and the character of each place.

function buildMonas(b: BedBuilder): void {
  // Steady distant traffic wash with slow swells, plus air.
  const wash = b.loop("brown", "lowpass", 420, 0.6, 0.5);
  b.lfo(wash.gain.gain, 0.06, 0.2);
  const air = b.loop("white", "bandpass", 2200, 0.5, 0.01);
  b.lfo(air.gain.gain, 0.03, 0.004);
  b.every(25, 45, () => b.pass(3.5, 260, 700, 1.2, 0.06));
  b.every(40, 70, () => b.horn([400, 406], 0));
  b.every(3, 7, () => b.chirps());
  // Distant KRL train: low rumble and a two-tone horn.
  b.every(60, 90, () => {
    const d = Math.random() < 0.5 ? -1 : 1;
    b.sweep({ f0: 160, f1: 110, q: 0.7, filter: "lowpass", dur: 7, peak: 0.3, pan: [-0.5 * d, 0.5 * d] });
    b.horn([330, 415], 1.0);
    b.horn([330, 415], 4.0);
  });
}

function buildKotatua(b: BedBuilder): void {
  // Kali Besar water lapping the pilings.
  const water = b.loop("brown", "lowpass", 320, 0.5, 0.45);
  b.lfo(water.gain.gain, 0.12, 0.15);
  b.lfo(water.filter.frequency, 0.08, 60);
  // Very low café murmur.
  const murmur = b.loop("white", "bandpass", 700, 0.8, 0.012);
  b.lfo(murmur.gain.gain, 0.3, 0.006);
  // Bicycle (onthel) bell.
  b.every(15, 30, () => {
    const pan = b.panPos();
    b.note({ f0: 2400, dur: 1.2, peak: 0.07, pan });
    b.note({ f0: 3100, dur: 1.0, peak: 0.035, delay: 0.05, pan });
  });
  // Footsteps on stone.
  b.every(8, 14, () => {
    for (const d of [0, 0.35]) {
      b.sweep({ f0: 900, f1: 800, q: 1, filter: "bandpass", dur: 0.05, peak: 0.1, delay: d });
    }
  });
}

function buildKemang(b: BedBuilder): void {
  // Busy café street crowd.
  const crowd = b.loop("brown", "bandpass", 800, 0.6, 0.1);
  b.lfo(crowd.gain.gain, 0.2, 0.04);
  // Neon buzz.
  b.drone("sine", 100, 0.004);
  b.drone("sine", 200, 0.0015);
  // Glass clink.
  b.every(15, 25, () => {
    const pan = b.panPos();
    b.note({ f0: 2400, dur: 0.25, peak: 0.05, type: "triangle", pan });
    b.note({ f0: 3200, dur: 0.2, peak: 0.03, type: "triangle", delay: 0.02, pan });
  });
  // Crowd chatter bursts.
  b.every(4, 8, () => {
    b.sweep({ f0: 900, f1: 1200, q: 0.8, filter: "bandpass", dur: 1.5, peak: 0.05, pan: b.panPos() });
  });
  // Mall PA chime.
  b.every(30, 50, () => {
    b.note({ f0: 1046.5, dur: 0.6, peak: 0.04 });
    b.note({ f0: 1318.5, dur: 0.6, peak: 0.03, delay: 0.25 });
  });
  b.vendors(35, 60);
}

function buildAncol(b: BedBuilder): void {
  b.surf(9, 0.55, 0.3);
  const wind = b.loop("white", "bandpass", 600, 0.5, 0.035);
  b.lfo(wind.gain.gain, 0.05, 0.02);
  b.gulls(8, 15);
  // Fairground calliope fragment (original arpeggio).
  b.every(20, 40, () => {
    const pan = b.panPos();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      b.note({ f0: f, dur: 0.4, peak: 0.025, type: "triangle", delay: i * 0.18, pan });
    });
  });
  // Faint roller-coaster screams from filtered noise.
  b.every(45, 70, () => {
    b.sweep({ f0: 1400, f1: 2600, q: 3, filter: "bandpass", dur: 1.6, peak: 0.05, pan: b.panPos() });
  });
  // Rare boat horn.
  b.every(90, 150, () => {
    b.note({ f0: 196, dur: 1.6, peak: 0.04, type: "sawtooth", lp: 700 });
    b.note({ f0: 247, dur: 1.6, peak: 0.03, type: "sawtooth", lp: 700 });
  });
}

function buildCity(b: BedBuilder): void {
  // Shopping street: crowd murmur, pigeons, vendors, the odd shop jingle.
  const town = b.loop("brown", "lowpass", 520, 0.5, 0.3);
  b.lfo(town.gain.gain, 0.05, 0.08);
  const crowd = b.loop("brown", "bandpass", 850, 0.6, 0.07);
  b.lfo(crowd.gain.gain, 0.17, 0.03);
  b.every(5, 9, () => b.sweep({ f0: 850, f1: 1150, q: 0.8, filter: "bandpass", dur: 1.4, peak: 0.04, pan: b.panPos() }));
  b.every(4, 8, () => b.chirps());
  b.vendors(20, 40);
  // Minimarket door chime.
  b.every(30, 55, () => {
    const pan = b.panPos();
    [1318.5, 1046.5].forEach((f, i) => b.note({ f0: f, dur: 0.5, peak: 0.03, delay: i * 0.25, pan }));
  });
}

function buildFarm(b: BedBuilder): void {
  // Cool highland breeze over the fields.
  const wind = b.loop("white", "bandpass", 500, 0.4, 0.05);
  b.lfo(wind.gain.gain, 0.04, 0.03);
  b.lfo(wind.filter.frequency, 0.03, 150);
  b.every(3, 6, () => b.chirps());
  // Cow moo.
  b.every(25, 45, () => {
    const pan = b.panPos();
    b.note({ f0: 150, f1: 115, dur: 1.4, peak: 0.07, type: "sawtooth", lp: 600, attack: 0.25, vibHz: 4, vibDepth: 4, pan });
  });
  // Rooster crow in the distance.
  b.every(40, 80, () => {
    const pan = b.panPos();
    b.note({ f0: 520, f1: 760, dur: 0.35, peak: 0.03, type: "sawtooth", lp: 1800, vibHz: 9, vibDepth: 25, pan });
    b.note({ f0: 760, f1: 440, dur: 0.9, peak: 0.03, type: "sawtooth", lp: 1800, vibHz: 9, vibDepth: 25, delay: 0.35, pan });
  });
  // Angklung shake from a nearby school.
  b.every(45, 75, () => {
    const pan = b.panPos();
    [784, 880, 988].forEach((f, i) => b.note({ f0: f, dur: 0.6, peak: 0.02, type: "triangle", amHz: 14, amDepth: 1, delay: i * 0.4, pan }));
  });
}

function buildTemple(b: BedBuilder): void {
  // Open temple grounds: soft wind, birds, a distant gong and kenong.
  const wind = b.loop("white", "bandpass", 450, 0.4, 0.04);
  b.lfo(wind.gain.gain, 0.03, 0.02);
  const town = b.loop("brown", "lowpass", 380, 0.5, 0.15);
  b.lfo(town.gain.gain, 0.05, 0.05);
  b.every(3, 7, () => b.chirps());
  b.every(35, 60, () => {
    b.note({ f0: 65, dur: 5, peak: 0.08, attack: 0.02, vibHz: 0.9, vibDepth: 1 });
    b.note({ f0: 131, dur: 3, peak: 0.02, attack: 0.02 });
  });
  b.every(15, 30, () => {
    const pan = b.panPos();
    b.sweep({ f0: 900, f1: 800, q: 1, filter: "bandpass", dur: 0.05, peak: 0.08, pan });
    b.sweep({ f0: 900, f1: 800, q: 1, filter: "bandpass", dur: 0.05, peak: 0.08, delay: 0.4, pan });
  });
  b.crickets(0.006);
}

function buildHarbour(b: BedBuilder): void {
  // Tanjung Perak: water slap, cranes, ship horns, gulls.
  const water = b.loop("brown", "lowpass", 300, 0.5, 0.4);
  b.lfo(water.gain.gain, 0.15, 0.12);
  b.drone("sine", 55, 0.008);
  b.gulls(10, 20);
  b.every(50, 90, () => {
    b.note({ f0: 110, dur: 2.5, peak: 0.06, type: "sawtooth", lp: 500, attack: 0.1 });
    b.note({ f0: 138.6, dur: 2.5, peak: 0.04, type: "sawtooth", lp: 500, attack: 0.1 });
  });
  // Container crane clank and chain.
  b.every(12, 25, () => {
    const pan = b.panPos();
    b.note({ f0: 210, f1: 180, dur: 0.5, peak: 0.06, type: "triangle", pan });
    b.note({ f0: 523, dur: 0.6, peak: 0.02, type: "triangle", delay: 0.01, pan });
    for (let k = 0; k < 6; k++) b.sweep({ f0: 3000, f1: 2800, q: 4, filter: "bandpass", dur: 0.03, rise: 0.1, peak: 0.04, delay: 0.6 + k * 0.07, pan });
  });
}

function buildBeach(b: BedBuilder): void {
  b.surf(8, 0.5, 0.28);
  const wind = b.loop("white", "bandpass", 700, 0.5, 0.03);
  b.lfo(wind.gain.gain, 0.05, 0.015);
  b.gulls(10, 18);
  // Beach-bar chatter and laughter.
  b.every(6, 12, () => b.sweep({ f0: 900, f1: 1300, q: 0.8, filter: "bandpass", dur: 1.2, peak: 0.03, pan: b.panPos() }));
}

function buildCliff(b: BedBuilder): void {
  // Big surf far below, strong wind across the clifftop.
  b.surf(11, 0.65, 0.35);
  const wind = b.loop("white", "bandpass", 450, 0.6, 0.06);
  b.lfo(wind.gain.gain, 0.07, 0.04);
  b.lfo(wind.filter.frequency, 0.05, 200);
  b.gulls(14, 26);
  b.every(30, 50, () => b.note({ f0: 1046.5, dur: 1.4, peak: 0.02, vibHz: 0.8, vibDepth: 2 }));
}

function buildJungle(b: BedBuilder): void {
  // Ubud: rice-field irrigation trickle, frogs, insects, jungle birds.
  const stream = b.loop("white", "bandpass", 2600, 0.7, 0.02);
  b.lfo(stream.gain.gain, 0.4, 0.008);
  b.crickets(0.008);
  b.every(3, 6, () => b.chirps());
  // Frog chorus.
  b.every(4, 9, () => {
    const pan = b.panPos();
    for (let k = 0; k < 3; k++) b.note({ f0: 280, f1: 240, dur: 0.12, peak: 0.04, type: "square", lp: 900, delay: k * 0.22, pan });
  });
  // Tokek gecko call.
  b.every(40, 70, () => {
    const pan = b.panPos();
    for (let k = 0; k < 4; k++) {
      b.note({ f0: 420, f1: 300, dur: 0.18, peak: 0.04, type: "sawtooth", lp: 1200, delay: k * 0.9, pan });
      b.note({ f0: 300, f1: 260, dur: 0.2, peak: 0.03, type: "sawtooth", lp: 1000, delay: k * 0.9 + 0.22, pan });
    }
  });
  // Wind chime in a homestay garden.
  b.every(15, 30, () => {
    const pan = b.panPos();
    [1568, 1760, 2093, 2349].forEach((f) => b.note({ f0: f, dur: 1.4, peak: 0.012, delay: b.range(0, 0.8), pan }));
  });
}

function buildDefault(b: BedBuilder): void {
  // Soft town wash and birds.
  const town = b.loop("brown", "lowpass", 600, 0.5, 0.3);
  b.lfo(town.gain.gain, 0.04, 0.1);
  b.every(3, 6, () => b.chirps());
}

const BED_BUILDERS: Readonly<Record<BedKey, (b: BedBuilder) => void>> = {
  monas: buildMonas,
  kotatua: buildKotatua,
  kemang: buildKemang,
  ancol: buildAncol,
  city: buildCity,
  farm: buildFarm,
  temple: buildTemple,
  harbour: buildHarbour,
  beach: buildBeach,
  cliff: buildCliff,
  jungle: buildJungle,
  default: buildDefault,
};

// ---------------------------------------------------------------------------
// SFX definitions
// ---------------------------------------------------------------------------

type Pan = readonly [number, number] | undefined;
type SfxBuilder = (s: Synth, dest: AudioNode, pan: Pan) => void;

function thunk(s: Synth, dest: AudioNode, delay: number, f: number, pan?: Pan): void {
  s.note({ f0: f, f1: f * 0.5, dur: 0.12, peak: 0.45, delay, pan }, dest);
  s.sweep({ f0: 1200, f1: 1200, q: 2, filter: "bandpass", dur: 0.03, peak: 0.25, delay, pan }, dest);
}

function arp(s: Synth, d: AudioNode, freqs: readonly number[], step: number, o: Partial<NoteOpts> = {}): void {
  freqs.forEach((f, i) => s.note({ f0: f, dur: 0.25, peak: 0.16, type: "triangle", ...o, delay: (o.delay ?? 0) + i * step }, d));
}

function chord(s: Synth, d: AudioNode, freqs: readonly number[], o: Partial<NoteOpts> & { dur: number; peak: number }): void {
  for (const f of freqs) s.note({ type: "triangle", ...o, f0: f }, d);
}

const SFX_BUILDERS: Readonly<Record<SfxName, SfxBuilder>> = {
  // --- kitchen and floor ---
  coin: (s, d, pan) => {
    s.note({ f0: 1318.5, dur: 0.2, peak: 0.22, type: "triangle", pan }, d);
    s.note({ f0: 1975.5, dur: 0.32, peak: 0.2, type: "triangle", delay: 0.08, pan }, d);
  },
  order: (s, d, pan) => {
    // Pen on the order pad and a soft "ting".
    for (let k = 0; k < 3; k++) s.sweep({ f0: 4200, f1: 3600, q: 2, filter: "bandpass", dur: 0.06, rise: 0.2, peak: 0.06, delay: k * 0.07, pan }, d);
    s.note({ f0: 880, dur: 0.9, peak: 0.1, delay: 0.22, pan }, d);
  },
  sizzle: (s, d, pan) => {
    s.sweep({ f0: 3800, f1: 3000, q: 0.6, filter: "bandpass", dur: 0.7, peak: 0.22, pan }, d);
    // Wok toss.
    s.sweep({ f0: 600, f1: 300, q: 1.2, filter: "bandpass", dur: 0.15, rise: 0.2, peak: 0.12, delay: 0.25, pan }, d);
  },
  grill: (s, d, pan) => {
    s.sweep({ f0: 3200, f1: 2600, q: 0.5, filter: "bandpass", dur: 1.1, peak: 0.18, pan }, d);
    // Charcoal crackle.
    for (let k = 0; k < 6; k++) {
      s.sweep({ f0: 2500 + Math.random() * 2000, f1: 2000, q: 5, filter: "bandpass", dur: 0.02, rise: 0.1, peak: 0.12, delay: Math.random() * 1.0, pan }, d);
    }
  },
  pour: (s, d, pan) => {
    // Glass filling (resonance rises as it fills), then ice cubes.
    s.sweep({ f0: 500, f1: 1500, q: 3, filter: "bandpass", dur: 0.7, rise: 0.15, peak: 0.12, pan }, d);
    s.note({ f0: 3100, dur: 0.12, peak: 0.06, type: "triangle", delay: 0.75, pan }, d);
    s.note({ f0: 2600, dur: 0.12, peak: 0.05, type: "triangle", delay: 0.86, pan }, d);
  },
  simmer: (s, d, pan) => {
    // Broth bubbling in the pot.
    s.sweep({ f0: 500, f1: 400, q: 0.7, filter: "lowpass", dur: 1.1, peak: 0.08, pan }, d);
    for (let k = 0; k < 6; k++) {
      const f = 250 + Math.random() * 250;
      s.note({ f0: f, f1: f * 1.8, dur: 0.06, peak: 0.07, attack: 0.004, delay: k * 0.15 + Math.random() * 0.08, pan }, d);
    }
  },
  chop: (s, d, pan) => {
    for (let k = 0; k < 4; k++) {
      s.sweep({ f0: 1100, f1: 900, q: 2, filter: "bandpass", dur: 0.04, rise: 0.1, peak: 0.25, delay: k * 0.14, pan }, d);
      s.note({ f0: 190, f1: 120, dur: 0.06, peak: 0.12, delay: k * 0.14, pan }, d);
    }
  },
  ready: (s, d, pan) => {
    // The counter bell at the pass.
    s.note({ f0: 1568, dur: 1.0, peak: 0.14, attack: 0.002, pan }, d);
    s.note({ f0: 1568 * 2.4, dur: 0.4, peak: 0.03, attack: 0.002, pan }, d);
  },
  serve: (s, d, pan) => {
    s.note({ f0: 160, f1: 100, dur: 0.08, peak: 0.2, pan }, d);
    s.note({ f0: 2100, dur: 0.12, peak: 0.08, type: "triangle", delay: 0.01, pan }, d);
    s.note({ f0: 3150, dur: 0.08, peak: 0.04, type: "triangle", delay: 0.02, pan }, d);
  },
  arrive: (s, d, pan) => {
    // Door wind chime.
    s.note({ f0: 1318.5, dur: 0.8, peak: 0.06, attack: 0.003, pan }, d);
    s.note({ f0: 1760, dur: 0.8, peak: 0.05, attack: 0.003, delay: 0.12, pan }, d);
  },
  eat: (s, d, pan) => {
    // Spoon on the plate.
    s.note({ f0: 2900, dur: 0.07, peak: 0.05, type: "triangle", pan }, d);
    s.note({ f0: 3400, dur: 0.06, peak: 0.03, type: "triangle", delay: 0.12, pan }, d);
  },
  cashier: (s, d, pan) => {
    // Register drawer "cha-ching".
    s.sweep({ f0: 5000, f1: 4000, q: 0.8, filter: "highpass", dur: 0.12, rise: 0.1, peak: 0.12, pan }, d);
    arp(s, d, [1318.5, 1975.5, 2637], 0.07, { delay: 0.12, peak: 0.16, pan });
  },
  tipPop: (s, d, pan) => {
    s.note({ f0: 420, f1: 980, dur: 0.1, peak: 0.12, pan }, d);
  },
  tip: (s, d, pan) => {
    arp(s, d, [1318.5, 1568, 1975.5, 2349, 2637], 0.06, { peak: 0.14, pan });
  },

  // --- events and progress ---
  build: (s, d, pan) => {
    thunk(s, d, 0, 220, pan);
    thunk(s, d, 0.14, 260, pan);
  },
  rush: (s, d) => {
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const delay = i * 0.11;
      s.note({ f0: f, dur: 0.25, peak: 0.2, type: "triangle", delay }, d);
      s.sweep({ f0: 2000, f1: 1200, q: 1.5, filter: "bandpass", dur: 0.05, peak: 0.14, delay }, d);
    });
  },
  rushEnd: (s, d) => {
    arp(s, d, [783.99, 659.25, 523.25], 0.14, { peak: 0.12, dur: 0.35 });
  },
  hire: (s, d) => {
    // A cheerful "hai!" up-step.
    s.note({ f0: 523.25, f1: 600, dur: 0.14, peak: 0.12, type: "square", lp: 1800 }, d);
    s.note({ f0: 783.99, f1: 880, dur: 0.25, peak: 0.12, type: "square", lp: 1800, delay: 0.13 }, d);
  },
  upgrade: (s, d) => {
    arp(s, d, [1046.5, 1318.5, 1568, 2093], 0.06, { type: "sine", peak: 0.12, dur: 0.4 });
  },
  levelup: (s, d) => {
    arp(s, d, [523.25, 659.25, 783.99], 0.1, { peak: 0.14 });
    chord(s, d, [1046.5, 1318.5, 1568], { dur: 0.7, peak: 0.08, delay: 0.3 });
  },
  goal: (s, d) => {
    chord(s, d, [523.25, 659.25], { dur: 0.2, peak: 0.1 });
    chord(s, d, [783.99, 987.77], { dur: 0.2, peak: 0.1, delay: 0.18 });
    chord(s, d, [1046.5, 1318.5, 1568], { dur: 0.9, peak: 0.08, delay: 0.36 });
  },
  fanfare: (s, d) => {
    // Brassy opening fanfare with a gong underneath.
    const brass = { type: "sawtooth" as const, lp: 1800, attack: 0.02 };
    [392, 523.25, 659.25].forEach((f, i) => s.note({ ...brass, f0: f, dur: 0.2, peak: 0.08, delay: i * 0.14 }, d));
    chord(s, d, [523.25, 659.25, 783.99, 1046.5], { ...brass, dur: 1.4, peak: 0.05, delay: 0.45 });
    s.note({ f0: 65, dur: 2.0, peak: 0.2, attack: 0.02, vibHz: 0.9, vibDepth: 1.2, delay: 0.45 }, d);
  },
  travel: (s, d) => {
    s.sweep({ f0: 300, f1: 2200, q: 1.2, filter: "bandpass", dur: 0.45, rise: 0.6, peak: 0.16, pan: [-0.6, 0.6] }, d);
    s.sweep({ f0: 2200, f1: 500, q: 1.2, filter: "bandpass", dur: 0.4, rise: 0.2, peak: 0.08, delay: 0.42, pan: [0.6, 0.2] }, d);
  },

  // --- interface ---
  click: (s, d) => {
    s.note({ f0: 1800, dur: 0.03, peak: 0.18 }, d);
  },
  open: (s, d) => {
    s.sweep({ f0: 700, f1: 1700, q: 1.4, filter: "bandpass", dur: 0.14, rise: 0.4, peak: 0.08 }, d);
    s.note({ f0: 620, f1: 930, dur: 0.1, peak: 0.08 }, d);
  },
  close: (s, d) => {
    s.sweep({ f0: 1700, f1: 700, q: 1.4, filter: "bandpass", dur: 0.14, rise: 0.4, peak: 0.07 }, d);
    s.note({ f0: 930, f1: 620, dur: 0.1, peak: 0.07 }, d);
  },
  deny: (s, d) => {
    s.note({ f0: 233, dur: 0.12, peak: 0.1, type: "square", lp: 900 }, d);
    s.note({ f0: 196, dur: 0.2, peak: 0.1, type: "square", lp: 900, delay: 0.13 }, d);
  },

  // --- street life ---
  shutter: (s, d, pan) => {
    s.sweep({ f0: 3500, f1: 3000, q: 1, filter: "highpass", dur: 0.02, rise: 0.1, peak: 0.12, pan }, d);
    s.sweep({ f0: 2500, f1: 2200, q: 1, filter: "bandpass", dur: 0.03, rise: 0.1, peak: 0.1, delay: 0.07, pan }, d);
  },
  flock: (s, d, pan) => {
    // Wing flutter as a flock takes off.
    for (let k = 0; k < 10; k++) {
      s.sweep({ f0: 1200, f1: 900, q: 1, filter: "bandpass", dur: 0.06, rise: 0.2, peak: 0.07 * (1 - k / 12), delay: k * 0.07, pan }, d);
    }
  },
  meow: (s, d, pan) => {
    const o = { type: "triangle" as const, lp: 2600, vibHz: 6, vibDepth: 15, pan };
    s.note({ ...o, f0: 520, f1: 820, dur: 0.25, peak: 0.06, attack: 0.05 }, d);
    s.note({ ...o, f0: 820, f1: 480, dur: 0.35, peak: 0.06, delay: 0.22 }, d);
  },
  cluck: (s, d, pan) => {
    [0, 0.14, 0.28, 0.5].forEach((t, i) => {
      s.note({ f0: i === 3 ? 900 : 700, f1: i === 3 ? 600 : 560, dur: i === 3 ? 0.22 : 0.08, peak: 0.04, type: "square", lp: 1600, delay: t, pan }, d);
    });
  },
  neigh: (s, d, pan) => {
    s.note({ f0: 950, f1: 560, dur: 0.9, peak: 0.04, type: "sawtooth", lp: 2200, vibHz: 9, vibDepth: 60, attack: 0.05, pan }, d);
    s.sweep({ f0: 800, f1: 500, q: 1, filter: "bandpass", dur: 0.25, rise: 0.2, peak: 0.08, delay: 0.85, pan }, d);
  },
  coo: (s, d, pan) => {
    for (const t of [0, 0.45]) s.note({ f0: 430, f1: 380, dur: 0.35, peak: 0.06, amHz: 11, amDepth: 0.8, attack: 0.05, delay: t, pan }, d);
  },
  monkey: (s, d, pan) => {
    for (let k = 0; k < 4; k++) s.note({ f0: 900, f1: 1400, dur: 0.1, peak: 0.04, type: "triangle", delay: k * 0.15, pan }, d);
  },
  deer: (s, d, pan) => {
    s.note({ f0: 720, f1: 480, dur: 0.5, peak: 0.04, type: "triangle", vibHz: 7, vibDepth: 20, attack: 0.04, pan }, d);
  },
};

// ---------------------------------------------------------------------------
// Beds and music: crossfades
// ---------------------------------------------------------------------------

function startBed(e: Engine, key: BedKey): Bed {
  const ctx = e.ctx;
  const out = ctx.createGain();
  const t = ctx.currentTime;
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(1, t + BED_FADE_S);
  out.connect(e.bedBus);
  const builder = new BedBuilder(e, out, () => soundOn);
  BED_BUILDERS[key](builder);
  return { key, builder };
}

function syncMusic(e: Engine): void {
  if (!musicOn || currentId === null) {
    music?.stop(MUSIC_FADE_S / 2);
    music = null;
    return;
  }
  const style = STYLES[musicStyleFor(currentId)];
  if (music && music.style.id === style.id) return;
  music?.stop(MUSIC_FADE_S);
  musicSeed += 7;
  music = new MusicPlayer(e.ctx, e.synth, e.musicBus, style, musicSeed);
  music.setRush(rushOn);
  music.start(MUSIC_FADE_S);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Crossfades (about 1.5 s) to the ambient bed and city music for a location id. Same id is a no-op. */
export function setLocation(id: string): void {
  if (id === currentId) return;
  currentId = id;
  const e = ensureEngine();
  if (!e) return;
  syncMusic(e);
  const key = resolveBedKey(id);
  if (currentBed && currentBed.key === key) return;
  if (currentBed) currentBed.builder.stop(BED_FADE_S);
  currentBed = startBed(e, key);
}

/** Plays a short synthesised one-shot, rate-limited per name and by a global voice cap. */
export function playSfx(name: SfxName, opts: SfxOpts = {}): void {
  const e = engine;
  if (!e || !soundOn) return;
  if (e.ctx.state !== "running") return;
  if (!limiter.tryAcquire(name, nowMs())) return;
  try {
    const out = e.ctx.createGain();
    out.gain.value = clamp(opts.gain ?? 1, 0, 1);
    out.connect(e.sfxBus);
    const p = opts.pan;
    SFX_BUILDERS[name](e.synth, out, p === undefined ? undefined : [p, p]);
    setTimeout(
      () => {
        out.disconnect();
        limiter.release();
      },
      (SFX_DURATION_S[name] + 0.1) * 1000,
    );
  } catch (err) {
    limiter.release();
    console.debug("[soundscape] sfx failed", name, err);
  }
}

export interface PassRequest {
  /** Stereo position where the vehicle is, -1..1. */
  readonly pan: number;
  /** Screen direction of travel. */
  readonly dir: -1 | 1;
  /** Loudness 0..1. */
  readonly level: number;
}

/** A vehicle drove into view: play its pass-by (and sometimes its horn or bell). */
export function vehiclePass(key: string, req: PassRequest): void {
  const e = engine;
  if (!e || !soundOn || e.ctx.state !== "running") return;
  if (req.level <= 0.02) return;
  const family = vehicleFamily(key);
  if (!trafficLimiter.tryAcquire(family, nowMs())) return;
  try {
    playPass(e.synth, e.streetBus, family, { ...req, horn: Math.random() < HORN_CHANCE[family] });
  } catch (err) {
    console.debug("[soundscape] vehicle pass failed", key, err);
  }
  setTimeout(() => trafficLimiter.release(), PASS_DURATION_S[family] * 1000);
}

/** Continuous street layers: traffic hum from motor vehicles in view, fountain splash. */
export function setStreetLevels(motorInView: number, fountainsInView: number): void {
  const e = engine;
  if (!e) return;
  const t = e.ctx.currentTime;
  e.hum.gain.setTargetAtTime(trafficHumLevel(motorInView), t, 0.8);
  e.water.gain.setTargetAtTime(fountainsInView > 0 ? clamp(0.05 + 0.03 * fountainsInView, 0, 0.14) : 0, t, 0.6);
}

/** Rush hour: the music picks up its tempo and percussion. */
export function setRushMode(on: boolean): void {
  rushOn = on;
  music?.setRush(on);
}

export function setSoundEnabled(on: boolean): void {
  soundOn = on;
  writeFlag(STORAGE_KEY, on);
  const e = engine;
  if (!e) return;
  applyVolumes(e);
  if (on) {
    unlockAudio();
  } else {
    e.ctx.suspend().catch((err: unknown) => {
      console.debug("[soundscape] suspend failed", err);
    });
  }
}

export function isSoundEnabled(): boolean {
  return soundOn;
}

export function setMusicEnabled(on: boolean): void {
  musicOn = on;
  writeFlag(MUSIC_STORAGE_KEY, on);
  const e = engine;
  if (e) syncMusic(e);
}

export function isMusicEnabled(): boolean {
  return musicOn;
}

/** Sets one volume channel (0..1), applies it immediately and remembers it. */
export function setVolume(channel: VolumeChannel, value: number): void {
  const v = Number.isFinite(value) ? clamp(value, 0, 1) : DEFAULT_VOLUMES[channel];
  volumes = { ...volumes, [channel]: v };
  writeVolumes(volumes);
  const e = engine;
  if (e) applyVolumes(e);
}

export function getVolumes(): Volumes {
  return volumes;
}

/** Creates or resumes the AudioContext. Call from a user gesture. */
export function unlockAudio(): void {
  const e = ensureEngine();
  if (!e || !soundOn) return;
  if (e.ctx.state === "running") {
    removeGestureListeners();
    return;
  }
  e.ctx
    .resume()
    .then(() => removeGestureListeners())
    .catch((err: unknown) => {
      console.debug("[soundscape] resume failed", err);
    });
}

/** Pauses audio when the page is hidden and resumes when visible (if sound is on). */
export function setFocus(visible: boolean): void {
  const e = engine;
  if (!e) return;
  if (!visible) {
    if (e.ctx.state === "running") {
      e.ctx.suspend().catch((err: unknown) => {
        console.debug("[soundscape] suspend failed", err);
      });
    }
  } else if (soundOn && e.ctx.state === "suspended") {
    unlockAudio();
  }
}

// ---------------------------------------------------------------------------
// Browser wiring (no-op outside a browser)
// ---------------------------------------------------------------------------

function onGesture(): void {
  unlockAudio();
}

function removeGestureListeners(): void {
  if (!gestureListenersInstalled || typeof window === "undefined") return;
  window.removeEventListener("pointerdown", onGesture);
  window.removeEventListener("keydown", onGesture);
  gestureListenersInstalled = false;
}

function installBrowserListeners(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  window.addEventListener("pointerdown", onGesture, { passive: true });
  window.addEventListener("keydown", onGesture);
  gestureListenersInstalled = true;
  document.addEventListener("visibilitychange", () => {
    setFocus(!document.hidden);
  });
}

installBrowserListeners();
