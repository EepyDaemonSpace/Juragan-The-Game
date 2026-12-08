/**
 * Unit tests for guest types and dish choice (guests.ts, §5.1 and §5.3).
 */
import { describe, expect, it } from "vitest";
import {
  GUEST_TYPES,
  CORE_GUEST_TYPES,
  guestMixForPhase,
  guestBudget,
  partySize,
  dishAffordability,
  dishQuality,
  dishWeight,
  tooPriceyToOrder,
  MIN_DISH_WEIGHT,
  type GuestTypeId,
} from "@game/tycoon/guests";
import { CLOCK } from "@game/tycoon/calendar";

describe("Guest type definitions (§5.1)", () => {
  it("has all required guest types", () => {
    const ids = Object.keys(GUEST_TYPES);
    expect(ids).toContain("ojek");
    expect(ids).toContain("office");
    expect(ids).toContain("student");
    expect(ids).toContain("family");
    expect(ids).toContain("tourist");
    expect(ids).toContain("vip");
    expect(ids).toContain("foodie");
    expect(ids).toContain("begadang");
    expect(ids).toContain("delivery");
  });

  it("core type base shares sum to ~1.0", () => {
    const total = CORE_GUEST_TYPES.reduce((s, id) => s + GUEST_TYPES[id].baseShare, 0);
    // ojek 25% + office 30% + student 20% + family 15% = 90%
    // tourist 8% + vip 2% = 10%
    // Core four sum to 0.9 (tourist/vip not in core)
    expect(total).toBeCloseTo(0.90, 10);
  });

  it("matches GDD §5.1 table values for each type", () => {
    const { ojek, office, student, family, tourist, vip } = GUEST_TYPES;

    // Ojek & komuter
    expect(ojek.budget).toBe(18_000);
    expect(ojek.seatPatienceSec).toBe(60);
    expect(ojek.queuePatienceSec).toBe(20);
    expect(ojek.partySize).toEqual([1, 1]);
    expect(ojek.tipChance).toBe(0.04);

    // Office worker
    expect(office.budget).toBe(40_000);
    expect(office.seatPatienceSec).toBe(40);
    expect(office.queuePatienceSec).toBe(10);
    expect(office.partySize).toEqual([1, 2]);
    expect(office.tipChance).toBe(0.06);

    // Student
    expect(student.budget).toBe(15_000);
    expect(student.seatPatienceSec).toBe(70);
    expect(student.queuePatienceSec).toBe(30);
    expect(student.partySize).toEqual([2, 3]);
    expect(student.tipChance).toBe(0.02);

    // Family
    expect(family.budget).toBe(70_000);
    expect(family.seatPatienceSec).toBe(60);
    expect(family.queuePatienceSec).toBe(25);
    expect(family.partySize).toEqual([3, 5]);
    expect(family.tipChance).toBe(0.08);

    // Tourist
    expect(tourist.budget).toBe(90_000);
    expect(tourist.seatPatienceSec).toBe(50);
    expect(tourist.queuePatienceSec).toBe(15);
    expect(tourist.tipChance).toBe(0.10);

    // VIP
    expect(vip.budget).toBe(160_000);
    expect(vip.seatPatienceSec).toBe(35);
    expect(vip.queuePatienceSec).toBe(5);
    expect(vip.partySize).toEqual([1, 3]);
    expect(vip.tipChance).toBe(0.25);
    expect(vip.vipOnly).toBe(true);
  });

  it("VIP requires VIP seats, others do not", () => {
    expect(GUEST_TYPES.vip.vipOnly).toBe(true);
    for (const id of CORE_GUEST_TYPES) {
      expect(GUEST_TYPES[id].vipOnly).toBe(false);
    }
  });

  it("foodie unlocks at rating 4.0", () => {
    expect(GUEST_TYPES.foodie.minRating).toBe(4.0);
    expect(GUEST_TYPES.foodie.baseShare).toBe(0); // starts at 0
  });

  it("delivery starts at 0 share", () => {
    expect(GUEST_TYPES.delivery.baseShare).toBe(0);
  });

  it("delivery patience is 900s (order to door)", () => {
    expect(GUEST_TYPES.delivery.seatPatienceSec).toBe(900);
  });
});

describe("guestMixForPhase", () => {
  const defaultMult: Readonly<Record<GuestTypeId, number>> = {
    office: 1, student: 1, family: 1, ojek: 1,
    tourist: 0, vip: 0, foodie: 0, begadang: 0, delivery: 0,
  };

  it("returns empty mix during tutup", () => {
    const mix = guestMixForPhase("tutup", defaultMult);
    expect(Object.keys(mix)).toHaveLength(0);
  });

  it("returns all begadang during larut", () => {
    const mix = guestMixForPhase("larut", defaultMult);
    expect(mix.begadang).toBe(1.0);
  });

  it("shares sum to 1.0 during active phases", () => {
    for (const phase of ["pagi", "siang", "sore", "malam"] as const) {
      const mix = guestMixForPhase(phase, defaultMult);
      const total = Object.values(mix).reduce((s, v) => s + (v ?? 0), 0);
      expect(total).toBeCloseTo(1.0, 10);
    }
  });

  it("applies phase multipliers from CLOCK.guestMult", () => {
    // Expand CLOCK.guestMult to full 9-type multiplier
    const siangMult: Readonly<Record<GuestTypeId, number>> = {
      ...CLOCK.guestMult.siang,
      tourist: 0, vip: 0, foodie: 0, begadang: 0, delivery: 0,
    };
    const siangMix = guestMixForPhase("siang", siangMult);

    const pagiMult: Readonly<Record<GuestTypeId, number>> = {
      ...CLOCK.guestMult.pagi,
      tourist: 0, vip: 0, foodie: 0, begadang: 0, delivery: 0,
    };
    const pagiMix = guestMixForPhase("pagi", pagiMult);

    // Office share in Siang should be higher than in Pagi
    expect(siangMix.office ?? 0).toBeGreaterThan(pagiMix.office ?? 0);

    // Student share in Pagi should be higher than in Siang
    expect(pagiMix.student ?? 0).toBeGreaterThan(siangMix.student ?? 0);
  });
});

describe("guestBudget", () => {
  it("scales budget by location purchasing power", () => {
    // Base budget for ojek is 18,000
    expect(guestBudget("ojek", 1.0)).toBe(18_000);
    expect(guestBudget("ojek", 1.5)).toBe(27_000);
    expect(guestBudget("ojek", 2.0)).toBe(36_000);

    // Base budget for VIP is 160,000
    expect(guestBudget("vip", 1.0)).toBe(160_000);
    expect(guestBudget("vip", 1.5)).toBe(240_000);
  });
});

describe("partySize", () => {
  it("returns party size within bounds", () => {
    // ojek: always 1
    for (let i = 0; i < 20; i++) {
      expect(partySize("ojek", Math.random)).toBe(1);
    }
  });

  it("returns size within [min, max] range", () => {
    // family: 3-5
    for (let i = 0; i < 100; i++) {
      const size = partySize("family", Math.random);
      expect(size).toBeGreaterThanOrEqual(3);
      expect(size).toBeLessThanOrEqual(5);
    }
  });
});

describe("dishAffordability (§5.3)", () => {
  it("returns 1.0 when price equals budget", () => {
    expect(dishAffordability(10_000, 10_000)).toBe(1.0);
  });

  it("returns 1.0 when price is below budget", () => {
    expect(dishAffordability(20_000, 10_000)).toBe(1.0);
  });

  it("returns 0.25 when price is 2× budget", () => {
    // clamp(budget/price, 0, 1)^2 = clamp(0.5, 0, 1)^2 = 0.25
    expect(dishAffordability(10_000, 20_000)).toBe(0.25);
  });

  it("returns 0 when price is very high", () => {
    // 1k budget, 1M price → (1k/1M)^2 = 0.000001 (essentially 0)
    expect(dishAffordability(1_000, 1_000_000)).toBeLessThan(0.001);
  });

  it("returns 1.0 for free dishes", () => {
    expect(dishAffordability(10_000, 0)).toBe(1.0);
  });

  it("matches formula: clamp(budget/price, 0, 1)^2", () => {
    // Student (15k) considering a 25k dish
    // clamp(15000/25000, 0, 1)^2 = 0.6^2 = 0.36
    expect(dishAffordability(15_000, 25_000)).toBeCloseTo(0.36, 10);

    // VIP (160k) considering a 40k dish
    // clamp(160000/40000, 0, 1)^2 = clamp(4, 0, 1)^2 = 1^2 = 1.0
    expect(dishAffordability(160_000, 40_000)).toBe(1.0);
  });
});

describe("dishQuality (§5.3)", () => {
  it("returns 1.0 for 0-star dish with no chef skill", () => {
    expect(dishQuality(0, 0)).toBe(1.0);
  });

  it("matches formula: 1 + 0.1 × stars + 0.05 × chefLevel", () => {
    // 3 stars, no chef: 1 + 0.3 + 0 = 1.3
    expect(dishQuality(3, 0)).toBeCloseTo(1.3, 10);

    // 5 stars, no chef: 1 + 0.5 + 0 = 1.5
    expect(dishQuality(5, 0)).toBeCloseTo(1.5, 10);

    // 3 stars, chef level 2: 1 + 0.3 + 0.1 = 1.4
    expect(dishQuality(3, 2)).toBeCloseTo(1.4, 10);
  });

  it("defaults chefSkillLevel to 0", () => {
    expect(dishQuality(3)).toBe(dishQuality(3, 0));
  });
});

describe("dishWeight (§5.3)", () => {
  it("returns preference × affordability × quality", () => {
    // preference 1.0, budget 20k, price 10k (affordable), 3 stars
    // affordability = 1.0, quality = 1.3
    // weight = 1.0 × 1.0 × 1.3 = 1.3
    expect(dishWeight(1.0, 20_000, 10_000, 3)).toBeCloseTo(1.3, 10);
  });

  it("returns 0 for zero preference", () => {
    expect(dishWeight(0, 20_000, 10_000, 3)).toBe(0);
  });

  it("scales correctly with affordability", () => {
    // Student (15k budget) with 30k dish:
    // affordability = (15k/30k)^2 = 0.25
    // quality = 1.0 (0 stars)
    // weight = 1.0 × 0.25 × 1.0 = 0.25
    expect(dishWeight(1.0, 15_000, 30_000, 0)).toBeCloseTo(0.25, 10);
  });
});

describe("tooPriceyToOrder (§5.3)", () => {
  it("returns true when all dishes weigh below threshold", () => {
    expect(tooPriceyToOrder([0.01, 0.02, 0.04])).toBe(true);
    expect(tooPriceyToOrder([0.0])).toBe(true);
  });

  it("returns false when at least one dish meets threshold", () => {
    expect(tooPriceyToOrder([0.01, 0.05, 0.04])).toBe(false);
    expect(tooPriceyToOrder([0.5])).toBe(false);
  });

  it("threshold is 0.05 from GDD", () => {
    expect(MIN_DISH_WEIGHT).toBe(0.05);
  });

  it("handles empty dish list", () => {
    expect(tooPriceyToOrder([])).toBe(true);
  });
});

describe("Guest types integration (§5.1 + §5.3)", () => {
  it("VIP can afford premium dishes easily", () => {
    const vipBudget = GUEST_TYPES.vip.budget; // 160,000
    const premiumDishPrice = 50_000;
    const affordability = dishAffordability(vipBudget, premiumDishPrice);
    expect(affordability).toBe(1.0); // Well within budget
  });

  it("student struggles with premium dishes", () => {
    const studentBudget = GUEST_TYPES.student.budget; // 15,000
    const premiumDishPrice = 40_000;
    const affordability = dishAffordability(studentBudget, premiumDishPrice);
    // (15k/40k)^2 = 0.375^2 = 0.140625
    expect(affordability).toBeCloseTo(0.140625, 5);
  });

  it("office worker at Mahal pricing (×1.25)", () => {
    const officeBudget = GUEST_TYPES.office.budget; // 40,000
    const normalPrice = 20_000;
    const mahalPrice = normalPrice * 1.25; // 25,000
    const normalAff = dishAffordability(officeBudget, normalPrice);
    const mahalAff = dishAffordability(officeBudget, mahalPrice);
    // Both affordable, but mahal slightly less
    expect(normalAff).toBe(1.0);
    expect(mahalAff).toBe(1.0); // 40k > 25k, still affordable
  });

  it("demonstrates why premium pricing only works with wealthy guests", () => {
    // 5-star dish at 40k (Mahal pricing)
    const richBudget = GUEST_TYPES.vip.budget;      // 160k
    const poorBudget = GUEST_TYPES.student.budget;   // 15k
    const premiumPrice = 40_000;

    const richWeight = dishWeight(1.0, richBudget, premiumPrice, 5);
    const poorWeight = dishWeight(1.0, poorBudget, premiumPrice, 5);

    // Rich: full affordability + quality bonus
    expect(richWeight).toBeCloseTo(1.5, 1); // 1.0 × 1.0 × 1.5

    // Poor: low affordability despite same quality
    // (15k/40k)^2 × 1.5 = 0.140625 × 1.5 = 0.2109
    expect(poorWeight).toBeLessThan(0.25);
    expect(richWeight / poorWeight).toBeGreaterThan(5); // 7× difference
  });
});
