/**
 * Unit tests for T2 phase helpers (calendar.ts).
 */
import { describe, expect, it } from "vitest";
import { CLOCK, guestTypeMultiplier, isNightPhase, phaseMinutesLeft, phaseAt, type GuestType } from "@game/tycoon/calendar";

describe("T2 Phase Constants", () => {
  it("share of day sums to 1.0", () => {
    const { shareOfDay } = CLOCK;
    const total = shareOfDay.pagi + shareOfDay.siang + shareOfDay.sore + shareOfDay.malam + shareOfDay.larut;
    expect(total).toBeCloseTo(1.0, 10);
  });

  it("share of day matches GDD §4 table", () => {
    expect(CLOCK.shareOfDay.pagi).toBe(0.15);
    expect(CLOCK.shareOfDay.siang).toBe(0.25);
    expect(CLOCK.shareOfDay.sore).toBe(0.20);
    expect(CLOCK.shareOfDay.malam).toBe(0.30);
    expect(CLOCK.shareOfDay.larut).toBe(0.10);
    expect(CLOCK.shareOfDay.tutup).toBe(0);
  });

  it("guest multipliers exist for all phases and types", () => {
    const phases = ["pagi", "siang", "sore", "malam", "larut", "tutup"] as const;
    const types: GuestType[] = ["office", "student", "family", "ojek"];

    for (const phase of phases) {
      for (const type of types) {
        expect(CLOCK.guestMult[phase][type]).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("guestTypeMultiplier", () => {
  // 06:00 = 360 minutes, 10:00 = 600, etc.
  const PAGI = 360 + 60;    // 07:00
  const SIANG = 600 + 60;   // 11:00
  const SORE = 900 + 60;    // 16:00
  const MALAM = 1080 + 60;  // 19:00
  const LARUT = 1320 + 60;  // 23:00
  const TUTUP = 120;        // 02:00 (closed)

  it("returns correct multipliers for Pagi (students ×1.5, ojek ×1.5)", () => {
    expect(guestTypeMultiplier(PAGI, "office")).toBe(1.0);
    expect(guestTypeMultiplier(PAGI, "student")).toBe(1.5);
    expect(guestTypeMultiplier(PAGI, "family")).toBe(1.0);
    expect(guestTypeMultiplier(PAGI, "ojek")).toBe(1.5);
  });

  it("returns correct multipliers for Siang (office ×2)", () => {
    expect(guestTypeMultiplier(SIANG, "office")).toBe(2.0);
    expect(guestTypeMultiplier(SIANG, "student")).toBe(1.0);
    expect(guestTypeMultiplier(SIANG, "family")).toBe(1.0);
    expect(guestTypeMultiplier(SIANG, "ojek")).toBe(1.0);
  });

  it("returns correct multipliers for Sore (students ×1.5, families ×1.5)", () => {
    expect(guestTypeMultiplier(SORE, "office")).toBe(1.0);
    expect(guestTypeMultiplier(SORE, "student")).toBe(1.5);
    expect(guestTypeMultiplier(SORE, "family")).toBe(1.5);
    expect(guestTypeMultiplier(SORE, "ojek")).toBe(1.0);
  });

  it("returns correct multipliers for Malam (families ×2)", () => {
    expect(guestTypeMultiplier(MALAM, "office")).toBe(1.0);
    expect(guestTypeMultiplier(MALAM, "student")).toBe(1.0);
    expect(guestTypeMultiplier(MALAM, "family")).toBe(2.0);
    expect(guestTypeMultiplier(MALAM, "ojek")).toBe(1.0);
  });

  it("returns correct multipliers for Larut (ojek ×2)", () => {
    expect(guestTypeMultiplier(LARUT, "office")).toBe(1.0);
    expect(guestTypeMultiplier(LARUT, "student")).toBe(1.0);
    expect(guestTypeMultiplier(LARUT, "family")).toBe(1.0);
    expect(guestTypeMultiplier(LARUT, "ojek")).toBe(2.0);
  });

  it("returns 0 during Tutup (no guests)", () => {
    expect(guestTypeMultiplier(TUTUP, "office")).toBe(0);
    expect(guestTypeMultiplier(TUTUP, "student")).toBe(0);
    expect(guestTypeMultiplier(TUTUP, "family")).toBe(0);
    expect(guestTypeMultiplier(TUTUP, "ojek")).toBe(0);
  });
});

describe("isNightPhase", () => {
  const PAGI = 360 + 60;    // 07:00
  const SIANG = 600 + 60;   // 11:00
  const SORE = 900 + 60;    // 16:00
  const MALAM = 1080 + 60;  // 19:00
  const LARUT = 1320 + 60;  // 23:00
  const TUTUP = 120;        // 02:00 (closed)

  it("returns false for day phases", () => {
    expect(isNightPhase(PAGI)).toBe(false);
    expect(isNightPhase(SIANG)).toBe(false);
    expect(isNightPhase(SORE)).toBe(false);
  });

  it("returns true for night phases", () => {
    expect(isNightPhase(MALAM)).toBe(true);
    expect(isNightPhase(LARUT)).toBe(true);
  });

  it("returns false during Tutup", () => {
    expect(isNightPhase(TUTUP)).toBe(false);
  });
});

describe("phaseMinutesLeft", () => {
  it("calculates minutes left in Pagi (06:00-10:00 = 240 minutes)", () => {
    expect(phaseMinutesLeft(360)).toBe(240); // 06:00, 4 hours left
    expect(phaseMinutesLeft(360 + 60)).toBe(180); // 07:00, 3 hours left
    expect(phaseMinutesLeft(600 - 1)).toBe(1); // 09:59, 1 minute left
  });

  it("calculates minutes left in Siang (10:00-15:00 = 300 minutes)", () => {
    expect(phaseMinutesLeft(600)).toBe(300); // 10:00, 5 hours left
    expect(phaseMinutesLeft(600 + 120)).toBe(180); // 12:00, 3 hours left
  });

  it("calculates minutes left in Sore (15:00-18:00 = 180 minutes)", () => {
    expect(phaseMinutesLeft(900)).toBe(180); // 15:00, 3 hours left
    expect(phaseMinutesLeft(900 + 90)).toBe(90); // 16:30, 1.5 hours left
  });

  it("calculates minutes left in Malam (18:00-22:00 = 240 minutes)", () => {
    expect(phaseMinutesLeft(1080)).toBe(240); // 18:00, 4 hours left
    expect(phaseMinutesLeft(1080 + 60)).toBe(180); // 19:00, 3 hours left
  });

  it("calculates minutes left in Larut (22:00-02:00 = 240 minutes)", () => {
    expect(phaseMinutesLeft(1320)).toBe(240); // 22:00, 4 hours left
    expect(phaseMinutesLeft(1320 + 60)).toBe(180); // 23:00, 3 hours left
    // After midnight (wraps to next day)
    expect(phaseMinutesLeft(1440 + 0)).toBe(120); // 00:00, 2 hours left
    expect(phaseMinutesLeft(1440 + 60)).toBe(60); // 01:00, 1 hour left
  });

  it("returns 0 during Tutup", () => {
    expect(phaseMinutesLeft(120)).toBe(0); // 02:00
    expect(phaseMinutesLeft(180)).toBe(0); // 03:00
    expect(phaseMinutesLeft(240)).toBe(0); // 04:00
    expect(phaseMinutesLeft(300)).toBe(0); // 05:00
  });
});

describe("Phase transitions", () => {
  it("transitions correctly at phase boundaries", () => {
    expect(phaseAt(599)).toBe("pagi");
    expect(phaseAt(600)).toBe("siang");

    expect(phaseAt(899)).toBe("siang");
    expect(phaseAt(900)).toBe("sore");

    expect(phaseAt(1079)).toBe("sore");
    expect(phaseAt(1080)).toBe("malam");

    expect(phaseAt(1319)).toBe("malam");
    expect(phaseAt(1320)).toBe("larut");

    expect(phaseAt(1559)).toBe("larut");
    expect(phaseAt(1560)).toBe("tutup"); // 02:00 next day
  });
});
