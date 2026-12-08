/**
 * T2 phase 5, running a campaign (gameplay-loop.md §7.4): launch and cost, the boost as a
 * named arrivals modifier, the forecast's capacity warning, and the report.
 */
import { describe, expect, it } from "vitest";
import { statementTotal } from "@game/tycoon/ledger";
import type { BranchState } from "@game/tycoon/economy";
import { parseState } from "@game/tycoon/save";
import { branchMods, campaignForecast, initialState, launchCampaign, sell, startDayNow, tickClock, type GameState } from "@game/tycoon/state";

const DAY_SEC = 600;
const OPEN: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 1 }, chefs: 2, waiters: 2 };

function game(b: Partial<BranchState> = {}): GameState {
  return { ...initialState(0), money: 5_000_000, branches: { kemang: { ...OPEN, ...b } } };
}

function launched(g: GameState, kind: "spanduk" | "promo_medsos"): GameState {
  const r = launchCampaign(g, "kemang", kind);
  if (!r.ok) throw new Error(`launch refused: ${r.reason}`);
  return r.state;
}

describe("launching (§7.4)", () => {
  it("pays now and books the cost as marketing on the day it starts", () => {
    const g = launched(game(), "promo_medsos");
    expect(game().money - g.money).toBe(300_000);
    expect(g.ledger.branches.kemang?.marketing).toBe(300_000);
    expect(g.branches.kemang?.campaign).toMatchObject({ id: "promo_medsos", startDay: 1, endDay: 2 });
  });

  it("from the closed window it starts tomorrow", () => {
    const night = tickClock(game(), DAY_SEC + 1);
    const g = launched(night, "spanduk");
    expect(g.branches.kemang?.campaign).toMatchObject({ startDay: 2, endDay: 2 });
  });

  it("allows one campaign at a time and needs the cash", () => {
    expect(launchCampaign(launched(game(), "spanduk"), "kemang", "promo_medsos").ok).toBe(false);
    expect(launchCampaign({ ...game(), money: 1_000 }, "kemang", "spanduk").ok).toBe(false);
  });
});

describe("the boost (§0.1 C named modifier)", () => {
  it("raises the branch's arrivals while it runs", () => {
    const g = game();
    const before = branchMods(g, "kemang", 0).arrivals;
    expect(branchMods(launched(g, "spanduk"), "kemang", 0).arrivals).toBeCloseTo(before * 1.15, 10);
  });
});

describe("the forecast (§7.4, §3.6)", () => {
  it("gives a range of extra guests and its cost", () => {
    const f = campaignForecast(game(), "kemang", "promo_medsos");
    expect(f.cost).toBe(300_000);
    expect(f.high).toBeGreaterThan(f.low);
  });

  it("warns when the warung can't serve the extra guests", () => {
    // one seat, no waiter: every extra guest becomes a queue or a walk-out
    const tiny = campaignForecast(game({ facilities: { kitchen: 1, dining: 1 }, chefs: 1, waiters: 0 }), "kemang", "promo_medsos");
    expect(tiny.capacityWarning).toBe(true);
    expect(tiny.lost).toBeGreaterThan(0);
  });
});

describe("the report (§7.4: attributable guests and return incl. its cost)", () => {
  it("credits the boost's share of each day's guests and ends with a report", () => {
    let g = launched(game(), "spanduk");
    g = tickClock(sell(g, "kemang", 1_150_000, 0, 115), DAY_SEC + 1);
    const b = g.branches.kemang as BranchState;
    expect(b.campaign).toBeUndefined();
    expect(b.lastCampaign?.id).toBe("spanduk");
    // at most the boost's share of the day's 115 guests
    expect(b.lastCampaign?.extraGuests).toBeGreaterThan(0);
    expect(b.lastCampaign?.extraGuests).toBeLessThanOrEqual(15);
    expect(b.lastCampaign?.cost).toBe(150_000);
    // the day's statement carries the campaign's cost
    expect(g.lastStatement && statementTotal(g.lastStatement).marketing).toBe(150_000);
    expect(startDayNow(g).branches.kemang?.lastCampaign).toEqual(b.lastCampaign);
  });

  it("round-trips through the save", () => {
    const g = launched(game(), "promo_medsos");
    const back = parseState(JSON.parse(JSON.stringify(g)), 1_000);
    expect(back.branches.kemang?.campaign).toEqual(g.branches.kemang?.campaign);
    expect(back.ledger).toEqual(g.ledger);
  });
});
