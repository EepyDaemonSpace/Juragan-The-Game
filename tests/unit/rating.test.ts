import { describe, expect, it } from "vitest";
import { branchParams, ratePerMin, type BranchState } from "@game/tycoon/economy";
import { seatsFor } from "@game/tycoon/layout";
import { GUESTS, RATING, addReviews, branchRating, guestSatisfaction, ratingFactor, reviewStars } from "@game/tycoon/rating";
import { RestaurantSim, type SimEvent } from "@game/tycoon/sim";
import { initialState, recordReviews } from "@game/tycoon/state";

describe("guest satisfaction and reviews", () => {
  it("matches the GDD example: 30 s of 40 s patience, a 2★ dish gives 87.5 and a 5★ review", () => {
    expect(guestSatisfaction(30, 40, 2)).toBeCloseTo(87.5);
    expect(reviewStars(87.5)).toBe(5);
  });

  it("waiting under half of patience costs nothing; better dishes lift satisfaction", () => {
    expect(guestSatisfaction(10, 40, 2)).toBe(100);
    expect(guestSatisfaction(35, 40, 4)).toBeGreaterThan(guestSatisfaction(35, 40, 0));
  });

  it("reviews run 1 to 5 stars", () => {
    expect(reviewStars(0)).toBe(1);
    expect(reviewStars(100)).toBe(5);
    expect(reviewStars(-20)).toBe(1);
  });
});

describe("branch rating", () => {
  it("a new branch reads as the prior, and a few reviews move it only a little", () => {
    expect(branchRating([])).toBe(RATING.prior);
    expect(branchRating([1])).toBeCloseTo((RATING.prior * RATING.priorWeight + 1) / (RATING.priorWeight + 1));
  });

  it("moves toward 5 with good service and toward 2 with many walk-outs", () => {
    expect(branchRating(Array(50).fill(5))).toBeGreaterThan(4.5);
    const poor = [...Array(15).fill(1), ...Array(35).fill(3)];
    expect(branchRating(poor)).toBeLessThan(2.7);
  });

  it("keeps only the newest reviews", () => {
    const r = addReviews(Array(RATING.window).fill(1), [5]);
    expect(r).toHaveLength(RATING.window);
    expect(r.at(-1)).toBe(5);
  });

  it("pulls arrivals up or down: 1★ halves them, 5★ adds half", () => {
    expect(ratingFactor(1)).toBe(0.5);
    expect(ratingFactor(3)).toBe(1);
    expect(ratingFactor(5)).toBe(1.5);
  });

  it("a well-rated branch draws more guests than a badly rated one", () => {
    const b: BranchState = { lots: 1, facilities: { kitchen: 3, dining: 6 }, chefs: 3, waiters: 3 };
    const good = branchParams({ ...b, reviews: Array(50).fill(5) }, { es_teh: 1 }, "kemang");
    const bad = branchParams({ ...b, reviews: Array(50).fill(1) }, { es_teh: 1 }, "kemang");
    expect(good.arrivalsPerMin).toBeGreaterThan(bad.arrivalsPerMin * 2);
    expect(ratePerMin({ ...b, reviews: Array(50).fill(5) }, { es_teh: 1 }, "kemang")).toBeGreaterThanOrEqual(ratePerMin({ ...b, reviews: Array(50).fill(1) }, { es_teh: 1 }, "kemang"));
  });

  it("reviews are recorded only for a branch the player owns", () => {
    const g = initialState(0);
    expect(recordReviews(g, "kemang", [5, 4]).branches.kemang?.reviews).toEqual([5, 4]);
    expect(recordReviews(g, "monas", [5])).toBe(g);
  });
});

describe("walk-outs in the sim", () => {
  // two seats, a waiter, but nobody at the stove: no order is ever cooked
  const noCook: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 1 }, chefs: 1, waiters: 1 };

  function run(sim: RestaurantSim, sec: number): SimEvent[] {
    const out: SimEvent[] = [];
    for (let t = 0; t < sec; t += 0.1) out.push(...sim.update(0.1));
    return out;
  }

  it("a guest whose wait passes their patience never pays, leaves, and frees the seat", () => {
    const sim = new RestaurantSim(
      { seats: seatsFor(noCook), stoves: [], params: branchParams(noCook, { es_teh: 1 }, "kemang"), dishes: ["es_teh"], dishPrices: { es_teh: 4_000 } },
      () => 0.5,
    );
    const events = run(sim, GUESTS.patienceSec * (1 + GUESTS.patienceSpread) + 30);
    expect(events.some((e) => e.type === "walkout")).toBe(true);
    expect(events.some((e) => e.type === "paid")).toBe(false);
    // every walk-out took its order with it: what's queued belongs to guests still seated
    const seated = [...sim.agents.values()].filter((a) => a.guestState === "waiting").length;
    expect(sim.queuedOrders()).toBe(seated);
  });

  it("a dish finished after its guest left is thrown away, never served", () => {
    // a stove but cooking slowed so far that every guest gives up first
    const slow = { ...branchParams(noCook, { es_teh: 1 }, "kemang", 1, { arrivals: 1, cookSpeed: 0.01 }) };
    const sim = new RestaurantSim({ seats: seatsFor(noCook), stoves: [{ x: 2.2, y: 1.6 }], params: slow, dishes: ["es_teh"], dishPrices: { es_teh: 4_000 } }, () => 0.5);
    const events = run(sim, 400);
    expect(events.filter((e) => e.type === "walkout").length).toBeGreaterThan(0);
    expect(events.some((e) => e.type === "paid")).toBe(false);
  });

  it("well-served guests pay and leave a review", () => {
    const b: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 1 }, chefs: 2, waiters: 2 };
    const sim = new RestaurantSim(
      { seats: seatsFor(b), stoves: [{ x: 2.2, y: 1.6 }, { x: 3.4, y: 1.6 }], params: branchParams(b, { es_teh: 1 }, "kemang"), dishes: ["es_teh"], dishPrices: { es_teh: 4_000 }, dishStars: { es_teh: 2 } },
      () => 0.5,
    );
    const paid = run(sim, 90).filter((e): e is Extract<SimEvent, { type: "paid" }> => e.type === "paid");
    expect(paid.length).toBeGreaterThan(0);
    for (const p of paid) expect(p.review).toBeGreaterThanOrEqual(4);
    // the payment is the completed customer: it names the dish sold (JUR-019)
    for (const p of paid) expect(p.dish).toBe("es_teh");
  });

  it("each payment carries the guest's satisfaction and wait for the shift report", () => {
    const b: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 1 }, chefs: 2, waiters: 2 };
    const sim = new RestaurantSim(
      { seats: seatsFor(b), stoves: [{ x: 2.2, y: 1.6 }, { x: 3.4, y: 1.6 }], params: branchParams(b, { es_teh: 1 }, "kemang"), dishes: ["es_teh"], dishPrices: { es_teh: 4_000 }, dishStars: { es_teh: 2 } },
      () => 0.5,
    );
    const paid = run(sim, 90).filter((e): e is Extract<SimEvent, { type: "paid" }> => e.type === "paid");
    expect(paid.length).toBeGreaterThan(0);
    for (const p of paid) {
      // the review is derived from the same satisfaction (§4 shift stars use the mean)
      expect(p.review).toBe(reviewStars(p.satisfaction));
      expect(p.waitSec).toBeGreaterThanOrEqual(0);
    }
  });
});
