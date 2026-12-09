import { describe, expect, it } from "vitest";
import { BRANCHES, CITIES, FACILITIES, branchesInCity, cityReleased, featureReleased, localPriceMult } from "@game/tycoon/data";
import {
  branchParams,
  emptyBranch,
  facilityCost,
  isOpen,
  missingToOpen,
  ratePerMin,
  throughput,
  type BranchState,
} from "@game/tycoon/economy";
import { offlineBranch } from "@game/tycoon/ledger";
import { formatMoney } from "@game/tycoon/format";
import { GOALS, goalAvailable, nextGoal } from "@game/tycoon/goals";
import { fmt, lang, stringsFor } from "@i18n/tycoon";
import { ROOMS, STOVE_SLOTS, TABLE_SLOTS, fullTables, pointInRect, seatsFor } from "@game/tycoon/layout";
import { parseState } from "@game/tycoon/save";
import { RestaurantSim, type SimEvent } from "@game/tycoon/sim";
import {
  branchCount,
  buyFacility,
  cityUnlocked,
  homeBranch,
  isVisiting,
  switchBranch,
  buyNextLot,
  claimGoal,
  computeOffline,
  hire,
  initialState,
  openBranch,
  upgradeDish,
  reputationUp,
  type GameState,
} from "@game/tycoon/state";
import { repThreshold } from "@game/tycoon/progression";

function rich(s: GameState): GameState {
  return { ...s, money: 1e15 };
}

function mustOk(r: ReturnType<typeof buyFacility>): GameState {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

function openedRestaurant(): GameState {
  let s = rich(initialState(0));
  s = mustOk(buyFacility(s, "kemang", "kitchen"));
  s = mustOk(buyFacility(s, "kemang", "dining"));
  s = mustOk(hire(s, "kemang", "chef"));
  s = mustOk(hire(s, "kemang", "waiter"));
  return s;
}

describe("starting with a tiny stall (GDD §7.1)", () => {
  it("has a stove, four seats and the owner cooking; only a helper is missing", () => {
    const b = initialState(0).branches.kemang as BranchState;
    expect(b).toEqual({ lots: 1, facilities: { kitchen: 1, dining: 2 }, chefs: 1, waiters: 0 });
    expect(isOpen(b)).toBe(false);
    expect(missingToOpen(b)).toEqual(["waiter"]);
  });

  it("hiring the first helper opens it and leaves most of the working capital", () => {
    let s = initialState(0);
    s = mustOk(hire(s, "kemang", "waiter"));
    expect(isOpen(s.branches.kemang as BranchState)).toBe(true);
    expect(s.money).toBeGreaterThan(10_000_000);
    expect(isOpen(s.branches.kemang as BranchState)).toBe(true);
  });

  it("an open restaurant earns money per minute", () => {
    const s = openedRestaurant();
    expect(ratePerMin(s.branches.kemang as BranchState, s.menu, "kemang")).toBeGreaterThan(0);
  });
});

describe("purchases", () => {
  it("rejects purchases without enough money and does not change state", () => {
    const s = { ...initialState(0), money: 0 };
    const r = buyFacility(s, "kemang", "kitchen");
    expect(r.ok).toBe(false);
  });

  it("requires the right lot before building on it", () => {
    const s = rich(initialState(0));
    const r = buyFacility(s, "kemang", "vip");
    expect(r.ok).toBe(false);
    const withLot = mustOk(buyNextLot(s, "kemang"));
    expect(buyFacility(withLot, "kemang", "vip").ok).toBe(true);
  });

  it("caps facility levels at max", () => {
    let s = rich(initialState(0));
    // the stall starts with one stove
    for (let i = 1; i < 6; i++) s = mustOk(buyFacility(s, "kemang", "kitchen"));
    expect(buyFacility(s, "kemang", "kitchen").ok).toBe(false);
  });

  it("limits chefs to the number of stoves", () => {
    let s = rich(initialState(0));
    expect(hire(s, "kemang", "chef").ok).toBe(false);
    s = mustOk(buyFacility(s, "kemang", "kitchen"));
    s = mustOk(hire(s, "kemang", "chef"));
    expect(hire(s, "kemang", "chef").ok).toBe(false);
  });

  it("buys land in order and stops at the last lot", () => {
    let s = rich(initialState(0));
    for (let i = 0; i < 3; i++) s = mustOk(buyNextLot(s, "kemang"));
    expect(s.branches.kemang?.lots).toBe(4);
    expect(buyNextLot(s, "kemang").ok).toBe(false);
  });

  it("costs grow with level", () => {
    for (const f of FACILITIES) {
      if (f.maxLevel > 1) expect(facilityCost(f.id, 1, "kemang")).toBeGreaterThan(facilityCost(f.id, 0, "kemang"));
      else expect(facilityCost(f.id, 1, "kemang")).toBe(facilityCost(f.id, 0, "kemang"));
    }
  });

  it("unlocks and upgrades dishes", () => {
    let s = rich(initialState(0));
    s = mustOk(upgradeDish(s, "bakso"));
    expect(s.menu.bakso).toBe(1);
    s = mustOk(upgradeDish(s, "bakso"));
    expect(s.menu.bakso).toBe(2);
  });
});

describe("branches", () => {
  it("opens any location in an unlocked city and switches to it", () => {
    const s = rich(initialState(0));
    const r = mustOk(openBranch(s, "ancol"));
    expect(r.activeBranch).toBe("ancol");
    expect(r.branches.ancol?.lots).toBe(1);
    expect(openBranch(r, "ancol").ok).toBe(false);
  });

  // City unlocking for released cities is covered in cities.test.ts (all cities released there).
  it("only Jakarta is released; every other city is coming soon", () => {
    expect(cityReleased("jakarta")).toBe(true);
    for (const c of CITIES.filter((x) => x.id !== "jakarta")) expect(cityReleased(c.id)).toBe(false);
  });

  it("can't open a branch in a coming-soon city, however many branches run", () => {
    let s = rich(initialState(0));
    for (const id of ["monas", "kotatua", "ancol"] as const) s = mustOk(openBranch(s, id));
    expect(branchCount(s, "jakarta")).toBe(4);
    expect(cityUnlocked(s, "bandung")).toBe(false);
    const r = openBranch(s, "dago");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("comingSoon");
    expect(s.branches.dago).toBeUndefined();
  });

  it("every city has at least 3 locations with map pins on the map", () => {
    for (const c of CITIES) {
      const locs = branchesInCity(c.id);
      expect(locs.length).toBeGreaterThanOrEqual(3);
      for (const l of locs) {
        expect(l.map.x).toBeGreaterThanOrEqual(0);
        expect(l.map.x).toBeLessThanOrEqual(100);
        expect(l.map.y).toBeGreaterThanOrEqual(0);
        expect(l.map.y).toBeLessThanOrEqual(100);
      }
    }
  });

  it("later locations pay more for the same restaurant", () => {
    const s = openedRestaurant();
    const b = s.branches.kemang as BranchState;
    expect(ratePerMin(b, s.menu, "dago")).toBeGreaterThan(ratePerMin(b, s.menu, "kemang"));
  });
});

describe("visiting locations", () => {
  it("can look around a location without owning a branch there", () => {
    const s0 = initialState(0);
    const r = switchBranch(s0, "ancol");
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.activeBranch).toBe("ancol");
    expect(isVisiting(r.state)).toBe(true);
    expect(isVisiting(s0)).toBe(false);
  });

  it("can't travel to a coming-soon city", () => {
    const s0 = initialState(0);
    const r = switchBranch(s0, "uluwatu");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("comingSoon");
  });

  it("can't build where it doesn't own a branch", () => {
    const r = switchBranch(rich(initialState(0)), "ancol");
    if (!r.ok) throw new Error(r.reason);
    const b = buyFacility(r.state, "ancol", "kitchen");
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.reason).toBe("noBranch");
  });

  it("goes home to the preferred owned branch, else the first owned one", () => {
    let s = rich(initialState(0));
    s = mustOk(openBranch(s, "ancol"));
    expect(homeBranch(s, "ancol")).toBe("ancol");
    expect(homeBranch(s, "ubud")).toBe("kemang");
    expect(homeBranch(s)).toBe("kemang");
  });

  it("keeps the visited location in a save", () => {
    const s = parseState({ activeBranch: "ancol", branches: { kemang: { lots: 1 } } }, 0);
    expect(s.activeBranch).toBe("ancol");
    expect(s.branches.ancol).toBeUndefined();
  });

  it("a save standing in a coming-soon city wakes up at home, keeping its branches", () => {
    const s = parseState({ activeBranch: "uluwatu", branches: { kemang: { lots: 1 }, dago: { lots: 2 } } }, 0);
    expect(s.activeBranch).toBe("kemang");
    expect(s.branches.dago?.lots).toBe(2);
    expect(homeBranch(s, "dago")).toBe("kemang");
  });
});

describe("goals with coming-soon cities", () => {
  it("skips goals that need an unreleased city, so the next step never gets stuck", () => {
    const s: GameState = { ...initialState(0), claimedGoals: GOALS.filter((g) => !g.needs).map((g) => g.id) };
    expect(nextGoal(s)).toBeUndefined();
    for (const id of ["city_bandung", "branches_6", "city_bali", "branch_all"]) {
      const g = GOALS.find((x) => x.id === id);
      expect(g && goalAvailable(g, s)).toBe(false);
    }
  });

  it("Jakarta-only goals stay available", () => {
    const s = initialState(0);
    for (const g of GOALS.filter((x) => !x.needs && !x.feature)) expect(goalAvailable(g, s)).toBe(true);
  });
});

describe("goals while Design is coming soon (JUR-024)", () => {
  it("the decor goal stays reachable: a first interior level stands in for decor", () => {
    const decor = GOALS.find((g) => g.id === "decor_1");
    expect(featureReleased("design")).toBe(false);
    const s = initialState(0);
    expect(decor && goalAvailable(decor, s)).toBe(true);
    expect(decor?.done(s)).toBe(false);
    const built = { ...s, branches: { kemang: { ...emptyBranch(), facilities: { interior: 1 } } } };
    expect(decor?.done(built)).toBe(true);
  });

  it("the old third-dish goal is gone; the menu goal asks for a dish star instead", () => {
    expect(GOALS.some((g) => (g.id as string) === "menu_3")).toBe(false);
    const star = GOALS.find((g) => g.id === "dish_star");
    expect(star?.done({ ...initialState(0), menu: { es_teh: 4 } })).toBe(false);
    expect(star?.done({ ...initialState(0), menu: { es_teh: 5 } })).toBe(true);
  });
});

describe("throughput and offline", () => {
  it("reports the slowest stage as the bottleneck", () => {
    const s = openedRestaurant();
    const p = branchParams(s.branches.kemang as BranchState, s.menu, "kemang");
    const t = throughput(p);
    expect(t.served).toBe(Math.min(t.arrivals, t.seating, t.kitchen, t.service));
  });

  it("caps offline earnings at the office-based cap", () => {
    const s = openedRestaurant();
    const b = s.branches.kemang as BranchState;
    expect(offlineBranch(b, s.menu, "kemang", 1, 100)).toEqual(offlineBranch(b, s.menu, "kemang", 1, 2));
  });

  it("closed restaurants earn nothing offline", () => {
    const s = initialState(0);
    expect(computeOffline(s, 10 * 3_600_000).amount).toBe(0);
  });
});

describe("goals", () => {
  it("walks the player through the first steps and pays rewards", () => {
    let s = initialState(0);
    expect(nextGoal(s)?.id).toBe("hire_waiter");
    expect(claimGoal(s, "hire_waiter").ok).toBe(false);
    s = mustOk(hire(s, "kemang", "waiter"));
    const before = s.money;
    s = mustOk(claimGoal(s, "hire_waiter"));
    expect(s.money).toBeGreaterThan(before);
    expect(nextGoal(s)?.id).toBe("serve_25");
  });
});

describe("layout", () => {
  it("has a table slot for every facility level", () => {
    expect(TABLE_SLOTS.dining.length).toBeGreaterThanOrEqual(8);
    expect(TABLE_SLOTS.vip.length).toBeGreaterThanOrEqual(6);
    expect(TABLE_SLOTS.terrace.length).toBeGreaterThanOrEqual(6);
    expect(STOVE_SLOTS.length).toBeGreaterThanOrEqual(6);
  });

  it("places every table inside its room", () => {
    for (const room of ["dining", "vip", "terrace"] as const) {
      const rect = ROOMS.find((r) => r.id === room)?.rect;
      if (!rect) throw new Error(room);
      for (const t of TABLE_SLOTS[room]) expect(pointInRect(t, rect)).toBe(true);
    }
  });

  it("gives two seats per table", () => {
    const b: BranchState = { ...emptyBranch(), facilities: { dining: 3 } };
    expect(seatsFor(b)).toHaveLength(6);
  });
});

describe("simulation", () => {
  it("guests get served and pay", () => {
    const s = openedRestaurant();
    const b = s.branches.kemang as BranchState;
    const params = branchParams(b, s.menu, "kemang");
    let seed = 42;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const sim = new RestaurantSim(
      {
        seats: seatsFor(b),
        stoves: [{ x: 2.2, y: 1.6 }],
        params,
        dishes: ["es_teh", "nasi_goreng"],
        dishPrices: { es_teh: 4_000, nasi_goreng: 15_000 },
      },
      rand,
    );
    let paid = 0;
    let guests = 0;
    let firstPaidAt = -1;
    for (let t = 0; t < 120; t += 0.1) {
      for (const e of sim.update(0.1)) {
        if (e.type !== "paid") continue;
        paid += e.amount;
        guests += 1;
        if (firstPaidAt < 0) firstPaidAt = t;
      }
    }
    expect(paid).toBeGreaterThan(0);
    // One table should turn over several guests in two minutes, starting quickly.
    expect(guests).toBeGreaterThanOrEqual(5);
    expect(firstPaidAt).toBeLessThan(30);
  });
});

describe("save parsing", () => {
  it("survives garbage input", () => {
    const s = parseState({ money: "lots", branches: 5, menu: null }, 1000);
    expect(s.money).toBe(initialState(1000).money);
    expect(s.branches.kemang).toBeDefined();
  });

  it("clamps facility levels to their max", () => {
    const s = parseState({ branches: { kemang: { lots: 9, facilities: { kitchen: 99 } } } }, 0);
    expect(s.branches.kemang?.lots).toBe(4);
    expect(s.branches.kemang?.facilities.kitchen).toBe(6);
  });

  it("moves old one-branch-per-city saves onto each city's first location", () => {
    const s = parseState(
      { activeBranch: "bandung", branches: { jakarta: { lots: 2, chefs: 1 }, bandung: { lots: 1 } } },
      0,
    );
    expect(s.branches.kemang?.lots).toBe(2);
    expect(s.branches.dago?.lots).toBe(1);
    // Bandung is coming soon, so the save opens at home (cities.test.ts covers the released case)
    expect(s.activeBranch).toBe("kemang");
  });
});

describe("formatMoney", () => {
  it("formats compactly in English", () => {
    expect(formatMoney(950, "en")).toBe("Rp 950");
    expect(formatMoney(15_000, "en")).toBe("Rp 15K");
    expect(formatMoney(1_250_000, "en")).toBe("Rp 1.25M");
  });

  it("uses ribu/juta/miliar with a decimal comma in Indonesian", () => {
    expect(formatMoney(15_000, "id")).toBe("Rp 15rb");
    expect(formatMoney(1_250_000, "id")).toBe("Rp 1,25jt");
    expect(formatMoney(3_000_000_000, "id")).toBe("Rp 3M");
  });
});

describe("i18n", () => {
  it("defaults to Indonesian", () => {
    expect(lang()).toBe("id");
  });

  it("has a name for every facility, goal and location in both languages", () => {
    for (const l of ["id", "en"] as const) {
      const t = stringsFor(l);
      for (const f of FACILITIES) expect(t.facility[f.id].name.length).toBeGreaterThan(0);
      for (const g of GOALS) expect(t.goal[g.id].length).toBeGreaterThan(0);
      for (const b of BRANCHES) expect(t.loc[b.id].length).toBeGreaterThan(0);
    }
  });

  it("fills placeholders", () => {
    expect(fmt("Buka {n} cabang di {city}", { n: 2, city: "Jakarta" })).toBe("Buka 2 cabang di Jakarta");
  });
});

describe("local branch character", () => {
  const big: BranchState = {
    ...emptyBranch(),
    lots: 2,
    facilities: { kitchen: 3, dining: 6, vip: 1 },
    chefs: 3,
    waiters: 3,
  };
  const menu = { es_teh: 1, kopi_susu: 1 } as const;

  function lcg(seed: number): () => number {
    let x = seed;
    return () => {
      x = (x * 16807) % 2147483647;
      return x / 2147483647;
    };
  }

  function makeSim(branch: "kemang" | "kotatua", rand: () => number): RestaurantSim {
    const params = branchParams(big, menu, branch);
    return new RestaurantSim(
      {
        seats: seatsFor(big),
        stoves: [{ x: 2.2, y: 1.6 }],
        params,
        dishes: ["es_teh", "kopi_susu"],
        dishPrices: { es_teh: 4_000, kopi_susu: 8_000 },
        branch,
      },
      rand,
    );
  }

  /** Run until `until` returns true or time runs out; returns all events. */
  function run(sim: RestaurantSim, maxSec: number, until: (e: SimEvent) => boolean = () => false): SimEvent[] {
    const out: SimEvent[] = [];
    for (let t = 0; t < maxSec; t += 0.1) {
      for (const e of sim.update(0.1)) {
        out.push(e);
        if (until(e)) return out;
      }
    }
    return out;
  }

  it("prices the specialty +25% in params and the bill", () => {
    const kemang = branchParams(big, menu, "kemang");
    const dago = branchParams(big, menu, "dago");
    // Same menu, so only the specialty rule differs: kemang averages higher than a no-specialty branch at mult 1 vs 2.
    expect(dago.avgPrice).toBeCloseTo((4_000 + 8_000) / 2);
    // weighted: (4000*1 + 8000*1.25*2) / 3
    expect(kemang.avgPrice).toBeCloseTo((4_000 + 8_000 * 1.25 * 2) / 3);
    expect(localPriceMult("kemang", "kopi_susu")).toBe(1.25);
    expect(localPriceMult("kemang", "es_teh")).toBe(1);
    expect(localPriceMult(undefined, "kopi_susu")).toBe(1);

    const sim = makeSim("kemang", lcg(7));
    const paid = run(sim, 60).filter((e): e is Extract<SimEvent, { type: "paid" }> => e.type === "paid");
    expect(paid.length).toBeGreaterThan(0);
    const mult = kemang.priceMult;
    const allowed = new Set(
      [4_000, 8_000 * 1.25].flatMap((p) => [Math.round(p * mult), Math.round(p * mult * 1.5)]),
    );
    for (const e of paid) expect(allowed.has(e.amount)).toBe(true);
    expect(paid.some((e) => e.amount === Math.round(10_000 * mult) || e.amount === Math.round(10_000 * mult * 1.5))).toBe(true);
  });

  it("weights the specialty double in dish choice", () => {
    const sim = makeSim("kemang", lcg(99));
    const counts = { es_teh: 0, kopi_susu: 0 };
    const seen = new Set<number>();
    for (let t = 0; t < 600; t += 0.1) {
      sim.update(0.1);
      for (const a of sim.agents.values()) {
        if (a.kind === "guest" && a.dish && !seen.has(a.id)) {
          seen.add(a.id);
          counts[a.dish as "es_teh" | "kopi_susu"] += 1;
        }
      }
    }
    const share = counts.kopi_susu / (counts.kopi_susu + counts.es_teh);
    expect(counts.es_teh + counts.kopi_susu).toBeGreaterThan(60);
    expect(share).toBeGreaterThan(0.55);
    expect(share).toBeLessThan(0.78);
  });

  it("schedules a rush, multiplies arrivals, then ends it", () => {
    const sim = makeSim("kemang", () => 0.5); // gap 195 s, duration 40 s, mult 1.75
    const events = run(sim, 300);
    const start = events.find((e) => e.type === "rush-start");
    const end = events.find((e) => e.type === "rush-end");
    expect(start).toEqual({ type: "rush-start", id: "malam_minggu", endsIn: 40 });
    expect(end).toEqual({ type: "rush-end", id: "malam_minggu" });
    expect(sim.rush).toBeNull();

    const sim2 = makeSim("kemang", () => 0.5);
    run(sim2, 300, (e) => e.type === "rush-start");
    expect(sim2.rush?.id).toBe("malam_minggu");
    expect(sim2.rush?.arrivalMult).toBeCloseTo(1.75);
    expect(sim2.rush?.endsIn).toBeGreaterThan(35);
  });

  it("does not schedule rushes without a branch or while closed; closing ends the rush", () => {
    const plain = new RestaurantSim(
      { seats: seatsFor(big), stoves: [{ x: 2.2, y: 1.6 }], params: branchParams(big, menu, "kemang"), dishes: ["es_teh"], dishPrices: { es_teh: 4_000 } },
      () => 0.5,
    );
    expect(run(plain, 400).some((e) => e.type === "rush-start")).toBe(false);

    const sim = makeSim("kemang", () => 0.5);
    run(sim, 300, (e) => e.type === "rush-start");
    const closed = { ...sim.config, params: { ...sim.config.params, open: false } };
    sim.setConfig(closed);
    const ev = sim.update(0.1);
    expect(ev).toContainEqual({ type: "rush-end", id: "malam_minggu" });
    expect(sim.rush).toBeNull();
  });

  it("tour group arrives in a burst of 4-6 at once", () => {
    const sim = makeSim("kotatua", () => 0.5); // size = floor(4 + .5*3) = 5
    run(sim, 300, (e) => e.type === "rush-start");
    expect(sim.rush?.id).toBe("rombongan_turis");
    const before = [...sim.agents.values()].filter((a) => a.kind === "guest").length;
    // Burst fires ~1 s after start; step 1.5 s but stay under one normal arrival interval.
    for (let i = 0; i < 12; i++) sim.update(0.1);
    const after = [...sim.agents.values()].filter((a) => a.kind === "guest").length;
    expect(after - before).toBeGreaterThanOrEqual(4);
    expect(after - before).toBeLessThanOrEqual(7);
  });
});

describe("speed board clock (JUR-022)", () => {
  it("records the play time when level 10 is first reached, once", () => {
    let s: GameState = { ...initialState(0), repClaimed: 9, juraganPoints: repThreshold(11), stats: { ...initialState(0).stats, playTimeSeconds: 3_600 } };
    for (let up = reputationUp(s); up; up = reputationUp(s)) s = up.state;
    expect(s.level10PlaySec).toBe(3_600);
    const later = reputationUp({ ...s, juraganPoints: repThreshold(12), stats: { ...s.stats, playTimeSeconds: 9_999 } });
    expect(later?.state.level10PlaySec).toBe(3_600);
  });
});

describe("full tables (GDD §3.7 U5)", () => {
  it("lists a table only once both of its seats are taken", () => {
    const seats = seatsFor({ lots: 1, facilities: { kitchen: 1, dining: 2 }, chefs: 1, waiters: 1 });
    const [a, b, c] = seats;
    expect(a && b && c).toBeTruthy();
    if (!a || !b || !c) return;
    expect(a.table).toEqual(b.table);
    expect(fullTables(seats, new Set())).toEqual([]);
    expect(fullTables(seats, new Set([a.id]))).toEqual([]);
    expect(fullTables(seats, new Set([a.id, b.id, c.id]))).toEqual([a.table]);
  });
});
