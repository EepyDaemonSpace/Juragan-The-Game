/**
 * Heatmap overlays for the Design panel (design/GAME_DESIGN.md §7.6):
 * - Aisle width (red < 1m, green ≥ 1m)
 * - Server path time per table
 * - Kitchen stove sightlines
 * - Dwell zones (how long guests stay at each table)
 */

import Phaser from "phaser";
import { toScreen } from "./iso";
import { WALK_BANDS, WAITER_ZONE, TABLE_HALF_W, TABLE_HALF_D, tableRect, ROOM_BY_ID } from "@game/tycoon/layout";
import { tablesFor, stovesFor, seatsFor, decorRoomAt } from "@game/tycoon/layout";
import type { BranchState } from "@game/tycoon/economy";
import type { DesignRoom, TableRoom } from "@game/tycoon/designCatalog";
import { DECOR_BY_ID } from "@game/tycoon/designCatalog";

export type HeatmapKind = "aisle" | "server" | "sightline" | "dwell" | "off";

export interface HeatmapConfig {
  kind: HeatmapKind;
  branch: BranchState;
  activeRoom?: DesignRoom;
}

/** Draw a heatmap overlay as a Phaser Graphics object. */
export function drawHeatmap(scene: Phaser.Scene, config: HeatmapConfig): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.setDepth(1_000_000); // above restaurant, below UI

  switch (config.kind) {
    case "aisle":
      drawAisleHeatmap(g, config.branch, config.activeRoom);
      break;
    case "server":
      drawServerHeatmap(g, config.branch, config.activeRoom);
      break;
    case "sightline":
      drawSightlineHeatmap(g, config.branch);
      break;
    case "dwell":
      drawDwellHeatmap(g, config.branch, config.activeRoom);
      break;
  }

  return g;
}

/** Aisle width heatmap: shows walkway clearance for tables. Red = blocked/narrow, Green = clear. */
function drawAisleHeatmap(g: Phaser.GameObjects.Graphics, branch: BranchState, room?: DesignRoom): void {
  const rooms: TableRoom[] = room ? [room as TableRoom] : ["dining", "vip", "terrace"];

  for (const r of rooms) {
    const roomDef = ROOM_BY_ID[r];
    if (branch.lots < roomDef.lot) continue;

    const tables = tablesFor(branch, r);
    const [bandMin, bandMax] = WALK_BANDS[r];
    const walkwayRect = { x0: bandMin, y0: roomDef.rect.y0, x1: bandMax, y1: roomDef.rect.y1 };

    // Draw walkway band background (faint)
    const w0 = toScreen(walkwayRect.x0, walkwayRect.y0);
    const w1 = toScreen(walkwayRect.x1, walkwayRect.y1);
    g.fillStyle(0xff6b6b, 0.08);
    g.fillRect(w0.x, w1.y, w1.x - w0.x, w0.y - w1.y);

    // For each table, check its aisle clearance
    for (const t of tables) {
      const rect = tableRect(t, 0.1); // slight grow for visual margin
      const overlapsWalkway = rect.x0 < bandMax && bandMin < rect.x1;

      const s = toScreen(t.x, t.y);
      if (overlapsWalkway) {
        // Red pulsing circle for blocked aisle
        g.fillStyle(0xe5484d, 0.35);
        g.fillCircle(s.x, s.y, 18);
        g.lineStyle(2, 0xe5484d, 0.8);
        g.strokeCircle(s.x, s.y, 20);
      } else {
        // Green check for clear aisle
        g.fillStyle(0x2fa866, 0.25);
        g.fillCircle(s.x, s.y, 14);
        g.lineStyle(2, 0x2fa866, 0.7);
        g.strokeCircle(s.x, s.y, 16);
      }
    }

    // Also check waiter zone in dining
    if (r === "dining") {
      const wz = WAITER_ZONE;
      const wz0 = toScreen(wz.x0, wz.y0);
      const wz1 = toScreen(wz.x1, wz.y1);
      g.fillStyle(0x3d7ef5, 0.06);
      g.fillRect(wz0.x, wz1.y, wz1.x - wz0.x, wz0.y - wz1.y);
      g.lineStyle(1, 0x3d7ef5, 0.4);
      g.strokeRect(wz0.x, wz1.y, wz1.x - wz0.x, wz0.y - wz1.y);
    }
  }
}

/** Server path heatmap: shows walk time from kitchen pass to each table. */
function drawServerHeatmap(g: Phaser.GameObjects.Graphics, branch: BranchState, room?: DesignRoom): void {
  const rooms: TableRoom[] = room ? [room as TableRoom] : ["dining", "vip", "terrace"];
  const allSeats = seatsFor(branch);
  const maxTime = Math.max(...allSeats.map(s => pathTimeToSeat(s)), 1);

  for (const r of rooms) {
    const roomDef = ROOM_BY_ID[r];
    if (branch.lots < roomDef.lot) continue;

    const tables = tablesFor(branch, r);
    for (let i = 0; i < tables.length; i++) {
      const t = tables[i];
      if (!t) continue;
      // Find seats for this table
      const tableSeats = allSeats.filter(s => s.room === r && Math.abs(s.table.x - t.x) < 0.01 && Math.abs(s.table.y - t.y) < 0.01);
      for (const seat of tableSeats) {
        const time = pathTimeToSeat(seat);
        const ratio = time / maxTime;
        // Green (fast) to Red (slow)
        const hue = 120 * (1 - ratio); // 120 = green, 0 = red
        const colorWheel = Phaser.Display.Color.HSVColorWheel(hue / 360);
        const colorObj = colorWheel[0];
        if (!colorObj) continue;
        const color = Phaser.Display.Color.GetColor(colorObj.r, colorObj.g, colorObj.b);
        const alpha = 0.3 + 0.4 * ratio; // more opaque for slower

        const s = toScreen(seat.pos.x, seat.pos.y);
        g.fillStyle(color, alpha);
        g.fillCircle(s.x, s.y, 22);
        // Time indicator - small dot in center
        g.fillStyle(0x000000, 0.7);
        g.fillCircle(s.x, s.y, 6);
        g.fillStyle(0xffffff, 1);
        g.fillCircle(s.x, s.y, 3);
      }
    }
  }
}

/** Kitchen sightline heatmap: shows which stoves have clear line of sight to pass. */
function drawSightlineHeatmap(g: Phaser.GameObjects.Graphics, branch: BranchState): void {
  const kitchen = ROOM_BY_ID.kitchen;
  if (branch.lots < kitchen.lot) return;

  const stoves = stovesFor(branch);
  const pass = { x: 6, y: 5.6 }; // PASS_POINT from layout.ts

  for (const stove of stoves) {
    // Check if wall/blocks between stove and pass
    const hasBlock = checkSightlineBlock(branch, stove, pass);
    const s = toScreen(stove.x, stove.y);

    if (hasBlock) {
      // Red X for blocked
      g.lineStyle(3, 0xe5484d, 0.9);
      g.lineBetween(s.x - 16, s.y - 16, s.x + 16, s.y + 16);
      g.lineBetween(s.x + 16, s.y - 16, s.x - 16, s.y + 16);
      g.fillStyle(0xe5484d, 0.2);
      g.fillCircle(s.x, s.y, 20);
    } else {
      // Green check for clear
      g.fillStyle(0x2fa866, 0.2);
      g.fillCircle(s.x, s.y, 20);
      g.lineStyle(2, 0x2fa866, 0.7);
      g.strokeCircle(s.x, s.y, 22);
    }
  }

  // Draw pass point
  const passS = toScreen(pass.x, pass.y);
  g.fillStyle(0xf5b82e, 1);
  g.fillCircle(passS.x, passS.y, 8);
  g.lineStyle(2, 0x5c3f00, 1);
  g.strokeCircle(passS.x, passS.y, 10);
}

/** Dwell heatmap: shows how long guests stay at tables (based on decor proximity). */
function drawDwellHeatmap(g: Phaser.GameObjects.Graphics, branch: BranchState, room?: DesignRoom): void {
  const rooms: TableRoom[] = room ? [room as TableRoom] : ["dining", "vip", "terrace"];

  for (const r of rooms) {
    const roomDef = ROOM_BY_ID[r];
    if (branch.lots < roomDef.lot) continue;

    const tables = tablesFor(branch, r);
    for (const t of tables) {
      // Base dwell time + bonus from nearby decor charm
      const baseDwell = 45; // seconds
      const charmBonus = calculateCharmNearTable(branch, t, r);
      const totalDwell = baseDwell + charmBonus * 8; // 8 sec per charm point
      const maxDwell = 120;
      const ratio = Math.min(totalDwell / maxDwell, 1);

      // Blue (short) to Gold (long dwell)
      const hue = 220 - ratio * 180; // 220 = blue, 40 = gold
      const colorWheel = Phaser.Display.Color.HSVColorWheel(hue / 360);
      const colorObj = colorWheel[0];
      if (!colorObj) continue;
      const color = Phaser.Display.Color.GetColor(colorObj.r, colorObj.g, colorObj.b);

      const s = toScreen(t.x, t.y);
      g.fillStyle(color, 0.25);
      g.fillCircle(s.x, s.y, 26);
      g.lineStyle(2, color, 0.6);
      g.strokeCircle(s.x, s.y, 28);
    }
  }
}

/** Calculate path time from kitchen pass to a seat. Simplified Manhattan on grid. */
function pathTimeToSeat(seat: { pos: { x: number; y: number }; room: TableRoom }): number {
  const pass = { x: 6, y: 5.6 };
  const doorX = seat.room === "dining" ? 6 : seat.room === "vip" ? 19.5 : 13;
  const door = { x: doorX, y: 20.55 };

  // Path: pass -> door -> seat
  const leg1 = Math.abs(pass.x - door.x) + Math.abs(pass.y - door.y);
  const leg2 = Math.abs(door.x - seat.pos.x) + Math.abs(door.y - seat.pos.y);
  const dist = leg1 + leg2;

  // Walking speed ~1.2 m/s, plus service overhead
  return dist / 1.2 + 2;
}

/** Check if sightline from stove to pass is blocked by decor/walls. */
function checkSightlineBlock(branch: BranchState, stove: { x: number; y: number }, pass: { x: number; y: number }): boolean {
  // Simplified: check if any decor in kitchen blocks the line
  // Note: kitchen is not a DecorRoom, but decor can be placed with place="indoor" which includes kitchen
  const kitchenDecor = (branch.look?.decor ?? []).filter(d => {
    const room = decorRoomAt(branch, { x: d.x, y: d.y });
    return room === "dining" || room === "vip"; // decor in adjacent indoor rooms might block sightline
  });

  for (const d of kitchenDecor) {
    // Check if decor circle intersects line segment
    if (circleLineIntersect(d.x, d.y, 0.5, stove.x, stove.y, pass.x, pass.y)) {
      return true;
    }
  }
  return false;
}

/** Circle-line segment intersection test. */
function circleLineIntersect(cx: number, cy: number, r: number, x1: number, y1: number, x2: number, y2: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;

  const a = dx * dx + dy * dy;
  const b = 2 * (fx * dx + fy * dy);
  const c = (fx * fx + fy * fy) - r * r;

  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return false;

  const sqrtDisc = Math.sqrt(discriminant);
  const t1 = (-b - sqrtDisc) / (2 * a);
  const t2 = (-b + sqrtDisc) / (2 * a);

  return (t1 >= 0 && t1 <= 1) || (t2 >= 0 && t2 <= 1);
}

/** Calculate total charm from decor near a table. */
function calculateCharmNearTable(branch: BranchState, table: { x: number; y: number }, room: TableRoom): number {
  const decor = branch.look?.decor ?? [];
  let charm = 0;
  for (const d of decor) {
    const def = decorRoomAt(branch, { x: d.x, y: d.y }) === room ? d : null;
    if (!def) continue;
    const dist = Math.hypot(def.x - table.x, def.y - table.y);
    if (dist < 3) { // within 3m
      const itemDef = DECOR_BY_ID[def.id];
      if (itemDef) charm += itemDef.charm;
    }
  }
  return charm;
}

/** Ghost preview for dragging tables/stoves/decor. */
export function drawGhostPreview(
  scene: Phaser.Scene,
  kind: "table" | "stove" | "decor",
  x: number,
  y: number,
  valid: boolean,
  radius = 0.5
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.setDepth(900_000);
  const s = toScreen(x, y);
  const color = valid ? 0x2fa866 : 0xe5484d;
  const alpha = valid ? 0.4 : 0.5;

  if (kind === "table") {
    g.fillStyle(color, alpha);
    const w = toScreen(TABLE_HALF_W * 2, 0).x - toScreen(0, 0).x;
    const h = toScreen(0, TABLE_HALF_D * 2).y - toScreen(0, 0).y;
    g.fillRect(s.x - w / 2, s.y - h / 2, w, h);
    g.lineStyle(2, color, 0.8);
    g.strokeRect(s.x - w / 2, s.y - h / 2, w, h);
    // Chairs
    g.fillStyle(color, alpha * 0.6);
    g.fillRect(s.x - w / 2 - 12, s.y - 8, 10, 16);
    g.fillRect(s.x + w / 2 + 2, s.y - 8, 10, 16);
  } else if (kind === "stove") {
    g.fillStyle(color, alpha);
    g.fillCircle(s.x, s.y, 18);
    g.lineStyle(2, color, 0.8);
    g.strokeCircle(s.x, s.y, 20);
  } else {
    // decor - circle with radius
    const r = toScreen(radius, 0).x - toScreen(0, 0).x;
    g.fillStyle(color, alpha);
    g.fillCircle(s.x, s.y, r);
    g.lineStyle(2, color, 0.8);
    g.strokeCircle(s.x, s.y, r);
  }
  return g;
}

/** Charm sparkle effect when placing decor. */
export function createCharmSparkle(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Particles.ParticleEmitter {
  const s = toScreen(x, y);
  const emitter = scene.add.particles(0, 0, "sparkle", {
    x: s.x,
    y: s.y,
    lifespan: 600,
    speed: { min: 20, max: 60 },
    scale: { start: 0.6, end: 0 },
    alpha: { start: 1, end: 0 },
    quantity: 8,
    blendMode: "ADD",
    tint: [0xf5b82e, 0xffd700, 0xfff3d1],
  });
  scene.time.delayedCall(700, () => emitter.destroy());
  return emitter;
}

/** Ambience meter visual (shown in Design panel context bar). */
export function drawAmbienceMeter(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  percent: number // 0-15%
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.setDepth(1_000_000);

  const capped = Math.min(percent, 15) / 15;
  const barW = width * capped;

  // Background
  g.fillStyle(0xebe6dc, 1);
  g.fillRoundedRect(x, y, width, height, 4);

  // Fill (gold gradient)
  const fillG = scene.add.graphics();
  fillG.fillGradientStyle(0xf5b82e, 0xf5b82e, 0xffd700, 0xffd700, 1);
  fillG.fillRoundedRect(x, y, barW, height, 4);

  // Glow when near cap
  if (percent > 12) {
    g.lineStyle(2, 0xf5b82e, 0.8);
    g.strokeRoundedRect(x, y, width, height, 4);
  }

  return g;
}