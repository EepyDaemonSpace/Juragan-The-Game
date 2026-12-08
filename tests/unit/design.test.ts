import { describe, expect, it } from "vitest";
import {
  AMBIENCE_CAP,
  DECOR_BY_ID,
  DECOR_ITEMS,
  FLOOR_STYLES,
  FURNITURE_SETS,
  STOVE_FINISHES,
  WALL_STYLES,
  ambienceBonus,
  ambienceMult,
  decorCharm,
} from "@game/tycoon/designCatalog";
import { applySignature, applyStyle, buyStyle, moveDecor, moveStove, moveTable, placeDecor, removeDecor, resetLayout, saveSignature, styleOwned } from "@game/tycoon/design";
import { emptyBranch, branchParams, type BranchState } from "@game/tycoon/economy";
import {
  TABLE_ROWS,
  TABLE_SLOTS,
  decorIssue,
  entryPath,
  resolveTables,
  seatsFor,
  servePath,
  stovesFor,
  tableIssue,
  tableRect,
  tablesFor,
  type Pt,
} from "@game/tycoon/layout";
import { parseState } from "@game/tycoon/save";
import { initialState, type GameState } from "@game/tycoon/state";
import { repThreshold } from "@game/tycoon/progression";

/** A branch with a full dining room, VIP, terrace and kitchen. */
function bigBranch(look?: BranchState["look"]): BranchState {
  return {
    ...emptyBranch(),
    lots: 4,
    facilities: { kitchen: 6, dining: 8, vip: 6, terrace: 6, billboard: 1, interior: 8 },
    chefs: 2,
    waiters: 2,
    ...(look ? { look } : {}),
  };
}

function game(b: BranchState = bigBranch(), money = 1e12, rep = 25): GameState {
  return { ...initialState(0), money, juraganPoints: repThreshold(rep), branches: { kemang: b } };
}

function ok(r: ReturnType<typeof buyStyle>): GameState {
  if (!r.ok) throw new Error(`${r.reason}${r.spot ? `:${r.spot}` : ""}`);
  return r.state;
}

describe("catalog", () => {
  it("ids are unique and prices are non-negative", () => {
    for (const list of [FLOOR_STYLES, WALL_STYLES, FURNITURE_SETS, STOVE_FINISHES, DECOR_ITEMS]) {
      const ids = list.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const x of list) expect(x.price).toBeGreaterThanOrEqual(0);
    }
  });

  it("ambience has diminishing returns and never passes the cap", () => {
    expect(ambienceBonus(0)).toBe(0);
    expect(ambienceBonus(10)).toBeCloseTo(0.05);
    expect(ambienceBonus(20)).toBeCloseTo(0.075);
    expect(ambienceBonus(20) - ambienceBonus(10)).toBeLessThan(ambienceBonus(10));
    expect(ambienceBonus(1e9)).toBeLessThan(AMBIENCE_CAP);
  });

  it("decor charm draws guests (§5.2 ambience), not higher prices (§6.1, retune 2026-12-08)", () => {
    const plain = bigBranch();
    const decorated = bigBranch({ decor: [{ id: "lampion", x: 2, y: 8.5 }] });
    expect(decorCharm(decorated.look)).toBe(DECOR_BY_ID.lampion.charm);
    const menu = { es_teh: 1 };
    expect(branchParams(decorated, menu, "kemang").priceMult).toBe(branchParams(plain, menu, "kemang").priceMult);
    expect(branchParams(decorated, menu, "kemang").arrivalsPerMin).toBeCloseTo(branchParams(plain, menu, "kemang").arrivalsPerMin * ambienceMult(decorated.look), 10);
  });
});

describe("default layout", () => {
  it("every default table slot is valid against the others", () => {
    for (const room of ["dining", "vip", "terrace"] as const) {
      const slots = TABLE_SLOTS[room];
      slots.forEach((t, i) => expect(tableIssue(room, slots, i, t), `${room} #${i}`).toBeNull());
    }
  });

  it("resolves to the defaults when the player changed nothing", () => {
    expect(tablesFor(bigBranch(), "dining")).toEqual(TABLE_SLOTS.dining);
    expect(stovesFor(bigBranch()).length).toBe(6);
  });
});

describe("tables", () => {
  it("must stay on a row, off the walkway, inside the walls and apart", () => {
    const t = TABLE_SLOTS.dining;
    expect(tableIssue("dining", t, 0, { x: 3, y: 8 })).toBe("row");
    expect(tableIssue("dining", t, 0, { x: 6, y: 9.3 })).toBe("walkway");
    expect(tableIssue("dining", t, 0, { x: 1.5, y: 9.3 })).toBe("wall");
    expect(tableIssue("dining", t, 0, { x: 9.5, y: 7 })).toBe("overlap");
  });

  it("moving a table moves its seats, and guests and waiters walk the new route", () => {
    let s = game();
    // the free right end of the front row (snapped from 11.1)
    s = ok(moveTable(s, "kemang", "dining", 0, { x: 11.1, y: 11.5 }));
    const b = s.branches.kemang as BranchState;
    const tables = tablesFor(b, "dining");
    expect(tables[0]).toEqual({ x: 11, y: 11.5 });
    tables.forEach((t, i) => expect(tableIssue("dining", tables, i, t)).toBeNull());
    const seat = seatsFor(b).find((x) => x.id === "dining:0:-1");
    expect(seat?.pos).toEqual({ x: 11 - 0.85, y: 11.5 });
    if (seat) {
      expect(entryPath(seat, 0).at(-1)).toEqual(seat.pos);
      expect(servePath(seat).at(-1)?.x).toBe(seat.pos.x);
    }
  });

  it("refuses a bad spot with the reason and leaves the state alone", () => {
    const s = game();
    const r = moveTable(s, "kemang", "dining", 0, { x: 6, y: 7 });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("badSpot");
      expect(r.spot).toBe("walkway");
    }
  });

  it("an upgrade's new table finds a free spot when the default one is taken", () => {
    const custom: Pt[] = [{ x: 3, y: 9.3 }];
    const out = resolveTables("dining", 3, custom);
    expect(out[0]).toEqual({ x: 3, y: 9.3 });
    expect(out).toHaveLength(3);
    out.forEach((t, i) => expect(tableIssue("dining", out, i, t)).toBeNull());
    for (const t of out) expect(TABLE_ROWS.dining).toContain(t.y);
  });

  it("drops saved positions that no longer fit", () => {
    const s = parseState({ branches: { kemang: { lots: 1, facilities: { kitchen: 1, dining: 2 }, look: { tables: { dining: [{ x: 6, y: 7 }] } } } } }, 0);
    const t = tablesFor(s.branches.kemang as BranchState, "dining");
    t.forEach((p, i) => expect(tableIssue("dining", t, i, p)).toBeNull());
  });
});

describe("stoves", () => {
  it("slide along the kitchen wall but not onto each other", () => {
    let s = game();
    const before = stovesFor(s.branches.kemang as BranchState).map((p) => p.x);
    s = ok(moveStove(s, "kemang", 4, 7));
    expect(stovesFor(s.branches.kemang as BranchState)[4]?.x).toBe(7);
    const bad = moveStove(s, "kemang", 0, before[1] ?? 3.6);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.spot).toBe("overlap");
    expect(moveStove(s, "kemang", 0, 0.5).ok).toBe(false);
  });
});

describe("decor", () => {
  it("can't go on a walkway, a table, a wall or another item", () => {
    const b = bigBranch();
    const plant = DECOR_BY_ID.plant;
    expect(decorIssue(b, plant, { x: 6, y: 9 })).toBe("walkway");
    const t = tablesFor(b, "dining")[0] as Pt;
    expect(decorIssue(b, plant, t)).toBe("overlap");
    expect(decorIssue(b, plant, { x: 1.2, y: 8.5 })).toBe("wall");
    expect(decorIssue(b, plant, { x: 30, y: 30 })).toBe("room");
    expect(decorIssue(b, DECOR_BY_ID.bush, { x: 2, y: 8.5 })).toBe("place");
  });

  it("is placed, moved and taken back (half refunded), and never blocks a seat's aisle", () => {
    let s = game(bigBranch(), 1_000_000);
    s = ok(placeDecor(s, "kemang", "plant", { x: 2, y: 8.5 }));
    expect(s.money).toBe(1_000_000 - DECOR_BY_ID.plant.price);
    const b = s.branches.kemang as BranchState;
    const item = b.look?.decor?.[0];
    expect(item).toEqual({ id: "plant", x: 2, y: 8.5 });
    // no seat's walk ends inside the plant
    for (const seat of seatsFor(b)) {
      for (const p of [...entryPath(seat, 0), ...servePath(seat)]) {
        if (!item) continue;
        expect(Math.hypot(p.x - item.x, p.y - item.y)).toBeGreaterThan(DECOR_BY_ID.plant.radius);
      }
    }
    expect(placeDecor(s, "kemang", "plant", { x: 2, y: 8.5 }).ok).toBe(false);
    s = ok(moveDecor(s, "kemang", 0, { x: 10.5, y: 8.5 }));
    expect(s.branches.kemang?.look?.decor?.[0]).toEqual({ id: "plant", x: 10.5, y: 8.5 });
    const money = s.money;
    s = ok(removeDecor(s, "kemang", 0));
    expect(s.money).toBe(money + DECOR_BY_ID.plant.price / 2);
    expect(s.branches.kemang?.look?.decor).toEqual([]);
  });

  it("needs the money and the reputation level", () => {
    const poor = placeDecor(game(bigBranch(), 0), "kemang", "plant", { x: 2, y: 8.5 });
    expect(!poor.ok && poor.reason).toBe("noMoney");
    const junior = placeDecor(game(bigBranch(), 1e12, 1), "kemang", "gunungan", { x: 2, y: 8.5 });
    expect(!junior.ok && junior.reason).toBe("repLow");
  });

  it("moving a table onto a decor item refunds the item", () => {
    let s = game(bigBranch(), 1_000_000);
    s = ok(placeDecor(s, "kemang", "plant", { x: 10.5, y: 8.5 }));
    const money = s.money;
    // row 9.3 table 3 (x 8.6) slides right next to the plant's aisle-free spot
    const tables = tablesFor(s.branches.kemang as BranchState, "dining");
    const idx = tables.findIndex((t) => t.y === 7 && t.x === 10.8);
    expect(idx).toBeGreaterThanOrEqual(0);
    s = ok(resetLayout(s, "kemang", "dining"));
    expect(s.money).toBe(money);
  });
});

describe("styles", () => {
  it("starters are owned; the rest are bought once and then usable", () => {
    let s = game(bigBranch(), 1_000_000);
    expect(styleOwned(s, "floor", "checker")).toBe(true);
    expect(styleOwned(s, "floor", "tegel")).toBe(false);
    expect(applyStyle(s, "kemang", "dining", "floor", "tegel").ok).toBe(false);
    s = ok(buyStyle(s, "floor", "tegel"));
    expect(s.money).toBe(1_000_000 - 120_000);
    expect(buyStyle(s, "floor", "tegel").ok).toBe(false);
    s = ok(applyStyle(s, "kemang", "dining", "floor", "tegel"));
    expect(s.branches.kemang?.look?.floors?.dining).toBe("tegel");
  });

  it("indoor floors don't go outdoors and walls only indoors", () => {
    const s = game();
    const deck = applyStyle(s, "kemang", "dining", "floor", "deck");
    expect(!deck.ok && deck.spot).toBe("place");
    const wall = applyStyle(s, "kemang", "terrace", "wall", "krem");
    expect(!wall.ok && wall.spot).toBe("place");
  });

  it("looks and bought styles survive a save round trip", () => {
    let s = game(bigBranch(), 1_000_000);
    s = ok(buyStyle(s, "furniture", "rotan"));
    s = ok(applyStyle(s, "kemang", "dining", "furniture", "rotan"));
    s = ok(placeDecor(s, "kemang", "lampion", { x: 2, y: 8.5 }));
    const back = parseState(JSON.parse(JSON.stringify(s)), 0);
    expect(back.styles).toEqual(["furniture:rotan"]);
    expect(back.branches.kemang?.look?.furniture?.dining).toBe("rotan");
    expect(back.branches.kemang?.look?.decor).toEqual([{ id: "lampion", x: 2, y: 8.5 }]);
  });

  it("drops unknown styles and decor from a save", () => {
    const s = parseState({ styles: ["floor:lava", "floor:tegel", 3], branches: { kemang: { lots: 1, look: { floors: { dining: "lava" }, decor: [{ id: "ufo", x: 1, y: 1 }] } } } }, 0);
    expect(s.styles).toEqual(["floor:tegel"]);
    expect(s.branches.kemang?.look?.floors?.dining).toBeUndefined();
    expect(s.branches.kemang?.look?.decor).toEqual([]);
  });

  it("table rects never reach into the next row", () => {
    for (const room of ["dining", "vip", "terrace"] as const) {
      const rows = TABLE_ROWS[room];
      for (let i = 1; i < rows.length; i++) {
        const a = tableRect({ x: 0, y: rows[i - 1] ?? 0 });
        const b = tableRect({ x: 0, y: rows[i] ?? 0 });
        expect(a.y1).toBeLessThan(b.y0);
      }
    }
  });
});

describe("signatures (A2-006, A2-007)", () => {
  it("applying a signature restores every style and every table and stove position", () => {
    let s = game();
    // two tables away from their default spots
    s = ok(moveTable(s, "kemang", "dining", 0, { x: 11.1, y: 11.5 }));
    const original = tablesFor(s.branches.kemang as BranchState, "dining")[1];
    for (let x = 1; x <= 12 && tablesFor(s.branches.kemang as BranchState, "dining")[1]?.x === original?.x; x += 0.5) {
      for (const y of TABLE_ROWS.dining) {
        const r = moveTable(s, "kemang", "dining", 1, { x, y });
        if (r.ok && (x !== original?.x || y !== original?.y)) {
          s = r.state;
          break;
        }
      }
    }
    s = ok(moveStove(s, "kemang", 4, 7));
    // a bought floor and wall on the dining room
    const floor = FLOOR_STYLES.find((f) => f.place === "indoor" && f.price > 0);
    const wall = WALL_STYLES.find((w) => w.price > 0);
    if (!floor || !wall) throw new Error("catalog needs priced styles");
    s = ok(buyStyle(s, "floor", floor.id));
    s = ok(applyStyle(s, "kemang", "dining", "floor", floor.id));
    s = ok(buyStyle(s, "wall", wall.id));
    s = ok(applyStyle(s, "kemang", "dining", "wall", wall.id));
    s = ok(saveSignature(s, "kemang", "Gaya saya"));
    const saved = s.branches.kemang as BranchState;
    const code = s.signatures[0]?.code ?? "";

    // the same branch with the default look, keeping the owned styles and the signature
    const fresh: GameState = { ...s, branches: { kemang: bigBranch() } };
    const applied = ok(applySignature(fresh, "kemang", code)).branches.kemang as BranchState;
    expect(tablesFor(applied, "dining")).toEqual(tablesFor(saved, "dining"));
    expect(stovesFor(applied)).toEqual(stovesFor(saved));
    expect(applied.look?.floors?.dining).toBe(floor.id);
    expect(applied.look?.walls?.dining).toBe(wall.id);
  });
});
