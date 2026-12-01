/** Tiny typed event bus between the Phaser scene and the DOM HUD. */

import type { DishId, FacilityId, RushId } from "@game/tycoon/data";

export type UiTab = "build" | "staff" | "menu" | "land" | "branches" | "goals";

export interface BusEvents {
  open: { tab: UiTab; focus?: FacilityId };
  earned: { amount: number };
  /** A crowd rush started (`rush` set) or ended / the branch changed (`rush` null). */
  rush: { rush: { id: RushId; endsIn: number } | null };
  /** Reputation reached a new level (gift already paid). */
  "rep-up": { level: number; gift: number };
  /** A dish earned a star. */
  "star-up": { dish: DishId; stars: number };
  /** A tip bubble was collected. */
  tip: { amount: number };
}

type Handler<K extends keyof BusEvents> = (payload: BusEvents[K]) => void;

// Handlers are stored untyped per event name; on()/emit() keep the types paired.
const handlers = new Map<keyof BusEvents, Set<(payload: never) => void>>();

export function on<K extends keyof BusEvents>(event: K, fn: Handler<K>): () => void {
  let set = handlers.get(event);
  if (!set) {
    set = new Set();
    handlers.set(event, set);
  }
  const entry = fn as (payload: never) => void;
  set.add(entry);
  return () => set.delete(entry);
}

export function emit<K extends keyof BusEvents>(event: K, payload: BusEvents[K]): void {
  handlers.get(event)?.forEach((fn) => (fn as Handler<K>)(payload));
}
