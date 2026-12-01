/**
 * Multi-city rules as they will work once every city is released. The live
 * game ships Bandung, Yogyakarta, Surabaya and Bali as "coming soon"; here
 * every city counts as released, so unlocking, travel and save migration
 * stay tested for launch day.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@game/tycoon/data", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@game/tycoon/data")>();
  return { ...mod, cityReleased: () => true };
});

const { branchCount, cityUnlocked, initialState, isVisiting, openBranch, switchBranch } = await import("@game/tycoon/state");
const { parseState } = await import("@game/tycoon/save");
const { GOALS, nextGoal } = await import("@game/tycoon/goals");

type State = ReturnType<typeof initialState>;

function rich(s: State): State {
  return { ...s, money: 1e15 };
}

function mustOk(r: ReturnType<typeof openBranch>): State {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

describe("once cities are released", () => {
  it("locks a city until 2 branches run in the city before it", () => {
    let s = rich(initialState(0));
    const locked = openBranch(s, "dago");
    expect(locked.ok).toBe(false);
    if (!locked.ok) {
      expect(locked.reason).toBe("cityLocked");
      expect(locked.city).toBe("jakarta");
    }
    expect(cityUnlocked(s, "bandung")).toBe(false);
    s = mustOk(openBranch(s, "monas"));
    expect(cityUnlocked(s, "bandung")).toBe(true);
    s = mustOk(openBranch(s, "dago"));
    expect(branchCount(s, "bandung")).toBe(1);
    expect(openBranch(s, "malioboro").ok).toBe(false);
  });

  it("can travel anywhere, even a locked city, without owning a branch", () => {
    const r = switchBranch(initialState(0), "uluwatu");
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.activeBranch).toBe("uluwatu");
    expect(isVisiting(r.state)).toBe(true);
  });

  it("keeps a visited location in another city in a save", () => {
    expect(parseState({ activeBranch: "uluwatu", branches: { kemang: { lots: 1 } } }, 0).activeBranch).toBe("uluwatu");
  });

  it("moves old one-branch-per-city saves onto each city's first location", () => {
    const s = parseState({ activeBranch: "bandung", branches: { jakarta: { lots: 2, chefs: 1 }, bandung: { lots: 1 } } }, 0);
    expect(s.branches.dago?.lots).toBe(1);
    expect(s.activeBranch).toBe("dago");
  });

  it("city goals come back into the guided path", () => {
    const s = { ...initialState(0), claimedGoals: GOALS.filter((g) => !g.needs).map((g) => g.id) };
    expect(nextGoal(s)?.id).toBe("city_bandung");
  });
});
