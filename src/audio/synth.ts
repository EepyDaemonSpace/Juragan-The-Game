/**
 * Shared Web Audio synthesis primitives: cached noise buffers, an enveloped
 * oscillator voice and a filtered-noise sweep. Every voice is a one-shot that
 * disconnects itself when it ends. Envelopes ramp exponentially to 0.0001,
 * never to 0 (that throws), and never start at full gain (that clicks).
 */

export interface Rig {
  readonly ctx: AudioContext;
  readonly brown: AudioBuffer;
  readonly white: AudioBuffer;
}

export interface NoteOpts {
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
  /** Amplitude LFO (engine putter, tremolo): rate in Hz and depth 0..1. */
  amHz?: number;
  amDepth?: number;
  pan?: readonly [number, number] | undefined;
}

export interface SweepOpts {
  f0: number;
  f1: number;
  q: number;
  filter: BiquadFilterType;
  dur: number;
  peak: number;
  delay?: number;
  /** Fraction of `dur` spent rising (default 0.3). */
  rise?: number;
  pan?: readonly [number, number] | undefined;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Seamless 2 s noise loop: the last 50 ms are crossfaded into the first 50 ms. */
export function makeNoise(ctx: AudioContext, kind: "brown" | "white"): AudioBuffer {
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

/**
 * Stereo reverb impulse: decaying noise, independent per channel so the tail
 * is wide. `seconds` is the tail length; higher `decay` dies away faster.
 */
export function makeImpulse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // a short pre-delay gap, then an exponential tail
      d[i] = i < sr * 0.012 ? 0 : (Math.random() * 2 - 1) * (1 - t) ** decay;
    }
  }
  return buf;
}

function panNode(ctx: AudioContext, pan: readonly [number, number] | undefined, t: number, dur: number, dest: AudioNode): AudioNode {
  if (!pan) return dest;
  const p = ctx.createStereoPanner();
  p.pan.setValueAtTime(clamp(pan[0], -1, 1), t);
  p.pan.linearRampToValueAtTime(clamp(pan[1], -1, 1), t + Math.max(dur, 0.001));
  p.connect(dest);
  return p;
}

function disconnectOnEnd(src: AudioScheduledSourceNode, chain: readonly AudioNode[]): void {
  src.onended = (): void => {
    for (const n of chain) n.disconnect();
  };
}

export class Synth {
  constructor(private readonly rig: Rig) {}

  get now(): number {
    return this.rig.ctx.currentTime;
  }

  /** Enveloped oscillator, optional lowpass, vibrato and tremolo. One-shot; self-disconnects. */
  note(o: NoteOpts, dest: AudioNode): void {
    const ctx = this.rig.ctx;
    const t = ctx.currentTime + Math.max(0, o.delay ?? 0);
    const end = t + o.dur;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(o.f1, 1), end);
    const chain: AudioNode[] = [osc];
    if (o.vibHz !== undefined) {
      const v = ctx.createOscillator();
      v.frequency.value = o.vibHz;
      const vg = ctx.createGain();
      vg.gain.value = o.vibDepth ?? 20;
      v.connect(vg);
      vg.connect(osc.frequency);
      v.start(t);
      v.stop(end + 0.05);
      disconnectOnEnd(v, [v, vg]);
    }
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(o.peak, t + Math.min(o.attack ?? 0.008, o.dur * 0.9));
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(env);
    chain.push(env);
    let last: AudioNode = env;
    if (o.amHz !== undefined) {
      const depth = clamp(o.amDepth ?? 0.5, 0, 1);
      const am = ctx.createGain();
      am.gain.value = 1 - depth / 2;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = o.amHz;
      const lg = ctx.createGain();
      lg.gain.value = depth / 2;
      lfo.connect(lg);
      lg.connect(am.gain);
      lfo.start(t);
      lfo.stop(end + 0.05);
      disconnectOnEnd(lfo, [lfo, lg]);
      last.connect(am);
      chain.push(am);
      last = am;
    }
    if (o.lp !== undefined) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.lp;
      last.connect(f);
      chain.push(f);
      last = f;
    }
    const outNode = panNode(ctx, o.pan, t, o.dur, dest);
    last.connect(outNode);
    if (outNode !== dest) chain.push(outNode);
    osc.start(t);
    osc.stop(end + 0.05);
    disconnectOnEnd(osc, chain);
  }

  /** Band-limited noise burst with a filter sweep. One-shot; self-disconnects. */
  sweep(o: SweepOpts, dest: AudioNode): void {
    const ctx = this.rig.ctx;
    const t = ctx.currentTime + Math.max(0, o.delay ?? 0);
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
    env.gain.linearRampToValueAtTime(o.peak, t + o.dur * (o.rise ?? 0.3));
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
