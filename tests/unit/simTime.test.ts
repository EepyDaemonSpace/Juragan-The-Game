import { describe, expect, it } from "vitest";
import { branchParams, type BranchState } from "@game/tycoon/economy";
import { seatsFor } from "@game/tycoon/layout";
import { RestaurantSim } from "@game/tycoon/sim";

const b: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 2 }, chefs: 1, waiters: 1 };

function sim(): RestaurantSim {
  return new RestaurantSim(
    {
      seats: seatsFor(b),
      stoves: [{ x: 2.2, y: 1.6 }],
      params: branchParams(b, { es_teh: 1 }, "kemang"),
      dishes: ["es_teh"],
      dishPrices: { es_teh: 4_000 },
    },
    () => 0.5,
  );
}

describe("fixed-step simulation time", () => {
  it("a slow 1-second frame is caught up over the next frames instead of being lost", () => {
    const s = sim();
    let advanced = 0;
    s.update(1);
    advanced += s.advancedSec;
    for (let i = 0; i < 10; i++) {
      s.update(0);
      advanced += s.advancedSec;
    }
    expect(advanced).toBeCloseTo(1, 1);
  });

  it("normal 60 fps frames advance exactly the time that passed", () => {
    const s = sim();
    let advanced = 0;
    for (let i = 0; i < 600; i++) {
      s.update(1 / 60);
      advanced += s.advancedSec;
    }
    expect(advanced).toBeCloseTo(10, 1);
  });

  it("a long-hidden tab drops only the backlog past 2 seconds", () => {
    const s = sim();
    let advanced = 0;
    s.update(60);
    advanced += s.advancedSec;
    for (let i = 0; i < 20; i++) {
      s.update(0);
      advanced += s.advancedSec;
    }
    expect(advanced).toBeCloseTo(2, 1);
  });
});
