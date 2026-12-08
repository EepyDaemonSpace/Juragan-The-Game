import { describe, expect, it } from "vitest";
import { BAG_FLOOR, STARTER_FLOOR, canBuy, grantItem, offlineMult, tipMult } from "../../src/game/tycoon/shop";
import { computeOffline, initialState } from "../../src/game/tycoon/state";
import { UnavailableProvider, priceLabel } from "../../src/game/tycoon/payments";

describe("shop", () => {
  it("one-time items are owned after one purchase and never granted twice", () => {
    const s0 = initialState(0);
    const s1 = grantItem(s0, "starter");
    expect(s1.iapOwned).toEqual(["starter"]);
    expect(s1.money).toBe(s0.money + STARTER_FLOOR);
    expect(canBuy(s1, "starter")).toBe(false);
    expect(grantItem(s1, "starter")).toBe(s1);
  });

  it("consumables can be bought again and are not recorded as owned", () => {
    const s1 = grantItem(initialState(0), "money_bag");
    const s2 = grantItem(s1, "money_bag");
    expect(s2.money).toBe(initialState(0).money + 2 * BAG_FLOOR);
    expect(s2.iapOwned).toEqual([]);
  });

  it("night shift doubles offline earnings and the tip magnet doubles tip odds", () => {
    const base = { ...initialState(0), menu: { es_teh: 5, nasi_goreng: 5 }, branches: { kemang: { lots: 1, facilities: { kitchen: 2, dining: 3 }, chefs: 2, waiters: 2 } } };
    const plain = computeOffline(base, 3_600_000).amount;
    const night = computeOffline(grantItem(base, "night_shift"), 3_600_000).amount;
    expect(plain).toBeGreaterThan(0);
    // both amounts are floored from the same net, so double can be 1 rupiah over 2 × the floored one
    expect(night - plain * 2).toBeGreaterThanOrEqual(0);
    expect(night - plain * 2).toBeLessThanOrEqual(1);
    expect(offlineMult(base)).toBe(1);
    expect(tipMult(grantItem(base, "tip_magnet"))).toBe(2);
  });

  it("free play is unaffected without a payment provider", async () => {
    const p = new UnavailableProvider();
    expect(p.available).toBe(false);
    expect((await p.purchase()).status).toBe("failed");
    expect(priceLabel(15000)).toMatch(/^Rp 15[.,]000$/);
  });
});
