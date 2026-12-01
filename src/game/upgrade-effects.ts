/**
 * Upgrade effect calculators. Pure functions.
 */

import type { UpgradeId } from "@data/upgrades";

export type UpgradeLevels = Readonly<Partial<Record<UpgradeId, number>>>;

const RADIO_PASSIVE_TIP = 0.03;
const PELAYAN_TIP_PER_LEVEL = 0.08;
const DEKORASI_PER_LEVEL = 0.05;

export function passiveTipMultiplier(levels: UpgradeLevels): number {
  const radio = (levels.radio ?? 0) > 0 ? RADIO_PASSIVE_TIP : 0;
  const pelayan = (levels.pelayan ?? 0) * PELAYAN_TIP_PER_LEVEL;
  const dekorasi = (levels.dekorasi ?? 0) * DEKORASI_PER_LEVEL;
  return 1 + radio + pelayan + dekorasi;
}

export function idleCapHours(levels: UpgradeLevels): number {
  const base = 8;
  const papan = Math.min(levels.papan_nama ?? 0, 3) * 2;
  const radio = (levels.radio ?? 0) > 0 ? 4 : 0;
  return Math.min(base + papan + radio, 16);
}
