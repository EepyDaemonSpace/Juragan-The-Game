/**
 * Unit tests for cost lines system (costs.ts, GDD §7 T2 MVP).
 */
import { describe, expect, it } from "vitest";
import {
  COSTS,
  calculatePackagingCost,
  calculatePaymentFee,
  calculateWasteCost,
  calculatePermitCost,
  calculateDailyCosts,
  type DailyCostSummary,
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

describe("calculatePaymentFee (T2 MVP)", () => {
  it("cash has no fee", () => {
    expect(calculatePaymentFee("cash", 10_000, 1)).toBe(0);
  });

  it("QRIS has small fee", () => {
    const fee1 = calculatePaymentFee("qris", 10_000, 1);
    const fee2 = calculatePaymentFee("qris", 10_000, 2);
    const fee3 = calculatePaymentFee("qris", 10_000, 3);

    expect(fee1).toBe(200);
    expect(fee2).toBe(400);
    expect(fee3).toBe(600);
  });

  it("card has fixed fee + percentage", () => {
    const fee1 = calculatePaymentFee("card", 10_000, 1);
    // 300 fixed + 10000 × 0.02 = 500
    expect(fee1).toBe(500);

    const fee2 = calculatePaymentFee("card", 50_000, 1);
    // 300 fixed + 50000 × 0.02 = 1300
    expect(fee2).toBe(1300);
  });
});

describe("calculateWasteCost (T2 MVP)", () => {
  it("cost = quantity × base price", () => {
    const cost = calculateWasteCost(100, 12_000);
    expect(cost).toBe(1_200_000);
  });

  it("applies quality adjust", () => {
    const base = calculateWasteCost(100, 12_000, 1.0);
    const better = calculateWasteCost(100, 12_000, 1.2);
    const worse = calculateWasteCost(100, 12_000, 0.8);

    expect(better).toBeGreaterThan(base);
    expect(worse).toBeLessThan(base);
  });

  it("returns 0 when no spoilage", () => {
    expect(calculateWasteCost(0, 12_000)).toBe(0);
  });
});

describe("calculatePermitCost (T2 MVP)", () => {
  it("UMI business costs 50k/month", () => {
    const cost = calculatePermitCost(1, 3.0, "UMI");
    expect(cost).toBe(50_000);
  });

  it("higher tier businesses cost more", () => {
    const umi = calculatePermitCost(1, 3.0, "UMI");
    const kecil = calculatePermitCost(1, 3.0, "Kecil");
    const sedang = calculatePermitCost(1, 3.0, "Sedang");
    const besar = calculatePermitCost(1, 3.0, "Besar");

    expect(kecil).toBeGreaterThan(umi);
    expect(sedang).toBeGreaterThan(kecil);
    expect(besar).toBeGreaterThan(sedang);
  });

  it("rating affects cost", () => {
    const lowRating = calculatePermitCost(1, 2.0, "UMI");
    const highRating = calculatePermitCost(1, 4.0, "UMI");

    // Rating formula: 1 + (rating - 3) * 0.05
    // rating 2.0: 1 + (2-3)*0.05 = 0.95 → 47500
    // rating 4.0: 1 + (4-3)*0.05 = 1.05 → 52500
    // So high rating = higher cost (not lower as I thought)
    expect(highRating).toBeGreaterThan(lowRating);
  });

  it("pro-rates for daily display", () => {
    const monthly = calculatePermitCost(1, 3.0, "UMI");
    const daily = monthly / 30;
    expect(daily).toBeCloseTo(1666.67, 0);
  });
});

describe("calculateDailyCosts (§7)", () => {
  const orders = [
    { channel: "cash" as const, amount: 15_000, hasPackaging: false },
    { channel: "takeaway" as const, amount: 25_000, hasPackaging: true },
    { channel: "delivery" as const, amount: 30_000, hasPackaging: true },
  ];

  const branch = {
    branchTier: 1,
    merchantTier: 1,
    staffCost: 100_000,
    rentPerDay: 20_000,
    electricityCost: 50_000,
    cleaningCost: 10_000,
  };

  const waste = {
    spoiledQty: 0,
    ingredientBasePrice: 0,
  };

  it("sums all cost categories", () => {
    const summary = calculateDailyCosts(orders, branch, waste);

    // Payment for cash is 0, but takeaway/delivery use QRIS
    expect(summary.payment).toBe(400); // 200 + 200 for QRIS
    expect(summary.wages).toBe(branch.staffCost);
    expect(summary.rent).toBe(branch.rentPerDay);
    expect(summary.utilities).toBe(branch.electricityCost);
    expect(summary.cleaning).toBe(branch.cleaningCost);
  });

  it("includes packaging costs", () => {
    const summary = calculateDailyCosts(orders, branch, waste);

    // Takeaway: 500, Delivery: 600 (1.2×)
    // Total: 1100
    expect(summary.packaging).toBe(1100);
  });

  it("sums to total", () => {
    const summary = calculateDailyCosts(orders, branch, waste);

    const expectedTotal = summary.packaging + summary.payment + summary.wages + summary.rent + summary.utilities + summary.cleaning + summary.maintenance + summary.marketing + summary.delivery + summary.permits + summary.ingredients;
    expect(summary.total).toBe(expectedTotal);
  });

  it("handles waste cost", () => {
    const wasteData = {
      spoiledQty: 100,
      ingredientBasePrice: 12_000,
    };

    const summary = calculateDailyCosts(orders, branch, wasteData);

    expect(summary.ingredients).toBe(1_200_000);
  });

  it("returns 0 when no orders", () => {
    const summary = calculateDailyCosts([], branch, waste);

    expect(summary.packaging).toBe(0);
    expect(summary.payment).toBe(0);
    expect(summary.total).toBeGreaterThan(0); // still has wages, rent, utilities
  });
});
