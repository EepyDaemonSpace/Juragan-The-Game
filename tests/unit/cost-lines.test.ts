/**
 * T2 phase 4, cost lines on the day's books (gameplay-loop.md §7): QRIS fees and permits
 * by business size, charged once at the close, in the estimates and in the save.
 */
import { describe, expect, it } from "vitest";
import { GAME_YEAR_DAYS, PERMITS_MONTHLY, QRIS_SHARE, TIER_LIMITS, permitsPerDay } from "@game/tycoon/costs";
import type { BranchState } from "@game/tycoon/economy";
import { branchDayNet, chainTier } from "@game/tycoon/estimate";
import { closeDay, openStatement, recordTake, statementTotal } from "@game/tycoon/ledger";
import { parseState } from "@game/tycoon/save";
import { initialState, sell, tickClock, type GameState } from "@game/tycoon/state";

const OPEN: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 1 }, chefs: 2, waiters: 2 };

function game(): GameState {
  return { ...initialState(0), branches: { kemang: OPEN } };
}

/** A day's sales that make the chain a small (not micro) business. */
const SMALL_DAY = Math.ceil((TIER_LIMITS.mikro + 1) / GAME_YEAR_DAYS);

describe("fees and permits on the statement (§7)", () => {
  it("a micro warung pays no QRIS fee and the micro permit share", () => {
    const st = statementTotal(openStatement(recordTake(game(), "kemang", { gross: 1_000_000, openSec: 600 })));
    expect(st.fees).toBe(0);
    expect(st.permits).toBe(permitsPerDay("mikro"));
  });

  it("a small business pays 0.7% on the QRIS share and the larger permit, and both are in the net", () => {
    const g = recordTake(game(), "kemang", { gross: SMALL_DAY, openSec: 600 });
    const st = statementTotal(openStatement(g));
    expect(st.fees).toBe(Math.round(SMALL_DAY * QRIS_SHARE * 0.007));
    expect(st.permits).toBe(Math.round(PERMITS_MONTHLY.kecil / 28));
    const without = st.gross - st.cogs + st.tips - st.wages - st.rent - st.utilities - st.maintenance - st.cleaning;
    expect(st.net).toBe(without - st.fees - st.permits);
  });

  it("the close takes them from cash exactly once", () => {
    const g = recordTake(game(), "kemang", { gross: SMALL_DAY, openSec: 600 });
    const { state, statement } = closeDay(g);
    const t = statementTotal(statement);
    expect(g.money - state.money).toBe(t.wages + t.rent + t.utilities + t.maintenance + t.cleaning + t.fees + t.permits);
  });
});

describe("fees and permits in the estimates (§7, §12.10)", () => {
  it("a full-day estimate charges the permit share", () => {
    const g = game();
    expect(chainTier(g)).toBe("mikro");
    const r = branchDayNet(g, "kemang");
    const kept = branchDayNet(g, "kemang", "mikro").kept;
    expect(r.kept).toBe(kept);
    expect(branchDayNet(g, "kemang", "kecil").kept).toBeLessThan(kept);
  });
});

describe("the new lines in the save", () => {
  it("round-trip on the last statement", () => {
    const g = tickClock(sell(game(), "kemang", SMALL_DAY, 0, 100), 601);
    const back = parseState(JSON.parse(JSON.stringify(g)), 1_000);
    expect(back.lastStatement).toEqual(g.lastStatement);
    expect(back.lastStatement?.branches.kemang?.fees).toBeGreaterThan(0);
  });
});
