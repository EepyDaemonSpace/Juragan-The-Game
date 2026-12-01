/**
 * Local save module. Writes to IndexedDB via idb-keyval.
 */

import { get as idbGet, set as idbSet } from "idb-keyval";
import { pushSaveToCloud } from "@sb/save";
import type { RegularsMap } from "@game/regulars";

const SAVE_KEY = "warung-mimpi:save:v1";

export const SAVE_SCHEMA_VERSION = 3;

export interface SaveState {
  readonly schemaVersion: number;
  readonly rupiah: number;
  readonly bintang: number;
  readonly upgrades: Record<string, number>;
  readonly nightsPlayed: number;
  readonly customersServedTotal: number;
  readonly lastOnlineAt: number;
  readonly currentDistrict: string;
  readonly prestigeCount: number;
  readonly bestStreak: number;
  readonly regulars: RegularsMap;
  readonly totalRupiahLifetime: number;
  readonly avgActiveEarningsPerHour: number;

  // v3 — idle restaurant tycoon stations
  readonly stationLevels: Readonly<Record<string, number>>;
  readonly stationManagers: Readonly<Record<string, boolean>>;
}

export async function loadSave(): Promise<SaveState | null> {
  try {
    const raw = await idbGet<Partial<SaveState>>(SAVE_KEY);
    if (!raw) return null;
    return migrate(raw);
  } catch (err) {
    console.warn("[save] load failed, starting fresh", err);
    return null;
  }
}

export async function writeSave(state: SaveState): Promise<void> {
  try {
    await idbSet(SAVE_KEY, state);
  } catch (err) {
    console.warn("[save] local write failed", err);
  }

  void pushSaveToCloud(state).catch((err: unknown) => {
    console.debug("[save] cloud push skipped", err);
  });
}

function migrate(raw: Partial<SaveState>): SaveState {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    rupiah: raw.rupiah ?? 20_000,
    bintang: raw.bintang ?? 0,
    upgrades: raw.upgrades ?? {},
    nightsPlayed: raw.nightsPlayed ?? 0,
    customersServedTotal: raw.customersServedTotal ?? 0,
    lastOnlineAt: raw.lastOnlineAt ?? Date.now(),
    currentDistrict: raw.currentDistrict ?? "kampung_melati",
    prestigeCount: raw.prestigeCount ?? 0,
    bestStreak: raw.bestStreak ?? 0,
    regulars: raw.regulars ?? {},
    totalRupiahLifetime: raw.totalRupiahLifetime ?? raw.rupiah ?? 0,
    avgActiveEarningsPerHour: raw.avgActiveEarningsPerHour ?? 4_000,
    stationLevels: raw.stationLevels ?? { nasi_goreng: 1 },
    stationManagers: raw.stationManagers ?? {},
  };
}
