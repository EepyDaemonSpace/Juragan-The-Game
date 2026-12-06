/**
 * Reload resume: on `pagehide` the game state and the live restaurant (guests, orders,
 * cooking, rush) are written synchronously to sessionStorage, which survives a reload of
 * the same tab. IndexedDB saves are async and can be cut off by the reload, which lost up
 * to one autosave interval of money and reset every guest. A closed tab drops it, and the
 * offline model takes over as before.
 */

import type { BranchId } from "@game/tycoon/data";
import type { RushPlan } from "@game/tycoon/calendar";
import type { RushChallenge } from "@game/tycoon/rushChallenge";
import type { SimSnapshot } from "@game/tycoon/sim";

const KEY = "warung-mimpi:resume";
/** A resume older than this is ignored (the player came back later; offline income applies). */
export const RESUME_MAX_MS = 60_000;
/** At most this much missed time is played through on restore. */
export const RESUME_FAST_FORWARD_SEC = 15;

export interface ResumeSim {
  readonly branch: BranchId;
  readonly snapshot: SimSnapshot;
  /** The rush challenge running at the time (its stake is already in the game state). */
  readonly challenge?: RushChallenge;
  /** The phase's rush roll: which phase it was for, and a rush waiting to start. */
  readonly rolledKey?: string;
  readonly rushPlan?: RushPlan;
}

interface ResumeFile {
  readonly at: number;
  readonly game: unknown;
  readonly sim?: ResumeSim;
}

let simSource: (() => ResumeSim | null) | null = null;

/** The scene registers how to snapshot the restaurant on screen. */
export function setResumeSimSource(fn: (() => ResumeSim | null) | null): void {
  simSource = fn;
}

export function writeResume(game: unknown, now: number = Date.now()): void {
  try {
    let sim: ResumeSim | null = null;
    try {
      sim = simSource?.() ?? null;
    } catch {
      sim = null; // never let a snapshot problem stop the money from being kept
    }
    const file: ResumeFile = { at: now, game, ...(sim ? { sim } : {}) };
    sessionStorage.setItem(KEY, JSON.stringify(file));
  } catch (err) {
    console.warn("[resume] could not keep the game for a reload", err);
  }
}

/** The kept game, if the tab was reloaded within RESUME_MAX_MS; read once at startup. */
export function readResume(now: number = Date.now()): { at: number; game: unknown } | null {
  const f = load();
  if (!f || now - f.at > RESUME_MAX_MS || now < f.at) return null;
  return { at: f.at, game: f.game };
}

/** The kept restaurant for `branch`, once: taking it removes the whole resume. */
export function takeResumeSim(branch: BranchId, now: number = Date.now()): { sim: ResumeSim; elapsedSec: number } | null {
  const f = load();
  clearResume();
  if (!f?.sim || f.sim.branch !== branch || now - f.at > RESUME_MAX_MS || now < f.at) return null;
  return { sim: f.sim, elapsedSec: Math.min(RESUME_FAST_FORWARD_SEC, (now - f.at) / 1000) };
}

export function clearResume(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // storage unavailable: nothing was kept
  }
}

function load(): ResumeFile | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const f = JSON.parse(raw) as Partial<ResumeFile>;
    return typeof f.at === "number" && Number.isFinite(f.at) ? (f as ResumeFile) : null;
  } catch {
    return null;
  }
}
