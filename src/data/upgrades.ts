/**
 * Global warung upgrades. These stack on TOP of per-station cycles by
 * adjusting the passive tip multiplier applied to every completed cycle.
 *
 * Per-station level + manager purchases live in the store, not here.
 */

export type UpgradeId = "pelayan" | "radio" | "dekorasi" | "papan_nama";

export interface Upgrade {
  readonly id: UpgradeId;
  readonly displayName: string;
  readonly effectDesc: string;
  readonly baseCost: number;
  readonly maxLevel: number;
}

export const UPGRADES: readonly Upgrade[] = [
  {
    id: "pelayan",
    displayName: "Pelayan",
    effectDesc: "+8% tip per level",
    baseCost: 40_000,
    maxLevel: 3,
  },
  {
    id: "radio",
    displayName: "Radio",
    effectDesc: "+3% tip pasif, lagu malam",
    baseCost: 15_000,
    maxLevel: 1,
  },
  {
    id: "dekorasi",
    displayName: "Dekorasi Batik",
    effectDesc: "+5% rupiah per porsi per level",
    baseCost: 25_000,
    maxLevel: 3,
  },
  {
    id: "papan_nama",
    displayName: "Papan Nama",
    effectDesc: "+1 batas idle (jam) per level",
    baseCost: 20_000,
    maxLevel: 3,
  },
];

export function costForLevel(baseCost: number, level: number): number {
  return Math.round(baseCost * Math.pow(1.6, level - 1));
}
