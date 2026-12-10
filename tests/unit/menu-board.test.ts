/**
 * T2 phase 6, the menu board (gameplay-loop.md §8.4): slots, the automatic menu, the
 * focused-kitchen bonus, the special, on/off-menu actions, the menu report and roles.
 */
import { describe, expect, it } from "vitest";
import { DISHES } from "@game/tycoon/data";
import { MENU, activePakets, branchParams, menuOf, menuSlots, paketSlots, type BranchState, type MenuState } from "@game/tycoon/economy";
import { seatsFor } from "@game/tycoon/layout";
import { dishRole, menuReport } from "@game/tycoon/menuReport";
import { parseState } from "@game/tycoon/save";
import { RestaurantSim } from "@game/tycoon/sim";
import { dishSplit, initialState, setOnMenu, setPakets, setSpecial, upgradeDish, type GameState } from "@game/tycoon/state";

const OPEN: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 1 }, chefs: 1, waiters: 1 };
const FOUR: MenuState = { es_teh: 1, nasi_goreng: 1, kopi_susu: 1, mie_goreng: 1 };

function game(b: Partial<BranchState> = {}, menu: MenuState = FOUR): GameState {
  return { ...initialState(0), money: 50_000_000, menu, branches: { kemang: { ...OPEN, ...b } } };
}

function ok(r: ReturnType<typeof setOnMenu>): GameState {
  if (!r.ok) throw new Error(`refused: ${r.reason}`);
  return r.state;
}

describe("menu slots (§8.4)", () => {
  it("are 3 + floor(kitchen / 2), 3 to 6", () => {
    expect(menuSlots({ ...OPEN, facilities: { kitchen: 1 } })).toBe(3);
    expect(menuSlots({ ...OPEN, facilities: { kitchen: 4 } })).toBe(5);
    expect(menuSlots({ ...OPEN, facilities: { kitchen: 6 } })).toBe(6);
  });

  it("an automatic menu serves the highest-priced unlocked dishes that fit (player decision 2026-12-08)", () => {
    // four unlocked on three slots: es teh (Rp4k) is the one left off
    expect(menuOf(OPEN, FOUR)).toEqual(["nasi_goreng", "kopi_susu", "mie_goreng"]);
  });

  it("a chosen menu is served as chosen", () => {
    expect(menuOf({ ...OPEN, menuPick: ["es_teh", "kopi_susu"] }, FOUR)).toEqual(["es_teh", "kopi_susu"]);
  });

  it("each empty slot cooks 4% faster", () => {
    const full = branchParams({ ...OPEN, menuPick: ["es_teh", "kopi_susu", "nasi_goreng"] }, FOUR, "kemang");
    const two = branchParams({ ...OPEN, menuPick: ["es_teh", "kopi_susu"] }, FOUR, "kemang");
    expect(two.cookSpeed / full.cookSpeed).toBeCloseTo(1 + MENU.emptySlotSpeed, 10);
  });

  it("the special draws +20% choice", () => {
    const plain = branchParams({ ...OPEN, menuPick: ["nasi_goreng", "mie_goreng"] }, FOUR, "kemang");
    const special = branchParams({ ...OPEN, menuPick: ["nasi_goreng", "mie_goreng"], special: "mie_goreng" }, FOUR, "kemang");
    // within one guest type the special weighs exactly +20%; overall its order share rises
    expect((special.typeWeights.office?.mie_goreng ?? 0) / (plain.typeWeights.office?.mie_goreng ?? 1)).toBeCloseTo(MENU.specialWeight, 10);
    expect(special.dishWeights.mie_goreng ?? 0).toBeGreaterThan(plain.dishWeights.mie_goreng ?? 0);
  });
});

describe("putting dishes on and off the menu (§8.4)", () => {
  it("a full menu refuses another dish; the last dish stays", () => {
    const g = game();
    expect(setOnMenu(g, "kemang", "es_teh", true).ok).toBe(false);
    const one = game({ menuPick: ["kopi_susu"] });
    expect(setOnMenu(one, "kemang", "kopi_susu", false).ok).toBe(false);
  });

  it("taking the special off the menu clears it", () => {
    let g = ok(setSpecial(game(), "kemang", "mie_goreng"));
    g = ok(setOnMenu(g, "kemang", "mie_goreng", false));
    expect(g.branches.kemang?.special).toBeUndefined();
    expect(menuOf(g.branches.kemang as BranchState, g.menu)).toEqual(["nasi_goreng", "kopi_susu"]);
  });

  it("a newly unlocked dish joins a chosen menu with a free slot", () => {
    const g = game({ menuPick: ["es_teh", "nasi_goreng"] }, { es_teh: 1, nasi_goreng: 1 });
    const r = upgradeDish(g, "kopi_susu");
    if (!r.ok) throw new Error("unlock refused");
    expect(menuOf(r.state.branches.kemang as BranchState, r.state.menu)).toEqual(["es_teh", "nasi_goreng", "kopi_susu"]);
  });
});

describe("the menu report (§8.4)", () => {
  it("sorts dishes into the four groups by popularity and contribution", () => {
    const menu: MenuState = { es_teh: 1, nasi_goreng: 1, rendang: 1, mie_goreng: 1 };
    const lines = menuReport(
      {
        nasi_goreng: { n: 60, gross: 60 * 15_000 }, // popular, middling
        es_teh: { n: 50, gross: 50 * 4_000 }, // popular, thin
        rendang: { n: 6, gross: 6 * 65_000 }, // quiet, rich
        mie_goreng: { n: 2, gross: 2 * 8_000 }, // quiet, thin (sold at half price)
      },
      ["es_teh", "nasi_goreng", "rendang", "mie_goreng"],
      menu,
    );
    const group = Object.fromEntries(lines.map((l) => [l.dish, l.group]));
    expect(group).toEqual({ nasi_goreng: "star", es_teh: "workhorse", rendang: "puzzle", mie_goreng: "dog" });
  });

  it("is empty before anything sold", () => {
    expect(menuReport({}, ["es_teh"], { es_teh: 1 })).toEqual([]);
  });
});

describe("roles on the card (§8.4)", () => {
  it("names the specialty, the drink, the profit maker and the fast seller", () => {
    const menu = Object.fromEntries(DISHES.map((d) => [d.id, 1])) as MenuState;
    const on = ["es_teh", "nasi_goreng", "rendang", "martabak"] as const;
    expect(dishRole("es_teh", "kemang", menu, on)).toBe("pelengkap");
    expect(dishRole("rendang", "kemang", menu, on)).toBe("untung");
    expect(dishRole("nasi_goreng", "kemang", menu, on)).toBe("cepat");
    expect(dishRole("nasi_goreng", "kemang", { ...menu, nasi_goreng: 15 }, on)).toBe("andalan");
    expect(dishRole("soto_ayam", "kemang", menu, ["es_teh", "soto_ayam"], "hujan")).toBe("musiman");
    expect(dishRole("gado_gado", "kemang", menu, ["nasi_goreng", "gado_gado"], "kemarau")).toBe("musiman");
  });
});

describe("menu pakets / combos (§8.4)", () => {
  it("sets combos within paketSlots, lifts avg bill, prunes on dish removal, and saves", () => {
    const g0 = game({ menuPick: ["es_teh", "nasi_goreng", "mie_goreng"] });
    expect(paketSlots(g0.branches.kemang as BranchState)).toBe(1);
    const r = setPakets(g0, "kemang", [
      { main: "nasi_goreng", drink: "es_teh" },
      { main: "mie_goreng", drink: "es_teh" },
    ]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(activePakets(r.state.branches.kemang as BranchState, r.state.menu)).toEqual([{ main: "nasi_goreng", drink: "es_teh" }]);

    const plainBill = branchParams(g0.branches.kemang as BranchState, g0.menu, "kemang").avgPrice;
    const comboBill = branchParams(r.state.branches.kemang as BranchState, r.state.menu, "kemang").avgPrice;
    expect(comboBill).toBeGreaterThan(plainBill);

    const back = parseState(JSON.parse(JSON.stringify(r.state)), 1_000);
    expect(back.branches.kemang?.pakets).toEqual([{ main: "nasi_goreng", drink: "es_teh" }]);

    const removed = setOnMenu(r.state, "kemang", "es_teh", false);
    expect(removed.ok).toBe(true);
    if (removed.ok) expect(removed.state.branches.kemang?.pakets).toBeUndefined();
  });

  it("RestaurantSim applies combo -10% add-on pricing and +5 favorite satisfaction", () => {
    const base = {
      seats: seatsFor(OPEN).slice(0, 1),
      stoves: [{ x: 2.2, y: 1.6 }],
      params: branchParams({ ...OPEN, menuPick: ["nasi_goreng", "es_teh"] }, { nasi_goreng: 1, es_teh: 1 }, "kemang"),
      dishes: ["nasi_goreng", "es_teh"] as const,
      dishPrices: { nasi_goreng: 15_000, es_teh: 4_000 },
      branch: "kemang" as const,
    };
    const run = (pakets: { main: "nasi_goreng"; drink: "es_teh" }[]) => {
      const sim = new RestaurantSim({ ...base, pakets }, () => 0.2);
      const events = [];
      for (let t = 0; t < 40; t += 0.2) events.push(...sim.update(0.2));
      return events.find((e) => e.type === "paid");
    };
    const plain = run([]);
    const combo = run([{ main: "nasi_goreng", drink: "es_teh" }]);
    expect(plain?.type).toBe("paid");
    expect(combo?.type).toBe("paid");
    if (plain?.type === "paid" && combo?.type === "paid") {
      expect(combo.addonDrink).toBe("es_teh");
      expect(combo.amount).toBeCloseTo((15_000 + 4_000) * (1 - MENU.paketDiscount), 1);
      expect(combo.satisfaction).toBeGreaterThanOrEqual(plain.satisfaction);
    }
  });
});

describe("per-dish takings", () => {
  it("an off-screen branch's guests and sales split over its dishes and add up", () => {
    const g = game();
    const b = g.branches.kemang as BranchState;
    const p = branchParams(b, g.menu, "kemang");
    const split = dishSplit(b, g.menu, "kemang", p, 30, 450_000);
    const sum = Object.values(split).reduce((s, t) => ({ n: s.n + (t?.n ?? 0), gross: s.gross + (t?.gross ?? 0) }), { n: 0, gross: 0 });
    expect(sum.n).toBeCloseTo(30, 6);
    expect(sum.gross).toBeCloseTo(450_000, 6);
  });

  it("the menu pick, the special and per-dish takings round-trip through the save", () => {
    const g0 = ok(setSpecial(game({ menuPick: ["nasi_goreng", "kopi_susu"] }), "kemang", "kopi_susu"));
    const g: GameState = { ...g0, ledger: { ...g0.ledger, branches: { kemang: { gross: 15_000, cogs: 0, tips: 0, guests: 1, openSec: 10, dishes: { nasi_goreng: { n: 1, gross: 15_000 } } } } } };
    const back = parseState(JSON.parse(JSON.stringify(g)), 1_000);
    expect(back.branches.kemang?.menuPick).toEqual(["nasi_goreng", "kopi_susu"]);
    expect(back.branches.kemang?.special).toBe("kopi_susu");
    expect(back.ledger).toEqual(g.ledger);
  });
});
