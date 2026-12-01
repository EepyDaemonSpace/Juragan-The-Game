/**
 * District roadmap. Only kampung_melati is in the MVP;
 * everything else is a content drop.
 * Spec: blueprint/06_PROGRESSION.md §1
 */

export interface District {
  readonly id: string;
  readonly displayName: string;
  readonly region: string;
  readonly order: number;
  readonly unlocksAt: { readonly prestige: number };
}

export const DISTRICTS: readonly District[] = [
  {
    id: "kampung_melati",
    displayName: "Kampung Melati",
    region: "Jakarta / Betawi",
    order: 1,
    unlocksAt: { prestige: 0 },
  },
  {
    id: "lorong_malioboro",
    displayName: "Lorong Malioboro",
    region: "Yogyakarta",
    order: 2,
    unlocksAt: { prestige: 1 },
  },
  {
    id: "simpang_balai",
    displayName: "Simpang Balai",
    region: "Padang (Sumbar)",
    order: 3,
    unlocksAt: { prestige: 2 },
  },
  {
    id: "pelabuhan_paotere",
    displayName: "Pelabuhan Paotere",
    region: "Makassar",
    order: 4,
    unlocksAt: { prestige: 3 },
  },
  {
    id: "jalan_legian",
    displayName: "Jalan Legian",
    region: "Bali",
    order: 5,
    unlocksAt: { prestige: 4 },
  },
  {
    id: "tinutuan_tondano",
    displayName: "Tinutuan Tondano",
    region: "Manado",
    order: 6,
    unlocksAt: { prestige: 5 },
  },
];
