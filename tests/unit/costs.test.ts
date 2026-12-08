/**
 * Unit tests for cost lines system (costs.ts, GDD §7 T2 MVP).
 */
import { describe, expect, it } from "vitest";
import {
  COSTS,
  calculatePackagingCost,
  GAME_YEAR_DAYS,
  PERMITS_MONTHLY,
  QRIS_SHARE,
  merchantTier,
  paymentFees,
  permitsPerDay,
} from "@game/tycoon/costs";

describe("COSTS definitions (§7 running-cost table)", () => {
  it("has all 11 cost categories", () => {
    const ids = Object.keys(COSTS);
    expect(ids).toHaveLength(11);
    expect(ids).toContain("ingredients");
    expect(ids).toContain("packaging");
    expect(ids).toContain("payment");
    expect(ids).toContain("wages");
    expect(ids).toContain("rent");
    expect(ids).toContain("utilities");
    expect(ids).toContain("cleaning");
    expect(ids).toContain("maintenance");
    expect(ids).toContain("marketing");
    expect(ids).toContain("delivery");
    expect(ids).toContain("permits");
  });

  it("every cost has required fields", () => {
    for (const cost of Object.values(COSTS)) {
      expect(cost.id).toBeDefined();
      expect(cost.name).toBeTruthy();
      expect(cost.chargedWhen).toBeTruthy();
      expect(cost.drivenBy).toBeTruthy();
      expect(cost.playerControl).toBeTruthy();
    }
  });

  it("packaging charged per takeaway/delivery", () => {
    const packaging = COSTS.packaging;
    expect(packaging.name).toBe("Kemasan (Packaging)");
    expect(packaging.chargedWhen).toContain("takeaway");
    expect(packaging.chargedWhen).toContain("delivery");
  });

  it("payment fees per transaction", () => {
    const payment = COSTS.payment;
    expect(payment.name).toBe("Biaya Pembayaran");
    expect(payment.chargedWhen).toContain("transaction");
    expect(payment.playerControl).toContain("channel");
  });

  it("permits monthly", () => {
    const permits = COSTS.permits;
    expect(permits.chargedWhen).toContain("monthly");
  });
});

describe("calculatePackagingCost (T2 MVP)", () => {
  it("returns flat rate for basic packaging", () => {
    const cost = calculatePackagingCost("takeaway", 1, "basic");
    expect(cost).toBe(500); // base rate
  });

  it("increases with branch tier", () => {
    const tier1 = calculatePackagingCost("takeaway", 1, "basic");
    const tier2 = calculatePackagingCost("takeaway", 2, "basic");
    const tier3 = calculatePackagingCost("takeaway", 3, "basic");

    expect(tier2).toBeGreaterThan(tier1);
    expect(tier3).toBeGreaterThan(tier2);
  });

  it("increases with packaging quality", () => {
    const basic = calculatePackagingCost("takeaway", 1, "basic");
    const better = calculatePackagingCost("takeaway", 1, "better");
    const best = calculatePackagingCost("takeaway", 1, "best");

    expect(better).toBeGreaterThan(basic);
    expect(best).toBeGreaterThan(better);
  });

  it("delivery has higher packaging (box)", () => {
    const takeaway = calculatePackagingCost("takeaway", 1, "basic");
    const delivery = calculatePackagingCost("delivery", 1, "basic");

    expect(delivery).toBeGreaterThan(takeaway);
  });
});

describe("merchant tier (§7, PP 7/2021)", () => {
  it("is micro up to Rp2bn a year, small up to Rp15bn, then medium", () => {
    expect(merchantTier(2_000_000_000 / GAME_YEAR_DAYS)).toBe("mikro");
    expect(merchantTier(2_000_000_001 / GAME_YEAR_DAYS)).toBe("kecil");
    expect(merchantTier(15_000_000_001 / GAME_YEAR_DAYS)).toBe("menengah");
  });
});

describe("paymentFees (§7: real QRIS rates)", () => {
  it("a micro merchant pays nothing; a larger one 0.7% on the QRIS share", () => {
    expect(paymentFees(1_000_000, "mikro")).toBe(0);
    expect(paymentFees(1_000_000, "kecil")).toBe(Math.round(1_000_000 * QRIS_SHARE * 0.007));
  });
});

describe("permitsPerDay (§7 game estimate)", () => {
  it("is the tier's monthly amount spread over a 28-day month, growing with size", () => {
    expect(permitsPerDay("mikro")).toBe(Math.round(PERMITS_MONTHLY.mikro / 28));
    expect(permitsPerDay("kecil")).toBeGreaterThan(permitsPerDay("mikro"));
    expect(permitsPerDay("menengah")).toBeGreaterThan(permitsPerDay("kecil"));
  });
});
