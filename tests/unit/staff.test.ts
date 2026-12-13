import { describe, expect, it } from "vitest";
import { STAFF_CONFIG, type StaffMember } from "@game/tycoon/data";
import { branchParams, hireCost } from "@game/tycoon/economy";
import { COSTS, dailyCosts } from "@game/tycoon/ledger";
import { parseState } from "@game/tycoon/save";
import { dismiss, hire, initialState, sell, staffPool, type GameState } from "@game/tycoon/state";
import { advanceSystems, SYSTEM_TICK_SEC } from "@game/tycoon/systems";
import { candidatePool, crewSpeed, gainXp, isTired, rosterOf, staminaMax, tickStamina, withRoster } from "@game/tycoon/staff";

/** A branch's roster, spelled out. */
function member(over: Partial<StaffMember> = {}): StaffMember {
  return {
    id: "m1",
    name: "Budi Santoso",
    role: "chef",
    stats: { speed: 3, skill: 3, stamina: 3 },
    level: 1,
    experience: 0,
    trait: "none",
    baseWage: STAFF_CONFIG.baseWage.chef,
    stamina: 3,
    morale: 70,
    hiredDay: 1,
    shift: "penuh",
    ...over,
  };
}

function rich(): GameState {
  const s = initialState(0);
  return { ...s, money: 100_000_000 };
}

function ok(r: ReturnType<typeof hire>): GameState {
  if (!r.ok) throw new Error(`action failed: ${r.reason}`);
  return r.state;
}

describe("hiring pool (§6.2)", () => {
  it("offers three candidates per role and the same three for the same day", () => {
    const a = candidatePool("seed", "kemang", 4, "chef", new Set());
    const b = candidatePool("seed", "kemang", 4, "chef", new Set());
    expect(a).toHaveLength(STAFF_CONFIG.candidatePoolSize);
    expect(b).toEqual(a);
    expect(new Set(a.map((c) => c.id)).size).toBe(a.length);
  });

  it("refreshes every in-game day", () => {
    const d4 = candidatePool("seed", "kemang", 4, "chef", new Set()).map((c) => c.id);
    const d5 = candidatePool("seed", "kemang", 5, "chef", new Set()).map((c) => c.id);
    expect(d5.some((id) => d4.includes(id))).toBe(false);
  });

  it("leaves out candidates already hired", () => {
    const [first] = candidatePool("seed", "kemang", 4, "waiter", new Set());
    const pool = candidatePool("seed", "kemang", 4, "waiter", new Set([first?.id ?? ""]));
    expect(pool.map((c) => c.id)).not.toContain(first?.id);
    expect(pool).toHaveLength(STAFF_CONFIG.candidatePoolSize - 1);
  });

  it("asks a higher wage for better candidates", () => {
    const pool = candidatePool("seed", "kemang", 9, "chef", new Set()).sort((a, b) => a.quality - b.quality);
    const [low, high] = [pool[0], pool[pool.length - 1]];
    if (low && high && low.quality < high.quality) expect(high.wageExpectation).toBeGreaterThan(low.wageExpectation);
    for (const c of pool) expect(c.stats.speed + c.stats.skill + c.stats.stamina).toBeGreaterThanOrEqual(3);
  });

  it("only draws traits whose effect is live", () => {
    for (let day = 1; day <= 40; day++)
      for (const c of candidatePool("seed", "kemang", day, "chef", new Set())) expect(STAFF_CONFIG.liveTraits).toContain(c.trait);
  });
});

describe("roster and counters", () => {
  it("turns an old branch's counters into staff with the same wages", () => {
    const b = { lots: 1, facilities: { kitchen: 2 }, chefs: 2, waiters: 3 };
    const roster = rosterOf(b);
    expect(roster.filter((m) => m.role === "chef")).toHaveLength(2);
    expect(roster.filter((m) => m.role === "waiter")).toHaveLength(3);
    const wages = roster.reduce((sum, m) => sum + m.baseWage, 0);
    expect(wages).toBe(2 * COSTS.wagePerDay.chef + 3 * COSTS.wagePerDay.waiter);
    expect(dailyCosts(b, "kemang").wages).toBe(dailyCosts({ ...b, staff: roster }, "kemang").wages);
  });

  it("keeps an old branch's speed exactly where it was", () => {
    const b = { lots: 1, facilities: { kitchen: 2, dining: 2 }, chefs: 2, waiters: 1 };
    const s = initialState(0);
    const before = branchParams(b, s.menu, "kemang");
    const after = branchParams({ ...b, ...withRoster(b, rosterOf(b)) }, s.menu, "kemang");
    expect(after.cookSpeed).toBe(before.cookSpeed);
    expect(after.staffSpeed).toBe(before.staffSpeed);
  });

  it("keeps the counters equal to the people", () => {
    const b = withRoster({ lots: 1, facilities: {}, chefs: 0, waiters: 0 }, [member(), member({ id: "m2", role: "waiter" }), member({ id: "m3", role: "cleaner" })]);
    expect(b.chefs).toBe(1);
    expect(b.waiters).toBe(1);
  });
});

describe("hire and dismiss", () => {
  it("hires the chosen candidate and charges the hire fee", () => {
    const s = rich();
    const pick = staffPool(s, "kemang", "waiter")[1];
    expect(pick).toBeDefined();
    const next = ok(hire(s, "kemang", "waiter", pick?.id));
    const b = next.branches.kemang;
    expect(b?.waiters).toBe(1);
    expect(b?.staff?.some((m) => m.id === pick?.id && m.baseWage === pick?.wageExpectation)).toBe(true);
    expect(s.money - next.money).toBe(hireCost("waiter", 0, "kemang"));
  });

  it("takes the hired candidate out of today's pool", () => {
    const s = rich();
    const pick = staffPool(s, "kemang", "waiter")[0];
    const next = ok(hire(s, "kemang", "waiter", pick?.id));
    expect(staffPool(next, "kemang", "waiter").map((c) => c.id)).not.toContain(pick?.id);
  });

  it("hires the first candidate when none is named", () => {
    const s = rich();
    const next = ok(hire(s, "kemang", "waiter"));
    expect(next.branches.kemang?.staff?.some((m) => m.id === staffPool(s, "kemang", "waiter")[0]?.id)).toBe(true);
  });

  it("dismisses the named person, or the weakest, and keeps the last of a role", () => {
    let s = rich();
    s = ok(hire(s, "kemang", "waiter"));
    s = ok(hire(s, "kemang", "waiter"));
    const waiters = (s.branches.kemang?.staff ?? []).filter((m) => m.role === "waiter");
    const strong = { ...waiters[0], level: 5 } as StaffMember;
    const withStrong = { ...s, branches: { ...s.branches, kemang: withRoster(s.branches.kemang ?? { lots: 1, facilities: {}, chefs: 0, waiters: 0 }, (s.branches.kemang?.staff ?? []).map((m) => (m.id === strong.id ? strong : m))) } };
    const weak = waiters[1];
    const after = ok(dismiss(withStrong, "kemang", "waiter"));
    expect(after.branches.kemang?.staff?.some((m) => m.id === weak?.id)).toBe(false);
    expect(after.branches.kemang?.staff?.some((m) => m.id === strong.id)).toBe(true);
    const named = ok(dismiss(withStrong, "kemang", "waiter", strong.id));
    expect(named.branches.kemang?.staff?.some((m) => m.id === strong.id)).toBe(false);
    expect(dismiss(named, "kemang", "waiter").ok).toBe(false);
  });
});

describe("stamina, traits and speed", () => {
  it("drains one point per 30 s of full work and rests twice as fast", () => {
    const worked = tickStamina(member(), 1, 30, 0);
    expect(worked.stamina).toBeCloseTo(2, 6);
    const rested = tickStamina(member({ stamina: 0 }), 0, 15, 0);
    expect(rested.stamina).toBeCloseTo(1, 6);
  });

  it("tires a stat-3 chef after 90 s at full load, never below zero or above the cap", () => {
    let m = member();
    for (let t = 0; t < 85; t += 5) m = tickStamina(m, 1, 5, 0);
    expect(isTired(m)).toBe(false);
    for (let t = 0; t < 10; t += 5) m = tickStamina(m, 1, 5, 0);
    expect(isTired(m)).toBe(true);
    expect(m.stamina).toBe(0);
    expect(tickStamina(member(), 0, 600, 0).stamina).toBe(staminaMax(member()));
  });

  it("lets a tired person slip back to work only after resting", () => {
    expect(crewSpeed(member({ stamina: 0 }))).toBeCloseTo(crewSpeed(member()) * STAFF_CONFIG.tiredSpeedMult, 6);
  });

  it("gives Kuat 50% more stamina and a staff room faster rest", () => {
    expect(staminaMax(member({ trait: "kuat" }))).toBeCloseTo(4.5, 6);
    const plain = tickStamina(member({ stamina: 0 }), 0, 15, 0).stamina;
    const withRoom = tickStamina(member({ stamina: 0 }), 0, 15, 2).stamina;
    expect(withRoom).toBeCloseTo(plain * (1 + 2 * STAFF_CONFIG.staffRoomRecovery), 6);
  });

  it("gives Cekatan +15% speed and centres speed 3 at 1.0", () => {
    expect(crewSpeed(member())).toBe(1);
    expect(crewSpeed(member({ trait: "cekatan" }))).toBeCloseTo(1.15, 6);
    expect(crewSpeed(member({ stats: { speed: 5, skill: 3, stamina: 3 } }))).toBeGreaterThan(crewSpeed(member({ stats: { speed: 1, skill: 3, stamina: 3 } })));
  });

  it("makes a tired kitchen cook slower in the estimate the sim reads", () => {
    const base = { lots: 1, facilities: { kitchen: 2, dining: 2 }, chefs: 0, waiters: 1 };
    const fresh = withRoster(base, [member({ id: "a" }), member({ id: "b" }), member({ id: "w", role: "waiter" })]);
    const tired = withRoster(base, [member({ id: "a", stamina: 0 }), member({ id: "b", stamina: 0 }), member({ id: "w", role: "waiter" })]);
    const menu = initialState(0).menu;
    expect(branchParams(tired, menu, "kemang").cookSpeed).toBeLessThan(branchParams(fresh, menu, "kemang").cookSpeed);
  });
});

describe("experience", () => {
  it("levels up on enough XP: one stat +1 and the wage +8%", () => {
    const m = member({ experience: STAFF_CONFIG.xpPerLevel(1) - 1 });
    const up = gainXp(m, 1);
    expect(up.level).toBe(2);
    const total = (x: StaffMember): number => x.stats.speed + x.stats.skill + x.stats.stamina;
    expect(total(up)).toBe(total(m) + 1);
    expect(up.baseWage).toBe(Math.round(m.baseWage * STAFF_CONFIG.wageMultPerLevel));
  });

  it("is the same every time and stops at the top level", () => {
    const m = member({ experience: STAFF_CONFIG.xpPerLevel(1) - 1 });
    expect(gainXp(m, 1)).toEqual(gainXp(m, 1));
    const top = member({ level: STAFF_CONFIG.maxLevel, experience: 0 });
    expect(gainXp(top, 100_000).level).toBe(STAFF_CONFIG.maxLevel);
  });
});

describe("experience from service", () => {
  it("gives every chef and waiter XP for each guest served, and nobody for a background sale", () => {
    const s = withRosterState([member({ id: "c" }), member({ id: "w", role: "waiter" }), member({ id: "k", role: "cleaner" })]);
    const served = sell(s, "kemang", 10_000, 0, 5).branches.kemang?.staff ?? [];
    expect(served.find((m) => m.id === "c")?.experience).toBe(5 * STAFF_CONFIG.xpPerGuest);
    expect(served.find((m) => m.id === "w")?.experience).toBe(5 * STAFF_CONFIG.xpPerGuest);
    expect(served.find((m) => m.id === "k")?.experience).toBe(0);
    expect(sell(s, "kemang", 10_000, 0, 0).branches.kemang?.staff).toEqual(s.branches.kemang?.staff);
  });
});

describe("the systems tick", () => {
  const live = { branch: "kemang" as const, load: 1 };
  function withCrew(): GameState {
    const s = initialState(0);
    const b = s.branches.kemang;
    if (!b) throw new Error("no branch");
    return { ...s, branches: { ...s.branches, kemang: withRoster(b, [member({ id: "c1" }), member({ id: "c2", stats: { speed: 3, skill: 3, stamina: 5 } })]) } };
  }

  it("tires a kitchen-bound shift's chefs with no staff room", () => {
    let s = withCrew();
    for (let t = 0; t < 600; t += SYSTEM_TICK_SEC) s = advanceSystems(s, 1_000 + t, Math.random, live).state;
    expect((s.branches.kemang?.staff ?? []).some(isTired)).toBe(true);
  });

  it("lets a quiet kitchen recover", () => {
    let s = withCrew();
    for (let t = 0; t < 600; t += SYSTEM_TICK_SEC) s = advanceSystems(s, 1_000 + t, Math.random, live).state;
    for (let t = 0; t < 600; t += SYSTEM_TICK_SEC) s = advanceSystems(s, 100_000 + t, Math.random, { branch: "kemang", load: 0 }).state;
    expect((s.branches.kemang?.staff ?? []).some(isTired)).toBe(false);
  });

  it("gives an old branch its people on the first tick, with its capacity unchanged", () => {
    const s0 = initialState(0);
    const b0 = s0.branches.kemang;
    const r = advanceSystems(s0, 1_000, Math.random, { branch: "kemang", load: 0 }).state.branches.kemang;
    expect(r?.staff).toBeDefined();
    expect(r?.chefs).toBe(b0?.chefs);
    expect(r?.waiters).toBe(b0?.waiters);
  });
});

describe("saving", () => {
  it("round-trips every field of every person", () => {
    const s = withRosterState([member({ id: "x", trait: "kuat", level: 4, experience: 12, stamina: 1.5, morale: 55, hiredDay: 3, shift: "pagi", baseWage: 90_000 }), member({ id: "y", role: "waiter" })]);
    const back = parseState(JSON.parse(JSON.stringify(s)), 1_000);
    expect(back?.branches.kemang?.staff).toEqual(s.branches.kemang?.staff);
    expect(back?.branches.kemang?.chefs).toBe(1);
    expect(back?.branches.kemang?.waiters).toBe(1);
  });

  it("converts a save with only counters into people with the same wages", () => {
    const raw = JSON.parse(JSON.stringify(initialState(0)));
    raw.branches.kemang = { lots: 1, facilities: { kitchen: 2, dining: 2 }, chefs: 2, waiters: 3 };
    const b = parseState(raw, 1_000)?.branches.kemang;
    expect(b?.staff).toHaveLength(5);
    expect(dailyCosts(b ?? raw.branches.kemang, "kemang").wages).toBe(Math.round(2 * COSTS.wagePerDay.chef + 3 * COSTS.wagePerDay.waiter));
  });

  it("drops one broken person alone and never lets capacity fall below the old counters", () => {
    const raw = JSON.parse(JSON.stringify(withRosterState([member({ id: "ok" }), member({ id: "bad" })])));
    raw.branches.kemang.staff[1] = { id: "bad", role: "chef", stats: "oops" };
    raw.branches.kemang.chefs = 2;
    const b = parseState(raw, 1_000)?.branches.kemang;
    expect(b?.staff?.some((m) => m.id === "ok")).toBe(true);
    expect(b?.staff?.some((m) => m.id === "bad")).toBe(false);
    expect(b?.chefs).toBe(2);
  });
});

function withRosterState(staff: StaffMember[]): GameState {
  const s = initialState(0);
  const b = s.branches.kemang;
  if (!b) throw new Error("no branch");
  return { ...s, branches: { ...s.branches, kemang: withRoster(b, staff) } };
}
