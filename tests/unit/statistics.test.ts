import { describe, expect, it } from "vitest";
import {
  busiestHour,
  branchesOpened,
  recordDishSale,
  recordOrderByHour,
  recordOrderTime,
  recordTip,
  recountMasteredDishes,
  updatePlayTime,
} from "../../src/game/tycoon/statistics";
import { initialState } from "../../src/game/tycoon/state";

describe("statistics tracking", () => {
  it("records tips collected", () => {
    let s = initialState(0);
    s = recordTip(s, 5000);
    s = recordTip(s, 3000);
    expect(s.stats.tipsCollected).toBe(8000);
  });

  it("tracks best-selling dish", () => {
    let s = initialState(0);
    s = recordDishSale(s, "nasi_goreng");
    s = recordDishSale(s, "es_teh");
    s = recordDishSale(s, "nasi_goreng");
    s = recordDishSale(s, "nasi_goreng");

    expect(s.stats.bestSeller).toEqual({ dish: "nasi_goreng", count: 3 });
    expect(s.stats.dishSales.nasi_goreng).toBe(3);
    expect(s.stats.dishSales.es_teh).toBe(1);
  });

  it("records fastest order time", () => {
    let s = initialState(0);
    s = recordOrderTime(s, 25.5);
    expect(s.stats.fastestOrderSec).toBe(25.5);

    s = recordOrderTime(s, 18.2);
    expect(s.stats.fastestOrderSec).toBe(18.2);

    s = recordOrderTime(s, 30.0);
    expect(s.stats.fastestOrderSec).toBe(18.2); // doesn't update
  });

  it("tracks orders by hour", () => {
    let s = initialState(0);
    s = recordOrderByHour(s, 12); // lunch
    s = recordOrderByHour(s, 12);
    s = recordOrderByHour(s, 18); // dinner
    s = recordOrderByHour(s, 12);

    expect(s.stats.ordersByHour[12]).toBe(3);
    expect(s.stats.ordersByHour[18]).toBe(1);
    expect(busiestHour(s.stats)).toBe(12);
  });

  it("updates play time", () => {
    let s = initialState(0);
    s = updatePlayTime(s, 60); // 1 minute
    s = updatePlayTime(s, 120); // 2 minutes
    expect(s.stats.playTimeSeconds).toBe(180);
  });

  it("counts mastered dishes (5 stars)", () => {
    let s = initialState(0);
    s = { ...s, menu: { es_teh: 25, nasi_goreng: 15, mie_goreng: 10, sate_ayam: 5 } };
    s = recountMasteredDishes(s);
    expect(s.stats.dishesMastered).toBe(1); // only es_teh at level 25 has 5 stars
  });

  it("counts branches opened", () => {
    let s = initialState(0);
    const kemangBranch = s.branches.kemang!;
    const gambirBranch = { lots: 1, facilities: {}, chefs: 0, waiters: 0 };
    s = { ...s, branches: { kemang: kemangBranch, gambir: gambirBranch } as any };
    expect(branchesOpened(s)).toBe(2);
  });
});
