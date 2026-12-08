import { describe, expect, it } from "vitest";
import type { BranchState } from "@game/tycoon/economy";
import { chainDayNet } from "@game/tycoon/estimate";
import { bestTier, costForecast, effectOf, explainGap, limiter, preview, suggestion, tierNets, type Preview } from "@game/tycoon/explain";
import type { DayStatement } from "@game/tycoon/ledger";
import { parseState } from "@game/tycoon/save";
import { FAMILY_LOAN, buyNextLot, fixedCostsPerDay, hire, initialState, tickClock, type GameState } from "@game/tycoon/state";

const open: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 2 }, chefs: 1, waiters: 1 };

function game(b: BranchState = open, over: Partial<GameState> = {}): GameState {
  return { ...initialState(0), branches: { kemang: b }, ...over };
}

describe("what limits the warung (GDD §3.6)", () => {
  it("names what's missing before opening, and a branch closed for now", () => {
    expect(limiter(initialState(0), "kemang")).toEqual({ kind: "missing", what: "waiter" });
    expect(limiter(game({ ...open, paused: true }), "kemang")).toEqual({ kind: "paused" });
  });

  it("names seats, the kitchen or service with their numbers", () => {
    expect(limiter(game({ ...open, facilities: { kitchen: 1, dining: 1 } }), "kemang")).toMatchObject({ kind: "seating", seats: 2 });
    // a 5★ rating draws more guests than one cook making Nasi Goreng and Mie Goreng can serve (dishes every guest can afford)
    const slowKitchen = game({ lots: 1, facilities: { kitchen: 1, dining: 8, interior: 10 }, chefs: 1, waiters: 6, reviews: Array(50).fill(5) }, { menu: { nasi_goreng: 1, mie_goreng: 1 } });
    expect(limiter(slowKitchen, "kemang")).toMatchObject({ kind: "kitchen", chefs: 1 });
    const fewServers = game({ lots: 1, facilities: { kitchen: 6, dining: 8, tools: 5, interior: 10 }, chefs: 6, waiters: 1, reviews: Array(50).fill(5) });
    expect(limiter(fewServers, "kemang")).toMatchObject({ kind: "service", waiters: 1 });
  });

  it("says when prices are above the guests' budget, with the bill and the budget", () => {
    const pricey = game(open, { menu: { es_teh: 25, nasi_goreng: 25 } });
    const l = limiter(pricey, "kemang");
    expect(l?.kind).toBe("price");
    if (l?.kind === "price") {
      expect(l.bill).toBeGreaterThan(l.budget);
      expect(l.lostPct).toBeGreaterThan(10);
    }
  });
});

describe("purchase previews (§3.6 four questions)", () => {
  it("hiring a helper opens the stall: guests and profit before → after", () => {
    const g = initialState(0);
    const r = hire({ ...g, money: 1e12 }, "kemang", "waiter");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = preview(g, r.state, "kemang");
    expect(p?.guests[0]).toBe(0);
    expect(p?.guests[1]).toBeGreaterThan(0);
    expect(p?.bottleneck).toEqual(["closed", expect.not.stringMatching("closed")]);
  });

  it("a lot that adds no seats only adds rent: profit per day goes down", () => {
    const g = game(open, { money: 1e12 });
    const r = buyNextLot(g, "kemang");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = preview(g, r.state, "kemang");
    expect(p && p.net[1]).toBeLessThan(p?.net[0] ?? 0);
    expect(p?.guests[1]).toBeCloseTo(p?.guests[0] ?? 0);
  });
});

describe("cost forecast (§3.6 where the money goes)", () => {
  it("lists seven days of fixed costs and the installment on the Minggu", () => {
    const g = game();
    const days = costForecast(g);
    expect(days).toHaveLength(7);
    for (const d of days) expect(d.fixed).toBe(fixedCostsPerDay(g));
    // day 1 is a Senin, so day 7 is the Minggu
    expect(days.map((d) => d.installment)).toEqual([0, 0, 0, 0, 0, 0, FAMILY_LOAN.installment]);
    expect(costForecast({ ...g, loan: null }).every((d) => d.installment === 0)).toBe(true);
  });
});

describe("estimate vs actual (§3.6)", () => {
  const statement = (net: number, estimate: number, openSec = 600, gross = 500_000): DayStatement => ({
    day: 1,
    net,
    estimate,
    branches: { kemang: { gross, cogs: 0, tips: 0, guests: 50, openSec, wages: 0, rent: 0, utilities: 0, maintenance: 0, cleaning: 0, net } },
  });

  it("is quiet when they agree", () => {
    expect(explainGap(statement(100_000, 110_000), 0)).toBeNull();
  });

  it("explains a shortfall by part of the day, then walk-outs, else a quieter day", () => {
    expect(explainGap(statement(-50_000, 100_000, 300), 3)).toBe("partDay");
    expect(explainGap(statement(-50_000, 100_000), 3)).toBe("walkouts");
    expect(explainGap(statement(-50_000, 100_000), 0)).toBe("quieter");
    expect(explainGap(statement(300_000, 100_000), 0)).toBe("busier");
  });

  it("a closed day keeps its full-day estimate, through a save and load", () => {
    const g = game(open, { money: 1_000_000 });
    const closed = tickClock(g, 601);
    expect(closed.lastStatement?.estimate).toBe(Math.round(chainDayNet(g).kept));
    expect(parseState(JSON.parse(JSON.stringify(closed)), 0).lastStatement?.estimate).toBe(closed.lastStatement?.estimate);
  });
});

describe("purchase cards: one effect and the Saran card (§3.7 U3)", () => {
  const card = (guests: [number, number], net: [number, number]): Preview => ({ guests, net, bottleneck: ["seating", "seating"] });

  it("shows guests when a purchase adds them, else profit, else nothing", () => {
    expect(effectOf(card([100, 107.4], [50_000, 40_000]))).toEqual({ kind: "guests", n: 7 });
    // rounds each end, as the "68 → 71" line does: 67.6 → 71.4 reads +3, not +4
    expect(effectOf(card([67.6, 71.4], [0, 0]))).toEqual({ kind: "guests", n: 3 });
    expect(effectOf(card([100, 100.2], [50_000, 95_000]))).toEqual({ kind: "profit", money: 45_000 });
    expect(effectOf(card([100, 100], [50_000, 20_000]))).toEqual({ kind: "none" });
  });

  it("suggests hiring the first helper for a stall that can't open", () => {
    expect(suggestion(initialState(0), "kemang")).toEqual({ kind: "hire", id: "waiter" });
  });

  it("suggests more seats when seats are the limit, whatever the cash", () => {
    const g = game({ ...open, facilities: { kitchen: 1, dining: 1 } }, { money: 0 });
    expect(limiter(g, "kemang")?.kind).toBe("seating");
    expect(suggestion(g, "kemang")).toEqual({ kind: "facility", id: "dining" });
  });

  it("suggests nothing for a branch closed for now", () => {
    expect(suggestion(game({ ...open, paused: true }), "kemang")).toBeNull();
  });
});

describe("menu cards: the most profitable price tier (§3.7 U4)", () => {
  it("badges the tier that earns most, keeps the current one on a tie, and none when all are equal", () => {
    expect(bestTier({ murah: 10, normal: 30, mahal: 20 }, "murah")).toBe("normal");
    expect(bestTier({ murah: 10, normal: 30, mahal: 30 }, "mahal")).toBe("mahal");
    expect(bestTier({ murah: 10, normal: 30, mahal: 30 }, "murah")).toBe("normal");
    expect(bestTier({ murah: 5, normal: 5, mahal: 5 }, "normal")).toBeNull();
  });

  it("prices each tier through the chain's day profit, for a dish on the menu only", () => {
    const g = game(open, { menu: { es_teh: 5, nasi_goreng: 5 } });
    const nets = tierNets(g, "kemang", "es_teh");
    expect(new Set(Object.values(nets)).size).toBeGreaterThan(1);
    expect(nets.normal).toBe(Math.round(chainDayNet(g).kept));
    expect(tierNets(g, "kemang", "rendang")).toEqual({ murah: 0, normal: 0, mahal: 0 });
  });
});
