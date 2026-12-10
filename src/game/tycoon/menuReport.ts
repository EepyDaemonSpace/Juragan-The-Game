/**
 * The menu report and dish roles (gameplay-loop.md §8.4): each dish's day sorted into
 * four plain groups by popularity and contribution, and the one role a menu card shows.
 */
import type { Season } from "./calendar";
import { DISH_BY_ID, LOCAL, type BranchId, type DishId } from "./data";
import { dishPrice, type MenuState } from "./economy";
import { dishCost, type DishTake } from "./ledger";
import { dishStars } from "./progression";
import { COLD_DRINKS } from "./weather";

/** Laris & untung (star), laris tapi tipis (workhorse), untung tapi sepi (puzzle), sepi & tipis (dog). */
export type MenuGroup = "star" | "workhorse" | "puzzle" | "dog";

export interface MenuLine {
  readonly dish: DishId;
  readonly n: number;
  readonly gross: number;
  /** Sales less ingredients at the dish's cost (§7). */
  readonly contribution: number;
  readonly group: MenuGroup;
}

/** A dish is popular at this share of an even split of the day's servings (§8.4, the usual 70% rule). */
export const POPULAR_SHARE = 0.7;

/**
 * One day's menu report (§8.4): every dish on the menu, including those that sold
 * nothing. Popular: at least 70% of an even share of the servings; profitable: at least
 * the day's average contribution per serving. Best contribution first.
 */
export function menuReport(sold: Readonly<Partial<Record<DishId, DishTake>>>, onMenu: readonly DishId[], menu: MenuState): MenuLine[] {
  const dishes = [...new Set([...onMenu, ...(Object.keys(sold) as DishId[])])];
  const lines = dishes.map((dish) => {
    const t = sold[dish] ?? { n: 0, gross: 0 };
    return { dish, n: t.n, gross: t.gross, contribution: t.gross - t.n * dishCost(dish, menu[dish] ?? 1) };
  });
  const total = lines.reduce((s, l) => s + l.n, 0);
  if (total <= 0 || dishes.length === 0) return [];
  const avg = lines.reduce((s, l) => s + l.contribution, 0) / total;
  return lines
    .map((l): MenuLine => {
      const popular = l.n / total >= POPULAR_SHARE / dishes.length;
      const profitable = l.n > 0 && l.contribution / l.n >= avg;
      return { ...l, group: popular ? (profitable ? "star" : "workhorse") : profitable ? "puzzle" : "dog" };
    })
    .sort((a, b) => b.contribution - a.contribution);
}

/** The one role a menu card shows (§8.4 roles). */
export type DishRole = "andalan" | "musiman" | "pelengkap" | "untung" | "cepat" | "penarik";

/** Seasonal favorites by Indonesian monsoon / dry season (§8.4 *musiman*). */
const SEASONAL_DISHES: Readonly<Record<Season, readonly DishId[]>> = {
  hujan: ["soto_ayam", "bakso", "kopi_susu"],
  kemarau: ["es_teh", "gado_gado"],
};

/** A dish cooked within this many seconds sells fast in a rush (§8.4 *cepat saji*). */
export const FAST_COOK_SEC = 5;

/**
 * A dish's role on the card, first that fits: *andalan* (the local specialty or 3★+),
 * *musiman* (strong in the active season), *pelengkap* (an iced drink beside a meal),
 * *untung* (contribution per serving in the top half of the menu),
 * *cepat saji* (quick to cook), else *penarik* (affordable, brings visits).
 */
export function dishRole(dish: DishId, branch: BranchId, menu: MenuState, onMenu: readonly DishId[], season?: Season): DishRole {
  const lvl = menu[dish] ?? 0;
  if (LOCAL[branch]?.specialty === dish || dishStars(lvl) >= 3) return "andalan";
  if (season && SEASONAL_DISHES[season].includes(dish)) return "musiman";
  if (COLD_DRINKS.includes(dish)) return "pelengkap";
  const margin = (id: DishId): number => dishPrice(DISH_BY_ID[id], Math.max(1, menu[id] ?? 1)) - dishCost(id, Math.max(1, menu[id] ?? 1));
  const ranked = [...onMenu].sort((a, b) => margin(b) - margin(a));
  if (ranked.indexOf(dish) >= 0 && ranked.indexOf(dish) < Math.ceil(ranked.length / 2)) return "untung";
  if (DISH_BY_ID[dish].cookSec <= FAST_COOK_SEC) return "cepat";
  return "penarik";
}
