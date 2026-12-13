import { describe, expect, it } from "vitest";
import { BRANCH_BY_ID, DISHES, STAFF_CONFIG } from "@game/tycoon/data";
import type { BranchState } from "@game/tycoon/economy";
import { branchDayGuests, chainDayNet } from "@game/tycoon/estimate";
import { limiter } from "@game/tycoon/explain";
import { bestPayback, candidates, cautious, netModel, runHarness, runRealDays, tuneTiers } from "@game/tycoon/harness";
import { dailyCosts } from "@game/tycoon/ledger";
import { legacyMembers, rosterOf, withRoster } from "@game/tycoon/staff";
import { FAMILY_LOAN, computeOffline, hire, initialState, tickClock, type GameState } from "@game/tycoon/state";

/** The default start with its helper hired, so the stall is open (the first goal). */
function openStall(): GameState {
  const r = hire(initialState(0), "kemang", "waiter");
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

const leaveAsIs = (s: GameState) => s;

describe("E-A early survival (Appendix B)", () => {
  it("a learner who only opens the stall keeps cash above zero for two weeks and pays both installments", () => {
    const days = runHarness(openStall(), leaveAsIs, 14, netModel);
    expect(Math.min(...days.map((d) => d.cash))).toBeGreaterThan(0);
    expect(days[13]?.debt).toBe(FAMILY_LOAN.balance - 2 * FAMILY_LOAN.installment);
  });

  it("a cautious player (strategy 3) never dips under zero in six weeks and grows its cash", () => {
    const days = runHarness(initialState(0), cautious, 42, netModel);
    expect(Math.min(...days.map((d) => d.cash))).toBeGreaterThan(0);
    expect(days[41]?.cash).toBeGreaterThan(initialState(0).money);
    expect(days[41]?.kept).toBeGreaterThan(0);
  });

  it("short of cash, the cautious player keeps the working reserve where the optimiser spends into it", () => {
    const r = hire({ ...initialState(0), money: 800_000 }, "kemang", "waiter");
    if (!r.ok) throw new Error(r.reason);
    const careful = cautious(r.state, netModel);
    const bold = bestPayback(10)(r.state, netModel);
    // nothing it may buy keeps the reserve, so it buys nothing
    expect(careful.money).toBe(r.state.money);
    expect(bold.money).toBeLessThan(careful.money);
  });
});

describe("E-D overstaffing (Appendix B)", () => {
  it("three extra waiters serve no more guests, cut the day's profit, and the statement's wages show why", () => {
    const right = openStall();
    // three more average waiters (a hired candidate's own stats would change speed, which is tested in staff.test.ts)
    const rb = right.branches.kemang as BranchState;
    const crew = rosterOf(rb);
    let over: GameState = { ...right, branches: { ...right.branches, kemang: withRoster(rb, [...crew, ...legacyMembers("waiter", 3, new Set(crew.map((m) => m.id)))]) } };
    over = { ...over, money: right.money };
    expect(branchDayGuests(over, "kemang")).toBeLessThanOrEqual(branchDayGuests(right, "kemang") + 1e-6);
    expect(chainDayNet(over).kept).toBeLessThan(chainDayNet(right).kept);
    expect(limiter(over, "kemang")?.kind).not.toBe("service");
    const extraWages = 3 * STAFF_CONFIG.baseWage.waiter * BRANCH_BY_ID.kemang.mult;
    const wagesOf = (g: GameState) => tickClock(g, 601).lastStatement?.branches.kemang?.wages ?? 0;
    expect(wagesOf(over) - wagesOf(right)).toBeCloseTo(extraWages, -2);
  });
});

describe("E-G offline (Appendix B)", () => {
  const built = (): GameState => {
    let g = initialState(0);
    for (let i = 0; i < 14; i++) g = bestPayback(10)(g, netModel);
    return g;
  };

  it("the longest time away counts only up to the cap and never charges a loss", () => {
    const g = { ...built(), lastOnlineAt: 0 };
    const day = computeOffline(g, 24 * 3_600_000);
    const atCap = computeOffline(g, 2 * 3_600_000);
    expect(day.amount).toBe(atCap.amount);
    expect(day.amount).toBeGreaterThan(0);
    // far more staff than it needs: every day loses money
    const losing = { ...g, branches: { kemang: withRoster(g.branches.kemang as BranchState, [...legacyMembers("chef", 6), ...legacyMembers("waiter", 20)]) } };
    const r = computeOffline(losing, 24 * 3_600_000);
    expect(r.amount).toBe(0);
  });

  it("the welcome-back card adds up: each branch's net = sales − ingredients − costs, and the total is their sum", () => {
    const r = computeOffline({ ...built(), lastOnlineAt: 0 }, 24 * 3_600_000);
    expect(Object.keys(r.branches).length).toBeGreaterThan(0);
    let sum = 0;
    for (const b of Object.values(r.branches)) {
      if (!b) continue;
      expect(b.net).toBeCloseTo(Math.max(0, b.gross - b.cogs - b.costs));
      expect(b.costs).toBeGreaterThan(0);
      sum += b.net;
    }
    expect(r.amount).toBe(Math.floor(sum * r.mult));
  });

  it("strategy 7: opening the game once a day for offline earnings ends poorer than also playing 30 minutes a day", () => {
    const offline = runRealDays(initialState(0), bestPayback(10), 14, 0);
    const playing = runRealDays(initialState(0), bestPayback(10), 14, 3);
    expect(offline[13]).toBeLessThan(playing[13] ?? 0);
    expect(offline[13]).toBeGreaterThan(initialState(0).money);
  });
});

describe("E-H late-game snowball (Appendix B)", () => {
  const mature = (): GameState => {
    const kemang: BranchState = {
      lots: 4,
      facilities: { kitchen: 6, dining: 8, tools: 10, interior: 10, restroom: 3, storage: 3, vip: 6, parking: 3, terrace: 6, staffroom: 3, office: 3, billboard: 3 },
      chefs: 6,
      waiters: 10,
      reviews: Array(50).fill(5),
    };
    return { ...initialState(0), money: 1e12, menu: Object.fromEntries(DISHES.map((d) => [d.id, 10])), branches: { kemang } };
  };

  it("running costs grow with the operation: a mature warung's fixed costs are many times the stall's", () => {
    const stall = dailyCosts(openStall().branches.kemang as BranchState, "kemang");
    const big = dailyCosts(mature().branches.kemang as BranchState, "kemang");
    const total = (c: typeof big) => c.wages + c.rent + c.utilities + c.maintenance;
    expect(total(big)).toBeGreaterThan(8 * total(stall));
    const r = netModel(mature());
    expect(r.gross - r.kept).toBeGreaterThan(0.2 * r.gross);
  });

  it("decisions still matter: at the top nothing pays back within a month, while pricing moves profit by more than 5%", () => {
    const g = mature();
    const base = netModel(g).kept;
    const options = candidates(g).map((o) => ({ delta: netModel(o.state).kept - base, cost: g.money - o.state.money }));
    expect(options.length).toBeGreaterThan(0);
    // no snowball: a purchase that adds profit takes more than 30 days to repay itself (restated in the retune, §15)
    for (const o of options) if (o.delta > 0) expect(o.cost / o.delta).toBeGreaterThan(30);
    expect(Math.min(...options.map((o) => o.delta))).toBeLessThan(0);
    // per-type budgets already bound a mature menu, so tiers move less than the old 10% (retune, §15)
    expect(netModel(tuneTiers(g, netModel)).kept - base).toBeGreaterThan(0.05 * base);
  });
});
