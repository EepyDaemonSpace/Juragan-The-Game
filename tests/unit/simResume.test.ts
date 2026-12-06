import { describe, expect, it } from "vitest";
import { branchParams, type BranchState } from "@game/tycoon/economy";
import { seatsFor } from "@game/tycoon/layout";
import { RestaurantSim, type SimConfig, type SimEvent } from "@game/tycoon/sim";

const b: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 3 }, chefs: 1, waiters: 1 };

function config(branch: BranchState = b): SimConfig {
  return {
    seats: seatsFor(branch),
    stoves: [{ x: 2.2, y: 1.6 }],
    params: branchParams(branch, { es_teh: 1 }, "kemang"),
    dishes: ["es_teh"],
    dishPrices: { es_teh: 4_000 },
    branch: "kemang",
  };
}

function seeded(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return x / 2147483647;
  };
}

function guests(sim: RestaurantSim): number {
  return [...sim.agents.values()].filter((a) => a.kind === "guest").length;
}

describe("restaurant across a reload", () => {
  it("a restored sim has the same guests, orders and seats as the one it was taken from", () => {
    const before = new RestaurantSim(config(), seeded(7));
    for (let t = 0; t < 40; t += 0.1) before.update(0.1);
    const snap = JSON.parse(JSON.stringify(before.snapshot()));

    const after = new RestaurantSim(config(), seeded(99));
    expect(after.restore(snap)).toBe(true);
    expect(guests(after)).toBe(guests(before));
    expect(after.queuedOrders()).toBe(before.queuedOrders());
    expect(after.freeSeats().map((s) => s.id)).toEqual(before.freeSeats().map((s) => s.id));
    expect([...after.agents.values()].filter((a) => a.kind === "chef")).toHaveLength(1);
  });

  it("the restored restaurant keeps serving: missed time is played and pays", () => {
    const before = new RestaurantSim(config(), seeded(7));
    for (let t = 0; t < 20; t += 0.1) before.update(0.1);
    const after = new RestaurantSim(config(), seeded(7));
    after.restore(before.snapshot());
    const events: SimEvent[] = after.fastForward(60);
    expect(events.some((e) => e.type === "paid")).toBe(true);
  });

  it("refuses a snapshot from a different layout and changes nothing", () => {
    const before = new RestaurantSim(config(), seeded(7));
    for (let t = 0; t < 40; t += 0.1) before.update(0.1);
    const small: BranchState = { ...b, facilities: { kitchen: 1, dining: 0 } };
    const other = new RestaurantSim(config(small), seeded(1));
    const agents = other.agents.size;
    expect(guests(before)).toBeGreaterThan(0);
    expect(other.restore(before.snapshot())).toBe(false);
    expect(other.agents.size).toBe(agents);
  });
});
