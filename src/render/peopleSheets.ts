/**
 * Load character sprite sheets and slice them into individual frames.
 *
 * Each sprite sheet is a 4 × 4 grid: one isometric direction per column,
 * one pose per row (idle, walk-left-foot, walk-right-foot, sit).
 *
 *            col 0          col 1           col 2         col 3
 *            front ¾ ↙      front ¾ ↘       back ¾ ↖      back ¾ ↗
 *   row 0    idle   0       idle   4        idle   8      idle  12
 *   row 1    walkL  1       walkL  5        walkL  9      walkL 13
 *   row 2    walkR  2       walkR  6        walkR 10      walkR 14
 *   row 3    sit    3       sit    7        sit   11      sit   15
 *
 * Frames are read column by column, so frame = col × 4 + row, and each
 * direction keeps its four poses together as people.ts expects. Keys:
 * person_<role>_<look>_<frame>
 */

import type Phaser from "phaser";

const COLS = 4;
const ROWS = 4;
const FRAME_COUNT = COLS * ROWS;

export interface FrameRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Source rectangle of `frame` (0–15) in a 4 × 4 sheet of the given size,
 * reading column by column. Cells are floored so sheets whose size is not a
 * multiple of 4 never sample past the edge.
 */
export function sheetFrameRect(frame: number, sheetW: number, sheetH: number): FrameRect {
  if (!Number.isInteger(frame) || frame < 0 || frame >= FRAME_COUNT) throw new RangeError(`frame out of range: ${frame}`);
  const w = Math.floor(sheetW / COLS);
  const h = Math.floor(sheetH / ROWS);
  const col = Math.floor(frame / ROWS);
  const row = frame % ROWS;
  return { x: col * w, y: row * h, w, h };
}

interface CharacterSheet {
  key: string; // e.g. "person_chef_0", "person_guest_5"
  path: string; // e.g. "/assets/characters/sheets/person_chef_0.png"
}

/**
 * All character sheets to load. Update this list to match your generated files.
 * Only list 4 × 4 grid sheets: anything listed here replaces the coded figure.
 * Chef, waiter and farmers use the coded figures until their grid sheets exist.
 */
const SHEETS: CharacterSheet[] = [
  // The guest sheets aren't in public/ yet: listing them made 30 failed loads on every start.
  // Uncomment when public/assets/characters/sheets/person_guest_<0-29>.png exist:
  // ...Array.from({ length: 30 }, (_, i) => ({
  //   key: `person_guest_${i}`,
  //   path: `/assets/characters/sheets/person_guest_${i}.png`,
  // })),
  // Uncomment when chef/waiter/farmer sheets are ready:
  // { key: "person_chef_0", path: "/assets/characters/sheets/person_chef_0.png" },
  // { key: "person_waiter_0", path: "/assets/characters/sheets/person_waiter_0.png" },
  // ...Array.from({ length: 4 }, (_, i) => ({
  //   key: `person_farmer_${i}`,
  //   path: `/assets/characters/sheets/person_farmer_${i}.png`,
  // })),
];

/**
 * Load all character sprite sheets in a Phaser scene's preload phase.
 */
export function preloadCharacterSheets(scene: Phaser.Scene): void {
  for (const sheet of SHEETS) {
    scene.load.image(sheet.key, sheet.path);
  }
}

/**
 * Slice loaded sprite sheets into individual frames and register them as textures.
 * Call this in a scene's create phase, after preload completes.
 */
export function sliceCharacterSheets(scene: Phaser.Scene): void {
  const { textures } = scene;

  for (const sheet of SHEETS) {
    const texture = textures.get(sheet.key);
    if (!texture || texture === textures.get("__MISSING")) {
      console.warn(`Character sheet not loaded: ${sheet.key}`);
      continue;
    }

    const source = texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    if (!source) continue;

    // Slice into 16 frames (4 direction columns × 4 pose rows)
    for (let frame = 0; frame < FRAME_COUNT; frame++) {
      const frameKey = `${sheet.key}_${frame}`;

      // Skip if already registered
      if (textures.exists(frameKey)) continue;

      const r = sheetFrameRect(frame, source.width, source.height);
      const canvas = document.createElement("canvas");
      canvas.width = r.w;
      canvas.height = r.h;
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;

      ctx.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);

      // Register as a Phaser texture
      textures.addCanvas(frameKey, canvas);
    }

    // Remove the original sheet texture to save memory
    textures.remove(sheet.key);
  }
}
