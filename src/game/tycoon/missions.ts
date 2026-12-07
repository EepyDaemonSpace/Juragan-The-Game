/**
 * Misi Harian, the daily missions (design/gdd/gameplay-loop.md §8.3).
 *
 * Five missions a day, new at local midnight, picked from a template pool by a seed
 * of the player and the date. Each mission is stored with its original target and a
 * claimed flag, so progress is checked against what the player was shown and the
 * reward is paid once. Progress counts play while the game is open; offline income
 * and rewards never count.
 */

import { BRANCHES, BRANCH_BY_ID, DISH_BY_ID, type BranchId, type DishId } from "./data";
import { branchParams, seatCounts, throughput, unlockedDishes } from "./economy";
import { TIP_CHANCE, TIP_MULT, dayKey, daysBetween } from "./progression";
import { addPoints, earn, fail, totalIncomePerMin, type ActionResult, type GameState } from "./state";

export type MissionTier = "mudah" | "sedang" | "sulit";
export type MissionKind = "service" | "money" | "collection" | "growth";

/** What a mission counts; also the template id (one mission per template in a set). */
export type MissionMetric = "serve" | "earn" | "sell" | "tips" | "tipMoney" | "upgrade" | "cook" | "rush" | "vip";

export interface Mission {
  readonly metric: MissionMetric;
  readonly tier: MissionTier;
  /** The target shown when the mission was made; never regenerated. */
  readonly target: number;
  readonly progress: number;
  readonly reward: number;
  /** For "sell": the dish to sell. */
  readonly dish?: DishId;
  /** Scope (A2-009): set for guest-based missions, which count only this branch; unset = the whole chain. */
  readonly branch?: BranchId;
  readonly claimed: boolean;
}

export interface MissionDay {
  /** Local date key (progression.ts dayKey). */
  readonly date: string;
  readonly missions: readonly Mission[];
  /** The day's one free reroll is used. */
  readonly rerolled: boolean;
  /** The all-done bonus is paid. */
  readonly bonusPaid: boolean;
}

/** Progress from play: amounts per metric; `dish` names the dish for "sell". */
/** Progress from play: amounts per metric; `dish` names the dish for "sell"; `branch` is where it happened. */
export type PlayProgress = Partial<Record<MissionMetric, number>> & { readonly dish?: DishId; readonly branch?: BranchId };

/** Guest-based metrics count in one branch (guests are only simulated where the player is); money and growth count chain-wide. */
export const BRANCH_METRICS: ReadonlySet<MissionMetric> = new Set(["serve", "rush", "vip", "sell", "tips", "tipMoney"]);

/** Tuning (§8.3, §10.7, §12.6). */
export const MISSIONS = {
  /** Tiers of a day's set, in order: 2 Mudah, 2 Sedang, 1 Sulit. */
  tiers: ["mudah", "mudah", "sedang", "sedang", "sulit"] as readonly MissionTier[],
  /** Minutes of normal play a target asks for, by tier. */
  playMinutes: { mudah: 4, sedang: 10, sulit: 20 } as Readonly<Record<MissionTier, number>>,
  /** Reward multiplier by tier (§10.7). */
  moneyMult: { mudah: 1, sedang: 1.75, sulit: 3 } as Readonly<Record<MissionTier, number>>,
  /** Minutes of chain profit a mission pays, before the tier multiplier (`REWARD_MINUTES`). */
  rewardMinutes: 2,
  rewardFloor: 3_000,
  /** Juragan points a claimed mission gives, before the tier multiplier (`REWARD_POINTS`, §8.2, §8.3). */
  points: 20,
  pointsMult: { mudah: 1, sedang: 1.5, sulit: 2.5 } as Readonly<Record<MissionTier, number>>,
  /** All-done bonus: share of the day's mission money. */
  allDoneShare: 0.5,
  /** A set mixes at least this many kinds. */
  minKinds: 3,
  /** Yesterday's templates are never repeated once this many are eligible. */
  noRepeatPool: 10,
  /** Rates assumed when the warung isn't open yet, so early targets are still reachable. */
  floorGuestsPerMin: 2,
  floorIncomePerMin: 3_000,
  /** Share of guests that arrive during rushes (RUSH_TIMING: ~40 s every ~3 min, busier). */
  rushShare: 0.25,
  /** Purchases asked for by "upgrade" and dish level-ups by "cook", by tier. */
  upgrades: { mudah: 2, sedang: 4, sulit: 8 } as Readonly<Record<MissionTier, number>>,
  cooks: { mudah: 1, sedang: 3, sulit: 6 } as Readonly<Record<MissionTier, number>>,
} as const;

interface Rates {
  readonly guests: number;
  readonly income: number;
  readonly vipShare: number;
  readonly dishes: number;
}

interface Template {
  readonly kind: MissionKind;
  readonly eligible: (s: GameState, r: Rates) => boolean;
  readonly target: (r: Rates, minutes: number, tier: MissionTier) => number;
}

const TEMPLATES: Readonly<Record<MissionMetric, Template>> = {
  serve: { kind: "service", eligible: () => true, target: (r, m) => r.guests * m },
  rush: { kind: "service", eligible: () => true, target: (r, m) => r.guests * m * MISSIONS.rushShare },
  vip: { kind: "service", eligible: (_s, r) => r.vipShare > 0, target: (r, m) => r.guests * m * r.vipShare },
  earn: { kind: "money", eligible: () => true, target: (r, m) => r.income * m },
  sell: { kind: "money", eligible: (_s, r) => r.dishes >= 2, target: (r, m) => (r.guests * m) / r.dishes },
  tips: { kind: "collection", eligible: () => true, target: (r, m) => r.guests * m * TIP_CHANCE },
  tipMoney: { kind: "collection", eligible: () => true, target: (r, m) => r.income * m * TIP_CHANCE * TIP_MULT },
  upgrade: { kind: "growth", eligible: () => true, target: (_r, _m, t) => MISSIONS.upgrades[t] },
  cook: { kind: "growth", eligible: () => true, target: (_r, _m, t) => MISSIONS.cooks[t] },
};

export const MISSION_METRICS = Object.keys(TEMPLATES) as readonly MissionMetric[];

export function missionKind(m: MissionMetric): MissionKind {
  return TEMPLATES[m].kind;
}

/** Two significant digits, so targets and rewards read cleanly ("1,200", not "1,187"). */
function nice(n: number): number {
  if (n < 10) return Math.max(1, Math.round(n));
  const p = Math.pow(10, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
}

/** FNV-1a string hash and mulberry32, so a player and a date always give the same set. */
function seeded(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** The branch guest-based missions are set for: the one on screen if owned, else the busiest. */
function homeBranchOf(s: GameState): BranchId | undefined {
  if (s.branches[s.activeBranch]) return s.activeBranch;
  let best: BranchId | undefined;
  let bestServed = -1;
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b) continue;
    const served = throughput(branchParams(b, s.menu, def.id)).served;
    if (served > bestServed) {
      bestServed = served;
      best = def.id;
    }
  }
  return best;
}

/** Guest rates from the mission branch (same scope as their progress, A2-009); income counts every branch. */
function rates(s: GameState, home: BranchId | undefined = homeBranchOf(s)): Rates {
  const b = home ? s.branches[home] : undefined;
  const guests = b && home ? throughput(branchParams(b, s.menu, home)).served : 0;
  const seats = b ? seatCounts(b) : null;
  const vipShare = seats && seats.total > 0 ? seats.vip / seats.total : 0;
  return {
    guests: Math.max(MISSIONS.floorGuestsPerMin, guests),
    income: Math.max(MISSIONS.floorIncomePerMin, totalIncomePerMin(s)),
    vipShare,
    dishes: unlockedDishes(s.menu).length,
  };
}

function makeMission(s: GameState, r: Rates, metric: MissionMetric, tier: MissionTier, rand: () => number): Mission {
  const minutes = MISSIONS.playMinutes[tier];
  const dishes = unlockedDishes(s.menu);
  const dish = metric === "sell" ? dishes[Math.floor(rand() * dishes.length)] : undefined;
  const branch = BRANCH_METRICS.has(metric) ? homeBranchOf(s) : undefined;
  return {
    metric,
    tier,
    target: nice(TEMPLATES[metric].target(r, minutes, tier)),
    progress: 0,
    reward: Math.max(MISSIONS.rewardFloor, nice(MISSIONS.rewardMinutes * r.income * MISSIONS.moneyMult[tier])),
    ...(dish ? { dish } : {}),
    ...(branch ? { branch } : {}),
    claimed: false,
  };
}

/** Templates in the order to try: not-recent first; recent ones dropped once the pool is big enough. */
function candidates(s: GameState, r: Rates, recent: readonly MissionMetric[], exclude: readonly MissionMetric[], rand: () => number): MissionMetric[] {
  const eligible = MISSION_METRICS.filter((m) => TEMPLATES[m].eligible(s, r) && !exclude.includes(m));
  const fresh = eligible.filter((m) => !recent.includes(m));
  const stale = eligible.length >= MISSIONS.noRepeatPool ? [] : eligible.filter((m) => recent.includes(m));
  return [...shuffle(fresh, rand), ...shuffle(stale, rand)];
}

/** A day's set for `date`; `previous` is the last stored day (its templates rest if it was yesterday). */
export function generateMissionDay(s: GameState, date: string, seedKey: string, previous: MissionDay | null): MissionDay {
  const rand = seeded(`${seedKey}|${date}`);
  const r = rates(s);
  const recent = previous && daysBetween(previous.date, date) === 1 ? previous.missions.map((m) => m.metric) : [];
  const order = candidates(s, r, recent, [], rand);
  const tiers = MISSIONS.tiers;

  // greedy pick that keeps enough slots to reach the minimum number of kinds
  const picked: MissionMetric[] = [];
  for (const m of order) {
    if (picked.length >= tiers.length) break;
    const kinds = new Set(picked.map(missionKind));
    const needKinds = Math.max(0, MISSIONS.minKinds - kinds.size);
    const slotsLeft = tiers.length - picked.length;
    if (!kinds.has(missionKind(m)) || slotsLeft > needKinds) picked.push(m);
  }
  for (const m of order) if (picked.length < tiers.length && !picked.includes(m)) picked.push(m);

  // the hardest tier lands on a random mission, not always the same template
  const tierOrder = shuffle(tiers, rand);
  const missions = picked.map((m, i) => makeMission(s, r, m, tierOrder[i] ?? "mudah", rand));
  const rank: Record<MissionTier, number> = { mudah: 0, sedang: 1, sulit: 2 };
  missions.sort((a, b) => rank[a.tier] - rank[b.tier]);
  return { date, missions, rerolled: false, bonusPaid: false };
}

/** The seed's player part: stable for a save, before and after naming the warung. */
export function missionSeedKey(s: GameState): string {
  return `${s.sessionStartedAt}`;
}

/** A new set when the local date has changed; otherwise the same state. */
export function rollMissionDay(s: GameState, now: number): GameState {
  const date = dayKey(now);
  if (s.missions?.date === date) return s;
  return { ...s, missions: generateMissionDay(s, date, missionSeedKey(s), s.missions) };
}

/** Adds play progress to today's unclaimed missions, capped at each target. */
export function recordPlay(s: GameState, p: PlayProgress): GameState {
  const day = s.missions;
  if (!day) return s;
  let changed = false;
  const missions = day.missions.map((m) => {
    const add = p[m.metric] ?? 0;
    if (m.claimed || add <= 0 || m.progress >= m.target) return m;
    if (m.metric === "sell" && m.dish !== p.dish) return m;
    if (m.branch && m.branch !== p.branch) return m;
    changed = true;
    return { ...m, progress: Math.min(m.target, m.progress + add) };
  });
  return changed ? { ...s, missions: { ...day, missions } } : s;
}

export function missionDone(m: Mission): boolean {
  return m.progress >= m.target;
}

/** Bonus for claiming all of today's missions. */
export function allDoneBonus(day: MissionDay): number {
  return Math.round(day.missions.reduce((sum, m) => sum + m.reward, 0) * MISSIONS.allDoneShare);
}

/** Pays a finished mission once; the last one of the day also pays the all-done bonus. */
export function claimMission(s: GameState, metric: MissionMetric): ActionResult {
  const day = s.missions;
  const m = day?.missions.find((x) => x.metric === metric);
  if (!day || !m) return fail("unknownGoal");
  if (m.claimed) return fail("claimed");
  if (!missionDone(m)) return fail("notDone");
  const missions = day.missions.map((x) => (x === m ? { ...x, claimed: true } : x));
  const allDone = missions.every((x) => x.claimed);
  const bonus = allDone && !day.bonusPaid ? allDoneBonus(day) : 0;
  const next: GameState = { ...s, missions: { ...day, missions, bonusPaid: day.bonusPaid || allDone } };
  return { ok: true, state: addPoints(earn(next, m.reward + bonus, 0), missionPoints(m.tier)) };
}

/** Juragan points for claiming a mission of this tier. */
export function missionPoints(tier: MissionTier): number {
  return MISSIONS.points * MISSIONS.pointsMult[tier];
}

/** Swaps one unclaimed mission for a different template at the same tier; once a day. */
export function rerollMission(s: GameState, metric: MissionMetric): ActionResult {
  const day = s.missions;
  const m = day?.missions.find((x) => x.metric === metric);
  if (!day || !m) return fail("unknownGoal");
  if (m.claimed) return fail("claimed");
  if (day.rerolled) return fail("rerollUsed");
  const rand = seeded(`${missionSeedKey(s)}|${day.date}|reroll`);
  const r = rates(s);
  const inSet = day.missions.map((x) => x.metric);
  const pick = candidates(s, r, [], inSet, rand)[0];
  if (!pick) return fail("rerollUsed");
  const fresh = makeMission(s, r, pick, m.tier, rand);
  return { ok: true, state: { ...s, missions: { ...day, rerolled: true, missions: day.missions.map((x) => (x === m ? fresh : x)) } } };
}

/** Validates a stored day; anything malformed is dropped (a new set is made on the next tick). */
export function parseMissionDay(raw: unknown): MissionDay | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !Array.isArray(r.missions)) return null;
  const tiers: readonly string[] = ["mudah", "sedang", "sulit"];
  const seen = new Set<string>();
  const missions: Mission[] = [];
  for (const x of r.missions) {
    if (typeof x !== "object" || x === null) continue;
    const m = x as Record<string, unknown>;
    if (typeof m.metric !== "string" || !(m.metric in TEMPLATES) || seen.has(m.metric)) continue;
    if (typeof m.tier !== "string" || !tiers.includes(m.tier)) continue;
    if (typeof m.target !== "number" || !Number.isFinite(m.target) || m.target <= 0) continue;
    if (typeof m.reward !== "number" || !Number.isFinite(m.reward) || m.reward < 0) continue;
    const dish = typeof m.dish === "string" && m.dish in DISH_BY_ID ? (m.dish as DishId) : undefined;
    if (m.metric === "sell" && !dish) continue;
    const branch = typeof m.branch === "string" && m.branch in BRANCH_BY_ID ? (m.branch as BranchId) : undefined;
    seen.add(m.metric);
    const progress = typeof m.progress === "number" && Number.isFinite(m.progress) ? Math.min(m.target, Math.max(0, m.progress)) : 0;
    missions.push({
      metric: m.metric as MissionMetric,
      tier: m.tier as MissionTier,
      target: m.target,
      progress,
      reward: m.reward,
      ...(dish ? { dish } : {}),
      ...(branch ? { branch } : {}),
      claimed: m.claimed === true,
    });
  }
  if (missions.length === 0) return null;
  return { date: r.date, missions, rerolled: r.rerolled === true, bonusPaid: r.bonusPaid === true };
}
