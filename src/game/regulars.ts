/**
 * Regulars tracker. Pure functions.
 * Spec: blueprint/02_MECHANICS.md §3 (Regulars).
 *
 * A customer becomes a regular after 3 successful serves with any tip > 0.
 * Regulars tip 1.5× extra, always wait patiently, and 85%-prefer their favorite dish.
 */

import type { DishId } from "@data/dishes";

export interface RegularEntry {
  readonly archetypeId: string;
  readonly serves: number;
  readonly isRegular: boolean;
  readonly favoriteDish: DishId | null;
}

export type RegularsMap = Readonly<Record<string, RegularEntry>>;

export const REGULAR_THRESHOLD = 3;
export const REGULAR_TIP_BONUS = 1.5;
export const REGULAR_FAVORITE_PICK_CHANCE = 0.85;

export interface ServeResult {
  readonly map: RegularsMap;
  readonly becameRegular: boolean;
}

/**
 * Record a successful serve. Returns the new map and whether this serve
 * made the archetype flip from customer → regular.
 *
 * `papanBonus` lets the papan-nama upgrade accelerate the threshold by
 * counting that fraction of a serve extra toward regular conversion.
 */
export function recordServe(
  map: RegularsMap,
  archetypeId: string,
  dishId: DishId,
  papanBonus = 0,
): ServeResult {
  const prev = map[archetypeId];
  const newServes = (prev?.serves ?? 0) + 1 + papanBonus;
  const wasRegular = prev?.isRegular ?? false;
  const isRegular = wasRegular || newServes >= REGULAR_THRESHOLD;
  const favorite = prev?.favoriteDish ?? dishId;

  const next: RegularEntry = {
    archetypeId,
    serves: newServes,
    isRegular,
    favoriteDish: favorite,
  };

  return {
    map: { ...map, [archetypeId]: next },
    becameRegular: !wasRegular && isRegular,
  };
}

/**
 * Pick the dish a regular is likely to order. Non-regulars return null
 * (caller falls back to archetype preference).
 */
export function pickRegularOrder(
  map: RegularsMap,
  archetypeId: string,
  rng: () => number = Math.random,
): DishId | null {
  const entry = map[archetypeId];
  if (!entry?.isRegular || !entry.favoriteDish) return null;
  return rng() < REGULAR_FAVORITE_PICK_CHANCE ? entry.favoriteDish : null;
}

/**
 * How many regulars the player has across all archetypes in the current district.
 */
export function regularCount(map: RegularsMap): number {
  let n = 0;
  for (const k in map) {
    if (map[k]?.isRegular) n++;
  }
  return n;
}
