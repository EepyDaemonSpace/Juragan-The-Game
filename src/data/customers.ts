/**
 * Customer archetype table.
 * Spec: blueprint/02_MECHANICS.md §3  &  blueprint/06_PROGRESSION.md §3
 */

import type { DishId } from "@data/dishes";

export interface Archetype {
  readonly id: string;
  readonly displayName: string;
  readonly spriteKey: string;
  readonly patienceMs: readonly [min: number, max: number];
  readonly orderSize: readonly [min: number, max: number];
  readonly tipMultiplier: number;
  readonly menuPreference: readonly DishId[];
  readonly appearsAfterHour: number;
  readonly rarityWeight: number;
}

export const ARCHETYPES = {
  anak_sekolah: {
    id: "anak_sekolah",
    displayName: "Anak Sekolah",
    spriteKey: "customer/anak_sekolah",
    patienceMs: [20_000, 30_000],
    orderSize: [1, 1],
    tipMultiplier: 1.0,
    menuPreference: ["nasi_goreng", "mie_goreng", "es_teh"],
    appearsAfterHour: 18,
    rarityWeight: 40,
  },
  tukang_ojek: {
    id: "tukang_ojek",
    displayName: "Tukang Ojek",
    spriteKey: "customer/tukang_ojek",
    patienceMs: [30_000, 50_000],
    orderSize: [1, 2],
    tipMultiplier: 1.2,
    menuPreference: ["nasi_goreng", "kopi_tubruk", "mie_goreng"],
    appearsAfterHour: 19,
    rarityWeight: 30,
  },
  mahasiswa_begadang: {
    id: "mahasiswa_begadang",
    displayName: "Mahasiswa Begadang",
    spriteKey: "customer/mahasiswa",
    patienceMs: [40_000, 60_000],
    orderSize: [1, 3],
    tipMultiplier: 1.1,
    menuPreference: ["kopi_tubruk", "mie_goreng", "nasi_goreng"],
    appearsAfterHour: 20,
    rarityWeight: 25,
  },
  pegawai_lembur: {
    id: "pegawai_lembur",
    displayName: "Pegawai Kantor Lembur",
    spriteKey: "customer/pegawai",
    patienceMs: [15_000, 25_000],
    orderSize: [2, 3],
    tipMultiplier: 1.8,
    menuPreference: ["soto_betawi", "nasi_goreng", "kopi_tubruk"],
    appearsAfterHour: 22,
    rarityWeight: 20,
  },
  ibu_ibu_arisan: {
    id: "ibu_ibu_arisan",
    displayName: "Ibu-ibu Arisan",
    spriteKey: "customer/ibu_ibu",
    patienceMs: [25_000, 40_000],
    orderSize: [3, 5],
    tipMultiplier: 1.3,
    menuPreference: ["gado_gado", "soto_betawi", "es_teh"],
    appearsAfterHour: 18,
    rarityWeight: 5,
  },
  turis: {
    id: "turis",
    displayName: "Turis",
    spriteKey: "customer/turis",
    patienceMs: [60_000, 80_000],
    orderSize: [1, 1],
    tipMultiplier: 3.0,
    menuPreference: ["nasi_goreng", "gado_gado", "soto_betawi"],
    appearsAfterHour: 18,
    rarityWeight: 2,
  },
  // Hantu - unlocked post-midnight + milestone
  kuntilanak: {
    id: "kuntilanak",
    displayName: "Kuntilanak",
    spriteKey: "customer/kuntilanak",
    patienceMs: [999_999, 999_999],
    orderSize: [1, 1],
    tipMultiplier: 0.5,
    menuPreference: ["es_teh"], // placeholder - cendol when unlocked
    appearsAfterHour: 24,
    rarityWeight: 1,
  },
} as const satisfies Record<string, Archetype>;

export type ArchetypeId = keyof typeof ARCHETYPES;
