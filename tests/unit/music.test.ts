import { describe, expect, it } from "vitest";
import { PHRASE_STEPS, STEPS_PER_BAR, STYLES, composePhrase, degreeFreq, musicStyleFor, rng } from "../../src/audio/music";
import { BRANCHES } from "../../src/game/tycoon/data";
import type { Inst } from "../../src/audio/music";

/** Drums carry no pitch (freq 0). */
const UNPITCHED: ReadonlySet<Inst> = new Set<Inst>(["kendangLo", "kendangHi", "hat", "clap"]);

describe("musicStyleFor", () => {
  it("plays each branch's city style", () => {
    expect(musicStyleFor("kemang")).toBe("jakarta");
    expect(musicStyleFor("braga")).toBe("bandung");
    expect(musicStyleFor("kraton")).toBe("yogyakarta");
    expect(musicStyleFor("perak")).toBe("surabaya");
    expect(musicStyleFor("ubud")).toBe("bali");
    for (const b of BRANCHES) expect(STYLES[musicStyleFor(b.id)]).toBeDefined();
  });

  it("falls back to Jakarta for unknown ids", () => {
    expect(musicStyleFor("nowhere")).toBe("jakarta");
  });
});

describe("degreeFreq", () => {
  it("wraps degrees into octaves", () => {
    const s = STYLES.jakarta;
    expect(degreeFreq(s, 0)).toBeCloseTo(s.root);
    expect(degreeFreq(s, s.scale.length)).toBeCloseTo(s.root * 2);
    expect(degreeFreq(s, -s.scale.length)).toBeCloseTo(s.root / 2);
  });
});

describe("rng", () => {
  it("is deterministic per seed and in [0, 1)", () => {
    const a = rng(42);
    const b = rng(42);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("composePhrase", () => {
  for (const style of Object.values(STYLES)) {
    it(`${style.id}: deterministic, in range, resolves to the root`, () => {
      const a = composePhrase(style, 7);
      expect(composePhrase(style, 7)).toEqual(a);
      expect(a.length).toBeGreaterThan(10);
      for (const e of a) {
        expect(e.step).toBeGreaterThanOrEqual(0);
        expect(e.step).toBeLessThan(PHRASE_STEPS);
        expect(Number.isFinite(e.freq)).toBe(true);
        if (!UNPITCHED.has(e.inst)) {
          expect(e.freq).toBeGreaterThan(20);
          expect(e.freq).toBeLessThan(5000);
        }
        expect(e.len).toBeGreaterThan(0);
        expect(e.vel).toBeGreaterThan(0);
        expect(e.vel).toBeLessThanOrEqual(1);
      }
      const close = PHRASE_STEPS - 4;
      const lead = a.filter((e) => e.lead === true);
      expect(lead.length).toBeGreaterThan(1);
      // the phrase closes on the root, an octave up, held for a beat
      const ending = lead.find((e) => e.step === close && e.len === 4);
      expect(ending?.freq).toBeCloseTo(style.root * 2);
      // nothing in the lead voice before it runs over the closing note
      for (const e of lead.filter((x) => x.step < close)) expect(e.step + e.len).toBeLessThanOrEqual(close);
    });
  }

  it("different seeds give different melodies", () => {
    const lead = (seed: number): number[] =>
      composePhrase(STYLES.bali, seed)
        .filter((e) => e.lead === true)
        .map((e) => e.freq);
    expect(lead(1)).not.toEqual(lead(3));
  });

  it("all styles are in bright, quick tempos", () => {
    for (const s of Object.values(STYLES)) {
      expect(s.bpm).toBeGreaterThanOrEqual(90);
      expect(s.swing).toBeGreaterThanOrEqual(0);
      expect(s.swing).toBeLessThan(0.35);
    }
  });

  it("bar 3 repeats bar 1's rhythm (the catchy motif)", () => {
    for (const s of Object.values(STYLES)) {
      const lead = composePhrase(s, 11).filter((e) => e.lead === true);
      const bar1 = lead.filter((e) => e.step < STEPS_PER_BAR).map((e) => e.step);
      const bar3 = lead.filter((e) => e.step >= 2 * STEPS_PER_BAR && e.step < 3 * STEPS_PER_BAR).map((e) => e.step - 2 * STEPS_PER_BAR);
      expect(bar3).toEqual(bar1);
    }
  });

  it("the marimba answers the call in bar 2", () => {
    for (const s of Object.values(STYLES)) {
      const answer = composePhrase(s, 4).filter((e) => e.inst === "marimba");
      expect(answer.length).toBeGreaterThan(0);
      for (const e of answer) expect(e.step).toBeGreaterThanOrEqual(STEPS_PER_BAR + 4);
    }
  });

  it("odd seeds end with a rising run, nudged into sixteenths", () => {
    const run = composePhrase(STYLES.jakarta, 7).filter((e) => e.inst === "marimba" && e.step >= PHRASE_STEPS - 2);
    expect(run).toHaveLength(4);
    expect(run.some((e) => e.nudge === 0.5)).toBe(true);
    for (let k = 1; k < run.length; k++) expect(run[k]!.freq).toBeGreaterThan(run[k - 1]!.freq);
    expect(composePhrase(STYLES.jakarta, 8).filter((e) => e.inst === "marimba" && e.step >= PHRASE_STEPS - 2)).toHaveLength(0);
  });
});
