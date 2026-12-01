/**
 * Game-state store (Zustand). Durables that cross scenes live here.
 * Model: idle restaurant tycoon — per-station levels and managers persist;
 * cycles themselves are transient and owned by the scene.
 */

import { create } from "zustand";
import type { DishId } from "@data/dishes";
import type { UpgradeId } from "@data/upgrades";
import { loadSave, writeSave, SAVE_SCHEMA_VERSION, type SaveState } from "@game/save";
import {
  type EarningSample,
  rupiahPerMinute,
  trimSamples,
} from "@game/economy";
import { type RegularsMap } from "@game/regulars";
import {
  idleCapHours,
  passiveTipMultiplier,
} from "@game/upgrade-effects";
import {
  STATION_BY_ID,
  revenuePerCycle,
  upgradeCost as stationUpgradeCost,
} from "@game/idle-stations";

interface CycleCompleteArgs {
  readonly dishId: DishId;
}

interface GameStateShape {
  // persisted
  rupiah: number;
  bintang: number;
  upgrades: Record<string, number>;
  nightsPlayed: number;
  customersServedTotal: number;
  lastOnlineAt: number;
  currentDistrict: string;
  prestigeCount: number;
  bestStreak: number;
  regulars: RegularsMap;
  totalRupiahLifetime: number;
  avgActiveEarningsPerHour: number;
  stationLevels: Record<string, number>;
  stationManagers: Record<string, boolean>;
  lastNightEarnings: number;
  lastNightCustomers: number;

  // transient
  pendingIdleEarnings: number;
  pendingIdleHours: number;
  earningSamples: readonly EarningSample[];
  shiftStartedAt: number;
  currentStreak: number;

  // actions
  completeCycle: (args: CycleCompleteArgs) => number;
  upgradeStation: (dishId: DishId) => boolean;
  buyManager: (dishId: DishId) => boolean;
  buyUpgrade: (id: UpgradeId, cost: number) => boolean;
  startShift: () => void;
  endShift: () => void;
  claimIdleEarnings: () => void;
  ratePerMinute: () => number;
  _applySave: (save: SaveState) => void;
  _snapshot: () => SaveState;
}

export const useGameStore = create<GameStateShape>((set, get) => ({
  rupiah: 20_000,
  bintang: 0,
  upgrades: {},
  nightsPlayed: 0,
  customersServedTotal: 0,
  lastOnlineAt: Date.now(),
  currentDistrict: "kampung_melati",
  prestigeCount: 0,
  bestStreak: 0,
  regulars: {},
  totalRupiahLifetime: 0,
  avgActiveEarningsPerHour: 4_000,
  stationLevels: { nasi_goreng: 1 },
  stationManagers: {},
  lastNightEarnings: 0,
  lastNightCustomers: 0,

  pendingIdleEarnings: 0,
  pendingIdleHours: 0,
  earningSamples: [],
  shiftStartedAt: 0,
  currentStreak: 0,

  completeCycle({ dishId }) {
    const s = get();
    const def = STATION_BY_ID[dishId];
    const level = s.stationLevels[dishId] ?? 0;
    if (level <= 0) return 0;

    const base = revenuePerCycle(def, level);
    const earned = Math.floor(base * passiveTipMultiplier(s.upgrades));
    const now = Date.now();

    const samples = trimSamples([...s.earningSamples, { amount: earned, at: now }], now);

    set({
      rupiah: s.rupiah + earned,
      totalRupiahLifetime: s.totalRupiahLifetime + earned,
      lastNightEarnings: s.lastNightEarnings + earned,
      lastNightCustomers: s.lastNightCustomers + 1,
      customersServedTotal: s.customersServedTotal + 1,
      earningSamples: samples,
    });

    return earned;
  },

  upgradeStation(dishId) {
    const s = get();
    const def = STATION_BY_ID[dishId];
    if (!def) return false;
    const level = s.stationLevels[dishId] ?? 0;
    const cost = stationUpgradeCost(def, level);
    if (s.rupiah < cost) return false;

    set({
      rupiah: s.rupiah - cost,
      stationLevels: { ...s.stationLevels, [dishId]: level + 1 },
    });
    void persist();
    return true;
  },

  buyManager(dishId) {
    const s = get();
    const def = STATION_BY_ID[dishId];
    if (!def) return false;
    if (s.stationManagers[dishId]) return false;
    if (s.rupiah < def.managerCost) return false;

    set({
      rupiah: s.rupiah - def.managerCost,
      stationManagers: { ...s.stationManagers, [dishId]: true },
    });
    void persist();
    return true;
  },

  buyUpgrade(id, cost) {
    const s = get();
    if (s.rupiah < cost) return false;
    set({
      rupiah: s.rupiah - cost,
      upgrades: { ...s.upgrades, [id]: (s.upgrades[id] ?? 0) + 1 },
    });
    void persist();
    return true;
  },

  startShift() {
    set({
      shiftStartedAt: Date.now(),
      lastNightEarnings: 0,
      lastNightCustomers: 0,
      earningSamples: [],
    });
  },

  endShift() {
    const s = get();
    const now = Date.now();
    const shiftMs = Math.max(1, now - (s.shiftStartedAt || now));
    const shiftHours = shiftMs / (1000 * 60 * 60);
    const thisShiftRate = s.lastNightEarnings / Math.max(0.01, shiftHours);
    const avgRate = s.avgActiveEarningsPerHour * 0.8 + thisShiftRate * 0.2;

    set({
      nightsPlayed: s.nightsPlayed + 1,
      lastOnlineAt: now,
      avgActiveEarningsPerHour: avgRate,
    });
    void persist();
  },

  claimIdleEarnings() {
    const s = get();
    set({
      rupiah: s.rupiah + s.pendingIdleEarnings,
      totalRupiahLifetime: s.totalRupiahLifetime + s.pendingIdleEarnings,
      pendingIdleEarnings: 0,
      pendingIdleHours: 0,
      lastOnlineAt: Date.now(),
    });
    void persist();
  },

  ratePerMinute() {
    return rupiahPerMinute(get().earningSamples, Date.now());
  },

  _applySave(save) {
    set({
      rupiah: save.rupiah,
      bintang: save.bintang,
      upgrades: save.upgrades,
      nightsPlayed: save.nightsPlayed,
      customersServedTotal: save.customersServedTotal,
      lastOnlineAt: save.lastOnlineAt,
      currentDistrict: save.currentDistrict,
      prestigeCount: save.prestigeCount,
      bestStreak: save.bestStreak,
      regulars: save.regulars,
      totalRupiahLifetime: save.totalRupiahLifetime,
      avgActiveEarningsPerHour: save.avgActiveEarningsPerHour,
      stationLevels: { ...save.stationLevels },
      stationManagers: { ...save.stationManagers },
    });
  },

  _snapshot(): SaveState {
    const s = get();
    return {
      schemaVersion: SAVE_SCHEMA_VERSION,
      rupiah: s.rupiah,
      bintang: s.bintang,
      upgrades: s.upgrades,
      nightsPlayed: s.nightsPlayed,
      customersServedTotal: s.customersServedTotal,
      lastOnlineAt: s.lastOnlineAt,
      currentDistrict: s.currentDistrict,
      prestigeCount: s.prestigeCount,
      bestStreak: s.bestStreak,
      regulars: s.regulars,
      totalRupiahLifetime: s.totalRupiahLifetime,
      avgActiveEarningsPerHour: s.avgActiveEarningsPerHour,
      stationLevels: s.stationLevels,
      stationManagers: s.stationManagers,
    };
  },
}));

async function persist(): Promise<void> {
  const snapshot = useGameStore.getState()._snapshot();
  await writeSave(snapshot);
}

export async function hydrateStore(): Promise<void> {
  const save = await loadSave();
  if (!save) {
    await writeSave(useGameStore.getState()._snapshot());
    return;
  }

  useGameStore.getState()._applySave(save);

  const hoursOffline = Math.max(0, (Date.now() - save.lastOnlineAt) / (1000 * 60 * 60));
  const cap = idleCapHours(save.upgrades);
  const effectiveHours = Math.min(hoursOffline, cap);
  const idleRatePerHour = save.avgActiveEarningsPerHour * 0.35;
  const pending = Math.floor(idleRatePerHour * effectiveHours);

  if (pending > 0) {
    useGameStore.setState({
      pendingIdleEarnings: pending,
      pendingIdleHours: effectiveHours,
    });
  }
}

if (typeof window !== "undefined") {
  setInterval(() => {
    void persist();
  }, 60_000);

  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      void persist();
    }
  });
}
