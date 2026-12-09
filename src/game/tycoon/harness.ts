/**
 * Economy harness (design/gdd/gameplay-loop.md §12.10, Tier 1a): a deterministic,
 * headless run of whole game days from a save, with a bot strategy spending the money.
 *
 * Each day is computed analytically, phase by phase (`ratePerMin` at the phase's
 * traffic, so seating and kitchen bottlenecks still apply), the same way background
 * branches earn. It leaves out rushes, tips, missions and the daily gift: it measures
 * the economy's own curve, not the bonuses on top of it.
 */
import { BRANCHES, DISHES, FACILITIES, type BranchId } from "./data";
import { missingToOpen, type MissingCode } from "./economy";
import { branchDayGross, chainDayNet, type DayResult } from "./estimate";

export { branchDayGross, type DayResult };
import { profitPoints } from "./progression";
import {
  buyFacility,
  buyNextLot,
  hire,
  addPoints,
  applyBankLoan,
  applyOnlineLoan,
  bankEligibility,
  disbursePendingLoans,
  openBranch,
  payDailyLoans,
  payInstallment,
  reputationUp,
  setPriceTier,
  totalDebt,
  upgradeDish,
  workingReserve,
  computeOffline,
  type ActionResult,
  type GameState,
} from "./state";

/** A day's money model: the harness asks it what a state takes in and keeps per day. */
export type DayModel = (s: GameState) => DayResult;

/** Today's economy: every rupiah of gross sales goes to cash (§7.0). */
export const grossModel: DayModel = (s) => {
  const gross = BRANCHES.reduce((sum, def) => sum + branchDayGross(s, def.id), 0);
  return { gross, kept: gross };
};

type Bought = { readonly state: GameState };

const OPEN_STEP: Record<MissingCode, (s: GameState, id: BranchId) => ActionResult> = {
  kitchen: (s, id) => buyFacility(s, id, "kitchen"),
  dining: (s, id) => buyFacility(s, id, "dining"),
  chef: (s, id) => hire(s, id, "chef"),
  waiter: (s, id) => hire(s, id, "waiter"),
};

/** Buys what an owned branch still lacks to open, as the first goals guide a player to. */
function openOwned(s: GameState): GameState {
  let g = s;
  for (const def of BRANCHES) {
    for (;;) {
      const b = g.branches[def.id];
      const next = b ? missingToOpen(b)[0] : undefined;
      if (!next) break;
      const r = OPEN_STEP[next](g, def.id);
      if (!r.ok) break;
      g = r.state;
    }
  }
  return g;
}

/** With the books (ledger.ts, Tier 1b): gross − ingredients and every running cost, as the ledger charges them. */
export const netModel: DayModel = chainDayNet;

/** Everything a player could buy right now, as tried actions. */
export function candidates(s: GameState): Bought[] {
  const out: ActionResult[] = [];
  for (const def of BRANCHES) {
    if (!s.branches[def.id]) {
      out.push(openBranch(s, def.id));
      continue;
    }
    for (const f of FACILITIES) out.push(buyFacility(s, def.id, f.id));
    out.push(buyNextLot(s, def.id), hire(s, def.id, "chef"), hire(s, def.id, "waiter"));
  }
  for (const d of DISHES) out.push(upgradeDish(s, d.id));
  // openBranch switches the active branch; keep the player where they were
  return out.flatMap((r) => (r.ok ? [{ ok: true as const, state: { ...r.state, activeBranch: s.activeBranch } }] : []));
}

/** A bot policy: given a state at the start of a day, what it buys. */
export type Strategy = (s: GameState, model: DayModel) => GameState;

/**
 * §12.10 strategy 2 ("rushes everything, no cost control"): buys the cheapest thing it
 * can afford, again and again, whether or not it pays back.
 */
export const buyCheapest: Strategy = (s) => {
  let g = openOwned(s);
  for (let i = 0; i < 200; i++) {
    const options = candidates(g);
    let best = options[0];
    if (!best) return g;
    for (const o of options) if (o.state.money > best.state.money) best = o;
    g = best.state;
  }
  return g;
};

/** Sets each branch's dish price tiers to whatever keeps the most per day (§5.4), one dish at a time. */
export function tuneTiers(s: GameState, model: DayModel): GameState {
  let g = s;
  for (const def of BRANCHES) {
    if (!g.branches[def.id]) continue;
    for (const d of DISHES) {
      if ((g.menu[d.id] ?? 0) <= 0) continue;
      let best = g;
      let bestKept = model(g).kept;
      for (const t of ["murah", "normal", "mahal"] as const) {
        const r = setPriceTier(g, def.id, d.id, t);
        if (!r.ok) continue;
        const kept = model(r.state).kept;
        if (kept > bestKept + 1) {
          best = r.state;
          bestKept = kept;
        }
      }
      g = best;
    }
  }
  return g;
}

/**
 * §12.10 strategy 6 ("one-branch optimiser"): buys whatever raises the kept money per
 * day the most per rupiah spent, while it pays back within `paybackDays`. With
 * `keepReserve` it never spends below the working-capital reserve (§7.1): strategy 3.
 */
export function bestPayback(paybackDays = 10, tiers = true, keepReserve = false): Strategy {
  return (s, model) => {
    let g = openOwned(s);
    if (tiers) g = tuneTiers(g, model);
    for (let i = 0; i < 200; i++) {
      const base = model(g).kept;
      let best: GameState | null = null;
      let bestScore = 0;
      for (const o of candidates(g)) {
        const cost = g.money - o.state.money;
        const gain = model(o.state).kept - base;
        if (cost <= 0 || gain <= 0 || cost / gain > paybackDays) continue;
        if (keepReserve && o.state.money < workingReserve(o.state)) continue;
        const score = gain / cost;
        if (score > bestScore) {
          bestScore = score;
          best = o.state;
        }
      }
      if (!best) return tiers ? tuneTiers(g, model) : g;
      g = best;
    }
    return tiers ? tuneTiers(g, model) : g;
  };
}

/** §12.10 strategy 3 ("conservative stock and staff"): pays back within 10 days and keeps the reserve. */
export const cautious: Strategy = bestPayback(10, true, true);

/**
 * §7.3.1 borrow-to-grow strategy: spends cash by `bestPayback`, and if an attractive expansion
 * still awaits (payback <= `maxPayback`), borrows from Kredit Usaha (when eligible) or Online
 * (if `useOnline` and gain easily covers cost) to unlock growth sooner.
 */
export function borrowToGrow(maxPayback = 12, useOnline = false): Strategy {
  const baseBuy = bestPayback(maxPayback, true, false);
  return (s, model) => {
    let g = baseBuy(s, model);
    // Find best currently unaffordable growth move by checking with virtual extra cash
    const probe = candidates({ ...g, money: g.money + 100_000_000 });
    const nowKept = model(g).kept;
    let topCost = 0;
    let topGain = 0;
    for (const o of probe) {
      const cost = g.money + 100_000_000 - o.state.money;
      const gain = model(o.state).kept - nowKept;
      if (cost > g.money && gain > 0 && cost / gain <= maxPayback && gain / cost > (topCost > 0 ? topGain / topCost : 0)) {
        topCost = cost;
        topGain = gain;
      }
    }
    if (topCost > g.money) {
      const need = topCost - g.money;
      const bank = bankEligibility(g);
      if (bank.eligible && bank.limit >= 100_000) {
        const take = Math.min(bank.limit, Math.max(100_000, Math.ceil(need / 100_000) * 100_000));
        const res = applyBankLoan(g, take, 8);
        if (res.ok) g = res.state;
      } else if (useOnline && !g.loans.some((l) => l.type === "online") && topGain * 7 > need * 1.3) {
        const res = applyOnlineLoan(g, 2_000_000, 7);
        if (res.ok) g = baseBuy(res.state, model);
      }
    }
    return g;
  };
}

/** One recorded day of a harness run. */
export interface HarnessDay {
  readonly day: number;
  readonly cash: number;
  /** Family loan still owed after the day (0 once repaid or with no loan). */
  readonly debt: number;
  readonly gross: number;
  readonly kept: number;
  readonly branches: number;
  readonly repLevel: number;
}

/**
 * Plays `days` game days from `start`: each day the strategy buys first, then the day
 * is earned and reputation levels (with their gifts) are claimed, as in play.
 */
export function runHarness(start: GameState, strategy: Strategy, days: number, model: DayModel = grossModel): HarnessDay[] {
  let g = start;
  const out: HarnessDay[] = [];
  for (let day = 1; day <= days; day++) {
    const played = playDay(g, strategy, model, day);
    g = played.state;
    out.push(played.record);
  }
  return out;
}

/** One played game day: morning loan disbursement, strategy buys, day net, daily/weekly installments, levels claimed. */
function playDay(start: GameState, strategy: Strategy, model: DayModel, day: number): { state: GameState; record: HarnessDay } {
  let g: GameState = { ...disbursePendingLoans(start, day), worldMinutes: 6 * 60 + (day - 1) * 1440 };
  g = strategy(g, model);
  const r = model(g);
  const net = Math.round(r.kept);
  // cash moves by what the day kept, losses included (earn() only adds); lifetime counts gross sales
  g = {
    ...g,
    money: g.money + net,
    lifetimeEarned: g.lifetimeEarned + Math.round(r.gross),
    recentNets: [...g.recentNets, net].slice(-7),
    openDays: r.gross > 0 ? g.openDays + 1 : g.openDays,
  };
  g = addPoints(g, profitPoints(r.kept)); // the Juragan level follows what the warung keeps (§8.2)
  g = payDailyLoans(g).state;
  if (day % 7 === 0) g = payInstallment(g, day).state; // day 7 is a Minggu: weekly installments (§7.3, §7.3.1)
  for (let up = reputationUp(g); up; up = reputationUp(g)) g = up.state;
  return { state: g, record: { day, cash: g.money, debt: totalDebt(g), gross: r.gross, kept: r.kept, branches: Object.keys(g.branches).length, repLevel: g.repClaimed } };
}

/**
 * Real days of a player's routine: each real day they play `playDays` game days (as
 * `runHarness` does), then leave the game closed for the rest of the day and collect what
 * it made offline (§7.6) when they come back. The game clock doesn't run offline, so
 * installments fall due only on played Minggus. `playDays` 0 is §12.10 strategy 7
 * ("heavy offline reliance"): open, collect, buy, close. Returns the cash after each real day.
 */
export function runRealDays(start: GameState, strategy: Strategy, realDays: number, playDays: number, model: DayModel = netModel): number[] {
  let g = start;
  let gameDay = 0;
  const out: number[] = [];
  for (let day = 1; day <= realDays; day++) {
    for (let i = 0; i < playDays; i++) g = playDay(g, strategy, model, ++gameDay).state;
    if (playDays === 0) g = strategy(g, model);
    const away = computeOffline({ ...g, lastOnlineAt: 0 }, 24 * 3_600_000);
    g = addPoints({ ...g, money: g.money + away.amount }, profitPoints(away.amount));
    out.push(g.money);
  }
  return out;
}
