import { describe, expect, it } from "vitest";
import { bestPayback, netModel, runHarness } from "@game/tycoon/harness";
import { dailyCosts } from "@game/tycoon/ledger";
import { branchRating } from "@game/tycoon/rating";
import { DEFAULT_START, START_MODES, applyStart, startSetup } from "@game/tycoon/startModes";
import { initialState } from "@game/tycoon/state";

describe("starting modes (GDD §7.1)", () => {
  it("a new game is the default mode: the tiny warung with the family loan", () => {
    const g = initialState(0);
    const d = startSetup(DEFAULT_START, true);
    expect({ money: g.money, loans: g.loans, stall: g.branches.kemang }).toEqual({ money: d.cash, loans: d.loan ? [d.loan] : [], stall: d.stall });
  });

  it("choosing a mode at first play sets up its own business", () => {
    const g = applyStart(initialState(0), "rumahMakan", true);
    const d = startSetup("rumahMakan", true);
    expect(g.money).toBe(d.cash);
    expect(g.loans).toEqual(d.loan ? [d.loan] : []);
    expect(g.branches).toEqual({ kemang: d.stall });
  });

  it("never replaces a warung that has already started", () => {
    const started = { ...initialState(0), profile: { name: "Bu Sari", gender: "wanita" as const } };
    expect(applyStart(started, "warisan", false)).toBe(started);
  });

  it("the no-debt version has no loan and less cash to grow with", () => {
    for (const m of START_MODES) {
      expect(m.noDebt.loan).toBeNull();
      expect(m.noDebt.cash).toBeLessThan(m.withDebt.cash);
    }
  });

  it("selling from home pays no rent on its first lot", () => {
    const home = startSetup("rumahan", true).stall;
    expect(dailyCosts(home, "kemang").rent).toBeLessThan(dailyCosts({ ...home, homeKitchen: false }, "kemang").rent);
  });

  it("the inherited shop is already open, with a mixed name", () => {
    const shop = startSetup("warisan", true).stall;
    expect(shop.waiters).toBeGreaterThan(0);
    expect(branchRating(shop.reviews ?? [])).toBeLessThan(3.5);
  });

  it("every mode, with or without debt, can be played into profit within four weeks", () => {
    for (const m of START_MODES) {
      for (const debt of [true, false]) {
        const run = runHarness(applyStart(initialState(0), m.id, debt), bestPayback(30), 28, netModel);
        expect(run[27]?.kept, `${m.id} debt=${debt}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("the loan in the harness", () => {
  it("takes the installment every seventh day", () => {
    const run = runHarness(initialState(0), bestPayback(10), 14, netModel);
    const loan = startSetup(DEFAULT_START, true).loan;
    expect(run[5]?.debt).toBe(loan?.balance);
    expect(run[6]?.debt).toBe((loan?.balance ?? 0) - (loan?.installment ?? 0));
    expect(run[13]?.debt).toBe((loan?.balance ?? 0) - 2 * (loan?.installment ?? 0));
  });
});
