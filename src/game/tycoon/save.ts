/**
 * Local persistence for tycoon mode (IndexedDB via idb-keyval).
 * Loaded data is validated field-by-field; anything malformed falls back to
 * the starting value instead of crashing the game.
 */

import { get as idbGet, set as idbSet } from "idb-keyval";
import { BRANCHES, DISHES, FACILITIES, LEGACY_BRANCH_IDS, LOTS, type BranchId, type DishId, type FacilityId } from "./data";
import { emptyBranch, type BranchState } from "./economy";
import { REP_MAX, repLevel } from "./progression";
import { SHOP_BY_ID } from "./shop";
import { START_BRANCH, initialState, type GameState } from "./state";

const SAVE_KEY = "warung-mimpi:tycoon:v1";
export const TYCOON_SAVE_VERSION = 1;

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
  return {
    lots: Math.floor(num(raw.lots, 1, 1, LOTS.length)),
    facilities,
    chefs: Math.floor(num(raw.chefs, 0, 0, 100)),
    waiters: Math.floor(num(raw.waiters, 0, 0, 100)),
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
  const active = BRANCHES.find((b) => b.id === rawActive) ?? BRANCHES.find((b) => branches[b.id]);
  const claimed = Array.isArray(raw.claimedGoals)
    ? raw.claimedGoals.filter((g): g is string => typeof g === "string")
    : [];

  const lifetimeEarned = num(raw.lifetimeEarned, 0, 0, Number.MAX_VALUE);
  // Saves from before reputation start at their current level, so no burst of back-dated gifts.
  const repClaimed = Math.floor(num(raw.repClaimed, repLevel(lifetimeEarned), 1, REP_MAX));
  const rawDaily = isRecord(raw.daily) ? raw.daily : {};
  const last = typeof rawDaily.last === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDaily.last) ? rawDaily.last : null;
  const daily = { day: Math.floor(num(rawDaily.day, 0, 0, 7)), last };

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
    iapOwned: Array.isArray(raw.iapOwned) ? raw.iapOwned.filter((v): v is string => typeof v === "string" && v in SHOP_BY_ID) : [],
  };
}

export async function loadTycoon(): Promise<GameState | null> {
  try {
    const raw = await idbGet<unknown>(SAVE_KEY);
    if (!isRecord(raw)) return null;
    return parseState(raw.state);
  } catch (err) {
    console.warn("[tycoon-save] load failed, starting fresh", err);
    return null;
  }
}

export async function writeTycoon(state: GameState): Promise<void> {
  const file: SaveFile = { version: TYCOON_SAVE_VERSION, state };
  try {
    await idbSet(SAVE_KEY, file);
  } catch (err) {
    console.warn("[tycoon-save] write failed", err);
  }
}
