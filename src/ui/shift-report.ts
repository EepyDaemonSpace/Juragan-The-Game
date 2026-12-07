/**
 * Laporan (shift report) UI (gameplay-loop.md §4.6, lines 863-867).
 * STUB: Awaits i18n system and UI integration (T2 Phase 2).
 * The day-end summary panel showing performance, stars, and next day's warnings.
 */

import type { ShiftReport } from "@game/tycoon/shiftReport";
import type { BranchStatement } from "@game/tycoon/ledger";

// ------------------------------------------------------------ types (placeholder)

export interface ShiftReportData {
  readonly report: ShiftReport;
  readonly statement: BranchStatement;
  readonly menuReport: Array<{
    dishId: string;
    quantity: number;
    revenue: number;
    stars: number;
    status: "best-seller" | "slow" | "normal";
  }>;
  readonly warnings: string[];
  readonly nextDayForecast: { season: "hujan" | "kemarau"; rainChance: number };
}

// ------------------------------------------------------------ constants

export const SHIFT_STAR_COLORS = {
  1: "#888888",
  2: "#F5A623",
  3: "#F8B500",
} as const;

// ------------------------------------------------------------ UI stub (awaits i18n)

/** STUB: Returns empty string until i18n is ready. */
export function renderShiftReport(_data: ShiftReportData): string {
  return "";
}
