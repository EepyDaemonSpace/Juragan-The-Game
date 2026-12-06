import { describe, expect, it } from "vitest";
import { branchParams, type BranchState } from "@game/tycoon/economy";
import { seatsFor, stovesFor } from "@game/tycoon/layout";
import { GUESTS } from "@game/tycoon/rating";
import {
  RUSH_CHALLENGE,
  applyChallengeResult,
  challengeResult,
  challengeTraffic,
  countChallenge,
  endChallenge,
  expectedRushServed,
  offerRushChallenge,
  payStake,
  startChallenge,
  tickChallenge,
  type ChallengeTier,
  type OfferInput,
  type RushChallenge,
} from "@game/tycoon/rushChallenge";
import { RestaurantSim } from "@game/tycoon/sim";
import { initialState } from "@game/tycoon/state";

const balanced: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 4 }, chefs: 2, waiters: 2 };
const menu = { es_teh: 3, nasi_goreng: 3 };
const INCOME = 274_000;

function input(over: Partial<OfferInput> = {}): OfferInput {
  return { rushId: "malam_minggu", branch: "kemang", state: balanced, menu, bonus: 1, rushMult: 1.75, rushSec: 40, incomePerMin: INCOME, ...over };
}

const offer = (over: Partial<OfferInput> = {}): RushChallenge => offerRushChallenge(input(over));

describe("the offer", () => {
  it("has the three tiers with the §10.7 reward multipliers, a stake only on Sulit", () => {
    const c = offer();
    const base = RUSH_CHALLENGE.rewardMinutes * INCOME;
    expect(c.offers.map((o) => o.tier)).toEqual(["mudah", "sedang", "sulit"]);
    expect(c.offers.map((o) => o.reward)).toEqual([base, Math.round(base * 1.75), base * 3]);
    expect(c.offers.map((o) => o.stake)).toEqual([0, 0, base * 0.5]);
    expect(c.offers.map((o) => o.failReviews)).toEqual([0, 1, 2]);
  });

  it("asks more of harder tiers and allows fewer walk-outs", () => {
    const [m, s, h] = offer().offers;
    expect(s?.target).toBeGreaterThanOrEqual(m?.target ?? 0);
    expect(h?.target).toBeGreaterThan(m?.target ?? 0);
    for (const o of offer().offers) expect(o.walkoutsAllowed).toBe(Math.floor(o.target * RUSH_CHALLENGE.walkoutShare[o.tier]));
  });

  it("never asks for fewer than the minimum, even from a tiny warung", () => {
    const tiny: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 1 }, chefs: 1, waiters: 1 };
    for (const o of offer({ state: tiny, rushSec: 35 }).offers) expect(o.target).toBeGreaterThanOrEqual(RUSH_CHALLENGE.minTarget);
  });

  it("names the stage that overflows: seats in a warung with plenty of cooks and few tables", () => {
    const fewSeats: BranchState = { lots: 1, facilities: { kitchen: 4, dining: 1, tools: 3 }, chefs: 4, waiters: 4 };
    expect(offer({ state: fewSeats }).bottleneck).toBe("seating");
  });

  it("expects the normal rate until rush guests have had time to eat and pay", () => {
    expect(expectedRushServed(6, 12, 40, 25)).toBeCloseTo((6 * 25 + 12 * 15) / 60);
    expect(expectedRushServed(6, 12, 20, 25)).toBeCloseTo((6 * 20) / 60);
  });
});

describe("playing it", () => {
  it("unanswered for the decide time, it runs relaxed: Mudah, observe mode", () => {
    const c = tickChallenge(offer(), RUSH_CHALLENGE.decideSec + 0.1);
    expect(c).toMatchObject({ status: "active", tier: "mudah", observe: true });
  });

  it("guests served before the pick still count, and a target already met wins at once", () => {
    const counted = countChallenge(offer(), 50, 0);
    expect(counted.status).toBe("offered");
    expect(startChallenge(counted, "sedang").status).toBe("won");
  });

  it("one walk-out too many loses at once", () => {
    let c = startChallenge(offer(), "sulit");
    const allowed = c.offers[2]?.walkoutsAllowed ?? 0;
    c = countChallenge(c, 0, allowed);
    expect(c.status).toBe("active");
    expect(countChallenge(c, 0, 1).status).toBe("lost");
  });

  it("falling short when the rush ends loses", () => {
    expect(endChallenge(startChallenge(offer(), "mudah")).status).toBe("lost");
    expect(endChallenge(offer())).toMatchObject({ status: "lost", observe: true });
  });

  it("a harder tier brings a bigger crowd while active", () => {
    expect(challengeTraffic(startChallenge(offer(), "sulit"))).toBe(1.25);
    expect(challengeTraffic(offer())).toBe(1);
    expect(challengeTraffic(null)).toBe(1);
  });
});

describe("results", () => {
  const won = (tier: ChallengeTier, observe = false): RushChallenge => countChallenge(startChallenge(offer(), tier, observe), 99, 0);
  const lost = (tier: ChallengeTier, observe = false): RushChallenge => endChallenge(startChallenge(offer(), tier, observe));

  it("a Sulit clear pays the reward and returns the stake", () => {
    const c = won("sulit");
    expect(challengeResult(c)).toEqual({ money: c.offers[2]?.reward, stakeBack: c.offers[2]?.stake, failReviews: 0 });
  });

  it("a failed Sulit keeps the stake and adds two 1★ reviews", () => {
    const c = lost("sulit");
    const g = { ...initialState(0), money: 1_000_000, branches: { kemang: { ...balanced, reviews: [5, 5] } } };
    const staked = payStake(g, c.offers[2]?.stake ?? 0);
    expect(staked.ok).toBe(true);
    if (!staked.ok) return;
    const after = applyChallengeResult(staked.state, "kemang", challengeResult(c));
    expect(after.money).toBe(1_000_000 - (c.offers[2]?.stake ?? 0));
    expect(after.branches.kemang?.reviews).toEqual([5, 5, 1, 1]);
  });

  it("observe mode pays half on a win and never costs anything on a loss", () => {
    expect(challengeResult(won("mudah", true)).money).toBe(Math.round((offer().offers[0]?.reward ?? 0) * RUSH_CHALLENGE.observeShare));
    expect(challengeResult(lost("mudah", true))).toEqual({ money: 0, stakeBack: 0, failReviews: 0 });
  });

  it("a stake the player can't cover is refused", () => {
    expect(payStake({ ...initialState(0), money: 10 }, 100)).toMatchObject({ ok: false, reason: "noMoney" });
  });
});

describe("the sim during a rush", () => {
  function run(b: BranchState, sec: number, seed: number, tier?: ChallengeTier) {
    let x = seed * 7919;
    const rand = () => {
      x = (x * 16807) % 2147483647;
      return x / 2147483647;
    };
    const sim = new RestaurantSim(
      { seats: seatsFor(b), stoves: stovesFor(b), params: branchParams(b, menu, "kemang"), dishes: ["es_teh", "nasi_goreng"], dishPrices: { es_teh: 4_000, nasi_goreng: 15_000 }, branch: "kemang" },
      rand,
    );
    let c: RushChallenge | null = null;
    let won = 0;
    let total = 0;
    let maxQueue = 0;
    let turnedAway = 0;
    for (let t = 0; t < sec; t += 0.1) {
      for (const e of sim.update(0.1)) {
        if (e.type === "turned-away") turnedAway++;
        if (!tier) continue;
        if (e.type === "rush-start" && sim.rush) {
          c = startChallenge(offerRushChallenge(input({ state: b, rushMult: sim.rush.arrivalMult, rushSec: sim.rush.endsIn })), tier);
          sim.setRushTraffic(challengeTraffic(c));
        } else if (c && e.type === "paid") c = countChallenge(c, 1, 0);
        else if (c && e.type === "walkout") c = countChallenge(c, 0, 1);
        else if (c && e.type === "rush-end") c = endChallenge(c);
        if (c && (c.status === "won" || c.status === "lost")) {
          total++;
          if (c.status === "won") won++;
          c = null;
          sim.setRushTraffic(1);
        }
      }
      maxQueue = Math.max(maxQueue, [...sim.agents.values()].filter((a) => a.guestState === "queued").length);
    }
    return { won, total, maxQueue, turnedAway };
  }

  it("a full warung makes rush guests queue at the door and turns some away, never more than the queue holds", () => {
    const tiny: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 1 }, chefs: 1, waiters: 1 };
    const r = run(tiny, 900, 3);
    expect(r.maxQueue).toBeGreaterThan(0);
    expect(r.maxQueue).toBeLessThanOrEqual(GUESTS.queueMax);
    expect(r.turnedAway).toBeGreaterThan(0);
  });

  it("is calibrated: a balanced warung clears Mudah at least 85% of the time and Sulit at most 60%", () => {
    const mudah = [1, 2].map((s) => run(balanced, 1800, s, "mudah"));
    const sulit = [1, 2].map((s) => run(balanced, 1800, s, "sulit"));
    const rate = (rs: { won: number; total: number }[]) => rs.reduce((a, r) => a + r.won, 0) / rs.reduce((a, r) => a + r.total, 0);
    expect(rate(mudah)).toBeGreaterThanOrEqual(0.85);
    expect(rate(sulit)).toBeLessThanOrEqual(0.6);
  }, 60_000);
});
