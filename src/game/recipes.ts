/**
 * Recipe matching. Pure functions only.
 * Spec: blueprint/02_MECHANICS.md §2
 */

import { DISHES, type Dish, type DishId } from "@data/dishes";

/**
 * The ingredient sequence of a dish (filters out cook/assemble steps).
 */
export function ingredientsOf(dish: Dish): readonly string[] {
  return dish.steps.filter((s) => s.kind === "add").map((s) => (s as { ingredientId: string }).ingredientId);
}

/**
 * Given a sequence of ingredients the player has added to their plate,
 * find the dish that matches exactly, or null.
 */
export function matchDish(plated: readonly string[]): DishId | null {
  if (plated.length === 0) return null;
  for (const [id, dish] of Object.entries(DISHES)) {
    const recipe = ingredientsOf(dish);
    if (recipe.length !== plated.length) continue;
    if (recipe.every((ing, i) => ing === plated[i])) {
      return id as DishId;
    }
  }
  return null;
}

/**
 * Whether the partial plate could still become some known dish by adding more.
 * Useful for giving the player hints or cancelling early.
 */
export function isPrefixOfAnyRecipe(partial: readonly string[]): boolean {
  if (partial.length === 0) return true;
  for (const dish of Object.values(DISHES)) {
    const recipe = ingredientsOf(dish);
    if (recipe.length < partial.length) continue;
    if (partial.every((ing, i) => ing === recipe[i])) return true;
  }
  return false;
}

/**
 * List all ingredients used by any dish in a given district.
 * Drives the ingredient-shelf contents for MVP (all unlocked by default).
 */
export function ingredientsForDistrict(districtId: string): readonly string[] {
  const seen = new Set<string>();
  for (const dish of Object.values(DISHES)) {
    if (dish.district !== districtId) continue;
    for (const ing of ingredientsOf(dish)) seen.add(ing);
  }
  return [...seen];
}
