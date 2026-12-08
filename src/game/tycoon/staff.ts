/**
 * Staff 2.0 system (design/gdd/gameplay-loop.md §6.2): individual staff members with
 * stats, traits, XP/leveling, stamina, morale, and shift scheduling. Each branch hires,
 * trains, and manages their own crew.
 */

import { STAFF_CONFIG, type StaffMember, type StaffCandidate, type StaffRole, type StaffTrait, type StaffStats } from "./data";
import type { BranchState } from "./economy";
import { rng as makeRng } from "../../render/noise";

/** Create a random staff member name generator. */
function createNameRng(seed: number) {
  const rand = makeRng(seed);
  const firstNames = [
    "Budi", "Ari", "Dedi", "Roni", "Hendra", "Imam", "Joko", "Kris",
    "Luki", "Miko", "Nardi", "Oman", "Pandu", "Reza", "Soni", "Tito",
    "Umi", "Vina", "Widi", "Yuni", "Ziti", "Ani", "Bella", "Citra"
  ];
  const lastNames = [
    "Santoso", "Sutrisno", "Wijaya", "Kusuma", "Hermawan", "Irawan", "Jatmiko", "Kuswanto",
    "Lingga", "Mahendra", "Nugroho", "Prabowo", "Rahmat", "Santosa", "Triadi", "Utama",
  ];
  return () => firstNames[Math.floor(rand() * firstNames.length)] + " " + lastNames[Math.floor(rand() * lastNames.length)];
}

/** Generate random stats (1–5). */
function randomStats(rand: () => number): StaffStats {
  return {
    speed: 1 + Math.floor(rand() * 4),
    skill: 1 + Math.floor(rand() * 4),
    stamina: 1 + Math.floor(rand() * 4),
  };
}

/** Generate a random trait. */
function randomTrait(rand: () => number): StaffTrait {
  const traits: readonly StaffTrait[] = ["cekatan", "ramah", "teliti", "kuat", "kalem", "pelupa", "none"];
  return traits[Math.floor(rand() * traits.length)] ?? "none";
}

/** Create a random staff candidate (for the daily hiring pool). */
export function generateStaffCandidate(role: StaffRole, seed: number): StaffCandidate {
  const rand = makeRng(seed);
  const stats = randomStats(rand);
  const trait = randomTrait(rand);
  const quality = 1 + Math.floor(rand() * 5); // 1–5
  const baseWage = { chef: 150_000, waiter: 100_000, cleaner: 80_000, manager: 200_000, storekeeper: 90_000, supervisor: 180_000, marketing: 110_000 }[role];
  const wageExpectation = Math.round(baseWage * (1 + (quality - 1) * 0.2)); // ×1.0 to ×1.8 for quality 1–5

  return {
    id: `cand_${Math.random().toString(36).slice(2, 11)}`,
    name: createNameRng(seed + 1)(),
    role,
    stats,
    trait,
    wageExpectation,
    quality,
  };
}

/** Hire a staff member from a candidate. */
export function hireStaff(candidate: StaffCandidate): { staff: StaffMember; hireCost: number } {
  const hireFee = Math.round(candidate.wageExpectation * STAFF_CONFIG.hiringFeePercent);
  const staff: StaffMember = {
    id: `staff_${Math.random().toString(36).slice(2, 11)}`,
    name: candidate.name,
    role: candidate.role,
    stats: candidate.stats,
    level: 1,
    experience: 0,
    trait: candidate.trait,
    baseWage: candidate.wageExpectation,
    stamina: 100 + (candidate.stats.stamina - 1) * 100, // 100–500
    morale: 70,
    hiredDay: 1,
    shift: "penuh",
  };
  return { staff, hireCost: hireFee };
}

/** Drain stamina for all staff (called every 30 seconds of work). */
export function drainStamina(staff: readonly StaffMember[]): readonly StaffMember[] {
  return staff.map(s => {
    const fatigueApplies = s.trait === "kuat" ? STAFF_CONFIG.staminaDrainPer30s * 0.75 : STAFF_CONFIG.staminaDrainPer30s; // kuat trait reduces drain
    const newStamina = Math.max(0, s.stamina - fatigueApplies);
    return { ...s, stamina: newStamina };
  });
}

/** Check if staff is tired (stamina below threshold). */
export function isTired(staff: StaffMember): boolean {
  return staff.stamina < STAFF_CONFIG.fatigueThreshold;
}

/** Get speed multiplier based on fatigue. */
export function speedMult(staff: StaffMember): number {
  const baseMult = 1.0 + (staff.stats.speed - 1) * 0.1; // 1.0 to 1.4 for speed 1–5
  if (isTired(staff)) return baseMult * STAFF_CONFIG.tiredSpeedMult;
  return baseMult;
}

/** Gain XP from serving a guest (§6.2). */
export function gainXP(staff: StaffMember, amount: number, seed: number): StaffMember {
  const newExp = staff.experience + amount;
  const nextLevelXP = STAFF_CONFIG.xpPerLevel(staff.level);
  if (newExp < nextLevelXP) return { ...staff, experience: newExp };

  // Level up: gain one stat point, raise wage, reset XP
  const rand = makeRng(seed);
  const newStats = { ...staff.stats };
  const statToIncrease = Math.floor(rand() * 3);
  if (statToIncrease === 0) newStats.speed = Math.min(5, newStats.speed + 1);
  else if (statToIncrease === 1) newStats.skill = Math.min(5, newStats.skill + 1);
  else newStats.stamina = Math.min(5, newStats.stamina + 1);

  return {
    ...staff,
    stats: newStats,
    level: staff.level + 1,
    experience: newExp - nextLevelXP,
    baseWage: Math.round(staff.baseWage * STAFF_CONFIG.wageMultPerLevel),
  };
}

/** Add staff to a branch. */
export function addStaffToBranch(branch: BranchState, staff: StaffMember): BranchState {
  return { ...branch, staff: [...(branch.staff ?? []), staff] };
}

/** Remove staff from a branch by ID. */
export function removeStaffFromBranch(branch: BranchState, staffId: string): BranchState {
  return { ...branch, staff: branch.staff?.filter(s => s.id !== staffId) ?? [] };
}

/** Calculate daily wage cost for all staff. */
export function totalDailyWages(staff: readonly StaffMember[]): number {
  return staff.reduce((sum, s) => sum + s.baseWage, 0);
}
