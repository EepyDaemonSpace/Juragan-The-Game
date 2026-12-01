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
  setMusicEnabled,
  isMusicEnabled,
  setRushMode,
  setStreetLevels,
  vehiclePass,
  trafficHumLevel,
  SFX_MIN_GAP_MS,
  SFX_DURATION_S,
  DEFAULT_VOLUMES,
  VOLUME_CHANNELS,
  getVolumes,
  parseVolumes,
  setVolume,
  volumeGain,
  type SfxName,
} from "../../src/audio/soundscape";
import { BRANCHES } from "../../src/game/tycoon/data";

const GAPS = {
  coin: 60,
  order: 120,
  sizzle: 200,
  build: 80,
  rush: 300,
  click: 40,
} as const satisfies Partial<Record<SfxName, number>>;

describe("resolveBedKey", () => {
  it("maps Jakarta location ids to their beds", () => {
    expect(resolveBedKey("kemang")).toBe("kemang");
    expect(resolveBedKey("monas")).toBe("monas");
    expect(resolveBedKey("kotatua")).toBe("kotatua");
    expect(resolveBedKey("ancol")).toBe("ancol");
  });

  it("gives every branch outside Jakarta a bed of its own character", () => {
    for (const b of BRANCHES) expect(resolveBedKey(b.id)).not.toBe("default");
    expect(resolveBedKey("ubud")).toBe("jungle");
    expect(resolveBedKey("perak")).toBe("harbour");
  });

  it("does not resolve inherited object keys", () => {
    expect(resolveBedKey("toString")).toBe("default");
    expect(resolveBedKey("__proto__")).toBe("default");
  });

  it("falls back to the generic bed for unknown ids", () => {
    expect(resolveBedKey("")).toBe("default");
    expect(resolveBedKey("bandung")).toBe("default");
    expect(resolveBedKey("Kemang")).toBe("default");
  });
});

describe("sfx tables", () => {
  it("every sound has a positive gap and a duration under 3 s", () => {
    for (const name of Object.keys(SFX_DURATION_S) as SfxName[]) {
      expect(SFX_MIN_GAP_MS[name]).toBeGreaterThan(0);
      expect(SFX_DURATION_S[name]).toBeGreaterThan(0);
      expect(SFX_DURATION_S[name]).toBeLessThan(3);
    }
  });
});

describe("volume", () => {
  it("volumeGain is a squared curve clamped to 0..1", () => {
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(1)).toBe(1);
    expect(volumeGain(0.5)).toBeCloseTo(0.25);
    expect(volumeGain(2)).toBe(1);
    expect(volumeGain(-1)).toBe(0);
    expect(volumeGain(Number.NaN)).toBe(1);
  });

  it("parseVolumes keeps defaults for missing or bad data", () => {
    expect(parseVolumes(null)).toEqual(DEFAULT_VOLUMES);
    expect(parseVolumes("not json")).toEqual(DEFAULT_VOLUMES);
    expect(parseVolumes("42")).toEqual(DEFAULT_VOLUMES);
    expect(parseVolumes('{"music":0.3,"sfx":"loud","ambient":7}')).toEqual({ ...DEFAULT_VOLUMES, music: 0.3, ambient: 1 });
  });

  it("setVolume clamps, stores and reads back", () => {
    setVolume("music", 0.4);
    expect(getVolumes().music).toBe(0.4);
    setVolume("sfx", 3);
    expect(getVolumes().sfx).toBe(1);
    setVolume("master", Number.NaN);
    expect(getVolumes().master).toBe(DEFAULT_VOLUMES.master);
    for (const ch of VOLUME_CHANNELS) setVolume(ch, 1);
  });
});

describe("trafficHumLevel", () => {
  it("is silent with no traffic and grows with it, capped", () => {
    expect(trafficHumLevel(0)).toBe(0);
    expect(trafficHumLevel(2)).toBeGreaterThan(trafficHumLevel(1));
    expect(trafficHumLevel(500)).toBeLessThanOrEqual(0.55);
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
    expect(() => playSfx("sizzle", { pan: -0.5, gain: 0.5 })).not.toThrow();
    expect(() => vehiclePass("bajaj", { pan: 0, dir: 1, level: 1 })).not.toThrow();
    expect(() => setStreetLevels(5, 1)).not.toThrow();
    expect(() => setRushMode(true)).not.toThrow();
    expect(() => setRushMode(false)).not.toThrow();
  });

  it("toggles the music flag", () => {
    setMusicEnabled(false);
    expect(isMusicEnabled()).toBe(false);
    setMusicEnabled(true);
    expect(isMusicEnabled()).toBe(true);
  });

  it("toggles the sound flag", () => {
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    setSoundEnabled(true);
    expect(isSoundEnabled()).toBe(true);
  });
});
