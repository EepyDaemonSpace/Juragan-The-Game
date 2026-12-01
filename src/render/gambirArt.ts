/**
 * Gambir (Central Jakarta) landmarks redrawn closer to the real buildings:
 * Monas, Istiqlal, the Katedral and Gereja Immanuel, Patung Kuda Arjuna
 * Wijaya, the Irian Barat monument, Stasiun Gambir and its elevated line,
 * Balai Kota, Gedung Pancasila, Sarinah and the two government towers.
 *
 * Every asset keeps the key and footprint of the version it replaces (in
 * jakarta.ts / landmarks.ts); this array is registered after those so these
 * drawings win. Original drawings that evoke the places, not photo copies.
 */

import type Phaser from "phaser";
import type { AssetSpec } from "./assets";
import { door, curtain, fp, hash01, lettering, onX, onY, rail, slab, tiles, tone, type Face } from "./bldparts";
import { mix, shade, type BoxColors, type Pen, type ScreenPt } from "./iso";
import { bld, prop } from "./kit";

type G = Phaser.GameObjects.Graphics;
interface V {
  x: number;
  y: number;
}

const MARBLE: BoxColors = { top: 0xf6f4ef, left: 0xefebe2, right: 0xd2ccc0 };
const WHITE: BoxColors = { top: 0xf7f4ee, left: 0xf3efe4, right: 0xd8d2c4 };
const ST_TOP = 0xc6ccd3;
const ST_L = 0xb9c0c8;
const ST_R = 0x97a0aa;
const STONE: BoxColors = { top: ST_TOP, left: ST_L, right: ST_R };
const PAVE: BoxColors = { top: 0xe6e0d3, left: 0xd9d2c2, right: 0xbfb7a6 };
const BRONZE = 0x76603c;
/** Height px per tile of width on a wall, for round shapes drawn on faces. */
const KZ = 30;

// ------------------------------------------------------------------ helpers

function shadow(pen: Pen, w: number, d: number): void {
  pen.quad(0, 0, w, d, 0x000000, 0, 0.13);
}

/** Square frustum (obelisk shaft, flared bowl) from half-width r0 at z0 to r1 at z1. */
function taper(
  pen: Pen,
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  z0: number,
  z1: number,
  c: BoxColors,
  o: { top?: boolean; ink?: boolean; shine?: boolean } = {},
): void {
  const left = c.left ?? shade(c.top, 0.86);
  const right = c.right ?? shade(c.top, 0.7);
  const P = (x: number, y: number, z: number): ScreenPt => pen.p(x, y, z);
  const L = [P(cx - r0, cy + r0, z0), P(cx + r0, cy + r0, z0), P(cx + r1, cy + r1, z1), P(cx - r1, cy + r1, z1)];
  const R = [P(cx + r0, cy - r0, z0), P(cx + r0, cy + r0, z0), P(cx + r1, cy + r1, z1), P(cx + r1, cy - r1, z1)];
  if (o.ink ?? true) {
    pen.face(L, left);
    pen.face(R, right);
  } else {
    pen.poly(L, left);
    pen.poly(R, right);
  }
  if (o.top ?? true) pen.face([P(cx - r1, cy - r1, z1), P(cx + r1, cy - r1, z1), P(cx + r1, cy + r1, z1), P(cx - r1, cy + r1, z1)], c.top);
  if (o.shine) {
    pen.poly([P(cx - r0 * 0.62, cy + r0, z0), P(cx - r0 * 0.38, cy + r0, z0), P(cx - r1 * 0.38, cy + r1, z1), P(cx - r1 * 0.62, cy + r1, z1)], 0xffffff, 0.3);
  }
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
    g.fillStyle(mix(shade(color, 1.02), shade(color, 0.7), f), 1);
    g.fillRect(b.x - rx + (2 * rx * i) / strips, t.y, (2 * rx) / strips + 0.6, b.y - t.y);
  }
  g.fillStyle(mix(shade(color, 1.0), shade(color, 0.72), 0.5), 1);
  g.fillEllipse(b.x, b.y, rx * 2, ry * 2);
  g.fillStyle(shade(color, 1.1), 1);
  g.fillEllipse(t.x, t.y, rx * 2, ry * 2);
  g.lineStyle(0.9, shade(color, 0.6), 0.6);
  g.strokeEllipse(t.x, t.y, rx * 2, ry * 2);
}

/** A ribbed dome whose rim sits at (x, y): ring stack, shaded gores and meridian ribs. */
function ribDome(g: G, x: number, y: number, rx: number, ry: number, h: number, base: number, ribs: number): void {
  const n = Math.max(10, Math.ceil(h / 1.2));
  for (let i = 0; i <= n; i++) {
    const a = ((i / n) * Math.PI) / 2;
    g.fillStyle(mix(shade(base, 0.82), shade(base, 1.12), i / n), 1);
    g.fillEllipse(x, y - h * Math.sin(a), Math.max(1, 2 * rx * Math.cos(a)), Math.max(1, 2 * ry * Math.cos(a)));
  }
  const mer = (phi: number): V[] => {
    const out: V[] = [];
    for (let k = 0; k <= 8; k++) {
      const a = ((k / 8) * Math.PI) / 2;
      out.push({ x: x + rx * Math.cos(a) * Math.cos(phi), y: y - h * Math.sin(a) + ry * Math.cos(a) * Math.sin(phi) });
    }
    return out;
  };
  for (let k = 0; k < ribs; k++) {
    const p0 = (k / ribs) * Math.PI;
    const p1 = ((k + 1) / ribs) * Math.PI;
    const t = (Math.cos((p0 + p1) / 2) + 1) / 2;
    if (t > 0.5) {
      g.fillStyle(0x000000, (t - 0.5) * 0.3);
      g.fillPoints([...mer(p0), ...mer(p1).reverse()], true);
    }
  }
  g.lineStyle(1.1, shade(base, 0.7), 0.7);
  for (let k = 0; k <= ribs; k++) g.strokePoints(mer((k / ribs) * Math.PI), false);
  g.fillStyle(0xffffff, 0.3);
  g.fillEllipse(x - rx * 0.38, y - h * 0.62, rx * 0.42, ry * 0.5);
}

type ArchShape = "flat" | "round" | "pointed";

/** Outline of an opening on a face: flat-topped, round-headed or gothic pointed. */
function archPts(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, shape: ArchShape): ScreenPt[] {
  const hw = (b - a) / 2;
  const m = a + hw;
  const pts = [fp(pen, f, a, z0), fp(pen, f, b, z0)];
  if (shape === "flat") {
    pts.push(fp(pen, f, b, z1), fp(pen, f, a, z1));
    return pts;
  }
  if (shape === "pointed") {
    const R = 2 * hw;
    const rise = R * Math.sin(Math.PI / 3) * KZ;
    const zs = Math.max(z0, z1 - rise);
    const k = (z1 - zs) / rise;
    for (let i = 0; i <= 6; i++) {
      const t = ((i / 6) * Math.PI) / 3;
      pts.push(fp(pen, f, a + R * Math.cos(t), zs + R * Math.sin(t) * KZ * k));
    }
    for (let i = 1; i <= 6; i++) {
      const t = ((1 - i / 6) * Math.PI) / 3;
      pts.push(fp(pen, f, b - R * Math.cos(t), zs + R * Math.sin(t) * KZ * k));
    }
    return pts;
  }
  const rise = hw * KZ;
  const zs = Math.max(z0, z1 - rise);
  const k = (z1 - zs) / rise;
  for (let i = 0; i <= 8; i++) {
    const t = (i / 8) * Math.PI;
    pts.push(fp(pen, f, m + hw * Math.cos(t), zs + hw * Math.sin(t) * KZ * k));
  }
  return pts;
}

function archWin(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, color: number, shape: ArchShape = "round", alpha = 1): void {
  pen.poly(archPts(pen, f, a, b, z0, z1, shape), tone(f, color), alpha);
}

/** A disc on a face (rose window, emblem). */
function faceDisc(pen: Pen, f: Face, u: number, z: number, r: number, color: number): void {
  const pts: ScreenPt[] = [];
  for (let i = 0; i < 18; i++) {
    const t = (i / 18) * Math.PI * 2;
    pts.push(fp(pen, f, u + r * Math.cos(t), z + r * KZ * Math.sin(t)));
  }
  pen.poly(pts, tone(f, color));
}

/** Tall colonial window: sill, white frame, glazing bars, optional shutters. */
function tallWin(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, glass: number, shutter?: number, arched = false): void {
  slab(pen, f, a - 0.06, b + 0.06, z0 - 2, z0, 0xe6e0d4);
  if (shutter !== undefined) {
    slab(pen, f, a - 0.13, a - 0.02, z0, z1 - 2, shutter);
    slab(pen, f, b + 0.02, b + 0.13, z0, z1 - 2, shutter);
  }
  const shape: ArchShape = arched ? "round" : "flat";
  archWin(pen, f, a - 0.03, b + 0.03, z0, z1 + 1, 0xffffff, shape);
  archWin(pen, f, a, b, z0, z1, glass, shape);
  slab(pen, f, (a + b) / 2 - 0.012, (a + b) / 2 + 0.012, z0, z1 - (arched ? 3 : 0), 0xffffff);
  slab(pen, f, a, b, (z0 + z1) / 2 - 0.5, (z0 + z1) / 2 + 0.5, 0xffffff);
  if (!arched) slab(pen, f, a - 0.07, b + 0.07, z1 + 1, z1 + 3, 0xfbf9f4);
}

/** Classical column with base and capital standing at (x, y). */
function column(pen: Pen, x: number, y: number, z0: number, h: number, r = 0.09, color = 0xfbf9f4): void {
  pen.box(x - r - 0.03, y - r - 0.03, x + r + 0.03, y + r + 0.03, z0, 2, { top: color });
  pen.box(x - r, y - r, x + r, y + r, z0 + 2, h - 5, { top: color });
  pen.box(x - r - 0.04, y - r - 0.04, x + r + 0.04, y + r + 0.04, z0 + h - 3, 3, { top: color });
}

/** Triangular pediment on a face spanning a..b. */
function pediment(pen: Pen, f: Face, a: number, b: number, z: number, h: number, color = 0xf7f4ee): void {
  pen.face([fp(pen, f, a, z), fp(pen, f, b, z), fp(pen, f, (a + b) / 2, z + h)], tone(f, color));
  pen.poly([fp(pen, f, a + 0.3, z + 2), fp(pen, f, b - 0.3, z + 2), fp(pen, f, (a + b) / 2, z + h - 3.5)], tone(f, shade(color, 0.9)));
}

function flagOn(g: G, x: number, y: number, h = 30): void {
  g.fillStyle(0xd9dde3, 1);
  g.fillRect(x - 1, y - h, 2, h);
  g.fillStyle(0xe5302c, 1);
  g.fillRoundedRect(x + 1, y - h, 14, 5, 1.5);
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(x + 1, y - h + 5, 14, 5, 1.5);
}

function crescent(g: G, x: number, y: number, r: number): void {
  g.lineStyle(2.4, 0xe8c25a, 1);
  g.beginPath();
  g.arc(x, y, r, -Math.PI / 2 + 0.7, -Math.PI / 2 - 0.7 + Math.PI * 2, false);
  g.strokePath();
  g.fillStyle(0xf2d27a, 1);
  g.fillCircle(x, y - r * 0.15, 1.6);
}

/** The gilded flame of independence, rising from (t.x, t.y). */
function flame(g: G, t: ScreenPt, s: number): void {
  const P = (dx: number, dy: number): V => ({ x: t.x + dx * s, y: t.y + dy * s });
  g.fillStyle(0xb8842a, 1);
  g.fillEllipse(t.x, t.y - 4 * s, 30 * s, 12 * s);
  g.fillPoints([P(-14, -2), P(-17, -12), P(-13, -22), P(-15, -31), P(-8, -26), P(-7, -37), P(-2, -47), P(1, -41), P(4, -51), P(7, -37), P(11, -31), P(10, -41), P(16, -25), P(15, -11), P(13, -2)], true);
  g.fillStyle(0xe0ad2e, 1);
  g.fillPoints([P(-11, -3), P(-13, -13), P(-9, -23), P(-5, -31), P(-1, -40), P(3, -33), P(6, -25), P(11, -17), P(10, -4)], true);
  g.fillStyle(0xf8d250, 1);
  g.fillPoints([P(-7, -4), P(-8, -13), P(-4, -22), P(0, -29), P(2, -21), P(6, -13), P(5, -4)], true);
  g.fillStyle(0xfff3b0, 0.9);
  g.fillEllipse(t.x - 3 * s, t.y - 14 * s, 4 * s, 10 * s);
}

// ===================================================================== MONAS

/** Monas: plaza, relief-ringed foot, flared cawan, white obelisk, viewing deck, bronze cup, gold flame. */
function monas(): AssetSpec {
  const s = 6;
  const c = s / 2;
  return bld("lm_monas", s, s, 470, (pen) => {
    shadow(pen, s, s);
    pen.box(0.05, 0.05, s - 0.05, s - 0.05, 0, 3, PAVE);
    for (const [x, y] of [[0.3, 0.3], [s - 1.3, 0.3], [0.3, s - 1.3], [s - 1.3, s - 1.3]] as const) pen.quad(x, y, x + 1, y + 1, 0x8fcf6a, 3);
    pen.box(0.95, 0.95, s - 0.95, s - 0.95, 3, 4, { top: 0xefebe3, left: 0xe0d9ca, right: 0xc4bcab });
    // the foot of the cawan, ringed by relief panels of the nation's history
    const r0 = 1.5;
    pen.box(c - r0, c - r0, c + r0, c + r0, 7, 13, MARBLE);
    for (const f of [onY(c + r0), onX(c + r0)]) {
      for (const u of [c - 1.25, c - 0.4, c + 0.45]) {
        slab(pen, f, u, u + 0.78, 9.5, 17.5, 0xd9d2c3);
        for (let k = 0; k < 4; k++) {
          const v = u + 0.1 + k * 0.17;
          slab(pen, f, v, v + 0.08, 10.5, 13.5 + hash01(k, u * 10) * 3, 0xbdb39f);
        }
      }
    }
    // the flared bowl: narrow at the foot, curving out to a wide lip
    const N = 8;
    const rr = (t: number): number => r0 + 0.72 * t * t;
    for (let i = 0; i < N; i++) {
      const t0 = i / N;
      const t1 = (i + 1) / N;
      const col: BoxColors = { top: 0xf6f4ef, left: mix(0xe9e5dc, 0xfaf8f3, t1), right: mix(0xc9c3b6, 0xe2ddd2, t1) };
      taper(pen, c, c, rr(t0), rr(t1), 20 + 40 * t0, 20 + 40 * t1, col, { top: false, ink: false });
    }
    const lip = r0 + 0.72;
    pen.box(c - lip - 0.04, c - lip - 0.04, c + lip + 0.04, c + lip + 0.04, 60, 4, { top: 0xf6f4ef, left: 0xe4dfd4, right: 0xc4bdaf });
    pen.quad(c - lip + 0.2, c - lip + 0.2, c + lip - 0.2, c + lip - 0.2, 0xe6e1d6, 64);
    // socle and obelisk with shallow flutes
    pen.box(c - 0.66, c - 0.66, c + 0.66, c + 0.66, 64, 9, MARBLE);
    const [b0, b1, zb, zt] = [0.5, 0.35, 73, 398];
    taper(pen, c, c, b0, b1, zb, zt, { top: 0xfbfaf6, left: 0xf6f3ec, right: 0xd9d3c7 }, { top: false, shine: true });
    for (const k of [-0.55, 0.55]) {
      pen.line(pen.p(c + k * b0, c + b0, zb), pen.p(c + k * b1, c + b1, zt), 0xddd7cb, 1.1, 0.8);
      pen.line(pen.p(c + b0, c + k * b0, zb), pen.p(c + b1, c + k * b1, zt), 0xbdb6a8, 1.1, 0.8);
    }
    pen.line(pen.p(c + b0, c + b0, zb), pen.p(c + b1, c + b1, zt), 0xffffff, 1.2, 0.7);
    // rail along the cawan lip
    const e = c + lip - 0.1;
    for (let u = c - lip + 0.25; u < e; u += 0.3) {
      pen.line(pen.p(u, e, 64), pen.p(u, e, 68), 0x9aa3ad, 1);
      pen.line(pen.p(e, u, 64), pen.p(e, u, 68), 0x9aa3ad, 1);
    }
    pen.line(pen.p(c - lip + 0.2, e, 68), pen.p(e, e, 68), 0x9aa3ad, 1);
    pen.line(pen.p(e, c - lip + 0.2, 68), pen.p(e, e, 68), 0x9aa3ad, 1);
    // pelataran puncak: the viewing deck with its window band
    pen.box(c - 0.58, c - 0.58, c + 0.58, c + 0.58, zt, 13, { top: 0xf3f0e9, left: 0xefebe3, right: 0xd0cabd });
    for (const f of [onY(c + 0.58), onX(c + 0.58)]) {
      slab(pen, f, c - 0.46, c + 0.46, zt + 3, zt + 9, 0x4d6b80);
      for (let k = -2; k <= 2; k++) slab(pen, f, c + k * 0.19 - 0.012, c + k * 0.19 + 0.012, zt + 3, zt + 9, 0xefebe3);
    }
    taper(pen, c, c, 0.4, 0.26, zt + 13, zt + 22, WHITE);
    const zc = zt + 22;
    taper(pen, c, c, 0.16, 0.36, zc, zc + 12, { top: 0x8a6a3a, left: 0x9a7642, right: 0x6e5230 });
    flame(pen.g, pen.p(c, c, zc + 12), 1.05);
  }, 1.1);
}

// ================================================================== ISTIQLAL

/** Two-storey white gallery: shaded colonnade below, rows of square openings above. */
function gallery(pen: Pen, x0: number, y0: number, x1: number, y1: number): void {
  const Z = 6;
  pen.box(x0, y0, x1, y1, Z, 34, MARBLE);
  for (const f of [onY(y1), onX(x1)]) {
    const a = f.left ? x0 : y0;
    const b = f.left ? x1 : y1;
    slab(pen, f, a + 0.1, b - 0.1, Z + 2, Z + 15, 0x7d90a3);
    for (let u = a + 0.1; u <= b - 0.2; u += 0.4) slab(pen, f, u, u + 0.1, Z + 2, Z + 15, 0xfbfaf7);
    slab(pen, f, a, b, Z + 15, Z + 18, 0xfdfcf9);
    for (let u = a + 0.2; u + 0.22 <= b - 0.1; u += 0.34) {
      slab(pen, f, u, u + 0.22, Z + 20, Z + 25, 0x9db0c0);
      slab(pen, f, u, u + 0.22, Z + 27, Z + 31, 0x9db0c0);
    }
  }
}

/** Istiqlal: square white prayer hall, great ribbed dome, galleries, one tall minaret with steel spire. */
function istiqlal(): AssetSpec {
  const [w, d] = [9, 9];
  return bld("lm_istiqlal", w, d, 480, (pen) => {
    const g = pen.g;
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 6, PAVE);
    tiles(pen, 5.6, 5.6, 7.4, 7.4, 6, 0xf3f0ea, 0xdcd6ca, 0.3);
    // the prayer hall: a white marble grid of square openings
    const [H0, H1] = [6, 66];
    pen.box(0.4, 0.4, 5.6, 5.6, H0, H1 - H0, MARBLE);
    for (const f of [onY(5.6), onX(5.6)]) {
      for (let u = 0.62; u + 0.28 <= 5.4; u += 0.42) {
        slab(pen, f, u, u + 0.28, H0 + 3, H0 + 15, 0x7d90a3);
        for (let z = H0 + 19; z + 7 <= H1 - 6; z += 10) slab(pen, f, u + 0.03, u + 0.25, z, z + 7, 0x9db0c0);
      }
      slab(pen, f, 0.4, 5.6, H0 + 16, H0 + 17.5, 0xe2ddd2);
      slab(pen, f, 0.4, 5.6, H1 - 4, H1, 0xfdfcf9);
    }
    // drum and the great dome with its crescent finial
    const [cx, cy] = [3.0, 3.0];
    drum(pen, cx, cy, 2.0, H1, 12, 0xf4f2ec);
    for (let k = 0; k < 9; k++) {
      const th = -0.7 + k * 0.38;
      const ff = Math.max(0.25, Math.cos(th - Math.PI / 4));
      const p = pen.p(cx + 2.0 * Math.cos(th), cy + 2.0 * Math.sin(th), H1 + 3);
      g.fillStyle(0x8496a8, 1);
      g.fillRect(p.x - 2.4 * ff, p.y - 7, 4.8 * ff, 6);
    }
    const top = pen.p(cx, cy, H1 + 12);
    ribDome(g, top.x, top.y, 2.0 * 45.25, 2.0 * 22.6, 104, 0xe3e8ec, 14);
    g.fillStyle(0xb9c2cc, 1);
    g.fillCircle(top.x, top.y - 104, 4);
    g.lineStyle(2, 0xaab3bd, 1);
    g.lineBetween(top.x, top.y - 104, top.x, top.y - 128);
    crescent(g, top.x, top.y - 134, 6);
    // colonnaded galleries round the courtyard, small dome over the entrance
    gallery(pen, 7.4, 0.4, 8.6, 7.4);
    gallery(pen, 0.4, 7.4, 8.6, 8.6);
    drum(pen, 3.2, 8.0, 0.55, 40, 6, 0xf4f2ec);
    const en = pen.p(3.2, 8.0, 46);
    ribDome(g, en.x, en.y, 0.55 * 45.25, 0.55 * 22.6, 24, 0xe3e8ec, 8);
    // the minaret: a white lattice shaft (66.66 m) and a 30 m steel spire
    const [mx, my] = [8.0, 8.0];
    drum(pen, mx, my, 0.4, 6, 300, 0xf6f4ef);
    for (let z = 50; z < 296; z += 12) {
      const p = pen.p(mx, my, z);
      g.fillStyle(0xa9b6c2, 1);
      for (const dx of [-11, -4, 3, 10]) g.fillRect(p.x + dx - 1.5, p.y - 6, 3, 6);
    }
    for (const z of [120, 210]) drum(pen, mx, my, 0.46, z, 4, 0xe9ecef);
    drum(pen, mx, my, 0.55, 306, 6, 0xeef0f2);
    drum(pen, mx, my, 0.3, 312, 14, 0xf6f4ef);
    const sb = pen.p(mx, my, 326);
    const st = pen.p(mx, my, 474);
    g.fillStyle(0xaab3bd, 0.95);
    g.fillPoints([{ x: sb.x - 8, y: sb.y }, { x: sb.x, y: sb.y }, { x: st.x, y: st.y }, { x: st.x - 1, y: st.y }], true);
    g.fillStyle(0x8a939d, 0.95);
    g.fillPoints([{ x: sb.x, y: sb.y }, { x: sb.x + 8, y: sb.y }, { x: st.x + 1, y: st.y }, { x: st.x, y: st.y }], true);
    g.lineStyle(0.9, 0xe8ecef, 0.8);
    for (let k = 1; k < 14; k++) {
      const t = k / 14;
      const yy = sb.y + (st.y - sb.y) * t;
      const hw = 8 - 7 * t;
      g.lineBetween(sb.x - hw, yy, sb.x + hw, yy);
    }
    crescent(g, st.x, st.y - 7, 5);
  }, 1.1);
}

// ================================================================== CHURCHES

/** Openwork cast-iron spire: translucent faces, ribs, rings, X-bracing, crockets and a cross. */
function openSpire(pen: Pen, cx: number, cy: number, r: number, z0: number, z1: number): void {
  const g = pen.g;
  const A = pen.p(cx, cy, z1);
  const bl = pen.p(cx - r, cy + r, z0);
  const bf = pen.p(cx + r, cy + r, z0);
  const br = pen.p(cx + r, cy - r, z0);
  const bb = pen.p(cx - r, cy - r, z0);
  pen.poly([bl, bb, br, A], 0x2f353d, 0.28);
  pen.poly([bl, bf, A], 0x6b7480, 0.55);
  pen.poly([bf, br, A], 0x4a525c, 0.62);
  const iron = 0x343a42;
  g.lineStyle(2, iron, 1);
  for (const b of [bl, bf, br]) g.lineBetween(b.x, b.y, A.x, A.y);
  const rings = Math.max(4, Math.round((z1 - z0) / 15));
  const L = (a: ScreenPt, t: number): V => ({ x: a.x + (A.x - a.x) * t, y: a.y + (A.y - a.y) * t });
  g.lineStyle(1.1, iron, 0.95);
  for (let k = 0; k < rings; k++) {
    const t0 = k / rings;
    const t1 = (k + 1) / rings;
    const [a0, f0, r0, a1, f1, r1] = [L(bl, t0), L(bf, t0), L(br, t0), L(bl, t1), L(bf, t1), L(br, t1)];
    g.lineBetween(a0.x, a0.y, f0.x, f0.y);
    g.lineBetween(f0.x, f0.y, r0.x, r0.y);
    g.lineBetween(a0.x, a0.y, f1.x, f1.y);
    g.lineBetween(f0.x, f0.y, a1.x, a1.y);
    g.lineBetween(f0.x, f0.y, r1.x, r1.y);
    g.lineBetween(r0.x, r0.y, f1.x, f1.y);
  }
  g.fillStyle(iron, 1);
  for (let k = 1; k < rings; k++) {
    const q = L(bf, k / rings);
    g.fillCircle(q.x, q.y, 1.6);
  }
  g.lineStyle(1.8, iron, 1);
  g.lineBetween(A.x, A.y, A.x, A.y - 12);
  g.lineBetween(A.x - 4, A.y - 8, A.x + 4, A.y - 8);
}

function pinnacle(pen: Pen, x: number, y: number, z: number): void {
  pen.box(x - 0.08, y - 0.08, x + 0.08, y + 0.08, z, 9, STONE);
  const t = pen.p(x, y, z + 9);
  pen.g.fillStyle(0x8a939d, 1);
  pen.g.fillTriangle(t.x - 4, t.y + 1, t.x + 4, t.y + 1, t.x, t.y - 14);
}

/** Gereja Katedral: grey neo-gothic nave, flèche, west front with rose window and twin iron spires. */
function katedral(): AssetSpec {
  const [w, d] = [7, 4];
  return bld("lm_katedral", w, d, 280, (pen) => {
    shadow(pen, w, d);
    pen.box(0.1, 0.15, w, d - 0.15, 0, 3, PAVE);
    const glass = 0x4f6f98;
    // side aisles: lancets between buttresses
    pen.box(0.3, 0.35, 5.6, d - 0.35, 3, 34, STONE);
    const fa = onY(d - 0.35);
    for (let u = 0.55; u + 0.34 < 5.5; u += 0.72) {
      archWin(pen, fa, u, u + 0.34, 10, 31, 0x8c96a2, "pointed");
      archWin(pen, fa, u + 0.05, u + 0.29, 11, 29, glass, "pointed");
      slab(pen, fa, u + 0.157, u + 0.183, 11, 26, ST_TOP);
    }
    for (let u = 0.3; u < 5.6; u += 0.72) pen.box(u - 0.07, d - 0.35, u + 0.07, d - 0.2, 3, 33, STONE);
    // clerestory, lean-to aisle roof, steep nave roof
    pen.box(0.3, 1.05, 5.6, d - 1.05, 37, 22, STONE);
    pen.poly([pen.p(0.3, d - 0.35, 37), pen.p(5.6, d - 0.35, 37), pen.p(5.6, d - 1.05, 45), pen.p(0.3, d - 1.05, 45)], 0x6b747e);
    const fc = onY(d - 1.05);
    for (let u = 0.6; u + 0.26 < 5.5; u += 0.72) archWin(pen, fc, u, u + 0.26, 47, 57, glass, "pointed");
    pen.gableRoof(0.2, 0.95, 5.65, d - 0.95, 59, 26, 0x5d6672, ST_L);
    // the slim flèche over the crossing
    const [qx, qy] = [2.2, 2.0];
    pen.box(qx - 0.2, qy - 0.2, qx + 0.2, qy + 0.2, 84, 16, STONE);
    archWin(pen, onY(qy + 0.2), qx - 0.08, qx + 0.08, 88, 98, 0x2f3a46, "pointed");
    archWin(pen, onX(qx + 0.2), qy - 0.08, qy + 0.08, 88, 98, 0x2f3a46, "pointed");
    openSpire(pen, qx, qy, 0.2, 100, 180);
    // west front towers
    const tower = (ty: number): void => {
      const [x0, x1, y0, y1] = [5.6, w, ty, ty + 1];
      pen.box(x0, y0, x1, y1, 3, 122, STONE);
      for (const f of [onY(y1), onX(x1)]) {
        const a = f.left ? x0 : y0;
        const b = f.left ? x1 : y1;
        const m = (a + b) / 2;
        slab(pen, f, a, b, 44, 46, 0xd5dae0);
        slab(pen, f, a, b, 84, 86, 0xd5dae0);
        archWin(pen, f, m - 0.14, m + 0.14, 54, 76, glass, "pointed");
        archWin(pen, f, m - 0.3, m - 0.03, 92, 116, 0x2f3a46, "pointed");
        archWin(pen, f, m + 0.03, m + 0.3, 92, 116, 0x2f3a46, "pointed");
      }
      pinnacle(pen, x0 + 0.1, y0 + 0.1, 125);
      openSpire(pen, (x0 + x1) / 2, (y0 + y1) / 2, 0.4, 125, 252);
      pinnacle(pen, x1 - 0.1, y0 + 0.1, 125);
      pinnacle(pen, x0 + 0.1, y1 - 0.1, 125);
      pinnacle(pen, x1 - 0.1, y1 - 0.1, 125);
    };
    tower(0.3);
    // central bay: portal, rose window and gable
    const fx1 = w - 0.12;
    pen.box(5.6, 1.3, fx1, d - 1.3, 3, 80, STONE);
    pen.poly([pen.p(5.6, d - 1.3, 83), pen.p(fx1, d - 1.3, 83), pen.p(fx1, 2, 108), pen.p(5.6, 2, 108)], 0x5d6672);
    pen.face([pen.p(fx1, 1.3, 83), pen.p(fx1, d - 1.3, 83), pen.p(fx1, 2, 108)], ST_R);
    const fw = onX(fx1);
    archWin(pen, fw, 1.45, 2.55, 3, 40, 0xa9b1ba, "pointed");
    archWin(pen, fw, 1.55, 2.45, 3, 36, 0x8a939d, "pointed");
    archWin(pen, fw, 1.65, 2.35, 3, 32, 0x5a4636, "pointed");
    slab(pen, fw, 1.99, 2.01, 3, 26, 0x3a2e24);
    faceDisc(pen, fw, 2, 60, 0.5, 0xa9b1ba);
    faceDisc(pen, fw, 2, 60, 0.42, 0x3f5f8f);
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2;
      faceDisc(pen, fw, 2 + 0.25 * Math.cos(t), 60 + 0.25 * KZ * Math.sin(t), 0.09, 0x8fb3e0);
    }
    faceDisc(pen, fw, 2, 60, 0.1, 0xd9c27a);
    archWin(pen, fw, 1.9, 2.1, 86, 100, 0x3a4652, "pointed");
    tower(d - 1.3);
  }, 1.1);
}

/** Gereja Immanuel: round white church, pilasters, Doric portico, ribbed dome and lantern. */
function immanuel(): AssetSpec {
  const s = 5;
  return bld("lm_immanuel", s, s, 160, (pen) => {
    const g = pen.g;
    const [cx, cy, R] = [2.3, 2.5, 1.75];
    shadow(pen, s, s);
    drum(pen, cx, cy, R + 0.2, 0, 5, 0xe6e0d3);
    drum(pen, cx, cy, R, 5, 46, 0xf7f3ea);
    const shadeT = (th: number): number => (Math.cos(th) - Math.sin(th) + Math.SQRT2) / (2 * Math.SQRT2);
    for (let k = 0; k <= 7; k++) {
      const th = -0.7 + k * 0.42;
      const f = Math.cos(th - Math.PI / 4);
      if (f > 0.12) {
        const b = pen.p(cx + R * Math.cos(th), cy + R * Math.sin(th), 5);
        g.fillStyle(mix(0xfdfbf6, 0xd6d0c3, shadeT(th)), 1);
        g.fillRect(b.x - 3 * f, b.y - 44, 6 * f, 42);
      }
      const tm = th + 0.21;
      const fm = Math.cos(tm - Math.PI / 4);
      if (k < 7 && fm > 0.15) {
        const q = pen.p(cx + R * Math.cos(tm), cy + R * Math.sin(tm), 12);
        g.fillStyle(mix(0x7f9fb8, 0x5a7890, shadeT(tm)), 1);
        g.fillRect(q.x - 3.4 * fm, q.y - 22, 6.8 * fm, 22);
        g.fillEllipse(q.x, q.y - 22, 6.8 * fm, 6);
        g.fillStyle(0xffffff, 0.85);
        g.fillRect(q.x - 3.8 * fm, q.y, 7.6 * fm, 1.5);
      }
    }
    drum(pen, cx, cy, R + 0.08, 51, 5, 0xfbf9f4);
    drum(pen, cx, cy, R - 0.3, 56, 12, 0xf2eee5);
    const dt = pen.p(cx, cy, 68);
    ribDome(g, dt.x, dt.y, (R - 0.32) * 45.25, (R - 0.32) * 22.6, 40, 0xe4e7ea, 16);
    drum(pen, cx, cy, 0.34, 108, 14, 0xf4f0e6);
    const lt = pen.p(cx, cy, 108);
    g.fillStyle(0x5a7890, 1);
    for (const dx of [-9, -3, 3, 9]) g.fillRect(lt.x + dx - 1.4, lt.y - 12, 2.8, 8);
    const lc = pen.p(cx, cy, 122);
    ribDome(g, lc.x, lc.y, 17, 8.5, 11, 0xe4e7ea, 6);
    g.lineStyle(2.2, 0xd4a854, 1);
    g.lineBetween(lc.x, lc.y - 11, lc.x, lc.y - 30);
    g.lineBetween(lc.x - 5, lc.y - 24, lc.x + 5, lc.y - 24);
    // Doric portico on the west front
    pen.box(3.65, 1.25, 4.62, 3.75, 0, 6, PAVE);
    pen.box(4.62, 1.45, 4.8, 3.55, 0, 4, PAVE);
    pen.box(4.8, 1.45, 4.97, 3.55, 0, 2, PAVE);
    pen.box(3.7, 1.7, 3.95, 3.3, 6, 34, WHITE);
    archWin(pen, onX(3.95), 2.22, 2.78, 6, 30, 0x6b4a32, "round");
    for (let i = 0; i < 6; i++) column(pen, 4.45, 1.45 + i * 0.42, 6, 34, 0.1);
    pen.box(3.7, 1.25, 4.65, 3.75, 40, 6, WHITE);
    slab(pen, onX(4.65), 1.25, 3.75, 41, 43, 0xe2dccd);
    pen.poly([pen.p(3.7, 3.75, 46), pen.p(4.65, 3.75, 46), pen.p(4.65, 2.5, 62), pen.p(3.7, 2.5, 62)], 0xc9cfd6);
    pediment(pen, onX(4.65), 1.25, 3.75, 46, 16);
  }, 1.2);
}

// ================================================================ MONUMENTS

/** A rearing horse facing screen-right; (x, y) is the ground under its hind hooves. */
function horse(g: G, x: number, y: number, s: number, c: number): void {
  const P = (dx: number, dy: number): V => ({ x: x + dx * s, y: y + dy * s });
  const seg = (a: V, b: V, wd: number, col: number): void => {
    g.lineStyle(wd * s, col, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
  };
  const dk = shade(c, 0.72);
  const lt = shade(c, 1.3);
  g.fillStyle(dk, 1);
  g.fillPoints([P(-10, -16), P(-16, -12), P(-19, -3), P(-15, -8), P(-11, -13)], true);
  g.fillPoints([P(-5, -12), P(-1, -12), P(0, 0), P(-4, 0)], true);
  seg(P(8, -22), P(15, -26), 2.6, dk);
  seg(P(15, -26), P(16, -18), 2.2, dk);
  g.fillStyle(c, 1);
  g.fillPoints([P(-10, -12), P(-5, -11), P(-7, 0), P(-11, 0)], true);
  g.fillPoints([P(-12, -14), P(-7, -20), P(5, -26), P(11, -24), P(11, -17), P(-2, -9), P(-11, -10)], true);
  g.fillPoints([P(5, -25), P(8, -36), P(13, -40), P(16, -35), P(12, -22)], true);
  g.fillPoints([P(12, -38), P(15, -43), P(22, -39), P(24, -35), P(20, -33), P(14, -33)], true);
  g.fillPoints([P(14, -42), P(15, -47), P(17, -42)], true);
  g.fillStyle(dk, 1);
  g.fillPoints([P(7, -35), P(12, -42), P(11, -35), P(7, -27)], true);
  g.fillCircle(P(19, -37).x, P(19, -37).y, 0.9 * s);
  seg(P(9, -19), P(17, -22), 2.8, c);
  seg(P(17, -22), P(19, -14), 2.4, c);
  g.lineStyle(1.2 * s, lt, 0.8);
  g.lineBetween(P(-7, -19).x, P(-7, -19).y, P(5, -25).x, P(5, -25).y);
}

/** Patung Arjuna Wijaya: the bronze chariot and eight horses on a fountain island. */
function arjuna(): AssetSpec {
  const s = 4;
  return bld("lm_arjuna", s, s, 130, (pen) => {
    const g = pen.g;
    const c = pen.p(2, 2, 0);
    const [rx, ry] = [2.05 * 45.25, 2.05 * 22.6];
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(c.x + 3, c.y + 3, rx * 2, ry * 2);
    g.fillStyle(0xcfc8b8, 1);
    g.fillEllipse(c.x, c.y, rx * 2, ry * 2);
    g.fillStyle(0xeee9de, 1);
    g.fillEllipse(c.x, c.y - 4, rx * 2, ry * 2);
    g.fillStyle(0x5fb8dc, 1);
    g.fillEllipse(c.x, c.y - 3, rx * 2 - 12, ry * 2 - 7);
    g.fillStyle(0x8fd8f2, 1);
    g.fillEllipse(c.x - 4, c.y - 5, rx * 2 - 34, ry * 2 - 20);
    g.fillStyle(0xd8f4ff, 0.7);
    for (const [dx, dy] of [[-58, 4], [50, 12], [-20, 26], [34, -20]] as const) g.fillEllipse(c.x + dx, c.y + dy, 22, 5);
    // rocky island
    g.fillStyle(0x7d6e5e, 1);
    g.fillEllipse(c.x, c.y - 6, 100, 40);
    g.fillStyle(0x968673, 1);
    g.fillEllipse(c.x - 4, c.y - 10, 86, 30);
    // fountain jets arcing in from the rim
    g.lineStyle(1.4, 0xffffff, 0.7);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.3;
      const ox = c.x + Math.cos(a) * (rx - 14);
      const oy = c.y - 4 + Math.sin(a) * (ry - 8);
      const ix = c.x + Math.cos(a) * 52;
      const iy = c.y - 8 + Math.sin(a) * 20;
      g.beginPath();
      g.moveTo(ox, oy);
      for (let t = 1; t <= 6; t++) {
        const u = t / 6;
        g.lineTo(ox + (ix - ox) * u, oy + (iy - oy) * u - Math.sin(Math.PI * u) * 22);
      }
      g.strokePath();
    }
    const yb = c.y - 16;
    const sc = 1.1;
    // chariot with Krishna at the reins and Arjuna drawing his bow
    const chx = c.x - 40;
    const P = (dx: number, dy: number): V => ({ x: chx + dx * sc, y: yb + dy * sc });
    const B = BRONZE;
    g.fillStyle(shade(B, 0.6), 1);
    g.fillEllipse(P(0, -9).x, P(0, -9).y, 20 * sc, 24 * sc);
    g.fillStyle(shade(B, 1.15), 1);
    g.fillEllipse(P(0, -9).x, P(0, -9).y, 7 * sc, 9 * sc);
    g.fillStyle(shade(B, 0.95), 1);
    g.fillPoints([P(-14, -12), P(14, -12), P(20, -18), P(24, -30), P(19, -29), P(15, -22), P(-12, -22), P(-16, -30), P(-19, -21)], true);
    g.lineStyle(1.2, shade(B, 1.35), 0.8);
    g.lineBetween(P(-12, -17).x, P(-12, -17).y, P(15, -17).x, P(15, -17).y);
    g.fillStyle(B, 1);
    g.fillRoundedRect(P(8, -36).x, P(8, -36).y, 9 * sc, 14 * sc, 3);
    g.fillCircle(P(12.5, -40).x, P(12.5, -40).y, 4.5 * sc);
    g.fillStyle(shade(B, 0.75), 1);
    g.fillRoundedRect(P(-7, -36).x, P(-7, -36).y, 8 * sc, 14 * sc, 2);
    g.fillStyle(B, 1);
    g.fillRoundedRect(P(-8, -53).x, P(-8, -53).y, 10 * sc, 18 * sc, 4);
    g.fillCircle(P(-3, -57).x, P(-3, -57).y, 5.5 * sc);
    g.fillStyle(shade(B, 1.3), 1);
    g.fillTriangle(P(-6, -61).x, P(-6, -61).y, P(0, -61).x, P(0, -61).y, P(-3, -68).x, P(-3, -68).y);
    const bc = P(-2, -52);
    const br = 24 * sc;
    g.lineStyle(2.2, shade(B, 0.6), 1);
    g.beginPath();
    g.arc(bc.x, bc.y, br, -1.15, 1.15, false);
    g.strokePath();
    const hand = P(-8, -52);
    const e1 = { x: bc.x + br * Math.cos(-1.15), y: bc.y + br * Math.sin(-1.15) };
    const e2 = { x: bc.x + br * Math.cos(1.15), y: bc.y + br * Math.sin(1.15) };
    g.lineStyle(0.8, 0x4e3f28, 1);
    g.lineBetween(e1.x, e1.y, hand.x, hand.y);
    g.lineBetween(hand.x, hand.y, e2.x, e2.y);
    g.lineStyle(3 * sc, B, 1);
    g.lineBetween(P(-2, -50).x, P(-2, -50).y, bc.x + br, bc.y);
    g.lineBetween(P(-4, -50).x, P(-4, -50).y, hand.x, hand.y);
    // eight horses, two fanned rows leaping forward
    for (let k = 0; k < 4; k++) horse(g, c.x - 2 + k * 15, yb - 8, sc, shade(B, 0.85));
    for (let k = 0; k < 4; k++) horse(g, c.x - 12 + k * 16, yb + 2 + k, sc, B);
    const kr = P(16, -32);
    g.lineStyle(0.8, 0x4e3f28, 0.9);
    g.lineBetween(kr.x, kr.y, c.x - 12 + 20 * sc, yb + 2 - 38 * sc);
    g.lineBetween(kr.x, kr.y, c.x - 2 + 20 * sc, yb - 8 - 38 * sc);
    g.fillStyle(0xffffff, 0.6);
    for (const dx of [-40, -8, 26, 52]) g.fillEllipse(c.x + dx, c.y + 6, 12, 4);
    // polished bronze: warm gold sheen bands along the horses and chariot, plus sparkles
    g.fillStyle(0xf4d27a, 0.5);
    for (let k = 0; k < 4; k++) g.fillEllipse(c.x + 2 + k * 15, yb - 20, 7, 5);
    for (let k = 0; k < 4; k++) g.fillEllipse(c.x - 8 + k * 16, yb - 10 + k, 8, 5);
    g.fillStyle(0xf4d27a, 0.6);
    g.fillEllipse(chx - 10, yb - 28, 12, 3.5);
    g.fillEllipse(chx - 6, yb - 58, 4, 9);
    g.lineStyle(1.6, 0xfff0c0, 0.8);
    g.strokeEllipse(c.x, c.y - 4, rx * 2 - 4, ry * 2 - 2);
    g.fillStyle(0xffffff, 0.9);
    for (const [dx, dy] of [[-30, -38], [18, -48], [62, -26]] as const) {
      g.fillCircle(c.x + dx, yb + dy, 1.4);
      g.fillRect(c.x + dx - 3, yb + dy - 0.4, 6, 0.8);
      g.fillRect(c.x + dx - 0.4, yb + dy - 3, 0.8, 6);
    }
  }, 1.4);
}

/** Monumen Pembebasan Irian Barat: a bronze man breaking his chains on a tall plinth. */
const irianBarat = prop("lm_irian_barat", 140, 330, 70, 300, (pen) => {
  const g = pen.g;
  pen.ellipse(0, 0, 124, 36, 0x000000, 0.12);
  pen.box(-0.95, -0.95, 0.95, 0.95, 0, 5, PAVE);
  pen.box(-0.7, -0.7, 0.7, 0.7, 5, 6, { top: 0xefebe3, left: 0xe0d9ca, right: 0xc4bcab });
  pen.box(-0.5, -0.5, 0.5, 0.5, 11, 8, MARBLE);
  taper(pen, 0, 0, 0.38, 0.27, 19, 178, { top: 0xf1ede4, left: 0xe9e4d8, right: 0xc8c1b2 }, { top: false, shine: true });
  pen.poly([pen.p(-0.2, 0.372, 30), pen.p(0.2, 0.372, 30), pen.p(0.2, 0.362, 46), pen.p(-0.2, 0.362, 46)], 0x7a5f3a);
  pen.box(-0.34, -0.34, 0.34, 0.34, 178, 6, MARBLE);
  const b = pen.p(0, 0, 184);
  const x = b.x;
  const y = b.y;
  const B = 0x6e5a3a;
  const BD = shade(B, 0.76);
  g.fillStyle(BD, 1);
  g.fillPoints([{ x: x + 1, y: y - 36 }, { x: x + 8, y: y - 36 }, { x: x + 13, y: y - 1 }, { x: x + 6, y: y - 1 }], true);
  g.fillStyle(B, 1);
  g.fillPoints([{ x: x - 8, y: y - 36 }, { x: x - 1, y: y - 36 }, { x: x - 6, y: y - 1 }, { x: x - 13, y: y - 1 }], true);
  g.fillEllipse(x - 10, y - 1, 9, 4);
  g.fillStyle(BD, 1);
  g.fillEllipse(x + 10, y - 1, 9, 4);
  g.fillRoundedRect(x - 9, y - 44, 18, 11, 3);
  g.fillStyle(B, 1);
  g.fillPoints([{ x: x - 9, y: y - 43 }, { x: x + 9, y: y - 43 }, { x: x + 12, y: y - 66 }, { x: x - 12, y: y - 66 }], true);
  g.fillStyle(BD, 1);
  g.fillPoints([{ x, y: y - 43 }, { x: x + 9, y: y - 43 }, { x: x + 12, y: y - 66 }, { x, y: y - 66 }], true);
  g.fillStyle(shade(B, 1.3), 0.6);
  g.fillEllipse(x - 5, y - 58, 6, 8);
  g.lineStyle(6, B, 1);
  g.lineBetween(x - 10, y - 63, x - 20, y - 84);
  g.lineBetween(x - 20, y - 84, x - 24, y - 102);
  g.lineStyle(6, BD, 1);
  g.lineBetween(x + 10, y - 63, x + 20, y - 84);
  g.lineBetween(x + 20, y - 84, x + 24, y - 102);
  g.fillStyle(B, 1);
  g.fillCircle(x - 24, y - 104, 4);
  g.fillStyle(BD, 1);
  g.fillCircle(x + 24, y - 104, 4);
  g.fillStyle(B, 1);
  g.fillRect(x - 3, y - 72, 6, 7);
  g.fillCircle(x, y - 76, 7);
  g.fillStyle(0x3a2e20, 1);
  g.fillEllipse(x + 1, y - 73, 3, 3.5);
  g.lineStyle(1.6, 0x4e3f28, 1);
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) g.strokeEllipse(x + sx * (27 + k * 3), y - 98 + k * 6, 3.4, 5);
});

// ==================================================================== RAILWAY

type TrainKind = "krl" | "argo";

function pantograph(pen: Pen, x: number, y: number, z: number, hh: number): void {
  const c = 0x4a525c;
  pen.line(pen.p(x - 0.15, y, z), pen.p(x, y + 0.15, z + hh * 0.5), c, 1.1);
  pen.line(pen.p(x, y + 0.15, z + hh * 0.5), pen.p(x - 0.15, y, z + hh), c, 1.1);
  pen.line(pen.p(x - 0.3, y, z + hh), pen.p(x + 0.3, y, z + hh), c, 1.6);
}

/**
 * A train along gy on [x0,x1)×[y0,y1), wheels at z, body h px tall, cab at the
 * gy = y1 end. KRL: white EMU with red/yellow bands, four doors, pantographs.
 * Argo: stainless silver with a blue band and a continuous window strip.
 */
function train(pen: Pen, x0: number, x1: number, y0: number, y1: number, z: number, h: number, kind: TrainKind, carLen = 2.4): void {
  const krl = kind === "krl";
  const body = krl ? 0xeef1f4 : 0xdfe4e9;
  const cols: BoxColors = { top: krl ? 0xd5dbe1 : 0xc9d0d8, left: body, right: shade(body, 0.84) };
  const fr = onX(x1);
  const H = (t: number): number => z + h * t;
  const n = Math.max(1, Math.round((y1 - y0) / carLen));
  const L = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const a = y0 + i * L + (i > 0 ? 0.04 : 0);
    const b = y0 + (i + 1) * L - (i < n - 1 ? 0.04 : 0);
    for (const by of [a + 0.35, b - 0.35]) pen.box(x0 + 0.08, by - 0.2, x1 - 0.08, by + 0.2, z, h * 0.12, { top: 0x3a3f46 });
    pen.box(x0, a, x1, b, H(0.1), h * 0.9, cols);
    slab(pen, fr, a + 0.05, b - 0.05, H(0.1), H(0.18), 0x5b636e);
    if (krl) {
      slab(pen, fr, a + 0.05, b - 0.05, H(0.22), H(0.3), 0xe5302c);
      slab(pen, fr, a + 0.05, b - 0.05, H(0.3), H(0.34), 0xf2c43d);
      slab(pen, fr, a + 0.1, b - 0.1, H(0.44), H(0.74), 0x34485c);
      for (let k = 0; k < 4; k++) {
        const u = a + ((b - a) * (k + 0.5)) / 4 - 0.11;
        slab(pen, fr, u, u + 0.22, H(0.16), H(0.82), 0xc9d0d8);
        slab(pen, fr, u + 0.03, u + 0.19, H(0.46), H(0.74), 0x4a6076);
      }
      pen.box(x0 + 0.15, (a + b) / 2 - 0.4, x1 - 0.15, (a + b) / 2 + 0.4, H(1), h * 0.1, { top: 0xc4ccd5 });
      if (i % 2 === 0) pantograph(pen, (x0 + x1) / 2, a + 0.45, H(1), h * 0.35);
    } else {
      slab(pen, fr, a + 0.08, b - 0.08, H(0.46), H(0.74), 0x2f4c6e);
      for (let u = a + 0.3; u < b - 0.2; u += 0.32) slab(pen, fr, u, u + 0.03, H(0.46), H(0.74), body);
      slab(pen, fr, a + 0.05, b - 0.05, H(0.28), H(0.36), 0x2f5fa8);
      slab(pen, fr, a + 0.05, b - 0.05, H(0.37), H(0.39), 0x8fc3ec);
      for (const u of [a + 0.12, b - 0.32]) slab(pen, fr, u, u + 0.2, H(0.16), H(0.82), shade(body, 0.92));
      pen.box(x0 + 0.2, a + 0.3, x1 - 0.2, b - 0.3, H(1), h * 0.06, { top: 0xaeb7c1 });
    }
  }
  const fc = onY(y1);
  if (krl) {
    slab(pen, fc, x0 + 0.04, x1 - 0.04, H(0.18), H(0.84), 0x2a2d33);
    slab(pen, fc, x0 + 0.1, x1 - 0.1, H(0.5), H(0.78), 0x5a7890);
    slab(pen, fc, x0 + 0.25, x1 - 0.25, H(0.86), H(0.95), 0xff8a3d);
    slab(pen, fc, x0 + 0.04, x1 - 0.04, H(0.22), H(0.3), 0xe5302c);
  } else {
    slab(pen, fc, x0 + 0.06, x1 - 0.06, H(0.48), H(0.8), 0x2f4c6e);
    slab(pen, fc, x0 + 0.04, x1 - 0.04, H(0.28), H(0.36), 0x2f5fa8);
  }
  for (const u of [x0 + 0.14, x1 - 0.14]) {
    const p = fp(pen, fc, u, H(0.32));
    pen.g.fillStyle(0xfff2a8, 1);
    pen.g.fillCircle(p.x, p.y, 1.8);
  }
}

/** Elevated double-track viaduct along gy: T-piers, box girder, parapets, catenary. */
function viaduct(key: string, d: number, kind: "none" | TrainKind): AssetSpec {
  const w = 2.4;
  return bld(key, w, d, 120, (pen) => {
    pen.quad(0.15, 0, w, d, 0x000000, 0, 0.1);
    const conc: BoxColors = { top: 0xc9ced3, left: 0xdadee2, right: 0xb3bac2 };
    for (let y = 1; y < d; y += 2) {
      pen.box(0.9, y - 0.26, 1.5, y + 0.26, 0, 38, conc);
      pen.box(0.3, y - 0.3, 2.1, y + 0.3, 36, 7, conc);
    }
    const Z = 43;
    pen.box(0, 0, w, d, Z, 9, { top: 0xb5bbc2, left: 0xe2e5e8, right: 0xbfc5cc });
    slab(pen, onX(w), 0, d, Z, Z + 2, 0x9aa3ad);
    slab(pen, onY(d), 0, w, Z, Z + 2, 0x9aa3ad);
    const zt = Z + 9;
    pen.box(0, 0, 0.12, d, zt, 6, WHITE);
    for (const tx of [0.72, 1.68]) {
      pen.quad(tx - 0.42, 0, tx + 0.42, d, 0x8f877c, zt);
      for (let a = 0.05; a < d; a += 0.33) pen.quad(tx - 0.32, a, tx + 0.32, a + 0.1, 0xa7a39b, zt);
      pen.quad(tx - 0.22, 0, tx - 0.18, d, 0xc4ccd5, zt + 0.4);
      pen.quad(tx + 0.18, 0, tx + 0.22, d, 0xc4ccd5, zt + 0.4);
    }
    for (let y = 0.5; y < d; y += 3) pen.box(0.02, y - 0.05, 0.12, y + 0.05, zt, 38, { top: 0x9aa3ad });
    if (kind !== "none") train(pen, 1.3, 2.06, 0.15, d - 0.15, zt, 22, kind, 2.45);
    pen.box(w - 0.12, 0, w, d, zt, 6, WHITE);
    for (let y = 0.5; y < d; y += 3) pen.line(pen.p(0.07, y, zt + 34), pen.p(1.9, y, zt + 34), 0x7b8591, 1.3);
    for (const tx of [0.72, 1.68]) pen.line(pen.p(tx, 0, zt + 31), pen.p(tx, d, zt + 31), 0x3a3f46, 0.9, 0.8);
  }, 1.2);
}

/** A KRL commuter train standing at grade on its own track (along gy). */
function trainGround(key: string, d: number): AssetSpec {
  const w = 1.6;
  return bld(key, w, d, 90, (pen) => {
    pen.quad(0, 0, w, d, 0x9a8f7e);
    for (let a = 0.05; a < d; a += 0.36) pen.quad(0.12, a, 1.48, a + 0.12, 0x7a6a58);
    for (const x of [0.42, 1.14]) pen.quad(x, 0, x + 0.05, d, 0xc4ccd5, 0.5);
    train(pen, 0.2, 1.4, 0.2, d - 0.2, 1, 58, "krl", 2.45);
  }, 1.3);
}

/** Transverse barrel vault spanning gx over [a,b] along gy; its arched end shows on the gx = x1 face. */
function vault(pen: Pen, x0: number, x1: number, a: number, b: number, Z: number, H: number, color: number): void {
  const n = 10;
  const pts: { y: number; z: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push({ y: a + (b - a) * t, z: Z + H * Math.sin(Math.PI * t) });
  }
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    if (!p0 || !p1) continue;
    const tm = (i + 0.5) / n;
    pen.poly([pen.p(x0, p0.y, p0.z), pen.p(x1, p0.y, p0.z), pen.p(x1, p1.y, p1.z), pen.p(x0, p1.y, p1.z)], shade(color, 0.84 + 0.22 * Math.sin(Math.PI * tm)));
  }
  const arc = pts.map((q) => pen.p(x1, q.y, q.z));
  pen.poly(arc, 0xcfeee0, 0.9);
  for (let k = 1; k < 4; k++) {
    const u = a + ((b - a) * k) / 4;
    pen.line(pen.p(x1, u, Z), pen.p(x1, u, Z + H * Math.sin((Math.PI * k) / 4)), 0x5f9f80, 1);
  }
  pen.g.lineStyle(2.2, shade(color, 0.62), 1);
  pen.g.strokePoints(arc, false);
  pen.line(pen.p(x1, a, Z), pen.p(x1, b, Z), shade(color, 0.62), 1.6);
  pen.line(pen.p(x0, (a + b) / 2, Z + H), pen.p(x1, (a + b) / 2, Z + H), shade(color, 1.25), 1.2, 0.8);
}

/** Stasiun Gambir: long white elevated hall, green arcades, platforms under green arched canopies. */
function gambirStation(): AssetSpec {
  const [w, d] = [6, 18];
  return bld("lm_gambir", w, d, 140, (pen) => {
    shadow(pen, w, d);
    pen.quad(5, 0, w, d, 0xd9dde3);
    const GREEN = 0x4fae7e;
    const GLASS_G = 0x9fd8c0;
    const body: BoxColors = { top: 0xe9edf0, left: 0xf7f8f9, right: 0xdfe5ea };
    const x1 = 5;
    pen.box(0.1, 0.1, x1, d - 0.1, 0, 48, body);
    const fr = onX(x1);
    const fl = onY(d - 0.1);
    for (const [f, a0, a1] of [[fr, 0.1, d - 0.1], [fl, 0.1, x1]] as const) {
      for (let u = a0 + 0.35; u + 0.55 <= a1 - 0.25; u += 0.85) {
        archWin(pen, f, u - 0.05, u + 0.6, 3, 22, GREEN);
        archWin(pen, f, u + 0.04, u + 0.51, 3, 19, 0x2e6a52);
        slab(pen, f, u + 0.02, u + 0.53, 27, 41, GREEN);
        slab(pen, f, u + 0.07, u + 0.48, 28.5, 39.5, GLASS_G);
        slab(pen, f, u + 0.265, u + 0.285, 28.5, 39.5, 0xffffff);
      }
      slab(pen, f, a0, a1, 23.5, 25.5, GREEN);
      slab(pen, f, a0, a1, 44, 48, 0x8fdcb4);
    }
    // entrance pavilion with the station name
    pen.box(x1, 7.2, 5.85, 10.8, 0, 34, body);
    const fe = onX(5.85);
    archWin(pen, fe, 7.7, 10.3, 3, 26, GREEN);
    archWin(pen, fe, 7.85, 10.15, 3, 24, GLASS_G);
    for (let u = 8.3; u < 10.1; u += 0.45) slab(pen, fe, u, u + 0.03, 3, 22, 0xffffff);
    slab(pen, fe, 7.2, 10.8, 28, 34, GREEN);
    lettering(pen, fe, 8.0, 10.0, 29.5, 32.5, 0xffffff, 7);
    // platform level: tracks, island platform, an Argo at platform 2
    const Z = 48;
    pen.box(0, 0, 5.1, d, Z, 4, { top: 0xbfc5cc, left: 0xdfe3e7, right: 0xb9c0c8 });
    const zt = Z + 4;
    for (const tx of [1.1, 3.9]) {
      pen.quad(tx - 0.45, 0, tx + 0.45, d, 0x8f877c, zt);
      for (let a = 0.05; a < d; a += 0.34) pen.quad(tx - 0.36, a, tx + 0.36, a + 0.1, 0xa7a39b, zt);
      pen.quad(tx - 0.24, 0, tx - 0.2, d, 0xc4ccd5, zt + 0.4);
      pen.quad(tx + 0.2, 0, tx + 0.24, d, 0xc4ccd5, zt + 0.4);
    }
    pen.box(1.7, 0.2, 3.3, d - 0.2, zt, 4, { top: 0xd9d4c8 });
    pen.quad(1.72, 0.2, 1.8, d - 0.2, 0xf2c43d, zt + 4.1);
    pen.quad(3.2, 0.2, 3.28, d - 0.2, 0xf2c43d, zt + 4.1);
    train(pen, 3.48, 4.32, 0.5, d - 0.5, zt, 22, "argo", 2.6);
    for (let a = 1.2; a < d; a += 2.25) {
      pen.box(2.45, a - 0.05, 2.55, a + 0.05, zt + 4, Z + 26 - zt - 4, { top: 0xf4f6f8 });
      pen.box(4.82, a - 0.05, 4.92, a + 0.05, zt, Z + 26 - zt, { top: 0xf4f6f8 });
    }
    for (let i = 0; i < 8; i++) vault(pen, 0, 5.1, i * 2.25, (i + 1) * 2.25, Z + 26, 16, 0x7fd3a4);
  }, 1.1);
}

// ============================================================ CIVIC BUILDINGS

/** Balai Kota DKI: white two-storey colonial hall, two-storey portico with balcony and pediment. */
function balaiKota(): AssetSpec {
  const [w, d] = [10, 4];
  return bld("lm_balaikota", w, d, 120, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 5, PAVE);
    const fy = 3.0;
    pen.box(0.2, 0.2, w - 0.2, fy, 5, 52, WHITE);
    const f = onY(fy);
    const fr = onX(w - 0.2);
    const shut = 0x4f7a6a;
    const gl = 0x6f8fa6;
    for (let u = 0.45; u + 0.36 <= w - 0.4; u += 0.78) {
      if (u > 3.2 && u < 6.4) continue;
      tallWin(pen, f, u, u + 0.36, 10, 27, gl, shut, true);
      tallWin(pen, f, u, u + 0.36, 36, 50, gl, shut);
    }
    for (let u = 0.5; u + 0.36 <= fy - 0.3; u += 0.78) {
      tallWin(pen, fr, u, u + 0.36, 10, 27, gl, shut, true);
      tallWin(pen, fr, u, u + 0.36, 36, 50, gl, shut);
    }
    for (const [ff, a, b] of [[f, 0.2, w - 0.2], [fr, 0.2, fy]] as const) {
      slab(pen, ff, a, b, 30, 32, 0xe8e2d4);
      slab(pen, ff, a, b, 54, 57, 0xfdfbf6);
    }
    pen.hipRoof(0.1, 0.1, w - 0.1, fy + 0.1, 57, 16, 0x7c6a5e);
    const fl = pen.p(w / 2, 1.5, 74);
    flagOn(pen.g, fl.x, fl.y, 32);
    // portico: paired columns, balcony, pediment
    const [px0, px1] = [3.5, 6.5];
    door(pen, f, 4.7, 5.3, 5, 26, 0x6b4a32, true);
    for (const u of [3.8, 5.85]) tallWin(pen, f, u, u + 0.35, 10, 27, gl, undefined, true);
    for (const u of [3.8, 4.82, 5.85]) tallWin(pen, f, u, u + 0.35, 36, 50, gl);
    pen.box(px0, fy, px1, 3.95, 5, 2, { top: 0xf0ece2 });
    const cx = [3.62, 3.9, 4.75, 5.25, 6.1, 6.38];
    for (const x of cx) column(pen, x, 3.78, 7, 24, 0.08);
    pen.box(px0, fy, px1, 3.95, 31, 3, WHITE);
    rail(pen, onY(3.93), px0 + 0.05, px1 - 0.05, 34, 7, "besi", 0xffffff);
    for (const x of cx) column(pen, x, 3.78, 34, 20, 0.07);
    pen.box(px0 - 0.05, fy, px1 + 0.05, 3.97, 54, 6, WHITE);
    pen.poly([pen.p(px1 + 0.05, fy, 60), pen.p(px1 + 0.05, 3.97, 60), pen.p(5, 3.97, 76), pen.p(5, fy, 76)], shade(0x7c6a5e, 0.8));
    pediment(pen, onY(3.97), px0 - 0.05, px1 + 0.05, 60, 16);
    faceDisc(pen, onY(3.98), 5, 66, 0.12, 0xd4a854);
  }, 1.2);
}

/** Gedung Pancasila: white neoclassical hall, six-column portico with pediment facing +gx. */
function pancasila(): AssetSpec {
  const [w, d] = [6, 8];
  return bld("lm_pancasila", w, d, 110, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 5, PAVE);
    const fx = 4.9;
    pen.box(0.2, 0.2, fx, d - 0.2, 5, 44, WHITE);
    const fr = onX(fx);
    const fl = onY(d - 0.2);
    const gl = 0x6f8fa6;
    const sh = 0x5f7f96;
    for (let u = 0.5; u + 0.4 <= d - 0.4; u += 0.85) if (u < 2.0 || u > 5.8) tallWin(pen, fr, u, u + 0.4, 11, 40, gl, sh, true);
    for (let u = 0.5; u + 0.4 <= fx - 0.3; u += 0.85) tallWin(pen, fl, u, u + 0.4, 11, 40, gl, sh, true);
    slab(pen, fr, 0.2, d - 0.2, 45, 49, 0xfdfbf6);
    slab(pen, fl, 0.2, fx, 45, 49, 0xfdfbf6);
    pen.hipRoof(0.1, 0.1, fx + 0.1, d - 0.1, 49, 18, 0x7d838b);
    // the portico
    door(pen, fr, 3.7, 4.3, 7, 34, 0x6b4a32, true);
    for (const u of [2.5, 5.1]) tallWin(pen, fr, u, u + 0.4, 11, 38, gl, undefined, true);
    pen.box(fx, 2.0, 5.5, d - 2.0, 0, 7, PAVE);
    pen.box(5.5, 2.5, 5.75, 5.5, 0, 4.5, PAVE);
    pen.box(5.75, 2.5, 5.97, 5.5, 0, 2, PAVE);
    for (let i = 0; i < 6; i++) column(pen, 5.3, 2.25 + i * 0.7, 7, 37, 0.1);
    pen.box(fx - 0.05, 2.0, 5.55, d - 2.0, 44, 6, WHITE);
    pen.poly([pen.p(fx, d - 2, 50), pen.p(5.55, d - 2, 50), pen.p(5.55, 4, 66), pen.p(fx, 4, 66)], shade(0x7d838b, 0.9));
    pediment(pen, onX(5.55), 2.0, d - 2.0, 50, 16);
    faceDisc(pen, onX(5.56), 4, 56, 0.13, 0xd4a854);
  }, 1.2);
}

/** Sarinah: 1960s modernist slab with full-height white fins and the rooftop name sign (~71 m). */
function sarinah(): AssetSpec {
  const [w, d] = [6, 4];
  return bld("lm_sarinah", w, d, 470, (pen) => {
    shadow(pen, w, d);
    const pod = 42;
    const py = 3.7;
    pen.quad(0, py, w, d, 0xd9dde3);
    pen.box(0, 0, w, py, 0, pod, { top: 0xdfe3e7, left: 0xf2f3f4, right: 0xd3d8dd });
    curtain(pen, onY(py), 0.25, w - 0.25, 3, 30, 0x7fc0e4, 0xeef1f3, { floor: 27, mull: 0.5 });
    curtain(pen, onX(w), 0.25, py - 0.25, 3, 30, 0x7fc0e4, 0xeef1f3, { floor: 27, mull: 0.5 });
    door(pen, onY(py), w / 2 - 0.35, w / 2 + 0.35, 3, 22, 0x9fd0e8, true);
    lettering(pen, onY(py), 2.2, 3.8, 33, 38, 0xe5302c, 4);
    pen.box(1.6, py, w - 1.6, d - 0.02, 24, 2.5, { top: 0xf4f6f8, left: 0xe8ecef, right: 0xc4ccd5 });
    const [x0, y0, x1, y1, z0, z1] = [0.35, 0.4, w - 0.35, 3.35, pod, 392];
    pen.box(x0, y0, x1, y1, z0, z1 - z0, { top: 0xe9ecef, left: 0xf4f5f6, right: 0xd9dde1 });
    for (const f of [onY(y1), onX(x1)]) {
      const a = (f.left ? x0 : y0) + 0.15;
      const b = (f.left ? x1 : y1) - 0.15;
      slab(pen, f, a, b, z0 + 6, z1 - 10, 0x6f8ea6);
      for (let z = z0 + 28; z < z1 - 10; z += 22) slab(pen, f, a, b, z - 2, z, 0xc9d2da);
      for (let u = a; u <= b - 0.06; u += 0.3) {
        slab(pen, f, u, u + 0.07, z0 + 4, z1 - 8, 0xffffff);
        slab(pen, f, u + 0.07, u + 0.11, z0 + 6, z1 - 10, 0x4f6a80);
      }
    }
    pen.box(1.0, 1.0, w - 1.0, y1 - 0.6, z1, 12, { top: 0xc4ccd5 });
    for (const u of [1.0, 2.4, 3.6, w - 1.0]) pen.line(pen.p(u, y1 - 0.25, z1), pen.p(u, y1 - 0.25, z1 + 6), 0x5b636e, 1.4);
    pen.box(0.8, y1 - 0.3, w - 0.8, y1 - 0.2, z1 + 6, 30, { top: 0xffffff, left: 0xffffff, right: 0xd9dde1 });
    lettering(pen, onY(y1 - 0.2), 1.0, w - 1.0, z1 + 12, z1 + 30, 0xe5302c, 21);
  }, 1.1);
}

/** Government office tower (Balai Kota Blok G / Thamrin offices): sun-shaded floors, glass crown, flag. */
function govTower(key: string, h: number, body: number, glass: number): AssetSpec {
  const [w, d] = [4, 4];
  return bld(key, w, d, h + 40, (pen) => {
    shadow(pen, w, d);
    const pd = 3.6;
    const pod = 34;
    pen.quad(0, pd, w, d, 0xd9dde3);
    pen.box(0, 0, w, pd, 0, pod, { top: 0xd3d8dd, left: 0xe9ecef, right: 0xc4ccd5 });
    const pf = onY(pd);
    const ps = onX(w);
    slab(pen, pf, 0, w, 0, 3, 0x8a8f96);
    slab(pen, ps, 0, pd, 0, 3, 0x8a8f96);
    curtain(pen, pf, 0.3, w - 0.3, 4, 24, 0x6fb0d8, 0xe8ecef, { floor: 21, mull: 0.42 });
    curtain(pen, ps, 0.3, pd - 0.3, 4, 24, 0x5a9cc4, 0xe8ecef, { floor: 21, mull: 0.42 });
    door(pen, pf, w / 2 - 0.3, w / 2 + 0.3, 4, 20, 0x9fd0e8, true);
    slab(pen, pf, 0.2, w - 0.2, 27, 31, 0xf4f6f8);
    slab(pen, ps, 0.2, pd - 0.2, 27, 31, 0xf4f6f8);
    lettering(pen, pf, 1.2, w - 1.2, 27.8, 30.2, 0x2f5f8f, key.length);
    pen.box(1.2, pd, w - 1.2, d - 0.03, 22, 2.5, { top: 0xf4f6f8, left: 0xe8ecef, right: 0xc4ccd5 });
    for (const px of [1.25, w - 1.33]) pen.box(px, d - 0.14, px + 0.08, d - 0.06, 0, 22, { top: 0xf4f6f8 });
    const [x0, y0, x1, y1] = [0.3, 0.3, w - 0.3, pd - 0.3];
    const top = h - 30;
    pen.box(x0, y0, x1, y1, pod, top - pod, { top: shade(body, 1.06), left: body, right: shade(body, 0.8) });
    for (const f of [onY(y1), onX(x1)]) {
      const a = (f.left ? x0 : y0) + 0.22;
      const b = (f.left ? x1 : y1) - 0.22;
      for (let z = pod + 4; z + 13 <= top - 2; z += 14) {
        slab(pen, f, a, b, z, z + 9, glass);
        slab(pen, f, a, b, z + 5, z + 7.5, shade(glass, 1.15), 0.6);
        slab(pen, f, a, b, z + 7.5, z + 9, 0x000000, 0.18);
        slab(pen, f, a - 0.04, b + 0.04, z + 9, z + 12, shade(body, 1.12));
      }
      for (let u = a + 0.45; u < b - 0.2; u += 0.62) slab(pen, f, u, u + 0.06, pod + 4, top - 2, shade(body, 1.08));
    }
    // crown: recessed glass top floor under a white frame, city emblem and flag
    pen.box(x0 + 0.2, y0 + 0.2, x1 - 0.2, y1 - 0.2, top, 16, { top: 0xc4ccd5, left: shade(glass, 1.1), right: shade(glass, 0.85) });
    for (const [px, py] of [[x0, y1 - 0.18], [x1 - 0.18, y0], [x1 - 0.18, y1 - 0.18]] as const) pen.box(px, py, px + 0.18, py + 0.18, top, 16, { top: body, left: body, right: shade(body, 0.8) });
    pen.box(x0, y0, x1, y1, top + 16, 6, { top: shade(body, 1.1), left: shade(body, 1.12), right: shade(body, 0.85) });
    faceDisc(pen, onY(y1 + 0.01), (x0 + x1) / 2, top + 19, 0.09, 0xd4a854);
    const fl = pen.p((x0 + x1) / 2, (y0 + y1) / 2, top + 22);
    flagOn(pen.g, fl.x, fl.y, 28);
  }, 1.2);
}

// =================================================================== EXPORTS

export const GAMBIR_ART: readonly AssetSpec[] = [
  monas(),
  istiqlal(),
  katedral(),
  immanuel(),
  arjuna(),
  irianBarat,
  gambirStation(),
  viaduct("rel_layang", 4, "none"),
  viaduct("rel_layang_krl", 10, "krl"),
  viaduct("rel_layang_argo", 10, "argo"),
  trainGround("krl_diam", 10),
  balaiKota(),
  pancasila(),
  sarinah(),
  // ~42 m and ~50 m at their scale of 5 (px × 5 / 39.2 m)
  govTower("bld_balaikota_g", 340, 0xe8ecef, 0x5f93b8),
  govTower("bld_kantor_thamrin", 400, 0xd6e2ea, 0x4f86b0),
];
