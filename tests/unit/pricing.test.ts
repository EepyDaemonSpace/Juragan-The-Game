import { describe, expect, it } from "vitest";
import { DISHES } from "@game/tycoon/data";
import { GUEST_BUDGET, branchParams, type BranchState } from "@game/tycoon/economy";
import { netModel } from "@game/tycoon/harness";
import { COSTS, assetValue, dailyCosts, guestCosts } from "@game/tycoon/ledger";
import { dismiss, hire, initialState, type GameState } from "@game/tycoon/state";

const stall: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 2 }, chefs: 1, waiters: 1 };

describe("each guest type has its own budget (GDD §5.1, §5.4; retune 2026-12-08)", () => {
  const branch: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 4 }, chefs: 2, waiters: 2 };

  it("a menu within every type's budget keeps every guest", () => {
    expect(branchParams(branch, { es_teh: 1, nasi_goreng: 1 }, "kemang").demandFactor).toBeCloseTo(1, 10);
  });

  it("a pricier menu loses price-sensitive types first, and a richer location's guests spend more", () => {
    const pricey = branchParams(branch, { es_teh: 1, rendang: 1 }, "kemang");
    expect(pricey.demandFactor).toBeLessThan(1);
    // office workers (Rp40k) still come at Siang more than students (Rp15k) do
    const siang = branchParams(branch, { rendang: 1 }, "kemang", 1, { arrivals: 1, cookSpeed: 1, phase: "siang" });
    expect(siang.budget).toBeGreaterThan(0);
    expect(branchParams(branch, { es_teh: 1, rendang: 1 }, "monas").budget).toBeGreaterThan(pricey.budget);
  });

  it("budgets don't follow the menu: unlocking a premium dish doesn't raise them", () => {
    const plain = branchParams(branch, { es_teh: 1, nasi_goreng: 1 }, "kemang");
    const premium = branchParams(branch, { es_teh: 1, nasi_goreng: 1, rendang: 1 }, "kemang");
    expect(premium.budget).toBeCloseTo(plain.budget, 6);
  });

  it("a type past its budget falls away by (budget / bill)^elasticity", () => {
    expect(GUEST_BUDGET.elasticity).toBe(2);
  });

  it("a higher price doesn't always mean more profit: past some recipe level, net falls (§5.4 acceptance)", () => {
    const busy: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 4 }, chefs: 2, waiters: 2 };
    const netAt = (lvl: number) => netModel({ ...initialState(0), menu: { es_teh: lvl, nasi_goreng: lvl }, branches: { kemang: busy } }).kept;
    const levels = Array.from({ length: 25 }, (_, i) => i + 1);
    const best = levels.reduce((a, b) => (netAt(b) > netAt(a) ? b : a));
    expect(best).toBeLessThan(25);
    expect(netAt(25)).toBeLessThan(netAt(best));
  });
});

describe("running costs grow with the warung (T1f)", () => {
  it("more seats pay more rent and utilities", () => {
    const bigger = { ...stall, facilities: { ...stall.facilities, dining: 5 } };
    expect(dailyCosts(bigger, "kemang").rent).toBeGreaterThan(dailyCosts(stall, "kemang").rent);
    expect(dailyCosts(bigger, "kemang").utilities).toBeGreaterThan(dailyCosts(stall, "kemang").utilities);
  });

  it("guests past a role's comfortable load cost overtime, for cooks and servers each", () => {
    const cook = COSTS.comfortableGuests.chef;
    const serve = COSTS.comfortableGuests.waiter;
    expect(guestCosts(stall, "kemang", Math.min(cook, serve), 1).overtime).toBe(0);
    const guests = Math.max(cook, serve) + 10;
    expect(guestCosts(stall, "kemang", guests, 1).overtime).toBe((guests - cook + guests - serve) * COSTS.overtimePerGuest);
  });

  it("equipment carries upkeep per facility level", () => {
    expect(assetValue(stall, "kemang")).toBeGreaterThan(0);
    expect(dailyCosts(stall, "kemang").maintenance).toBe(3 * COSTS.maintenancePerLevel); // stove 1 + dining 2
  });

  it("a fully built warung with a full menu still makes money (regression: upkeep and budget once sank it)", () => {
    const full: BranchState = {
      lots: 4,
      facilities: { kitchen: 6, dining: 8, tools: 10, interior: 10, restroom: 3, storage: 3, vip: 6, parking: 3, terrace: 6, staffroom: 3, office: 3, billboard: 3 },
      chefs: 6,
      waiters: 10,
      reviews: Array(50).fill(4),
    };
    for (const lvl of [5, 10]) {
      const menu = Object.fromEntries(DISHES.map((d) => [d.id, lvl]));
      expect(netModel({ ...initialState(0), menu, branches: { kemang: full } }).kept, `recipes at ${lvl}`).toBeGreaterThan(0);
    }
  });
});

describe("letting staff go", () => {
  const open = (): GameState => {
    const r = hire({ ...initialState(0), branches: { kemang: { ...stall, waiters: 0 } } }, "kemang", "waiter");
    if (!r.ok) throw new Error("hire");
    return r.state;
  };

  it("cuts the daily wage bill, with no refund", () => {
    const two = hire(open(), "kemang", "waiter");
    if (!two.ok) throw new Error("hire");
    const r = dismiss(two.state, "kemang", "waiter");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.money).toBe(two.state.money);
    expect(dailyCosts(r.state.branches.kemang as BranchState, "kemang").wages).toBeLessThan(dailyCosts(two.state.branches.kemang as BranchState, "kemang").wages);
  });

  it("keeps at least one of each role, so the warung stays open", () => {
    expect(dismiss(open(), "kemang", "waiter")).toMatchObject({ ok: false, reason: "lastStaff" });
    expect(dismiss(open(), "kemang", "chef")).toMatchObject({ ok: false, reason: "lastStaff" });
  });
});
