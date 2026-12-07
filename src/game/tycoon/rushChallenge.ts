/**
 * Rush challenges (design/gdd/gameplay-loop.md §10.2.1): when a rush starts in the branch
 * on screen, it is offered as a challenge — serve N guests before it ends with at most W
 * walk-outs — at a tier the player picks. No pick in time runs it in observe mode.
 *
 * Pure rules. The scene feeds it sim events and time; the store applies the results.
 */

import type { BranchId, RushId } from "./data";
import { DELIVER_SEC, EAT_SEC, SEAT_OVERHEAD_SEC, branchParams, throughput, type BranchState, type EventMods, type MenuState, NO_MODS } from "./economy";
import { earn, fail, recordReviews, type ActionResult, type GameState } from "./state";

export type ChallengeTier = "mudah" | "sedang" | "sulit";
export type Bottleneck = "kitchen" | "seating" | "service" | "arrivals";

/** Tuning (§10.2.1, §10.7). */
export const RUSH_CHALLENGE = {
  tiers: ["mudah", "sedang", "sulit"] as readonly ChallengeTier[],
  /** Seconds to pick a tier before observe mode. */
  decideSec: 8,
  /** Minutes of profit a Mudah clear pays (`RUSH_REWARD_MINUTES`). */
  rewardMinutes: 2,
  rewardFloorPerMin: 2_000,
  targetFactor: { mudah: 0.8, sedang: 1.0, sulit: 1.2 } as Readonly<Record<ChallengeTier, number>>,
  walkoutShare: { mudah: 0.2, sedang: 0.1, sulit: 0.05 } as Readonly<Record<ChallengeTier, number>>,
  /** Rush arrivals multiplier by tier: a harder tier is a bigger crowd. */
  traffic: { mudah: 1, sedang: 1.1, sulit: 1.25 } as Readonly<Record<ChallengeTier, number>>,
  moneyMult: { mudah: 1, sedang: 1.75, sulit: 3 } as Readonly<Record<ChallengeTier, number>>,
  /** Stake paid on accepting, as a share of the Mudah reward; returned on success. */
  stakeShare: { mudah: 0, sedang: 0, sulit: 0.5 } as Readonly<Record<ChallengeTier, number>>,
  /** One-star reviews added on failure (≈ −0.05 rating each with a full window). */
  failReviews: { mudah: 0, sedang: 1, sulit: 2 } as Readonly<Record<ChallengeTier, number>>,
  observeShare: 0.5,
  minTarget: 3,
} as const;

export interface TierOffer {
  readonly tier: ChallengeTier;
  /** Guests to serve before the rush ends. */
  readonly target: number;
  /** Walk-outs allowed; one more fails it. */
  readonly walkoutsAllowed: number;
  readonly reward: number;
  readonly stake: number;
  readonly failReviews: number;
}

export type ChallengeStatus = "offered" | "active" | "won" | "lost";

export interface RushChallenge {
  readonly rushId: RushId;
  readonly branch: BranchId;
  readonly offers: readonly TierOffer[];
  /** The stage that will overflow first under rush traffic. */
  readonly bottleneck: Bottleneck;
  readonly status: ChallengeStatus;
  /** The tier being played (Mudah in observe mode). */
  readonly tier: ChallengeTier | null;
  readonly observe: boolean;
  readonly served: number;
  readonly walkouts: number;
  /** Seconds left to pick a tier. */
  readonly decideLeft: number;
}

/** What a finished challenge pays or costs. */
export interface ChallengeResult {
  readonly money: number;
  /** The stake to give back (success, or a challenge cut short). */
  readonly stakeBack: number;
  readonly failReviews: number;
}

export interface OfferInput {
  readonly rushId: RushId;
  readonly branch: BranchId;
  readonly state: BranchState;
  readonly menu: MenuState;
  readonly bonus: number;
  readonly mods?: EventMods;
  /** The rush's rolled arrivals multiplier and its length. */
  readonly rushMult: number;
  readonly rushSec: number;
  /** The branch's net profit per minute, for rewards (§7.7). */
  readonly incomePerMin: number;
}

/** Guests per minute the branch serves with arrivals scaled by `trafficMult`, what limits it, and a guest's seat-to-pay time. */
function servedUnder(input: OfferInput, trafficMult: number): { served: number; bottleneck: Bottleneck; lagSec: number } {
  const p = branchParams(input.state, input.menu, input.branch, input.bonus, input.mods ?? NO_MODS);
  const t = throughput({ ...p, arrivalsPerMin: p.arrivalsPerMin * trafficMult });
  const bottleneck: Bottleneck = t.bottleneck === "closed" ? "arrivals" : t.bottleneck;
  const lagSec = SEAT_OVERHEAD_SEC + p.avgCookSec / Math.max(0.01, p.cookSpeed) + DELIVER_SEC / Math.max(0.01, p.staffSpeed) + EAT_SEC;
  return { served: t.served, bottleneck, lagSec };
}

/**
 * Guests expected to pay during the rush (§0.1 F: calibrated against the sim). A guest who
 * arrives in the rush pays one seat-to-pay time later, so for its first `lag` seconds the
 * branch still pays at its normal rate and only then at the rush rate.
 */
export function expectedRushServed(normalPerMin: number, rushPerMin: number, rushSec: number, lagSec: number): number {
  const lag = Math.min(lagSec, rushSec);
  return (normalPerMin * lag + rushPerMin * (rushSec - lag)) / 60;
}

function tierOffer(input: OfferInput, tier: ChallengeTier): TierOffer {
  const c = RUSH_CHALLENGE;
  const normal = servedUnder(input, 1);
  const rush = servedUnder(input, input.rushMult * c.traffic[tier]);
  const expected = expectedRushServed(normal.served, rush.served, input.rushSec, rush.lagSec);
  const target = Math.max(c.minTarget, Math.round(expected * c.targetFactor[tier]));
  const base = c.rewardMinutes * Math.max(c.rewardFloorPerMin, input.incomePerMin);
  return {
    tier,
    target,
    walkoutsAllowed: Math.floor(target * c.walkoutShare[tier]),
    reward: Math.round(base * c.moneyMult[tier]),
    stake: Math.round(base * c.stakeShare[tier]),
    failReviews: c.failReviews[tier],
  };
}

export function offerRushChallenge(input: OfferInput): RushChallenge {
  return {
    rushId: input.rushId,
    branch: input.branch,
    offers: RUSH_CHALLENGE.tiers.map((t) => tierOffer(input, t)),
    bottleneck: servedUnder(input, input.rushMult).bottleneck,
    status: "offered",
    tier: null,
    observe: false,
    served: 0,
    walkouts: 0,
    decideLeft: RUSH_CHALLENGE.decideSec,
  };
}

export function offerFor(c: RushChallenge, tier: ChallengeTier | null = c.tier): TierOffer | undefined {
  return c.offers.find((o) => o.tier === (tier ?? "mudah"));
}

/** Arrivals multiplier the sim applies to the rush for this challenge's tier. */
export function challengeTraffic(c: RushChallenge | null): number {
  return c && c.status === "active" && c.tier ? RUSH_CHALLENGE.traffic[c.tier] : 1;
}

function judge(c: RushChallenge): RushChallenge {
  const o = offerFor(c);
  if (c.status !== "active" || !o) return c;
  if (c.walkouts > o.walkoutsAllowed) return { ...c, status: "lost" };
  if (c.served >= o.target) return { ...c, status: "won" };
  return c;
}

/** The player picked a tier (or the clock ran out: `observe`). Counting so far is kept. */
export function startChallenge(c: RushChallenge, tier: ChallengeTier, observe = false): RushChallenge {
  if (c.status !== "offered") return c;
  return judge({ ...c, status: "active", tier: observe ? "mudah" : tier, observe, decideLeft: 0 });
}

/** Time passes while the card is up; at zero it runs in observe mode. */
export function tickChallenge(c: RushChallenge, dtSec: number): RushChallenge {
  if (c.status !== "offered") return c;
  const left = c.decideLeft - dtSec;
  return left > 0 ? { ...c, decideLeft: left } : startChallenge(c, "mudah", true);
}

/** Guests served and walk-outs during the rush; counted from the first second, judged once active. */
export function countChallenge(c: RushChallenge, served: number, walkouts: number): RushChallenge {
  if (c.status !== "offered" && c.status !== "active") return c;
  if (served === 0 && walkouts === 0) return c;
  return judge({ ...c, served: c.served + served, walkouts: c.walkouts + walkouts });
}

/** The rush ended: an unfinished challenge is lost (an unanswered card runs as observe first). */
export function endChallenge(c: RushChallenge): RushChallenge {
  const live = c.status === "offered" ? startChallenge(c, "mudah", true) : c;
  return live.status === "active" ? { ...live, status: "lost" } : live;
}

/** What a resolved challenge pays: reward and stake on a win, the tier's reviews on a loss. */
export function challengeResult(c: RushChallenge): ChallengeResult {
  const o = offerFor(c);
  if (!o || (c.status !== "won" && c.status !== "lost")) return { money: 0, stakeBack: 0, failReviews: 0 };
  if (c.observe) return { money: c.status === "won" ? Math.round(o.reward * RUSH_CHALLENGE.observeShare) : 0, stakeBack: 0, failReviews: 0 };
  return c.status === "won" ? { money: o.reward, stakeBack: o.stake, failReviews: 0 } : { money: 0, stakeBack: 0, failReviews: o.failReviews };
}

/** Pays the stake on accepting a tier; refused when the player can't cover it. */
export function payStake(s: GameState, amount: number): ActionResult {
  if (amount <= 0) return { ok: true, state: s };
  if (s.money < amount) return fail("noMoney");
  return { ok: true, state: { ...s, money: s.money - amount } };
}

/** Applies a result: the reward counts as earnings, the stake comes back as it was paid. */
export function applyChallengeResult(s: GameState, branch: BranchId, r: ChallengeResult): GameState {
  let g = r.money > 0 ? earn(s, r.money, 0) : s;
  if (r.stakeBack > 0) g = { ...g, money: g.money + r.stakeBack };
  if (r.failReviews > 0) g = recordReviews(g, branch, Array<number>(r.failReviews).fill(1));
  return g;
}
