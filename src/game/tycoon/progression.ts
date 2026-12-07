/**
 * Engagement mechanics (see docs/engagement-gdd.md): dish stars, warung
 * reputation, the daily gift calendar and tip bubbles. Pure functions and
 * tuning constants only; state changes live in state.ts.
 */

// ------------------------------------------------------------- dish stars

/** Levels at which a dish earns a star. */
export const STAR_LEVELS: readonly number[] = [5, 10, 15, 20, 25];
/** Price multiplier per star. */
export const STAR_MULT = 1.35;

export function dishStars(lvl: number): number {
  return STAR_LEVELS.filter((l) => lvl >= l).length;
}

export function starMult(lvl: number): number {
  return Math.pow(STAR_MULT, dishStars(lvl));
}

/** The level of the next star, or null once a dish has them all. */
export function nextStarLevel(lvl: number): number | null {
  return STAR_LEVELS.find((l) => lvl < l) ?? null;
}

// ------------------------------------------------------------- reputation

// The Juragan level (gameplay-loop.md §8.2): a business milestone from Juragan points,
// with no price bonus and no cash gift (§7.0, §7.7). The warung's rating is separate (rating.ts).

/** Juragan points for the first level step; each step after costs ×REP_GROWTH. */
export const REP_BASE = 40;
export const REP_GROWTH = 2.3;
export const REP_MAX = 25;
/** Rupiah of net profit per Juragan point. */
export const PROFIT_PER_POINT = 1_000;

/** Juragan points for `net` rupiah of profit; a loss gives none and takes none away. */
export function profitPoints(net: number): number {
  return Math.max(0, net) / PROFIT_PER_POINT;
}

/** Juragan points needed to reach `level` (level 1 needs nothing). */
export function repThreshold(level: number): number {
  if (level <= 1) return 0;
  let total = 0;
  for (let n = 1; n < level; n++) total += REP_BASE * Math.pow(REP_GROWTH, n - 1);
  return total;
}

/** The Juragan level for a number of Juragan points. */
export function repLevel(points: number): number {
  let lvl = 1;
  while (lvl < REP_MAX && points >= repThreshold(lvl + 1)) lvl++;
  return lvl;
}

/** 0..1 progress from the current level to the next (1 at the cap). */
export function repProgress(points: number): number {
  const lvl = repLevel(points);
  if (lvl >= REP_MAX) return 1;
  const a = repThreshold(lvl);
  const b = repThreshold(lvl + 1);
  return Math.min(1, Math.max(0, (points - a) / (b - a)));
}

/** Title index (into the i18n list): a new title every 3 levels. */
export function repTitleIndex(level: number): number {
  return Math.min(7, Math.floor((Math.max(1, level) - 1) / 3));
}

// ------------------------------------------------------------- daily gift

/** Minutes of current income each day of the 7-day cycle is worth. */
export const DAILY_MINUTES: readonly number[] = [5, 8, 12, 15, 20, 30, 60];
export const DAILY_FLOOR = 5_000;
/** Days missed before the cycle restarts (1 = one grace day). */
export const DAILY_GRACE_DAYS = 1;

export interface DailyState {
  /** Gifts claimed in the current cycle (0..6). */
  readonly day: number;
  /** Local date (YYYY-MM-DD) of the last claim, or null if never. */
  readonly last: string | null;
}

/** Local calendar date for a timestamp. */
export function dayKey(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Whole calendar days from date key a to date key b. */
export function daysBetween(a: string, b: string): number {
  const ms = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}

export interface DailyStatus {
  readonly available: boolean;
  /** The cycle day (0..6) today's claim would be. */
  readonly day: number;
}

export function dailyStatus(d: DailyState, now: number): DailyStatus {
  if (d.last === null) return { available: true, day: 0 };
  const gap = daysBetween(d.last, dayKey(now));
  if (gap <= 0) return { available: false, day: d.day % DAILY_MINUTES.length };
  // a long absence starts a fresh week; nothing claimed is taken back
  if (gap > DAILY_GRACE_DAYS + 1) return { available: true, day: 0 };
  return { available: true, day: d.day % DAILY_MINUTES.length };
}

export function dailyGift(day: number, incomePerMin: number): number {
  const minutes = DAILY_MINUTES[day % DAILY_MINUTES.length] ?? 5;
  // the floor grows with the day too, so even a brand-new warung sees the week build up
  return Math.max(Math.round((DAILY_FLOOR * minutes) / (DAILY_MINUTES[0] ?? 5)), Math.round(incomePerMin * minutes));
}

// ------------------------------------------------------------- tips

export const TIP_CHANCE = 0.06;
export const TIP_CHANCE_VIP = 0.18;
export const TIP_MULT = 6;
export const TIP_MIN_GAP_SEC = 6;
export const TIP_LIFE_SEC = 9;
export const TIP_MAX = 3;

/** Whether a paid bill leaves a tip bubble (rand injected for tests). */
export function rollTip(rand: number, vip: boolean, sinceLastSec: number, open: number): boolean {
  if (sinceLastSec < TIP_MIN_GAP_SEC || open >= TIP_MAX) return false;
  return rand < (vip ? TIP_CHANCE_VIP : TIP_CHANCE);
}
