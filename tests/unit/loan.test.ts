import { describe, expect, it } from "vitest";
import { parseState } from "@game/tycoon/save";
import {
  BANK,
  FAMILY_LOAN,
  ONLINE,
  applyBankLoan,
  applyOnlineLoan,
  bankEligibility,
  bankOffer,
  cancelPendingLoan,
  hire,
  initialState,
  makeFamilyLoan,
  onlineOffer,
  payDailyLoans,
  payInstallment,
  repayCost,
  repayLoan,
  startDayNow,
  tickClock,
  totalDebt,
  workingReserve,
  type GameState,
} from "@game/tycoon/state";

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
    expect(initialState(0).loans).toEqual([FAMILY_LOAN]);
  });

  it("an installment comes off cash when Minggu closes, not before", () => {
    let g = opened();
    // six days (Senin–Sabtu) close: no installment yet
    for (let d = 0; d < 6; d++) g = tickClock(g, daysSec(1));
    expect(totalDebt(g)).toBe(FAMILY_LOAN.balance);
    const before = g.money;
    g = tickClock(g, daysSec(1)); // Minggu closes
    expect(totalDebt(g)).toBe(FAMILY_LOAN.balance - FAMILY_LOAN.installment);
    // the day's own statement moves cash too; the installment is on top of it
    expect(g.money).toBe(before + (g.lastStatement?.net ?? 0) - FAMILY_LOAN.installment);
  });

  it("when cash is short it is put off a week, twice at most, then paid anyway", () => {
    let g: GameState = { ...opened(), money: 100_000 };
    g = payInstallment(g).state;
    expect(g.loans[0]).toMatchObject({ balance: FAMILY_LOAN.balance, delaysLeft: 1 });
    g = payInstallment(g).state;
    expect(g.loans[0]?.delaysLeft).toBe(0);
    const r = payInstallment(g);
    expect(r.event?.kind).toBe("paid");
    expect(r.state.money).toBe(100_000 - FAMILY_LOAN.installment);
  });

  it("the last installment clears the loan", () => {
    const g = { ...opened(), loans: [makeFamilyLoan(400_000, FAMILY_LOAN.installment, 2)] };
    const r = payInstallment(g);
    expect(r.event).toEqual({ kind: "repaid", amount: 400_000, type: "family" });
    expect(r.state.loans).toEqual([]);
  });

  it("can be repaid early in full, if the cash covers it", () => {
    expect(repayLoan({ ...opened(), money: 1_000_000 })).toMatchObject({ ok: false, reason: "noMoney" });
    const r = repayLoan({ ...opened(), money: 20_000_000 });
    expect(r.ok && r.state.money).toBe(20_000_000 - FAMILY_LOAN.balance);
    expect(r.ok && r.state.loans).toEqual([]);
    expect(repayLoan({ ...opened(), loans: [] })).toMatchObject({ ok: false, reason: "noLoan" });
  });

  it("survives a save and load; an older save has no loan", () => {
    const g = payInstallment({ ...opened(), money: 0 }).state;
    expect(parseState(JSON.parse(JSON.stringify(g)), 0).loans).toEqual(g.loans);
    expect(parseState({ money: 5 }, 0).loans).toEqual([]);
  });
});

describe("working-capital reserve (§7.1)", () => {
  it("is two days of the open warung's fixed costs plus the next installment", () => {
    expect(workingReserve(initialState(0))).toBe(FAMILY_LOAN.installment); // not open yet: no running costs
    const g = opened();
    expect(workingReserve(g)).toBeGreaterThan(FAMILY_LOAN.installment);
    expect(workingReserve({ ...g, loans: [] })).toBe(workingReserve(g) - FAMILY_LOAN.installment);
  });
});

describe("Pinjaman Online & Kredit Usaha (GDD §7.3.1)", () => {
  it("Online loan pays out 97%, enforces 1 active loan, charges daily, caps interest+fees at principal, and waives future interest on Lunasi", () => {
    const g0: GameState = { ...opened(), loans: [], money: 5_000_000 };
    const offer = onlineOffer(2_000_000, 7);
    expect(offer.paidOut).toBe(1_940_000);
    expect(offer.total).toBe(2_140_000);
    expect(offer.daily).toBe(Math.ceil(2_140_000 / 7));

    const r1 = applyOnlineLoan(g0, 2_000_000, 7);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.money).toBe(5_000_000 + offer.paidOut);
    // Refuses second online loan while one is active
    expect(applyOnlineLoan(r1.state, 1_000_000, 7)).toMatchObject({ ok: false, reason: "loanActive" });

    // Early Lunasi on day 0 waives future daily interest (pays principal = 2,000,000)
    const onlineLoan = r1.state.loans[0]!;
    expect(repayCost(onlineLoan)).toBe(2_000_000);

    // Paying all 7 days with plenty of cash repays exact contract total
    let paidState = r1.state;
    for (let d = 0; d < 7; d++) paidState = payDailyLoans(paidState).state;
    expect(paidState.loans).toEqual([]);
    expect(r1.state.money - paidState.money).toBe(offer.total);

    // Missing payments for 100 days never pushes interest + fees past amount lent
    let broke: GameState = { ...r1.state, money: 0 };
    for (let d = 0; d < 100; d++) broke = payDailyLoans(broke).state;
    expect(broke.loans[0]?.chargesAccrued ?? 0).toBeLessThanOrEqual(2_000_000);
    expect(ONLINE.lateFee).toBe(0.005);
  });

  it("Bank Kredit Usaha enforces 14-day history, formula limit, 06:00 disbursement, cancel, late lock & step-up", () => {
    // Fails checklist when < 14 open days or no positive recent profit
    const fresh = { ...opened(), loans: [] };
    expect(bankEligibility(fresh).eligible).toBe(false);
    expect(bankEligibility(fresh).limit).toBe(0);

    const eligibleState: GameState = {
      ...fresh,
      money: 10_000_000,
      openDays: 14,
      recentNets: [1_000_000, 1_000_000, 1_000_000, 1_000_000, 1_000_000, 1_000_000, 1_000_000],
      worldMinutes: 600, // Day 1 10:00
    };
    const chk = bankEligibility(eligibleState);
    expect(chk.eligible).toBe(true);
    expect(chk.limit).toBe(10_000_000);
    expect(chk.rate4w).toBeCloseTo(BANK.rate4w, 6);

    // Recovery refuses bank loan
    expect(bankEligibility({ ...eligibleState, recovery: { since: 1, rescueUsed: false } }).limit).toBe(0);

    const applied = applyBankLoan(eligibleState, 10_000_000, 8);
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    // Pending until tomorrow 06:00: cancellable with no cash impact
    expect(applied.state.money).toBe(eligibleState.money);
    expect(applied.state.loans[0]?.pending).toBe(true);
    const cancelled = cancelPendingLoan(applied.state, applied.state.loans[0]!.id);
    expect(cancelled.ok && cancelled.state.loans).toEqual([]);

    // Next morning 06:00 disburses principal and bumps rate step-up
    const morning = startDayNow(tickClock(applied.state, 600));
    expect(morning.loans[0]?.pending).toBeUndefined();
    const offer = bankOffer(10_000_000, 8, BANK.rate4w);
    expect(morning.loans[0]?.balance).toBe(offer.total);
    expect(morning.bankSteps).toBe(1);

    // Early Lunasi pays only remaining principal (no further interest)
    expect(repayCost(morning.loans[0]!)).toBe(10_000_000);

    // Short on Sunday installment triggers 14-day late mark & additional step-up
    const latePaid = payInstallment({ ...morning, money: 0 }, 15).state;
    expect(latePaid.bankLateDay).toBe(15);
    expect(bankEligibility({ ...latePaid, loans: [], worldMinutes: 20 * 1440 }).noRecentLate).toBe(false);
    expect(bankEligibility({ ...latePaid, loans: [], worldMinutes: 30 * 1440 }).noRecentLate).toBe(true);
  });
});
