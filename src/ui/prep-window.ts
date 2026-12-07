/**
 * Persiapan (prep window) UI (gameplay-loop.md §4.6, lines 854-859).
 * STUB: Awaits i18n system and UI integration (T2 Phase 2).
 * The planning interface shown during the closed window (02:00–06:00).
 */

import type { Phase } from "@game/tycoon/calendar";
import { phaseAt } from "@game/tycoon/calendar";

// ------------------------------------------------------------ types (placeholder)

export interface PrepData {
  readonly forecast: { season: "hujan" | "kemarau"; rainChance: number };
  readonly lastSettings: { lateOpen: boolean };
  readonly suggestedFocus: "rice" | "noodles" | "drinks" | "specialty";
  readonly suggestedSpecial: string | null;
  readonly suggestedOrder: Array<{ itemId: string; quantity: number }>;
  readonly suggestedMarketing: Array<{ type: "spanduk" | "medsos"; budget: number }>;
  readonly suggestedLateOpen: boolean;
  readonly events: Array<{ type: "event" | "challenge"; name: string; tier: 1 | 2 | 3 }>;
}

// ------------------------------------------------------------ helper functions

export function getDisplayPhase(worldMinutes: number): Phase {
  return phaseAt(worldMinutes);
}

export function phaseMinutesRemaining(worldMinutes: number): number {
  const phase = phaseAt(worldMinutes);
  if (phase === "tutup") return 0;

  const phaseStarts: Record<Phase, number> = {
    pagi: 6 * 60,
    siang: 10 * 60,
    sore: 15 * 60,
    malam: 18 * 60,
    larut: 22 * 60,
    tutup: 2 * 60,
  };

  const current = phaseStarts[phase];
  if (phase === "larut") return 240;

  for (const p of ["larut", "tutup"] as Phase[]) {
    if (phaseStarts[p] > current) return phaseStarts[p] - current;
  }
  return 0;
}

export function isClosedWindow(worldMinutes: number): boolean {
  const phase = phaseAt(worldMinutes);
  return phase === "tutup";
}

// ------------------------------------------------------------ UI stub (awaits i18n)

/** STUB: Returns empty string until i18n is ready. */
export function renderPrepPanel(_data: PrepData): string {
  return "";
}
