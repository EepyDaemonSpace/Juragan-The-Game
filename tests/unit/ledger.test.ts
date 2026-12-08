import { describe, expect, it } from "vitest";
import type { BranchState } from "@game/tycoon/economy";
import { netModel } from "@game/tycoon/harness";
import { COSTS, closeDay, dailyCosts, dishCost, openStatement, recordTake, statementTotal } from "@game/tycoon/ledger";
import { CLOCK } from "@game/tycoon/calendar";
import { parseState } from "@game/tycoon/save";
import { computeOffline, earnTip, initialState, netIncomePerMin, sell, tickClock, type GameState } from "@game/tycoon/state";

const warung: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 3 }, chefs: 2, waiters: 2 };

function game(over: Partial<GameState> = {}): GameState {
  return { ...initialState(0), money: 100_000, branches: { kemang: warung }, ...over };
}

/** The branch was open for the whole of today's open hours. */
const fullDay = (g: GameState): GameState => recordTake(g, "kemang", { openSec: CLOCK.dayLengthSec });

/** Game minutes to real seconds while open: 1200 game minutes take 600 s. */
const openSec = (gameMinutes: number): number => gameMinutes / 2;

describe("selling books ingredients (GDD §7 accounting flow)", () => {
  it("cash keeps gross minus ingredients; lifetime sales and guests count the gross", () => {
    const g = sell(game(), "kemang", 15_000, dishCost("nasi_goreng", 1), 1);
    // a recipe dish costs its ingredients (§9); a dish without one keeps the interim share
    expect(dishCost("nasi_goreng", 1)).toBe(5_400);
    expect(dishCost("mie_goreng", 1)).toBe(Math.round(COSTS.ingredientShare * 16_000));
    expect(g.money).toBe(100_000 + 15_000 - dishCost("nasi_goreng", 1));
    expect(g.lifetimeEarned).toBe(15_000);
    expect(g.customersServed).toBe(1);
    expect(g.ledger.branches.kemang).toEqual({ gross: 15_000, cogs: dishCost("nasi_goreng", 1), tips: 0, guests: 1, openSec: 0 });
  });

  it("tips go to cash and to the day's takings", () => {
    const g = earnTip(game(), 2_000);
    expect(g.money).toBe(102_000);
    expect(g.ledger.branches.kemang?.tips).toBe(2_000);
  });

  it("a branch the player doesn't own records nothing in the books", () => {
    expect(sell(game(), "monas", 10_000, 3_000, 1).ledger.branches.monas).toBeUndefined();
  });
});

describe("closing the day", () => {
  it("charges wages, rent, utilities and cleaning once, and the statement sums to the change in cash", () => {
    const sold = fullDay(sell(game(), "kemang", 600_000, 228_000, 40));
    const { state, statement } = closeDay(sold);
    const c = dailyCosts(warung, "kemang");
    const total = statementTotal(statement);
    expect(total.wages).toBe(2 * COSTS.wagePerDay.chef + 2 * COSTS.wagePerDay.waiter);
    expect(total.rent).toBe(c.rent);
    expect(total.cleaning).toBe(40 * COSTS.cleaningPerGuest);
    // cash at the start of the day + the day's net = cash after the close
    expect(state.money).toBe(100_000 + statement.net);
    expect(state.ledger).toEqual({ day: 2, branches: {} });
    expect(state.lastStatement).toBe(statement);
  });

  it("a branch with no guests still pays wages and rent, and can lose money", () => {
    const { statement } = closeDay(fullDay(game()));
    expect(statement.net).toBeLessThan(0);
    expect(statement.branches.kemang?.wages).toBeGreaterThan(0);
  });

  it("a richer location costs more to run", () => {
    expect(dailyCosts(warung, "monas").rent).toBeGreaterThan(dailyCosts(warung, "kemang").rent);
  });

  it("the clock closes the books at 02:00, once", () => {
    let g = sell(game(), "kemang", 600_000, 228_000, 40);
    g = tickClock(g, openSec(1199)); // 01:59
    expect(g.lastStatement).toBeNull();
    g = tickClock(g, openSec(2)); // past 02:00
    expect(g.lastStatement?.day).toBe(1);
    const afterClose = g.money;
    g = tickClock(g, 5); // still closed: nothing more is charged
    expect(g.money).toBe(afterClose);
    expect(g.ledger.day).toBe(2);
  });

  it("today's running statement shows takings and running costs so far", () => {
    const halfway = recordTake(sell(game(), "kemang", 50_000, 19_000, 3), "kemang", { openSec: CLOCK.dayLengthSec / 2 });
    const st = openStatement(halfway);
    expect(st.day).toBe(1);
    expect(statementTotal(st).gross).toBe(50_000);
    expect(statementTotal(st).wages).toBe(dailyCosts(warung, "kemang").wages / 2);
  });

  it("running costs follow the open hours played: a warung opened halfway pays half a day", () => {
    const half = closeDay(recordTake(game(), "kemang", { openSec: CLOCK.dayLengthSec / 2 })).statement.branches.kemang;
    const full = closeDay(fullDay(game())).statement.branches.kemang;
    expect(half?.rent).toBe(Math.round((full?.rent ?? 0) / 2));
    expect(half?.wages).toBe(Math.round((full?.wages ?? 0) / 2));
  });

  it("a warung that isn't open yet (no chef) runs no clock, so a new player setting up pays nothing", () => {
    const settingUp = game({ branches: { kemang: { lots: 1, facilities: { kitchen: 1, dining: 1 }, chefs: 0, waiters: 1 } } });
    const closed = tickClock(settingUp, 601); // the whole open day passes
    expect(closed.lastStatement?.net).toBe(0);
    expect(closed.money).toBe(settingUp.money);
  });
});

describe("costs make choices matter (§7 acceptance)", () => {
  it("hiring a 7th waiter in an arrival-bound branch lowers net profit", () => {
    const busy: BranchState = { lots: 1, facilities: { kitchen: 4, dining: 6 }, chefs: 4, waiters: 6 };
    const more = { ...busy, waiters: 7 };
    const g = { ...initialState(0), menu: { es_teh: 3, nasi_goreng: 3 } };
    expect(netModel({ ...g, branches: { kemang: more } }).kept).toBeLessThan(netModel({ ...g, branches: { kemang: busy } }).kept);
  });
});

describe("books in the save (v8)", () => {
  it("keep today's takings and the last statement across a save and load", () => {
    // day 1 sells and closes, then day 2 has sold a little by 10:00
    const closed = tickClock(sell(game(), "kemang", 600_000, 228_000, 40), openSec(1200 + 240) + 20);
    const g = sell(closed, "kemang", 30_000, 11_400, 2);
    expect(g.ledger.day).toBe(2);
    const back = parseState(JSON.parse(JSON.stringify(g)), 1_000);
    expect(back.ledger).toEqual(g.ledger);
    expect(back.lastStatement).toEqual(g.lastStatement);
  });

  it("an old save loaded after closing time opens tomorrow's books, so loading charges nothing", () => {
    const closed = tickClock(game(), openSec(1201)); // 02:00+ on day 1
    const raw = JSON.parse(JSON.stringify(closed)) as Record<string, unknown>;
    delete raw.ledger;
    delete raw.lastStatement;
    const back = parseState(raw, 1_000);
    expect(back.ledger.day).toBe(2);
    expect(tickClock(back, 1).money).toBe(back.money);
  });
});

describe("offline earnings are net (GDD §7.6, T1c)", () => {
  const HOUR = 3_600_000;
  // a warung that makes money while open: recipes past their first star
  const menu = { es_teh: 5, nasi_goreng: 5 };
  const away = (b: BranchState, hours: number) => computeOffline({ ...initialState(0), menu, branches: { kemang: b } }, hours * HOUR);

  it("pays sales minus ingredients and running costs, × the offline efficiency", () => {
    const r = away(warung, 1);
    const k = r.branches.kemang;
    expect(k).toBeDefined();
    if (!k) return;
    expect(k.efficiency).toBe(0.4);
    expect(k.net).toBeCloseTo(k.gross - k.cogs - k.costs);
    expect(k.cogs).toBeGreaterThan(0);
    expect(k.costs).toBeGreaterThan(0);
    expect(r.amount).toBe(Math.floor(k.net));
    // the old formula paid gross × efficiency; net is less
    expect(r.amount).toBeLessThan(k.gross);
  });

  it("is never negative: an overstaffed warung earns nothing offline, and still says so", () => {
    const idle: BranchState = { lots: 1, facilities: { kitchen: 6, dining: 1 }, chefs: 6, waiters: 10 };
    const r = away(idle, 2);
    expect(r.branches.kemang?.net).toBe(0);
    expect(r.amount).toBe(0);
  });

  it("stops at the offline cap", () => {
    expect(away(warung, 50)).toEqual({ ...away(warung, 2), hours: 50 });
  });

  it("a warung that isn't open earns nothing and isn't listed", () => {
    const r = away({ lots: 1, facilities: { kitchen: 1 }, chefs: 1, waiters: 0 }, 2);
    expect(r.branches).toEqual({});
    expect(r.amount).toBe(0);
  });

  it("an hour away earns less than an hour of active play", () => {
    const g = { ...initialState(0), menu, branches: { kemang: warung } };
    expect(netIncomePerMin(g, 0)).toBeGreaterThan(0);
    expect(computeOffline(g, HOUR).amount).toBeLessThan(netIncomePerMin(g, 0) * 60);
  });
});

describe("Juragan points from the books (GDD §8.2, T1d)", () => {
  it("closing a profitable day adds 1 point per Rp1,000 of net profit; a losing day adds none", () => {
    const good = tickClock(sell(fullDay(game()), "kemang", 900_000, 342_000, 60), openSec(1201));
    expect(good.lastStatement?.net).toBeGreaterThan(0);
    expect(good.juraganPoints).toBeCloseTo((good.lastStatement?.net ?? 0) / 1_000);
    const bad = tickClock(fullDay(game()), openSec(1201));
    expect(bad.lastStatement?.net).toBeLessThan(0);
    expect(bad.juraganPoints).toBe(0);
  });

  it("prices don't depend on lifetime earnings or the level (§8.2 acceptance)", () => {
    const rich = game({ lifetimeEarned: 5_000_000_000, juraganPoints: 900_000 });
    const fresh = game({ lifetimeEarned: 0, juraganPoints: 0 });
    expect(netIncomePerMin(rich, 0)).toBe(netIncomePerMin(fresh, 0));
    expect(netModel(rich)).toEqual(netModel(fresh));
  });
});

describe("the net rate estimate", () => {
  it("is zero for a warung that isn't open yet, which pays no running costs", () => {
    expect(netIncomePerMin(initialState(0), 0)).toBe(0);
  });
});
