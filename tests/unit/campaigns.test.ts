/**
 * Unit tests for campaigns system (campaigns.ts, GDD §7.4 T2 MVP).
 */
import { describe, expect, it } from "vitest";
import {
  CAMPAIGNS,
  calculateCampaignForecast,
  isActive,
  applyCampaignEffects,
  forecastCampaign,
  type CampaignType,
} from "@game/tycoon/campaigns";
import { GUEST_TYPES, type GuestTypeId } from "@game/tycoon/guests";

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

describe("calculateCampaignForecast (§3.6 capacity warning)", () => {
  it("calculates expected guests for spanduk", () => {
    // Base: 6 arrivals/min (BASE_ARRIVALS_PER_MIN)
    // Spanduk: 15% traffic boost, 1 day
    // Expected: 6 × 1200 × 0.15 = 1080 guests

    const forecast = calculateCampaignForecast(6, CAMPAIGNS.spanduk, 20);

    expect(forecast.extraGuests).toBeCloseTo(1080, 0);
    expect(forecast.cost).toBe(150_000);
  });

  it("promo_medsos has higher traffic boost and viral potential", () => {
    // Base: 6 × 1200 × 0.25 = 1800 guests per day × 2 days = 3600 total
    // With viral (×2 for 1 day): 6 × 1200 × 0.25 × 2 = 3600 extra
    // Total with viral: 7200
    // maxGuests includes viral potential (1.2 multiplier on expected)

    const forecast = calculateCampaignForecast(6, CAMPAIGNS.promo_medsos, 20);

    // extraGuests is base expected (3600)
    // maxGuests includes viral (7200 + 20% = 8640)
    expect(forecast.maxGuests).toBeGreaterThan(3600);
    expect(forecast.cost).toBe(300_000);
  });

  it("promo_pembukaan with price discount", () => {
    const forecast = calculateCampaignForecast(6, CAMPAIGNS.promo_pembukaan, 20);

    // Traffic boost = 0 (price discount only, traffic is 1.0)
    expect(forecast.extraGuests).toBe(0);
    expect(forecast.cost).toBe(0);
  });

  it("capacity warning when forecast exceeds max serving", () => {
    // High base arrivals (30/min) with spanduk (1.15)
    // Daily capacity: 20 guests/min × 1200 min = 24,000
    // Forecast: 30 × 1200 × 0.15 = 5,400 extra guests

    const forecast = calculateCampaignForecast(30, CAMPAIGNS.spanduk, 20);

    expect(forecast.capacityWarning).toBe(false); // 5400 < 24000

    // Very high base arrivals to trigger warning
    const highForecast = calculateCampaignForecast(50, CAMPAIGNS.spanduk, 20);
    // 50 × 1200 × 0.15 = 9000 extra (still under 24000)

    // Try with very low capacity
    const lowCapacityForecast = calculateCampaignForecast(30, CAMPAIGNS.spanduk, 5);
    // Capacity: 5 × 1200 = 6000
    // Forecast: 5400 (under)
    expect(lowCapacityForecast.capacityWarning).toBe(false);

    const extremeForecast = calculateCampaignForecast(50, CAMPAIGNS.spanduk, 3);
    // Capacity: 3 × 1200 = 3600
    // Forecast: 5400 (over)
    expect(extremeForecast.capacityWarning).toBe(true);
  });

  it("returns min/max range for display", () => {
    const forecast = calculateCampaignForecast(6, CAMPAIGNS.spanduk, 20);

    // With viral potential (120% of expected as max)
    expect(forecast.maxGuests).toBeGreaterThan(forecast.minGuests);
  });
});

describe("isActive (campaign state)", () => {
  it("returns true for active campaign", () => {
    const campaign = {
      campaignId: "spanduk",
      branchId: "branch-1",
      startDay: 1,
      remainingDays: 3,
      totalCost: 150_000,
    };

    expect(isActive(campaign, 1)).toBe(true);
    expect(isActive(campaign, 2)).toBe(true);
    expect(isActive(campaign, 3)).toBe(true);
  });

  it("returns false when campaign ends", () => {
    const campaign = {
      campaignId: "spanduk",
      branchId: "branch-1",
      startDay: 1,
      remainingDays: 3,
      totalCost: 150_000,
    };

    expect(isActive(campaign, 4)).toBe(false); // 1 + 3 = 4, ended
  });

  it("returns false for past campaign", () => {
    const campaign = {
      campaignId: "spanduk",
      branchId: "branch-1",
      startDay: 1,
      remainingDays: 1,
      totalCost: 150_000,
    };

    expect(isActive(campaign, 100)).toBe(false);
  });
});

describe("applyCampaignEffects (§7.4)", () => {
  it("applies traffic multiplier for active campaign", () => {
    const campaign = {
      campaignId: "spanduk",
      branchId: "branch-1",
      startDay: 1,
      remainingDays: 3,
      totalCost: 150_000,
    };

    const base = { arrivals: 1.0 };
    const modified = applyCampaignEffects(base, campaign, 2);

    expect(modified.arrivals).toBeCloseTo(1.15, 10);
  });

  it("applies visibility boost", () => {
    const campaign = {
      campaignId: "spanduk",
      branchId: "branch-1",
      startDay: 1,
      remainingDays: 3,
      totalCost: 150_000,
    };

    const base = { visibility: 0 };
    const modified = applyCampaignEffects(base, campaign, 2);

    expect(modified.visibility).toBe(0.1);
  });

  it("applies guest share multipliers", () => {
    const campaign = {
      campaignId: "spanduk",
      branchId: "branch-1",
      startDay: 1,
      remainingDays: 3,
      totalCost: 150_000,
    };

    const base = {
      "guestShare_student": 1.0,
      "guestShare_ojek": 1.0,
    };
    const modified = applyCampaignEffects(base, campaign, 2);

    expect(modified["guestShare_student"]).toBeCloseTo(1.3, 10);
    expect(modified["guestShare_ojek"]).toBeCloseTo(1.3, 10);
  });

  it("applies viral boost for promo medsos", () => {
    const campaign = {
      campaignId: "promo_medsos",
      branchId: "branch-1",
      startDay: 1,
      remainingDays: 2,
      totalCost: 300_000,
      viral: true,
    };

    const base = { arrivals: 1.0 };
    const modified = applyCampaignEffects(base, campaign, 1);

    // Base 1.25 × viral 2 = 2.5
    expect(modified.arrivals).toBeCloseTo(2.5, 10);
  });

  it("applies price multiplier for promo pembukaan", () => {
    const campaign = {
      campaignId: "promo_pembukaan",
      branchId: "branch-1",
      startDay: 1,
      remainingDays: 1,
      totalCost: 0,
    };

    const base = { priceMult: 1.0 };
    const modified = applyCampaignEffects(base, campaign, 1);

    expect(modified.priceMult).toBeCloseTo(0.85, 10);
  });

  it("returns base when campaign ended", () => {
    const campaign = {
      campaignId: "spanduk",
      branchId: "branch-1",
      startDay: 1,
      remainingDays: 1,
      totalCost: 150_000,
    };

    const base = { arrivals: 1.0 };
    const modified = applyCampaignEffects(base, campaign, 100); // long after

    expect(modified).toBe(base); // no changes
  });
});

describe("forecastCampaign (§7.4)", () => {
  it("generates forecast for spanduk", () => {
    const forecast = forecastCampaign("spanduk", 6, 20);

    expect(forecast.campaignId).toBe("spanduk");
    expect(forecast.extraGuests).toBeGreaterThan(0);
    expect(forecast.cost).toBe(150_000);
  });

  it("generates forecast for promo_medsos", () => {
    const forecast = forecastCampaign("promo_medsos", 6, 20);

    expect(forecast.campaignId).toBe("promo_medsos");
    expect(forecast.extraGuests).toBeGreaterThan(3600); // 3600 base + viral
    expect(forecast.cost).toBe(300_000);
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
