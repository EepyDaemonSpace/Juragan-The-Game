/**
 * MVP dish table — Kampung Melati district.
 * Full table and expansion plan: blueprint/06_PROGRESSION.md
 */

export type DishStation = "wok" | "grill" | "fryer" | "steamer";

export type DishStep =
  | { kind: "add"; ingredientId: string }
  | { kind: "cook"; durationMs: number; station: DishStation }
  | { kind: "assemble"; ingredientId: string; onto: "plate" | "bowl" };

export type DishTag = "pedas" | "manis" | "berkuah" | "sayur" | "pagi" | "drink" | "savory";

export interface Dish {
  readonly id: string;
  readonly displayName: string;
  readonly iconKey: string;
  readonly steps: readonly DishStep[];
  readonly basePrice: number;
  readonly district: string;
  readonly tags: readonly DishTag[];
}

export const DISHES = {
  nasi_goreng: {
    id: "nasi_goreng",
    displayName: "Nasi Goreng",
    iconKey: "dish/nasi_goreng",
    steps: [
      { kind: "add", ingredientId: "rice" },
      { kind: "add", ingredientId: "egg" },
      { kind: "cook", durationMs: 2000, station: "wok" },
      { kind: "assemble", ingredientId: "nasi_goreng", onto: "plate" },
    ],
    basePrice: 15_000,
    district: "kampung_melati",
    tags: ["savory"],
  },
  mie_goreng: {
    id: "mie_goreng",
    displayName: "Mie Goreng",
    iconKey: "dish/mie_goreng",
    steps: [
      { kind: "add", ingredientId: "noodle" },
      { kind: "add", ingredientId: "egg" },
      { kind: "cook", durationMs: 2000, station: "wok" },
      { kind: "assemble", ingredientId: "mie_goreng", onto: "plate" },
    ],
    basePrice: 15_000,
    district: "kampung_melati",
    tags: ["savory"],
  },
  es_teh: {
    id: "es_teh",
    displayName: "Es Teh",
    iconKey: "dish/es_teh",
    steps: [
      { kind: "add", ingredientId: "tea" },
      { kind: "add", ingredientId: "ice" },
    ],
    basePrice: 5_000,
    district: "kampung_melati",
    tags: ["drink", "manis"],
  },
  kopi_tubruk: {
    id: "kopi_tubruk",
    displayName: "Kopi Tubruk",
    iconKey: "dish/kopi_tubruk",
    steps: [
      { kind: "add", ingredientId: "coffee" },
      { kind: "add", ingredientId: "water_hot" },
    ],
    basePrice: 7_000,
    district: "kampung_melati",
    tags: ["drink"],
  },
  gado_gado: {
    id: "gado_gado",
    displayName: "Gado-gado",
    iconKey: "dish/gado_gado",
    steps: [
      { kind: "add", ingredientId: "vegetables" },
      { kind: "add", ingredientId: "peanut_sauce" },
      { kind: "add", ingredientId: "krupuk" },
      { kind: "assemble", ingredientId: "gado_gado", onto: "plate" },
    ],
    basePrice: 22_000,
    district: "kampung_melati",
    tags: ["savory", "sayur", "berkuah"],
  },
  soto_betawi: {
    id: "soto_betawi",
    displayName: "Soto Betawi",
    iconKey: "dish/soto_betawi",
    steps: [
      { kind: "add", ingredientId: "beef" },
      { kind: "add", ingredientId: "coconut_milk" },
      { kind: "cook", durationMs: 3000, station: "wok" },
      { kind: "add", ingredientId: "shallot_fried" },
      { kind: "assemble", ingredientId: "soto_betawi", onto: "bowl" },
    ],
    basePrice: 28_000,
    district: "kampung_melati",
    tags: ["savory", "berkuah"],
  },
  nasi_uduk: {
    id: "nasi_uduk",
    displayName: "Nasi Uduk",
    iconKey: "dish/nasi_uduk",
    steps: [
      { kind: "add", ingredientId: "rice_coconut" },
      { kind: "add", ingredientId: "egg" },
      { kind: "add", ingredientId: "krupuk" },
      { kind: "assemble", ingredientId: "nasi_uduk", onto: "plate" },
    ],
    basePrice: 18_000,
    district: "kampung_melati",
    tags: ["savory", "pagi"],
  },
} as const satisfies Record<string, Dish>;

export type DishId = keyof typeof DISHES;

export const MVP_DISH_IDS: readonly DishId[] = [
  "nasi_goreng",
  "mie_goreng",
  "es_teh",
  "kopi_tubruk",
];
