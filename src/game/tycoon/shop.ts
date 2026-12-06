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

export type ShopItemId =
  | "starter"
  | "night_shift"
  | "tip_magnet"
  | "money_bag"
  // Cosmetic packs (new)
  | "decor_neon"
  | "decor_retro"
  | "decor_minimalist"
  | "outfit_batik"
  | "sign_animated";

export interface ShopItem {
  readonly id: ShopItemId;
  readonly icon: string;
  /** Price in rupiah (real money). */
  readonly priceIdr: number;
  /** "once": a permanent unlock, bought one time; "consumable": can be bought again. */
  readonly kind: "once" | "consumable";
  /** "boost": gameplay advantage; "cosmetic": visual only (no pay-to-win). */
  readonly category: "boost" | "cosmetic";
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  // Gameplay boosts
  { id: "starter", icon: "🎒", priceIdr: 15_000, kind: "once", category: "boost" },
  { id: "night_shift", icon: "🌙", priceIdr: 29_000, kind: "once", category: "boost" },
  { id: "tip_magnet", icon: "🧲", priceIdr: 19_000, kind: "once", category: "boost" },
  { id: "money_bag", icon: "💰", priceIdr: 9_000, kind: "consumable", category: "boost" },

  // Cosmetic-only items (Phase 1)
  { id: "decor_neon", icon: "🌃", priceIdr: 15_000, kind: "once", category: "cosmetic" },
  { id: "decor_retro", icon: "📻", priceIdr: 15_000, kind: "once", category: "cosmetic" },
  { id: "decor_minimalist", icon: "⬜", priceIdr: 15_000, kind: "once", category: "cosmetic" },
  { id: "outfit_batik", icon: "👔", priceIdr: 10_000, kind: "once", category: "cosmetic" },
  { id: "sign_animated", icon: "✨", priceIdr: 12_000, kind: "once", category: "cosmetic" },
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
  const item = SHOP_BY_ID[id];

  // For one-time items, add to owned list
  const owned = item.kind === "once" ? [...s.iapOwned, id] : s.iapOwned;

  // For cosmetic items, also unlock related styles
  let styles = s.styles;
  if (item.category === "cosmetic") {
    styles = unlockCosmeticStyles(s, id);
  }

  return { ...s, money: s.money + cash, iapOwned: owned, styles };
}

/**
 * Unlock styles associated with a cosmetic shop item.
 */
function unlockCosmeticStyles(s: GameState, id: ShopItemId): readonly string[] {
  const newStyles = [...s.styles];

  switch (id) {
    case "decor_neon":
      // Unlock neon furniture and bright colors
      if (!newStyles.includes("furniture:neon")) newStyles.push("furniture:neon");
      break;
    case "decor_retro":
      // Unlock retro finish and warm tones
      if (!newStyles.includes("finish:retro")) newStyles.push("finish:retro");
      break;
    case "decor_minimalist":
      // Unlock minimalist furniture and neutral colors
      if (!newStyles.includes("wall:krem")) newStyles.push("wall:krem");
      if (!newStyles.includes("wall:arang")) newStyles.push("wall:arang");
      break;
    case "outfit_batik":
      // Unlock batik-themed decor
      if (!newStyles.includes("floor:batik")) newStyles.push("floor:batik");
      break;
    case "sign_animated":
      // Unlock animated restaurant sign (cosmetic flag)
      if (!newStyles.includes("special:animated_sign")) newStyles.push("special:animated_sign");
      break;
  }

  return newStyles;
}

/** Offline multiplier from owned items. */
export function offlineMult(s: GameState): number {
  return owns(s, "night_shift") ? NIGHT_SHIFT_MULT : 1;
}

export function tipMult(s: GameState): number {
  return owns(s, "tip_magnet") ? TIP_MAGNET_MULT : 1;
}
