/**
 * Staff 2.0 (design/gdd/gameplay-loop.md §6.2): people with stats, a trait, stamina and
 * experience, hired from a daily pool of three. Pure functions: ids and candidates come from
 * a seeded stream, never `Math.random` (§0.1 B). The branch still carries `chefs` and
 * `waiters` as headcounts; `withRoster` is the only place that writes them, so they always
 * equal the people (shortcut: kept to avoid touching every reader, drop once S2 moves them).
 */

import { STAFF_CONFIG, type BranchId, type StaffCandidate, type StaffMember, type StaffRole, type StaffStats } from "./data";
import type { BranchState } from "./economy";
import { seeded } from "./seeded";

/** Below this many points a person is tired (stamina is clamped at 0, so this is "out of stamina"). */
const TIRED_BELOW = 0.01;
/** The stat every old counter-based worker gets: ×1.0 speed, so converting a save changes nothing. */
const LEGACY_STAT = 3;
const FIRST_NAMES = [
  "Budi", "Ari", "Dedi", "Roni", "Hendra", "Imam", "Joko", "Kris", "Luki", "Miko", "Nardi", "Oman",
  "Pandu", "Reza", "Soni", "Tito", "Umi", "Vina", "Widi", "Yuni", "Ziti", "Ani", "Bella", "Citra",
];
const LAST_NAMES = [
  "Santoso", "Sutrisno", "Wijaya", "Kusuma", "Hermawan", "Irawan", "Jatmiko", "Kuswanto",
  "Lingga", "Mahendra", "Nugroho", "Prabowo", "Rahmat", "Santosa", "Triadi", "Utama",
];

function pick<T>(rand: () => number, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)] as T;
}

function nameFrom(rand: () => number): string {
  return `${pick(rand, FIRST_NAMES)} ${pick(rand, LAST_NAMES)}`;
}

/** Stamina points a person can hold: their Stamina stat, +50% with *Kuat*. */
export function staminaMax(m: StaffMember): number {
  return m.stats.stamina * (m.trait === "kuat" ? STAFF_CONFIG.traits.kuat.staminaMult : 1);
}

export function isTired(m: StaffMember): boolean {
  return m.stamina < TIRED_BELOW;
}

/** Work speed: Speed stat 3 is ×1.0, *Cekatan* ×1.15, tired ×0.7. */
export function crewSpeed(m: StaffMember): number {
  const stat = 1 + (m.stats.speed - LEGACY_STAT) * STAFF_CONFIG.speedPerStat;
  const trait = m.trait === "cekatan" ? STAFF_CONFIG.traits.cekatan.speedMult : 1;
  return stat * trait * (isTired(m) ? STAFF_CONFIG.tiredSpeedMult : 1);
}

/**
 * Stamina after `dtSec` at a work `load` (0–1): one point per 30 s of full work drains it, and
 * the idle share of the time restores it twice as fast, +25% a staff-room level (§6.2).
 */
export function tickStamina(m: StaffMember, load: number, dtSec: number, staffRoomLevel: number): StaffMember {
  const l = Math.min(1, Math.max(0, load));
  const drain = (l * dtSec) / STAFF_CONFIG.secPerStaminaPoint;
  const rest = ((1 - l) * dtSec * STAFF_CONFIG.restRecoveryMult * (1 + STAFF_CONFIG.staffRoomRecovery * staffRoomLevel)) / STAFF_CONFIG.secPerStaminaPoint;
  const next = Math.min(staminaMax(m), Math.max(0, m.stamina - drain + rest));
  return next === m.stamina ? m : { ...m, stamina: next };
}

/** One level per `xpPerLevel`: one stat (not yet 5) +1 and the wage +8%. The stat is picked from the person, so it is the same every run. */
export function gainXp(m: StaffMember, amount: number): StaffMember {
  let cur = m;
  let exp = m.experience + amount;
  while (cur.level < STAFF_CONFIG.maxLevel && exp >= STAFF_CONFIG.xpPerLevel(cur.level)) {
    exp -= STAFF_CONFIG.xpPerLevel(cur.level);
    const open = (Object.keys(cur.stats) as (keyof StaffStats)[]).filter((k) => cur.stats[k] < 5);
    const stat = open.length > 0 ? pick(seeded(`${cur.id}:${cur.level}`), open) : undefined;
    cur = {
      ...cur,
      level: cur.level + 1,
      stats: stat ? { ...cur.stats, [stat]: cur.stats[stat] + 1 } : cur.stats,
      baseWage: Math.round(cur.baseWage * STAFF_CONFIG.wageMultPerLevel),
    };
  }
  return { ...cur, experience: cur.level >= STAFF_CONFIG.maxLevel ? 0 : exp };
}

/** The three candidates a role offers on a day. `taken` (already hired ids) leaves the pool without reshuffling it. */
export function candidatePool(seedKey: string, branch: BranchId, day: number, role: StaffRole, taken: ReadonlySet<string>): StaffCandidate[] {
  const out: StaffCandidate[] = [];
  for (let i = 0; i < STAFF_CONFIG.candidatePoolSize; i++) {
    const id = `${role}:${branch}:${day}:${i}`;
    if (taken.has(id)) continue;
    const rand = seeded(`${seedKey}:${id}`);
    const stat = (): number => 1 + Math.floor(rand() * 5);
    const stats: StaffStats = { speed: stat(), skill: stat(), stamina: stat() };
    const quality = Math.min(5, Math.max(1, Math.round((stats.speed + stats.skill + stats.stamina) / 3)));
    const trait = pick(rand, STAFF_CONFIG.liveTraits);
    const wage = Math.round(STAFF_CONFIG.baseWage[role] * (1 + (quality - 3) * STAFF_CONFIG.wagePerQuality));
    out.push({ id, name: nameFrom(rand), role, stats, trait, wageExpectation: wage, quality });
  }
  return out;
}

/**
 * An average worker at the base wage, for a hire that names no candidate once the day's pool is
 * gone (shortcut: keeps harness bots and old callers working; the hire card always names one).
 */
export function walkIn(role: StaffRole, branch: BranchId, day: number, roster: readonly StaffMember[]): StaffCandidate {
  let n = roster.length;
  while (roster.some((m) => m.id === `walkin:${role}:${branch}:${day}:${n}`)) n++;
  return {
    id: `walkin:${role}:${branch}:${day}:${n}`,
    name: nameFrom(seeded(`walkin:${role}:${branch}:${day}:${n}`)),
    role,
    stats: { speed: LEGACY_STAT, skill: LEGACY_STAT, stamina: LEGACY_STAT },
    trait: "none",
    wageExpectation: STAFF_CONFIG.baseWage[role],
    quality: LEGACY_STAT,
  };
}

/** A new hire starts rested, at morale 70 (§6.4), on the all-day shift until §6.4 schedules arrive. */
export function hireStaff(candidate: StaffCandidate, day: number): StaffMember {
  const m: StaffMember = {
    id: candidate.id,
    name: candidate.name,
    role: candidate.role,
    stats: candidate.stats,
    level: 1,
    experience: 0,
    trait: candidate.trait,
    baseWage: candidate.wageExpectation,
    stamina: 0,
    morale: 70,
    hiredDay: day,
    shift: "penuh",
  };
  return { ...m, stamina: staminaMax(m) };
}

/** `n` average workers at the old wage (stats 3, no trait), with ids not in `taken`: what an old headcount stands for. */
export function legacyMembers(role: StaffRole, n: number, taken: ReadonlySet<string> = new Set()): StaffMember[] {
  const out: StaffMember[] = [];
  for (let i = 0; out.length < n; i++) {
    const id = `legacy-${role}-${i}`;
    if (taken.has(id)) continue;
    out.push({
      id,
      name: nameFrom(seeded(id)),
      role,
      stats: { speed: LEGACY_STAT, skill: LEGACY_STAT, stamina: LEGACY_STAT },
      level: 1,
      experience: 0,
      trait: "none",
      baseWage: STAFF_CONFIG.baseWage[role],
      stamina: LEGACY_STAT,
      morale: 70,
      hiredDay: 1,
      shift: "penuh",
    });
  }
  return out;
}

function legacyRoster(b: BranchState): StaffMember[] {
  return [...legacyMembers("chef", b.chefs), ...legacyMembers("waiter", b.waiters)];
}

/** A branch's people: its own, or what its old headcounts stand for. */
export function rosterOf(b: BranchState): readonly StaffMember[] {
  return b.staff ?? legacyRoster(b);
}

/** Sets the people and the headcounts together, so the two can never disagree. */
export function withRoster(b: BranchState, staff: readonly StaffMember[]): BranchState {
  return {
    ...b,
    staff,
    chefs: staff.filter((m) => m.role === "chef").length,
    waiters: staff.filter((m) => m.role === "waiter").length,
  };
}

/** Writes an old branch's people into it (no change to a branch that already has them). */
export function withPeople(b: BranchState): BranchState {
  return b.staff ? b : withRoster(b, legacyRoster(b));
}

/** Total daily wage of the people, before the location's price level. */
export function rosterWages(b: BranchState): number {
  return rosterOf(b).reduce((sum, m) => sum + m.baseWage, 0);
}

/** Mean speed of a role's first `limit` people (the chefs that have a stove); ×1.0 with nobody. */
export function crewAvgSpeed(b: BranchState, role: StaffRole, limit = Number.POSITIVE_INFINITY): number {
  const crew = rosterOf(b).filter((m) => m.role === role).slice(0, limit);
  return crew.length === 0 ? 1 : crew.reduce((sum, m) => sum + crewSpeed(m), 0) / crew.length;
}

/** Who goes when the player doesn't choose: the lowest level, then the lowest stats. */
export function weakestOf(roster: readonly StaffMember[], role: StaffRole): StaffMember | undefined {
  const total = (m: StaffMember): number => m.stats.speed + m.stats.skill + m.stats.stamina;
  return roster.filter((m) => m.role === role).sort((a, z) => a.level - z.level || total(a) - total(z) || a.baseWage - z.baseWage)[0];
}

/** Applies a work load to the people: chefs by the kitchen's, waiters by the floor's; others rest. */
export function tickCrew(b: BranchState, loads: { readonly chef: number; readonly waiter: number }, dtSec: number, staffRoomLevel: number): BranchState {
  const roster = rosterOf(b);
  const next = roster.map((m) => tickStamina(m, m.role === "chef" ? loads.chef : m.role === "waiter" ? loads.waiter : 0, dtSec, staffRoomLevel));
  return next.every((m, i) => m === roster[i]) && b.staff ? b : withRoster(b, next);
}

/** Every chef and waiter gains experience for `guests` served (§6.2). */
export function awardXp(b: BranchState, guests = 1): BranchState {
  return withRoster(b, rosterOf(b).map((m) => (m.role === "chef" || m.role === "waiter" ? gainXp(m, STAFF_CONFIG.xpPerGuest * guests) : m)));
}
