/**
 * T2 phase 3, ordering (gameplay-loop.md §9 reorder assistant, §9.1 suppliers): the
 * order plan, pasar prices and late deliveries, changing tonight's order, and the
 * emergency buy.
 */
import { describe, expect, it } from "vitest";
import { gameTime } from "@game/tycoon/calendar";
import type { BranchState } from "@game/tycoon/economy";
import { servingsInStock, stockQty } from "@game/tycoon/ingredients";
import { parseState } from "@game/tycoon/save";
import { EMERGENCY_SERVINGS, SUPPLIERS, createPurchaseOrder, planSafety } from "@game/tycoon/suppliers";
import { emergencyBuy, emergencyCost, forecastServings, initialState, orderCost, planOrder, sell, setOrderPlan, startDayNow, takeStockBackground, tickClock, type GameState } from "@game/tycoon/state";
import { recordTake } from "@game/tycoon/ledger";

const DAY_SEC = 600;
const OPEN: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 1 }, chefs: 2, waiters: 2 };

function game(b: Partial<BranchState> = {}): GameState {
  return { ...initialState(0), branches: { kemang: { ...OPEN, stock: [], ...b } } };
}

/** The game at 02:00+ on day 1, after its close and nightly order. */
function closedNight(b: Partial<BranchState> = {}): GameState {
  return tickClock(game(b), DAY_SEC + 1);
}

describe("the order plan (§9)", () => {
  it("scales the safety factor by level and the supplier's reliability", () => {
    expect(planSafety({ level: "aman", supplier: "agen" })).toBeCloseTo(1.35, 10);
    expect(planSafety({ level: "seimbang", supplier: "pasar" })).toBeCloseTo(1.15 * 1.01, 10);
  });

  it("orders more when safer, and pasar prices sit at ×0.85 within ±8%", () => {
    const g = game();
    const qty = (level: "hemat" | "aman") => planOrder(g, "kemang", 1, { level, supplier: "agen" }).find((o) => o.ingredientId === "beras")?.qty ?? 0;
    expect(qty("aman")).toBeGreaterThan(qty("hemat"));
    for (const o of planOrder(g, "kemang", 1, { level: "seimbang", supplier: "pasar" })) {
      const base = { beras: 12_000, telur: 2_500, minyak: 15_000, bumbu: 8_000, teh: 10_000, gula: 13_000, es: 5_000 }[o.ingredientId];
      expect(o.supplierId).toBe("pasar");
      expect(o.unitPrice).toBeGreaterThanOrEqual(Math.floor(base * 0.85 * 0.92));
      expect(o.unitPrice).toBeLessThanOrEqual(Math.ceil(base * 0.85 * 1.08));
    }
  });

  it("raises a small agen order to its minimum", () => {
    // nearly everything is already in stock: the top-up alone would be under Rp50,000
    const full = planOrder(game(), "kemang", 1, { level: "seimbang", supplier: "agen" });
    const stock = full.map((o) => ({ ingredientId: o.ingredientId, quantity: o.qty * 0.97, quality: 1, receivedDay: 1, expiresDay: 300, storageType: "kering" as const, unitCost: o.unitPrice }));
    const small = planOrder(game({ stock }), "kemang", 1, { level: "seimbang", supplier: "agen" });
    expect(small.length).toBeGreaterThan(0);
    expect(small.reduce((s, o) => s + o.totalCost, 0)).toBeGreaterThanOrEqual(SUPPLIERS.agen.minOrder - 1);
  });

  it("the nightly order follows the plan's supplier", () => {
    const night = closedNight({ orderPlan: { level: "hemat", supplier: "pasar" } });
    const orders = night.branches.kemang?.incoming ?? [];
    expect(orders.length).toBeGreaterThan(0);
    for (const o of orders) expect(o.supplierId).toBe("pasar");
  });
});

describe("changing tonight's order (§9: before it's dispatched)", () => {
  it("in the closed window refunds tonight's order and places the new one", () => {
    const night = closedNight();
    const before = night.lastStatement?.branches.kemang?.restock ?? 0;
    const r = setOrderPlan(night, "kemang", { level: "aman", supplier: "agen" });
    if (!r.ok) throw new Error("plan refused");
    const after = r.state.lastStatement?.branches.kemang?.restock ?? 0;
    expect(after).toBeGreaterThan(before);
    expect(night.money - r.state.money).toBeCloseTo(after - before, 0);
    expect(r.state.branches.kemang?.incoming?.every((o) => o.orderId.includes("agen"))).toBe(true);
    expect(r.state.branches.kemang?.orderPlan).toEqual({ level: "aman", supplier: "agen" });
    // the dialog's cost for the plan now in force is tonight's order
    expect(orderCost(r.state, "kemang", { level: "aman", supplier: "agen" })).toBe(after);
  });

  it("by day estimates tonight's order after today's expected sales, never a misleading zero", () => {
    // a fresh morning: the shelf holds today's delivery, which today's guests will use
    const morning = startDayNow(closedNight());
    expect(orderCost(morning, "kemang", { level: "seimbang", supplier: "agen" })).toBeGreaterThan(SUPPLIERS.agen.minOrder);
  });

  it("by day only sets the plan for tonight", () => {
    const g = game();
    const r = setOrderPlan(g, "kemang", { level: "hemat", supplier: "pasar" });
    if (!r.ok) throw new Error("plan refused");
    expect(r.state.money).toBe(g.money);
    expect(r.state.branches.kemang?.incoming ?? []).toHaveLength(0);
  });
});

describe("a late pasar delivery (§9.1: late by half a phase)", () => {
  it("arrives at 08:00 instead of 06:00", () => {
    const late = { ...createPurchaseOrder("kemang-1-pasar-beras", "pasar", "beras", 5, 10_000, 1), status: "late" as const };
    const dawn: GameState = { ...game({ incoming: [late] }), worldMinutes: 360 + 1440 };
    expect(gameTime(dawn.worldMinutes).day).toBe(2);
    const seven = tickClock(dawn, 30); // 07:00
    expect(stockQty(seven.branches.kemang?.stock ?? [], "beras")).toBe(0);
    const eight = tickClock(seven, 31); // past 08:00
    expect(stockQty(eight.branches.kemang?.stock ?? [], "beras")).toBe(5);
  });
});

describe("the forecast learns real demand (§9)", () => {
  it("after a busy day orders for what really sold, weather taken out", () => {
    const g = game();
    const analytic = Object.values(forecastServings(g, "kemang", 2)).reduce((s: number, v) => s + (v ?? 0), 0);
    // a full open day that served far more than the analytic estimate
    const busy = tickClock(sell(g, "kemang", 0, 0, Math.round(analytic * 2)), DAY_SEC + 1);
    const learned = Object.values(forecastServings(busy, "kemang", 2)).reduce((s: number, v) => s + (v ?? 0), 0);
    expect(learned).toBeGreaterThan(analytic * 1.5);
  });

  it("with demand 30% above the estimate, the default plan stops selling out once it has learned", () => {
    let g = startDayNow(tickClock(game(), DAY_SEC + 1));
    for (let day = 2; day <= 11; day++) {
      const est = forecastServings({ ...g, branches: { kemang: { ...(g.branches.kemang as BranchState), demand: 0 } } }, "kemang", day);
      const want = { nasi_goreng: (est.nasi_goreng ?? 0) * 1.3, es_teh: (est.es_teh ?? 0) * 1.3 };
      const guests = want.nasi_goreng + want.es_teh;
      g = takeStockBackground(g, "kemang", guests, want);
      const missed = g.ledger.branches.kemang?.missed ?? 0;
      // the first busy day misses; one day of learning is enough
      if (day >= 3) expect(missed).toBeLessThan(0.01);
      // the day's guests and its open hours, as play records them
      g = tickClock(recordTake(g, "kemang", { guests: guests - missed }), DAY_SEC + 1);
      expect(g.lastStatement?.day).toBe(day);
      g = startDayNow(g);
    }
  });
});

describe("emergency buy (§9.1 darurat)", () => {
  it("brings a few servings at once at ×1.6", () => {
    const g = game();
    const r = emergencyBuy(g, "kemang", "nasi_goreng");
    if (!r.ok) throw new Error("buy refused");
    expect(servingsInStock("nasi_goreng", r.state.branches.kemang?.stock ?? [])).toBe(EMERGENCY_SERVINGS);
    // 10 × (0.15 kg rice × 12,000 + 1 egg × 2,500 + 0.02 l oil × 15,000 + 0.1 pak × 8,000) × 1.6
    expect(emergencyCost("nasi_goreng")).toBe(86_400);
    expect(g.money - r.state.money).toBe(86_400);
  });

  it("is refused without the cash", () => {
    expect(emergencyBuy({ ...game(), money: 1_000 }, "kemang", "nasi_goreng").ok).toBe(false);
  });
});

describe("the plan in the save", () => {
  it("round-trips, and an unknown plan falls back to the default", () => {
    const g = game({ orderPlan: { level: "aman", supplier: "pasar" } });
    expect(parseState(JSON.parse(JSON.stringify(g)), 1_000).branches.kemang?.orderPlan).toEqual({ level: "aman", supplier: "pasar" });
    const raw = JSON.parse(JSON.stringify(g)) as { branches: { kemang: { orderPlan: unknown } } };
    raw.branches.kemang.orderPlan = { level: "boros", supplier: "pasar" };
    expect(parseState(raw, 1_000).branches.kemang?.orderPlan).toBeUndefined();
  });
});
