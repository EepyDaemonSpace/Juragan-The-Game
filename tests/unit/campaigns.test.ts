/**
 * Unit tests for campaigns system (campaigns.ts, GDD §7.4 T2 MVP).
 */
import { describe, expect, it } from "vitest";
import {
  CAMPAIGNS,
  campaignBoost,
  campaignCost,
  campaignStrength,
} from "@game/tycoon/campaigns";
import { GUEST_TYPES } from "@game/tycoon/guests";

describe("CAMPAIGNS definitions (§7.4)", () => {
  it("has all 8 campaign types", () => {
    const ids = Object.keys(CAMPAIGNS);
    expect(ids).toHaveLength(8);
    expect(ids).toContain("spanduk");
    expect(ids).toContain("promo_medsos");
    expect(ids).toContain("promo_pembukaan");
    expect(ids).toContain("kartu_loyalitas");
    expect(ids).toContain("influencer");
    expect(ids).toContain("kerja_sama");
    expect(ids).toContain("booth_acara");
    expect(ids).toContain("aplikasi_antar");
  });

  it("spanduk has cost 150k, duration 1 day", () => {
    const spanduk = CAMPAIGNS.spanduk;
    expect(spanduk.cost).toBe(150_000);
    expect(spanduk.duration).toBe(1);
    expect(spanduk.effect.traffic).toBe(1.15);
  });

  it("promo_medsos has cost 300k, duration 2 days", () => {
    const promo = CAMPAIGNS.promo_medsos;
    expect(promo.cost).toBe(300_000);
    expect(promo.duration).toBe(2);
    expect(promo.effect.traffic).toBe(1.25);
  });

  it("promo_pembukaan has price -15% discount", () => {
    const promo = CAMPAIGNS.promo_pembukaan;
    expect(promo.effect.priceMult).toBe(0.85);
  });

  it("influencer has high cost but rating effect", () => {
    const influencer = CAMPAIGNS.influencer;
    expect(influencer.cost).toBe(2_000_000);
    expect(influencer.duration).toBe(1);
    expect(influencer.effect.traffic).toBe(1.4);
  });
});

describe("campaignBoost (§7.4)", () => {
  const run = { id: "promo_medsos" as const, startDay: 5, endDay: 6, strength: 1, cost: 300_000, extraGuests: 0, contribution: 0 };

  it("raises arrivals only on the campaign's own days", () => {
    expect(campaignBoost(run, 4)).toBe(1);
    expect(campaignBoost(run, 5)).toBeCloseTo(1.25, 10);
    expect(campaignBoost(run, 6)).toBeCloseTo(1.25, 10);
    expect(campaignBoost(run, 7)).toBe(1);
    expect(campaignBoost(undefined, 5)).toBe(1);
  });

  it("a viral day doubles the boost; a repeat works at half", () => {
    expect(campaignBoost({ ...run, viralDay: 5 }, 5)).toBeCloseTo(1.5, 10);
    expect(campaignBoost({ ...run, strength: 0.5 }, 5)).toBeCloseTo(1.125, 10);
  });
});

describe("campaignStrength and campaignCost (§7.4, §7.5)", () => {
  it("a promo repeated within 3 days of the last one ending works at 50%", () => {
    const last = { id: "promo_medsos" as const, endDay: 10, cost: 300_000, extraGuests: 50, contribution: 400_000 };
    expect(campaignStrength("promo_medsos", 13, last)).toBe(0.5);
    expect(campaignStrength("promo_medsos", 14, last)).toBe(1);
    // a banner is paid by the day: renewing it isn't a repeat
    expect(campaignStrength("spanduk", 11, { ...last, id: "spanduk" })).toBe(1);
  });

  it("costs scale with the location's rent band", () => {
    expect(campaignCost("spanduk", 1)).toBe(150_000);
    expect(campaignCost("promo_medsos", 1.5)).toBe(450_000);
  });
});

describe("Campaign effects with actual guest types", () => {
  it("spanduk increases student and ojek shares", () => {
    const spanduk = CAMPAIGNS.spanduk;
    expect(spanduk.effect.guestShare?.student).toBe(1.3);
    expect(spanduk.effect.guestShare?.ojek).toBe(1.3);
  });

  it("promo_medsos increases student share", () => {
    const promo = CAMPAIGNS.promo_medsos;
    expect(promo.effect.guestShare?.student).toBe(1.25);
  });

  it("guest share targets are valid guest types", () => {
    for (const campaign of Object.values(CAMPAIGNS)) {
      if (campaign.effect.guestShare) {
        for (const type of Object.keys(campaign.effect.guestShare)) {
          // Verify it's a valid guest type
          expect(Object.keys(GUEST_TYPES)).toContain(type);
        }
      }
    }
  });
});
