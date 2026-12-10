/** Tiny typed event bus between the Phaser scene and the DOM HUD. */

import type { DayStatement } from "@game/tycoon/ledger";
import type { BranchId, DishId, FacilityId, LotNumber, RushId, StaffRole } from "@game/tycoon/data";
import type { DecorId, TableRoom } from "@game/tycoon/designCatalog";
import type { DisasterType } from "@game/tycoon/disasters";
import type { ChallengeResult, ChallengeTier, RushChallenge } from "@game/tycoon/rushChallenge";

export type UiTab = "build" | "staff" | "menu" | "design" | "branches" | "goals";

/** What a tap on the restaurant does while renovating. */
export type DesignTool =
  /** Tap a table, stove or decor item to pick it up, then tap where it goes. */
  | { readonly kind: "arrange" }
  /** Tap the floor to place a new decor item (bought on placing). */
  | { readonly kind: "place"; readonly decor: DecorId };

/** The object picked up in "arrange" mode. */
export type DesignPick =
  | { readonly kind: "table"; readonly room: TableRoom; readonly index: number }
  | { readonly kind: "stove"; readonly index: number }
  | { readonly kind: "decor"; readonly index: number };

/** Where a purchase's effect pops up in the restaurant (§3.7 U9). */
export type PopSpot =
  | { readonly kind: "facility"; readonly id: FacilityId }
  | { readonly kind: "staff"; readonly role: StaffRole }
  | { readonly kind: "lot"; readonly n: LotNumber }
  | { readonly kind: "kitchen" };

export interface BusEvents {
  /** A purchase landed: its effect floats up over the room it changed (§3.7 U9). */
  "effect-pop": { text: string; at: PopSpot };
  /** Renovation mode on/off: the restaurant pauses service while it is on. */
  "design-mode": { on: boolean };
  /** The HUD chose what tapping the restaurant does. */
  "design-tool": { tool: DesignTool };
  /** The scene picked up (or put down: null) an object in arrange mode. */
  "design-pick": { pick: DesignPick | null };
  /** The HUD asks the scene to drop the current pick (e.g. after removing it). */
  "design-clear": Record<string, never>;
  /** Open a dock tab; `focus` is a card to scroll to and flash (its data-card id). */
  open: { tab: UiTab; focus?: string };
  earned: { amount: number };
  /** A crowd rush started (`rush` set) or ended / the branch changed (`rush` null). */
  rush: { rush: { id: RushId; endsIn: number; total?: number } | null };
  /**
   * The HUD asks for the rush and challenge on screen now. A reload can build the HUD after
   * the scene has already restored them, so the scene answers with `rush` and `challenge`.
   */
  "rush-sync": Record<string, never>;
  /** Reputation reached a new level (gift already paid). */
  "rep-up": { level: number };
  /** A dish earned a star. */
  "star-up": { dish: DishId; stars: number };
  /** A tip bubble was collected. */
  tip: { amount: number };
  /** The rush challenge changed (null: none); `result` is set once when it resolves. */
  challenge: { challenge: RushChallenge | null; result?: ChallengeResult };
  /** The player picked a tier on the rush challenge card. */
  "challenge-pick": { tier: ChallengeTier };
  /** A newer online save (another device) replaced this session's state. */
  "cloud-loaded": Record<string, never>;
  /** Mode Pemulihan began (cash below zero at a close) or ended (cash covers a day of costs) (§7.2). */
  recovery: { active: boolean };
  /** The family loan's week: an installment paid or put off, or the loan repaid (§7.3). */
  loan: { kind: "paid" | "delayed" | "repaid"; amount: number; left: number };
  /** The warung closed for the night (02:00) and the day's books were settled (ledger.ts, §7). */
  "day-closed": { statement: DayStatement };
  /** A branch's kitchen fatigue crossed a warning level (§10.3.1). */
  fatigue: { branchId: BranchId; level: number };
  /** An event began in a branch (disasters.ts). */
  disaster: { type: DisasterType; branchId: BranchId; endsAt: number };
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
