import { describe, expect, it } from "vitest";
import { parseState } from "@game/tycoon/save";
import { FAMILY_LOAN, hire, initialState, payInstallment, repayLoan, tickClock, workingReserve, type GameState } from "@game/tycoon/state";

/** A fresh game with its helper hired, so the stall is open. */
function opened(): GameState {
  const r = hire(initialState(0), "kemang", "waiter");
  if (!r.ok) throw new Error("hire");
  return r.state;
}

/** Real seconds that take the clock through `days` whole game days (open hours + the closed night). */
const daysSec = (days: number): number => days * (600 + 20);

describe("the family loan (GDD §7.3)", () => {
  it("a new game starts with Rp12m owed, Rp600k a week", () => {
    expect(initialState(0).loan).toEqual({ balance: 12_000_000, installment: 600_000, delaysLeft: 2 });
  });

  it("an installment comes off cash when Minggu closes, not before", () => {
    let g = opened();
    // six days (Senin–Sabtu) close: no installment yet
    for (let d = 0; d < 6; d++) g = tickClock(g, daysSec(1));
    expect(g.loan?.balance).toBe(FAMILY_LOAN.balance);
    const before = g.money;
    g = tickClock(g, daysSec(1)); // Minggu closes
    expect(g.loan?.balance).toBe(FAMILY_LOAN.balance - FAMILY_LOAN.installment);
    // the day's own statement moves cash too; the installment is on top of it
    expect(g.money).toBe(before + (g.lastStatement?.net ?? 0) - FAMILY_LOAN.installment);
  });

  it("when cash is short it is put off a week, twice at most, then paid anyway", () => {
    let g: GameState = { ...opened(), money: 100_000 };
    g = payInstallment(g).state;
    expect(g.loan).toMatchObject({ balance: FAMILY_LOAN.balance, delaysLeft: 1 });
    g = payInstallment(g).state;
    expect(g.loan?.delaysLeft).toBe(0);
    const r = payInstallment(g);
    expect(r.event?.kind).toBe("paid");
    expect(r.state.money).toBe(100_000 - FAMILY_LOAN.installment);
  });

  it("the last installment clears the loan", () => {
    const g = { ...opened(), loan: { ...FAMILY_LOAN, balance: 400_000 } };
    const r = payInstallment(g);
    expect(r.event).toEqual({ kind: "repaid", amount: 400_000 });
    expect(r.state.loan).toBeNull();
  });

  it("can be repaid early in full, if the cash covers it", () => {
    expect(repayLoan({ ...opened(), money: 1_000_000 })).toMatchObject({ ok: false, reason: "noMoney" });
    const r = repayLoan({ ...opened(), money: 20_000_000 });
    expect(r.ok && r.state.money).toBe(20_000_000 - FAMILY_LOAN.balance);
    expect(r.ok && r.state.loan).toBeNull();
    expect(repayLoan({ ...opened(), loan: null })).toMatchObject({ ok: false, reason: "noLoan" });
  });

  it("survives a save and load; an older save has no loan", () => {
    const g = payInstallment({ ...opened(), money: 0 }).state;
    expect(parseState(JSON.parse(JSON.stringify(g)), 0).loan).toEqual(g.loan);
    expect(parseState({ money: 5 }, 0).loan).toBeNull();
  });
});

describe("working-capital reserve (§7.1)", () => {
  it("is two days of the open warung's fixed costs plus the next installment", () => {
    expect(workingReserve(initialState(0))).toBe(FAMILY_LOAN.installment); // not open yet: no running costs
    const g = opened();
    expect(workingReserve(g)).toBeGreaterThan(FAMILY_LOAN.installment);
    expect(workingReserve({ ...g, loan: null })).toBe(workingReserve(g) - FAMILY_LOAN.installment);
  });
});
