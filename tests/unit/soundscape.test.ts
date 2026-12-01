import { describe, expect, it } from "vitest";
import {
  VoiceLimiter,
  resolveBedKey,
  nextDelayMs,
  playSfx,
  setLocation,
  setSoundEnabled,
  isSoundEnabled,
  unlockAudio,
  setFocus,
  type SfxName,
} from "../../src/audio/soundscape";

const GAPS: Record<SfxName, number> = {
  coin: 60,
  order: 120,
  sizzle: 200,
  build: 80,
  rush: 300,
  click: 40,
};

describe("resolveBedKey", () => {
  it("maps Jakarta location ids to their beds", () => {
    expect(resolveBedKey("kemang")).toBe("kemang");
    expect(resolveBedKey("monas")).toBe("monas");
    expect(resolveBedKey("kotatua")).toBe("kotatua");
    expect(resolveBedKey("ancol")).toBe("ancol");
  });

  it("falls back to the generic bed for unknown ids", () => {
    expect(resolveBedKey("")).toBe("default");
    expect(resolveBedKey("bandung")).toBe("default");
    expect(resolveBedKey("Kemang")).toBe("default");
  });
});

describe("nextDelayMs", () => {
  it("maps the random value into the [min, max] seconds range", () => {
    expect(nextDelayMs(() => 0, 2, 4)).toBe(2000);
    expect(nextDelayMs(() => 0.5, 2, 4)).toBe(3000);
    expect(nextDelayMs(() => 0.999999, 2, 4)).toBeLessThan(4000);
  });
});

describe("VoiceLimiter", () => {
  it("enforces the minimum gap per sound name", () => {
    const lim = new VoiceLimiter(12, GAPS);
    expect(lim.tryAcquire("coin", 0)).toBe(true);
    expect(lim.tryAcquire("coin", 30)).toBe(false);
    expect(lim.tryAcquire("coin", 60)).toBe(true);
  });

  it("does not block other sound names with a different gap", () => {
    const lim = new VoiceLimiter(12, GAPS);
    expect(lim.tryAcquire("rush", 0)).toBe(true);
    expect(lim.tryAcquire("click", 10)).toBe(true);
  });

  it("caps simultaneous voices and frees one on release", () => {
    const lim = new VoiceLimiter(2, GAPS);
    expect(lim.tryAcquire("coin", 0)).toBe(true);
    expect(lim.tryAcquire("order", 0)).toBe(true);
    expect(lim.tryAcquire("click", 0)).toBe(false);
    expect(lim.active).toBe(2);
    lim.release();
    expect(lim.tryAcquire("click", 0)).toBe(true);
  });

  it("never drops the voice count below zero", () => {
    const lim = new VoiceLimiter(2, GAPS);
    lim.release();
    expect(lim.active).toBe(0);
  });

  it("spamming one sound yields one start per gap", () => {
    const lim = new VoiceLimiter(1000, GAPS);
    let started = 0;
    for (let t = 0; t < 1000; t += 10) {
      if (lim.tryAcquire("coin", t)) started += 1;
    }
    expect(started).toBeGreaterThan(0);
    expect(started).toBeLessThanOrEqual(Math.ceil(1000 / GAPS.coin));
  });
});

describe("no-op behaviour without Web Audio (node)", () => {
  it("every export runs without throwing", () => {
    expect(() => unlockAudio()).not.toThrow();
    expect(() => setLocation("kemang")).not.toThrow();
    expect(() => setLocation("kemang")).not.toThrow();
    expect(() => playSfx("coin")).not.toThrow();
    expect(() => playSfx("rush")).not.toThrow();
    expect(() => setFocus(false)).not.toThrow();
    expect(() => setFocus(true)).not.toThrow();
  });

  it("toggles the sound flag", () => {
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    setSoundEnabled(true);
    expect(isSoundEnabled()).toBe(true);
  });
});
