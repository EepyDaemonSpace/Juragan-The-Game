import { describe, expect, it } from "vitest";
import { advanceClock } from "@game/tycoon/calendar";
import { DisasterType } from "@game/tycoon/disasters";
import { branchParams, type BranchState } from "@game/tycoon/economy";
import { seatsFor, stovesFor } from "@game/tycoon/layout";
import { RestaurantSim } from "@game/tycoon/sim";
import { SYSTEM_TICK_SEC, advanceSystems } from "@game/tycoon/systems";
import { earn, initialState, recordReviews, type GameState } from "@game/tycoon/state";

/** Deterministic LCG so the soak is the same every run. */
function lcg(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return x / 4_294_967_296;
  };
}

// one chef behind a full dining room: the kitchen runs hot, so fatigue and burnout get exercised
const busy: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 6 }, chefs: 1, waiters: 3 };

describe("30-minute soak (GDD §13 T0 exit)", () => {
  it("runs sim, systems and clock together with no repeated events and no field moving backwards", () => {
    const rand = lcg(42);
    // rush-level traffic (4x arrivals) so fatigue and burnout are exercised, not just idle ticks
    let g: GameState = { ...initialState(0), branches: { kemang: busy }, activeBranch: "kemang" };
    const sim = new RestaurantSim(
      { seats: seatsFor(busy), stoves: stovesFor(busy), params: branchParams(busy, g.menu, "kemang", 1, { arrivals: 4, cookSpeed: 1 }), dishes: ["es_teh"], dishPrices: { es_teh: 4_000 }, branch: "kemang" },
      rand,
    );

    const dt = 0.1;
    let now = 0;
    let systemsTimer = 0;
    let chefSec = 0;
    let busySec = 0;
    let burnouts = 0;
    let maxAgents = 0;
    for (let t = 0; t < 30 * 60; t += dt) {
      const before = g;
      const events = sim.update(dt);
      now += sim.advancedSec * 1000;
      g = { ...g, worldMinutes: advanceClock(g.worldMinutes, sim.advancedSec) };

      let paid = 0;
      let guests = 0;
      const reviews: number[] = [];
      for (const e of events) {
        if (e.type === "paid") {
          paid += e.amount;
          guests += 1;
          if (e.review) reviews.push(e.review);
        } else if (e.type === "walkout") reviews.push(1);
      }
      if (paid > 0) g = earn(g, paid, guests);
      if (reviews.length > 0) g = recordReviews(g, "kemang", reviews);

      for (const a of sim.agents.values()) {
        if (a.kind !== "chef") continue;
        chefSec += sim.advancedSec;
        if (a.cooking) busySec += sim.advancedSec;
      }
      systemsTimer += sim.advancedSec;
      if (systemsTimer >= SYSTEM_TICK_SEC) {
        systemsTimer = 0;
        const active = g.activeDisasters.filter((e) => e.endsAt > now).map((e) => e.type);
        const r = advanceSystems(g, now, rand, { branch: "kemang", load: chefSec > 0 ? busySec / chefSec : 0 });
        chefSec = busySec = 0;
        // an event never starts while one of the same kind is still running
        for (const e of r.started) expect(active).not.toContain(e.type);
        burnouts += r.started.filter((e) => e.type === DisasterType.STAFF_BURNOUT).length;
        g = r.state;
      }

      // nothing moves backwards
      expect(g.money).toBeGreaterThanOrEqual(before.money);
      expect(g.customersServed).toBeGreaterThanOrEqual(before.customersServed);
      expect(g.worldMinutes).toBeGreaterThanOrEqual(before.worldMinutes);
      const fatigue = g.kitchenFatigue.kemang ?? 0;
      expect(fatigue).toBeGreaterThanOrEqual(0);
      expect(fatigue).toBeLessThanOrEqual(100);
      expect(g.activeDisasters.filter((e) => e.type === DisasterType.STAFF_BURNOUT).length).toBeLessThanOrEqual(1);
      maxAgents = Math.max(maxAgents, sim.agents.size);
    }

    expect(g.customersServed).toBeGreaterThan(0);
    expect(burnouts).toBeGreaterThan(0); // the busy kitchen really was exercised
    expect(maxAgents).toBeLessThan(60); // agents are cleaned up, not leaked
  });
});
