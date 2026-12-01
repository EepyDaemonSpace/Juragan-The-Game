/**
 * The optional shop (docs/engagement-gdd.md §5). Everything here is a
 * convenience or a boost; every part of the game stays reachable for free.
 * Prices are real money in rupiah, shown upfront; no loot boxes, no premium
 * currency, no timers.
 *
 * Granting is pure: the payment layer (src/game/tycoon/payments.ts) confirms a
 * purchase, then grantItem() applies it to the state.
 */

import { totalIncomePerMin, type GameState } from "./state";

export type ShopItemId = "starter" | "night_shift" | "tip_magnet" | "money_bag";

export interface ShopItem {
  readonly id: ShopItemId;
  readonly icon: string;
  /** Price in rupiah (real money). */
  readonly priceIdr: number;
  /** "once": a permanent unlock, bought one time; "consumable": can be bought again. */
  readonly kind: "once" | "consumable";
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  { id: "starter", icon: "🎒", priceIdr: 15_000, kind: "once" },
  { id: "night_shift", icon: "🌙", priceIdr: 29_000, kind: "once" },
  { id: "tip_magnet", icon: "🧲", priceIdr: 19_000, kind: "once" },
  { id: "money_bag", icon: "💰", priceIdr: 9_000, kind: "consumable" },
];

export const SHOP_BY_ID: Readonly<Record<ShopItemId, ShopItem>> = Object.fromEntries(SHOP_ITEMS.map((i) => [i.id, i])) as Record<ShopItemId, ShopItem>;

/** Starter pack: an hour of income (at least Rp 100rb) to get the first warung going. */
export const STARTER_MINUTES = 60;
export const STARTER_FLOOR = 100_000;
/** Money bag: two hours of current income (at least Rp 250rb). */
export const BAG_MINUTES = 120;
export const BAG_FLOOR = 250_000;
/** Night shift: everything earned while away ×2. */
export const NIGHT_SHIFT_MULT = 2;
/** Tip magnet: tip bubbles appear this many times as often. */
export const TIP_MAGNET_MULT = 2;

export function owns(s: GameState, id: ShopItemId): boolean {
  return s.iapOwned.includes(id);
}

export function canBuy(s: GameState, id: ShopItemId): boolean {
  return SHOP_BY_ID[id].kind === "consumable" || !owns(s, id);
}

/** In-game money an item grants right now (0 for pure unlocks). */
export function itemCash(s: GameState, id: ShopItemId): number {
  const rate = totalIncomePerMin(s);
  if (id === "starter") return Math.max(STARTER_FLOOR, Math.round(rate * STARTER_MINUTES));
  if (id === "money_bag") return Math.max(BAG_FLOOR, Math.round(rate * BAG_MINUTES));
  return 0;
}

/** Apply a confirmed purchase. Buying a one-time item twice changes nothing. */
export function grantItem(s: GameState, id: ShopItemId): GameState {
  if (!canBuy(s, id)) return s;
  const cash = itemCash(s, id);
  const owned = SHOP_BY_ID[id].kind === "once" ? [...s.iapOwned, id] : s.iapOwned;
  return { ...s, money: s.money + cash, iapOwned: owned };
}

/** Offline multiplier from owned items. */
export function offlineMult(s: GameState): number {
  return owns(s, "night_shift") ? NIGHT_SHIFT_MULT : 1;
}

export function tipMult(s: GameState): number {
  return owns(s, "tip_magnet") ? TIP_MAGNET_MULT : 1;
}
