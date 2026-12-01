/**
 * Procedural Web Audio soundscape: per-location ambient beds and short SFX
 * one-shots. Everything is synthesised at runtime (no audio files).
 *
 * Every export is a safe no-op when Web Audio is unavailable (node, vitest,
 * very old browsers). Browsers keep the AudioContext suspended until a user
 * gesture, so the context is created lazily and resumed on pointerdown/keydown.
 */

export type SfxName = "coin" | "order" | "sizzle" | "build" | "rush" | "click";
export type BedKey = "kemang" | "monas" | "kotatua" | "ancol" | "default";

const STORAGE_KEY = "wm.sound";
const MASTER_LEVEL = 0.9;
const BED_BUS_LEVEL = 0.35;
const SFX_BUS_LEVEL = 0.5;
const BED_FADE_S = 1.5;
const MAX_SFX_VOICES = 12;

const SFX_MIN_GAP_MS: Readonly<Record<SfxName, number>> = {
  coin: 60,
  order: 120,
  sizzle: 200,
  build: 80,
  rush: 300,
  click: 40,
};

const SFX_DURATION_S: Readonly<Record<SfxName, number>> = {
  coin: 0.5,
  order: 1.2,
  sizzle: 0.8,
  build: 0.4,
  rush: 0.7,
  click: 0.06,
};

// ---------------------------------------------------------------------------
// Pure helpers (unit tested)
// ---------------------------------------------------------------------------

/** Maps a location id to the ambient bed that should play for it. */
export function resolveBedKey(id: string): BedKey {
  switch (id) {
    case "kemang":
    case "monas":
    case "kotatua":
    case "ancol":
      return id;
    default:
      return "default";
  }
}

/** Random delay in milliseconds between minS and maxS seconds. */
export function nextDelayMs(rand: () => number, minS: number, maxS: number): number {
  return (minS + rand() * (maxS - minS)) * 1000;
}

/**
 * Caps simultaneous SFX voices and enforces a minimum gap between starts of
 * the same sound. Time is in milliseconds, supplied by the caller.
 */
export class VoiceLimiter {
  private readonly lastStart = new Map<SfxName, number>();
  private voices = 0;

  constructor(
    private readonly maxVoices: number,
    private readonly minGapMs: Readonly<Record<SfxName, number>>,
  ) {}

  tryAcquire(name: SfxName, nowMs: number): boolean {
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

interface Rig {
  readonly ctx: AudioContext;
  readonly brown: AudioBuffer;
  readonly white: AudioBuffer;
}

interface Engine extends Rig {
  readonly master: GainNode;
  readonly sfxBus: GainNode;
  readonly bedBus: GainNode;
  readonly synth: Synth;
}

interface Bed {
  readonly key: BedKey;
  readonly builder: BedBuilder;
}

let engine: Engine | null = null;
let engineFailed = false;
let soundOn = readStoredSound();
let currentId: string | null = null;
let currentBed: Bed | null = null;
const limiter = new VoiceLimiter(MAX_SFX_VOICES, SFX_MIN_GAP_MS);
let gestureListenersInstalled = false;

function readStoredSound(): boolean {
  try {
    const v = globalThis.localStorage?.getItem(STORAGE_KEY);
    return v === null || v === undefined ? true : v !== "0";
  } catch (err) {
    console.debug("[soundscape] localStorage read failed", err);
    return true;
  }
}

function writeStoredSound(on: boolean): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, on ? "1" : "0");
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

/** Seamless noise loop: the last 50 ms are crossfaded into the first 50 ms. */
function makeNoise(ctx: AudioContext, kind: "brown" | "white"): AudioBuffer {
  const sr = ctx.sampleRate;
  const fade = Math.floor(sr * 0.05);
  const total = sr * 2;
  const raw = new Float32Array(total);
  let last = 0;
  for (let i = 0; i < total; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "brown") {
      last = (last + 0.02 * w) / 1.02;
      raw[i] = last * 3.5;
    } else {
      raw[i] = w * 0.5;
    }
  }
  const len = total - fade;
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = raw[i] ?? 0;
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    d[i] = (raw[i] ?? 0) * k + (raw[total - fade + i] ?? 0) * (1 - k);
  }
  return buf;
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
    const master = ctx.createGain();
    master.gain.value = soundOn ? MASTER_LEVEL : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    master.connect(comp);
    comp.connect(ctx.destination);
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_BUS_LEVEL;
    sfxBus.connect(master);
    const bedBus = ctx.createGain();
    bedBus.gain.value = BED_BUS_LEVEL;
    bedBus.connect(master);
    const rig: Rig = {
      ctx,
      brown: makeNoise(ctx, "brown"),
      white: makeNoise(ctx, "white"),
    };
    engine = { ...rig, master, sfxBus, bedBus, synth: new Synth(rig) };
    return engine;
  } catch (err) {
    console.debug("[soundscape] Web Audio unavailable", err);
    engineFailed = true;
    return null;
  }
}

// ---------------------------------------------------------------------------
// Synthesis primitives
// ---------------------------------------------------------------------------

interface NoteOpts {
  f0: number;
  f1?: number;
  dur: number;
  peak: number;
  type?: OscillatorType;
  delay?: number;
  attack?: number;
  lp?: number;
  vibHz?: number;
  vibDepth?: number;
  pan?: readonly [number, number];
}

interface SweepOpts {
  f0: number;
  f1: number;
  q: number;
  filter: BiquadFilterType;
  dur: number;
  peak: number;
  delay?: number;
  pan?: readonly [number, number];
}

function panNode(
  ctx: AudioContext,
  pan: readonly [number, number] | undefined,
  t: number,
  dur: number,
  dest: AudioNode,
): AudioNode {
  if (!pan) return dest;
  const p = ctx.createStereoPanner();
  p.pan.setValueAtTime(pan[0], t);
  p.pan.linearRampToValueAtTime(pan[1], t + Math.max(dur, 0.001));
  p.connect(dest);
  return p;
}

function disconnectOnEnd(src: AudioScheduledSourceNode, chain: readonly AudioNode[]): void {
  src.onended = (): void => {
    for (const n of chain) n.disconnect();
  };
}

class Synth {
  constructor(private readonly rig: Rig) {}

  /** Enveloped oscillator, optional lowpass and vibrato. One-shot; self-disconnects. */
  note(o: NoteOpts, dest: AudioNode): void {
    const ctx = this.rig.ctx;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    const chain: AudioNode[] = [osc];
    if (o.vibHz !== undefined) {
      const v = ctx.createOscillator();
      v.frequency.value = o.vibHz;
      const vg = ctx.createGain();
      vg.gain.value = o.vibDepth ?? 20;
      v.connect(vg);
      vg.connect(osc.frequency);
      v.start(t);
      v.stop(t + o.dur + 0.05);
      disconnectOnEnd(v, [v, vg]);
    }
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(o.peak, t + (o.attack ?? 0.008));
    env.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    osc.connect(env);
    chain.push(env);
    let last: AudioNode = env;
    if (o.lp !== undefined) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.lp;
      env.connect(f);
      chain.push(f);
      last = f;
    }
    const outNode = panNode(ctx, o.pan, t, o.dur, dest);
    last.connect(outNode);
    if (outNode !== dest) chain.push(outNode);
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
    disconnectOnEnd(osc, chain);
  }

  /** Band-limited noise burst with a filter sweep. One-shot; self-disconnects. */
  sweep(o: SweepOpts, dest: AudioNode): void {
    const ctx = this.rig.ctx;
    const t = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.rig.white;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.filter;
    f.Q.value = o.q;
    f.frequency.setValueAtTime(o.f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(o.f1, 1), t + o.dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(o.peak, t + o.dur * 0.3);
    env.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f);
    f.connect(env);
    const outNode = panNode(ctx, o.pan, t, o.dur, dest);
    env.connect(outNode);
    src.start(t, Math.random() * 1.5);
    src.stop(t + o.dur + 0.05);
    const chain: AudioNode[] = [src, f, env];
    if (outNode !== dest) chain.push(outNode);
    disconnectOnEnd(src, chain);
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

  /** Vehicle pass: bandpass noise sweeping in frequency and across the stereo field. */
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

  stop(fadeS: number): void {
    this.alive = false;
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    const gain = this.out.gain;
    const t = this.rig.ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value, t);
    gain.linearRampToValueAtTime(0, t + fadeS);
    setTimeout(() => {
      for (const n of this.nodes) {
        try {
          n.stop();
        } catch (err) {
          console.debug("[soundscape] stop failed", err);
        }
      }
      this.out.disconnect();
    }, (fadeS + 0.2) * 1000);
  }
}

// --- Bed definitions ------------------------------------------------------

function buildMonas(b: BedBuilder): void {
  // Steady distant traffic wash with slow swells, plus air.
  const wash = b.loop("brown", "lowpass", 420, 0.6, 0.6);
  b.lfo(wash.gain.gain, 0.06, 0.2);
  const air = b.loop("white", "bandpass", 2200, 0.5, 0.01);
  b.lfo(air.gain.gain, 0.03, 0.004);
  b.every(5, 10, () => b.pass(b.range(2.5, 4), 260, 900, 1.2, 0.14));
  b.every(25, 45, () => b.pass(1.6, 500, 1800, 2.2, 0.07));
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
  // Short original brass-and-drum motif in a pelog-like set, with kendang taps.
  b.every(50, 90, () => {
    const seq = [293.66, 329.63, 392, 440, 392, 329.63];
    seq.forEach((f, i) => {
      const d = i * 0.32;
      b.note({ f0: f, dur: 0.5, peak: 0.03, type: "sawtooth", lp: 900, delay: d });
      b.sweep({ f0: 180, f1: 120, q: 1, filter: "bandpass", dur: 0.1, peak: 0.18, delay: d });
    });
  });
  // Footsteps on stone.
  b.every(8, 14, () => {
    for (const d of [0, 0.35]) {
      b.sweep({ f0: 900, f1: 800, q: 1, filter: "bandpass", dur: 0.05, peak: 0.1, delay: d });
    }
  });
}

const KEMANG_CHORDS: readonly (readonly number[])[] = [
  [220, 261.63, 329.63, 392],
  [174.61, 220, 261.63, 329.63],
];

function buildKemang(b: BedBuilder): void {
  // Busy café street crowd.
  const crowd = b.loop("brown", "bandpass", 800, 0.6, 0.1);
  b.lfo(crowd.gain.gain, 0.2, 0.04);
  // Neon buzz.
  b.drone("sine", 100, 0.005);
  b.drone("sine", 200, 0.002);
  // Slow two-chord lounge pad.
  const setChord = b.pad(0.012, KEMANG_CHORDS[0] ?? []);
  let chordIndex = 0;
  b.every(
    12,
    12,
    () => {
      chordIndex = 1 - chordIndex;
      setChord(KEMANG_CHORDS[chordIndex] ?? []);
    },
    12,
  );
  // Denser ojek passes.
  b.every(6, 12, () => b.pass(b.range(1.2, 1.8), 700, 2000, 2.5, 0.09));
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
  b.every(20, 20, () => {
    b.note({ f0: 1046.5, dur: 0.6, peak: 0.04 });
    b.note({ f0: 1318.5, dur: 0.6, peak: 0.03, delay: 0.25 });
  });
}

function buildAncol(b: BedBuilder): void {
  // Surf with a slow ~9 s swell and a sweeping lowpass.
  const waves = b.loop("brown", "lowpass", 500, 0.5, 0.55);
  b.lfo(waves.gain.gain, 1 / 9, 0.3);
  b.lfo(waves.filter.frequency, 1 / 9, 220);
  const wind = b.loop("white", "bandpass", 600, 0.5, 0.035);
  b.lfo(wind.gain.gain, 0.05, 0.02);
  // Seagull calls: pitch-swept tones with vibrato.
  b.every(8, 15, () => {
    const pan = b.panPos();
    b.note({ f0: 1200, f1: 1700, dur: 0.6, peak: 0.05, type: "triangle", vibHz: 22, vibDepth: 40, pan });
    b.note({ f0: 1700, f1: 1300, dur: 0.4, peak: 0.04, type: "triangle", vibHz: 22, vibDepth: 40, delay: 0.65, pan });
  });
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
  default: buildDefault,
};

// ---------------------------------------------------------------------------
// SFX definitions
// ---------------------------------------------------------------------------

function thunk(s: Synth, dest: AudioNode, delay: number, f: number): void {
  s.note({ f0: f, f1: f * 0.5, dur: 0.12, peak: 0.45, delay }, dest);
  s.sweep({ f0: 1200, f1: 1200, q: 2, filter: "bandpass", dur: 0.03, peak: 0.25, delay }, dest);
}

const SFX_BUILDERS: Readonly<Record<SfxName, (s: Synth, dest: AudioNode) => void>> = {
  coin: (s, d) => {
    s.note({ f0: 1318.5, dur: 0.2, peak: 0.22, type: "triangle" }, d);
    s.note({ f0: 1975.5, dur: 0.32, peak: 0.2, type: "triangle", delay: 0.08 }, d);
  },
  order: (s, d) => {
    s.note({ f0: 880, dur: 1.1, peak: 0.16 }, d);
    s.note({ f0: 2430, dur: 0.5, peak: 0.04 }, d);
  },
  sizzle: (s, d) => {
    s.sweep({ f0: 3800, f1: 3000, q: 0.6, filter: "bandpass", dur: 0.7, peak: 0.22 }, d);
  },
  build: (s, d) => {
    thunk(s, d, 0, 220);
    thunk(s, d, 0.14, 260);
  },
  rush: (s, d) => {
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const delay = i * 0.11;
      s.note({ f0: f, dur: 0.25, peak: 0.2, type: "triangle", delay }, d);
      s.sweep({ f0: 2000, f1: 1200, q: 1.5, filter: "bandpass", dur: 0.05, peak: 0.14, delay }, d);
    });
  },
  click: (s, d) => {
    s.note({ f0: 1800, dur: 0.03, peak: 0.18 }, d);
  },
};

// ---------------------------------------------------------------------------
// Beds: crossfade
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

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Crossfades (about 1.5 s) to the ambient bed for a location id. Same id is a no-op. */
export function setLocation(id: string): void {
  if (id === currentId) return;
  currentId = id;
  const key = resolveBedKey(id);
  const e = ensureEngine();
  if (!e) return;
  if (currentBed && currentBed.key === key) return;
  if (currentBed) currentBed.builder.stop(BED_FADE_S);
  currentBed = startBed(e, key);
}

/** Plays a short synthesised one-shot, rate-limited per name and by a global voice cap. */
export function playSfx(name: SfxName): void {
  const e = engine;
  if (!e || !soundOn) return;
  if (e.ctx.state !== "running") return;
  if (!limiter.tryAcquire(name, nowMs())) return;
  try {
    const out = e.ctx.createGain();
    out.connect(e.sfxBus);
    SFX_BUILDERS[name](e.synth, out);
    setTimeout(() => {
      out.disconnect();
      limiter.release();
    }, (SFX_DURATION_S[name] + 0.1) * 1000);
  } catch (err) {
    limiter.release();
    console.debug("[soundscape] sfx failed", name, err);
  }
}

export function setSoundEnabled(on: boolean): void {
  soundOn = on;
  writeStoredSound(on);
  const e = engine;
  if (!e) return;
  const t = e.ctx.currentTime;
  e.master.gain.cancelScheduledValues(t);
  e.master.gain.setValueAtTime(e.master.gain.value, t);
  e.master.gain.linearRampToValueAtTime(on ? MASTER_LEVEL : 0, t + 0.05);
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
