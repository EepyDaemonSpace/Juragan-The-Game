import { describe, expect, it } from "vitest";
import { CLOCK, advanceClock, eligibleRushes, gameMinutesPerSec, gameTime, phaseAt, planRush } from "@game/tycoon/calendar";
import { RUSH_TIMING } from "@game/tycoon/data";
import { parseState } from "@game/tycoon/save";
import { addDayStats, initialState, tickClock } from "@game/tycoon/state";

describe("the clock and calendar", () => {
  it("a new game starts Senin, 1 Januari, Tahun 1, 06:00, in Pagi", () => {
    expect(gameTime(CLOCK.startMinutes)).toMatchObject({ day: 1, weekday: 0, month: 0, date: 1, year: 1, hour: 6, minute: 0, phase: "pagi", season: "hujan" });
  });

  it("matches the GDD example: 8,140 minutes is Sabtu 15:40, Sore, 6 Januari", () => {
    expect(gameTime(8_140)).toMatchObject({ day: 6, weekday: 5, date: 6, month: 0, hour: 15, minute: 40, phase: "sore" });
  });

  it("01:00 still belongs to the day before, in Larut; 03:00 is Tutup", () => {
    const oneAm = CLOCK.startMinutes + 19 * 60; // day 1, 01:00 (next calendar morning)
    expect(gameTime(oneAm)).toMatchObject({ day: 1, hour: 1, phase: "larut" });
    expect(phaseAt(CLOCK.startMinutes + 21 * 60)).toBe("tutup");
  });

  it("months have 28 days, so every month starts on Senin; the dry season runs Apr–Oct", () => {
    const firstOfFeb = CLOCK.startMinutes + 28 * 1440;
    expect(gameTime(firstOfFeb)).toMatchObject({ month: 1, date: 1, weekday: 0 });
    expect(gameTime(CLOCK.startMinutes + 3 * 28 * 1440).season).toBe("kemarau");
    expect(gameTime(CLOCK.startMinutes + 336 * 1440)).toMatchObject({ year: 2, month: 0, date: 1 });
  });

  it("runs 2 game minutes a second while open and 12 while closed: a whole day is 620 s", () => {
    expect(gameMinutesPerSec(CLOCK.startMinutes)).toBe(2);
    expect(gameMinutesPerSec(CLOCK.startMinutes + 21 * 60)).toBe(12);
    expect(advanceClock(CLOCK.startMinutes, CLOCK.dayLengthSec + CLOCK.closedSec)).toBeCloseTo(CLOCK.startMinutes + 1440, 6);
    // one big step crossing 02:00 lands where many small steps do
    let small = CLOCK.startMinutes;
    for (let i = 0; i < 6200; i++) small = advanceClock(small, 0.1);
    expect(advanceClock(CLOCK.startMinutes, 620)).toBeCloseTo(small, 3);
  });
});

describe("day counters", () => {
  it("count today and start fresh at the next 06:00", () => {
    let g = addDayStats(initialState(0), { served: 5, earned: 1000, walkouts: 1 });
    g = tickClock(g, 100);
    expect(g.dayStats).toMatchObject({ day: 1, served: 5, walkouts: 1 });
    g = tickClock(g, 520);
    expect(g.dayStats).toEqual({ day: 2, served: 0, earned: 0, walkouts: 0, satisfactionSum: 0, waitTimeSum: 0 });
  });

  it("an old save without a clock starts at day 1, 06:00", () => {
    expect(parseState({ money: 5 }, 0)).toMatchObject({ worldMinutes: CLOCK.startMinutes, dayStats: { day: 1 } });
  });
});

describe("rush schedule", () => {
  const names = (wd: number, phase: Parameters<typeof eligibleRushes>[2], branch: Parameters<typeof eligibleRushes>[0] = "kemang") =>
    eligibleRushes(branch, wd, phase).map((r) => r.rush.def.id);

  it("Malam Minggu only on Sabtu night, and twice as likely at Kemang", () => {
    expect(names(5, "malam")).toContain("malam_minggu");
    for (const wd of [0, 1, 2, 3, 4, 6]) expect(names(wd, "malam")).not.toContain("malam_minggu");
    const kemang = eligibleRushes("kemang", 5, "malam").find((r) => r.rush.def.id === "malam_minggu");
    const monas = eligibleRushes("monas", 5, "malam").find((r) => r.rush.def.id === "malam_minggu");
    expect(kemang?.weight).toBe(2 * (monas?.weight ?? 0));
  });

  it("office lunch only on weekdays at Siang; weekend holiday only on the weekend", () => {
    expect(names(2, "siang")).toEqual(["makan_siang"]);
    expect(names(6, "siang")).toEqual(["libur_akhir_pekan"]);
  });

  it("tour groups only at Kota Tua; nothing in Tutup or Larut", () => {
    expect(names(2, "sore", "kotatua")).toContain("rombongan_turis");
    expect(names(2, "sore", "kemang")).not.toContain("rombongan_turis");
    expect(names(5, "tutup")).toEqual([]);
    expect(names(5, "larut")).toEqual([]);
  });

  it("a planned rush starts inside its phase with room to finish", () => {
    const siang = CLOCK.startMinutes + 4 * 60 + 1; // day 1 (Senin) 10:01
    const seq = [0.1, 0.4, 0.5, 0.99, 0.5];
    let i = 0;
    const plan = planRush("kemang", siang, () => seq[i++ % seq.length] ?? 0.5, RUSH_TIMING);
    expect(plan?.id).toBe("makan_siang");
    const end = CLOCK.startMinutes + 9 * 60; // 15:00
    expect(plan?.at).toBeGreaterThanOrEqual(siang);
    expect((plan?.at ?? 0) + (plan?.durationSec ?? 0) * 2).toBeLessThanOrEqual(end + 1e-6);
  });

  it("a missed roll plans nothing", () => {
    expect(planRush("kemang", CLOCK.startMinutes + 241, () => 0.999, RUSH_TIMING)).toBeNull();
  });
});
