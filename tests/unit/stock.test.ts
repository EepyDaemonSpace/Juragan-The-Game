/**
 * T2 phase 2, live ingredients (gameplay-loop.md §9, §0.1 D/H): stock taken by orders,
 * the honest menu, spoilage at the close, the nightly default order and its delivery,
 * and stock in the save.
 */
import { describe, expect, it } from "vitest";
import { gameTime } from "@game/tycoon/calendar";
import { availableDishes, branchParams, isOpen, type BranchState } from "@game/tycoon/economy";
import { MAX_BATCHES, receiveBatch, servingsInStock, spoilBatches, stockQty, takeServings, type IngredientId, type StockBatch } from "@game/tycoon/ingredients";
import { statementTotal } from "@game/tycoon/ledger";
import { parseState } from "@game/tycoon/save";
import { RestaurantSim, type SimEvent } from "@game/tycoon/sim";
import { seatsFor } from "@game/tycoon/layout";
import { applyOfflineStock, computeOffline, forecastServings, initialState, startDayNow, takeStock, takeStockBackground, tickClock, type GameState } from "@game/tycoon/state";

const DAY_SEC = 600;

function batch(ingredientId: IngredientId, quantity: number, expiresDay: number, unitCost = 1_000, receivedDay = 1): StockBatch {
  return { ingredientId, quantity, quality: 1, receivedDay, expiresDay, storageType: ingredientId === "telur" ? "dingin" : ingredientId === "es" ? "beku" : "kering", unitCost };
}

/** Enough for `n` nasi goreng and `n` es teh. */
function shelf(n: number): StockBatch[] {
  return [
    batch("beras", 0.15 * n, 90),
    batch("telur", n, 21),
    batch("minyak", 0.02 * n, 180),
    batch("bumbu", 0.1 * n, 60),
    batch("teh", 0.01 * n, 365),
    batch("gula", 0.03 * n, 365),
    batch("es", 0.1 * n, 90),
  ];
}

/** An open warung (the starting stall opens once a helper is hired, §3.3). */
const OPEN: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 1 }, chefs: 2, waiters: 2 };

function openGame(): GameState {
  return { ...initialState(0), branches: { kemang: OPEN } };
}

function withStock(stock: StockBatch[]): GameState {
  return { ...openGame(), branches: { kemang: { ...OPEN, stock } } };
}

describe("taking stock (§9 FEFO)", () => {
  it("takes the earliest-expiring batch first and never changes the input", () => {
    const stock = [batch("telur", 5, 30, 3_000), batch("telur", 5, 10, 2_000), ...shelf(10).filter((b) => b.ingredientId !== "telur")];
    const t = takeServings("nasi_goreng", stock, 6);
    expect(t.made).toBe(6);
    // 5 eggs at 2,000 (expiring day 10) then 1 at 3,000
    expect(stockQty(t.batches, "telur")).toBe(4);
    expect(t.batches.find((b) => b.ingredientId === "telur")?.expiresDay).toBe(30);
    expect(stockQty(stock, "telur")).toBe(10);
  });

  it("makes as much as the scarcest ingredient allows", () => {
    const stock = shelf(10).map((b) => (b.ingredientId === "telur" ? { ...b, quantity: 3 } : b));
    expect(servingsInStock("nasi_goreng", stock)).toBe(3);
    expect(takeServings("nasi_goreng", stock, 8).made).toBe(3);
  });
});

describe("spoilage and receiving (§9 freshness, batches)", () => {
  it("throws out at the close what won't be usable tomorrow, at its cost", () => {
    // eggs received day 1 with a 21-day shelf life have no quality left on day 22
    const { kept, waste } = spoilBatches([batch("telur", 4, 22, 2_500), batch("beras", 1, 91)], 22);
    expect(kept.map((b) => b.ingredientId)).toEqual(["beras"]);
    expect(waste).toBe(10_000);
  });

  it("keeps at most MAX_BATCHES per ingredient, merging into the newest", () => {
    let stock: readonly StockBatch[] = [];
    for (let d = 1; d <= MAX_BATCHES + 2; d++) stock = receiveBatch(stock, batch("beras", 1, 90 + d, 1_000 + d, d));
    expect(stock.filter((b) => b.ingredientId === "beras")).toHaveLength(MAX_BATCHES);
    expect(stockQty(stock, "beras")).toBe(MAX_BATCHES + 2);
  });
});

describe("the honest menu (§9)", () => {
  it("offers a recipe dish only while it can be made; an untracked branch offers every dish", () => {
    const b = initialState(0).branches.kemang as BranchState;
    expect(availableDishes(b, { es_teh: 1, nasi_goreng: 1 })).toEqual(["es_teh", "nasi_goreng"]);
    const noRice = shelf(10).filter((x) => x.ingredientId !== "beras");
    expect(availableDishes({ ...b, stock: noRice }, { es_teh: 1, nasi_goreng: 1 })).toEqual(["es_teh"]);
    expect(branchParams({ ...b, stock: [] }, { es_teh: 1, nasi_goreng: 1 }, "kemang").open).toBe(false);
  });
});

describe("takeStock (§0.1 D orderPlaced)", () => {
  it("books the serving's cost on the day's books but not on cash", () => {
    const g = withStock(shelf(10));
    const r = takeStock(g, "kemang", "nasi_goreng");
    expect(r.ok).toBe(true);
    expect(r.state.money).toBe(g.money);
    expect(r.state.ledger.branches.kemang?.cogs).toBeCloseTo(0.15 * 1_000 + 1_000 + 0.02 * 1_000 + 0.1 * 1_000, 6);
    expect(servingsInStock("nasi_goreng", r.state.branches.kemang?.stock ?? [])).toBe(9);
  });

  it("says no when sold out and lists the dish for the report", () => {
    const r = takeStock(withStock(shelf(0)), "kemang", "nasi_goreng");
    expect(r.ok).toBe(false);
    expect(r.state.dayStats.soldOut).toEqual(["nasi_goreng"]);
  });
});

describe("the sim offers another dish, or the guest leaves (§9)", () => {
  const b = OPEN;
  const sim = (take: (d: "es_teh" | "nasi_goreng") => boolean): SimEvent[] => {
    const s = new RestaurantSim(
      { seats: seatsFor(b), stoves: [{ x: 2.2, y: 1.6 }], params: branchParams(b, { es_teh: 1, nasi_goreng: 1 }, "kemang"), dishes: ["es_teh", "nasi_goreng"], dishPrices: { es_teh: 4_000, nasi_goreng: 15_000 }, takeStock: (d) => take(d as "es_teh" | "nasi_goreng") },
      () => 0.5,
    );
    const events: SimEvent[] = [];
    for (let t = 0; t < 120; t += 0.1) events.push(...s.update(0.1));
    return events;
  };

  it("orders only what stock allows", () => {
    const ordered = sim((d) => d === "es_teh").filter((e) => e.type === "ordered");
    expect(ordered.length).toBeGreaterThan(0);
    for (const e of ordered) expect(e.type === "ordered" && e.dish).toBe("es_teh");
  });

  it("leaves with no payment when everything is sold out", () => {
    const events = sim(() => false);
    expect(events.some((e) => e.type === "sold-out")).toBe(true);
    expect(events.some((e) => e.type === "ordered" || e.type === "paid")).toBe(false);
  });
});

describe("the nightly order and delivery (§9 lifecycle)", () => {
  it("an untracked open branch orders at the close, pays then, and gets the stock at 06:00", () => {
    const g = openGame();
    expect(isOpen(g.branches.kemang as BranchState)).toBe(true);
    const closed = tickClock(g, DAY_SEC + 1);
    const b = closed.branches.kemang as BranchState;
    expect(b.stock).toEqual([]);
    expect(b.incoming?.length).toBeGreaterThan(0);
    const paid = Math.round((b.incoming ?? []).reduce((s, o) => s + o.totalCost, 0));
    expect(closed.lastStatement?.branches.kemang?.restock).toBe(paid);

    // eggs are counted: never a fraction of one
    for (const o of b.incoming ?? []) if (o.ingredientId === "telur") expect(Number.isInteger(o.qty)).toBe(true);

    const morning = startDayNow(closed);
    expect(gameTime(morning.worldMinutes).day).toBe(2);
    const stock = morning.branches.kemang?.stock ?? [];
    expect(morning.branches.kemang?.incoming ?? []).toHaveLength(0);
    // the order covers tomorrow's forecast with the balanced 15% margin
    const want = forecastServings(closed, "kemang", 2);
    expect(servingsInStock("nasi_goreng", stock)).toBeGreaterThanOrEqual(Math.floor(want.nasi_goreng ?? 0));
    expect(servingsInStock("es_teh", stock)).toBeGreaterThanOrEqual(Math.floor(want.es_teh ?? 0));
  });

  it("books spoiled stock as waste on the closing day's statement", () => {
    // eggs received 20 days before day 1: their 21-day shelf life ends on day 2
    const g = withStock([...shelf(10).filter((b) => b.ingredientId !== "telur"), batch("telur", 4, 2, 2_500, -19)]);
    const closed = tickClock(g, DAY_SEC + 1);
    const st = closed.lastStatement;
    expect(st && statementTotal(st).waste).toBe(10_000);
  });

  it("with the nightly order a branch serving its forecast never runs out in 10 days (§9 acceptance)", () => {
    let g = startDayNow(tickClock(openGame(), DAY_SEC + 1));
    for (let day = 2; day <= 11; day++) {
      const want = forecastServings(g, "kemang", day);
      const before = g.branches.kemang?.stock ?? [];
      expect(servingsInStock("nasi_goreng", before)).toBeGreaterThanOrEqual(Math.floor(want.nasi_goreng ?? 0));
      expect(servingsInStock("es_teh", before)).toBeGreaterThanOrEqual(Math.floor(want.es_teh ?? 0));
      const guests = (want.nasi_goreng ?? 0) + (want.es_teh ?? 0);
      g = takeStockBackground(g, "kemang", guests, { nasi_goreng: want.nasi_goreng ?? 0, es_teh: want.es_teh ?? 0 });
      g = startDayNow(tickClock(g, DAY_SEC + 1));
    }
  });
});

describe("stock in the save (§0.1 E)", () => {
  it("round-trips stock, orders, policies, waste, the restock line and today's sold-out dishes", () => {
    const g0 = withStock([...shelf(10).filter((b) => b.ingredientId !== "telur"), batch("telur", 4, 2, 2_500, -19)]);
    const closed = tickClock({ ...g0, branches: { kemang: { ...(g0.branches.kemang as BranchState), stockOutPolicy: { nasi_goreng: "stop_selling" } } } }, DAY_SEC + 1);
    const g = takeStock(closed, "kemang", "rendang").state;
    const back = parseState(JSON.parse(JSON.stringify(g)), 1_000);
    expect(back.branches.kemang?.stock).toEqual(g.branches.kemang?.stock);
    expect(back.branches.kemang?.incoming).toEqual(g.branches.kemang?.incoming);
    expect(back.branches.kemang?.stockOutPolicy).toEqual({ nasi_goreng: "stop_selling" });
    expect(back.lastStatement).toEqual(g.lastStatement);
  });

  it("drops a bad batch alone and keeps the rest", () => {
    const raw = JSON.parse(JSON.stringify(withStock(shelf(10)))) as { branches: { kemang: { stock: unknown[] } } };
    raw.branches.kemang.stock.push({ ingredientId: "batu", quantity: 3 });
    expect(parseState(raw, 1_000).branches.kemang?.stock).toHaveLength(7);
  });

  it("an old save without stock keeps the branch untracked until its next close", () => {
    expect(parseState(JSON.parse(JSON.stringify(initialState(0))), 1_000).branches.kemang?.stock).toBeUndefined();
  });

  it("consumes stock while away, flags soldOut when scarce, and updates b.stock on claim (§7.6, §9)", () => {
    const base = { ...withStock(shelf(3)), lastOnlineAt: 0 };
    const report = computeOffline(base, 4 * 3_600_000);
    const branchReport = report.branches.kemang;
    expect(branchReport).toBeDefined();
    expect(branchReport?.remainingStock).toBeDefined();
    expect(branchReport?.soldOut?.length).toBeGreaterThan(0);
    expect(stockQty(branchReport?.remainingStock ?? [], "telur")).toBeLessThan(3);

    const claimed = applyOfflineStock(base, report);
    expect(claimed.branches.kemang?.stock).toEqual(branchReport?.remainingStock);
  });
});
