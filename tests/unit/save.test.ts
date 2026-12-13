import { describe, expect, it } from "vitest";
import { DisasterType } from "@game/tycoon/disasters";
import { parseState } from "@game/tycoon/save";
import { initialState, type GameState } from "@game/tycoon/state";
import { legacyMembers, withRoster } from "@game/tycoon/staff";

const NOW = 5_000_000;
const CREW = withRoster({ lots: 2, facilities: {}, chefs: 0, waiters: 0 }, [
  { id: "c-1", name: "Ari Irawan", role: "chef", stats: { speed: 4, skill: 2, stamina: 5 }, level: 3, experience: 40, trait: "kuat", baseWage: 91_000, stamina: 2.5, morale: 61, hiredDay: 4, shift: "pagi" },
  ...legacyMembers("chef", 2),
  ...legacyMembers("waiter", 2),
]);

/** A save with every field set away from its default. */
function fullState(): GameState {
  return {
    ...initialState(0),
    money: 987_654,
    lifetimeEarned: 2_000_000,
    juraganPoints: 2_345.5,
    customersServed: 321,
    activeBranch: "kemang",
    branches: {
      kemang: {
        lots: 2,
        facilities: { kitchen: 3, dining: 4, vip: 1 },
        // people with every field set away from its default (the headcounts follow them)
        staff: CREW.staff ?? [],
        chefs: CREW.chefs,
        waiters: CREW.waiters,
        reviews: [5, 4, 1, 5],
        homeKitchen: true,
        paused: true,
        priceTiers: { es_teh: "murah" },
        stock: [{ ingredientId: "beras", quantity: 5, quality: 0.9, receivedDay: 5, expiresDay: 95, storageType: "kering", unitCost: 12_000 }],
        incoming: [{ orderId: "kemang-5-agen-telur", supplierId: "agen", ingredientId: "telur", qty: 10, unitPrice: 2_500, totalCost: 25_000, orderedDay: 5, expectedDeliveryDay: 6, status: "pending" }],
        orderPlan: { level: "aman", supplier: "pasar" },
        demand: 42,
        menuPick: ["es_teh", "nasi_goreng"],
        special: "es_teh",
        campaign: { id: "promo_medsos", startDay: 6, endDay: 7, strength: 1, viralDay: 6, cost: 300_000, extraGuests: 12, contribution: 90_000 },
        lastCampaign: { id: "spanduk", endDay: 4, cost: 150_000, extraGuests: 8, contribution: 60_000 },
        stockOutPolicy: { nasi_goreng: "stop_selling" },
      },
    },
    menu: { es_teh: 6, nasi_goreng: 4, kopi_susu: 1 },
    claimedGoals: ["build_kitchen", "build_dining"],
    lastOnlineAt: NOW - 1_000,
    repClaimed: 6,
    daily: { start: "2026-12-03", last: "2026-12-05", week: [5_000, 10_000, 15_000, 20_000, 25_000, 30_000, 50_000], claimed: [0, 2] },
    iapOwned: ["starter"],
    styles: [],
    signatures: [],
    profile: { name: "Warung Sari", gender: "wanita" },
    stats: {
      tipsCollected: 12_000,
      playTimeSeconds: 3_600,
      bestSeller: { dish: "es_teh", count: 40 },
      dishSales: { es_teh: 40, nasi_goreng: 22 },
      ordersByHour: Array.from({ length: 24 }, (_, h) => h),
      fastestOrderSec: 4.5,
      dishesMastered: 1,
    },
    sessionStartedAt: NOW - 3_600_000,
    activeDisasters: [{ type: DisasterType.STAFF_BURNOUT, branchId: "kemang", triggeredAt: NOW - 1_000, endsAt: NOW + 60_000, treated: true }],
    eventCooldownUntil: { "kemang:staff_burnout": NOW + 120_000 },
    nextEventCheckAt: NOW + 30_000,
    missions: {
      date: "2026-12-06",
      missions: [
        { metric: "serve", tier: "mudah", target: 24, progress: 10, reward: 9_000, claimed: false },
        { metric: "sell", tier: "sulit", target: 60, progress: 60, reward: 27_000, dish: "es_teh", claimed: true },
      ],
      rerolled: true,
      bonusPaid: false,
    },
    worldMinutes: 8_140,
    dayStats: { day: 6, served: 40, earned: 120_000, walkouts: 2, satisfactionSum: 3_200, waitTimeSum: 1_800 },
    kitchenFatigue: { kemang: 72.5 },
    level10PlaySec: 1_800,
    ledger: { day: 6, branches: { kemang: { gross: 120_000, cogs: 45_600, tips: 3_000, guests: 40, openSec: 290, nightSec: 60 } } },
    lastStatement: {
      day: 5,
      net: 61_000,
      estimate: 70_000,
      branches: {
        kemang: {
          gross: 500_000,
          cogs: 190_000,
          tips: 0,
          guests: 60,
          openSec: 600,
          nightSec: 240,
          waste: 5_000,
          missed: 2,
          marketing: 150_000,
          dishes: { es_teh: { n: 20, gross: 80_000 } },
          maintenance: 12_000,
          wages: 210_000,
          rent: 80_000,
          utilities: 25_000,
          cleaning: 18_000,
          electricity: 1_920,
          fees: 1_400,
          permits: 10_714,
          restock: 25_000,
          net: -23_000,
        },
      },
    },
    loans: [{ id: "online-5", type: "online", principal: 1_000_000, balance: 1_000_000, installment: 150_000, delaysLeft: 1, unbilledInterest: 20_000, daysLeft: 5, overdue: 0, chargesAccrued: 100_000, lateFees: 2_500 }],
    recentNets: [61_000],
    openDays: 5,
    bankSteps: 1,
    bankLateDay: 4,
    recovery: { since: 5, rescueUsed: true },
  };
}

describe("save round trip", () => {
  it("keeps every field of a fully populated game through a save and load", () => {
    const s = fullState();
    expect(parseState(JSON.parse(JSON.stringify(s)), NOW)).toEqual(s);
  });

  it("the fixture covers every field of the game state", () => {
    expect(Object.keys(fullState()).sort()).toEqual(Object.keys(initialState(0)).sort());
  });

  it("drops events that ended, events of retired kinds, and events in branches the player doesn't own", () => {
    const raw = {
      ...fullState(),
      activeDisasters: [
        { type: "staff_burnout", branchId: "kemang", triggeredAt: 0, endsAt: NOW - 1 },
        { type: "health_inspection", branchId: "kemang", triggeredAt: 0, endsAt: NOW + 9e9 },
        { type: "staff_burnout", branchId: "monas", triggeredAt: 0, endsAt: NOW + 1_000 },
      ],
    };
    expect(parseState(JSON.parse(JSON.stringify(raw)), NOW).activeDisasters).toEqual([]);
  });

  it("an old v1 save with dynamic-difficulty fields loads cleanly without them", () => {
    const v1 = { money: 50_000, globalProgression: { skillLevel: "high", sessionsCompleted: 0 }, lastDisasterCheck: 123 };
    const s = parseState(v1, NOW);
    expect(s.money).toBe(50_000);
    expect("globalProgression" in s).toBe(false);
    expect(s.activeDisasters).toEqual([]);
    expect(s.nextEventCheckAt).toBe(NOW);
  });

  it("keeps only whole 1–5 star reviews, newest 50, and drops the old satisfaction field", () => {
    const raw = { branches: { kemang: { lots: 1, satisfaction: 72, reviews: [0, 6, 2.5, "5", 3, ...Array(60).fill(4), 5] } } };
    const b = parseState(raw, NOW).branches.kemang;
    expect(b?.reviews).toHaveLength(50);
    expect(b?.reviews?.at(-1)).toBe(5);
    expect(b?.reviews?.every((r) => Number.isInteger(r) && r >= 1 && r <= 5)).toBe(true);
    expect(b && "satisfaction" in b).toBe(false);
  });

  it("migrates legacy v14 single `loan` into `loans[]` list (§7.3.1 L1)", () => {
    const v14 = {
      money: 5_000_000,
      loan: { balance: 12_000_000, installment: 600_000, delaysLeft: 2 },
    };
    const migrated = parseState(v14, NOW);
    expect(migrated.loans).toEqual([{ id: "family", type: "family", principal: 12_000_000, balance: 12_000_000, installment: 600_000, delaysLeft: 2 }]);
  });
});
