/**
 * Explaining the economy (gameplay-loop.md §3.6, Tier 1h): what limits a warung, what a
 * purchase changes, what the coming week costs, and why a day's result differed from its
 * estimate. Pure: the HUD formats these into words.
 */
import { CLOCK } from "./calendar";
import { FACILITIES, type BranchId, type DishId, type FacilityId, type StaffRole } from "./data";
import { branchParams, missingToOpen, seatCounts, throughput, type MissingCode, type PriceTier, type Throughput } from "./economy";
import { branchDayGuests, chainDayNet } from "./estimate";
import type { BranchStatement, DayStatement } from "./ledger";
import { buyFacility, buyNextLot, fixedCostsPerDay, hire, setPriceTier, type ActionResult, type GameState } from "./state";

type Bottleneck = Throughput["bottleneck"];

/** What limits a branch right now, with the numbers that show it (§3.6 "What is limiting my warung?"). */
export type Limiter =
  | { readonly kind: "missing"; readonly what: MissingCode }
  | { readonly kind: "paused" }
  | { readonly kind: "price"; readonly bill: number; readonly budget: number; readonly lostPct: number }
  | { readonly kind: "arrivals"; readonly perMin: number }
  | { readonly kind: "seating"; readonly seats: number; readonly perMin: number }
  | { readonly kind: "kitchen"; readonly cookSec: number; readonly chefs: number; readonly perMin: number }
  | { readonly kind: "service"; readonly waiters: number; readonly perMin: number };

/** Guests turned away by price count as the limit once a meaningful share is lost. */
const PRICE_LIMIT = 0.9;

export function limiter(s: GameState, id: BranchId): Limiter | null {
  const b = s.branches[id];
  if (!b) return null;
  if (b.paused) return { kind: "paused" };
  const missing = missingToOpen(b)[0];
  if (missing) return { kind: "missing", what: missing };
  const p = branchParams(b, s.menu, id);
  const t = throughput(p);
  switch (t.bottleneck) {
    case "arrivals":
      return p.demandFactor < PRICE_LIMIT
        ? { kind: "price", bill: p.avgPrice * p.priceMult, budget: p.budget, lostPct: Math.round((1 - p.demandFactor) * 100) }
        : { kind: "arrivals", perMin: t.served };
    case "seating":
      return { kind: "seating", seats: seatCounts(b).total, perMin: t.served };
    case "kitchen":
      return { kind: "kitchen", cookSec: p.avgCookSec / p.cookSpeed, chefs: p.activeChefs, perMin: t.served };
    case "service":
      return { kind: "service", waiters: b.waiters, perMin: t.served };
    default:
      return null;
  }
}

/** Before → after for a purchase on the branch on screen (§3.6 "Every purchase answers four questions"). */
export interface Preview {
  readonly guests: readonly [number, number];
  /** The whole chain's net profit for a full game day. */
  readonly net: readonly [number, number];
  readonly bottleneck: readonly [Bottleneck, Bottleneck];
}

/** What a purchase would change; `after` is the state with the purchase made (money aside). */
export function preview(before: GameState, after: GameState, id: BranchId): Preview | null {
  const b0 = before.branches[id];
  const b1 = after.branches[id];
  if (!b0 || !b1) return null;
  const neck = (g: GameState, b: typeof b0): Bottleneck => throughput(branchParams(b, g.menu, id)).bottleneck;
  return {
    guests: [branchDayGuests(before, id), branchDayGuests(after, id)],
    net: [chainDayNet(before).kept, chainDayNet(after).kept],
    bottleneck: [neck(before, b0), neck(after, b1)],
  };
}

/** The one effect a purchase card shows (§3.7 U3): guests if it adds any, else profit if it adds some, else nothing. */
export type Effect = { readonly kind: "guests"; readonly n: number } | { readonly kind: "profit"; readonly money: number } | { readonly kind: "none" };

export function effectOf(p: Preview): Effect {
  // whole guests at each end, so the chip agrees with the "68 → 71" line behind ⓘ
  const n = Math.round(p.guests[1]) - Math.round(p.guests[0]);
  if (n >= 1) return { kind: "guests", n };
  const money = Math.round(p.net[1] - p.net[0]);
  return money > 0 ? { kind: "profit", money } : { kind: "none" };
}

const TIERS: readonly PriceTier[] = ["murah", "normal", "mahal"];

/** The chain's profit per day with this dish at each price tier at one branch (§5.4), whole rupiah. */
export function tierNets(s: GameState, id: BranchId, dish: DishId): Record<PriceTier, number> {
  const out: Record<PriceTier, number> = { murah: 0, normal: 0, mahal: 0 };
  for (const t of TIERS) {
    const r = setPriceTier(s, id, dish, t);
    out[t] = r.ok ? Math.round(chainDayNet(r.state).kept) : 0;
  }
  return out;
}

/**
 * The tier that earns the most (§3.7 U4 "paling untung" badge). On a tie the current tier
 * keeps it, so the badge never asks for a change that gains nothing; null when every tier
 * earns the same.
 */
export function bestTier(nets: Readonly<Record<PriceTier, number>>, current: PriceTier): PriceTier | null {
  const top = Math.max(...TIERS.map((t) => nets[t]));
  if (TIERS.every((t) => nets[t] === top)) return null;
  return nets[current] === top ? current : (TIERS.find((t) => nets[t] === top) ?? null);
}

/** A purchase on the Bangun, Staf or Tanah cards. */
export type Purchase = { readonly kind: "facility"; readonly id: FacilityId } | { readonly kind: "hire"; readonly id: StaffRole } | { readonly kind: "lot" };

/** Makes a purchase on a branch (state.ts rules; fails when it isn't allowed). */
export function buy(s: GameState, id: BranchId, p: Purchase): ActionResult {
  return p.kind === "facility" ? buyFacility(s, id, p.id) : p.kind === "hire" ? hire(s, id, p.id) : buyNextLot(s, id);
}

/**
 * The "Saran" card (§3.7 U3): the purchase that adds the most guests a day to this branch,
 * the cheaper one on a tie, whatever the cash (so the player can save for it). Null when
 * nothing adds a guest.
 */
export function suggestion(s: GameState, id: BranchId): Purchase | null {
  const rich: GameState = { ...s, money: Number.MAX_SAFE_INTEGER, recovery: null };
  const base = Math.round(branchDayGuests(rich, id));
  const all: Purchase[] = [...FACILITIES.map((f) => ({ kind: "facility", id: f.id }) as const), { kind: "hire", id: "chef" }, { kind: "hire", id: "waiter" }, { kind: "lot" }];
  let best: { p: Purchase; gain: number; cost: number } | null = null;
  for (const p of all) {
    const r = buy(rich, id, p);
    if (!r.ok) continue;
    const gain = Math.round(branchDayGuests(r.state, id)) - base;
    const cost = rich.money - r.state.money;
    if (gain >= 1 && (!best || gain > best.gain || (gain === best.gain && cost < best.cost))) best = { p, gain, cost };
  }
  return best?.p ?? null;
}

/** One day of the coming week's fixed costs (§3.6 "Where the money goes"). */
export interface ForecastDay {
  readonly day: number;
  readonly weekday: number;
  readonly fixed: number;
  /** The loan installment due when this day's books close (a Minggu), or 0. */
  readonly installment: number;
}

/**
 * The next `days` game days, starting with today's open books: each day's fixed running
 * costs at today's setup, and the loan installment on the Minggu. Guest-driven costs
 * (ingredients, overtime, cleaning) come off sales and aren't forecast.
 */
export function costForecast(s: GameState, days = 7): ForecastDay[] {
  const fixed = fixedCostsPerDay(s);
  const balances = s.loans.map((l) => (l.pending ? 0 : l.balance));
  const out: ForecastDay[] = [];
  for (let i = 0; i < days; i++) {
    const day = s.ledger.day + i;
    const weekday = (day - 1) % 7;
    let due = 0;
    s.loans.forEach((l, idx) => {
      const rem = balances[idx] ?? 0;
      if (rem <= 0) return;
      if (l.type === "online" || weekday === 6) {
        const pay = Math.min(l.installment, rem);
        due += pay;
        balances[idx] = rem - pay;
      }
    });
    out.push({ day, weekday, fixed, installment: due });
  }
  return out;
}

/** Why a closed day's actual result differed from its full-day estimate, biggest cause first. */
export type GapReason = "partDay" | "walkouts" | "busier" | "quieter";

/** How far apart estimate and actual must be (as a share of the estimate's sales) before a reason is given. */
const GAP_SHARE = 0.1;

/**
 * Explains a closed day against its estimate (§3.6 "Estimate vs actual"): the warung open
 * for only part of the day, guests walking out, or else a busier or quieter day than
 * average or a setup changed mid-day (the estimate uses the setup at closing). Null when
 * they agree.
 */
export function explainGap(st: DayStatement, walkouts: number): GapReason | null {
  if (st.estimate === undefined) return null;
  const lines = Object.values<BranchStatement>(st.branches);
  const sales = lines.reduce((s, b) => s + b.gross, 0);
  const scale = Math.max(Math.abs(st.estimate), sales, 1);
  if (Math.abs(st.net - st.estimate) < GAP_SHARE * scale) return null;
  const openShare = Math.max(0, ...lines.map((b) => b.openSec / CLOCK.dayLengthSec));
  if (st.net < st.estimate && openShare < 0.9) return "partDay";
  if (st.net < st.estimate && walkouts > 0) return "walkouts";
  return st.net > st.estimate ? "busier" : "quieter";
}
