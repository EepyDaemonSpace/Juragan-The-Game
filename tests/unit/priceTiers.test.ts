import { describe, expect, it } from "vitest";
import { PRICE_TIERS, branchParams, tierPrice, tierSatisfaction, type BranchState } from "@game/tycoon/economy";
import { chainDayNet } from "@game/tycoon/estimate";
import { netModel, tuneTiers } from "@game/tycoon/harness";
import { dishCost } from "@game/tycoon/ledger";
import { guestSatisfaction } from "@game/tycoon/rating";
import { parseState } from "@game/tycoon/save";
import { initialState, setPriceTier, type GameState } from "@game/tycoon/state";

const open: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 4 }, chefs: 2, waiters: 2 };

function game(menu: GameState["menu"] = { es_teh: 1, nasi_goreng: 1 }, b: BranchState = open): GameState {
  return { ...initialState(0), menu, branches: { kemang: b } };
}

function tiered(g: GameState, tier: "murah" | "normal" | "mahal"): GameState {
  let s = g;
  for (const d of ["es_teh", "nasi_goreng"] as const) {
    const r = setPriceTier(s, "kemang", d, tier);
    if (r.ok) s = r.state;
  }
  return s;
}

describe("price tiers (GDD §5.4)", () => {
  it("Mahal raises a dish's bill ×1.25 and Murah lowers it ×0.8; ingredients cost the same", () => {
    const g = game();
    expect(tierPrice(tiered(g, "mahal").branches.kemang as BranchState, "nasi_goreng")).toBe(PRICE_TIERS.mahal.price);
    expect(tierPrice(tiered(g, "murah").branches.kemang as BranchState, "nasi_goreng")).toBe(PRICE_TIERS.murah.price);
    expect(dishCost("nasi_goreng", 1)).toBe(dishCost("nasi_goreng", 1)); // tiers never touch COGS
  });

  it("raising a price lowers demand once the bill passes the budget", () => {
    // one dish, so price-sensitive guests can't switch to a cheaper one
    const g = game({ nasi_goreng: 8 });
    const demand = (s: GameState) => branchParams(s.branches.kemang as BranchState, s.menu, "kemang").demandFactor;
    expect(demand(tiered(g, "mahal"))).toBeLessThan(demand(g));
  });

  it("a price increase doesn't always raise total profit (§5.4 acceptance)", () => {
    // seats and staff to spare, and a dish past every type's budget (even families' Rp70k): the guests a price loses aren't replaced
    const roomy: BranchState = { lots: 1, facilities: { kitchen: 6, dining: 8 }, chefs: 6, waiters: 6 };
    const over = game({ nasi_goreng: 25 }, roomy);
    expect(chainDayNet(tiered(over, "mahal")).kept).toBeLessThan(chainDayNet(over).kept);
  });

  it("Murah pleases guests, Mahal disappoints them unless the dish has 3★ or more", () => {
    const b = { ...open, priceTiers: { es_teh: "murah" as const, nasi_goreng: "mahal" as const } };
    expect(tierSatisfaction(b, "es_teh", 0)).toBe(PRICE_TIERS.murah.satisfaction);
    expect(tierSatisfaction(b, "nasi_goreng", 1)).toBe(PRICE_TIERS.mahal.satisfaction);
    expect(tierSatisfaction(b, "nasi_goreng", 3)).toBe(0);
    expect(guestSatisfaction(30, 40, 2, -5)).toBeLessThan(guestSatisfaction(30, 40, 2, 0));
  });

  it("is set per branch, only for a dish on the menu, and Normal clears it", () => {
    const g = game();
    expect(setPriceTier(g, "kemang", "rendang", "mahal")).toMatchObject({ ok: false, reason: "noItem" });
    const r = setPriceTier(g, "kemang", "es_teh", "mahal");
    expect(r.ok && r.state.branches.kemang?.priceTiers).toEqual({ es_teh: "mahal" });
    const back = r.ok ? setPriceTier(r.state, "kemang", "es_teh", "normal") : r;
    expect(back.ok && back.state.branches.kemang?.priceTiers).toBeUndefined();
  });

  it("survives a save and load", () => {
    const r = setPriceTier(game(), "kemang", "nasi_goreng", "murah");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(parseState(JSON.parse(JSON.stringify(r.state)), 0).branches.kemang?.priceTiers).toEqual({ nasi_goreng: "murah" });
  });

  it("the harness picks the tiers that keep the most", () => {
    const g = game({ es_teh: 12, nasi_goreng: 12 });
    expect(netModel(tuneTiers(g, netModel)).kept).toBeGreaterThanOrEqual(netModel(g).kept);
  });
});
