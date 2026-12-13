/**
 * Local persistence for tycoon mode (IndexedDB via idb-keyval).
 * Loaded data is validated field-by-field; anything malformed falls back to
 * the starting value instead of crashing the game.
 */

import { get as idbGet, set as idbSet } from "idb-keyval";
import { BRANCHES, BRANCH_BY_ID, DISHES, STAFF_CONFIG, cityReleased, FACILITIES, LEGACY_BRANCH_IDS, LOTS, type BranchId, type DishId, type FacilityId, type StaffMember, type StaffRole, type StaffTrait } from "./data";
import { legacyMembers, staminaMax, withPeople, withRoster } from "./staff";
import { emptyBranch, type BranchState, type PriceTier } from "./economy";
import { DAILY_DAYS, NO_DAILY, PROFIT_PER_POINT, REP_MAX, addDays, repLevel, repThreshold, type DailyState } from "./progression";
import { SHOP_BY_ID } from "./shop";
import { parseProfile } from "./profile";
import { FAMILY_LOAN, START_BRANCH, initialState, makeFamilyLoan, type GameState, type Loan, type LoanType } from "./state";
import {
  DECOR_BY_ID,
  FINISH_BY_ID,
  FLOOR_BY_ID,
  FURNITURE_BY_ID,
  WALL_BY_ID,
  styleDef,
  type BranchLook,
  type DecorId,
  type FinishId,
  type FloorId,
  type FurnitureId,
  type GridPt,
  type Signature,
  type TableRoom,
  type WallId,
} from "./designCatalog";
import { validDecor } from "./layout";
import { DisasterType, type DisasterEvent } from "./disasters";
import { parseMissionDay } from "./missions";
import { RATING } from "./rating";
import { CLOCK, gameTime } from "./calendar";
import { emptyLedger, type BranchStatement, type BranchTake, type DayStatement, type DishTake, type Ledger } from "./ledger";
import { INGREDIENTS, type IngredientId, type StockBatch, type StockOutPolicy } from "./ingredients";
import { SUPPLIERS, type PurchaseOrder, type SupplierId } from "./suppliers";
import type { CampaignReport, RunningCampaign, T2Campaign } from "./campaigns";

const SAVE_KEY = "warung-mimpi:tycoon:v1";
/**
 * Save format version (design/gdd/gameplay-loop.md §0.1 E).
 * v2: dropped dynamic difficulty (`globalProgression`) and `lastDisasterCheck`; added
 * `eventCooldownUntil` and `nextEventCheckAt`; keeps branch satisfaction (until v4) and events.
 * v3: added `missions` (today's Misi Harian with targets, progress and claimed flags).
 * v4: branch `satisfaction` replaced by `reviews` (the last guest reviews; rating.ts).
 * v5: added the game clock `worldMinutes` and today's `dayStats` (calendar.ts).
 * v6: added `kitchenFatigue` per branch; events may carry `cookSpeed` and `treated` (§10.3.1).
 * v7: added `level10PlaySec`, the speed board's play-time clock (JUR-022).
 * v8: added the day's `ledger` (takings per branch) and the `lastStatement` (ledger.ts, §7).
 * v9: added `juraganPoints` (§8.2); an older save converts lifetime earnings at 1 point per Rp1,000, once.
 * v15: loans become a `loans: Loan[]` list (§7.3.1); adds `recentNets`, `openDays`, `bankSteps`, `bankLateDay`. Legacy `loan` migrates to `[loan]`.
 * v14: branches may carry ingredient `stock`, `incoming` orders and a `stockOutPolicy` (§9);
 *     takings may carry `waste`, a statement line `restock`, today's counters `soldOut`.
 *     A branch without `stock` isn't tracked yet and starts at its next close: no grant needed.
 *     Branches may carry an `orderPlan` (level and supplier, §9 Persiapan); missing = the default.
 *     Branches may carry a running `campaign` and the `lastCampaign` report (§7.4); takings `marketing`.
 *     Branches may carry a `menuPick` and a `special` (§8.4); takings per-dish `dishes`.
 * v16: branches keep their staff as people (§6.2); an older save's `chefs` and `waiters` headcounts become average workers at the old wages.
 * v13: branches may carry `priceTiers` per dish (§5.4); missing means Normal.
 * v12: added `recovery` (Mode Pemulihan, §7.2) and branches closed for now (`paused`).
 * v11: added the family `loan` (§7.3); an older save has none (it didn't start with one).
 * v10: the daily gift follows the calendar: `start`, `last`, the locked `week` and the `claimed` days (§7.7);
 *     an older claim count (`day`) becomes a calendar week.
 * Older saves parse through the same validators: missing fields take their defaults.
 */
export const TYCOON_SAVE_VERSION = 16;

interface SaveFile {
  readonly version: number;
  readonly state: GameState;
}

function num(v: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseBranch(raw: unknown): BranchState | undefined {
  if (!isRecord(raw)) return undefined;
  const facilities: Partial<Record<FacilityId, number>> = {};
  const rawFac = isRecord(raw.facilities) ? raw.facilities : {};
  for (const f of FACILITIES) {
    const lvl = Math.floor(num(rawFac[f.id], 0, 0, f.maxLevel));
    if (lvl > 0) facilities[f.id] = lvl;
  }
  const base: BranchState = {
    lots: Math.floor(num(raw.lots, 1, 1, LOTS.length)),
    facilities,
    chefs: Math.floor(num(raw.chefs, 0, 0, 100)),
    waiters: Math.floor(num(raw.waiters, 0, 0, 100)),
    ...(Array.isArray(raw.reviews) ? { reviews: parseReviews(raw.reviews) } : {}),
    ...(raw.homeKitchen === true ? { homeKitchen: true } : {}),
    ...(raw.paused === true ? { paused: true } : {}),
    ...parseTiers(raw.priceTiers),
    ...parseStock(raw.stock, raw.incoming, raw.stockOutPolicy),
    ...parseOrderPlan(raw.orderPlan),
    ...parseCampaigns(raw.campaign, raw.lastCampaign),
    ...parseMenuPick(raw.menuPick, raw.special),
    ...parsePakets(raw.pakets),
    ...(typeof raw.demand === "number" && Number.isFinite(raw.demand) && raw.demand >= 0 ? { demand: raw.demand } : {}),
  };
  const staffed = parseStaff(raw.staff, base);
  const look = parseLook(raw.look);
  if (!look) return staffed;
  // positions are re-checked against the layout rules; anything that no longer fits is dropped
  const withLook: BranchState = { ...staffed, look };
  return { ...withLook, look: { ...look, decor: validDecor(withLook) ?? [] } };
}

const TRAITS: ReadonlySet<string> = new Set(["cekatan", "ramah", "teliti", "kuat", "kalem", "pelupa", "none"]);
const SHIFTS: ReadonlySet<string> = new Set(["pagi", "sore", "larut", "penuh"]);

/** One person (§6.2); a broken one returns undefined and is dropped alone (§0.1 E). */
function parseMember(raw: unknown): StaffMember | undefined {
  if (!isRecord(raw) || typeof raw.id !== "string" || raw.id === "" || typeof raw.name !== "string") return undefined;
  if (typeof raw.role !== "string" || !(raw.role in STAFF_CONFIG.baseWage) || !isRecord(raw.stats) || !isRecord(raw)) return undefined;
  const st = raw.stats;
  if ([st.speed, st.skill, st.stamina, raw.baseWage].some((v) => typeof v !== "number" || !Number.isFinite(v))) return undefined;
  const stat = (v: unknown): number => Math.floor(num(v, 3, 1, 5));
  const m: StaffMember = {
    id: raw.id,
    name: raw.name,
    role: raw.role as StaffRole,
    stats: { speed: stat(st.speed), skill: stat(st.skill), stamina: stat(st.stamina) },
    level: Math.floor(num(raw.level, 1, 1, STAFF_CONFIG.maxLevel)),
    experience: num(raw.experience, 0),
    trait: (typeof raw.trait === "string" && TRAITS.has(raw.trait) ? raw.trait : "none") as StaffTrait,
    baseWage: num(raw.baseWage, 0),
    stamina: 0,
    morale: num(raw.morale, 70, 0, 100),
    hiredDay: Math.floor(num(raw.hiredDay, 1, 0)),
    shift: (typeof raw.shift === "string" && SHIFTS.has(raw.shift) ? raw.shift : "penuh") as StaffMember["shift"],
  };
  return { ...m, stamina: num(raw.stamina, staminaMax(m), 0, staminaMax(m)) };
}

/**
 * A branch's people. An old save has only headcounts: they become average workers at the old
 * wages. A broken person is dropped alone, and the headcounts the save stated are never undercut.
 */
function parseStaff(rawStaff: unknown, base: BranchState): BranchState {
  if (!Array.isArray(rawStaff)) return withPeople(base);
  const seen = new Set<string>();
  const people: StaffMember[] = [];
  for (const r of rawStaff) {
    const m = parseMember(r);
    if (m && !seen.has(m.id)) {
      seen.add(m.id);
      people.push(m);
    }
  }
  for (const role of ["chef", "waiter"] as const) {
    const missing = (role === "chef" ? base.chefs : base.waiters) - people.filter((m) => m.role === role).length;
    if (missing <= 0) continue;
    const add = legacyMembers(role, missing, seen);
    for (const m of add) seen.add(m.id);
    people.push(...add);
  }
  return withRoster(base, people);
}

const STORAGE: ReadonlySet<string> = new Set(["kering", "dingin", "beku"]);
const POLICIES: ReadonlySet<string> = new Set(["stop_selling", "substitute", "limit", "emergency_buy"]);
const ORDER_STATUS: ReadonlySet<string> = new Set(["pending", "late"]);

/**
 * A branch's stock (§9): each batch and order is checked alone and an invalid one is
 * dropped by itself (§0.1 E). `stock` is kept even when empty: an empty shelf is tracked.
 */
function parseStock(rawStock: unknown, rawIncoming: unknown, rawPolicy: unknown): Pick<BranchState, "stock" | "incoming" | "stockOutPolicy"> {
  const fin = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isFinite(v) && v >= min;
  const ing = (v: unknown): v is IngredientId => typeof v === "string" && v in INGREDIENTS;
  const out: { stock?: StockBatch[]; incoming?: PurchaseOrder[]; stockOutPolicy?: Partial<Record<DishId, StockOutPolicy>> } = {};
  if (Array.isArray(rawStock)) {
    out.stock = rawStock.filter(isRecord).flatMap((b): StockBatch[] =>
      ing(b.ingredientId) && fin(b.quantity) && b.quantity > 0 && fin(b.quality) && fin(b.receivedDay) && fin(b.expiresDay) && fin(b.unitCost) && typeof b.storageType === "string" && STORAGE.has(b.storageType)
        ? [{ ingredientId: b.ingredientId, quantity: b.quantity, quality: Math.min(1, b.quality), receivedDay: b.receivedDay, expiresDay: b.expiresDay, storageType: b.storageType as StockBatch["storageType"], unitCost: b.unitCost }]
        : [],
    );
  }
  if (Array.isArray(rawIncoming)) {
    const orders = rawIncoming.filter(isRecord).flatMap((o): PurchaseOrder[] =>
      typeof o.orderId === "string" && typeof o.supplierId === "string" && o.supplierId in SUPPLIERS && ing(o.ingredientId) && fin(o.qty) && fin(o.unitPrice) && fin(o.totalCost) && fin(o.orderedDay) && fin(o.expectedDeliveryDay) && typeof o.status === "string" && ORDER_STATUS.has(o.status)
        ? [{ orderId: o.orderId, supplierId: o.supplierId as SupplierId, ingredientId: o.ingredientId, qty: o.qty, unitPrice: o.unitPrice, totalCost: o.totalCost, orderedDay: o.orderedDay, expectedDeliveryDay: o.expectedDeliveryDay, status: o.status as PurchaseOrder["status"] }]
        : [],
    );
    if (orders.length > 0) out.incoming = orders;
  }
  if (isRecord(rawPolicy)) {
    const p: Partial<Record<DishId, StockOutPolicy>> = {};
    for (const d of DISHES) {
      const v = rawPolicy[d.id];
      if (typeof v === "string" && POLICIES.has(v)) p[d.id] = v as StockOutPolicy;
    }
    if (Object.keys(p).length > 0) out.stockOutPolicy = p;
  }
  return out;
}

/** A branch's chosen menu and special (§8.4): known dishes only; the special must be on the menu when there's a pick. */
function parseMenuPick(rawPick: unknown, rawSpecial: unknown): Pick<BranchState, "menuPick" | "special"> {
  const known = (v: unknown): v is DishId => typeof v === "string" && DISHES.some((d) => d.id === v);
  const pick = Array.isArray(rawPick) ? [...new Set(rawPick.filter(known))] : null;
  const out: { menuPick?: DishId[]; special?: DishId } = {};
  if (pick && pick.length > 0) out.menuPick = pick;
  if (known(rawSpecial) && (!out.menuPick || out.menuPick.includes(rawSpecial))) out.special = rawSpecial;
  return out;
}

/** Validated menu combos (§8.4): up to 3 main+drink pairs using known dish ids. */
function parsePakets(raw: unknown): Pick<BranchState, "pakets"> {
  if (!Array.isArray(raw)) return {};
  const known = (v: unknown): v is DishId => typeof v === "string" && DISHES.some((d) => d.id === v);
  const pakets = raw
    .filter((p): p is { main: DishId; drink: DishId } => isRecord(p) && known(p.main) && known(p.drink))
    .map((p) => ({ main: p.main, drink: p.drink }))
    .slice(0, 3);
  return pakets.length > 0 ? { pakets } : {};
}

/** A branch's running campaign and last report (§7.4), each dropped alone when invalid. */
function parseCampaigns(rawRun: unknown, rawLast: unknown): Pick<BranchState, "campaign" | "lastCampaign"> {
  const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const kind = (v: unknown): v is T2Campaign => v === "spanduk" || v === "promo_medsos";
  const out: { campaign?: RunningCampaign; lastCampaign?: CampaignReport } = {};
  if (isRecord(rawRun) && kind(rawRun.id) && fin(rawRun.startDay) && fin(rawRun.endDay) && fin(rawRun.strength) && fin(rawRun.cost) && fin(rawRun.extraGuests) && fin(rawRun.contribution)) {
    out.campaign = {
      id: rawRun.id,
      startDay: rawRun.startDay,
      endDay: rawRun.endDay,
      strength: Math.min(1, Math.max(0, rawRun.strength)),
      ...(fin(rawRun.viralDay) ? { viralDay: rawRun.viralDay } : {}),
      cost: rawRun.cost,
      extraGuests: rawRun.extraGuests,
      contribution: rawRun.contribution,
    };
  }
  if (isRecord(rawLast) && kind(rawLast.id) && fin(rawLast.endDay) && fin(rawLast.cost) && fin(rawLast.extraGuests) && fin(rawLast.contribution)) {
    out.lastCampaign = { id: rawLast.id, endDay: rawLast.endDay, cost: rawLast.cost, extraGuests: rawLast.extraGuests, contribution: rawLast.contribution };
  }
  return out;
}

/** The branch's Persiapan order plan (§9); anything unknown keeps the default. */
function parseOrderPlan(raw: unknown): Pick<BranchState, "orderPlan"> {
  if (!isRecord(raw)) return {};
  const level = raw.level === "hemat" || raw.level === "seimbang" || raw.level === "aman" ? raw.level : null;
  const supplier = raw.supplier === "agen" || raw.supplier === "pasar" ? raw.supplier : null;
  return level && supplier ? { orderPlan: { level, supplier } } : {};
}

const TIERS: ReadonlySet<string> = new Set(["murah", "mahal"]);

/** Known dishes at a non-Normal tier (§5.4); nothing when none. */
function parseTiers(raw: unknown): { priceTiers?: Partial<Record<DishId, PriceTier>> } {
  if (!isRecord(raw)) return {};
  const out: Partial<Record<DishId, PriceTier>> = {};
  for (const d of DISHES) {
    const v = raw[d.id];
    if (typeof v === "string" && TIERS.has(v)) out[d.id] = v as PriceTier;
  }
  return Object.keys(out).length > 0 ? { priceTiers: out } : {};
}

/** Whole stars 1–5, newest last, at most `RATING.window`. */
function parseReviews(raw: readonly unknown[]): number[] {
  return raw.filter((v): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5).slice(-RATING.window);
}

/** Keeps only known style ids and well-formed positions; null when there is nothing to keep. */
function parseLook(raw: unknown): BranchLook | null {
  if (!isRecord(raw)) return null;
  const pick = <K extends string, V extends string>(rec: unknown, keys: readonly K[], ok: (v: string) => v is V): Partial<Record<K, V>> => {
    const out: Partial<Record<K, V>> = {};
    if (!isRecord(rec)) return out;
    for (const k of keys) {
      const v = rec[k];
      if (typeof v === "string" && ok(v)) out[k] = v;
    }
    return out;
  };
  const isFloor = (v: string): v is FloorId => Object.prototype.hasOwnProperty.call(FLOOR_BY_ID, v);
  const isWall = (v: string): v is WallId => Object.prototype.hasOwnProperty.call(WALL_BY_ID, v);
  const isSet = (v: string): v is FurnitureId => Object.prototype.hasOwnProperty.call(FURNITURE_BY_ID, v);
  const pts = (v: unknown): GridPt[] =>
    Array.isArray(v)
      ? v.filter((p): p is GridPt => isRecord(p) && Number.isFinite(p.x) && Number.isFinite(p.y)).map((p) => ({ x: Number(p.x), y: Number(p.y) })).slice(0, 12)
      : [];
  const rooms = ["kitchen", "dining", "vip", "terrace"] as const;
  const tableRooms = ["dining", "vip", "terrace"] as const;
  const tables: Partial<Record<TableRoom, GridPt[]>> = {};
  if (isRecord(raw.tables)) for (const r of tableRooms) if (Array.isArray(raw.tables[r])) tables[r] = pts(raw.tables[r]);
  const decor = Array.isArray(raw.decor)
    ? raw.decor
        .filter(
          (d): d is { id: DecorId; x: number; y: number } =>
            isRecord(d) && typeof d.id === "string" && Object.prototype.hasOwnProperty.call(DECOR_BY_ID, d.id) && Number.isFinite(d.x) && Number.isFinite(d.y),
        )
        .map((d) => ({ id: d.id, x: d.x, y: d.y }))
        .slice(0, 200)
    : [];
  const finish = typeof raw.finish === "string" && Object.prototype.hasOwnProperty.call(FINISH_BY_ID, raw.finish) ? (raw.finish as FinishId) : undefined;
  const stoves = Array.isArray(raw.stoves) ? raw.stoves.filter((x): x is number => typeof x === "number" && Number.isFinite(x)).slice(0, 12) : undefined;
  return {
    floors: pick(raw.floors, rooms, isFloor),
    walls: pick(raw.walls, rooms, isWall),
    furniture: pick(raw.furniture, tableRooms, isSet),
    ...(finish ? { finish } : {}),
    tables,
    ...(stoves ? { stoves } : {}),
    decor,
  };
}

export function parseState(raw: unknown, now: number = Date.now()): GameState {
  const base = initialState(now);
  if (!isRecord(raw)) return base;

  const branches: Partial<Record<BranchId, BranchState>> = {};
  const rawBranches = isRecord(raw.branches) ? raw.branches : {};
  for (const def of BRANCHES) {
    const b = parseBranch(rawBranches[def.id]);
    if (b) branches[def.id] = b;
  }
  // v1 saves keyed branches by city; move them to that city's first location.
  for (const [legacy, id] of Object.entries(LEGACY_BRANCH_IDS)) {
    const b = parseBranch(rawBranches[legacy]);
    if (b && !branches[id]) branches[id] = b;
  }
  if (Object.keys(branches).length === 0) branches[START_BRANCH] = emptyBranch();

  const menu: Partial<Record<DishId, number>> = {};
  const rawMenu = isRecord(raw.menu) ? raw.menu : {};
  for (const d of DISHES) {
    const lvl = Math.floor(num(rawMenu[d.id], 0, 0, 100));
    if (lvl > 0) menu[d.id] = lvl;
  }
  if (Object.keys(menu).length === 0) Object.assign(menu, base.menu);

  const rawActive = typeof raw.activeBranch === "string" ? (LEGACY_BRANCH_IDS[raw.activeBranch] ?? raw.activeBranch) : "";
  // Any real location is fine: the player may have been visiting one they don't own.
  // A city that is "coming soon" can't be stood in, so such saves wake up at home.
  const active =
    BRANCHES.find((b) => b.id === rawActive && cityReleased(b.city)) ?? BRANCHES.find((b) => branches[b.id] && cityReleased(b.city));
  const claimed = Array.isArray(raw.claimedGoals)
    ? raw.claimedGoals.filter((g): g is string => typeof g === "string")
    : [];

  const lifetimeEarned = num(raw.lifetimeEarned, 0, 0, Number.MAX_VALUE);
  // Saves from before reputation start at their current level, so no burst of back-dated gifts.
  const repClaimed = Math.floor(num(raw.repClaimed, repLevel(lifetimeEarned / PROFIT_PER_POINT), 1, REP_MAX));
  const daily = parseDaily(isRecord(raw.daily) ? raw.daily : {});

  return {
    money: num(raw.money, base.money, -Number.MAX_VALUE, Number.MAX_VALUE),
    lifetimeEarned,
    customersServed: Math.floor(num(raw.customersServed, 0)),
    activeBranch: active?.id ?? START_BRANCH,
    branches,
    menu,
    claimedGoals: claimed,
    lastOnlineAt: num(raw.lastOnlineAt, now, 0, now),
    repClaimed,
    daily,
    profile: parseProfile(raw.profile),
    iapOwned: Array.isArray(raw.iapOwned) ? raw.iapOwned.filter((v): v is string => typeof v === "string" && v in SHOP_BY_ID) : [],
    // bought looks, kept only when they still exist in the catalog
    styles: Array.isArray(raw.styles)
      ? [
          ...new Set(
            raw.styles.filter((v): v is string => {
              if (typeof v !== "string") return false;
              const [kind, id] = v.split(":");
              return (kind === "floor" || kind === "wall" || kind === "furniture" || kind === "finish") && id !== undefined && styleDef(kind, id) !== undefined;
            }),
          ),
        ]
      : [],
    signatures: Array.isArray(raw.signatures)
      ? raw.signatures.filter((v): v is Signature => {
          if (!isRecord(v)) return false;
          return (
            typeof v.name === "string" &&
            typeof v.code === "string" &&
            typeof v.createdAt === "number" &&
            (v.look === undefined || isRecord(v.look))
          );
        })
      : [],
    stats: parseStatistics(raw.stats),
    sessionStartedAt: num(raw.sessionStartedAt, now, 0, now),
    activeDisasters: parseEvents(raw.activeDisasters, branches, now),
    eventCooldownUntil: parseCooldowns(raw.eventCooldownUntil, now),
    nextEventCheckAt: num(raw.nextEventCheckAt, now, 0, Number.MAX_SAFE_INTEGER),
    missions: parseMissionDay(raw.missions),
    ...parseClock(raw.worldMinutes, raw.dayStats),
    kitchenFatigue: parseFatigue(raw.kitchenFatigue, branches),
    // unknown for saves from before v7: those never post a speed time (they can't prove one)
    level10PlaySec: typeof raw.level10PlaySec === "number" && Number.isFinite(raw.level10PlaySec) && raw.level10PlaySec >= 0 ? raw.level10PlaySec : null,
    ...parseBooks(raw.ledger, raw.lastStatement, branches, num(raw.worldMinutes, CLOCK.startMinutes, CLOCK.startMinutes, Number.MAX_SAFE_INTEGER)),
    juraganPoints: parsePoints(raw.juraganPoints, lifetimeEarned, repClaimed),
    loans: parseLoans(raw.loans, raw.loan),
    recentNets: Array.isArray(raw.recentNets)
      ? raw.recentNets.filter((v): v is number => typeof v === "number" && Number.isFinite(v)).slice(-7)
      : [],
    openDays: typeof raw.openDays === "number" && Number.isInteger(raw.openDays) && raw.openDays >= 0 ? raw.openDays : 0,
    bankSteps: typeof raw.bankSteps === "number" && Number.isInteger(raw.bankSteps) && raw.bankSteps >= 0 ? Math.min(3, raw.bankSteps) : 0,
    bankLateDay: typeof raw.bankLateDay === "number" && Number.isInteger(raw.bankLateDay) && raw.bankLateDay >= 1 ? raw.bankLateDay : null,
    recovery: isRecord(raw.recovery) && typeof raw.recovery.since === "number" && Number.isFinite(raw.recovery.since) ? { since: raw.recovery.since, rescueUsed: raw.recovery.rescueUsed === true } : null,
  };
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The daily gift week. A save from before v9 counted claims (`day`, `last`): its week is
 * taken to have started `day − 1` days before the last claim, with those days claimed.
 */
function parseDaily(raw: Record<string, unknown>): DailyState {
  const key = (v: unknown): string | null => (typeof v === "string" && DATE_KEY.test(v) ? v : null);
  const last = key(raw.last);
  const week =
    Array.isArray(raw.week) && raw.week.length === DAILY_DAYS && raw.week.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0)
      ? (raw.week as number[])
      : null;
  if (Array.isArray(raw.claimed)) {
    const claimed = [...new Set(raw.claimed.filter((v): v is number => Number.isInteger(v) && v >= 0 && v < DAILY_DAYS))];
    return { start: key(raw.start), last, week, claimed };
  }
  const day = Math.floor(num(raw.day, 0, 0, DAILY_DAYS));
  if (last === null || day === 0) return { ...NO_DAILY, last };
  return { start: addDays(last, -(day - 1)), last, week, claimed: Array.from({ length: day }, (_, i) => i) };
}

/** Loan types supported in the current build (§7.3, §7.3.1). */
const LOAN_TYPES: ReadonlySet<string> = new Set(["family", "bank", "online", "rescue"]);

/** A loan with a positive balance and installment; anything else is skipped. */
function parseLoan(raw: unknown, fallbackId = "family"): Loan | null {
  if (!isRecord(raw)) return null;
  const { id, principal, balance, installment, delaysLeft, type, unbilledInterest, daysLeft, overdue, chargesAccrued, lateFees, pending, approvedDay } = raw;
  if (typeof balance !== "number" || !Number.isFinite(balance) || balance <= 0) return null;
  if (typeof installment !== "number" || !Number.isFinite(installment) || installment <= 0) return null;
  const delays = typeof delaysLeft === "number" && Number.isInteger(delaysLeft) ? Math.min(FAMILY_LOAN.delaysLeft, Math.max(0, delaysLeft)) : 0;
  const loanType: LoanType = typeof type === "string" && LOAN_TYPES.has(type) ? (type as LoanType) : "family";
  const loanId = typeof id === "string" && id.length > 0 ? id : fallbackId;
  const nom = typeof principal === "number" && Number.isFinite(principal) && principal > 0 ? principal : balance;
  const optNum = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
  const optInt = (v: unknown): number | undefined => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : undefined);
  const unbilled = optNum(unbilledInterest);
  const days = optInt(daysLeft);
  const od = optNum(overdue);
  const charges = optNum(chargesAccrued);
  const fees = optNum(lateFees);
  const base: Loan = loanType === "family" && typeof principal !== "number" ? makeFamilyLoan(balance, installment, delays, loanId) : { id: loanId, type: loanType, principal: nom, balance, installment, delaysLeft: delays };
  return {
    ...base,
    ...(unbilled !== undefined ? { unbilledInterest: unbilled } : {}),
    ...(days !== undefined ? { daysLeft: days } : {}),
    ...(od !== undefined ? { overdue: od } : {}),
    ...(charges !== undefined ? { chargesAccrued: charges } : {}),
    ...(fees !== undefined ? { lateFees: fees } : {}),
    ...(pending === true ? { pending: true } : {}),
    ...(typeof approvedDay === "number" && Number.isInteger(approvedDay) && approvedDay >= 1 ? { approvedDay } : {}),
  };
}

/** Parses `loans[]` or migrates legacy single `loan` (§7.3.1 v15). */
function parseLoans(rawLoans: unknown, rawLegacy: unknown): Loan[] {
  if (Array.isArray(rawLoans)) {
    const out: Loan[] = [];
    for (let i = 0; i < rawLoans.length; i++) {
      const l = parseLoan(rawLoans[i], `loan-${i}`);
      if (l) out.push(l);
    }
    return out;
  }
  const legacy = parseLoan(rawLegacy, "family");
  return legacy ? [legacy] : [];
}

/**
 * Juragan points. A save from before v9 converts lifetime earnings at 1 point per Rp1,000,
 * and never below the level it already celebrated, so nobody loses a level.
 */
function parsePoints(raw: unknown, lifetimeEarned: number, repClaimed: number): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) return raw;
  return Math.max(lifetimeEarned / PROFIT_PER_POINT, repThreshold(repClaimed));
}

/** Takings with finite, non-negative numbers, or null. */
function parseTake(v: unknown): BranchTake | null {
  if (!isRecord(v)) return null;
  const n = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
  const [gross, cogs, tips, guests] = [n(v.gross), n(v.cogs), n(v.tips), n(v.guests)];
  if (gross === null || cogs === null || tips === null || guests === null) return null;
  const waste = n(v.waste);
  const missed = n(v.missed);
  const marketing = n(v.marketing);
  const dishes: Partial<Record<DishId, DishTake>> = {};
  if (isRecord(v.dishes)) {
    for (const d of DISHES) {
      const t = v.dishes[d.id];
      if (isRecord(t) && n(t.n) !== null && n(t.gross) !== null) dishes[d.id] = { n: t.n as number, gross: t.gross as number };
    }
  }
  const openSec = n(v.openSec) ?? 0;
  const nightSec = n(v.nightSec);
  return {
    gross,
    cogs,
    tips,
    guests,
    openSec,
    ...(nightSec ? { nightSec } : {}),
    ...(waste ? { waste } : {}),
    ...(missed ? { missed } : {}),
    ...(marketing ? { marketing } : {}),
    ...(Object.keys(dishes).length > 0 ? { dishes } : {}),
  };
}

/**
 * The open day's books and the last statement. A save from before v8 (or a broken ledger)
 * opens a ledger for the day on the clock, or for tomorrow if it was saved after closing,
 * so loading never charges a day the player didn't see.
 */
function parseBooks(
  rawLedger: unknown,
  rawStatement: unknown,
  branches: Partial<Record<BranchId, BranchState>>,
  worldMinutes: number,
): Pick<GameState, "ledger" | "lastStatement"> {
  const t = gameTime(worldMinutes);
  const fresh = emptyLedger(t.phase === "tutup" ? t.day + 1 : t.day);
  let ledger: Ledger = fresh;
  if (isRecord(rawLedger) && typeof rawLedger.day === "number" && Number.isInteger(rawLedger.day) && rawLedger.day >= fresh.day - 1 && rawLedger.day <= fresh.day && isRecord(rawLedger.branches)) {
    const takes: Partial<Record<BranchId, BranchTake>> = {};
    for (const [id, v] of Object.entries(rawLedger.branches)) {
      const take = parseTake(v);
      if (take && branches[id as BranchId]) takes[id as BranchId] = take;
    }
    ledger = { day: rawLedger.day, branches: takes };
  }
  let lastStatement: DayStatement | null = null;
  if (isRecord(rawStatement) && typeof rawStatement.day === "number" && typeof rawStatement.net === "number" && Number.isFinite(rawStatement.net) && isRecord(rawStatement.branches)) {
    const lines: Partial<Record<BranchId, BranchStatement>> = {};
    for (const [id, v] of Object.entries(rawStatement.branches)) {
      const take = parseTake(v);
      if (!take || !isRecord(v) || !BRANCH_BY_ID[id as BranchId]) continue;
      const cost = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0);
      const net = typeof v.net === "number" && Number.isFinite(v.net) ? v.net : 0;
      const [restock, fees, permits, electricity] = [cost(v.restock), cost(v.fees), cost(v.permits), cost(v.electricity)];
      lines[id as BranchId] = {
        ...take,
        wages: cost(v.wages),
        rent: cost(v.rent),
        utilities: cost(v.utilities),
        maintenance: cost(v.maintenance),
        cleaning: cost(v.cleaning),
        net,
        ...(electricity > 0 ? { electricity } : {}),
        ...(restock > 0 ? { restock } : {}),
        ...(fees > 0 ? { fees } : {}),
        ...(permits > 0 ? { permits } : {}),
      };
    }
    const estimate = typeof rawStatement.estimate === "number" && Number.isFinite(rawStatement.estimate) ? rawStatement.estimate : undefined;
    lastStatement = { day: rawStatement.day, branches: lines, net: rawStatement.net, ...(estimate === undefined ? {} : { estimate }) };
  }
  return { ledger, lastStatement };
}

/** The clock and today's counters; an old save starts at Senin, day 1, 06:00. */
function parseClock(rawMinutes: unknown, rawStats: unknown): Pick<GameState, "worldMinutes" | "dayStats"> {
  const worldMinutes = num(rawMinutes, CLOCK.startMinutes, CLOCK.startMinutes, Number.MAX_SAFE_INTEGER);
  const day = gameTime(worldMinutes).day;
  const st = isRecord(rawStats) ? rawStats : {};
  const sameDay = st.day === day;
  return {
    worldMinutes,
    dayStats: {
      day,
      served: sameDay ? Math.floor(num(st.served, 0)) : 0,
      earned: sameDay ? num(st.earned, 0) : 0,
      walkouts: sameDay ? Math.floor(num(st.walkouts, 0)) : 0,
      satisfactionSum: sameDay ? num(st.satisfactionSum, 0) : 0,
      waitTimeSum: sameDay ? num(st.waitTimeSum, 0) : 0,
      ...(sameDay && Array.isArray(st.soldOut) ? { soldOut: DISHES.map((d) => d.id).filter((id) => (st.soldOut as unknown[]).includes(id)) } : {}),
    },
  };
}

/** Fatigue 0–100 for owned branches only. */
function parseFatigue(raw: unknown, branches: Partial<Record<BranchId, BranchState>>): Partial<Record<BranchId, number>> {
  if (!isRecord(raw)) return {};
  const out: Partial<Record<BranchId, number>> = {};
  for (const [id, v] of Object.entries(raw)) {
    if (branches[id as BranchId] && typeof v === "number" && Number.isFinite(v)) out[id as BranchId] = Math.min(100, Math.max(0, v));
  }
  return out;
}

const EVENT_TYPES: ReadonlySet<string> = new Set(Object.values(DisasterType));

/** Events still running, of a known type, in a branch the player owns. Old event kinds are dropped. */
function parseEvents(raw: unknown, branches: Partial<Record<BranchId, BranchState>>, now: number): DisasterEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (e): e is DisasterEvent =>
        isRecord(e) &&
        typeof e.type === "string" &&
        EVENT_TYPES.has(e.type) &&
        typeof e.branchId === "string" &&
        Boolean(branches[e.branchId as BranchId]) &&
        typeof e.triggeredAt === "number" &&
        typeof e.endsAt === "number" &&
        Number.isFinite(e.endsAt) &&
        e.endsAt > now,
    )
    .map((e) => {
      const r = e as unknown as Record<string, unknown>;
      const speed = typeof r.cookSpeed === "number" && Number.isFinite(r.cookSpeed) ? Math.min(1, Math.max(0.1, r.cookSpeed)) : undefined;
      return { type: e.type, branchId: e.branchId, triggeredAt: e.triggeredAt, endsAt: e.endsAt, ...(speed !== undefined ? { cookSpeed: speed } : {}), ...(r.treated === true ? { treated: true } : {}) };
    });
}

function parseCooldowns(raw: unknown, now: number): Record<string, number> {
  if (!isRecord(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter((kv): kv is [string, number] => typeof kv[1] === "number" && Number.isFinite(kv[1]) && kv[1] > now));
}

function parseStatistics(raw: unknown): GameState["stats"] {
  if (!isRecord(raw)) {
    return {
      tipsCollected: 0,
      playTimeSeconds: 0,
      bestSeller: null,
      dishSales: {},
      ordersByHour: Array(24).fill(0),
      fastestOrderSec: null,
      dishesMastered: 0,
    };
  }

  const dishSales: Partial<Record<DishId, number>> = {};
  if (isRecord(raw.dishSales)) {
    for (const d of DISHES) {
      const count = Math.floor(num(raw.dishSales[d.id], 0, 0));
      if (count > 0) dishSales[d.id] = count;
    }
  }

  let bestSeller: GameState["stats"]["bestSeller"] = null;
  if (isRecord(raw.bestSeller) && typeof raw.bestSeller.dish === "string" && typeof raw.bestSeller.count === "number") {
    bestSeller = { dish: raw.bestSeller.dish as DishId, count: raw.bestSeller.count };
  }

  const ordersByHour = Array.isArray(raw.ordersByHour)
    ? raw.ordersByHour.map((v: unknown) => Math.floor(num(v, 0, 0))).slice(0, 24)
    : Array(24).fill(0);
  while (ordersByHour.length < 24) ordersByHour.push(0);

  return {
    tipsCollected: num(raw.tipsCollected, 0, 0),
    playTimeSeconds: num(raw.playTimeSeconds, 0, 0),
    bestSeller,
    dishSales,
    ordersByHour,
    fastestOrderSec: raw.fastestOrderSec === null ? null : num(raw.fastestOrderSec, null as never, 0),
    dishesMastered: Math.floor(num(raw.dishesMastered, 0, 0)),
  };
}

export async function loadTycoon(): Promise<GameState | null> {
  try {
    const raw = await idbGet<unknown>(SAVE_KEY);
    if (!isRecord(raw)) return null;
    const version = typeof raw.version === "number" ? raw.version : 1;
    if (version > TYCOON_SAVE_VERSION) console.warn(`[tycoon-save] save v${version} is newer than this build (v${TYCOON_SAVE_VERSION}); reading what it can`);
    return parseState(raw.state);
  } catch (err) {
    console.warn("[tycoon-save] load failed, starting fresh", err);
    return null;
  }
}

/** Save on this device; false when the browser refused (storage full, private mode). */
export async function writeTycoon(state: GameState): Promise<boolean> {
  const file: SaveFile = { version: TYCOON_SAVE_VERSION, state };
  try {
    await idbSet(SAVE_KEY, file);
    return true;
  } catch (err) {
    console.warn("[tycoon-save] write failed", err);
    return false;
  }
}
