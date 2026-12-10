import { describe, expect, it } from "vitest";
import type { BranchState } from "@game/tycoon/economy";
import { netModel } from "@game/tycoon/harness";
import { branchStatement, dailyCosts } from "@game/tycoon/ledger";
import {
  RESCUE,
  applyRecoveryAction,
  biggestCosts,
  cashAlert,
  isLastOpen,
  lowCash,
  recoveryPlan,
  rescueLoan,
  rescueOffer,
  sellFacility,
  sellValue,
  setPaused,
} from "@game/tycoon/recovery";
import { parseState } from "@game/tycoon/save";
import {
  FAMILY_LOAN,
  buyFacility,
  dismiss,
  fixedCostsPerDay,
  hire,
  initialState,
  launchCampaign,
  orderPlanOf,
  pauseCampaign,
  tickClock,
  updateRecovery,
  type GameState,
} from "@game/tycoon/state";

const stall: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 3, tools: 1, interior: 1 }, chefs: 1, waiters: 2 };

function game(over: Partial<GameState> = {}): GameState {
  return { ...initialState(0), menu: { es_teh: 5, nasi_goreng: 5 }, branches: { kemang: stall }, ...over };
}

function booksWithBranch(b: BranchState): GameState {
  return { ...game({ branches: { kemang: b } }), ledger: { day: 1, branches: { kemang: { gross: 0, cogs: 0, tips: 0, guests: 0, openSec: 0 } } } };
}

const inRecovery = (over: Partial<GameState> = {}): GameState => game({ money: -300_000, recovery: { since: 1, rescueUsed: false }, ...over });

describe("entering and leaving Mode Pemulihan (GDD §7.2)", () => {
  it("cash below zero when a day closes starts recovery; positive cash does not", () => {
    expect(updateRecovery(game({ money: -1 }), 3, true).recovery).toEqual({ since: 3, rescueUsed: false });
    expect(updateRecovery(game({ money: 10 }), 3, true).recovery).toBeNull();
    // only a settlement starts it: a purchase never does
    expect(updateRecovery(game({ money: -1 }), 3, false).recovery).toBeNull();
  });

  it("a whole day played at a loss into negative cash enters recovery at 02:00", () => {
    const losing = game({ money: 10_000, branches: { kemang: { ...stall, waiters: 6 } } });
    const closed = tickClock(losing, 601);
    expect(closed.money).toBeLessThan(0);
    expect(closed.recovery?.since).toBe(1);
  });

  it("ends once cash covers a day of fixed costs", () => {
    const g = inRecovery();
    expect(updateRecovery({ ...g, money: fixedCostsPerDay(g) - 1 }, 2, false).recovery).not.toBeNull();
    expect(updateRecovery({ ...g, money: fixedCostsPerDay(g) }, 2, false).recovery).toBeNull();
  });

  it("locks spending but never letting staff go", () => {
    const g = inRecovery({ money: 5_000_000 });
    expect(buyFacility(g, "kemang", "tools")).toMatchObject({ ok: false, reason: "recovery" });
    expect(hire(g, "kemang", "waiter")).toMatchObject({ ok: false, reason: "recovery" });
    expect(dismiss(g, "kemang", "waiter").ok).toBe(true);
  });

  it("survives a save and load, with a branch closed for now", () => {
    const g = inRecovery({ branches: { kemang: { ...stall, paused: true } } });
    const back = parseState(JSON.parse(JSON.stringify(g)), 0);
    expect(back.recovery).toEqual(g.recovery);
    expect(back.branches.kemang?.paused).toBe(true);
  });
});

describe("recovery moves", () => {
  it("selling equipment returns half its price, always, and keeps a stove and a table", () => {
    const r = sellFacility(game({ money: 0 }), "kemang", "interior");
    expect(r.ok && r.state.money).toBe(sellValue("interior", 1, "kemang"));
    expect(sellValue("interior", 1, "kemang")).toBe(RESCUE.sellBack * 2_000_000);
    expect(r.ok && r.state.branches.kemang?.facilities.interior).toBeUndefined();
    expect(sellFacility(game(), "kemang", "kitchen")).toMatchObject({ ok: false, reason: "keepOne" });
    const twoStoves = game({ branches: { kemang: { ...stall, facilities: { ...stall.facilities, kitchen: 2 }, chefs: 2 } } });
    expect(sellFacility(twoStoves, "kemang", "kitchen")).toMatchObject({ ok: false, reason: "keepOne" }); // a cook would lose a stove
  });

  it("a branch closed for now has no guests and no wages, but pays rent and upkeep", () => {
    const r = setPaused(game(), "kemang", true);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const b = r.state.branches.kemang as BranchState;
    expect(netModel(r.state).gross).toBe(0);
    const bk = booksWithBranch(b);
    const st = branchStatement(bk, b, "kemang", { gross: 0, cogs: 0, tips: 0, guests: 0, openSec: 0 });
    expect(st.wages).toBe(0);
    expect(st.rent).toBe(dailyCosts(b, "kemang").rent);
    expect(st.maintenance).toBe(dailyCosts(b, "kemang").maintenance);
    const reopened = setPaused(r.state, "kemang", false);
    expect(reopened.ok && reopened.state.branches.kemang?.paused).toBeUndefined();
  });

  it("the rescue loan: only in recovery, once, sits as its own row alongside existing loans (§7.3.1 L4)", () => {
    expect(rescueLoan(game())).toMatchObject({ ok: false, reason: "notInRecovery" });
    const g = inRecovery();
    const o = rescueOffer(g);
    expect(o.total).toBe(Math.round(o.amount * (1 + RESCUE.fee)));
    const r = rescueLoan(g);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.money).toBe(g.money + o.amount);
    expect(r.state.loans).toHaveLength(2);
    expect(r.state.loans[0]).toEqual(FAMILY_LOAN);
    expect(r.state.loans[1]).toMatchObject({ type: "rescue", principal: o.amount, balance: o.total, installment: o.installment });
    // it covers the deficit and two days of costs, so recovery ends at once
    expect(r.state.recovery).toBeNull();
    expect(rescueLoan({ ...r.state, recovery: { since: 1, rescueUsed: true } })).toMatchObject({ ok: false, reason: "rescueUsed" });

    // Low cash outside recovery with an eligible bank record suggests bank-loan in plan
    const bankReady: GameState = {
      ...game({ money: 100_000 }),
      openDays: 14,
      recentNets: [500_000, 500_000],
      worldMinutes: 15 * 1440,
    };
    expect(recoveryPlan(bankReady, 0).some((a) => a.kind === "bank-loan")).toBe(true);
  });
});

describe("the warning and the plan", () => {
  it("warns when cash covers under two days of fixed costs, naming the three biggest", () => {
    expect(lowCash(game({ money: 10_000_000 }))).toBe(false);
    expect(lowCash(game({ money: 100_000 }))).toBe(true);
    const top = biggestCosts(game());
    expect(top).toHaveLength(3);
    expect(top[0]?.amount).toBeGreaterThanOrEqual(top[1]?.amount ?? 0);
  });

  it("asks before closing the last open branch, not one of several (§14 T1-8)", () => {
    const two = game({ branches: { kemang: stall, monas: stall } });
    expect(isLastOpen(game(), "kemang")).toBe(true);
    expect(isLastOpen(two, "kemang")).toBe(false);
    expect(isLastOpen(game({ branches: { kemang: stall, monas: { ...stall, paused: true } } }), "kemang")).toBe(true);
    expect(isLastOpen(game({ branches: { kemang: { ...stall, paused: true } } }), "kemang")).toBe(false);
  });

  it("gives the cash chip one warning, the most serious first (§3.7 U2)", () => {
    const closed = { kemang: { ...stall, paused: true } };
    expect(cashAlert(game({ money: 10_000_000 }))).toBeNull();
    expect(cashAlert(game({ money: 10_000_000, branches: closed }))).toBe("paused");
    expect(cashAlert(game({ money: 100_000, branches: closed }))).toBe("low");
    expect(cashAlert(inRecovery({ branches: closed }))).toBe("recovery");
  });

  it("recommends at most three moves, each of which can be carried out", () => {
    const g = inRecovery({ branches: { kemang: { ...stall, waiters: 5 } } });
    const plan = recoveryPlan(g, 0);
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.length).toBeLessThanOrEqual(3);
    expect(plan.some((a) => a.kind === "dismiss")).toBe(true);
    for (const a of plan) expect(applyRecoveryAction(g, a).ok).toBe(true);
  });

  /** Plays game days of E-F, following the plan each morning; returns the day recovery ended (or null). */
  function playEF(withLoan: boolean): { endedOn: number | null; state: GameState } {
    const gambir: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 2 }, chefs: 1, waiters: 3 };
    let g = updateRecovery(game({ money: -300_000, branches: { kemang: stall, monas: gambir } }), 1, true);
    expect(g.recovery).not.toBeNull();
    for (let day = 1; day <= 7; day++) {
      for (const a of recoveryPlan(g, 0)) {
        if (a.kind === "rescue" && !withLoan) continue;
        const r = applyRecoveryAction(g, a);
        if (r.ok) g = r.state;
      }
      g = updateRecovery({ ...g, money: g.money + netModel(g).kept }, day, true);
      if (!g.recovery) return { endedOn: day, state: g };
    }
    return { endedOn: null, state: g };
  }

  it("E-F: a second branch opened with a thin reserve recovers within 7 game days by following the plan", () => {
    expect(playEF(true).endedOn).not.toBeNull();
  });

  it("E-F also recovers within 7 days on the operational moves alone, without the rescue loan", () => {
    const { endedOn, state } = playEF(false);
    expect(endedOn).not.toBeNull();
    expect(state.loans[0]?.balance).toBe(FAMILY_LOAN.balance);
  });

  it("T2 recovery moves: switch to cheaper supplier, pause marketing, and shrink over-priced menu (§7.2)", () => {
    // Switch supplier from agen -> pasar
    const stocked = game({ money: 1_000_000, branches: { kemang: { ...stall, stock: [] } } });
    expect(orderPlanOf(stocked.branches.kemang!).supplier).toBe("agen");
    const planWithSupplier = recoveryPlan(inRecovery({ branches: { kemang: { ...stall, waiters: 1, stock: [] } } }), 0);
    const supMove = planWithSupplier.find((a) => a.kind === "supplier");
    expect(supMove).toBeDefined();
    if (supMove) {
      const switched = applyRecoveryAction(inRecovery({ branches: { kemang: { ...stall, waiters: 1, stock: [] } } }), supMove);
      expect(switched.ok && orderPlanOf(switched.state.branches.kemang!).supplier).toBe("pasar");
    }

    // Pause active campaign early
    const promo = launchCampaign(game({ money: 2_000_000 }), "kemang", "spanduk");
    expect(promo.ok).toBe(true);
    if (promo.ok) {
      expect(promo.state.branches.kemang?.campaign?.id).toBe("spanduk");
      const stopped = pauseCampaign(promo.state, "kemang");
      expect(stopped.ok).toBe(true);
      if (stopped.ok) {
        expect(stopped.state.branches.kemang?.campaign).toBeUndefined();
        expect(stopped.state.branches.kemang?.lastCampaign?.id).toBe("spanduk");
      }
    }

    // Shrink menu: dropping a dish when tracking stock cuts nightly restock outlay
    const stockedMenu = game({
      money: -50_000,
      recovery: { since: 1, rescueUsed: false },
      menu: { es_teh: 1, nasi_goreng: 1 },
      branches: { kemang: { ...stall, chefs: 1, waiters: 1, menuPick: ["es_teh", "nasi_goreng"], stock: [] } },
    });
    const shrinkPlan = recoveryPlan(stockedMenu, 0);
    const shrinkMove = shrinkPlan.find((a) => a.kind === "shrink-menu");
    expect(shrinkMove?.kind).toBe("shrink-menu");
    if (shrinkMove?.kind === "shrink-menu") {
      const dropped = applyRecoveryAction(stockedMenu, shrinkMove);
      expect(dropped.ok && dropped.state.branches.kemang?.menuPick?.length).toBe(1);
    }
  });
});
