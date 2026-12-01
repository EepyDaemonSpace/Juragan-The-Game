/**
 * Jakarta art set: stylised chibi takes on the real buildings and street
 * furniture of the four Jakarta locations (original drawings that evoke the
 * place, not copies of photographs).
 *
 * Footprint buildings use `bld` (back corner at the origin, visible faces at
 * gy = d — the "left" face — and gx = w — the "right" face); free-standing
 * things use `prop` (anchored at the ground centre).
 */

import type Phaser from "phaser";
import type { AssetSpec } from "./assets";
import { onionTip, puffyDome } from "./chibi";
import { mix, shade, type BoxColors, type Pen } from "./iso";
import { bld, prop } from "./kit";
import { drawCottage, drawKemangCafe, drawKemChicks, drawKvTower, drawLippo, drawWalledVilla } from "./kemang";

type G = Phaser.GameObjects.Graphics;

const WHITE: BoxColors = { top: 0xf7f4ee, left: 0xf3efe4, right: 0xd8d2c4 };
const CREAM: BoxColors = { top: 0xf6eedb, left: 0xf2e6cc, right: 0xd6c8a8 };
const ROOF_RED = 0xc2562e;
const SHUTTER = 0x2f5a46;
const GLASS = 0x7fb6d9;

// ------------------------------------------------------------------ helpers

function shadow(pen: Pen, w: number, d: number): void {
  pen.quad(-0.15, -0.15, w + 0.5, d + 0.45, 0x000000, 0, 0.14);
}

/** Rows of windows on both visible faces. */
function windows(
  pen: Pen,
  w: number,
  d: number,
  z0: number,
  z1: number,
  o: { spacing?: number; ww?: number; wh?: number; floor?: number; color?: number; frame?: number; x0?: number; y0?: number } = {},
): void {
  const sp = o.spacing ?? 0.7;
  const ww = o.ww ?? 0.36;
  const wh = o.wh ?? 12;
  const fl = o.floor ?? 18;
  const c = o.color ?? GLASS;
  for (let z = z0; z + wh <= z1; z += fl) {
    for (let a = (o.x0 ?? 0) + 0.3; a + ww <= w - 0.2; a += sp) {
      if (o.frame !== undefined) pen.leftPanel(d, a - 0.05, a + ww + 0.05, z - 1.5, z + wh + 1.5, o.frame);
      pen.leftPanel(d, a, a + ww, z, z + wh, c);
    }
    for (let a = (o.y0 ?? 0) + 0.3; a + ww <= d - 0.2; a += sp) {
      if (o.frame !== undefined) pen.rightPanel(w, a - 0.05, a + ww + 0.05, z - 1.5, z + wh + 1.5, shade(o.frame, 0.85));
      pen.rightPanel(w, a, a + ww, z, z + wh, shade(c, 0.8));
    }
  }
}

/** Colonial tall windows with louvred shutters either side. */
function shuttered(pen: Pen, w: number, d: number, z0: number, z1: number, floor: number, spacing: number, shutter = SHUTTER): void {
  for (let z = z0; z + 14 <= z1; z += floor) {
    for (let a = 0.35; a + 0.3 <= w - 0.25; a += spacing) {
      pen.leftPanel(d, a - 0.1, a, z, z + 14, shutter);
      pen.leftPanel(d, a, a + 0.26, z, z + 14, 0x3a4652);
      pen.leftPanel(d, a + 0.26, a + 0.36, z, z + 14, shutter);
      pen.leftPanel(d, a - 0.12, a + 0.38, z + 14, z + 16, 0xffffff);
    }
    for (let a = 0.35; a + 0.3 <= d - 0.25; a += spacing) {
      pen.rightPanel(w, a - 0.1, a, z, z + 14, shade(shutter, 0.85));
      pen.rightPanel(w, a, a + 0.26, z, z + 14, 0x2d3640);
      pen.rightPanel(w, a + 0.26, a + 0.36, z, z + 14, shade(shutter, 0.85));
    }
  }
}

/** A row of round columns along gx at gy = y. */
function colsX(pen: Pen, y: number, a: number, b: number, z0: number, h: number, n: number, color = 0xffffff): void {
  for (let i = 0; i < n; i++) {
    const x = a + ((b - a) * (i + 0.5)) / n;
    pen.box(x - 0.1, y - 0.1, x + 0.1, y + 0.1, z0, h, { top: color });
  }
}

/** A row of round columns along gy at gx = x. */
function colsY(pen: Pen, x: number, a: number, b: number, z0: number, h: number, n: number, color = 0xffffff): void {
  for (let i = 0; i < n; i++) {
    const y = a + ((b - a) * (i + 0.5)) / n;
    pen.box(x - 0.1, y - 0.1, x + 0.1, y + 0.1, z0, h, { top: color });
  }
}

/** Triangular pediment on the left face (gy = y) spanning gx a..b. */
function pedLeft(pen: Pen, y: number, a: number, b: number, z: number, h: number, color = 0xf7f4ee): void {
  pen.face([pen.p(a, y, z), pen.p(b, y, z), pen.p((a + b) / 2, y, z + h)], color);
  pen.poly([pen.p(a + 0.35, y, z + 2), pen.p(b - 0.35, y, z + 2), pen.p((a + b) / 2, y, z + h - 4)], shade(color, 0.9));
}

/** Triangular pediment on the right face (gx = x) spanning gy a..b. */
function pedRight(pen: Pen, x: number, a: number, b: number, z: number, h: number, color = 0xe2dccd): void {
  pen.face([pen.p(x, a, z), pen.p(x, b, z), pen.p(x, (a + b) / 2, z + h)], color);
  pen.poly([pen.p(x, a + 0.35, z + 2), pen.p(x, b - 0.35, z + 2), pen.p(x, (a + b) / 2, z + h - 4)], shade(color, 0.9));
}

/** Upright cylinder centred at (cx, cy), radius r tiles. */
function drum(pen: Pen, cx: number, cy: number, r: number, z0: number, h: number, color: number): void {
  const g = pen.g;
  const b = pen.p(cx, cy, z0);
  const t = pen.p(cx, cy, z0 + h);
  const rx = r * 45.25;
  const ry = r * 22.6;
  const strips = 14;
  for (let i = 0; i < strips; i++) {
    const f = i / strips;
    const x = b.x - rx + (2 * rx * i) / strips;
    g.fillStyle(mix(shade(color, 1.02), shade(color, 0.7), f), 1);
    g.fillRect(x, t.y, (2 * rx) / strips + 0.6, b.y - t.y);
  }
  g.fillStyle(mix(shade(color, 1.0), shade(color, 0.72), 0.5), 1);
  g.fillEllipse(b.x, b.y, rx * 2, ry * 2);
  g.fillStyle(shade(color, 1.1), 1);
  g.fillEllipse(t.x, t.y, rx * 2, ry * 2);
  g.lineStyle(0.9, shade(color, 0.6), 0.6);
  g.strokeEllipse(t.x, t.y, rx * 2, ry * 2);
}

/** Tapered square obelisk from half-width r0 at z0 to r1 at z1. */
function taper(pen: Pen, cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, c: BoxColors): void {
  const left = c.left ?? shade(c.top, 0.86);
  const right = c.right ?? shade(c.top, 0.7);
  pen.face([pen.p(cx - r0, cy + r0, z0), pen.p(cx + r0, cy + r0, z0), pen.p(cx + r1, cy + r1, z1), pen.p(cx - r1, cy + r1, z1)], left);
  pen.face([pen.p(cx + r0, cy - r0, z0), pen.p(cx + r0, cy + r0, z0), pen.p(cx + r1, cy + r1, z1), pen.p(cx + r1, cy - r1, z1)], right);
  pen.face([pen.p(cx - r1, cy - r1, z1), pen.p(cx + r1, cy - r1, z1), pen.p(cx + r1, cy + r1, z1), pen.p(cx - r1, cy + r1, z1)], c.top);
  // soft vertical highlight down the lit face
  pen.poly([pen.p(cx - r0 * 0.6, cy + r0, z0), pen.p(cx - r0 * 0.35, cy + r0, z0), pen.p(cx - r1 * 0.35, cy + r1, z1), pen.p(cx - r1 * 0.6, cy + r1, z1)], 0xffffff, 0.35);
}

function flagOn(g: G, x: number, y: number, h = 30): void {
  g.fillStyle(0xd9dde3, 1);
  g.fillRect(x - 1, y - h, 2, h);
  g.fillStyle(0xe5302c, 1);
  g.fillRoundedRect(x + 1, y - h, 14, 5, 1.5);
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(x + 1, y - h + 5, 14, 5, 1.5);
}

/** A sign board of little blocks standing in for lettering. */
function letters(pen: Pen, onLeft: boolean, at: number, a: number, b: number, z0: number, z1: number, bg: number, fg: number): void {
  if (onLeft) pen.leftPanel(at, a, b, z0, z1, bg);
  else pen.rightPanel(at, a, b, z0, z1, bg);
  const n = Math.max(3, Math.floor((b - a) / 0.22));
  const step = (b - a - 0.1) / n;
  for (let i = 0; i < n; i++) {
    const u = a + 0.05 + i * step;
    const tall = (i * 7) % 3 === 0 ? 0.25 : 0.35;
    const zz0 = z0 + (z1 - z0) * tall;
    const zz1 = z1 - (z1 - z0) * 0.25;
    if (onLeft) pen.leftPanel(at + 0.01, u + step * 0.15, u + step * 0.75, zz0, zz1, fg);
    else pen.rightPanel(at + 0.01, u + step * 0.15, u + step * 0.75, zz0, zz1, fg);
  }
}

// ==================================================================== GAMBIR

/**
 * Monas: a stepped plinth, the flared "cawan" platform, the white obelisk,
 * the viewing deck and the gilded flame of independence on its bronze cup.
 */
function monas(): AssetSpec {
  const s = 6;
  const c = s / 2;
  return bld("lm_monas", s, s, 470, (pen) => {
    shadow(pen, s, s);
    pen.box(0, 0, s, s, 0, 5, { top: 0xe3ddd0 });
    pen.box(0.35, 0.35, s - 0.35, s - 0.35, 5, 4, { top: 0xece7dc });
    // stairs up the plinth on the two visible sides
    for (let i = 0; i < 3; i++) {
      pen.box(c - 0.7, s - 0.35 + 0.12 * (2 - i), c + 0.7, s - 0.35 + 0.12 * (3 - i), 0, 3 + i * 2, { top: 0xf4f1ea });
      pen.box(s - 0.35 + 0.12 * (2 - i), c - 0.7, s - 0.35 + 0.12 * (3 - i), c + 0.7, 0, 3 + i * 2, { top: 0xf4f1ea });
    }
    // the cawan: a square bowl, narrow at the foot, flaring to a wide lip
    pen.box(c - 1.35, c - 1.35, c + 1.35, c + 1.35, 9, 20, WHITE);
    for (let i = 0; i < 6; i++) {
      const r = 1.4 + i * 0.1;
      pen.box(c - r, c - r, c + r, c + r, 29 + i * 3.2, 3.2, WHITE);
    }
    pen.box(c - 2.05, c - 2.05, c + 2.05, c + 2.05, 48, 4, { top: 0xf1ece1, left: 0xe6dfcf, right: 0xc9c1b0 });
    // relief panels around the cawan foot
    for (const a of [c - 1.1, c - 0.2, c + 0.7]) {
      pen.leftPanel(c + 1.35, a, a + 0.5, 13, 25, 0xe2dccd);
      pen.rightPanel(c + 1.35, a, a + 0.5, 13, 25, 0xc9c1b0);
    }
    // the obelisk
    taper(pen, c, c, 0.42, 0.3, 52, 380, WHITE);
    // viewing deck (pelataran puncak) and the bronze flame cup
    pen.box(c - 0.52, c - 0.52, c + 0.52, c + 0.52, 380, 9, { top: 0xf1ece1 });
    for (const a of [c - 0.38, c - 0.05, c + 0.24]) {
      pen.leftPanel(c + 0.52, a, a + 0.16, 382, 387, 0x5a7a8a);
      pen.rightPanel(c + 0.52, a, a + 0.16, 382, 387, 0x4a6a7a);
    }
    taper(pen, c, c, 0.28, 0.4, 389, 402, { top: 0x8a6a3a, left: 0x9a7642, right: 0x6e5230 });
    const t = pen.p(c, c, 402);
    const g = pen.g;
    // flowing gilded flame (improved gradient: dark gold → bright gold → pale yellow highlight)
    g.fillStyle(0xb8842a, 1);
    g.fillEllipse(t.x, t.y - 10, 28, 32);
    g.fillStyle(0xd9a52a, 1);
    g.fillEllipse(t.x, t.y - 14, 26, 30);
    g.fillEllipse(t.x + 3, t.y - 30, 18, 26);
    g.fillEllipse(t.x - 2, t.y - 44, 11, 18);
    g.fillCircle(t.x + 1, t.y - 55, 4);
    // mid-tone gold
    g.fillStyle(0xf2c43d, 1);
    g.fillEllipse(t.x - 2, t.y - 18, 20, 24);
    g.fillEllipse(t.x + 2, t.y - 32, 11, 18);
    // bright highlights
    g.fillStyle(0xfff2a8, 1);
    g.fillEllipse(t.x - 6, t.y - 20, 8, 12);
    g.fillEllipse(t.x + 1, t.y - 36, 5, 8);
    g.fillStyle(0xfffdf4, 0.8);
    g.fillEllipse(t.x - 8, t.y - 22, 4, 6);
  }, 1.1);
}

/** Gambir station: long white hall with green arches; the line runs on the deck under green canopies. */
function gambirStation(): AssetSpec {
  const [w, d] = [6, 18];
  return bld("lm_gambir", w, d, 140, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, 5, d, 0, 4, { top: 0xd9dde3 });
    pen.box(0.15, 0.1, 4.9, d - 0.1, 4, 40, { top: 0xf4f6f8, left: 0xf2f4f6, right: 0xdfe4e9 });
    // arcade of green arches along the west front (enhanced with deeper shadow + arch detail)
    for (let a = 0.5; a < d - 0.5; a += 0.9) {
      pen.rightPanel(4.9, a, a + 0.55, 6, 26, 0x58b88a);
      pen.rightPanel(4.9, a + 0.05, a + 0.5, 8, 22, 0x3f9a70);
      pen.rightPanel(4.9, a + 0.1, a + 0.45, 10, 20, 0x2d7a5a); // deeper arch shadow
      pen.rightPanel(4.9, a, a + 0.55, 30, 38, 0x9fd8bc);
      pen.rightPanel(4.9, a + 0.15, a + 0.4, 32, 36, 0xbce8d0); // lighter highlight on arch inner
    }
    for (let a = 0.5; a < 4.6; a += 0.9) {
      pen.leftPanel(d - 0.1, a, a + 0.55, 6, 26, 0x58b88a);
      pen.leftPanel(d - 0.1, a + 0.1, a + 0.45, 10, 20, 0x2d7a5a);
    }
    // entrance portico in the middle of the front
    pen.box(4.9, d / 2 - 2, w, d / 2 + 2, 0, 3, { top: 0xe8ecef });
    colsY(pen, w - 0.2, d / 2 - 1.8, d / 2 + 1.8, 3, 26, 5, 0xf4f6f8);
    pen.box(4.8, d / 2 - 2.1, w + 0.05, d / 2 + 2.1, 29, 5, { top: 0x6fcf9a, left: 0x58b88a, right: 0x3f9a70 });
    letters(pen, false, w + 0.06, d / 2 - 1.4, d / 2 + 1.4, 29.5, 33.5, 0x3f9a70, 0xffffff);
    // platform deck
    pen.box(-0.05, -0.05, 5.05, d + 0.05, 44, 6, { top: 0xc7ccd1 });
    for (let a = 0; a < d; a += 0.4) pen.quad(0.3, a, 1.9, a + 0.12, 0x8a7a6a, 50);
    pen.quad(0.5, 0, 0.56, d, 0x9aa3ad, 50.5);
    pen.quad(1.64, 0, 1.7, d, 0x9aa3ad, 50.5);
    // an Argo train standing at platform 1
    pen.box(0.45, 0.6, 1.75, d - 0.6, 50, 18, { top: 0xf4f6f8, left: 0xf2f4f6, right: 0xe1e6ea });
    for (let a = 0.8; a < d - 0.8; a += 0.45) pen.rightPanel(1.75, a, a + 0.28, 59, 65, 0x4f93c4);
    pen.rightPanel(1.75, 0.6, d - 0.6, 53, 55, 0xff8a3d);
    pen.rightPanel(1.75, 0.6, d - 0.6, 55, 57, 0x2f5fa8);
    // canopy columns and the row of light-green umbrella roofs
    for (let a = 1; a < d; a += 3) for (const x of [2.4, 4.6]) pen.box(x - 0.08, a - 0.08, x + 0.08, a + 0.08, 50, 26, { top: 0xf4f6f8 });
    for (let a = 0; a < d - 0.5; a += 3) pen.hipRoof(1.9, a + 0.1, 5.1, a + 2.9, 76, 12, 0x8fd8a8);
  }, 1.1);
}

/** Elevated railway (along gy): concrete piers, deck, rails and catenary. */
function railViaduct(key: string, d: number, train: "none" | "krl" | "argo"): AssetSpec {
  const w = 2.4;
  return bld(key, w, d, 120, (pen) => {
    pen.quad(0.2, 0, w + 0.3, d, 0x000000, 0, 0.1);
    for (let y = 1; y < d; y += 2) {
      pen.box(0.7, y - 0.3, 1.7, y + 0.3, 0, 46, { top: 0xc7ccd1, left: 0xd2d7dc, right: 0xaeb5bd });
      pen.box(0.2, y - 0.35, 2.2, y + 0.35, 40, 6, { top: 0xc7ccd1 });
    }
    pen.box(0, 0, w, d, 46, 7, { top: 0xbfc5cc, left: 0xd8dde2, right: 0xb4bbc3 });
    for (let a = 0; a < d; a += 0.4) pen.quad(0.45, a, 1.95, a + 0.12, 0x8a7a6a, 53);
    pen.quad(0.65, 0, 0.71, d, 0x9aa3ad, 53.5);
    pen.quad(1.69, 0, 1.75, d, 0x9aa3ad, 53.5);
    pen.box(w - 0.12, 0, w, d, 53, 6, { top: 0xe8ecef });
    pen.box(0, 0, 0.12, d, 53, 6, { top: 0xe8ecef });
    if (train !== "none") {
      const body = train === "krl" ? 0xe3e8ee : 0xf6f7f8;
      pen.box(0.5, 0.2, 1.9, d - 0.2, 54, 19, { top: shade(body, 1.04), left: body, right: shade(body, 0.88) });
      for (let a = 0.4; a < d - 0.4; a += 0.42) pen.rightPanel(1.9, a, a + 0.26, 63, 70, 0x3f5a73);
      if (train === "krl") {
        pen.rightPanel(1.9, 0.2, d - 0.2, 57, 59, 0xe5302c);
        pen.rightPanel(1.9, 0.2, d - 0.2, 59, 60.5, 0xf2c43d);
        for (let a = 2.2; a < d - 0.5; a += 2.4) pen.rightPanel(1.9, a, a + 0.08, 54, 73, 0x9aa3ad);
      } else {
        pen.rightPanel(1.9, 0.2, d - 0.2, 57, 59, 0xff8a3d);
        pen.rightPanel(1.9, 0.2, d - 0.2, 59, 61, 0x2f5fa8);
      }
      pen.leftPanel(d - 0.2, 0.7, 1.7, 63, 71, 0x2d3640);
      pen.leftPanel(d - 0.2, 0.6, 1.8, 56, 59, train === "krl" ? 0xe5302c : 0x2f5fa8);
    }
    // catenary masts and wire
    for (let y = 0.3; y < d; y += 4) {
      pen.box(0.05, y - 0.06, 0.17, y + 0.06, 53, 40, { top: 0x9aa3ad });
      pen.line(pen.p(0.1, y, 92), pen.p(1.3, y, 92), 0x7b8591, 1.4);
    }
    pen.line(pen.p(1.2, 0, 88), pen.p(1.2, d, 88), 0x3a2a33, 1, 0.7);
  }, 1.2);
}

/** A KRL commuter train standing at grade on its own track (along gy). */
function trainGround(key: string, d: number): AssetSpec {
  const w = 1.6;
  // a KRL car is ~3.6 m tall; at this asset's size factor that is ~64 px
  return bld(key, w, d, 90, (pen) => {
    pen.quad(0, 0, w, d, 0x9a8f7e);
    for (let a = 0; a < d; a += 0.4) pen.quad(0.15, a, 1.45, a + 0.12, 0x7a5a3c);
    pen.box(0.15, 0.2, 1.45, d - 0.2, 4, 58, { top: 0xe8ecf0, left: 0xe3e8ee, right: 0xc9d0d8 });
    for (let a = 0.4; a < d - 0.4; a += 0.42) pen.rightPanel(1.45, a, a + 0.26, 30, 50, 0x3f5a73);
    for (let a = 1.1; a < d - 0.5; a += 2.4) pen.rightPanel(1.45, a, a + 0.4, 8, 46, 0x9aa3ad);
    pen.rightPanel(1.45, 0.2, d - 0.2, 14, 19, 0xe5302c);
    pen.rightPanel(1.45, 0.2, d - 0.2, 19, 23, 0xf2c43d);
    for (let a = 2.2; a < d - 0.5; a += 2.4) pen.rightPanel(1.45, a, a + 0.08, 4, 62, 0x9aa3ad);
    pen.leftPanel(d - 0.2, 0.4, 1.2, 30, 52, 0x2d3640);
    pen.leftPanel(d - 0.2, 0.3, 1.3, 12, 20, 0xe5302c);
    pen.box(0.6, d / 2 - 0.3, 1, d / 2 + 0.3, 62, 8, { top: 0x5b636e });
  }, 1.3);
}

/** Gereja Immanuel: round white church with a Doric portico and a domed lantern. */
function immanuel(): AssetSpec {
  const s = 5;
  return bld("lm_immanuel", s, s, 160, (pen) => {
    shadow(pen, s, s);
    pen.box(0.2, 0.2, s - 0.2, s - 0.2, 0, 6, { top: 0xe8e2d4 });
    drum(pen, 2.5, 2.5, 1.85, 6, 46, 0xf6f2e8);
    // drum detail: arched window openings
    for (const ang of [0.3, 0.75, 1.2]) {
      const x = 2.5 + Math.cos(ang) * 1.86;
      const y = 2.5 + Math.sin(ang) * 1.86;
      const p0 = pen.p(x, y, 16);
      pen.g.fillStyle(0x6b8fa8, 1);
      pen.g.fillRoundedRect(p0.x - 3, p0.y - 18, 6, 18, 3);
    }
    // portico on the west (right) face
    pen.box(3.9, 1.3, s, 3.7, 6, 2, { top: 0xf0ece2 });
    colsY(pen, s - 0.2, 1.4, 3.6, 8, 34, 4, 0xfbf9f4);
    pen.box(3.85, 1.2, s + 0.05, 3.8, 42, 5, WHITE);
    pedRight(pen, s + 0.05, 1.2, 3.8, 47, 16);
    // drum, dome and lantern
    drum(pen, 2.5, 2.5, 1.35, 52, 14, 0xf2eee5);
    const c = pen.p(2.5, 2.5, 66);
    puffyDome(pen.g, c.x, c.y, 58, 29, 40, 0xe9ecef, [], false);
    // enhanced octagonal lantern with better detail
    drum(pen, 2.5, 2.5, 0.35, 104, 16, 0xf0ece2);
    const t = pen.p(2.5, 2.5, 118);
    // octagaonal lantern sides (8 tiny window openings)
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const lx = t.x + Math.cos(ang) * 8;
      const ly = t.y + Math.sin(ang) * 8;
      pen.g.fillStyle(0x4f6fa8, 0.8);
      pen.g.fillRect(lx - 1.5, ly - 1.5, 3, 3);
    }
    puffyDome(pen.g, t.x, t.y, 13, 6, 9, 0xe9ecef, [], false);
    // gilded finial cross
    pen.line(t, { x: t.x, y: t.y - 22 }, 0xd4a854, 2.5);
    pen.line({ x: t.x - 5, y: t.y - 17 }, { x: t.x + 5, y: t.y - 17 }, 0xd4a854, 2.5);
  }, 1.2);
}

/** Gereja Katedral: neo-gothic grey stone, twin openwork spires on the west front. */
function katedral(): AssetSpec {
  const [w, d] = [7, 4];
  return bld("lm_katedral", w, d, 280, (pen) => {
    shadow(pen, w, d);
    const stone = { top: 0xc9cfd6, left: 0xbcc3cb, right: 0x9aa3ad };
    pen.box(0.2, 0.6, w - 1.2, d - 0.6, 0, 46, stone);
    for (let a = 0.6; a < w - 1.6; a += 0.8) {
      pen.leftPanel(d - 0.6, a, a + 0.32, 10, 36, 0x4f6fa8);
      pen.circle(a + 0.16, d - 0.6, 36, 3.6, 0x4f6fa8);
    }
    pen.gableRoof(0.1, 0.5, w - 1.1, d - 0.5, 46, 26, 0x6b737d, 0xbcc3cb);
    // the central flèche (taller, sharper)
    const f = pen.p(w / 2 - 0.6, d / 2, 72);
    pen.g.fillStyle(0x5b636e, 1);
    pen.g.fillPoints([{ x: f.x - 3.5, y: f.y }, { x: f.x + 3.5, y: f.y }, { x: f.x, y: f.y - 56 }], true);
    pen.g.fillStyle(0x4a5560, 1);
    pen.g.fillPoints([{ x: f.x, y: f.y }, { x: f.x + 3.5, y: f.y }, { x: f.x, y: f.y - 56 }], true);
    pen.g.fillStyle(0x9aa3ad, 1);
    pen.g.fillRect(f.x - 1.2, f.y - 60, 2.4, 6);
    // west front with rose window and twin towers
    pen.box(w - 1.4, 0.3, w, d - 0.3, 0, 60, stone);
    pen.rightPanel(w, 1.5, 2.5, 8, 30, 0x5a4a3a);
    const rose = pen.p(w, 2, 44);
    // rose window: outer ring + radial petal geometry
    pen.g.fillStyle(0x4f6fa8, 1);
    pen.g.fillCircle(rose.x, rose.y, 7);
    // inner ring of petals (8 petals)
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const px = rose.x + Math.cos(ang) * 4;
      const py = rose.y + Math.sin(ang) * 4;
      pen.g.fillStyle(0x6b7f98, 1);
      pen.g.fillEllipse(px, py, 1.8, 2.5);
    }
    pen.g.lineStyle(1, 0xc9cfd6, 1);
    pen.g.strokeCircle(rose.x, rose.y, 7);
    pen.g.strokeCircle(rose.x, rose.y, 4);
    for (const y of [0.3, d - 1.3]) {
      pen.box(w - 1.3, y, w, y + 1, 0, 110, stone);
      pen.rightPanel(w, y + 0.3, y + 0.7, 70, 100, 0x3a4652);
      pen.leftPanel(y + 1, w - 1, w - 0.5, 70, 100, 0x3a4652);
      const tip = pen.p(w - 0.65, y + 0.5, 110);
      const g = pen.g;
      g.fillStyle(0x7b8591, 1);
      g.fillPoints([{ x: tip.x - 18, y: tip.y + 4 }, { x: tip.x + 18, y: tip.y + 4 }, { x: tip.x, y: tip.y - 120 }], true);
      g.fillStyle(0x5b636e, 1);
      g.fillPoints([{ x: tip.x, y: tip.y + 4 }, { x: tip.x + 18, y: tip.y + 4 }, { x: tip.x, y: tip.y - 120 }], true);
      // openwork tracery
      g.lineStyle(1, 0xc9cfd6, 0.8);
      for (let k = 1; k < 6; k++) {
        const yy = tip.y + 4 - k * 20;
        const half = 18 * (1 - k / 6);
        g.lineBetween(tip.x - half, yy, tip.x + half, yy);
      }
      g.fillStyle(0x3a2a33, 1);
      g.fillRect(tip.x - 1, tip.y - 134, 2, 16);
      g.fillRect(tip.x - 5, tip.y - 128, 10, 2);
    }
  }, 1.1);
}

/** Balai Kota DKI: two-storey white colonial hall with a pedimented portico (faces +gy). */
function balaiKota(): AssetSpec {
  const [w, d] = [10, 4];
  return bld("lm_balaikota", w, d, 120, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 5, { top: 0xe3ddd0 });
    pen.box(0.15, 0.15, w - 0.15, d - 0.6, 5, 40, WHITE);
    shuttered(pen, w - 0.15, d - 0.6, 10, 44, 18, 0.75, 0x5a7a8a);
    // window detail tiles: subtle horizontal tile work above shuttered windows
    for (let a = 0.5; a < w - 0.4; a += 0.95) {
      pen.leftPanel(d - 0.6, a, a + 0.25, 25, 27, 0xd9cfc4);
      pen.leftPanel(d - 0.6, a + 0.25, a + 0.5, 25, 27, 0xc9bfb0);
      pen.leftPanel(d - 0.6, a + 0.5, a + 0.75, 25, 27, 0xd9cfc4);
    }
    // portico: refined columns with sharper definition
    pen.box(3.5, d - 1, w - 3.5, d, 5, 3, { top: 0xf0ece2 });
    colsX(pen, d - 0.2, 3.6, w - 3.6, 8, 32, 6, 0xfbf9f4);
    // base and capitals
    for (let i = 0; i < 6; i++) {
      const x = 3.6 + (w - 7.2) * (i / 5);
      pen.box(x - 0.08, d - 0.35, x + 0.08, d - 0.15, 32, 1.5, { top: 0xe8e2d4 });
      pen.box(x - 0.12, d + 0.02, x + 0.12, d + 0.1, 32, 1, { top: 0xd9cfc4 });
    }
    pen.box(3.4, d - 1.05, w - 3.4, d + 0.02, 40, 6, WHITE);
    pedLeft(pen, d + 0.02, 3.4, w - 3.4, 46, 18);
    pen.hipRoof(0.05, 0.05, w - 0.05, d - 0.55, 45, 16, 0x7a6658);
    const f = pen.p(w / 2, d / 2 - 0.3, 64);
    flagOn(pen.g, f.x, f.y, 34);
  }, 1.2);
}

/** A modern government office tower (Balai Kota Blok G / city offices). */
function govTower(key: string, h: number, body: number): AssetSpec {
  const [w, d] = [4, 4];
  return bld(key, w, d, h + 30, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 18, { top: 0xd9dde3, left: 0xe8ecef, right: 0xc4ccd5 });
    pen.leftPanel(d, 0.3, w - 0.3, 2, 14, 0x6fb8e8);
    pen.box(0.2, 0.2, w - 0.2, d - 0.2, 18, h - 18, { top: shade(body, 1.06), left: body, right: shade(body, 0.8) });
    // window banding rhythm (every 11 z-units, bands of glass with shadow depth)
    for (let z = 24; z < h - 8; z += 11) {
      pen.leftPanel(d - 0.2, 0.35, w - 0.35, z, z + 6, 0x5f93b8);
      pen.rightPanel(w - 0.2, 0.35, d - 0.35, z, z + 6, 0x4a7a9c);
      // darker shadow band between glazing rows
      if (z + 7 < h - 8) {
        pen.leftPanel(d - 0.2, 0.35, w - 0.35, z + 6.5, z + 7.5, 0x3a5a78);
        pen.rightPanel(w - 0.2, 0.35, d - 0.35, z + 6.5, z + 7.5, 0x2a4a68);
      }
    }
    // vertical fins (tighter, more rhythmic)
    for (let a = 0.6; a < w - 0.4; a += 0.8) pen.leftPanel(d - 0.19, a, a + 0.08, 20, h - 4, shade(body, 1.1));
    for (let a = 0.6; a < d - 0.4; a += 0.8) pen.rightPanel(w - 0.19, a, a + 0.08, 20, h - 4, shade(body, 0.9));
    // recessed glass corners (lit differently from main façade)
    pen.leftPanel(d - 0.05, 0.15, 0.3, 24, h - 10, 0x4a8ab8);
    pen.rightPanel(w - 0.05, 0.15, 0.3, 24, h - 10, 0x3a7a98);
    // rooftop: AC units cluster
    pen.box(1, 1, w - 1, d - 1, h, 12, { top: 0xc4ccd5 });
    // AC unit boxes (grey metal)
    for (const [ax, ay] of [[0.6, 0.8], [2.2, 0.9], [1.4, 2.6], [2.8, 2.4]] as const) {
      pen.box(ax, ay, ax + 0.6, ay + 0.5, h + 2, 3.5, { top: 0x9aa3ad, left: 0x8a939d, right: 0x7a8389 });
    }
  }, 1.2);
}

/** Patung Arjuna Wijaya ("Patung Kuda"): the bronze chariot and horses on a fountain island. */
function arjuna(): AssetSpec {
  const s = 4;
  return bld("lm_arjuna", s, s, 130, (pen) => {
    const g = pen.g;
    const c = pen.p(2, 2, 0);
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(c.x + 4, c.y + 4, 250, 120);
    g.fillStyle(0xd9d4c8, 1);
    g.fillEllipse(c.x, c.y, 240, 116);
    g.fillStyle(0x7fd0ef, 1);
    g.fillEllipse(c.x, c.y - 4, 220, 102);
    g.fillStyle(0xbfeaff, 0.8);
    for (const [dx, dy] of [[-70, -6], [60, 10], [-20, 24], [30, -24]] as const) g.fillEllipse(c.x + dx, c.y + dy, 30, 8);
    // rocky base
    g.fillStyle(0x8a7a6a, 1);
    g.fillEllipse(c.x, c.y - 8, 130, 52);
    g.fillStyle(0x9a8a78, 1);
    g.fillEllipse(c.x - 6, c.y - 14, 110, 40);
    // eight horses in two fanned rows, leaping toward +gx
    const bronze = 0x6e5a3a;
    for (let i = 0; i < 8; i++) {
      const row = i % 2;
      const k = Math.floor(i / 2);
      const hx = c.x - 26 + k * 18 + row * 8;
      const hy = c.y - 30 - row * 10 - k * 2;
      g.fillStyle(row === 0 ? bronze : shade(bronze, 0.82), 1);
      g.fillEllipse(hx, hy, 26, 14);
      g.fillPoints([{ x: hx + 8, y: hy - 4 }, { x: hx + 20, y: hy - 22 }, { x: hx + 26, y: hy - 18 }, { x: hx + 14, y: hy + 2 }], true);
      g.fillEllipse(hx + 24, hy - 22, 10, 8);
      g.fillRect(hx - 10, hy + 4, 3, 12);
      g.fillPoints([{ x: hx + 6, y: hy + 4 }, { x: hx + 14, y: hy - 2 }, { x: hx + 18, y: hy + 2 }, { x: hx + 9, y: hy + 7 }], true);
    }
    // chariot with Arjuna drawing his bow
    g.fillStyle(shade(bronze, 0.9), 1);
    g.fillRoundedRect(c.x - 62, c.y - 52, 40, 26, 6);
    g.fillStyle(0x4e3f28, 1);
    g.fillCircle(c.x - 50, c.y - 24, 11);
    g.fillStyle(0x8a7450, 1);
    g.fillCircle(c.x - 50, c.y - 24, 5);
    g.fillStyle(bronze, 1);
    g.fillRoundedRect(c.x - 52, c.y - 86, 12, 36, 5);
    g.fillCircle(c.x - 46, c.y - 92, 7);
    g.lineStyle(2.4, 0x4e3f28, 1);
    g.beginPath();
    g.arc(c.x - 34, c.y - 78, 22, -1.9, 1.9, false);
    g.strokePath();
    g.fillRoundedRect(c.x - 64, c.y - 76, 10, 26, 4);
    g.fillCircle(c.x - 59, c.y - 80, 6);
  }, 1.4);
}

/** Sarinah: the 1960s department store slab with its vertical fins and rooftop sign. */
function sarinah(): AssetSpec {
  const [w, d] = [6, 4];
  return bld("lm_sarinah", w, d, 470, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 30, { top: 0xe8ecef, left: 0xf2f4f6, right: 0xd6dbe0 });
    pen.leftPanel(d, 0.3, w - 0.3, 3, 24, 0x6fb8e8);
    pen.rightPanel(w, 0.3, d - 0.3, 3, 24, 0x4f93c4);
    pen.box(0.3, 0.3, w - 0.3, d - 0.3, 30, 380, { top: 0xf4f6f8, left: 0xf2f4f6, right: 0xd8dde2 });
    for (let z = 36; z < 404; z += 12) {
      pen.leftPanel(d - 0.3, 0.5, w - 0.5, z, z + 7, 0x7d9fb8);
      pen.rightPanel(w - 0.3, 0.5, d - 0.5, z, z + 7, 0x6688a2);
    }
    for (let a = 0.45; a < w - 0.4; a += 0.4) pen.leftPanel(d - 0.29, a, a + 0.07, 32, 408, 0xffffff);
    for (let a = 0.45; a < d - 0.4; a += 0.4) pen.rightPanel(w - 0.29, a, a + 0.07, 32, 408, 0xe8ecef);
    pen.box(0.6, 0.6, w - 0.6, d - 0.6, 410, 8, { top: 0xc4ccd5 });
    pen.box(1, d - 0.75, w - 1, d - 0.6, 418, 26, { top: 0xe5302c, left: 0xe5302c, right: 0xb8261f });
    letters(pen, true, d - 0.59, 1.15, w - 1.15, 422, 440, 0xe5302c, 0xffffff);
  }, 1.1);
}

/** Gedung Pancasila: white neoclassical hall on Jl. Pejambon (portico faces +gx). */
function pancasila(): AssetSpec {
  const [w, d] = [6, 8];
  return bld("lm_pancasila", w, d, 110, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 5, { top: 0xe3ddd0 });
    pen.box(0.2, 0.2, w - 1, d - 0.2, 5, 40, WHITE);
    shuttered(pen, w - 1, d - 0.2, 10, 44, 18, 0.8, 0x6b8fa8);
    pen.box(w - 1, 2.2, w, d - 2.2, 5, 2, { top: 0xf0ece2 });
    colsY(pen, w - 0.2, 2.3, d - 2.3, 7, 34, 6, 0xfbf9f4);
    pen.box(w - 1.05, 2.1, w + 0.02, d - 2.1, 41, 6, WHITE);
    pedRight(pen, w + 0.02, 2.1, d - 2.1, 47, 16);
    pen.hipRoof(0.1, 0.1, w - 0.9, d - 0.1, 45, 18, 0x8a8f96);
  }, 1.2);
}

/** Monumen Pembebasan Irian Barat: a man breaking his chains, atop a tall plinth. */
const irianBarat = prop("lm_irian_barat", 140, 330, 70, 300, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x + 4, y + 2, 120, 34);
  pen.box(-0.9, -0.9, 0.9, 0.9, 0, 10, { top: 0xd9d4c8 });
  pen.box(-0.6, -0.6, 0.6, 0.6, 10, 8, { top: 0xe3ddd0 });
  // two splayed pylons meeting under the figure
  g.fillStyle(0xe8e2d4, 1);
  g.fillPoints([{ x: x - 34, y: y - 18 }, { x: x - 18, y: y - 18 }, { x: x - 3, y: y - 190 }, { x: x - 10, y: y - 190 }], true);
  g.fillStyle(0xc9c1b0, 1);
  g.fillPoints([{ x: x + 18, y: y - 18 }, { x: x + 34, y: y - 18 }, { x: x + 10, y: y - 190 }, { x: x + 3, y: y - 190 }], true);
  g.fillStyle(0xf1ece1, 1);
  g.fillRoundedRect(x - 14, y - 196, 28, 10, 3);
  // bronze figure, arms flung wide with broken chains
  const b = 0x6e5a3a;
  g.fillStyle(b, 1);
  g.fillRoundedRect(x - 9, y - 250, 18, 54, 7);
  g.fillCircle(x, y - 258, 9);
  g.fillRoundedRect(x - 9, y - 216, 7, 22, 3);
  g.fillRoundedRect(x + 2, y - 216, 7, 22, 3);
  g.lineStyle(6, b, 1);
  g.lineBetween(x - 6, y - 240, x - 40, y - 272);
  g.lineBetween(x + 6, y - 240, x + 40, y - 272);
  g.fillCircle(x - 42, y - 275, 5);
  g.fillCircle(x + 42, y - 275, 5);
  g.lineStyle(2, 0x4e3f28, 1);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) g.strokeCircle(x + sx * (46 + k * 6), y - 278 + k * 5, 2.6);
  }
});

/** Iron fence with gilt spear tips on a white kerb (Monas perimeter), along gx or gy. */
function ironFence(key: string, len: number, alongX: boolean): AssetSpec {
  const [w, d] = alongX ? [len, 0.3] : [0.3, len];
  return bld(key, w, d, 36, (pen) => {
    pen.box(0, 0, w, d, 0, 5, { top: 0xf4f1ea });
    const n = Math.round(len / 0.25);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * len;
      const p0 = alongX ? pen.p(a, 0.15, 5) : pen.p(0.15, a, 5);
      pen.g.fillStyle(0x2d2a3e, 1);
      pen.g.fillRect(p0.x - 0.8, p0.y - 22, 1.6, 22);
      pen.g.fillStyle(0xd9a52a, 1);
      pen.g.fillTriangle(p0.x - 2, p0.y - 22, p0.x + 2, p0.y - 22, p0.x, p0.y - 27);
    }
    for (const z of [9, 22]) {
      const a = alongX ? pen.p(0, 0.15, z) : pen.p(0.15, 0, z);
      const b = alongX ? pen.p(len, 0.15, z) : pen.p(0.15, len, z);
      pen.line(a, b, 0x2d2a3e, 1.6);
    }
    for (let a = 0; a <= len; a += 2) {
      if (alongX) pen.box(a - 0.15, -0.05, a + 0.15, 0.35, 0, 30, { top: 0xf4f1ea });
      else pen.box(-0.05, a - 0.15, 0.35, a + 0.15, 0, 30, { top: 0xf4f1ea });
    }
  });
}

/** A park gate: two white piers with a dark lintel and a little sign (gate across a path along gy). */
function parkGate(key: string, span: number): AssetSpec {
  const [w, d] = [span, 0.6];
  return bld(key, w, d, 90, (pen) => {
    for (const x of [0, w - 0.6]) {
      pen.box(x, 0, x + 0.6, d, 0, 54, WHITE);
      pen.box(x - 0.05, -0.05, x + 0.65, d + 0.05, 54, 6, { top: 0xd9a52a });
      const t = pen.p(x + 0.3, d / 2, 60);
      onionTip(pen.g, t.x, t.y, 4, 0xd9a52a);
    }
    pen.box(0.2, 0.1, w - 0.2, d - 0.1, 42, 8, { top: 0x2d2a3e, left: 0x3a3a46, right: 0x2d2a3e });
    letters(pen, true, d - 0.09, 0.8, w - 0.8, 43, 49, 0x2d2a3e, 0xf2c43d);
  });
}

/** Lenggang Jakarta: a food court kiosk row under a big orange roof. */
function lenggang(): AssetSpec {
  const [w, d] = [6, 2.4];
  return bld("lenggang_kios", w, d, 80, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 3, { top: 0xd9d4c8 });
    for (let a = 0.2; a < w - 0.3; a += 1.2) {
      const col = [0xf2b33d, 0x58c46d, 0x4f8fe8, 0xe8574f, 0xf07fb0][Math.round(a / 1.2) % 5] ?? 0xf2b33d;
      pen.box(a, 0.3, a + 1.05, 1.5, 3, 22, { top: 0xf6efe0, left: 0xf2ead8, right: 0xd6cbb2 });
      pen.leftPanel(1.5, a + 0.1, a + 0.95, 8, 20, 0x2d2a3e);
      pen.leftPanel(1.5, a + 0.05, a + 1.0, 21, 25, col);
      pen.box(a + 0.1, 1.5, a + 0.95, 1.75, 3, 9, { top: 0xffffff });
    }
    for (const x of [0.2, w / 2, w - 0.2]) for (const y of [0.2, d - 0.2]) pen.box(x - 0.07, y - 0.07, x + 0.07, y + 0.07, 3, 34, { top: 0x8a5a3c });
    pen.hipRoof(-0.2, -0.1, w + 0.2, d + 0.1, 37, 16, 0xe87a3a);
  });
}

/** A TransJakarta busway shelter on a raised median platform (along gy). */
function halteTj(): AssetSpec {
  const [w, d] = [1.4, 6];
  return bld("halte_tj", w, d, 80, (pen) => {
    pen.box(0, 0, w, d, 0, 12, { top: 0xc7ccd1 });
    pen.box(0.1, 0.2, w - 0.1, d - 0.2, 12, 30, { top: 0xe8f4fb, left: 0xbfe0f2, right: 0x9ccbe4 });
    for (let a = 0.4; a < d - 0.4; a += 0.7) pen.rightPanel(w - 0.1, a, a + 0.5, 14, 38, 0x8fc9e8);
    pen.box(-0.05, 0.1, w + 0.05, d - 0.1, 42, 5, { top: 0x2f5fa8, left: 0x2f5fa8, right: 0x244a85 });
    pen.rightPanel(w + 0.06, 0.4, 2.2, 43, 46, 0xe5302c);
    pen.box(0.2, d - 0.3, w - 0.2, d + 0.6, 0, 4, { top: 0x9aa3ad });
  }, 1.4);
}

/** JPO: a roofed pedestrian bridge spanning a road along gy (the bridge runs along gx). */
function jpo(): AssetSpec {
  const [w, d] = [9, 1.4];
  return bld("jpo", w, d, 110, (pen) => {
    for (const x of [0, w - 1.2]) {
      pen.box(x, 0, x + 1.2, d, 0, 64, { top: 0xc7ccd1, left: 0xd8dde2, right: 0xaeb5bd });
      for (let z = 4; z < 60; z += 8) pen.leftPanel(d, x + 0.1, x + 1.1, z, z + 1.5, 0x9aa3ad);
    }
    for (const x of [2.6, w - 2.6]) pen.box(x - 0.15, 0.5, x + 0.15, 0.9, 0, 60, { top: 0x9aa3ad });
    pen.box(0, 0.1, w, d - 0.1, 60, 5, { top: 0xbfc5cc, left: 0xd8dde2, right: 0xb4bbc3 });
    for (let a = 0.2; a < w; a += 0.35) pen.box(a, d - 0.18, a + 0.05, d - 0.1, 65, 12, { top: 0x2f5fa8 });
    pen.box(0, d - 0.2, w, d - 0.1, 76, 2, { top: 0x2f5fa8 });
    for (let a = 0.6; a < w; a += 2) pen.box(a - 0.05, 0.15, a + 0.05, 0.25, 65, 24, { top: 0x9aa3ad });
    pen.gableRoof(-0.1, 0, w + 0.1, d, 88, 10, 0x4f8fe8, 0xd8dde2);
  }, 1.4);
}

/** Park bench: metal frame with wooden slats (Medan Merdeka seating). */
const bangkuTaman = prop("bangku_taman", 100, 60, 50, 50, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y + 2, 70, 16);
  // metal legs (iron grey)
  g.fillStyle(0x5a5a5a, 1);
  g.fillRoundedRect(x - 54, y - 2, 10, 20, 2);
  g.fillRoundedRect(x + 44, y - 2, 10, 20, 2);
  // frame bracing
  g.lineStyle(2, 0x4a4a4a, 1);
  g.lineBetween(x - 50, y - 2, x + 50, y - 2);
  // wooden seat slats (warm tan, spaced)
  for (let i = 0; i < 5; i++) {
    g.fillStyle(0xa87a3a, 1);
    g.fillRoundedRect(x - 44 + i * 22, y - 2, 18, 4, 1);
    g.fillStyle(0x9a6a2a, 0.5);
    g.fillRect(x - 44 + i * 22, y - 1, 18, 2);
  }
  // backrest
  g.fillStyle(0x5a5a5a, 1);
  g.fillRoundedRect(x - 52, y - 18, 8, 18, 2);
  g.fillRoundedRect(x + 44, y - 18, 8, 18, 2);
  for (let i = 0; i < 4; i++) {
    g.fillStyle(0xa87a3a, 1);
    g.fillRoundedRect(x - 44 + i * 24, y - 20, 18, 3, 1);
  }
});

/** News stand kiosk: magazine rack on street corner. */
const kuiosBerita = prop("kuios_berita", 100, 120, 50, 110, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y + 1, 50, 14);
  // wooden kiosk body (warm brown frame)
  g.fillStyle(0x8a6a4a, 1);
  g.fillRoundedRect(x - 28, y - 10, 56, 20, 3);
  // display window/opening
  g.fillStyle(0xf2e8d8, 1);
  g.fillRoundedRect(x - 24, y - 6, 48, 12, 2);
  // magazines/papers (colorful spines)
  const colors = [0xe5302c, 0x2f5fa8, 0xf2c43d, 0x58c46d] as const;
  for (let i = 0; i < colors.length; i++) {
    g.fillStyle(colors[i]!, 1);
    g.fillRect(x - 20 + i * 12, y - 4, 10, 8);
  }
  // roof
  g.fillStyle(0x7a6658, 1);
  g.fillPoints([{ x: x - 32, y: y - 10 }, { x: x + 32, y: y - 10 }, { x: x, y: y - 28 }], true);
  // signage board
  g.fillStyle(0x2d2a3e, 1);
  g.fillRect(x - 4, y - 36, 8, 8);
  g.fillStyle(0xf2c43d, 1);
  g.fillRect(x - 3, y - 35, 6, 6);
});

/** Street lamp: classic Jakarta style with warm bulb. */
const lampuJalan = prop("lampu_jalan", 60, 160, 30, 150, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y, 16, 8);
  // pole (metal grey)
  g.fillStyle(0x5a5a5a, 1);
  g.fillRect(x - 2.5, y - 100, 5, 100);
  // lantern top bracket
  g.fillStyle(0x2d2a3e, 1);
  g.fillRect(x - 8, y - 100, 16, 4);
  // lantern body (glass-like)
  g.fillStyle(0xe8ecef, 1);
  g.fillRoundedRect(x - 12, y - 94, 24, 18, 3);
  // panes
  g.lineStyle(1, 0x7a8591, 1);
  g.strokeRoundedRect(x - 12, y - 94, 24, 18, 3);
  g.lineBetween(x - 1, y - 94, x - 1, y - 76);
  g.lineBetween(x - 12, y - 85, x + 12, y - 85);
  // warm bulb inside (amber glow)
  g.fillStyle(0xf2c43d, 1);
  g.fillCircle(x, y - 85, 5);
  g.fillStyle(0xfff2a8, 0.6);
  g.fillCircle(x, y - 85, 3);
  // base
  g.fillStyle(0x2d2a3e, 1);
  g.fillRoundedRect(x - 10, y + 2, 20, 4, 1);
});

/** Traffic light: red-amber-green, standing on poles (Medan Merdeka standard). */
const lampuMerah = prop("lampu_merah", 60, 140, 30, 132, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y, 20, 8);
  // pole
  g.fillStyle(0x5a5a5a, 1);
  g.fillRect(x - 2, y - 96, 4, 96);
  // top mounting bracket
  g.fillStyle(0x2d2a3e, 1);
  g.fillRect(x - 2, y - 96, 24, 4);
  g.fillStyle(0x4a4652, 1);
  g.fillRoundedRect(x + 14, y - 108, 16, 48, 4);
  // lights: red, amber, green (animated state: show red lit, others dim)
  g.fillStyle(0x8a3a2a, 1);
  g.fillCircle(x + 22, y - 100, 5.5);
  g.fillStyle(0xe5302c, 1);
  g.fillCircle(x + 22, y - 100, 4.5);
  g.fillStyle(0x6b5a2a, 1);
  g.fillCircle(x + 22, y - 80, 5.5);
  g.fillStyle(0xf2c43d, 1);
  g.fillCircle(x + 22, y - 80, 3.5);
  g.fillStyle(0x2f5a3a, 1);
  g.fillCircle(x + 22, y - 60, 5.5);
  g.fillStyle(0x58c46d, 1);
  g.fillCircle(x + 22, y - 60, 3.5);
  // base mounting
  g.fillStyle(0x4a4652, 1);
  g.fillRoundedRect(x - 10, y - 50, 20, 8, 2);
});

/** Street vendor cart (sate/meatball skewer cart, common on Medan Merdeka). */
const kartePedagang = prop("karte_pedagang", 100, 100, 50, 80, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.14);
  g.fillEllipse(x, y + 2, 70, 20);
  // cart body (yellow/cream with red trim)
  g.fillStyle(0x9a7a5a, 1);
  g.fillRoundedRect(x - 38, y - 8, 76, 16, 4);
  g.fillStyle(0xf2d39a, 1);
  g.fillRoundedRect(x - 36, y - 6, 72, 12, 3);
  // red stripe
  g.fillStyle(0xe5302c, 1);
  g.fillRect(x - 36, y - 6, 72, 2);
  g.fillRect(x - 36, y + 4, 72, 2);
  // charcoal grill/stove on top
  g.fillStyle(0x4a4a4a, 1);
  g.fillRoundedRect(x - 20, y - 24, 40, 14, 3);
  g.fillStyle(0x2d2a3e, 1);
  g.fillEllipse(x, y - 18, 16, 6);
  // smoke wisps (subtle)
  g.fillStyle(0xffffff, 0.2);
  g.fillCircle(x - 4, y - 30, 3);
  g.fillCircle(x + 6, y - 32, 2.5);
  // skewers stacked (brown handles)
  for (let i = 0; i < 5; i++) {
    g.fillStyle(0x8a6a4a, 1);
    g.fillRect(x - 10 + i * 5, y - 28, 3, 12);
  }
  // wheels
  g.fillStyle(0x2d2a3e, 1);
  g.fillCircle(x - 32, y + 6, 4);
  g.fillCircle(x + 32, y + 6, 4);
  g.fillStyle(0x5a5a5a, 1);
  g.fillCircle(x - 32, y + 6, 2);
  g.fillCircle(x + 32, y + 6, 2);
  // push handle (wooden pole)
  g.lineStyle(3, 0x9a7650, 1);
  g.lineBetween(x - 42, y - 8, x - 54, y - 36);
});


/** A roadside billboard on a single pole, with an abstract poster. */
function baliho(key: string, a: number, b: number): AssetSpec {
  return prop(key, 120, 210, 60, 200, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(x, y, 30, 10);
    g.fillStyle(0x7b8591, 1);
    g.fillRect(x - 3, y - 120, 6, 120);
    g.fillStyle(0x5b636e, 1);
    g.fillRoundedRect(x - 50, y - 186, 100, 70, 5);
    g.fillStyle(a, 1);
    g.fillRoundedRect(x - 46, y - 182, 92, 62, 4);
    g.fillStyle(b, 1);
    g.fillCircle(x + 22, y - 152, 20);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(x - 40, y - 172, 46, 8, 2);
    g.fillRoundedRect(x - 40, y - 158, 34, 6, 2);
    g.fillRoundedRect(x - 40, y - 134, 26, 8, 3);
    g.fillStyle(0x3a2a33, 1);
    for (const dx of [-30, 0, 30]) g.fillRect(x + dx - 1, y - 192, 2, 8);
  });
}

// ================================================================== KOTA TUA

/** Museum Fatahillah (the old Stadhuis): two storeys of green-shuttered windows, red roof, cupola. */
function fatahillah(): AssetSpec {
  const [w, d] = [14, 4.5];
  return bld("lm_fatahillah", w, d, 150, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 5, { top: 0xd9d4c8 });
    pen.box(0.2, 0.2, w - 0.2, d - 0.4, 5, 50, WHITE);
    shuttered(pen, w - 0.2, d - 0.4, 11, 52, 22, 0.82);
    // projecting central bay with porch and first-floor balcony
    const m = w / 2;
    pen.box(m - 1.6, d - 0.9, m + 1.6, d, 5, 50, WHITE);
    pen.leftPanel(d, m - 0.45, m + 0.45, 5, 24, 0x6b4a30);
    pen.leftPanel(d, m - 0.38, m + 0.38, 7, 22, 0x8a5a3c);
    colsX(pen, d + 0.15, m - 1.5, m + 1.5, 5, 22, 4, 0xfbf9f4);
    pen.box(m - 1.65, d - 0.05, m + 1.65, d + 0.35, 27, 3, { top: 0xf0ece2 });
    for (let a = m - 1.6; a < m + 1.6; a += 0.22) pen.box(a, d + 0.25, a + 0.05, d + 0.3, 30, 8, { top: 0x2d2a3e });
    pen.leftPanel(d, m - 0.35, m + 0.35, 31, 47, SHUTTER);
    pen.hipRoof(0, 0, w, d - 0.3, 55, 20, ROOF_RED);
    // cupola: square drum, octagonal lantern, dome and finial
    pen.box(m - 1, d / 2 - 1, m + 1, d / 2 + 1, 64, 22, WHITE);
    pen.leftPanel(d / 2 + 1, m - 0.45, m + 0.45, 68, 82, SHUTTER);
    pen.rightPanel(m + 1, d / 2 - 0.35, d / 2 + 0.35, 68, 82, shade(SHUTTER, 0.85));
    pen.box(m - 1.15, d / 2 - 1.15, m + 1.15, d / 2 + 1.15, 86, 4, { top: 0xf0ece2 });
    drum(pen, m, d / 2, 0.72, 90, 14, 0xf6f2e8);
    for (const ang of [0.4, 0.9, 1.4]) {
      const q = pen.p(m + Math.cos(ang) * 0.73, d / 2 + Math.sin(ang) * 0.73, 93);
      pen.g.fillStyle(SHUTTER, 1);
      pen.g.fillRoundedRect(q.x - 2.5, q.y - 9, 5, 9, 2);
    }
    const c = pen.p(m, d / 2, 104);
    puffyDome(pen.g, c.x, c.y, 34, 16, 22, ROOF_RED, [], false);
    onionTip(pen.g, c.x, c.y - 22, 4.5, 0xf0c04a);
    pen.line({ x: c.x, y: c.y - 36 }, { x: c.x, y: c.y - 46 }, 0x3a2a33, 1.6);
  }, 1.1);
}

/** Museum Wayang: a narrow Dutch house with a tall stepped gable at its west end (+gx face). */
function museumWayang(): AssetSpec {
  const [w, d] = [7, 4];
  return bld("lm_museum_wayang", w, d, 150, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 4, { top: 0xd9d4c8 });
    pen.box(0.1, 0.2, w - 0.1, d - 0.2, 4, 46, WHITE);
    shuttered(pen, w - 0.1, d - 0.2, 10, 50, 20, 0.8, 0x4a3a2c);
    pen.gableRoof(0, 0.1, w - 0.4, d - 0.1, 50, 26, 0x9a3f28, 0xf3efe4);
    // stepped gable on the west end
    const x = w - 0.1;
    const steps = [
      [0.2, d - 0.2, 50],
      [0.6, d - 0.6, 62],
      [1.0, d - 1.0, 74],
      [1.4, d - 1.4, 86],
    ] as const;
    for (const [a, b, z] of steps) pen.face([pen.p(x, a, z), pen.p(x, b, z), pen.p(x, b, z + 12), pen.p(x, a, z + 12)], 0xe9e4d8);
    pen.face([pen.p(x, 1.7, 98), pen.p(x, d - 1.7, 98), pen.p(x, d / 2, 110)], 0xe9e4d8);
    pen.rightPanel(x + 0.01, d / 2 - 0.3, d / 2 + 0.3, 60, 80, 0x3a4652);
    pen.rightPanel(x + 0.01, d / 2 - 0.15, d / 2 + 0.15, 88, 96, 0x3a4652);
    pen.rightPanel(x + 0.01, d / 2 - 0.4, d / 2 + 0.4, 4, 26, 0x5a3b28);
  }, 1.2);
}

/** Museum Seni Rupa dan Keramik: neoclassical portico of eight columns facing +gx. */
function seniRupa(): AssetSpec {
  const [w, d] = [6, 10];
  return bld("lm_seni_rupa", w, d, 120, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 6, { top: 0xd9d4c8 });
    pen.box(0.2, 0.2, w - 1.4, d - 0.2, 6, 44, WHITE);
    shuttered(pen, w - 1.4, d - 0.2, 12, 46, 20, 0.9, 0x6b8fa8);
    // broad stairs up to the portico
    pen.rightPanel(w - 1.4, 1.2, d - 1.2, 6, 46, 0xb9b2a2);
    for (let a = 1.6; a < d - 1.6; a += 0.9) pen.rightPanel(w - 1.39, a, a + 0.4, 12, 36, 0x5a4a3a);
    for (let i = 0; i < 3; i++) pen.box(w - 1.4 + i * 0.25, 1.2, w - 1.15 + i * 0.25, d - 1.2, 0, 6 - i * 2, { top: 0xf0ece2 });
    for (let i = 0; i < 8; i++) {
      const y = 1.5 + ((d - 3) * (i + 0.5)) / 8;
      pen.box(w - 0.75, y - 0.15, w - 0.45, y + 0.15, 6, 44, { top: 0xffffff, left: 0xfbf9f4, right: 0xe2dccd });
    }
    pen.hipRoof(0.1, 0.1, w - 1.3, d - 0.1, 50, 16, 0x9a3f28);
    pen.box(w - 1.5, 1.2, w - 0.35, d - 1.2, 50, 8, WHITE);
    pedRight(pen, w - 0.35, 1.2, d - 1.2, 58, 24);
  }, 1.2);
}

/** Café Batavia: two-storey white colonial corner house with dark shutters and a red roof. */
function cafeBatavia(): AssetSpec {
  const [w, d] = [6, 5];
  return bld("lm_cafe_batavia", w, d, 110, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 4, { top: 0xd9d4c8 });
    pen.box(0.15, 0.15, w - 0.15, d - 0.15, 4, 44, WHITE);
    shuttered(pen, w - 0.15, d - 0.15, 9, 46, 20, 0.7, 0x2d3a34);
    pen.box(0.1, d - 0.5, w - 0.1, d + 0.2, 26, 2.5, { top: 0xf0ece2 });
    pen.hipRoof(0, 0, w, d, 48, 20, ROOF_RED);
    for (const x of [1.5, w - 1.5]) pen.box(x - 0.2, d / 2 - 0.2, x + 0.2, d / 2 + 0.2, 60, 14, { top: 0xf3efe4 });
    for (const [x, y] of [[1, d + 0.5], [3, d + 0.5], [w + 0.4, 1.5]] as const) {
      const p0 = pen.p(x, y, 0);
      puffyDome(pen.g, p0.x, p0.y - 30, 18, 8, 9, 0xf6efe0, [0xffffff, 0x2d3a34]);
      pen.g.fillStyle(0xd9dde3, 1);
      pen.g.fillRect(p0.x - 1, p0.y - 30, 2, 30);
    }
  }, 1.2);
}

/** Kantor Pos Fatahillah: white post office with a raised central bay and clock. */
function kantorPos(): AssetSpec {
  const [w, d] = [8, 4];
  return bld("lm_pos_kota", w, d, 110, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 4, { top: 0xd9d4c8 });
    pen.box(0.15, 0.15, w - 0.15, d - 0.15, 4, 40, CREAM);
    windows(pen, w - 0.15, d - 0.15, 10, 42, { spacing: 0.65, ww: 0.32, wh: 14, floor: 18, color: 0x5a7a8a, frame: 0xffffff });
    pen.box(w / 2 - 1.3, 0.1, w / 2 + 1.3, d - 0.05, 4, 62, CREAM);
    pen.leftPanel(d - 0.05, w / 2 - 0.5, w / 2 + 0.5, 4, 26, 0x6b4a30);
    const clk = pen.p(w / 2, d - 0.05, 52);
    pen.g.fillStyle(0xffffff, 1);
    pen.g.fillCircle(clk.x, clk.y, 7);
    pen.g.lineStyle(1.4, 0x3a2a33, 1);
    pen.g.strokeCircle(clk.x, clk.y, 7);
    pen.g.lineBetween(clk.x, clk.y, clk.x, clk.y - 5);
    pen.g.lineBetween(clk.x, clk.y, clk.x + 4, clk.y);
    pen.box(0.1, 0.1, w - 0.1, d - 0.1, 44, 4, { top: 0xf0e4c8 });
    pen.box(w / 2 - 1.4, 0, w / 2 + 1.4, d, 66, 4, { top: 0xf0e4c8 });
    pen.box(w / 2 - 0.3, d / 2 - 0.3, w / 2 + 0.3, d / 2 + 0.3, 70, 6, { top: 0xe5302c });
  }, 1.2);
}

/** Toko Merah: the long red-brick merchant house on Kali Besar Barat (long along gy). */
function tokoMerah(): AssetSpec {
  const [w, d] = [4, 10];
  return bld("lm_toko_merah", w, d, 110, (pen) => {
    shadow(pen, w, d);
    const brick = { top: 0xc04a32, left: 0xb5452f, right: 0x963726 };
    pen.box(0, 0, w, d, 0, 4, { top: 0xd9d4c8 });
    pen.box(0.15, 0.15, w - 0.15, d - 0.15, 4, 46, brick);
    for (let z = 8; z < 48; z += 5) {
      pen.leftPanel(d - 0.14, 0.2, w - 0.2, z, z + 0.6, 0xa13d2a);
      pen.rightPanel(w - 0.14, 0.2, d - 0.2, z, z + 0.6, 0x82301f);
    }
    shuttered(pen, w - 0.15, d - 0.15, 10, 48, 21, 0.75, 0x2f4a3a);
    pen.hipRoof(0, 0, w, d, 50, 18, 0xa8452a);
  }, 1.2);
}

/** Stasiun Jakarta Kota (Beos): art-deco front block before a great barrel-vaulted hall (front faces +gy). */
function stasiunKota(): AssetSpec {
  const [w, d] = [12, 9];
  return bld("lm_stasiun_kota", w, d, 150, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 4, { top: 0xd9dde3 });
    // the train hall behind
    pen.box(1.5, 0.2, w - 1.5, d - 2.2, 4, 40, { top: 0xf4f6f8, left: 0xeef1f4, right: 0xd8dde2 });
    pen.gableRoof(1.4, 0.1, w - 1.4, d - 2.1, 44, 40, 0xd6dbe0, 0xeef1f4);
    for (let a = 1; a < d - 2.4; a += 0.7) pen.rightPanel(w - 1.5, a, a + 0.4, 10, 38, 0x6fb8e8);
    // the front block: wings and the tall central frontispiece
    pen.box(0.1, d - 2.4, w - 0.1, d - 0.1, 4, 36, { top: 0xf7f4ee, left: 0xf4f1ea, right: 0xdcd6c8 });
    for (let a = 0.5; a < w - 0.4; a += 0.7) {
      if (a > w / 2 - 2 && a < w / 2 + 1.8) continue;
      pen.leftPanel(d - 0.1, a, a + 0.42, 8, 32, 0x4f6f8a);
    }
    pen.box(w / 2 - 2, d - 2.6, w / 2 + 2, d, 4, 80, { top: 0xf7f4ee, left: 0xf4f1ea, right: 0xdcd6c8 });
    for (let a = w / 2 - 1.7; a < w / 2 + 1.6; a += 0.42) pen.leftPanel(d, a, a + 0.3, 30, 70, 0x6fa8d0);
    for (let z = 36; z < 70; z += 8) pen.leftPanel(d + 0.01, w / 2 - 1.75, w / 2 + 1.75, z, z + 1.2, 0xf4f1ea);
    pen.leftPanel(d, w / 2 - 1.2, w / 2 + 1.2, 4, 26, 0x3a4652);
    letters(pen, true, d + 0.02, w / 2 - 1.6, w / 2 + 1.6, 73, 80, 0xf4f1ea, 0x2d2a3e);
    pen.box(0.1, d - 3.2, 1.4, d - 2.2, 4, 46, WHITE);
    pen.box(w - 1.4, d - 3.2, w - 0.1, d - 2.2, 4, 46, WHITE);
  }, 1.1);
}

/** A neglected colonial house: stained walls, a collapsed roof and a fig tree growing out of it. */
function ruin(key: string, tone: number): AssetSpec {
  const [w, d] = [4, 3];
  return bld(key, w, d, 130, (pen) => {
    shadow(pen, w, d);
    const wall = { top: tone, left: shade(tone, 0.95), right: shade(tone, 0.78) };
    pen.box(0.1, 0.1, w - 0.1, d - 0.1, 0, 44, wall);
    for (let z = 10; z < 42; z += 18) {
      for (let a = 0.4; a < w - 0.4; a += 0.8) pen.leftPanel(d - 0.1, a, a + 0.36, z, z + 13, 0x3a3640);
      for (let a = 0.4; a < d - 0.4; a += 0.8) pen.rightPanel(w - 0.1, a, a + 0.36, z, z + 13, 0x2d2a33);
    }
    // streaks of damp
    for (const a of [0.7, 2.1, 3.2]) pen.leftPanel(d - 0.09, a, a + 0.25, 4, 30, shade(tone, 0.72), 0.5);
    pen.hipRoof(0, 0, w * 0.55, d, 44, 14, 0x8a4a30);
    const t = pen.p(w * 0.75, d / 2, 44);
    const g = pen.g;
    g.fillStyle(0x6b4a30, 1);
    g.fillRect(t.x - 3, t.y - 30, 6, 30);
    for (const [dx, dy, r, c] of [[-14, -40, 20, 0x4f9a48], [12, -46, 22, 0x5aa84a], [0, -60, 20, 0x6cbf4f]] as const) {
      g.fillStyle(c, 1);
      g.fillCircle(t.x + dx, t.y + dy, r);
    }
    g.lineStyle(1.4, 0x6b4a30, 0.9);
    g.lineBetween(t.x - 2, t.y, t.x - 10, t.y + 34);
    g.lineBetween(t.x + 2, t.y, t.x + 8, t.y + 30);
  }, 1.3);
}

/** A Glodok gateway: red pillars, a green-tiled curved roof (spans along gx). */
function gapuraGlodok(): AssetSpec {
  const [w, d] = [5, 0.6];
  return bld("gapura_glodok", w, d, 110, (pen) => {
    for (const x of [0, w - 0.5]) {
      pen.box(x, 0, x + 0.5, d, 0, 60, { top: 0xd9312d, left: 0xc8312d, right: 0xa8261f });
      pen.box(x - 0.08, -0.08, x + 0.58, d + 0.08, 0, 5, { top: 0x8a8a8a });
    }
    pen.box(0, 0.05, w, d - 0.05, 54, 10, { top: 0xd9312d, left: 0xc8312d, right: 0xa8261f });
    letters(pen, true, d - 0.04, 1.2, w - 1.2, 56, 62, 0xf2c43d, 0xc8312d);
    pen.hipRoof(-0.4, -0.2, w + 0.4, d + 0.2, 64, 16, 0x3f9a70);
    const g = pen.g;
    for (const x of [-0.4, w + 0.4]) {
      const q = pen.p(x, d / 2, 66);
      g.fillStyle(0x3f9a70, 1);
      g.fillTriangle(q.x - 6, q.y + 2, q.x + 6, q.y + 2, q.x + (x < 0 ? -8 : 8), q.y - 12);
    }
    const top = pen.p(w / 2, d / 2, 82);
    g.fillStyle(0xf2c43d, 1);
    g.fillCircle(top.x, top.y, 5);
  });
}

/** Living-statue street performer, sprayed silver. */
const manusiaPatung = prop("manusia_patung", 50, 110, 25, 100, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.14);
  g.fillEllipse(x, y, 34, 10);
  pen.box(-0.25, -0.25, 0.25, 0.25, 0, 14, { top: 0xd9d4c8 });
  const s = 0xc9cfd6;
  const sd = 0x8e97a3;
  // chunky silver toy: fat body, round head, tall hat, raised arm
  g.fillStyle(sd, 1);
  g.fillRoundedRect(x - 6, y - 32, 7, 18, 3);
  g.fillRoundedRect(x + 0, y - 32, 7, 18, 3);
  g.fillStyle(s, 1);
  g.fillRoundedRect(x - 8, y - 32, 6, 18, 3);
  g.fillRoundedRect(x - 10, y - 60, 20, 32, 9);
  g.fillStyle(sd, 1);
  g.fillRoundedRect(x + 2, y - 58, 8, 28, 6);
  g.lineStyle(5, s, 1);
  g.lineBetween(x + 8, y - 50, x + 17, y - 68);
  g.fillStyle(s, 1);
  g.fillCircle(x + 17, y - 69, 3.2);
  g.fillCircle(x, y - 68, 11);
  g.fillStyle(sd, 1);
  g.fillEllipse(x + 6, y - 66, 7, 14);
  g.fillStyle(0xe8ecef, 1);
  g.fillEllipse(x - 1, y - 77, 26, 7);
  g.fillRoundedRect(x - 7, y - 90, 14, 14, 4);
  g.fillStyle(sd, 1);
  g.fillRect(x + 2, y - 88, 5, 12);
  g.fillStyle(0xf28b82, 0.45);
  g.fillCircle(x - 6, y - 64, 2.3);
  g.fillCircle(x + 3, y - 64, 2.3);
  g.fillStyle(0x4a505a, 1);
  g.fillCircle(x - 4, y - 69, 1.2);
  g.fillCircle(x + 3, y - 69, 1.2);
  g.fillStyle(0xffffff, 0.65);
  g.fillEllipse(x - 5, y - 45, 4, 20);
  g.fillEllipse(x - 5, y - 71, 4, 6);
  g.fillStyle(0xffffff, 0.9);
  g.fillCircle(x - 6, y - 82, 1.3);
});

// ==================================================================== KEMANG

/** A Kemang café in a converted house: concrete, timber slats, glass, plants. */
function kemangCafe(key: string, style: 0 | 1 | 2): AssetSpec {
  return bld(key, 4, 3, 110, (pen) => drawKemangCafe(pen, style), 1.4);
}

/** A walled Kemang villa: perimeter wall and sliding gate, a white house and a pool. */
function walledVilla(key: string, wallTone: number, roof: number | null): AssetSpec {
  return bld(key, 6, 6, 110, (pen) => drawWalledVilla(pen, 6, 6, wallTone, roof), 1.3);
}

/**
 * Kem Chicks: the Kemang supermarket. A long two-storey block with a deep
 * green canopy over the glass shopfront, a green-banded parapet carrying the
 * sign, a rooftop plant deck and a covered drop-off porch.
 */
function kemChicks(): AssetSpec {
  return bld("lm_kemchicks", 7, 4, 110, (pen) => drawKemChicks(pen, 7, 4), 1.3);
}

/**
 * A Kemang Village residential tower: a two-storey podium with a glass lobby,
 * a white shaft with balcony slabs and vertical fins, a recessed glass corner
 * and a stepped crown with a lit band.
 */
function kvTower(key: string, h: number, crown: number): AssetSpec {
  return bld(key, 4, 3, h + 70, (pen) => drawKvTower(pen, h, crown), 1.1);
}

/**
 * Lippo Mall Kemang: a stepped retail podium. Glass atrium and entrance
 * canopy in front, banded cladding, a windowless cinema box on the roof with
 * the sign, a rooftop car-park deck and a garden edge.
 */
function lippoKemang(): AssetSpec {
  return bld("lm_lippo_kemang", 9, 6, 140, (pen) => drawLippo(pen, 9, 6), 1.2);
}
/** Pos satpam: a small guard post with a striped boom gate. */
const posSatpam = prop("pos_satpam", 90, 90, 40, 70, (pen) => {
  pen.quad(-0.45, -0.4, 0.55, 0.5, 0x000000, 0, 0.14);
  pen.box(-0.4, -0.4, 0.4, 0.4, 0, 26, { top: 0xf6f3ea, left: 0xf3efe4, right: 0xd8d2c4 });
  pen.leftPanel(0.4, -0.25, 0.25, 10, 22, 0x7fb6d9);
  pen.rightPanel(0.4, -0.25, 0.1, 10, 22, 0x5f96b9);
  pen.hipRoof(-0.5, -0.5, 0.5, 0.5, 26, 10, 0x37a85a);
  const g = pen.g;
  const a = pen.p(0.45, 0.6, 12);
  const b = pen.p(0.45, 2, 12);
  g.lineStyle(3, 0xffffff, 1);
  g.lineBetween(a.x, a.y, b.x, b.y);
  g.lineStyle(3, 0xe5302c, 1);
  for (let t = 0.15; t < 1; t += 0.3) g.lineBetween(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.x + (b.x - a.x) * (t + 0.12), a.y + (b.y - a.y) * (t + 0.12));
});

/** Warkop: a corner coffee kiosk hung with strips of drink sachets, a bench in front. */
const warkop = prop("warkop", 110, 110, 50, 84, (pen) => {
  pen.quad(-0.6, -0.5, 0.8, 0.8, 0x000000, 0, 0.14);
  pen.box(-0.5, -0.4, 0.5, 0.4, 0, 22, { top: 0x4f8fe8, left: 0x6fb8e8, right: 0x2f7fd8 });
  pen.leftPanel(0.4, -0.45, 0.45, 12, 26, 0x2d2a3e);
  const g = pen.g;
  const cols = [0xf2c43d, 0xe5302c, 0x58c46d, 0xff8a3d, 0x9b6ae0, 0x6b4a30];
  for (let i = 0; i < 9; i++) {
    const q = pen.p(-0.45 + i * 0.11, 0.42, 34);
    g.fillStyle(cols[i % cols.length] ?? 0xf2c43d, 1);
    g.fillRect(q.x - 1.6, q.y, 3.2, 16);
  }
  pen.box(-0.6, -0.5, 0.6, 0.5, 34, 4, { top: 0xd9dde3, left: 0xc4ccd5, right: 0xaeb5bd });
  pen.box(-0.5, 0.6, 0.5, 0.85, 0, 8, { top: 0xc98b4e });
});

/** A small concrete footbridge over a kali (spans along gy, rails on both sides). */
function footbridge(): AssetSpec {
  // a slightly humped kampung footbridge on two abutments, yellow handrails (runs along gy)
  const [w, d] = [1.4, 8];
  const deckZ = (a: number) => 10 + Math.sin((a / d) * Math.PI) * 9;
  return bld("jembatan_kali", w, d, 60, (pen) => {
    for (const [a0, a1] of [[0, 1.4], [d - 1.4, d]] as const) pen.box(0.05, a0, w - 0.05, a1, 0, 9, { top: 0xc9c2b0, left: 0xb8b1a0, right: 0x9a9384 });
    pen.quad(w, 1.3, w + 0.35, d - 1.3, 0x000000, -2, 0.12);
    const n = 16;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * d;
      const b = ((k + 1) / n) * d;
      const z = deckZ((a + b) / 2);
      pen.box(0.1, a, w - 0.1, b + 0.01, z - 4, 4, { top: 0xd8dde2, left: 0xc4ccd5, right: 0xa8b0b9 });
    }
    for (const x of [0.12, w - 0.22]) {
      for (let a = 0.2; a <= d - 0.1; a += 0.6) pen.box(x, a - 0.05, x + 0.1, a + 0.05, deckZ(a), 11, { top: 0xf2c43d, left: 0xe0b030, right: 0xc89a24 });
      for (let k = 0; k < n; k++) {
        const a = (k / n) * d;
        const b = ((k + 1) / n) * d;
        pen.line(pen.p(x + 0.05, a, deckZ(a) + 11), pen.p(x + 0.05, b, deckZ(b) + 11), 0xf2c43d, 2.6);
        pen.line(pen.p(x + 0.05, a, deckZ(a) + 5), pen.p(x + 0.05, b, deckZ(b) + 5), 0xe0b030, 1.4);
      }
    }
  }, 1.5);
}

/** One parapet of a road bridge, running along gy; `edge` also shows the deck's side face over the water. */
function bridgeParapet(key: string, edge: boolean, d = 6): AssetSpec {
  // drawn at one tile per 5 m layout tile, so 1 drawn px of height is 5 screen px (~13 cm)
  const w = 0.3;
  return bld(key, w, d, 12, (pen) => {
    if (edge) {
      pen.rightPanel(w, 0.35, d - 0.35, -3.2, 0, 0x8a939d);
      pen.rightPanel(w, 0.35, d - 0.35, -3.2, -2.4, 0x6b737d);
      pen.quad(w, 0.6, w + 0.5, d - 0.6, 0x000000, -3.2, 0.14);
    }
    const c = { top: 0xf4f6f8, left: 0xe2e6ea, right: 0xc4ccd5 };
    pen.box(0.04, 0.35, w - 0.04, d - 0.35, 0, 1.4, c);
    for (let a = 0.5; a < d - 0.5; a += 0.28) pen.box(0.1, a, 0.2, a + 0.1, 1.4, 4.6, { top: 0xdfe3e8, left: 0xd2d7dc, right: 0xb9c0c9 });
    pen.box(0.02, 0.35, w - 0.02, d - 0.35, 6, 1.6, { top: 0x4f8fe8, left: 0x3f7fd8, right: 0x2f6fc0 });
    for (const a of [0, d - 0.45]) {
      pen.box(-0.04, a, w + 0.04, a + 0.45, 0, 8.5, c);
      pen.box(-0.06, a - 0.02, w + 0.06, a + 0.47, 8.5, 1.4, { top: 0x4f8fe8, left: 0x3f7fd8, right: 0x2f6fc0 });
    }
  }, 4);
}

// ===================================================================== ANCOL

/** Jembatan Cinta: a long timber pier out into the bay ending in a heart arch (runs along gy). */
function jembatanCinta(): AssetSpec {
  const [w, d] = [2, 16];
  return bld("lm_jembatan_cinta", w, d, 110, (pen) => {
    for (let a = 0.5; a < d; a += 1.5) for (const x of [0.2, w - 0.2]) pen.box(x - 0.08, a - 0.08, x + 0.08, a + 0.08, -8, 16, { top: 0x6b4a30 });
    pen.box(0, 0, w, d, 8, 3, { top: 0xc98b4e, left: 0xb07a48, right: 0x8a5a3c });
    for (let a = 0; a < d; a += 0.3) pen.quad(0, a, w, a + 0.05, 0xa8763f, 11.1);
    for (const x of [0.05, w - 0.1]) {
      for (let a = 0; a <= d; a += 0.8) pen.box(x, a - 0.04, x + 0.06, a + 0.04, 11, 12, { top: 0xffffff });
      pen.box(x, 0, x + 0.06, d, 22, 1.6, { top: 0xffffff });
    }
    // the heart arch at the seaward end (gy = 0)
    const p0 = pen.p(w / 2, 1, 11);
    const g = pen.g;
    g.lineStyle(5, 0xe5302c, 1);
    g.beginPath();
    g.arc(p0.x - 14, p0.y - 60, 16, Math.PI * 0.75, Math.PI * 2, false);
    g.arc(p0.x + 14, p0.y - 60, 16, Math.PI, Math.PI * 0.25, false);
    g.lineTo(p0.x, p0.y - 20);
    g.closePath();
    g.strokePath();
    g.lineStyle(2, 0xffffff, 0.8);
    g.lineBetween(p0.x - 24, p0.y - 66, p0.x - 18, p0.y - 72);
    g.fillStyle(0xe5302c, 1);
    g.fillRect(p0.x - 30, p0.y - 52, 4, 52);
    g.fillRect(p0.x + 26, p0.y - 52, 4, 52);
  }, 1.4);
}

/** Masjid Apung (Ancol's floating mosque): white hall on stilts with a turquoise dome and minaret. */
function masjidApung(): AssetSpec {
  const s = 5;
  return bld("lm_masjid_apung", s, s, 200, (pen) => {
    for (let a = 0.4; a < s; a += 1.1) for (let b = 0.4; b < s; b += 1.1) pen.box(a - 0.07, b - 0.07, a + 0.07, b + 0.07, -10, 18, { top: 0xd9dde3 });
    pen.box(0, 0, s, s, 8, 4, { top: 0xe8e2d4 });
    pen.box(0.6, 0.6, s - 0.6, s - 0.6, 12, 34, WHITE);
    for (let a = 1; a < s - 1; a += 0.8) {
      pen.leftPanel(s - 0.6, a, a + 0.42, 16, 38, 0x3fb8b0);
      pen.circle(a + 0.21, s - 0.6, 38, 3.5, 0x3fb8b0);
      pen.rightPanel(s - 0.6, a, a + 0.42, 16, 38, 0x2f9a94);
    }
    pen.box(0.4, 0.4, s - 0.4, s - 0.4, 46, 5, { top: 0xf0ece2 });
    const c = pen.p(s / 2, s / 2, 51);
    puffyDome(pen.g, c.x, c.y, 62, 30, 56, 0x3fb8b0, [], false);
    onionTip(pen.g, c.x, c.y - 56, 5, 0xf0c04a);
    const mx = s - 0.3;
    const my = 0.3;
    for (let i = 0; i < 5; i++) pen.box(mx - 0.25, my - 0.25, mx + 0.25, my + 0.25, 12 + i * 26, 26, WHITE);
    pen.box(mx - 0.36, my - 0.36, mx + 0.36, my + 0.36, 110, 4, { top: 0x3fb8b0 });
    const t = pen.p(mx, my, 142);
    puffyDome(pen.g, t.x, t.y, 9, 4, 10, 0x3fb8b0, [], false);
    onionTip(pen.g, t.x, t.y - 10, 3, 0xf0c04a);
  }, 1.2);
}

/** Hysteria: Dufan's drop tower with its ring of seats. */
const hysteria = prop("lm_hysteria", 120, 380, 60, 360, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y, 100, 30);
  pen.box(-0.8, -0.8, 0.8, 0.8, 0, 10, { top: 0x4f8fe8 });
  for (let i = 0; i < 6; i++) {
    g.fillStyle(i % 2 === 0 ? 0xe5302c : 0xffffff, 1);
    g.fillRect(x - 7, y - 10 - (i + 1) * 50, 14, 50);
  }
  g.fillStyle(0x9aa3ad, 1);
  g.fillRect(x - 2, y - 330, 4, 20);
  g.fillStyle(0xf2c43d, 1);
  g.fillCircle(x, y - 334, 6);
  // seat ring caught near the top
  const ry = y - 250;
  g.fillStyle(0x2d2a3e, 1);
  g.fillEllipse(x, ry, 70, 20);
  const seat = [0xf2c43d, 0x58c46d, 0x4f8fe8, 0xf07fb0, 0xff8a3d];
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (0.05 + (0.9 * k) / 6);
    g.fillStyle(seat[k % seat.length] ?? 0xf2c43d, 1);
    g.fillRoundedRect(x + Math.cos(a) * 32 - 5, ry + Math.sin(a) * 8 - 6, 10, 12, 3);
  }
});

/** Istana Boneka: Dufan's pastel puppet castle with candy-striped turrets. */
function istanaBoneka(): AssetSpec {
  const [w, d] = [6, 5];
  return bld("lm_istana_boneka", w, d, 160, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 4, { top: 0x9fd3e6 });
    pen.box(0.4, 0.4, w - 0.4, d - 0.4, 4, 44, { top: 0xffe0ec, left: 0xffd2e4, right: 0xf2b4cc });
    pen.leftPanel(d - 0.4, w / 2 - 0.6, w / 2 + 0.6, 4, 30, 0x9b6ae0);
    pen.circle(w / 2, d - 0.4, 30, 9, 0x9b6ae0);
    for (const [x, y, h, c] of [[0.8, d - 0.8, 90, 0x4fc3e8], [w - 0.8, d - 0.8, 100, 0xf2c43d], [w - 0.8, 0.8, 84, 0x58c46d], [w / 2, d / 2, 120, 0xf07fb0]] as const) {
      drum(pen, x, y, 0.6, 4, h, 0xfff2f6);
      for (let z = 14; z < h; z += 16) {
        const q = pen.p(x, y, z);
        pen.g.fillStyle(c, 0.8);
        pen.g.fillRect(q.x - 26, q.y - 3, 52, 4);
      }
      const t = pen.p(x, y, 4 + h);
      pen.g.fillStyle(c, 1);
      pen.g.fillTriangle(t.x - 30, t.y + 2, t.x + 30, t.y + 2, t.x, t.y - 46);
      pen.g.fillStyle(0xffffff, 0.35);
      pen.g.fillTriangle(t.x - 30, t.y + 2, t.x - 6, t.y + 2, t.x, t.y - 46);
      flagOn(pen.g, t.x, t.y - 44, 12);
    }
  }, 1.2);
}

/**
 * The main Dufan gateway (spans along gx; visitors walk through along gy):
 * two candy-striped towers with ball finials, a sign lintel between them and
 * a five-band rainbow arch standing in the plane of the gate, crowned by a
 * globe.
 */
function gerbangDufan(): AssetSpec {
  const [w, d] = [6, 1];
  return bld("gerbang_dufan", w, d, 200, (pen) => {
    const g = pen.g;
    pen.quad(-0.1, 0, w + 0.2, d + 0.3, 0x000000, 0, 0.12);
    const bands = [0xe5302c, 0xff8a3d, 0xf2c43d, 0x58c46d, 0x4f8fe8];
    // towers: stacked colour drums with a ball on top
    for (const x of [0.5, w - 0.5]) {
      for (let i = 0; i < 6; i++) drum(pen, x, d / 2, 0.42, i * 13, 13, bands[i % bands.length] ?? 0xe5302c);
      const top = pen.p(x, d / 2, 82);
      g.fillStyle(0xf2c43d, 1);
      g.fillCircle(top.x, top.y - 8, 10);
      g.fillStyle(0xffffff, 0.5);
      g.fillCircle(top.x - 3, top.y - 11, 3.5);
    }
    // the rainbow, drawn as true arches in the gate's vertical plane
    const cx = w / 2;
    const span = w / 2 - 0.5;
    bands.forEach((c, i) => {
      const r = span - i * 0.16;
      g.lineStyle(7, c, 1);
      g.beginPath();
      for (let k = 0; k <= 24; k++) {
        const a = Math.PI - (k / 24) * Math.PI;
        const p = pen.p(cx + Math.cos(a) * r, d / 2, 56 + Math.sin(a) * r * 46);
        if (k === 0) g.moveTo(p.x, p.y);
        else g.lineTo(p.x, p.y);
      }
      g.strokePath();
    });
    // sign lintel between the towers
    pen.box(0.9, d / 2 - 0.15, w - 0.9, d / 2 + 0.15, 44, 12, { top: 0xffffff, left: 0xf2f4f6, right: 0xd6dbe0 });
    letters(pen, true, d / 2 + 0.16, 1.2, w - 1.2, 46, 54, 0xffffff, 0xe5302c);
    // globe crowning the arch
    const gt = pen.p(cx, d / 2, 56 + span * 46);
    g.fillStyle(0x4f8fe8, 1);
    g.fillCircle(gt.x, gt.y - 16, 16);
    g.fillStyle(0x58c46d, 1);
    g.fillEllipse(gt.x - 5, gt.y - 20, 11, 13);
    g.fillEllipse(gt.x + 6, gt.y - 10, 8, 7);
    g.lineStyle(2, 0xf2c43d, 1);
    g.strokeEllipse(gt.x, gt.y - 16, 42, 12);
    g.fillStyle(0xffffff, 0.4);
    g.fillEllipse(gt.x - 6, gt.y - 24, 7, 4);
  }, 1.3);
}

/**
 * Ocean Dream Samudra (Gelanggang Samudra): the big domed marine show arena,
 * a ribbed sea-blue dome on a white drum, a wave-crested entrance canopy and
 * a leaping-dolphin sign.
 */
function oceanDream(): AssetSpec {
  const s = 8;
  return bld("lm_ocean_dream", s, s, 190, (pen) => {
    shadow(pen, s, s);
    pen.box(0.2, 0.2, s - 0.2, s - 0.2, 0, 4, { top: 0xe8e2d4 });
    drum(pen, s / 2, s / 2, 3.4, 4, 34, 0xf6f7f8);
    for (let k = 0; k < 9; k++) {
      const a = 0.15 + (k / 8) * 1.3;
      const q = pen.p(s / 2 + Math.cos(a) * 3.42, s / 2 + Math.sin(a) * 3.42, 14);
      pen.g.fillStyle(0x4f93c4, 1);
      pen.g.fillRoundedRect(q.x - 4, q.y - 16, 8, 16, 3);
    }
    const c = pen.p(s / 2, s / 2, 38);
    puffyDome(pen.g, c.x, c.y, 150, 74, 92, 0x5fb8d9, [], false);
    pen.g.lineStyle(2, 0xffffff, 0.55);
    for (let k = -3; k <= 3; k++) {
      pen.g.beginPath();
      pen.g.moveTo(c.x + k * 42, c.y + Math.abs(k) * 2);
      pen.g.lineTo(c.x + k * 10, c.y - 88);
      pen.g.strokePath();
    }
    // entrance canopy on the front (+gy) with a wave crest and the dolphin
    pen.box(s / 2 - 1.6, s - 1.2, s / 2 + 1.6, s - 0.1, 4, 24, { top: 0xffffff, left: 0xf2f4f6, right: 0xd6dbe0 });
    pen.leftPanel(s - 0.1, s / 2 - 1.2, s / 2 + 1.2, 4, 20, 0x6fb8e8);
    const w0 = pen.p(s / 2 - 1.7, s - 0.05, 28);
    const w1 = pen.p(s / 2 + 1.7, s - 0.05, 28);
    pen.g.fillStyle(0x2f7fd8, 1);
    pen.g.beginPath();
    pen.g.moveTo(w0.x, w0.y);
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      pen.g.lineTo(w0.x + (w1.x - w0.x) * t, w0.y + (w1.y - w0.y) * t - 8 - Math.sin(t * Math.PI * 3) * 5);
    }
    pen.g.lineTo(w1.x, w1.y);
    pen.g.closePath();
    pen.g.fillPath();
    const dp = pen.p(s / 2, s - 0.05, 46);
    pen.g.fillStyle(0x9aa3ad, 1);
    pen.g.fillEllipse(dp.x, dp.y, 30, 12);
    pen.g.fillTriangle(dp.x + 12, dp.y - 2, dp.x + 22, dp.y - 10, dp.x + 18, dp.y + 2);
    pen.g.fillTriangle(dp.x - 2, dp.y - 5, dp.x + 4, dp.y - 14, dp.x + 6, dp.y - 4);
  }, 1.1);
}

/** A seaside cottage (Putri Duyung style): on stilts, white walls, teal roof, a veranda with chairs. */
function cottage(key: string, roof: number): AssetSpec {
  return bld(key, 3, 3, 90, (pen) => drawCottage(pen, 3, 3, roof), 1.3);
}

/** Two beach loungers under a fringed umbrella. */
const kursiPantai = prop("kursi_pantai", 110, 90, 55, 60, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y + 4, 90, 26);
  for (const dx of [-22, 20]) {
    g.fillStyle(0xffffff, 1);
    g.fillPoints([{ x: x + dx - 16, y: y - 2 }, { x: x + dx + 10, y: y + 8 }, { x: x + dx + 14, y: y + 4 }, { x: x + dx - 10, y: y - 6 }], true);
    g.fillStyle(0x4fc3e8, 1);
    g.fillPoints([{ x: x + dx - 16, y: y - 2 }, { x: x + dx - 10, y: y - 6 }, { x: x + dx - 14, y: y - 18 }, { x: x + dx - 20, y: y - 14 }], true);
  }
  g.fillStyle(0xd9dde3, 1);
  g.fillRect(x - 1, y - 46, 2, 46);
  puffyDome(g, x, y - 42, 34, 14, 12, 0xffffff, [0xff8a3d, 0xffffff]);
});

/** A lifeguard tower: stilts, a little hut, a red-and-yellow flag. */
const lifeguard = prop("menara_lifeguard", 80, 150, 40, 140, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y, 50, 16);
  g.lineStyle(3, 0xc98b4e, 1);
  g.lineBetween(x - 16, y, x - 10, y - 56);
  g.lineBetween(x + 16, y, x + 10, y - 56);
  g.lineBetween(x - 13, y - 26, x + 13, y - 26);
  pen.box(-0.35, -0.35, 0.35, 0.35, 56, 4, { top: 0xc98b4e });
  pen.box(-0.28, -0.28, 0.28, 0.28, 60, 18, { top: 0xffffff, left: 0xe5302c, right: 0xb8261f });
  pen.leftPanel(0.29, -0.15, 0.15, 64, 74, 0x7fb6d9);
  pen.hipRoof(-0.38, -0.38, 0.38, 0.38, 78, 10, 0xf2c43d);
  g.fillStyle(0xd9dde3, 1);
  g.fillRect(x + 18, y - 120, 2, 60);
  g.fillStyle(0xe5302c, 1);
  g.fillRect(x + 20, y - 120, 16, 6);
  g.fillStyle(0xf2c43d, 1);
  g.fillRect(x + 20, y - 114, 16, 6);
});
/** Ancol's beachfront gondola: a pylon (cables are drawn between pylons in the scene). */
const gondolaPylon = prop("gondola_tiang", 70, 230, 35, 220, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y, 40, 14);
  pen.box(-0.25, -0.25, 0.25, 0.25, 0, 6, { top: 0xd9d4c8 });
  g.fillStyle(0xe8ecef, 1);
  g.fillPoints([{ x: x - 7, y: y - 6 }, { x: x + 7, y: y - 6 }, { x: x + 3, y: y - 170 }, { x: x - 3, y: y - 170 }], true);
  g.fillStyle(0xc4ccd5, 1);
  g.fillPoints([{ x, y: y - 6 }, { x: x + 7, y: y - 6 }, { x: x + 3, y: y - 170 }, { x, y: y - 170 }], true);
  g.fillStyle(0x7b8591, 1);
  g.fillRoundedRect(x - 26, y - 178, 52, 8, 3);
  g.fillStyle(0x2d2a3e, 1);
  g.fillCircle(x - 22, y - 174, 3);
  g.fillCircle(x + 22, y - 174, 3);
});

/** A gondola cabin hanging from its grip (place at the cable's ground point). */
function gondolaCabin(key: string, color: number): AssetSpec {
  return prop(key, 50, 220, 25, 214, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.fillStyle(0x000000, 0.08);
    g.fillEllipse(x, y, 30, 10);
    g.lineStyle(2, 0x4a4652, 1);
    g.lineBetween(x, y - 170, x, y - 140);
    g.fillStyle(color, 1);
    g.fillRoundedRect(x - 14, y - 142, 28, 30, 8);
    g.fillStyle(0xbfe8ff, 1);
    g.fillRoundedRect(x - 10, y - 136, 20, 12, 4);
    g.fillStyle(0xffffff, 0.6);
    g.fillRect(x - 8, y - 134, 4, 8);
  });
}

/** A water-park tower with two twisting slides (Atlantis). */
const waterslide = prop("waterslide", 200, 260, 100, 240, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x4fc3e8, 1);
  g.fillEllipse(x + 30, y, 120, 40);
  g.fillStyle(0xbfeaff, 0.7);
  g.fillEllipse(x + 30, y - 2, 80, 22);
  pen.box(-0.6, -0.6, 0.6, 0.6, 0, 150, { top: 0xf2c43d, left: 0xffd86b, right: 0xd9a52a });
  for (let z = 30; z < 150; z += 30) {
    const q = pen.p(0.6, 0.6, z);
    g.fillStyle(0xffffff, 1);
    g.fillRect(q.x - 40, q.y - 2, 40, 3);
  }
  for (const [c, off] of [[0xe5302c, 0], [0x58c46d, 1]] as const) {
    g.lineStyle(10, c, 1);
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const px = x + Math.sin(t * Math.PI * 3 + off * 1.6) * (26 + t * 20) + t * 40;
      const py = y - 156 + t * 150;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.strokePath();
  }
  pen.hipRoof(-0.8, -0.8, 0.8, 0.8, 150, 20, 0x4f8fe8);
});

/** A breakwater of piled grey rocks, along gx. */
function breakwater(key: string, len: number): AssetSpec {
  return bld(key, len, 1.2, 40, (pen) => {
    const g = pen.g;
    for (let a = 0.3; a < len; a += 0.45) {
      for (const [dy, dz] of [[0.3, 0], [0.8, 0], [0.55, 6]] as const) {
        const q = pen.p(a + (dy - 0.5) * 0.4, dy, dz);
        const k = (Math.sin(a * 7.3 + dy * 3) + 1) / 2;
        g.fillStyle(mix(0x8a8f96, 0xb9bec4, k), 1);
        g.fillEllipse(q.x, q.y - 6, 26, 16);
        g.fillStyle(0xffffff, 0.25);
        g.fillEllipse(q.x - 4, q.y - 10, 10, 5);
      }
    }
    const a0 = pen.p(0, 1.3, 0);
    const b0 = pen.p(len, 1.3, 0);
    g.lineStyle(3, 0xffffff, 0.7);
    g.lineBetween(a0.x, a0.y, b0.x, b0.y);
  });
}

/** Banana boat with riders, towed across the bay. */
const bananaBoat = prop("banana_boat", 130, 70, 65, 50, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0xffffff, 0.4);
  g.fillEllipse(x, y + 2, 120, 18);
  g.fillStyle(0xf2c43d, 1);
  g.fillEllipse(x, y - 8, 100, 18);
  g.fillStyle(0xffe08a, 1);
  g.fillEllipse(x - 4, y - 12, 80, 8);
  g.fillStyle(0x6b4a30, 1);
  g.fillCircle(x + 48, y - 10, 4);
  const shirts = [0xe5302c, 0x4f8fe8, 0x58c46d, 0xff8a3d];
  shirts.forEach((c, i) => {
    const px = x - 30 + i * 18;
    g.fillStyle(c, 1);
    g.fillRoundedRect(px - 5, y - 30, 10, 14, 4);
    g.fillStyle(0xf2c43d, 1);
    g.fillRect(px - 5, y - 26, 10, 4);
    g.fillStyle(0xd9a47c, 1);
    g.fillCircle(px, y - 34, 5);
  });
});

/** Elevated harbour toll road (along gx): piers, deck, barriers and a few cars. */
function tolLayang(key: string, cars: boolean): AssetSpec {
  const [w, d] = [6, 4];
  return bld(key, w, d, 110, (pen) => {
    pen.quad(0, 0.4, w, d, 0x000000, 0, 0.1);
    for (const x of [1.5, 4.5]) {
      pen.box(x - 0.35, 1.4, x + 0.35, 2.6, 0, 60, { top: 0xc7ccd1, left: 0xd2d7dc, right: 0xaeb5bd });
      pen.box(x - 0.45, 0.3, x + 0.45, d - 0.3, 54, 6, { top: 0xc7ccd1 });
    }
    pen.box(0, 0, w, d, 60, 8, { top: 0x646b77, left: 0xd8dde2, right: 0xb4bbc3 });
    for (let a = 0; a < w; a += 1) pen.quad(a, d / 2 - 0.04, a + 0.5, d / 2 + 0.04, 0xf4f6f8, 68.2);
    pen.quad(0, 0.95, w, 1.0, 0xf4f6f8, 68.2);
    pen.quad(0, 3.0, w, 3.05, 0xf4f6f8, 68.2);
    pen.box(0, d - 0.15, w, d, 68, 7, { top: 0xe8ecef });
    pen.box(0, 0, w, 0.15, 68, 7, { top: 0xe8ecef });
    if (cars) {
      const colors = [0xffffff, 0xe5302c, 0x2d2a3e, 0x4f8fe8];
      for (const [x, y, k] of [[1.2, 2.6, 0], [3.8, 1.3, 1], [4.9, 2.6, 2]] as const) {
        const c = colors[k] ?? 0xffffff;
        pen.box(x - 0.7, y - 0.3, x + 0.7, y + 0.3, 68, 10, { top: shade(c, 1.05), left: c, right: shade(c, 0.8) });
        pen.box(x - 0.35, y - 0.25, x + 0.3, y + 0.25, 78, 6, { top: 0x8fd3ff, left: 0x8fd3ff, right: 0x6fb8e8 });
      }
    }
  }, 1.2);
}

/** Ancol's main gate: a canopy over a row of ticket booths (spans along gx, cars pass along gy). */
function gerbangAncol(): AssetSpec {
  const [w, d] = [8, 2];
  return bld("gerbang_ancol", w, d, 120, (pen) => {
    for (let x = 0.3; x < w; x += 2.6) {
      pen.box(x, 0.4, x + 0.8, d - 0.4, 0, 4, { top: 0xf2c43d });
      pen.box(x + 0.1, 0.6, x + 0.7, d - 0.6, 4, 26, { top: 0xffffff, left: 0xf2f4f6, right: 0xd6dbe0 });
      pen.leftPanel(d - 0.6, x + 0.2, x + 0.6, 12, 24, 0x7fb6d9);
    }
    for (const x of [0.2, w - 0.2]) pen.box(x - 0.15, d / 2 - 0.15, x + 0.15, d / 2 + 0.15, 0, 56, { top: 0xffffff });
    pen.box(-0.2, 0, w + 0.2, d, 56, 8, { top: 0x2f7fd8, left: 0x4f8fe8, right: 0x2f5fa8 });
    letters(pen, true, d + 0.01, 1.5, w - 1.5, 57, 63, 0x4f8fe8, 0xffffff);
    // a wave-shaped crest on the canopy and pennants on short poles
    const g = pen.g;
    const c0 = pen.p(-0.2, d, 64);
    const c1 = pen.p(w + 0.2, d, 64);
    g.fillStyle(0x4fc3e8, 1);
    g.beginPath();
    g.moveTo(c0.x, c0.y);
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      g.lineTo(c0.x + (c1.x - c0.x) * t, c0.y + (c1.y - c0.y) * t - 6 - Math.sin(t * Math.PI * 4) * 5);
    }
    g.lineTo(c1.x, c1.y);
    g.closePath();
    g.fillPath();
    for (let i = 0; i < 5; i++) {
      const q = pen.p(0.6 + i * 1.7, d / 2, 64);
      g.fillStyle(0xd9dde3, 1);
      g.fillRect(q.x - 1, q.y - 34, 2, 34);
      g.fillStyle([0xe5302c, 0xf2c43d, 0x58c46d, 0x4fc3e8, 0xff8a3d][i] ?? 0xe5302c, 1);
      g.fillTriangle(q.x + 1, q.y - 34, q.x + 1, q.y - 22, q.x + 16, q.y - 28);
    }
  }, 1.3);
}

/** Pasar Seni gallery: a small timber gallery with paintings hung outside. */
function galeriSeni(key: string, roof: number): AssetSpec {
  const [w, d] = [3, 3];
  return bld(key, w, d, 80, (pen) => {
    shadow(pen, w, d);
    // whitewashed walls hung with paintings, a low tiled roof over a deep eave
    pen.box(0.2, 0.2, w - 0.2, d - 0.2, 0, 32, { top: 0xf2ead8, left: 0xf6efe0, right: 0xd8ccb2 });
    const cols = [0xe5302c, 0x4f8fe8, 0xf2c43d, 0x58c46d, 0x9b6ae0];
    for (let i = 0; i < 4; i++) {
      pen.leftPanel(d - 0.19, 0.4 + i * 0.6, 0.85 + i * 0.6, 10, 24, 0x8a5a3c);
      pen.leftPanel(d - 0.18, 0.45 + i * 0.6, 0.8 + i * 0.6, 11.5, 22.5, cols[i % cols.length] ?? 0xe5302c);
      pen.rightPanel(w - 0.19, 0.4 + i * 0.6, 0.85 + i * 0.6, 10, 24, cols[(i + 2) % cols.length] ?? 0x4f8fe8);
    }
    pen.leftPanel(d - 0.19, w / 2 - 0.25, w / 2 + 0.25, 0, 18, 0x6b4a30);
    pen.hipRoof(-0.15, -0.15, w + 0.15, d + 0.15, 32, 14, roof);
  }, 1.4);
}

// ============================================================ STREET LIFE

/**
 * Kerak telor seller: a pikulan (shoulder pole) set down on the pavement, the
 * clay anglo with glowing coals and the little wok turned over them, a basket
 * of duck eggs and grated coconut, and a low stool.
 */
const kerakTelor = prop("kerak_telor", 110, 90, 55, 66, (pen) => {
  pen.ellipse(0, 0.05, 84, 22, 0x000000, 0.13);
  // the anglo and its coals
  pen.box(-0.46, -0.12, -0.14, 0.2, 0, 13, { top: 0x6b3a26, left: 0xc8693e, right: 0xa3532f });
  pen.quad(-0.43, -0.09, -0.17, 0.17, 0x3a2418, 13);
  pen.circle(-0.33, 0.0, 14, 3.2, 0xff8a3d);
  pen.circle(-0.27, 0.08, 14, 2.6, 0xffd86b);
  const w = pen.p(-0.3, 0.04, 22);
  const g = pen.g;
  g.fillStyle(0x2d2a3e, 1);
  g.fillEllipse(w.x, w.y, 30, 12);
  g.fillStyle(0x4a4652, 1);
  g.fillEllipse(w.x, w.y - 2, 24, 7);
  g.fillStyle(0xffffff, 0.35);
  g.fillEllipse(w.x - 5, w.y - 3, 8, 2.5);
  // the basket: eggs, coconut, shallots
  pen.box(0.12, -0.14, 0.46, 0.2, 0, 11, { top: 0xd9b27a, left: 0xc99a5a, right: 0xa87a40 });
  for (let i = 0; i < 6; i++) pen.circle(0.18 + (i % 3) * 0.1, -0.06 + Math.floor(i / 3) * 0.12, 12, 3.2, i === 4 ? 0xfff6e6 : 0xdfeee6);
  pen.circle(0.38, 0.12, 13, 4, 0xf6efe0);
  // the bamboo pole and its cords
  const a = pen.p(-0.3, 0.04, 34);
  const b = pen.p(0.3, 0.03, 34);
  pen.line(a, b, 0xc9a14a, 3.2);
  pen.line(pen.p(-0.44, 0.04, 13), a, 0x8a6240, 1);
  pen.line(pen.p(-0.16, 0.04, 13), a, 0x8a6240, 1);
  pen.line(pen.p(0.14, 0.03, 11), b, 0x8a6240, 1);
  pen.line(pen.p(0.44, 0.03, 11), b, 0x8a6240, 1);
  // the seller's stool
  pen.box(-0.06, 0.26, 0.08, 0.38, 0, 6, { top: 0x2f7fd8, left: 0x4f8fe8, right: 0x2f6fc0 });
});

/** A café terrace set: two chairs, a little round table and a parasol. */
function mejaKafe(key: string, color: number, chair: number): AssetSpec {
  return prop(key, 100, 110, 50, 84, (pen) => {
    pen.ellipse(0, 0.04, 70, 20, 0x000000, 0.1);
    for (const s of [-1, 1]) {
      const x = s * 0.3;
      pen.box(x - 0.08, -0.06, x + 0.08, 0.1, 0, 7, { top: chair, left: shade(chair, 0.9), right: shade(chair, 0.75) });
      pen.box(s < 0 ? x - 0.09 : x + 0.06, -0.06, s < 0 ? x - 0.06 : x + 0.09, 0.1, 7, 9, { top: chair, left: shade(chair, 0.9), right: shade(chair, 0.75) });
    }
    pen.box(-0.02, -0.02, 0.02, 0.02, 0, 12, { top: 0x6b737d });
    pen.ellipse(0, 0, 32, 15, 0x9aa3ad, 1, 12);
    pen.ellipse(0, 0, 30, 13, 0xf6efe0, 1, 13);
    pen.circle(-0.04, 0.0, 15, 2.4, 0xc98b4e);
    pen.circle(0.05, 0.02, 15, 2.2, 0xffffff);
    const g = pen.g;
    const t = pen.p(0, 0, 14);
    g.fillStyle(0xd9dde3, 1);
    g.fillRect(t.x - 1, t.y - 40, 2, 40);
    puffyDome(g, t.x, t.y - 36, 36, 13, 14, color, [0xffffff, color]);
  });
}

/** Kios koran: a small green newspaper kiosk with magazines hung on its shutter. */
const kiosBerita = prop("kios_berita", 90, 110, 45, 86, (pen) => {
  pen.ellipse(0, 0.05, 70, 20, 0x000000, 0.12);
  pen.box(-0.3, -0.22, 0.3, 0.22, 0, 30, { top: 0x2f8f5a, left: 0x37a85a, right: 0x2a7a4c });
  pen.leftPanel(0.221, -0.24, 0.24, 6, 26, 0xf6efe0);
  const cols = [0xe5302c, 0x4f8fe8, 0xf2c43d, 0xf07fb0, 0x58c46d, 0xffffff];
  for (let i = 0; i < 6; i++) {
    const a = -0.22 + (i % 3) * 0.16;
    const z = i < 3 ? 16 : 7;
    pen.leftPanel(0.222, a, a + 0.12, z, z + 8, cols[i] ?? 0xffffff);
  }
  pen.box(-0.36, -0.28, 0.36, 0.3, 30, 4, { top: 0xf2c43d, left: 0xe5302c, right: 0xc92a26 });
});

/** An angler on a folding stool, rod out over the water. */
const pemancing = prop("pemancing", 110, 90, 30, 70, (pen) => {
  pen.ellipse(0, 0.02, 36, 12, 0x000000, 0.12);
  pen.box(-0.08, -0.08, 0.08, 0.08, 0, 6, { top: 0x2d2a3e });
  pen.box(-0.08, -0.06, 0.06, 0.06, 6, 12, { top: 0x4f8fe8, left: 0x4f8fe8, right: 0x2f6fc0 });
  const head = pen.p(-0.01, 0, 25);
  const g = pen.g;
  g.fillStyle(0xffdcc0, 1);
  g.fillCircle(head.x, head.y, 6.5);
  g.fillStyle(0xf2e2b0, 1);
  g.fillEllipse(head.x, head.y - 4, 18, 6);
  g.fillEllipse(head.x, head.y - 7, 9, 6);
  // the rod and the line
  const h = pen.p(0.06, 0, 14);
  g.lineStyle(1.6, 0x6b4a30, 1);
  g.lineBetween(h.x, h.y, h.x + 62, h.y - 40);
  g.lineStyle(0.8, 0xffffff, 0.7);
  g.lineBetween(h.x + 62, h.y - 40, h.x + 66, h.y + 18);
  // a bucket
  pen.box(0.14, 0.06, 0.26, 0.18, 0, 7, { top: 0x2d2a3e, left: 0xe5302c, right: 0xc92a26 });
});

export const JAKARTA_ASSETS: readonly AssetSpec[] = [
  kerakTelor,
  mejaKafe("meja_kafe_a", 0x37a85a, 0xf6efe0),
  mejaKafe("meja_kafe_b", 0xe5302c, 0x2d2a3e),
  mejaKafe("meja_kafe_c", 0xf2c43d, 0xb87a40),
  kiosBerita,
  pemancing,
  monas(),
  gambirStation(),
  railViaduct("rel_layang", 4, "none"),
  railViaduct("rel_layang_krl", 10, "krl"),
  railViaduct("rel_layang_argo", 10, "argo"),
  trainGround("krl_diam", 10),
  immanuel(),
  katedral(),
  balaiKota(),
  govTower("bld_balaikota_g", 800, 0xe8ecef),
  govTower("bld_kantor_thamrin", 1000, 0xd6e2ea),
  arjuna(),
  sarinah(),
  pancasila(),
  irianBarat,
  ironFence("pagar_monas_x", 4, true),
  ironFence("pagar_monas_y", 4, false),
  parkGate("gerbang_monas", 4),
  lenggang(),
  halteTj(),
  jpo(),
  lampuMerah,
  kartePedagang,
  bangkuTaman,
  kuiosBerita,
  lampuJalan,
  baliho("baliho_a", 0x4f8fe8, 0xf2c43d),
  baliho("baliho_b", 0xe5302c, 0xffffff),
  baliho("baliho_c", 0x37a85a, 0xf07fb0),
  fatahillah(),
  museumWayang(),
  seniRupa(),
  cafeBatavia(),
  kantorPos(),
  tokoMerah(),
  stasiunKota(),
  ruin("ruin_kolonial_a", 0xd9d0bc),
  ruin("ruin_kolonial_b", 0xc9c6b8),
  gapuraGlodok(),
  manusiaPatung,
  kemangCafe("kemang_cafe_a", 0),
  kemangCafe("kemang_cafe_b", 1),
  kemangCafe("kemang_cafe_c", 2),
  walledVilla("villa_tembok_a", 0xf2ead8, 0x3a3a40),
  walledVilla("villa_tembok_b", 0xe0e4e8, null),
  walledVilla("villa_tembok_c", 0xd8c9a8, 0xb84a2e),
  kemChicks(),
  kvTower("lm_kv_tower_a", 1150, 0x9fb8c8),
  kvTower("lm_kv_tower_b", 1000, 0xc8b89f),
  lippoKemang(),
  posSatpam,
  warkop,
  footbridge(),
  bridgeParapet("pagar_jembatan", false),
  bridgeParapet("pagar_jembatan_tepi", true),
  bridgeParapet("pagar_jembatan_5", false, 5),
  bridgeParapet("pagar_jembatan_tepi_5", true, 5),
  jembatanCinta(),
  masjidApung(),
  hysteria,
  istanaBoneka(),
  gerbangDufan(),
  gondolaPylon,
  gondolaCabin("gondola_a", 0xe5302c),
  gondolaCabin("gondola_b", 0xf2c43d),
  gondolaCabin("gondola_c", 0x4f8fe8),
  waterslide,
  breakwater("pemecah_ombak", 6),
  bananaBoat,
  tolLayang("tol_layang", false),
  tolLayang("tol_layang_mobil", true),
  gerbangAncol(),
  galeriSeni("galeri_seni_a", 0xc2562e),
  oceanDream(),
  cottage("cottage_ancol_a", 0x3fb8b0),
  cottage("cottage_ancol_b", 0x2f7fd8),
  kursiPantai,
  lifeguard,
  galeriSeni("galeri_seni_b", 0xd2693c),
];
