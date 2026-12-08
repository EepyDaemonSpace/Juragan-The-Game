/**
 * Waktu Juragan: one game clock and calendar for the whole chain
 * (design/gdd/gameplay-loop.md §4, §4.4, §4.6). Game time is `worldMinutes`, minutes
 * since 00:00 on day 1; everything else (phase, weekday, date, season) is derived.
 */

import { BRANCH_BY_ID, type BranchId, type DishId, type RushDef, type RushId } from "./data";

export type Phase = "pagi" | "siang" | "sore" | "malam" | "larut" | "tutup";
export type Season = "hujan" | "kemarau";
/** Guest types for T2 (§5.1). */
export type GuestType = "office" | "student" | "family" | "ojek";

export const CLOCK = {
  /** A new game starts at 06:00 on day 1 (Senin, 1 Januari, Tahun 1). */
  startMinutes: 6 * 60,
  /** Real seconds for the open hours 06:00–02:00, and for the closed hours 02:00–06:00. */
  dayLengthSec: 600,
  closedSec: 20,
  monthDays: 28,
  monthsPerYear: 12,
  /** The live sim's arrivals multiplier by phase (analytic rates keep ×1.0). */
  traffic: { pagi: 0.6, siang: 1.5, sore: 0.8, malam: 1.3, larut: 0.4, tutup: 0 } as Readonly<Record<Phase, number>>,
  /** Chance the branch on screen gets a rush in each phase (`CHALLENGE_CHANCE`; Larut 0 until C-LR1). */
  rushChance: { pagi: 0.5, siang: 0.9, sore: 0.6, malam: 0.9, larut: 0, tutup: 0 } as Readonly<Record<Phase, number>>,
  /** Share of day's demand per phase (§4, T2); sums to 1.0. */
  shareOfDay: { pagi: 0.15, siang: 0.25, sore: 0.20, malam: 0.30, larut: 0.10, tutup: 0 } as Readonly<Record<Phase, number>>,
  /** Guest type multipliers per phase (§5.1, T2): how much likelier each type is in this phase. */
  guestMult: {
    pagi: { office: 1.0, student: 1.5, family: 1.0, ojek: 1.5 },
    siang: { office: 2.0, student: 1.0, family: 1.0, ojek: 1.0 },
    sore: { office: 1.0, student: 1.5, family: 1.5, ojek: 1.0 },
    malam: { office: 1.0, student: 1.0, family: 2.0, ojek: 1.0 },
    larut: { office: 1.0, student: 1.0, family: 1.0, ojek: 2.0 },
    tutup: { office: 0, student: 0, family: 0, ojek: 0 },
  } as Readonly<Record<Phase, Readonly<Record<GuestType, number>>>>,
} as const;

const OPEN_MINUTES = 20 * 60;
const CLOSED_MINUTES = 4 * 60;

/** Phases in day order with their start minute (06:00 = 360). Tutup runs 02:00–06:00. */
export const PHASES: readonly { readonly id: Exclude<Phase, "tutup">; readonly start: number; readonly end: number }[] = [
  { id: "pagi", start: 360, end: 600 },
  { id: "siang", start: 600, end: 900 },
  { id: "sore", start: 900, end: 1080 },
  { id: "malam", start: 1080, end: 1320 },
  // runs past midnight: 22:00–02:00 = 1320–1560 on the "day minute" scale used below
  { id: "larut", start: 1320, end: 1560 },
];

export const WEEKEND: ReadonlySet<number> = new Set([5, 6]);

export interface GameTime {
  /** 1, 2, 3 … (a "day" runs 06:00 to 06:00, so 01:00 still belongs to the day before). */
  readonly day: number;
  /** 0 Senin … 6 Minggu. */
  readonly weekday: number;
  /** 0 Januari … 11 Desember. */
  readonly month: number;
  /** 1–28. */
  readonly date: number;
  readonly year: number;
  readonly hour: number;
  readonly minute: number;
  readonly phase: Phase;
  readonly season: Season;
  /** 0–1 through the open day (06:00 → 02:00); 1 while closed. */
  readonly dayProgress: number;
}

/** Minutes since this day's 06:00 (0 … 1439). */
function sinceDawn(worldMinutes: number): number {
  return (((worldMinutes - 360) % 1440) + 1440) % 1440;
}

/** Real seconds until the next 06:00 while closed (Tutup); 0 while open. */
export function secondsToDawn(worldMinutes: number): number {
  if (phaseAt(worldMinutes) !== "tutup") return 0;
  return (1440 - sinceDawn(worldMinutes)) / gameMinutesPerSec(worldMinutes);
}

/** The season of game day `day` (1-based), as `gameTime` gives it at that day's 06:00. */
export function seasonOfDay(day: number): Season {
  return gameTime(360 + (Math.max(1, day) - 1) * 1440).season;
}

export function phaseAt(worldMinutes: number): Phase {
  const m = sinceDawn(worldMinutes) + 360; // 360 … 1799 on the day scale
  return PHASES.find((p) => m >= p.start && m < p.end)?.id ?? "tutup";
}

/** Reads the calendar at `worldMinutes`. A day starts at 06:00. */
export function gameTime(worldMinutes: number): GameTime {
  const day = Math.floor((worldMinutes - 360) / 1440) + 1;
  const dayIdx = Math.max(0, day - 1);
  const monthIdx = Math.floor(dayIdx / CLOCK.monthDays);
  const month = monthIdx % CLOCK.monthsPerYear;
  const clock = ((Math.floor(worldMinutes) % 1440) + 1440) % 1440;
  const since = sinceDawn(worldMinutes);
  return {
    day: Math.max(1, day),
    weekday: dayIdx % 7,
    month,
    date: (dayIdx % CLOCK.monthDays) + 1,
    year: Math.floor(monthIdx / CLOCK.monthsPerYear) + 1,
    hour: Math.floor(clock / 60),
    minute: clock % 60,
    phase: phaseAt(worldMinutes),
    // Nov–Mar rainy, Apr–Oct dry
    season: month >= 10 || month <= 2 ? "hujan" : "kemarau",
    dayProgress: Math.min(1, since / OPEN_MINUTES),
  };
}

/** Game minutes that pass per real second at this moment: 2 while open, 12 while closed. */
export function gameMinutesPerSec(worldMinutes: number): number {
  return phaseAt(worldMinutes) === "tutup" ? CLOSED_MINUTES / CLOCK.closedSec : OPEN_MINUTES / CLOCK.dayLengthSec;
}

/** Advances the clock by `realSec` of play, crossing into or out of Tutup at the right speed. */
export function advanceClock(worldMinutes: number, realSec: number): number {
  let m = worldMinutes;
  let left = realSec;
  while (left > 1e-9) {
    const rate = gameMinutesPerSec(m);
    // the next speed change: 02:00 (close) or 06:00 (open)
    const since = sinceDawn(m);
    const boundary = since < OPEN_MINUTES ? OPEN_MINUTES - since : 1440 - since;
    const step = Math.min(left, boundary / rate);
    m += step * rate;
    left -= step;
    if (step === 0) m += 1e-6;
  }
  return m;
}

/** The phase window holding `worldMinutes`, in world minutes (for scheduling inside it). */
export function phaseWindow(worldMinutes: number): { start: number; end: number } {
  const dawn = worldMinutes - sinceDawn(worldMinutes); // this day's 06:00
  const m = sinceDawn(worldMinutes) + 360;
  const p = PHASES.find((x) => m >= x.start && m < x.end);
  if (!p) return { start: dawn + OPEN_MINUTES, end: dawn + 1440 };
  return { start: dawn + p.start - 360, end: dawn + p.end - 360 };
}

// ------------------------------------------------------------ rush schedule

/** A rush in the calendar (§4.6 schedule): when it can happen and where it is likelier. */
export interface ScheduledRush {
  readonly def: RushDef;
  readonly phase: Exclude<Phase, "tutup">;
  /** Weekdays it can happen (0 Senin … 6 Minggu). */
  readonly days: readonly number[];
  /** Only at these branches (or cities); undefined = anywhere. */
  readonly onlyAt?: readonly BranchId[];
  readonly onlyCity?: string;
  /** Weight ×2 at these branches, or on weekends. */
  readonly favourite?: readonly BranchId[];
  readonly weekendBoost?: boolean;
  /** Seconds it lasts; default RUSH_TIMING. */
  readonly durationSec?: readonly [number, number];
}

const ALL = [0, 1, 2, 3, 4, 5, 6] as const;
const WEEKDAYS = [0, 1, 2, 3, 4] as const;

export const RUSH_SCHEDULE: readonly ScheduledRush[] = [
  { def: { id: "sarapan_kilat", arrivalMult: [1.5, 1.5], vipBoost: 0 }, phase: "pagi", days: ALL },
  { def: { id: "car_free_day", arrivalMult: [1.8, 1.8], vipBoost: 0 }, phase: "pagi", days: [6], onlyCity: "jakarta", durationSec: [60, 60] },
  { def: { id: "makan_siang", arrivalMult: [1.8, 2.0], vipBoost: 0.15 }, phase: "siang", days: WEEKDAYS, favourite: ["monas"] },
  { def: { id: "libur_akhir_pekan", arrivalMult: [1.7, 2.0], vipBoost: 0.25 }, phase: "siang", days: [5, 6], favourite: ["ancol"] },
  { def: { id: "pulang_sekolah", arrivalMult: [1.6, 1.6], vipBoost: 0 }, phase: "sore", days: WEEKDAYS },
  {
    def: { id: "rombongan_turis", arrivalMult: [1.2, 1.4], vipBoost: 0.2, burst: { size: [4, 6], everySec: 12 } },
    phase: "sore",
    days: ALL,
    onlyAt: ["kotatua"],
    weekendBoost: true,
  },
  {
    def: { id: "keluarga_besar", arrivalMult: [1, 1], vipBoost: 0, burst: { size: [6, 8], everySec: 20 } },
    phase: "malam",
    days: ALL,
    weekendBoost: true,
  },
  { def: { id: "malam_minggu", arrivalMult: [1.6, 1.9], vipBoost: 0.3 }, phase: "malam", days: [5], favourite: ["kemang"] },
];

/** Rushes `branch` can get in `phase` on `weekday`, with their weights. */
export function eligibleRushes(branch: BranchId, weekday: number, phase: Phase): { rush: ScheduledRush; weight: number }[] {
  const city = BRANCH_BY_ID[branch].city;
  return RUSH_SCHEDULE.filter(
    (r) => r.phase === phase && r.days.includes(weekday) && (!r.onlyAt || r.onlyAt.includes(branch)) && (!r.onlyCity || r.onlyCity === city),
  ).map((rush) => ({
    rush,
    weight: (rush.favourite?.includes(branch) ? 2 : 1) * (rush.weekendBoost && WEEKEND.has(weekday) ? 2 : 1),
  }));
}

export interface RushPlan {
  readonly id: RushId;
  /** World minute it starts. */
  readonly at: number;
  readonly durationSec: number;
  readonly arrivalMult: number;
}

/**
 * The phase's roll (§4.6): on a hit, one eligible rush by weight, starting at a random
 * moment that leaves room for its full length before the phase ends. Null on a miss.
 */
export function planRush(branch: BranchId, worldMinutes: number, rand: () => number, timing: { durationSec: readonly [number, number] }): RushPlan | null {
  const t = gameTime(worldMinutes);
  if (rand() >= CLOCK.rushChance[t.phase]) return null;
  const options = eligibleRushes(branch, t.weekday, t.phase);
  const total = options.reduce((a, o) => a + o.weight, 0);
  if (total <= 0) return null;
  let r = rand() * total;
  const pick = options.find((o) => (r -= o.weight) < 0) ?? options[options.length - 1];
  if (!pick) return null;
  const [lo, hi] = pick.rush.durationSec ?? timing.durationSec;
  const durationSec = lo + rand() * (hi - lo);
  const [mLo, mHi] = pick.rush.def.arrivalMult;
  const win = phaseWindow(worldMinutes);
  const lengthMin = durationSec * gameMinutesPerSec(worldMinutes);
  const earliest = Math.max(worldMinutes, win.start + (win.end - win.start) * 0.1);
  const latest = Math.max(earliest, win.end - lengthMin);
  return { id: pick.rush.def.id, at: earliest + rand() * (latest - earliest), durationSec, arrivalMult: mLo + rand() * (mHi - mLo) };
}

export function rushDefById(id: RushId): RushDef | undefined {
  return RUSH_SCHEDULE.find((r) => r.def.id === id)?.def;
}

// ------------------------------------------------------------ day counters

/** Today's counters for the day summary (§4.6 rule 8, §4 shift stars); reset at 06:00. */
export interface DayStats {
  readonly day: number;
  readonly served: number;
  readonly earned: number;
  readonly walkouts: number;
  /** Sum of all guest satisfaction scores for calculating average (T2). */
  readonly satisfactionSum: number;
  /** Sum of all guest wait times in seconds for calculating average (T2). */
  readonly waitTimeSum: number;
  /** Dishes that ran out at the branch on screen today (§9: the report says what ran out). */
  readonly soldOut?: readonly DishId[];
}

export function emptyDayStats(day: number): DayStats {
  return { day, served: 0, earned: 0, walkouts: 0, satisfactionSum: 0, waitTimeSum: 0 };
}

/**
 * Calculate average guest satisfaction from day stats (0-100).
 * Returns 0 if no guests were served.
 */
export function avgSatisfaction(stats: DayStats): number {
  return stats.served > 0 ? stats.satisfactionSum / stats.served : 0;
}

/**
 * Calculate average wait time in seconds from day stats.
 * Returns 0 if no guests were served.
 */
export function avgWaitTime(stats: DayStats): number {
  return stats.served > 0 ? stats.waitTimeSum / stats.served : 0;
}

// ------------------------------------------------------------ T2 phase helpers

/**
 * Guest type multiplier for the current phase (§5.1, T2). Returns how much likelier a
 * guest type is during this phase: office workers ×2 at Siang, students ×1.5 at Pagi, etc.
 * Returns 0 during Tutup (closed).
 */
export function guestTypeMultiplier(worldMinutes: number, type: GuestType): number {
  return CLOCK.guestMult[phaseAt(worldMinutes)][type];
}

/**
 * Is it night? (Malam or Larut; §4). Night phases reward atmosphere and quality: ambience
 * counts double and a lighting factor applies (§4 night formulas).
 */
export function isNightPhase(worldMinutes: number): boolean {
  const phase = phaseAt(worldMinutes);
  return phase === "malam" || phase === "larut";
}

/**
 * Minutes remaining in the current phase (for UI countdown). Returns 0 during Tutup.
 */
export function phaseMinutesLeft(worldMinutes: number): number {
  const phase = phaseAt(worldMinutes);
  if (phase === "tutup") return 0;
  const win = phaseWindow(worldMinutes);
  return Math.max(0, win.end - worldMinutes);
}

