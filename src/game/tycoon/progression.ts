/**
 * Engagement mechanics (see docs/engagement-gdd.md): dish stars, warung
 * reputation, the daily gift calendar and tip bubbles. Pure functions and
 * tuning constants only; state changes live in state.ts.
 */

// ------------------------------------------------------------- dish stars

/** Levels at which a dish earns a star. */
export const STAR_LEVELS: readonly number[] = [5, 10, 15, 20, 25];
/** Price multiplier per star. */
export const STAR_MULT = 1.2;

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

// ------------------------------------------------------------- rewards budget

/**
 * Rewards are bonuses, never the income engine (gameplay-loop.md §7.7): cash comes in a
 * fixed band per era instead of minutes of income, so wealth never inflates them.
 * Raised 2026-12-13 (player: "too small to matter") and again with the ceiling: about 17% (era 1)
 * and 20% (era 2) of a well-run warung's net per game day (was 5–7%), under the 25% ceiling
 * `REWARD_CASH_SHARE` (was 15%). Eras 3–5 keep the same ratios; the harness bot does not reach them yet.
 */
export const REWARDS = {
  /** Cash band per era (1–5), in rupiah: a Mudah mission pays one band (`MISSION_CASH`). */
  eraCash: [14_000, 16_000, 51_000, 160_000, 530_000] as readonly number[],
  /** The daily gift week in era 1, day 1–7; later eras multiply it by `dailyEraMult`. */
  dailyGift: [20_000, 38_000, 57_000, 77_000, 97_000, 115_000, 190_000] as readonly number[],
  dailyEraMult: [1, 1.25, 3, 9, 30] as readonly number[],
  /** Juragan points the 7th day's gift adds (non-cash, §8.2). */
  dailyPoints7: 50,
  /** A day's five missions plus the all-done bonus, in era bands; see the harness test. */
  missionBandsPerDay: (1 + 1 + 1.75 + 1.75 + 3) * 1.5,
} as const;

export type Era = 1 | 2 | 3 | 4 | 5;

/** Reward cash per game day, at most, as a share of a well-run warung's net per game day (§7.7). */
export const REWARD_CASH_SHARE = 0.25;
/** Game days a typical player plays per real day (a ~30-minute session), to spread daily rewards. */
export const GAME_DAYS_PER_REAL_DAY = 3;

/**
 * The era (§3.2) from what the game has today, until stages exist: Warung pertama up to
 * Juragan Lv 6, then Favorit kampung with one branch, Grup lokal with two or more, Merek
 * regional across cities, and Juragan besar from Lv 20.
 */
export function eraFor(level: number, branches: number, cities: number): Era {
  if (level >= ERA_LEVELS[5]) return 5;
  if (cities >= 2) return 4;
  if (branches >= 2) return 3;
  return level >= ERA_LEVELS[2] ? 2 : 1;
}

/** Juragan levels that move rewards up an era by themselves (§3.2 As built, §8.2.1). */
export const ERA_LEVELS = { 2: 7, 5: 20 } as const;

/** What a Juragan level brings (§8.2.1): a new title, or rewards moving up an era. Only perks the build has. */
export type LevelPerk =
  | { readonly level: number; readonly kind: "title"; readonly title: number }
  | { readonly level: number; readonly kind: "era"; readonly era: keyof typeof ERA_LEVELS };

/** Every level perk, in level order (a title before an era on the same level). */
export function levelPerks(): LevelPerk[] {
  const perks: LevelPerk[] = [];
  for (let lv = 2; lv <= REP_MAX; lv++) {
    if (repTitleIndex(lv) !== repTitleIndex(lv - 1)) perks.push({ level: lv, kind: "title", title: repTitleIndex(lv) });
  }
  for (const era of [2, 5] as const) perks.push({ level: ERA_LEVELS[era], kind: "era", era });
  return perks.sort((a, b) => a.level - b.level || (a.kind === "title" ? -1 : 1));
}

/** Juragan points still needed for the next level; 0 at the cap. */
export function pointsToNext(points: number): number {
  const lv = repLevel(points);
  return lv >= REP_MAX ? 0 : Math.max(0, repThreshold(lv + 1) - points);
}

/** The era's cash band. */
export function eraCash(era: Era): number {
  return REWARDS.eraCash[era - 1] ?? REWARDS.eraCash[0] ?? 0;
}

// ------------------------------------------------------------- daily gift

/** Days in the gift week. */
export const DAILY_DAYS = REWARDS.dailyGift.length;

/**
 * The gift week follows the calendar (player decision, 2026-12-07): day 1 is the date of
 * the week's first claim, each date after is the next day, and a day not claimed on its
 * date is skipped. The week's 7 amounts lock at its first claim, so the calendar always
 * pays what it shows.
 */
export interface DailyState {
  /** Local date (YYYY-MM-DD) of this week's day 1, or null before the first claim. */
  readonly start: string | null;
  /** Local date of the last claim, or null if never. */
  readonly last: string | null;
  /** This week's 7 amounts, locked at its first claim; null until then. */
  readonly week: readonly number[] | null;
  /** Days of this week (0–6) already claimed. */
  readonly claimed: readonly number[];
}

export const NO_DAILY: DailyState = { start: null, last: null, week: null, claimed: [] };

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

/** The date key `n` days after `key`. */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return dayKey(new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + n, 12).getTime());
}

export interface DailyStatus {
  readonly available: boolean;
  /** Today's day of the week (0–6). */
  readonly day: number;
  /** Today starts a new week (the last one ended or none began). */
  readonly newWeek: boolean;
}

/** Today's gift: one per calendar day, on that date's day of the week; missed days are skipped. */
export function dailyStatus(d: DailyState, now: number): DailyStatus {
  const today = dayKey(now);
  // a clock set backwards just isn't claimable yet
  if (d.last !== null && daysBetween(d.last, today) < 0) return { available: false, day: 0, newWeek: false };
  const idx = d.start === null ? DAILY_DAYS : daysBetween(d.start, today);
  if (idx < 0 || idx >= DAILY_DAYS) return { available: true, day: 0, newWeek: true };
  return { available: !d.claimed.includes(idx), day: idx, newWeek: false };
}

/** A gift week's 7 amounts in an era: fixed numbers, never a share of income (§7.7). */
export function weekGifts(era: Era): number[] {
  const mult = REWARDS.dailyEraMult[era - 1] ?? 1;
  return REWARDS.dailyGift.map((g) => g * mult);
}

/** The week the calendar shows: the locked one mid-week, or a new one for `era` when a new week starts. */
export function currentWeek(d: DailyState, era: Era, now: number): readonly number[] {
  return !dailyStatus(d, now).newWeek && d.week ? d.week : weekGifts(era);
}

/** Claims today's gift: the state after, and the cash and Juragan points it pays; null if none is due. */
export function claimDailyGift(d: DailyState, era: Era, now: number): { daily: DailyState; cash: number; points: number } | null {
  const st = dailyStatus(d, now);
  if (!st.available) return null;
  const today = dayKey(now);
  const week = currentWeek(d, era, now);
  const daily: DailyState = st.newWeek
    ? { start: today, last: today, week, claimed: [0] }
    : { start: d.start, last: today, week, claimed: [...d.claimed, st.day] };
  return { daily, cash: week[st.day] ?? 0, points: dailyPoints(st.day) };
}

/** Reward cash a real day pays on average in an era: every mission and the all-done bonus, plus the week's gifts spread over 7 days. */
export function rewardCashPerRealDay(era: Era): number {
  return eraCash(era) * REWARDS.missionBandsPerDay + weekGifts(era).reduce((a, b) => a + b, 0) / DAILY_DAYS;
}

/** Juragan points the week's `day` (0–6) gift adds. */
export function dailyPoints(day: number): number {
  return day % DAILY_DAYS === DAILY_DAYS - 1 ? REWARDS.dailyPoints7 : 0;
}

// ------------------------------------------------------------- tips

// a tip is about one bill, and rare: tips stay near 4–5% of sales, never a hidden rescue (§7.7)
export const TIP_CHANCE = 0.04;
export const TIP_CHANCE_VIP = 0.1;
export const TIP_MULT = 1;
/** Tips a branch can take in one game day, as a share of its sales that day. */
export const TIP_DAY_SHARE = 0.05;

/** Whether today's tips still have room under the day's cap (share of the day's sales). */
export function tipRoom(dayGross: number, dayTips: number): boolean {
  return dayTips < dayGross * TIP_DAY_SHARE;
}
export const TIP_MIN_GAP_SEC = 6;
export const TIP_LIFE_SEC = 9;
export const TIP_MAX = 3;

/** Whether a paid bill leaves a tip bubble (rand injected for tests). */
export function rollTip(rand: number, vip: boolean, sinceLastSec: number, open: number): boolean {
  if (sinceLastSec < TIP_MIN_GAP_SEC || open >= TIP_MAX) return false;
  return rand < (vip ? TIP_CHANCE_VIP : TIP_CHANCE);
}
