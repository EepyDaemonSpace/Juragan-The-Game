/**
 * T2 phase 7, guest types in the sim (gameplay-loop.md §5.1–§5.3): who comes in each
 * phase, how each type weighs dishes (preference × quality; affordability per type waits
 * for the retune, player decision 2026-12-08), patience by type, and campaign targeting.
 */
import { describe, expect, it } from "vitest";
import { CLOCK } from "@game/tycoon/calendar";
import { PREFERENCE_BONUS, phaseMix } from "@game/tycoon/guests";
import { branchParams, dayMix, type BranchState } from "@game/tycoon/economy";
import { seatsFor } from "@game/tycoon/layout";
import { RestaurantSim } from "@game/tycoon/sim";
import { branchMods, initialState, launchCampaign, type GameState } from "@game/tycoon/state";

const OPEN: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 2 }, chefs: 2, waiters: 2 };

describe("who comes (§5.1, §4 phase table)", () => {
  it("office workers lead at Siang; night owls fill Larut", () => {
    const siang = phaseMix("siang", CLOCK.guestMult.siang);
    const top = Object.entries(siang).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0];
    expect(top).toBe("office");
    expect(phaseMix("larut", CLOCK.guestMult.larut)).toEqual({ begadang: 1 });
  });

  it("a campaign's share boost raises its target type", () => {
    const plain = phaseMix("pagi", CLOCK.guestMult.pagi);
    const boosted = phaseMix("pagi", CLOCK.guestMult.pagi, { student: 1.3, ojek: 1.3 });
    expect(boosted.student ?? 0).toBeGreaterThan(plain.student ?? 0);
  });

  it("the day's mix sums to 1", () => {
    expect(Object.values(dayMix()).reduce((s, v) => s + (v ?? 0), 0)).toBeCloseTo(1, 10);
  });
});

describe("how each type chooses (§5.3)", () => {
  it("a type's preferred category counts double", () => {
    // Kota Tua has no specialty among these: office workers prefer rice, not drinks
    const p = branchParams(OPEN, { es_teh: 1, nasi_goreng: 1 }, "kotatua", 1, { arrivals: 1, cookSpeed: 1, phase: "siang" });
    const office = p.typeWeights.office ?? {};
    expect((office.nasi_goreng ?? 0) / (office.es_teh ?? 1)).toBeCloseTo(PREFERENCE_BONUS, 10);
  });

  it("better recipes (stars) are chosen more by guests who can afford them", () => {
    // families (Rp70k) can afford Nasi Goreng at level 10; its stars raise their pick
    const low = branchParams(OPEN, { es_teh: 1, nasi_goreng: 1 }, "kotatua", 1, { arrivals: 1, cookSpeed: 1, phase: "malam" });
    const high = branchParams(OPEN, { es_teh: 1, nasi_goreng: 10 }, "kotatua", 1, { arrivals: 1, cookSpeed: 1, phase: "malam" });
    const share = (p: typeof low): number => (p.typeWeights.family?.nasi_goreng ?? 0) / ((p.typeWeights.family?.nasi_goreng ?? 0) + (p.typeWeights.family?.es_teh ?? 1));
    expect(share(high)).toBeGreaterThan(share(low));
  });

  it("a price-sensitive type picks the dish it can afford (§5.3 affordability, retune 2026-12-08)", () => {
    const p = branchParams(OPEN, { es_teh: 1, rendang: 1 }, "kotatua", 1, { arrivals: 1, cookSpeed: 1, phase: "pagi" });
    const s = p.typeWeights.student ?? {};
    expect((s.es_teh ?? 0) / ((s.es_teh ?? 0) + (s.rendang ?? 0))).toBeGreaterThan(0.9);
  });

  it("the estimates' mix follows the phase", () => {
    const larut = branchParams(OPEN, { es_teh: 1, nasi_goreng: 1 }, "kemang", 1, { arrivals: 1, cookSpeed: 1, phase: "larut" });
    expect(larut.guestMix).toEqual({ begadang: 1 });
  });
});

describe("guests in the sim (§5.1)", () => {
  it("arrive as the phase's types, office workers with less patience than the phase's average", () => {
    const params = branchParams(OPEN, { es_teh: 1, nasi_goreng: 1 }, "kemang", 1, { arrivals: 3, cookSpeed: 1, phase: "siang" });
    let seed = 1;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const sim = new RestaurantSim({ seats: seatsFor(OPEN), stoves: [{ x: 2.2, y: 1.6 }], params, dishes: ["es_teh", "nasi_goreng"], dishPrices: { es_teh: 4_000, nasi_goreng: 15_000 } }, rand);
    for (let t = 0; t < 60; t += 0.1) sim.update(0.1);
    const guests = [...sim.agents.values()].filter((a) => a.kind === "guest");
    expect(guests.length).toBeGreaterThan(0);
    for (const a of guests) expect(Object.keys(params.guestMix)).toContain(a.guestType);
    const office = guests.find((a) => a.guestType === "office");
    if (office) expect(office.patienceMult ?? 1).toBeLessThan(1);
  });
});

describe("campaign targeting (§7.4)", () => {
  it("a running spanduk raises students' and ojek's share", () => {
    const g: GameState = { ...initialState(0), money: 1_000_000, branches: { kemang: OPEN } };
    const r = launchCampaign(g, "kemang", "spanduk");
    if (!r.ok) throw new Error("launch refused");
    expect(branchMods(r.state, "kemang", 0).guestBoost).toEqual({ student: 1.3, ojek: 1.3 });
    expect(branchMods(g, "kemang", 0).guestBoost).toEqual({});
  });
});
