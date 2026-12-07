import { describe, expect, it } from "vitest";
import type { BranchState } from "@game/tycoon/economy";
import {
  MISSIONS,
  allDoneBonus,
  claimMission,
  generateMissionDay,
  missionPoints,
  missionKind,
  recordPlay,
  rerollMission,
  rollMissionDay,
  type Mission,
  type MissionDay,
} from "@game/tycoon/missions";
import { parseState } from "@game/tycoon/save";
import { eraCash } from "@game/tycoon/progression";
import { earn, initialState, type GameState } from "@game/tycoon/state";

const TODAY = "2026-12-06";
const TOMORROW = "2026-12-07";
const running: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 4 }, chefs: 2, waiters: 2 };

function game(): GameState {
  return { ...initialState(1_000), money: 50_000, branches: { kemang: running } };
}

function withDay(missions: readonly Mission[], extra: Partial<MissionDay> = {}): GameState {
  return { ...game(), missions: { date: TODAY, missions, rerolled: false, bonusPaid: false, ...extra } };
}

const serve = (over: Partial<Mission> = {}): Mission => ({ metric: "serve", tier: "mudah", target: 10, progress: 0, reward: 5_000, claimed: false, ...over });
const sell = (over: Partial<Mission> = {}): Mission => ({ metric: "sell", tier: "sedang", target: 4, progress: 0, reward: 8_000, dish: "es_teh", claimed: false, ...over });

describe("daily set", () => {
  it("the same player and date always give the same set", () => {
    expect(generateMissionDay(game(), TODAY, "p1", null)).toEqual(generateMissionDay(game(), TODAY, "p1", null));
  });

  it("has 5 different templates, 2 Mudah 2 Sedang 1 Sulit, at least 3 kinds, and reachable targets", () => {
    const day = generateMissionDay(game(), TODAY, "p1", null);
    const metrics = day.missions.map((m) => m.metric);
    expect(new Set(metrics).size).toBe(5);
    expect(day.missions.map((m) => m.tier)).toEqual(["mudah", "mudah", "sedang", "sedang", "sulit"]);
    expect(new Set(metrics.map(missionKind)).size).toBeGreaterThanOrEqual(MISSIONS.minKinds);
    for (const m of day.missions) {
      expect(m.target).toBeGreaterThan(0);
      expect(m.reward).toBe(Math.round(eraCash(1) * MISSIONS.moneyMult[m.tier]));
      expect(m.progress).toBe(0);
    }
  });

  it("the day after uses every template that rested yesterday before repeating one", () => {
    const today = generateMissionDay(game(), TODAY, "p1", null);
    const tomorrow = generateMissionDay(game(), TOMORROW, "p1", today);
    const yesterday = today.missions.map((m) => m.metric);
    const rested = ["serve", "rush", "earn", "sell", "tips", "tipMoney", "upgrade", "cook"].filter((m) => !yesterday.includes(m as Mission["metric"]));
    for (const m of rested) expect(tomorrow.missions.map((x) => x.metric)).toContain(m);
  });

  it("a harder tier asks for more and pays more", () => {
    const day = generateMissionDay(game(), TODAY, "p1", null);
    const easy = day.missions.find((m) => m.tier === "mudah");
    const hard = day.missions.find((m) => m.tier === "sulit");
    expect(hard?.reward).toBeGreaterThan(easy?.reward ?? Infinity);
  });
});

describe("day rollover", () => {
  it("keeps the set all day and replaces an unfinished one at midnight with no penalty", () => {
    const morning = new Date(2026, 11, 6, 9).getTime();
    const g = rollMissionDay(game(), morning);
    expect(rollMissionDay(g, new Date(2026, 11, 6, 23).getTime())).toBe(g);
    const next = rollMissionDay(g, new Date(2026, 11, 7, 0, 1).getTime());
    expect(next.missions?.date).toBe(TOMORROW);
    expect(next.money).toBe(g.money);
  });
});

describe("progress", () => {
  it("counts play toward matching missions, capped at the stored target", () => {
    const g = recordPlay(withDay([serve()]), { serve: 25 });
    expect(g.missions?.missions[0]?.progress).toBe(10);
  });

  it("only counts sales of the mission's dish", () => {
    let g = recordPlay(withDay([sell()]), { sell: 1, dish: "nasi_goreng" });
    expect(g.missions?.missions[0]?.progress).toBe(0);
    g = recordPlay(g, { sell: 1, dish: "es_teh" });
    expect(g.missions?.missions[0]?.progress).toBe(1);
  });

  it("money earned without tracking (offline income, rewards) never counts", () => {
    const g = earn(withDay([serve(), { ...serve(), metric: "earn", target: 1_000 }]), 5_000, 3);
    expect(g.missions?.missions.every((m) => m.progress === 0)).toBe(true);
  });

  it("returns the same state when nothing changes", () => {
    const g = withDay([serve({ claimed: true, progress: 10 })]);
    expect(recordPlay(g, { serve: 3 })).toBe(g);
  });
});

describe("claiming", () => {
  it("pays a finished mission once, also after a save and load", () => {
    const g = withDay([serve({ progress: 10 }), sell()]);
    const r = claimMission(g, "serve");
    expect(r.ok && r.state.money).toBe(g.money + 5_000);
    if (!r.ok) return;
    const reloaded = parseState(JSON.parse(JSON.stringify(r.state)), 2_000);
    expect(claimMission(reloaded, "serve")).toMatchObject({ ok: false, reason: "claimed" });
  });

  it("a mission finished then reloaded before claiming still pays exactly once", () => {
    const done = recordPlay(withDay([serve(), sell()]), { serve: 10 });
    const reloaded = parseState(JSON.parse(JSON.stringify(done)), 2_000);
    const r = claimMission(reloaded, "serve");
    expect(r.ok).toBe(true);
    if (r.ok) expect(claimMission(r.state, "serve").ok).toBe(false);
  });

  it("refuses an unfinished mission", () => {
    expect(claimMission(withDay([serve({ progress: 9 })]), "serve")).toMatchObject({ ok: false, reason: "notDone" });
  });

  it("the last claim of the day adds the all-done bonus, once", () => {
    const g = withDay([serve({ progress: 10, claimed: true }), sell({ progress: 4 })]);
    const r = claimMission(g, "sell");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.money).toBe(g.money + 8_000 + allDoneBonus(g.missions as MissionDay));
    expect(r.state.missions?.bonusPaid).toBe(true);
  });
});

describe("reroll", () => {
  it("swaps one unclaimed mission for a new template at the same tier, once a day", () => {
    const g = rollMissionDay(game(), new Date(2026, 11, 6, 9).getTime());
    const first = g.missions?.missions[4] as Mission;
    const r = rerollMission(g, first.metric);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const swapped = r.state.missions?.missions[4] as Mission;
    expect(swapped.tier).toBe(first.tier);
    expect(g.missions?.missions.map((m) => m.metric)).not.toContain(swapped.metric);
    expect(rerollMission(r.state, swapped.metric)).toMatchObject({ ok: false, reason: "rerollUsed" });
  });
});

describe("mission scope (A2-009)", () => {
  it("guest-based missions belong to the branch on screen; money and growth are chain-wide", () => {
    const g = rollMissionDay({ ...game(), activeBranch: "kemang" }, new Date(2026, 11, 6, 9).getTime());
    for (const m of g.missions?.missions ?? []) {
      if (["serve", "rush", "vip", "sell", "tips", "tipMoney"].includes(m.metric)) expect(m.branch).toBe("kemang");
      else expect(m.branch).toBeUndefined();
    }
  });

  it("a branch mission only counts play in its own branch", () => {
    const g = withDay([serve({ branch: "kemang" })]);
    expect(recordPlay(g, { serve: 3, branch: "monas" }).missions?.missions[0]?.progress).toBe(0);
    expect(recordPlay(g, { serve: 3, branch: "kemang" }).missions?.missions[0]?.progress).toBe(3);
  });

  it("an old mission without a branch still counts play anywhere", () => {
    expect(recordPlay(withDay([serve()]), { serve: 2, branch: "monas" }).missions?.missions[0]?.progress).toBe(2);
  });
});

describe("mission points (GDD §8.2, §8.3)", () => {
  it("a claimed mission adds Juragan points by tier", () => {
    const r = claimMission(withDay([serve({ progress: 10 }), sell()]), "serve");
    expect(r.ok && r.state.juraganPoints).toBe(missionPoints("mudah"));
    expect(missionPoints("sedang")).toBe(30);
  });
});

describe("mission cash (GDD §7.7, §8.3)", () => {
  it("pays a fixed band for the era and tier, the same however much the warung earns", () => {
    const poor = generateMissionDay(game(), TODAY, "p1", null);
    const rich = generateMissionDay({ ...game(), menu: { es_teh: 20, nasi_goreng: 20 } }, TODAY, "p1", null);
    expect(rich.missions.map((m) => m.reward)).toEqual(poor.missions.map((m) => m.reward));
  });
});
