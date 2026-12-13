/**
 * Zustand store for tycoon mode. Thin wrapper over the pure actions in
 * @game/tycoon/state — all rules live there.
 */

import { create } from "zustand";
import { BRANCHES, type BranchId, type DishId, type FacilityId, type StaffRole } from "@game/tycoon/data";
import { branchParams, ratePerMin, throughput, type MenuPaket, type PriceTier } from "@game/tycoon/economy";
import { cogsPerMin, recordTake } from "@game/tycoon/ledger";
import { loadTycoon, parseState, writeTycoon } from "@game/tycoon/save";
import { pullTycoonCloud, pushTycoonCloud } from "@sb/tycoonCloud";
import { syncLeaderboards } from "@sb/leaderboards";
import { dishStars, profitPoints } from "@game/tycoon/progression";
import { applyStart, type StartModeId } from "@game/tycoon/startModes";
import { applyRecoveryAction, rescueLoan, sellFacility, setPaused, type RecoveryAction } from "@game/tycoon/recovery";
import { gameTime, isNightPhase } from "@game/tycoon/calendar";
import { grantItem, type ShopItemId } from "@game/tycoon/shop";
import { pushProfile } from "@sb/profile";
import { emit } from "../ui/bus";
import {
  applyBankLoan,
  applyOfflineStock,
  applyOnlineLoan,
  buyFacility,
  buyNextLot,
  cancelPendingLoan,
  claimDaily,
  claimGoal,
  computeOffline,
  reputationUp,
  setProfile,
  addPoints,
  earn,
  earnTip,
  sell,
  hire,
  dismiss,
  initialState,
  repayLoan,
  setPriceTier,
  totalDebt,
  updateRecovery,
  openBranch,
  homeBranch,
  recordReviews,
  tickClock,
  addDayStats,
  branchMods,
  startDayNow,
  takeStock,
  takeStockBackground,
  setOrderPlan,
  emergencyBuy,
  recordMissed,
  launchCampaign,
  pauseCampaign,
  setOnMenu,
  setSpecial,
  setPakets,
  dishSplit,
  switchBranch,
  upgradeDish,
  type ActionResult,
  type Failure,
  type GameState,
  type OfflineResult,
} from "@game/tycoon/state";
import { updatePlayTime } from "@game/tycoon/statistics";
import { applySignature, applyStyle, buyStyle, deleteSignature, moveDecor, moveStove, moveTable, placeDecor, removeDecor, resetLayout, saveSignature } from "@game/tycoon/design";
import type { DecorId, DesignRoom, GridPt, StyleKind, TableRoom } from "@game/tycoon/designCatalog";
import { type DisasterEvent } from "@game/tycoon/disasters";
import type { OrderPlan } from "@game/tycoon/suppliers";
import type { T2Campaign } from "@game/tycoon/campaigns";
import { advanceSystems, type FatigueWarning, type LiveLoad } from "@game/tycoon/systems";
import { restBreak, treatTeam } from "@game/tycoon/staffCare";
import { readResume, writeResume } from "./resume";
import { applyChallengeResult, payStake, type ChallengeResult } from "@game/tycoon/rushChallenge";
import { claimMission, recordPlay, rerollMission, type MissionMetric, type PlayProgress } from "@game/tycoon/missions";

/** The welcome-back result (state.ts `computeOffline`): net per branch, never negative. */
export type OfflineReport = OfflineResult;

/** Show the welcome-back card when any open branch ran while the player was away, even at Rp0 (it says why). */
function pending(report: OfflineResult): OfflineResult | null {
  return Object.keys(report.branches).length > 0 ? report : null;
}

interface StoreShape {
  game: GameState;
  offline: OfflineReport | null;
  /** Last rejected action, for toasts. */
  lastError: { failure: Failure; at: number } | null;
  /** False while saves on this device are failing (the HUD warns; autosave keeps retrying). */
  localSaveOk: boolean;

  buyFacility: (id: FacilityId) => boolean;
  buyLot: () => boolean;
  hire: (role: StaffRole, candidateId?: string) => boolean;
  /** Repays one loan early (`id` defaults to the first active loan), if cash covers it (§7.3, §7.3.1). */
  repayLoan: (id?: string) => boolean;
  /** Cancels a pending Kredit Usaha bank loan before 06:00 payout (§7.3.1). */
  cancelPendingLoan: (id: string) => boolean;
  /** Applies for instant Pinjaman Online (§7.3.1). */
  applyOnlineLoan: (amount: number, tenorDays: 7 | 14) => boolean;
  /** Applies for Kredit Usaha bank loan (pours at 06:00 tomorrow, §7.3.1). */
  applyBankLoan: (amount: number, tenorWeeks: 4 | 8 | 12) => boolean;
  /** Takes the rescue loan when in recovery mode (§7.3). */
  rescueLoan: () => boolean;
  /** Sets a dish's price tier at the branch on screen (§5.4). */
  setPriceTier: (dish: DishId, tier: PriceTier) => boolean;
  /** Sells one level of a facility at the branch on screen for half its price (§7.2). */
  sellFacility: (id: FacilityId) => boolean;
  /** Closes a branch for now, or opens it again (§7.2). */
  setPaused: (branch: BranchId, paused: boolean) => boolean;
  /** Carries out one move from the recovery plan (§7.2). */
  recover: (action: RecoveryAction) => boolean;
  /** Lets one staff member of a role go at the branch on screen (keeps at least one). */
  dismiss: (role: StaffRole, staffId?: string) => boolean;
  upgradeDish: (id: DishId) => boolean;
  openBranch: (id: BranchId) => boolean;
  /** Travel to any location (owned or not). */
  switchBranch: (id: BranchId) => boolean;
  /** Go back to the last owned branch after visiting. */
  goHome: () => boolean;
  /** Last owned branch the player was at (not persisted). */
  lastOwned: BranchId | null;
  claimGoal: (id: string) => boolean;
  /** Claim a finished daily mission; the day's last claim also pays the all-done bonus. */
  claimMission: (metric: MissionMetric) => boolean;
  /** Use the day's free reroll on an unclaimed mission. */
  rerollMission: (metric: MissionMetric) => boolean;
  /** Sales from the scene: counts toward daily missions (`extra`: VIP and rush guests). */
  /** Guests at the branch on screen paid `amount` for food whose ingredients cost `cogs`. */
  /** `service` sums each paying guest's satisfaction and wait, for the shift report (§4). */
  earn: (amount: number, guests: number, extra?: PlayProgress, cogs?: number, service?: { satisfactionSum: number; waitTimeSum: number }) => void;
  /** Play progress that isn't money: dishes sold. */
  recordPlay: (p: PlayProgress) => void;
  /** Pay a rush challenge's stake on accepting it; false when the player can't cover it. */
  payStake: (amount: number) => boolean;
  /** Apply a resolved rush challenge in `branch`: reward, stake back, fail reviews. */
  settleChallenge: (branch: BranchId, result: ChallengeResult) => void;
  /** Advance the game clock by real seconds of play (calendar.ts). */
  tickClock: (realSec: number) => void;
  /** *Istirahat* in the closing card (§3.1): the clock holds in the closed window until *Lanjut*. Not saved. */
  nightHold: boolean;
  restNight: () => void;
  /** *Lanjut* in the closing card (§3.1): open at 06:00 now. */
  startDayNow: () => void;
  /** Walk-outs in the branch on screen, for today's counters. */
  recordWalkouts: (n: number) => void;
  /** Persiapan (§9): how much the branch on screen orders each night and from whom; tonight's order is redone in the closed window. */
  setOrderPlan: (plan: OrderPlan) => boolean;
  /** Puts a dish on or off the menu of the branch on screen (§8.4). */
  setOnMenu: (dish: DishId, on: boolean) => boolean;
  /** Sets the special of the branch on screen, or none (§8.4). */
  setSpecial: (dish: DishId | null) => boolean;
  /** Sets the menu combos (Paket: 1 main + 1 drink, §8.4) of the branch on screen. */
  setPakets: (pakets: readonly MenuPaket[]) => boolean;
  /** Launches a marketing campaign at the branch on screen (§7.4). */
  launchCampaign: (kind: T2Campaign) => boolean;
  /** Stops the active campaign early (§7.2 recovery). */
  pauseCampaign: () => boolean;
  /** *Beli darurat* (§9.1): ingredients for a few servings of a dish at once, at ×1.6. */
  emergencyBuy: (dish: DishId) => boolean;
  /** A guest at the branch on screen left because everything was sold out: counted as missed demand (§9). */
  recordMissed: () => void;
  /** A guest at the branch on screen orders `dish`: one serving leaves stock; false when sold out (§9). */
  takeStock: (dish: DishId) => boolean;
  /** Guest reviews from the branch on screen (1★ for each walk-out). */
  recordReviews: (stars: readonly number[]) => void;
  earnTip: (amount: number) => void;
  /** Background branches earn their estimated rate while you watch another. */
  tickBackground: (dtSec: number) => void;
  /** Update play time statistics. */
  tickPlayTime: (dtSec: number) => void;
  /** Advance events and daily missions: one state transition (gameplay-loop.md §0.1 B). */
  tickSystems: (live?: LiveLoad) => void;
  /** Rotate breaks in the branch on screen: one chef rests 30 s, fatigue falls, a burnout ends (§10.3.1). */
  restBreak: () => boolean;
  /** Treat the team in the branch on screen: a burnout's remaining time halves, for a price. */
  treatTeam: () => boolean;
  claimOffline: () => void;
  claimDaily: () => boolean;
  /** Apply a purchase the payment provider confirmed; returns the in-game money it gave. */
  grantPurchase: (id: ShopItemId) => number;
  /** Set the warung name and gender (first play, or editing later). */
  /** At first play, `start` picks the starting mode (§7.1); it is ignored once the warung has a profile. */
  setProfile: (name: string, gender: unknown, start?: { mode: StartModeId; debt: boolean }) => boolean;

  // restaurant customization (design/GAME_DESIGN.md), all on the active branch
  buyStyle: (kind: StyleKind, id: string) => boolean;
  applyStyle: (room: DesignRoom, kind: StyleKind, id: string) => boolean;
  moveTable: (room: TableRoom, index: number, to: GridPt) => boolean;
  moveStove: (index: number, x: number) => boolean;
  placeDecor: (id: DecorId, at: GridPt) => boolean;
  moveDecor: (index: number, at: GridPt) => boolean;
  removeDecor: (index: number) => boolean;
  resetLayout: (room: DesignRoom) => boolean;
  saveSignature: (name: string) => boolean;
  applySignature: (code: string) => boolean;
  deleteSignature: (code: string) => boolean;
}

export const useTycoon = create<StoreShape>((set, get) => {
  function apply(result: ActionResult): boolean {
    if (!result.ok) {
      set({ lastError: { failure: result, at: Date.now() } });
      return false;
    }
    const before = get().game.recovery;
    // a move that cut costs can end recovery (§7.2)
    const g = settle(updateRecovery(result.state, gameTime(result.state.worldMinutes).day, false));
    set({ game: g });
    if (before && !g.recovery) emit("recovery", { active: false });
    void persistTycoon();
    return true;
  }

  /** A successful purchase also counts toward daily missions. */
  function counted(result: ActionResult, p: PlayProgress): ActionResult {
    return result.ok ? { ok: true, state: recordPlay(result.state, p) } : result;
  }

  /** Celebrate any Juragan levels just reached, one celebration each. */
  function settle(g: GameState): GameState {
    let s = g;
    for (let up = reputationUp(s); up; up = reputationUp(s)) {
      s = up.state;
      emit("rep-up", { level: up.level });
    }
    return s;
  }

  return {
    game: initialState(),
    offline: null,
    lastError: null,
    localSaveOk: true,

    buyFacility: (id) => apply(counted(buyFacility(get().game, get().game.activeBranch, id), { upgrade: 1 })),
    buyLot: () => apply(counted(buyNextLot(get().game, get().game.activeBranch), { upgrade: 1 })),
    hire: (role, candidateId) => apply(counted(hire(get().game, get().game.activeBranch, role, candidateId), { upgrade: 1 })),
    dismiss: (role, staffId) => apply(dismiss(get().game, get().game.activeBranch, role, staffId)),
    repayLoan: (id) => apply(repayLoan(get().game, id)),
    cancelPendingLoan: (id) => apply(cancelPendingLoan(get().game, id)),
    applyOnlineLoan: (amount, tenorDays) => apply(applyOnlineLoan(get().game, amount, tenorDays)),
    applyBankLoan: (amount, tenorWeeks) => apply(applyBankLoan(get().game, amount, tenorWeeks)),
    rescueLoan: () => apply(rescueLoan(get().game)),
    sellFacility: (id) => apply(sellFacility(get().game, get().game.activeBranch, id)),
    setPriceTier: (dish, tier) => apply(setPriceTier(get().game, get().game.activeBranch, dish, tier)),
    setPaused: (branch, paused) => apply(setPaused(get().game, branch, paused)),
    recover: (action) => apply(applyRecoveryAction(get().game, action)),
    upgradeDish: (id) => {
      const before = dishStars(get().game.menu[id] ?? 0);
      const ok = apply(counted(upgradeDish(get().game, id), { cook: 1 }));
      const after = dishStars(get().game.menu[id] ?? 0);
      if (ok && after > before) emit("star-up", { dish: id, stars: after });
      return ok;
    },
    openBranch: (id) => apply(openBranch(get().game, id)),
    switchBranch: (id) => {
      const g = get().game;
      if (g.branches[g.activeBranch]) set({ lastOwned: g.activeBranch });
      return apply(switchBranch(g, id));
    },
    goHome: () => apply(switchBranch(get().game, homeBranch(get().game, get().lastOwned ?? undefined))),
    lastOwned: null,
    claimGoal: (id) => apply(claimGoal(get().game, id)),
    claimMission: (metric) => apply(claimMission(get().game, metric)),
    rerollMission: (metric) => apply(rerollMission(get().game, metric)),

    earn(amount, guests, extra = {}, cogs = 0, service) {
      const g = get().game;
      const sold = sell(g, g.activeBranch, amount, cogs, guests);
      set({ game: settle(addDayStats(recordPlay(sold, { ...extra, serve: guests, earn: amount, branch: g.activeBranch }), { served: guests, earned: amount, ...service })) });
    },

    payStake: (amount) => apply(payStake(get().game, amount)),
    nightHold: false,
    restNight: () => set({ nightHold: true }),
    startDayNow() {
      set({ nightHold: false, game: settle(startDayNow(get().game)) });
    },
    tickClock(realSec) {
      // resting holds the clock only while closed; a day never stops mid-service
      if (get().nightHold && gameTime(get().game.worldMinutes).phase === "tutup") return;
      const before = get().game.lastStatement;
      const beforeLoans = get().game.loans;
      const debtBefore = totalDebt(get().game);
      const recoveryBefore = get().game.recovery;
      // closing the books adds Juragan points, which can reach a level
      const g = settle(tickClock(get().game, realSec));
      set({ game: g });
      if (!recoveryBefore && g.recovery) emit("recovery", { active: true });
      else if (recoveryBefore && !g.recovery) emit("recovery", { active: false });
      const debtAfter = totalDebt(g);
      if (beforeLoans.length > 0 && debtAfter < debtBefore) {
        const diff = debtBefore - debtAfter;
        emit("loan", { kind: debtAfter <= 0 ? "repaid" : "paid", amount: diff, left: debtAfter });
      } else if (g.loans.some((l, i) => beforeLoans[i] && l.delaysLeft < beforeLoans[i].delaysLeft)) {
        const fam = g.loans.find((l) => l.type === "family");
        if (fam) emit("loan", { kind: "delayed", amount: Math.min(fam.installment, fam.balance), left: fam.balance });
      }
      if (g.lastStatement && g.lastStatement !== before) {
        emit("day-closed", { statement: g.lastStatement });
        void persistTycoon();
      }
    },
    setOrderPlan: (plan) => apply(setOrderPlan(get().game, get().game.activeBranch, plan)),
    emergencyBuy: (dish) => apply(emergencyBuy(get().game, get().game.activeBranch, dish)),
    launchCampaign: (kind) => apply(launchCampaign(get().game, get().game.activeBranch, kind)),
    pauseCampaign: () => apply(pauseCampaign(get().game, get().game.activeBranch)),
    setOnMenu: (dish, on) => apply(setOnMenu(get().game, get().game.activeBranch, dish, on)),
    setSpecial: (dish) => apply(setSpecial(get().game, get().game.activeBranch, dish)),
    setPakets: (pakets) => apply(setPakets(get().game, get().game.activeBranch, pakets)),
    recordMissed: () => set({ game: recordMissed(get().game, get().game.activeBranch) }),
    takeStock(dish) {
      const g = get().game;
      const r = takeStock(g, g.activeBranch, dish);
      if (r.state !== g) set({ game: r.state });
      return r.ok;
    },
    recordWalkouts(n) {
      if (n > 0) set({ game: addDayStats(get().game, { walkouts: n }) });
    },
    settleChallenge(branch, result) {
      set({ game: settle(applyChallengeResult(get().game, branch, result)) });
      void persistTycoon();
    },

    recordReviews(stars) {
      const g = get().game;
      const next = recordReviews(g, g.activeBranch, stars);
      if (next !== g) set({ game: next });
    },

    recordPlay(p) {
      const g = get().game;
      const next = recordPlay(g, { ...p, branch: g.activeBranch });
      if (next !== g) set({ game: next });
    },

    earnTip(amount) {
      set({ game: settle(recordPlay(earnTip(get().game, amount), { tips: 1, tipMoney: amount, branch: get().game.activeBranch })) });
    },

    tickBackground(dtSec) {
      let g = get().game;
      if (gameTime(g.worldMinutes).phase === "tutup") return;
      const isNight = isNightPhase(g.worldMinutes);
      const now = Date.now();
      let amount = 0;
      for (const def of BRANCHES) {
        const b = g.branches[def.id];
        if (!b || def.id === g.activeBranch) continue;
        const mods = branchMods(g, def.id, now);
        const gross = (ratePerMin(b, g.menu, def.id, 1, mods, isNight) / 60) * dtSec;
        if (gross <= 0) continue;
        // cash pays only what doesn't come from stock; stock taken is booked as it goes (§9)
        const cogs = (cogsPerMin(b, g.menu, def.id, mods, true, isNight) / 60) * dtSec;
        const p = branchParams(b, g.menu, def.id, 1, mods, isNight);
        const guests = (throughput(p).served / 60) * dtSec;
        // background guests aren't counted as served (as before); the ledger keeps them for cleaning
        g = takeStockBackground(recordTake(sell(g, def.id, gross, cogs, 0), def.id, { guests, dishes: dishSplit(b, g.menu, def.id, p, guests, gross) }), def.id, guests, p.dishWeights);
        amount += gross;
      }
      if (amount > 0) set({ game: settle(addDayStats(recordPlay(g, { earn: amount }), { earned: amount })) });
    },

    tickPlayTime(dtSec) {
      set({ game: updatePlayTime(get().game, dtSec) });
    },

    tickSystems(live) {
      const started: DisasterEvent[] = [];
      const warnings: FatigueWarning[] = [];
      set((st) => {
        const r = advanceSystems(st.game, Date.now(), Math.random, live);
        started.push(...r.started);
        warnings.push(...r.warnings);
        return r.state === st.game ? st : { game: r.state };
      });
      for (const e of started) emit("disaster", { type: e.type, branchId: e.branchId, endsAt: e.endsAt });
      for (const w of warnings) emit("fatigue", { branchId: w.branchId, level: w.level });
    },
    restBreak: () => apply(restBreak(get().game, get().game.activeBranch, Date.now())),
    treatTeam() {
      const g = get().game;
      const b = g.branches[g.activeBranch];
      return apply(treatTeam(g, g.activeBranch, Date.now(), b ? ratePerMin(b, g.menu, g.activeBranch) : 0));
    },

    claimOffline() {
      const report = get().offline;
      if (!report) return;
      // net profit while away counts toward the Juragan level like any other (§8.2);
      // deduct ingredients consumed by open branches while the player was away (§7.6, §9).
      const stocked = applyOfflineStock(get().game, report);
      set({ game: settle(addPoints(earn(stocked, report.amount, 0), profitPoints(report.amount))), offline: null });
      void persistTycoon();
    },
    claimDaily: () => apply(claimDaily(get().game)),
    setProfile(name, gender, start) {
      const g = get().game;
      // the starting mode is set up in the same step as the first profile, so a failed name changes nothing
      const ok = apply(setProfile(start ? applyStart(g, start.mode, start.debt) : g, name, gender));
      const p = get().game.profile;
      if (ok && p) void pushProfile(p);
      return ok;
    },
    grantPurchase(id) {
      const before = get().game.money;
      set({ game: settle(grantItem(get().game, id)) });
      void persistTycoon();
      return get().game.money - before;
    },
    buyStyle: (kind, id) => apply(buyStyle(get().game, kind, id)),
    applyStyle: (room, kind, id) => apply(applyStyle(get().game, get().game.activeBranch, room, kind, id)),
    moveTable: (room, index, to) => apply(moveTable(get().game, get().game.activeBranch, room, index, to)),
    moveStove: (index, x) => apply(moveStove(get().game, get().game.activeBranch, index, x)),
    placeDecor: (id, at) => apply(placeDecor(get().game, get().game.activeBranch, id, at)),
    moveDecor: (index, at) => apply(moveDecor(get().game, get().game.activeBranch, index, at)),
    removeDecor: (index) => apply(removeDecor(get().game, get().game.activeBranch, index)),
    resetLayout: (room) => apply(resetLayout(get().game, get().game.activeBranch, room)),
    saveSignature: (name) => apply(saveSignature(get().game, get().game.activeBranch, name)),
    applySignature: (code) => apply(applySignature(get().game, get().game.activeBranch, code)),
    deleteSignature: (code) => apply(deleteSignature(get().game, code)),
  };
});

/** Save on this device; signed-in players are also saved online (throttled, or now with `forceCloud`). */
export async function persistTycoon(forceCloud = false): Promise<boolean> {
  const g = { ...useTycoon.getState().game, lastOnlineAt: Date.now() };
  const saved = await writeTycoon(g);
  if (saved !== useTycoon.getState().localSaveOk) useTycoon.setState({ localSaveOk: saved });

  void syncLeaderboards(g);

  return pushTycoonCloud(g, forceCloud);
}

/** How long startup waits for the cloud before the game simply plays on (A2-001). */
export const CLOUD_TIMEOUT_MS = 8_000;
/** Retries for an unreachable cloud, spaced this far apart. */
export const CLOUD_RETRY_MS = 30_000;
const CLOUD_RETRIES = 2;

/** Resolves to `null` if `p` takes longer than `ms` or fails; never rejects. */
async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([p.catch(() => null), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** `lastOnlineAt` of the save this device started from; a cloud save must be newer to replace it. */
let bootSavedAt = 0;

/**
 * Loads this device's save and reload resume, never touching the network, so the game
 * can start at once (A2-001). Cloud sync follows in the background (`syncCloud`).
 */
export async function hydrateLocal(): Promise<void> {
  const stored = await loadTycoon();
  // a reload a moment ago kept a newer state than the last autosave (state/resume.ts)
  const resume = readResume();
  const kept = resume ? parseState(resume.game) : null;
  const local = kept && (!stored || kept.lastOnlineAt > stored.lastOnlineAt) ? kept : stored;
  if (!local) {
    void persistTycoon();
    return;
  }
  bootSavedAt = local.lastOnlineAt;
  const report = computeOffline(local, Date.now());
  useTycoon.setState({
    game: { ...local, lastOnlineAt: Date.now() },
    offline: pending(report),
  });
}

/**
 * Signs in and syncs the online save in the background with a timeout and retries. A newer
 * online save (another device) replaces this session's state with a notice; otherwise this
 * device's save goes online. Never blocks play, never throws.
 */
export async function syncCloud(signIn: () => Promise<void>, attempt = 0): Promise<void> {
  const signedIn = await withTimeout(signIn().then(() => true), CLOUD_TIMEOUT_MS);
  const online = signedIn ? await withTimeout(pullTycoonCloud(), CLOUD_TIMEOUT_MS) : null;
  if (!signedIn) {
    console.warn("[cloud] unreachable; playing on this device");
    if (attempt < CLOUD_RETRIES) setTimeout(() => void syncCloud(signIn, attempt + 1), CLOUD_RETRY_MS);
    return;
  }
  if (online && online.playedAt > bootSavedAt) {
    const saved = parseState(online.state);
    const report = computeOffline(saved, Date.now());
    bootSavedAt = online.playedAt;
    useTycoon.setState({ game: { ...saved, lastOnlineAt: Date.now() }, offline: pending(report) });
    emit("cloud-loaded", {});
  }
  // e.g. the first visit after a guest linked Google: their device save goes online now
  await withTimeout(persistTycoon(true), CLOUD_TIMEOUT_MS);
}

let autosaveStarted = false;

export function startAutosave(): void {
  if (autosaveStarted || typeof window === "undefined") return;
  autosaveStarted = true;
  window.setInterval(() => void persistTycoon(), 15_000);
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void persistTycoon();
  });
  window.addEventListener("pagehide", () => {
    // synchronous, so a reload can't cut it off the way it can the async save below
    writeResume({ ...useTycoon.getState().game, lastOnlineAt: Date.now() });
    void persistTycoon();
  });
}
