/**
 * First-time coach marks (gameplay-loop.md §3.7 U8a): which panels' tips the player has
 * already seen. Remembered per device, like the text size; "Tampilkan petunjuk lagi" in
 * Panduan clears it.
 */

/** One tip per panel, in the order a new player usually meets them. */
export const COACH_IDS = ["build", "staff", "menu", "goals", "finance", "level", "weather", "campaign", "order", "report"] as const;
export type CoachId = (typeof COACH_IDS)[number];

const STORAGE_KEY = "wm.coachSeen";

/** Reads the stored list; anything malformed or unknown is ignored, so a bad value only shows tips again. */
export function parseSeen(raw: string | null | undefined): Set<CoachId> {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return new Set(Array.isArray(list) ? COACH_IDS.filter((id) => list.includes(id)) : []);
  } catch {
    return new Set();
  }
}

export function getSeen(): Set<CoachId> {
  try {
    return parseSeen(globalThis.localStorage?.getItem(STORAGE_KEY));
  } catch (err) {
    console.debug("[coach] localStorage read failed", err);
    return new Set();
  }
}

function write(seen: ReadonlySet<CoachId>): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify([...seen]));
  } catch (err) {
    console.debug("[coach] localStorage write failed", err);
  }
}

/** Marks tips as seen (one, or every one for "Lewati semua"). */
export function markSeen(ids: readonly CoachId[]): void {
  const seen = getSeen();
  for (const id of ids) seen.add(id);
  write(seen);
}

/** Shows every tip again. */
export function resetSeen(): void {
  write(new Set());
}
