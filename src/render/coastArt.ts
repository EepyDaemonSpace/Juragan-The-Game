/**
 * Coast art: remade Kota Tua (old Batavia) landmarks, harbour boats and the
 * Ancol / Dufan seafront. Every key, footprint and canvas anchor matches the
 * asset it replaces (jakarta.ts, landmarks.ts, kit.ts, life.ts, vehicles.ts);
 * `COAST_ART` is registered after those arrays so these drawings win.
 *
 * Conventions follow the rest of the kit: `bld` buildings have their back
 * corner at the origin with visible faces at gy = d (left) and gx = w
 * (right); `prop` things are anchored at their ground centre. Everything is
 * drawn back to front and stays inside its footprint (only a ground shadow
 * touches the footprint edge).
 */

import type Phaser from "phaser";
import type { AssetSpec } from "./assets";
import { puffyDome } from "./chibi";
import { mix, shade, type BoxColors, type Pen, type ScreenPt } from "./iso";
import { bld, prop } from "./kit";
import { door, fp, lettering, onX, onY, slab, tone, type Face } from "./bldparts";

type G = Phaser.GameObjects.Graphics;
type Pt2 = readonly [number, number];

/** Screen x-radius of a one-tile iso circle (its y-radius is half). */
const ISO_R = 45.25;
/** Screen pixels per tile along a grid axis. */
const TILE_PX = Math.hypot(32, 16);

const WHITE: BoxColors = { top: 0xf7f4ee, left: 0xf3efe4, right: 0xd8d2c4 };
const CREAM: BoxColors = { top: 0xf6f0e2, left: 0xf2eadb, right: 0xd6cbb4 };
const STONE: BoxColors = { top: 0xd9d4c8, left: 0xcfc8b8, right: 0xb3ab9a };
const ROOF_RED = 0xc2562e;
const GOLD = 0xf0c04a;
const INK = 0x3a2a33;

// ================================================================== helpers

function pick<T>(arr: readonly T[], i: number, fb: T): T {
  return arr[((i % arr.length) + arr.length) % arr.length] ?? fb;
}

function ground(pen: Pen, w: number, d: number, alpha = 0.14): void {
  pen.quad(0.05, 0.05, w, d, 0x000000, 0, alpha);
}

/** Polygon on a building face from (u along the face, z) pairs. */
function facePoly(pen: Pen, f: Face, pts: readonly Pt2[], c: number, alpha = 1): void {
  pen.poly(pts.map(([u, z]) => fp(pen, f, u, z)), tone(f, c), alpha);
}

/** Round-headed opening outline in (u, z). */
function archUZ(a: number, b: number, z0: number, z1: number, n = 8): Pt2[] {
  const r = (b - a) / 2;
  const rz = Math.min(r * 30, (z1 - z0) * 0.6);
  const out: Pt2[] = [[a, z0], [b, z0]];
  for (let k = 0; k <= n; k++) {
    const ang = (k / n) * Math.PI;
    out.push([(a + b) / 2 + Math.cos(ang) * r, z1 - rz + Math.sin(ang) * rz]);
  }
  return out;
}

interface WinStyle {
  shutter?: number;
  frame?: number;
  glass?: number;
  arch?: boolean;
  bars?: boolean;
}

/** Tall colonial sash window: frame, sill, glazing bars and optional louvred shutters folded open. */
function colWin(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, s: WinStyle = {}): void {
  const frame = s.frame ?? 0xfbf8f0;
  const glass = s.glass ?? 0x5f8fb8;
  const w = b - a;
  if (s.shutter !== undefined) {
    const sw = w * 0.46;
    const sc = s.shutter;
    for (const [u0, u1] of [[a - sw - 0.03, a - 0.03], [b + 0.03, b + sw + 0.03]] as const) {
      slab(pen, f, u0, u1, z0, z1, sc);
      for (let z = z0 + 2.5; z < z1 - 1; z += 3) pen.line(fp(pen, f, u0 + 0.02, z), fp(pen, f, u1 - 0.02, z), tone(f, shade(sc, 0.68)), 0.8, 0.8);
    }
  }
  slab(pen, f, a - 0.06, b + 0.06, z0 - 3, z0 - 1, 0xd9d2c2);
  if (s.arch) {
    facePoly(pen, f, archUZ(a - 0.04, b + 0.04, z0 - 1.2, z1 + 1.5), frame);
    facePoly(pen, f, archUZ(a, b, z0, z1), glass);
  } else {
    slab(pen, f, a - 0.04, b + 0.04, z0 - 1.2, z1 + 1.5, frame);
    if (f.left) pen.leftPanel(f.at, a, b, z0, z1, glass);
    else pen.rightPanel(f.at, a, b, z0, z1, shade(glass, 0.86));
  }
  if (s.bars === false) return;
  const m = (a + b) / 2;
  slab(pen, f, m - 0.012, m + 0.012, z0, z1 - (s.arch ? 2 : 0), frame);
  const h = z1 - z0;
  for (const t of [0.36, 0.66]) slab(pen, f, a, b, z0 + h * t - 0.5, z0 + h * t + 0.5, frame);
}

interface LatheOpts {
  seg?: number;
  stripes?: readonly number[];
  bands?: readonly number[];
  cap?: number;
}

/**
 * Solid of revolution in screen space: `prof` lists (radius px, height px)
 * from the bottom up around an axis whose base is at (x, y). Bands are drawn
 * bottom-up, back half before front half, shaded by facing (light from the
 * upper left). A base silhouette goes down first so seams never show ink.
 */
function lathe(g: G, x: number, y: number, prof: readonly Pt2[], color: number, o: LatheOpts = {}): void {
  const S = o.seg ?? 8;
  const pt = (r: number, h: number, th: number) => ({ x: x + Math.cos(th) * r, y: y - h + Math.sin(th) * r * 0.5 });
  for (let i = 0; i < prof.length - 1; i++) {
    const p0 = prof[i];
    const p1 = prof[i + 1];
    if (!p0 || !p1) continue;
    const [r0, h0] = p0;
    const [r1, h1] = p1;
    const bandC = o.bands ? pick(o.bands, i, color) : color;
    g.fillStyle(shade(bandC, 0.86), 1);
    g.fillEllipse(x, y - h0, r0 * 2, r0);
    g.fillEllipse(x, y - h1, Math.max(0.5, r1 * 2), Math.max(0.25, r1));
    g.fillPoints([{ x: x - r0, y: y - h0 }, { x: x - r1, y: y - h1 }, { x: x + r1, y: y - h1 }, { x: x + r0, y: y - h0 }], true);
    const dr = r0 - r1;
    const dh = Math.abs(h1 - h0);
    const up = dr > 0 ? dr / (dr + dh + 0.001) : 0;
    for (const half of [1, 0]) {
      for (let j = 0; j < S; j++) {
        const ta = Math.PI * (half + j / S);
        const tb = Math.PI * (half + (j + 1) / S);
        const mid = (ta + tb) / 2;
        const base = o.stripes ? pick(o.stripes, half * S + j, bandC) : bandC;
        const side = 0.72 + (0.34 * (1 - Math.cos(mid))) / 2;
        g.fillStyle(shade(base, side + (1.12 - side) * up * 0.8), 1);
        g.fillPoints([pt(r0, h0, ta), pt(r0, h0, tb), pt(r1, h1, tb), pt(r1, h1, ta)], true);
      }
    }
  }
  const last = prof[prof.length - 1];
  if (last && last[0] > 0.6) {
    g.fillStyle(shade(o.cap ?? color, 1.12), 1);
    g.fillEllipse(x, y - last[1], last[0] * 2, last[0]);
  }
}

/** Upright cylinder at a grid point, radius in tiles, height in px. */
function cyl(pen: Pen, gx: number, gy: number, z: number, rT: number, h: number, color: number, o: LatheOpts = {}): void {
  const c = pen.p(gx, gy, z);
  const r = rT * ISO_R;
  lathe(pen.g, c.x, c.y, [[r, 0], [r, h]], color, o);
}

/** Dome profile (radius px, height px); `point` > 0 makes it pointed. */
function domeProf(r: number, h: number, n = 8, point = 0): Pt2[] {
  const out: Pt2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2);
    out.push([r * Math.pow(Math.cos(a), 1 + point), h * Math.sin(a)]);
  }
  return out;
}

/** Gold finial: rod with a ball (and optional crescent). */
function finial(g: G, x: number, y: number, h: number, crescent = false): void {
  g.lineStyle(1.6, shade(GOLD, 0.8), 1);
  g.lineBetween(x, y, x, y - h);
  g.fillStyle(GOLD, 1);
  g.fillCircle(x, y - h * 0.35, 2.6);
  g.fillCircle(x, y - h * 0.62, 1.8);
  if (crescent) {
    g.fillCircle(x, y - h - 3, 4);
    g.fillStyle(0xbfe6f0, 1);
    g.fillCircle(x + 1.8, y - h - 4, 3.4);
  } else {
    g.fillCircle(x, y - h, 2.2);
  }
}

/** Red-and-white Indonesian flag on a pole top. */
function flag(g: G, x: number, y: number, len = 12): void {
  g.fillStyle(0xe5302c, 1);
  g.fillRect(x + 1, y, len, 4);
  g.fillStyle(0xffffff, 1);
  g.fillRect(x + 1, y + 4, len, 4);
}

// ================================================================== KOTA TUA

/** Museum Fatahillah (the old Stadhuis): long white two-storey hall, green shutters, red hip roof, octagonal cupola. */
function fatahillah(): AssetSpec {
  const [w, d] = [14, 4.5];
  return bld("lm_fatahillah", w, d, 150, (pen) => {
    const g = pen.g;
    ground(pen, w, d);
    const fy = d - 0.55;
    const fx = w - 0.3;
    const m = w / 2;
    pen.box(0.1, 0.1, w - 0.1, d - 0.1, 0, 4, STONE);
    pen.box(0.3, 0.25, fx, fy, 4, 54, WHITE);
    const F = onY(fy);
    const R = onX(fx);
    for (const [f, a, b] of [[F, 0.3, fx], [R, 0.25, fy]] as const) {
      slab(pen, f, a, b, 4, 8, 0xe2dccd);
      slab(pen, f, a, b, 29, 31.5, 0xe9e3d6);
      slab(pen, f, a, b, 55, 58, 0xefe9dc);
    }
    const shut: WinStyle = { shutter: 0x2f6b4a, frame: 0xf4f6ee, glass: 0x5b8fb4 };
    for (let a = 0.75; a < fx - 0.5; a += 0.86) {
      if (a + 0.6 > m - 1.8 && a - 0.25 < m + 1.8) continue;
      colWin(pen, F, a, a + 0.34, 11, 26, shut);
      colWin(pen, F, a, a + 0.34, 35, 51, shut);
    }
    for (let a = 0.7; a < fy - 0.45; a += 0.95) {
      colWin(pen, R, a, a + 0.34, 11, 26, shut);
      colWin(pen, R, a, a + 0.34, 35, 51, shut);
    }
    // projecting central bay: arched door, balcony, three windows above
    pen.box(m - 1.8, fy - 0.6, m + 1.8, d - 0.15, 4, 56, WHITE);
    const C = onY(d - 0.15);
    slab(pen, C, m - 1.8, m + 1.8, 4, 8, 0xe2dccd);
    slab(pen, C, m - 1.8, m + 1.8, 55, 58, 0xefe9dc);
    for (const u of [m - 1.8, m + 1.62]) slab(pen, C, u, u + 0.18, 8, 55, 0xffffff);
    facePoly(pen, C, archUZ(m - 0.52, m + 0.52, 6, 29), 0xe2dccd);
    facePoly(pen, C, archUZ(m - 0.42, m + 0.42, 8, 27), 0x6b4a30);
    slab(pen, C, m - 0.014, m + 0.014, 8, 26, 0x4a3020);
    for (const u of [m - 0.3, m + 0.1]) slab(pen, C, u, u + 0.2, 11, 19, 0x7d5638);
    colWin(pen, C, m - 1.45, m - 1.11, 11, 26, shut);
    colWin(pen, C, m + 1.11, m + 1.45, 11, 26, shut);
    pen.box(m - 1.1, d - 0.55, m + 1.1, d - 0.02, 30, 2.5, { top: 0xeee8dc });
    for (const [a, b] of [[m - 1.45, m - 1.11], [m - 0.2, m + 0.2], [m + 1.11, m + 1.45]] as const) colWin(pen, C, a, b, 35, 52, shut);
    const B = onY(d - 0.04);
    for (let u = m - 1.05; u <= m + 1.06; u += 0.12) pen.line(fp(pen, B, u, 32.5), fp(pen, B, u, 39), 0x2d2a3e, 1, 0.9);
    pen.line(fp(pen, B, m - 1.08, 39.5), fp(pen, B, m + 1.08, 39.5), 0x2d2a3e, 1.6);
    // roofs
    pen.hipRoof(0.15, 0.1, w - 0.15, fy + 0.25, 58, 26, ROOF_RED);
    pen.hipRoof(m - 1.95, fy - 0.3, m + 1.95, d - 0.02, 58, 14, ROOF_RED);
    // cupola: square base, cornice, octagonal lantern, copper dome, finial
    const cy = 2.15;
    pen.box(m - 0.75, cy - 0.75, m + 0.75, cy + 0.75, 74, 26, WHITE);
    colWin(pen, onY(cy + 0.75), m - 0.2, m + 0.2, 84, 96, { arch: true, glass: 0x3e5a70, bars: false });
    colWin(pen, onX(m + 0.75), cy - 0.2, cy + 0.2, 84, 96, { arch: true, glass: 0x3e5a70, bars: false });
    pen.box(m - 0.88, cy - 0.88, m + 0.88, cy + 0.88, 100, 3, { top: 0xefe9dc });
    cyl(pen, m, cy, 103, 0.56, 18, 0xfaf7f0, { seg: 4 });
    for (const ang of [0.35, 0.95, 1.55, 2.15, 2.75]) {
      const q = pen.p(m + Math.cos(ang) * 0.5, cy + Math.sin(ang) * 0.5, 106);
      const ex = Math.cos(ang - Math.PI / 4);
      g.fillStyle(ex > 0.2 ? 0x2c3e48 : 0x3e5a70, 1);
      g.fillRoundedRect(q.x - 2.2, q.y - 11, 4.4, 11, 2.2);
    }
    cyl(pen, m, cy, 121, 0.64, 3, 0xefe9dc, { seg: 4 });
    const top = pen.p(m, cy, 124);
    lathe(g, top.x, top.y, domeProf(0.55 * ISO_R, 22, 7, 0.4), 0xb8562c);
    finial(g, top.x, top.y - 22, 14);
    g.lineStyle(1.2, INK, 1);
    g.lineBetween(top.x - 5, top.y - 34, top.x + 6, top.y - 34);
    g.fillStyle(INK, 1);
    g.fillTriangle(top.x + 6, top.y - 36, top.x + 6, top.y - 32, top.x + 10, top.y - 34);
  }, 1.1);
}

/** Museum Wayang: cream Dutch house with a curved neck gable on the front and a stepped gable on the west end. */
function museumWayang(): AssetSpec {
  const [w, d] = [7, 4];
  return bld("lm_museum_wayang", w, d, 150, (pen) => {
    ground(pen, w, d);
    const wall: BoxColors = { top: 0xf6f2e8, left: 0xf3eee2, right: 0xd8cfbc };
    const fy = d - 0.4;
    const fx = w - 0.3;
    pen.box(0.1, 0.1, w - 0.1, d - 0.1, 0, 4, STONE);
    pen.box(0.2, 0.25, fx, fy, 4, 48, wall);
    const F = onY(fy);
    const R = onX(fx);
    for (const [f, a, b] of [[F, 0.2, fx], [R, 0.25, fy]] as const) {
      slab(pen, f, a, b, 4, 8, 0xd8cfbc);
      slab(pen, f, a, b, 28, 30, 0xe8e0cf);
    }
    const shut: WinStyle = { shutter: 0x355a44, glass: 0x56809f };
    const m = w / 2;
    for (const a of [0.55, 1.45, 2.3, m + 0.85, m + 1.75, w - 1.15]) {
      colWin(pen, F, a, a + 0.32, 10, 25, { ...shut, arch: true });
      colWin(pen, F, a, a + 0.32, 33, 47, shut);
    }
    for (const a of [0.7, 1.65, 2.6]) {
      colWin(pen, R, a, a + 0.32, 10, 25, { ...shut, arch: true });
      colWin(pen, R, a, a + 0.32, 33, 47, shut);
    }
    // main roof, then the stepped gable standing proud of its west end
    pen.gableRoof(0.1, 0.15, fx, fy + 0.15, 52, 24, 0x9a3f28, 0xf3eee2);
    const sg: Pt2[] = [];
    const [ga, gb] = [0.25, fy];
    const gm = (ga + gb) / 2;
    for (let k = 0; k < 4; k++) sg.push([ga + k * 0.33, 52 + k * 12], [ga + k * 0.33, 64 + k * 12]);
    sg.push([gm - 0.3, 100], [gm, 108], [gm + 0.3, 100]);
    for (let k = 3; k >= 0; k--) sg.push([gb - k * 0.33, 64 + k * 12], [gb - k * 0.33, 52 + k * 12]);
    const RG = onX(fx + 0.02);
    facePoly(pen, RG, sg, 0xf1ebde);
    for (let k = 0; k < 4; k++) {
      for (const u of [ga + k * 0.33, gb - k * 0.33 - 0.33]) slab(pen, RG, u, u + 0.33, 62 + k * 12, 64 + k * 12, 0xc9bfa8);
    }
    colWin(pen, RG, gm - 0.42, gm - 0.12, 60, 76, { arch: true, glass: 0x3e5a70, bars: false });
    colWin(pen, RG, gm + 0.12, gm + 0.42, 60, 76, { arch: true, glass: 0x3e5a70, bars: false });
    const ocu = fp(pen, RG, gm, 90);
    pen.g.fillStyle(0x3e5a70, 1);
    pen.g.fillEllipse(ocu.x, ocu.y, 9, 11);
    // the front neck gable with scrolled shoulders
    const [a, b] = [m - 1.3, m + 1.3];
    const ng: Pt2[] = [[a, 50], [b, 50]];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      ng.push([b - 0.6 * Math.sin((t * Math.PI) / 2), 50 + 22 * (1 - Math.cos((t * Math.PI) / 2))]);
    }
    ng.push([b - 0.6, 92]);
    for (let k = 0; k <= 8; k++) {
      const ang = (k / 8) * Math.PI;
      ng.push([m + Math.cos(ang) * 0.7, 92 + Math.sin(ang) * 14]);
    }
    ng.push([a + 0.6, 92]);
    for (let k = 6; k >= 0; k--) {
      const t = k / 6;
      ng.push([a + 0.6 * Math.sin((t * Math.PI) / 2), 50 + 22 * (1 - Math.cos((t * Math.PI) / 2))]);
    }
    const FG = onY(fy + 0.02);
    facePoly(pen, FG, ng, 0xf8f4ea);
    pen.outline(ng.map(([u, z]) => fp(pen, FG, u, z)), 0xc9bfa8, 1.4, 1);
    slab(pen, FG, a + 0.2, b - 0.2, 53, 60, 0x355a44);
    lettering(pen, FG, a + 0.35, b - 0.35, 55, 58, 0xf0d27a, 11);
    colWin(pen, FG, m - 0.45, m - 0.13, 64, 82, { arch: true, glass: 0x56809f });
    colWin(pen, FG, m + 0.13, m + 0.45, 64, 82, { arch: true, glass: 0x56809f });
    const o2 = fp(pen, FG, m, 96);
    pen.g.fillStyle(0xf0c04a, 1);
    pen.g.fillCircle(o2.x, o2.y, 4);
    // entrance under the gable
    facePoly(pen, F, archUZ(m - 0.5, m + 0.5, 4, 26), 0xd8cfbc);
    door(pen, F, m - 0.38, m + 0.38, 4, 20, 0x5a3b28, true);
  }, 1.2);
}

/** Museum Seni Rupa dan Keramik: white neoclassical court house with an eight-column portico and pediment facing +gx. */
function seniRupa(): AssetSpec {
  const [w, d] = [6, 10];
  return bld("lm_seni_rupa", w, d, 120, (pen) => {
    ground(pen, w, d);
    const fx = w - 1.6;
    const fy = d - 0.3;
    pen.box(0.1, 0.1, w - 0.1, d - 0.1, 0, 5, STONE);
    pen.box(0.25, 0.25, fx, fy, 5, 46, WHITE);
    const F = onY(fy);
    const R = onX(fx);
    for (const [f, a, b] of [[F, 0.25, fx], [R, 0.25, fy]] as const) {
      slab(pen, f, a, b, 5, 9, 0xe2dccd);
      slab(pen, f, a, b, 29, 31, 0xece6d9);
      slab(pen, f, a, b, 48, 51, 0xeee8dc);
    }
    const shut: WinStyle = { shutter: 0x4f7a6a, glass: 0x5f8fb8 };
    for (let a = 0.6; a + 0.36 < fx - 0.3; a += 0.95) {
      colWin(pen, F, a, a + 0.34, 12, 27, shut);
      colWin(pen, F, a, a + 0.34, 34, 46, shut);
    }
    for (const a of [0.55, d - 1.0]) {
      colWin(pen, R, a, a + 0.3, 12, 27, shut);
      colWin(pen, R, a, a + 0.3, 34, 46, shut);
    }
    // tall doors behind the colonnade
    for (let i = 0; i < 4; i++) {
      const u = 2.2 + i * 1.6;
      facePoly(pen, R, archUZ(u, u + 0.5, 9, 36), 0x6b4a30);
      slab(pen, R, u + 0.24, u + 0.26, 9, 33, 0x4a3020);
    }
    pen.hipRoof(0.15, 0.15, fx + 0.1, fy + 0.1, 51, 18, 0x8f3d28);
    // stylobate and steps
    pen.box(fx - 0.05, 1.5, w - 0.5, d - 1.5, 0, 8, { top: 0xeee9df });
    pen.box(w - 0.5, 1.5, w - 0.3, d - 1.5, 0, 5.5, { top: 0xe8e2d6 });
    pen.box(w - 0.3, 1.5, w - 0.1, d - 1.5, 0, 3, { top: 0xe2dccf });
    for (let i = 0; i < 8; i++) {
      const y = 1.75 + ((d - 3.5) * (i + 0.5)) / 8;
      pen.box(w - 1.04, y - 0.18, w - 0.66, y + 0.18, 8, 2.5, { top: 0xf2eee6 });
      cyl(pen, w - 0.85, y, 10, 0.13, 36, 0xfbf9f4, { seg: 5 });
      pen.box(w - 1.03, y - 0.18, w - 0.67, y + 0.18, 46, 2.5, { top: 0xf6f2ea });
    }
    // entablature, low roof and the pediment
    pen.box(fx - 0.05, 1.5, w - 0.6, d - 1.5, 48, 8, { top: 0xf4f0e6, left: 0xf3efe4, right: 0xe0dacb });
    const [xa, xb, z0, z1] = [fx - 0.05, w - 0.6, 56, 78];
    pen.poly([pen.p(xa, 1.5, z0), pen.p(xb, 1.5, z0), pen.p(xb, d / 2, z1), pen.p(xa, d / 2, z1)], shade(0x8f3d28, 1.1));
    pen.poly([pen.p(xa, d - 1.5, z0), pen.p(xb, d - 1.5, z0), pen.p(xb, d / 2, z1), pen.p(xa, d / 2, z1)], shade(0x8f3d28, 0.88));
    const P = onX(xb);
    facePoly(pen, P, [[1.5, z0], [d - 1.5, z0], [d / 2, z1]], 0xf8f5ee);
    facePoly(pen, P, [[2.0, z0 + 2], [d - 2.0, z0 + 2], [d / 2, z1 - 4]], 0xe6e0d3);
    const em = fp(pen, P, d / 2, z0 + 7);
    pen.g.fillStyle(0xd8cfbc, 1);
    pen.g.fillEllipse(em.x, em.y, 12, 9);
    pen.line(fp(pen, P, 1.45, z0), fp(pen, P, d / 2, z1 + 1), 0xd2cbbb, 2.2);
    pen.line(fp(pen, P, d - 1.45, z0), fp(pen, P, d / 2, z1 + 1), 0xd2cbbb, 2.2);
    lettering(pen, onX(xb + 0.01), 2.4, d - 2.4, 50, 53.5, 0x8a8170, 5);
  }, 1.2);
}

/** Café Batavia: two-storey white colonial corner house, green louvred shutters, red hip roof, parasol terrace. */
function cafeBatavia(): AssetSpec {
  const [w, d] = [6, 5];
  return bld("lm_cafe_batavia", w, d, 110, (pen) => {
    const g = pen.g;
    ground(pen, w, d);
    pen.quad(0.15, d - 1.15, w - 0.15, d - 0.1, 0xd8cfbf);
    for (let u = 0.4; u < w - 0.2; u += 0.5) pen.line(pen.p(u, d - 1.15, 0), pen.p(u, d - 0.1, 0), 0xc4b9a6, 0.8, 0.6);
    const fy = d - 1.15;
    const fx = w - 0.3;
    pen.box(0.25, 0.25, fx, fy, 0, 52, WHITE);
    const F = onY(fy);
    const R = onX(fx);
    for (const [f, a, b] of [[F, 0.25, fx], [R, 0.25, fy]] as const) {
      slab(pen, f, a, b, 0, 4, 0xd8d2c4);
      slab(pen, f, a, b, 26, 28.5, 0xeee8dc);
    }
    const shut: WinStyle = { shutter: 0x2d5a40, glass: 0x4f7c9c };
    for (let a = 0.6; a + 0.36 < fx - 0.25; a += 0.9) {
      if (Math.abs(a + 0.17 - w / 2) < 0.4) continue;
      colWin(pen, F, a, a + 0.34, 6, 23, shut);
      colWin(pen, F, a, a + 0.34, 32, 48, shut);
    }
    for (let a = 0.6; a + 0.36 < fy - 0.2; a += 0.9) {
      colWin(pen, R, a, a + 0.34, 6, 23, shut);
      colWin(pen, R, a, a + 0.34, 32, 48, shut);
    }
    door(pen, F, w / 2 - 0.32, w / 2 + 0.32, 0, 20, 0x2d5a40, true);
    colWin(pen, F, w / 2 - 0.17, w / 2 + 0.17, 32, 48, shut);
    slab(pen, F, w / 2 - 1.2, w / 2 + 1.2, 21, 26, 0x23402f);
    lettering(pen, F, w / 2 - 1.05, w / 2 + 1.05, 22.5, 24.5, 0xf0d27a, 21);
    pen.hipRoof(0.1, 0.1, w - 0.15, fy + 0.15, 54, 20, ROOF_RED);
    // terrace: tables under cream-and-green parasols, wall lanterns
    for (const x of [1.3, w - 1.6]) {
      const p0 = pen.p(x, d - 0.6, 0);
      g.fillStyle(0x000000, 0.12);
      g.fillEllipse(p0.x, p0.y, 40, 14);
      g.fillStyle(0xffffff, 1);
      g.fillEllipse(p0.x, p0.y - 10, 18, 7);
      g.fillStyle(0x6b4a30, 1);
      g.fillRect(p0.x - 1, p0.y - 10, 2, 10);
      for (const dx of [-11, 11]) {
        g.fillStyle(0x2d5a40, 1);
        g.fillRoundedRect(p0.x + dx - 3, p0.y - 10, 6, 9, 2);
      }
      g.fillStyle(0xd9dde3, 1);
      g.fillRect(p0.x - 0.8, p0.y - 34, 1.6, 26);
      puffyDome(g, p0.x, p0.y - 32, 22, 9, 10, 0xf6efe0, [0xffffff, 0x2d5a40]);
    }
    for (const u of [w / 2 - 0.55, w / 2 + 0.55]) {
      const q = fp(pen, F, u, 23);
      g.fillStyle(INK, 1);
      g.fillRect(q.x - 2.5, q.y - 8, 5, 8);
      g.fillStyle(0xffe9a8, 1);
      g.fillRect(q.x - 1.5, q.y - 7, 3, 5);
    }
  }, 1.2);
}

/** Kantor Pos Fatahillah: white art-deco post office, pilastered wings, tall stepped central bay with an arched window. */
function kantorPos(): AssetSpec {
  const [w, d] = [8, 4];
  return bld("lm_pos_kota", w, d, 110, (pen) => {
    const g = pen.g;
    ground(pen, w, d);
    const fy = d - 0.35;
    const fx = w - 0.25;
    const m = w / 2;
    pen.box(0.1, 0.1, w - 0.1, d - 0.1, 0, 4, STONE);
    pen.box(0.2, 0.25, fx, fy, 4, 44, CREAM);
    const F = onY(fy);
    const R = onX(fx);
    const glass = 0x6a9cc0;
    for (const [f, a, b] of [[F, 0.2, fx], [R, 0.25, fy]] as const) {
      slab(pen, f, a, b, 4, 8, 0xd8cfbc);
      slab(pen, f, a, b, 25, 27, 0xece4d2);
      for (let u = a + 0.05; u < b - 0.1; u += 0.9) {
        slab(pen, f, u, u + 0.14, 8, 46, 0xfdfaf2);
        const wa = u + 0.3;
        if (f.left && wa + 0.4 > m - 1.4 && wa < m + 1.4) continue;
        if (wa + 0.4 > b - 0.05) continue;
        colWin(pen, f, wa, wa + 0.38, 11, 23, { glass });
        colWin(pen, f, wa, wa + 0.38, 30, 42, { glass });
      }
    }
    pen.box(0.15, 0.2, w - 0.2, fy + 0.05, 48, 5, { top: 0xefe8d8 });
    // central bay
    pen.box(m - 1.3, 0.25, m + 1.3, d - 0.12, 4, 58, CREAM);
    const C = onY(d - 0.12);
    for (const u of [m - 1.3, m + 1.1]) slab(pen, C, u, u + 0.2, 4, 62, 0xfdfaf2);
    facePoly(pen, C, archUZ(m - 0.82, m + 0.82, 6, 46), 0xfdfaf2);
    facePoly(pen, C, archUZ(m - 0.7, m + 0.7, 18, 44), glass);
    for (let u = m - 0.47; u < m + 0.6; u += 0.35) slab(pen, C, u - 0.012, u + 0.012, 18, 40, 0xffffff);
    for (const z of [26, 34]) slab(pen, C, m - 0.7, m + 0.7, z - 0.5, z + 0.5, 0xffffff);
    slab(pen, C, m - 0.6, m + 0.6, 6, 17, 0x4a3a2c);
    slab(pen, C, m - 0.012, m + 0.012, 6, 17, 0x2d2420);
    pen.box(m - 0.75, d - 0.4, m + 0.75, d - 0.02, 17, 2, { top: 0xf07a22 });
    slab(pen, C, m - 1.05, m + 1.05, 48, 55, 0xf07a22);
    lettering(pen, C, m - 0.9, m + 0.9, 50, 53, 0xffffff, 3);
    pen.box(m - 1.35, 0.2, m + 1.35, d - 0.08, 62, 4, { top: 0xefe8d8 });
    pen.box(m - 0.95, 0.55, m + 0.95, d - 0.45, 66, 7, CREAM);
    const clk = fp(pen, onY(d - 0.45), m, 70);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(clk.x, clk.y, 5.5);
    g.lineStyle(1.2, INK, 1);
    g.strokeCircle(clk.x, clk.y, 5.5);
    g.lineBetween(clk.x, clk.y, clk.x, clk.y - 4);
    g.lineBetween(clk.x, clk.y, clk.x + 3, clk.y);
    pen.box(m - 0.55, 0.95, m + 0.55, d - 0.85, 73, 6, { top: 0xefe8d8 });
    const pole = pen.p(m, d / 2, 79);
    g.fillStyle(0xd9dde3, 1);
    g.fillRect(pole.x - 1, pole.y - 30, 2, 30);
    flag(g, pole.x, pole.y - 30);
  }, 1.2);
}

/** Toko Merah: long two-storey Dutch merchant house in dark red brick, steep hip roof (façade along +gx). */
function tokoMerah(): AssetSpec {
  const [w, d] = [4, 10];
  return bld("lm_toko_merah", w, d, 110, (pen) => {
    const g = pen.g;
    ground(pen, w, d);
    const fx = w - 0.3;
    const fy = d - 0.25;
    const brick: BoxColors = { top: 0xa83e2c, left: 0xa53d2b, right: 0x8a3224 };
    pen.box(0.1, 0.1, w - 0.1, d - 0.1, 0, 4, STONE);
    pen.box(0.2, 0.2, fx, fy, 4, 54, brick);
    const F = onY(fy);
    const R = onX(fx);
    for (const [f, a, b] of [[F, 0.2, fx], [R, 0.2, fy]] as const) {
      for (let z = 9; z < 54; z += 4) pen.line(fp(pen, f, a + 0.03, z), fp(pen, f, b - 0.03, z), tone(f, 0x7e2a1c), 0.7, 0.45);
      slab(pen, f, a, b, 4, 7, 0x6e2a1e);
      slab(pen, f, a, b, 30, 32, 0x8e3424);
      slab(pen, f, a, b, 54, 57, 0xefe6d6);
    }
    const st: WinStyle = { frame: 0xf2e8d6, glass: 0x4f7396 };
    for (let a = 0.55; a + 0.4 < fy - 0.25; a += 0.92) {
      if (Math.abs(a + 0.2 - d / 2) < 0.5) continue;
      colWin(pen, R, a, a + 0.4, 10, 27, st);
      colWin(pen, R, a, a + 0.4, 35, 51, st);
    }
    for (const a of [0.55, 1.6, 2.65]) {
      colWin(pen, F, a, a + 0.4, 10, 27, st);
      colWin(pen, F, a, a + 0.4, 35, 51, st);
    }
    colWin(pen, R, d / 2 - 0.2, d / 2 + 0.2, 35, 51, st);
    facePoly(pen, R, archUZ(d / 2 - 0.5, d / 2 + 0.5, 4, 29), 0xf2e8d6);
    door(pen, R, d / 2 - 0.38, d / 2 + 0.38, 4, 20, 0x3e2a20, true);
    facePoly(pen, R, [[d / 2 - 0.38, 21], [d / 2 + 0.38, 21], [d / 2 + 0.38, 24], [d / 2, 27], [d / 2 - 0.38, 24]], 0x4f7396);
    for (let a = 1.0; a < fy - 0.3; a += 1.84) {
      const q = fp(pen, R, a, 52);
      g.fillStyle(0x2d2420, 1);
      g.fillRect(q.x - 0.8, q.y - 3.5, 1.6, 7);
    }
    pen.hipRoof(0.05, 0.05, w - 0.12, d - 0.08, 58, 30, 0x8e3b25);
    for (const y of [2.6, d - 2.6]) pen.box(w / 2 - 0.25, y - 0.25, w / 2 + 0.25, y + 0.25, 80, 16, brick);
  }, 1.2);
}

/** Barrel vault along gy over x0..x1, springing at z0 and rising hpx; strips are drawn left to right. */
function vaultY(pen: Pen, x0: number, x1: number, y0: number, y1: number, z0: number, hpx: number, color: number, endColor: number, sky?: number): void {
  const n = 12;
  const cx = (x0 + x1) / 2;
  const r = (x1 - x0) / 2;
  const pt = (i: number, y: number) => {
    const a = Math.PI - (i / n) * Math.PI;
    return pen.p(cx + Math.cos(a) * r, y, z0 + Math.sin(a) * hpx);
  };
  const back: ScreenPt[] = [];
  const front: ScreenPt[] = [];
  for (let i = 0; i <= n; i++) {
    back.push(pt(i, y0));
    front.push(pt(i, y1));
  }
  pen.poly([...back, ...front.reverse()], shade(color, 0.85));
  for (let i = 0; i < n; i++) {
    const a = Math.PI - ((i + 0.5) / n) * Math.PI;
    const glassBand = sky !== undefined && (i === 4 || i === 7);
    const c = glassBand ? (sky ?? color) : color;
    pen.poly([pt(i, y0), pt(i + 1, y0), pt(i + 1, y1), pt(i, y1)], shade(c, 0.8 + 0.26 * Math.sin(a) - 0.16 * Math.cos(a)));
  }
  const L = y1 - y0;
  const ribs = Math.max(2, Math.round(L / 0.8));
  for (let k = 1; k < ribs; k++) {
    const y = y0 + (L * k) / ribs;
    const pts: ScreenPt[] = [];
    for (let i = 0; i <= n; i++) pts.push(pt(i, y));
    pen.g.lineStyle(1, shade(color, 0.62), 0.6);
    pen.g.strokePoints(pts, false);
  }
  const end: ScreenPt[] = [];
  for (let i = 0; i <= n; i++) end.push(pt(i, y1));
  pen.poly(end, endColor);
}

/** Stasiun Jakarta Kota (Beos): white art-deco front with a vaulted central hall and a long barrel-vaulted train shed behind. */
function stasiunKota(): AssetSpec {
  const [w, d] = [12, 9];
  return bld("lm_stasiun_kota", w, d, 150, (pen) => {
    ground(pen, w, d);
    pen.box(0.05, 0.05, w - 0.05, d - 0.05, 0, 4, { top: 0xd9dde3 });
    const m = w / 2;
    // the train shed
    pen.box(1.4, 0.3, w - 1.4, d - 3.3, 4, 28, { top: 0xeef0f2, left: 0xe8ebee, right: 0xcfd5db });
    for (let a = 0.6; a < d - 3.6; a += 0.55) pen.rightPanel(w - 1.4, a, a + 0.32, 12, 28, 0x7fb6d9);
    vaultY(pen, 1.4, w - 1.4, 0.3, d - 3.3, 32, 52, 0xb9c2ca, 0xe8ebee, 0x9fd0ea);
    // front block wings
    const wall: BoxColors = { top: 0xf7f4ee, left: 0xf5f2ea, right: 0xdcd6c8 };
    pen.box(0.2, d - 3.3, w - 0.2, d - 0.3, 4, 40, wall);
    const F = onY(d - 0.3);
    slab(pen, F, 0.2, w - 0.2, 4, 8, 0xc9c2b2);
    slab(pen, F, 0.2, w - 0.2, 38, 44, 0xece7dc);
    for (let a = 1.9; a < w - 1.9; a += 0.6) {
      if (a + 0.36 > m - 2.3 && a < m + 2.3) continue;
      colWin(pen, F, a, a + 0.32, 12, 34, { glass: 0x5f86a8, bars: false });
      for (const z of [19, 26]) slab(pen, F, a, a + 0.32, z, z + 1, 0xffffff);
    }
    pen.box(0.2, 0.2, w - 0.2, d - 0.25, 44, 0, wall);
    // corner pavilions
    for (const x0 of [0.2, w - 1.8]) {
      pen.box(x0, d - 3.45, x0 + 1.6, d - 0.2, 4, 50, wall);
      const P = onY(d - 0.2);
      slab(pen, P, x0, x0 + 1.6, 4, 8, 0xc9c2b2);
      for (const z of [48, 51]) slab(pen, P, x0, x0 + 1.6, z, z + 1.5, 0xe2dccf);
      colWin(pen, P, x0 + 0.45, x0 + 1.15, 14, 40, { glass: 0x5f86a8, bars: false });
      for (let u = x0 + 0.62; u < x0 + 1.15; u += 0.18) slab(pen, P, u - 0.01, u + 0.01, 14, 40, 0xffffff);
    }
    const RW = onX(w - 0.2);
    for (const a of [d - 3.0, d - 1.4]) colWin(pen, RW, a, a + 0.5, 14, 40, { glass: 0x5f86a8 });
    // central hall with its curved gable
    pen.box(m - 2.2, d - 3.6, m + 2.2, d - 0.15, 4, 58, wall);
    vaultY(pen, m - 2.2, m + 2.2, d - 3.6, d - 0.15, 62, 26, 0x8e9aa0, 0xf8f5ee);
    const C = onY(d - 0.15);
    const arc: Pt2[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI - (i / 16) * Math.PI;
      arc.push([m + Math.cos(a) * 2.2, 62 + Math.sin(a) * 26]);
    }
    pen.g.lineStyle(2.4, 0xdcd6c8, 1);
    pen.g.strokePoints(arc.map(([u, z]) => fp(pen, C, u, z)), false);
    for (const u of [m - 2.2, m + 1.95]) slab(pen, C, u, u + 0.25, 4, 62, 0xfdfbf6);
    const [wa, wb, wz0, wz1] = [m - 1.6, m + 1.6, 28, 78];
    facePoly(pen, C, archUZ(wa - 0.1, wb + 0.1, wz0 - 2, wz1 + 2, 12), 0xe8e2d6);
    facePoly(pen, C, archUZ(wa, wb, wz0, wz1, 12), 0x7fb0d4);
    const r = (wb - wa) / 2;
    const rz = Math.min(r * 30, (wz1 - wz0) * 0.6);
    for (let u = wa + 0.32; u < wb - 0.1; u += 0.32) {
      const dx = (u - m) / r;
      const zt = wz1 - rz + Math.sqrt(Math.max(0, 1 - dx * dx)) * rz;
      pen.line(fp(pen, C, u, wz0), fp(pen, C, u, zt), 0xffffff, 1.1);
    }
    for (let z = wz0 + 9; z < wz1 - 4; z += 9) {
      const half = z < wz1 - rz ? r : r * Math.sqrt(Math.max(0, 1 - Math.pow((z - (wz1 - rz)) / rz, 2)));
      pen.line(fp(pen, C, m - half, z), fp(pen, C, m + half, z), 0xffffff, 1.1);
    }
    for (const u of [m - 1.4, m - 0.35, m + 0.7]) slab(pen, C, u, u + 0.7, 4, 15, 0x3a4652);
    pen.box(m - 1.8, d - 0.5, m + 1.8, d - 0.02, 15, 2.5, { top: 0xe8e2d6 });
    slab(pen, C, m - 1.5, m + 1.5, 18.5, 25, 0x2f4a6e);
    lettering(pen, C, m - 1.3, m + 1.3, 20.5, 23, 0xffffff, 17);
  }, 1.1);
}

/** Jembatan Kota Intan: red wooden Dutch drawbridge, two portal frames with balance beams (spans along gx). */
function kotaIntan(): AssetSpec {
  const [w, d] = [6, 2];
  return bld("lm_kota_intan", w, d, 70, (pen) => {
    const red: BoxColors = { top: 0xd2382f, left: 0xc8312d, right: 0xa2261f };
    const deck: BoxColors = { top: 0x9a5034, left: 0x8a4630, right: 0x6e3624 };
    for (const x of [0, w - 0.6]) pen.box(x, 0.25, x + 0.6, d - 0.25, 0, 14, STONE);
    for (const x of [1.4, 2.8, w - 2.8, w - 1.4]) {
      for (const y of [0.5, d - 0.5]) pen.box(x - 0.07, y - 0.07, x + 0.07, y + 0.07, 0, 11, { top: 0x5a3b28 });
    }
    pen.box(0, 0.45, w, d - 0.45, 10, 4, deck);
    for (let x = 0.3; x < w; x += 0.3) pen.line(pen.p(x, 0.47, 14), pen.p(x, d - 0.47, 14), 0x6e3624, 0.8, 0.6);
    const px = [1.9, w - 1.9];
    const rail = (y: number) => {
      for (let x = 0.25; x < w - 0.1; x += 0.5) pen.box(x - 0.04, y - 0.04, x + 0.04, y + 0.04, 14, 10, red);
      pen.box(0.15, y - 0.05, w - 0.15, y + 0.05, 22, 2, red);
      pen.box(0.15, y - 0.03, w - 0.15, y + 0.03, 17, 1.5, { top: 0xf2ece0 });
    };
    const beams = (y: number) => {
      for (const x of px) {
        const toMid = x < w / 2 ? 1 : -1;
        const a = pen.p(x - toMid * 1.3, y, 60);
        const b = pen.p(w / 2 - toMid * 0.12, y, 50);
        pen.line(a, b, 0x8a2019, 4.2);
        pen.line(a, b, 0xd2382f, 2.6);
        pen.line(b, pen.p(w / 2 - toMid * 0.12, y, 14), INK, 1, 0.85);
        const cw = pen.p(x - toMid * 1.25, y, 60);
        pen.g.fillStyle(0x5a3b28, 1);
        pen.g.fillRoundedRect(cw.x - 4, cw.y - 3, 8, 8, 2);
      }
    };
    const posts = (y: number) => {
      for (const x of px) pen.box(x - 0.1, y - 0.1, x + 0.1, y + 0.1, 14, 40, red);
    };
    rail(0.52);
    posts(0.45);
    beams(0.45);
    for (const x of px) {
      pen.box(x - 0.13, 0.35, x + 0.13, d - 0.35, 52, 5, red);
      const t = pen.p(x, d / 2, 57);
      pen.g.fillStyle(0xf2ece0, 1);
      pen.g.fillCircle(t.x, t.y - 2, 2.5);
    }
    posts(d - 0.45);
    rail(d - 0.52);
    beams(d - 0.45);
  });
}

/** Chinese-style tiled roof with upswept eaves along gx (a..b), front slope toward +gy. */
function chineseRoof(pen: Pen, a: number, b: number, y0: number, y1: number, z: number, h: number, tile: number, trim: number): void {
  const L = b - a;
  const ym = (y0 + y1) / 2;
  const lift = (u: number) => Math.pow(Math.abs((u - (a + b) / 2) / (L / 2)), 4) * 10;
  const N = 16;
  const eF: ScreenPt[] = [];
  const eB: ScreenPt[] = [];
  const rg: ScreenPt[] = [];
  for (let i = 0; i <= N; i++) {
    const u = a + (L * i) / N;
    const l = lift(u);
    eF.push(pen.p(u, y1, z + l));
    eB.push(pen.p(u, y0, z + l));
    rg.push(pen.p(u, ym, z + h + l * 0.7));
  }
  pen.poly([...eB, ...[...rg].reverse()], shade(tile, 1.12));
  pen.poly([...eF, ...[...rg].reverse()], shade(tile, 0.9));
  for (let i = 1; i < N; i += 1) {
    const p = eF[i];
    const q = rg[i];
    if (p && q) pen.line(p, q, shade(tile, 0.68), 0.9, 0.7);
  }
  const g = pen.g;
  g.lineStyle(2.6, trim, 1);
  g.strokePoints(eF, false);
  g.lineStyle(3.4, shade(tile, 0.7), 1);
  g.strokePoints(rg, false);
  g.lineStyle(1.6, shade(tile, 1.3), 1);
  g.strokePoints(rg.map((p) => ({ x: p.x, y: p.y - 1.2 })), false);
  const r0 = rg[0];
  const r1 = rg[N];
  if (r0 && r1) {
    g.fillStyle(shade(tile, 0.8), 1);
    g.fillTriangle(r0.x, r0.y + 1, r0.x - 9, r0.y - 9, r0.x + 4, r0.y - 2);
    g.fillTriangle(r1.x, r1.y + 1, r1.x + 9, r1.y - 9, r1.x - 4, r1.y - 2);
  }
  for (const e of [eF[0], eF[N]]) {
    if (!e) continue;
    g.fillStyle(trim, 1);
    g.fillCircle(e.x + (e === eF[0] ? -1.5 : 1.5), e.y - 2, 2.2);
  }
}

/** Glodok gateway: four red pillars, gold plaque, two tiers of green glazed roofs with swallow-tail ridges, red lanterns. */
function gapuraGlodok(): AssetSpec {
  const [w, d] = [5, 0.6];
  return bld("gapura_glodok", w, d, 110, (pen) => {
    const g = pen.g;
    const red: BoxColors = { top: 0xd9312d, left: 0xc8312d, right: 0xa2261f };
    const tile = 0x2f8f5f;
    pen.quad(0.05, 0.05, w, d, 0x000000, 0, 0.14);
    const cols = [0.2, 1.25, w - 1.25, w - 0.2];
    for (const x of cols) pen.box(x - 0.2, 0.06, x + 0.2, d - 0.06, 0, 6, { top: 0x9aa3ad });
    cols.forEach((x, i) => pen.box(x - 0.15, 0.12, x + 0.15, d - 0.12, 6, i === 0 || i === 3 ? 42 : 56, red));
    const F = onY(d - 0.1);
    for (const [a, b] of [[0.05, 1.4], [w - 1.4, w - 0.05]] as const) {
      pen.box(a, 0.15, b, d - 0.15, 40, 6, red);
      slab(pen, F, a + 0.2, b - 0.2, 41.5, 44, GOLD);
      chineseRoof(pen, a, b, 0.02, d - 0.02, 46, 10, tile, GOLD);
    }
    pen.box(1.05, 0.12, w - 1.05, d - 0.12, 56, 10, red);
    slab(pen, F, 1.3, w - 1.3, 58, 64, 0x2d6a4a);
    chineseRoof(pen, 0.9, w - 0.9, 0.02, d - 0.02, 66, 14, tile, GOLD);
    pen.box(1.8, 0.16, w - 1.8, d - 0.16, 80, 12, red);
    const Fp = onY(d - 0.15);
    slab(pen, Fp, w / 2 - 0.5, w / 2 + 0.5, 81.5, 90.5, GOLD);
    for (let k = 0; k < 3; k++) {
      const u = w / 2 - 0.3 + k * 0.3;
      slab(pen, Fp, u - 0.06, u + 0.06, 83, 89, 0xa2261f);
    }
    chineseRoof(pen, 1.5, w - 1.5, 0.02, d - 0.02, 92, 12, tile, GOLD);
    const pearl = pen.p(w / 2, d / 2, 106);
    g.fillStyle(0xe5302c, 1);
    g.fillCircle(pearl.x, pearl.y, 3.6);
    g.fillStyle(GOLD, 1);
    g.fillCircle(pearl.x - 1, pearl.y - 1, 1.4);
    for (const [u, z] of [[0.72, 38], [w - 0.72, 38], [w / 2 - 1.0, 54], [w / 2 + 1.0, 54]] as const) {
      const q = pen.p(u, d / 2 + 0.15, z);
      g.lineStyle(1, INK, 0.8);
      g.lineBetween(q.x, q.y, q.x, q.y + 3);
      g.fillStyle(0xe5302c, 1);
      g.fillEllipse(q.x, q.y + 9, 11, 10);
      g.fillStyle(0xff7a5a, 1);
      g.fillEllipse(q.x - 1.5, q.y + 7.5, 4, 5);
      g.fillStyle(GOLD, 1);
      g.fillRect(q.x - 3, q.y + 3, 6, 1.8);
      g.fillRect(q.x - 3, q.y + 13.5, 6, 1.8);
      g.fillRect(q.x - 0.6, q.y + 15, 1.2, 5);
    }
  });
}

/** Si Jagur: the dark bronze cannon with its clenched-fist breech, on a low stone plinth. */
const meriam = prop("meriam", 70, 46, 35, 36, (pen) => {
  const g = pen.g;
  g.fillStyle(0x000000, 0.14);
  g.fillEllipse(pen.ox, pen.oy + 1, 60, 14);
  pen.box(-0.4, -0.16, 0.4, 0.16, 0, 7, { top: 0xc9c2b2, left: 0xbdb5a3, right: 0x9e9686 });
  const bronze = 0x3e403c;
  // the fist at the breech
  const fist = pen.p(-0.66, 0, 16);
  g.fillStyle(shade(bronze, 1.15), 1);
  g.fillCircle(fist.x, fist.y, 5.2);
  g.fillStyle(shade(bronze, 1.35), 1);
  g.fillEllipse(fist.x - 1, fist.y - 4.5, 6, 3.5);
  g.fillStyle(shade(bronze, 0.8), 1);
  for (let k = 0; k < 3; k++) g.fillRect(fist.x - 3 + k * 2.4, fist.y + 0.5, 1, 3.2);
  const n = 18;
  const pts: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const s = -0.58 + t * 1.12;
    const ring = [0.08, 0.32, 0.62, 0.97].some((rt) => Math.abs(t - rt) < 0.03) ? 1.2 : 0;
    const r = 6.6 - t * 2.2 + ring + (t > 0.94 ? 1.2 : 0);
    const q = pen.p(s, 0, 15 - t * 1.5 + 0.2);
    pts.push({ x: q.x, y: q.y, r });
  }
  for (const q of pts) {
    g.fillStyle(shade(bronze, q.r > 6 - 0 ? 0.92 : 0.86), 1);
    g.fillCircle(q.x, q.y, q.r);
  }
  for (const q of pts) {
    g.fillStyle(shade(bronze, 1.4), 1);
    g.fillCircle(q.x - q.r * 0.25, q.y - q.r * 0.5, q.r * 0.32);
  }
  const mz = pts[pts.length - 1];
  if (mz) {
    g.fillStyle(0x141216, 1);
    g.fillCircle(mz.x + 1.2, mz.y + 0.6, 2.6);
  }
  // polished bronze: a long gold sheen along the barrel and a green-gold rim on the muzzle
  g.lineStyle(1.6, 0xe8d08a, 0.7);
  g.beginPath();
  pts.forEach((q, i) => (i === 0 ? g.moveTo(q.x - q.r * 0.3, q.y - q.r * 0.55) : g.lineTo(q.x - q.r * 0.3, q.y - q.r * 0.55)));
  g.strokePath();
  g.fillStyle(0xffffff, 0.85);
  const mid = pts[Math.floor(pts.length * 0.4)];
  if (mid) g.fillCircle(mid.x - mid.r * 0.3, mid.y - mid.r * 0.6, 1.3);
  g.fillStyle(0xf3efe3, 0.8);
  g.fillRect(pen.ox - 14, pen.oy - 5.5, 28, 1.1);
});

// ================================================================== BOATS

/** Rounded rectangle in the travel plane: s in tiles, h in pixels. */
function rrect(s0: number, s1: number, h0: number, h1: number, rs: number, rh: number): Pt2[] {
  const out: Pt2[] = [];
  const corner = (cs: number, ch: number, a0: number) => {
    for (let i = 0; i <= 5; i++) {
      const a = a0 + (i / 5) * (Math.PI / 2);
      out.push([cs + Math.cos(a) * rs, ch + Math.sin(a) * rh]);
    }
  };
  corner(s1 - rs, h0 + rh, -Math.PI / 2);
  corner(s1 - rs, h1 - rh, 0);
  corner(s0 + rs, h1 - rh, Math.PI / 2);
  corner(s0 + rs, h0 + rh, Math.PI);
  return out;
}

/** Boat drawing helper: (s along gx, t across gy, h up) relative to the hull centre. */
class VPen {
  constructor(
    readonly pen: Pen,
    readonly bs: number,
    readonly bt: number,
  ) {}

  P(s: number, t: number, h: number): ScreenPt {
    return this.pen.p(s + this.bs, t + this.bt, h);
  }

  plane(pts: readonly Pt2[], t: number, color: number, alpha = 1): void {
    this.pen.poly(pts.map(([s, h]) => this.P(s, t, h)), color, alpha);
  }

  extrude(pts: readonly Pt2[], t0: number, t1: number, top: number, side: number, minLayers = 3): void {
    const layers = Math.max(minLayers, Math.ceil((Math.abs(t1 - t0) * TILE_PX) / 1.2));
    for (let k = 0; k <= layers; k++) {
      const f = k / layers;
      this.plane(pts, t0 + (t1 - t0) * f, k === layers ? side : mix(top, side, f * f));
    }
  }

  dot(s: number, t: number, h: number, r: number, color: number, alpha = 1): void {
    const p = this.P(s, t, h);
    this.pen.g.fillStyle(color, alpha);
    this.pen.g.fillCircle(p.x, p.y, r);
  }

  line(s0: number, h0: number, s1: number, h1: number, t: number, color: number, width: number): void {
    this.pen.line(this.P(s0, t, h0), this.P(s1, t, h1), color, width);
  }
}

/** Sheer curve factor: 0 amidships, 1 at bow (s>0) or stern (s<0). */
function sheerAt(s: number, half: number, bow: number, stern: number): number {
  const k = Math.pow(Math.abs(s) / half, 2);
  return (s >= 0 ? bow : stern) * k;
}

/** Banana hull profile centred at `off`, with separate bow and stern sheer. */
function hullP(len: number, deckH: number, bow: number, stern: number, keel: number, off = 0): Pt2[] {
  const out: Pt2[] = [];
  const half = len / 2;
  for (let i = 0; i <= 16; i++) {
    const s = -half + (i / 16) * len;
    out.push([s + off, deckH + sheerAt(s, half, bow, stern)]);
  }
  for (let i = 16; i >= 0; i--) {
    const s = -half + (i / 16) * len;
    out.push([s * 0.97 + off, keel * Math.pow(Math.abs(s) / half, 2.4)]);
  }
  return out;
}

/** A painted band following the sheer. */
function bandP(len: number, top: number, bot: number, bow: number, stern: number, off = 0): Pt2[] {
  const out: Pt2[] = [];
  const half = len / 2;
  for (let i = 0; i <= 16; i++) {
    const s = -half + (i / 16) * len;
    out.push([s + off, top + sheerAt(s, half, bow, stern)]);
  }
  for (let i = 16; i >= 0; i--) {
    const s = -half + (i / 16) * len;
    out.push([s + off, bot + sheerAt(s, half, bow * 0.8, stern * 0.8)]);
  }
  return out;
}

/** Open deck between the gunwales, seen from above. */
function deckP(v: VPen, len: number, deckH: number, bow: number, stern: number, t0: number, t1: number, color: number, off = 0): void {
  const a: ScreenPt[] = [];
  const b: ScreenPt[] = [];
  const half = len / 2;
  for (let i = 0; i <= 16; i++) {
    const s = -half + (i / 16) * len;
    const h = deckH + sheerAt(s, half, bow, stern) - 1;
    const pinch = 1 - Math.pow(Math.abs(s) / half, 3);
    a.push(v.P(s + off, t0 * pinch, h));
    b.push(v.P(s + off, t1 * pinch, h));
  }
  v.pen.poly([...a, ...b.reverse()], color);
}

function ripple(v: VPen, len: number): void {
  const c = v.P(0, 0, 0);
  v.pen.g.fillStyle(0xffffff, 0.28);
  v.pen.g.fillEllipse(c.x, c.y + 3, len * 30, len * 11 + 8);
}

/** Small wooden canal/fishing perahu: painted bands, high stems, bow eye, a little tarp canopy and an outboard. */
function perahu(key: string, hullC: number, band: number, tarp: number): AssetSpec {
  const [len, wid] = [2.4, 0.6];
  return bld(key, len, wid, 40, (pen) => {
    const v = new VPen(pen, len / 2, wid / 2);
    ripple(v, len);
    const L = len * 0.94;
    const hw = wid / 2 - 0.04;
    // outboard on the stern
    v.extrude(rrect(-L / 2 - 0.12, -L / 2 + 0.06, 6, 16, 0.04, 3), -0.06, 0.06, 0x4a4652, 0x2d2a3e, 3);
    v.extrude(hullP(L, 8, 11, 9, 3), -hw, hw, shade(hullC, 1.35), hullC, 6);
    v.plane(bandP(L * 0.97, 7.5, 5.5, 10, 8.5), hw + 0.001, 0xffffff);
    v.plane(bandP(L * 0.95, 5.2, 3.6, 8.5, 7), hw + 0.002, band);
    v.plane(bandP(L * 0.9, 2.2, 0.4, 3, 2.5), hw + 0.003, 0xc8312d);
    deckP(v, L * 0.96, 8, 11, 9, -hw + 0.06, hw - 0.07, 0x9a6a44);
    for (const s of [-0.35, 0.15, 0.6]) v.extrude(rrect(s - 0.04, s + 0.04, 7, 9.5, 0.02, 1), -hw + 0.05, hw - 0.05, 0xc99a62, 0x8a6240, 4);
    // stems
    v.line(L / 2 - 0.04, 18, L / 2 + 0.06, 27, 0, 0x6b4a30, 2.4);
    v.line(-L / 2 + 0.04, 16, -L / 2 - 0.02, 23, 0, 0x6b4a30, 2.2);
    v.dot(L / 2 + 0.06, 0, 27, 1.8, band);
    // canopy over the stern half
    for (const s of [-0.8, -0.3]) for (const t of [-hw + 0.06, hw - 0.06]) v.pen.line(v.P(s, t, 8), v.P(s, t, 24), 0x6b4a30, 1.2);
    v.extrude(rrect(-0.92, -0.18, 23, 27, 0.08, 2), -hw - 0.02, hw + 0.02, shade(tarp, 1.25), tarp, 4);
    v.dot(L / 2 - 0.3, hw + 0.01, 11.5, 2.6, 0xffffff);
    v.dot(L / 2 - 0.28, hw + 0.012, 11.5, 1.3, 0x2d2238);
  }, 1.3);
}

/** Pinisi: Bugis wooden schooner, varnished hull with a high stern castle, bowsprit and two gaff-rigged masts. */
function phinisi(): AssetSpec {
  const [len, wid] = [5, 1.3];
  return bld("ship_phinisi", len, wid, 140, (pen) => {
    const g = pen.g;
    const v = new VPen(pen, len / 2, wid / 2);
    ripple(v, len);
    const L = 4.1;
    const off = -0.35;
    const hw = wid / 2 - 0.08;
    const wood = 0x7a4a2c;
    v.extrude(hullP(L, 18, 12, 20, 4, off), -hw, hw, 0xd8a06a, wood, 8);
    v.plane(bandP(L * 0.98, 17, 14.5, 11, 18, off), hw + 0.001, 0xf6efe0);
    v.plane(bandP(L * 0.96, 13, 11.5, 9, 15, off), hw + 0.002, 0xe5302c);
    v.plane(bandP(L * 0.92, 3, 0.5, 2, 2, off), hw + 0.003, 0x2d2a3e);
    deckP(v, L * 0.97, 18, 12, 20, -hw + 0.1, hw - 0.12, 0xc99a62, off);
    // stern castle with windows, small forward hatch
    v.extrude(rrect(-2.35, -1.05, 24, 40, 0.16, 5), -hw + 0.12, hw - 0.12, 0xe0b07a, 0x8a5a3c, 4);
    for (let s = -2.15; s < -1.25; s += 0.3) v.plane(rrect(s, s + 0.16, 29, 35, 0.04, 2), hw - 0.119, 0xf2d27a);
    v.extrude(rrect(-2.4, -1.0, 40, 43, 0.06, 1.5), -hw + 0.1, hw - 0.1, 0xc99a62, 0x6b4a30, 3);
    v.extrude(rrect(0.6, 1.1, 18, 24, 0.1, 3), -0.3, 0.3, 0xe0b07a, 0x8a5a3c, 3);
    // bowsprit
    v.line(1.55, 28, 2.45, 40, 0, 0x5a3b28, 3);
    // masts
    const masts = [[-0.55, 134], [0.85, 122]] as const;
    for (const [s, top] of masts) v.line(s, 18, s, top, 0, 0x5a3b28, 3.6);
    const sail = 0xf4ecd8;
    const sails: Pt2[][] = [
      [[-0.6, 30], [-0.6, 104], [-1.95, 118], [-2.15, 34]],
      [[-0.6, 108], [-0.6, 131], [-1.7, 118]],
      [[0.8, 30], [0.8, 96], [-0.3, 108], [-0.4, 34]],
      [[0.8, 100], [0.8, 119], [-0.15, 109]],
      [[0.9, 116], [2.42, 42], [1.55, 36]],
      [[0.9, 104], [2.0, 38], [1.2, 33]],
      [[0.9, 90], [1.6, 34], [1.0, 31]],
    ];
    sails.forEach((sp, i) => {
      v.plane(sp, 0, shade(sail, i % 2 ? 0.95 : 1));
      const a = sp[0];
      const b = sp[sp.length - 1];
      if (a && b) {
        for (const t of [0.33, 0.66]) {
          const c = sp[1] ?? a;
          const p0: Pt2 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
          const d2 = sp[2] ?? b;
          const p1: Pt2 = [b[0] + (d2[0] - b[0]) * t, b[1] + (d2[1] - b[1]) * t];
          v.line(p0[0], p0[1], p1[0], p1[1], 0, shade(sail, 0.82), 0.8);
        }
      }
    });
    // rigging and flags
    for (const [s, top] of masts) {
      v.line(s, top, -2.3, 42, 0, 0x6b5a48, 0.8);
      v.line(s, top, 2.42, 41, 0, 0x6b5a48, 0.8);
      const f = v.P(s, 0, top);
      flag(g, f.x, f.y - 2, 11);
    }
  }, 1.3);
}

/** White modern yachts: a motor yacht with a flybridge (sail = false) or a sloop with a tall rig. */
function yacht(key: string, accent: number, sail: boolean): AssetSpec {
  const [len, wid] = [3.2, 1];
  return bld(key, len, wid, 110, (pen) => {
    const g = pen.g;
    const v = new VPen(pen, len / 2, wid / 2);
    ripple(v, len);
    const L = 3.0;
    const hw = wid / 2 - 0.08;
    if (!sail) {
      v.extrude(hullP(L, 15, 7, 1, 2), -hw, hw, 0xffffff, 0xf2f4f6, 6);
      v.plane(bandP(L * 0.97, 4, 1.5, 3, 0.5), hw + 0.001, accent);
      v.plane(bandP(L * 0.7, 11, 9, 1.5, 0.5, 0.1), hw + 0.002, 0x2d3a4a);
      deckP(v, L * 0.96, 15, 7, 1, -hw + 0.08, hw - 0.08, 0xd6b58a);
      v.extrude([[-1.05, 15], [0.85, 15], [0.35, 28], [-0.95, 28]], -hw + 0.1, hw - 0.1, 0xffffff, 0xeef1f4, 4);
      v.plane([[-0.85, 18], [0.6, 18], [0.3, 25.5], [-0.8, 25.5]], hw - 0.099, 0x2d3a4a);
      v.plane([[0.1, 19], [0.25, 19], [0.12, 24.5], [-0.02, 24.5]], hw - 0.098, 0xffffff, 0.5);
      v.extrude([[-0.85, 28], [0.15, 28], [-0.05, 35], [-0.75, 35]], -0.32, 0.32, 0xffffff, 0xe8ecef, 3);
      v.line(-0.7, 35, -0.45, 46, -0.25, 0xd9dde3, 1.6);
      v.line(-0.7, 35, -0.45, 46, 0.25, 0xd9dde3, 1.6);
      v.pen.line(v.P(-0.45, -0.25, 46), v.P(-0.45, 0.25, 46), 0xd9dde3, 1.8);
      v.extrude(rrect(-1.55, -1.25, 3, 6, 0.04, 1), -hw, hw, 0xd6b58a, 0xb08a5e, 3);
    } else {
      v.extrude(hullP(L, 12, 6, 2, 2), -hw, hw, 0xffffff, 0xf4f6f8, 6);
      v.plane(bandP(L * 0.97, 11, 9, 5, 1.5), hw + 0.001, accent);
      deckP(v, L * 0.96, 12, 6, 2, -hw + 0.08, hw - 0.08, 0xd6b58a);
      v.extrude(rrect(-0.75, 0.45, 12, 19, 0.2, 4), -0.32, 0.32, 0xffffff, 0xeef1f4, 3);
      for (let s = -0.6; s < 0.3; s += 0.3) v.plane(rrect(s, s + 0.2, 14, 17, 0.04, 1.2), 0.321, 0x2d3a4a);
      v.line(0.25, 12, 0.25, 104, 0, 0xd9dde3, 2.2);
      v.line(0.25, 26, -1.3, 26, 0, 0xb9c2cc, 2);
      v.plane([[0.2, 27], [0.2, 101], [-0.35, 70], [-1.25, 27]], 0, 0xfbfbf8);
      v.plane([[0.2, 27], [0.2, 101], [-0.1, 60], [-0.4, 27]], 0.001, 0xeef0f2);
      v.plane([[0.32, 98], [1.42, 17], [0.35, 21]], 0, 0xf6f7f8);
      v.line(0.25, 104, 1.45, 15, 0, 0x9aa3ad, 0.8);
      v.line(0.25, 104, -1.45, 13, 0, 0x9aa3ad, 0.8);
      const f = v.P(0.25, 0, 104);
      g.fillStyle(accent, 1);
      g.fillTriangle(f.x, f.y, f.x + 9, f.y + 2, f.x, f.y + 5);
    }
  }, 1.3);
}

/** Banana boat: an inflatable yellow tube with side pontoons and riders in orange life vests (oriented along gx). */
const bananaBoat = prop("banana_boat", 130, 70, 65, 50, (pen) => {
  const g = pen.g;
  const P = (s: number, t: number, h: number) => pen.p(s, t, h);
  const c = P(0, 0, 0);
  g.fillStyle(0xffffff, 0.45);
  g.fillEllipse(c.x, c.y + 1, 96, 30);
  g.fillStyle(0xffffff, 0.7);
  for (const [dx, dy, r] of [[34, 10, 5], [28, 13, 4], [-36, -8, 4]] as const) g.fillCircle(c.x + dx, c.y + dy, r);
  const tube = (t: number, r0: number, h0: number, yellow: number) => {
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const s = -0.8 + u * 1.6;
      const nose = u > 0.75 ? (u - 0.75) / 0.25 : 0;
      const p = P(s, t, h0 + nose * nose * 12);
      const r = r0 * (1 - nose * 0.45) * (u < 0.06 ? 0.85 : 1);
      g.fillStyle(shade(yellow, 0.82), 1);
      g.fillCircle(p.x, p.y, r);
      g.fillStyle(yellow, 1);
      g.fillCircle(p.x - r * 0.12, p.y - r * 0.2, r * 0.82);
      g.fillStyle(shade(yellow, 1.18), 1);
      g.fillCircle(p.x - r * 0.25, p.y - r * 0.5, r * 0.32);
    }
  };
  tube(-0.28, 4.5, 4, 0xf2c43d);
  tube(0, 7.5, 7, 0xf6d23a);
  tube(0.28, 4.5, 4, 0xf2c43d);
  const tip = P(0.8, 0, 19);
  g.fillStyle(0x6b4a30, 1);
  g.fillCircle(tip.x + 1, tip.y - 1, 3);
  const vests = [0xff7a1a, 0xff7a1a, 0xff7a1a, 0xff7a1a];
  const skins = [0xd9a47c, 0xf0c8a0, 0xc68e64, 0xe8b890];
  const hair = [0x2d2238, 0x5a3b28, 0x2d2238, 0x1f1a22];
  for (let i = 0; i < 4; i++) {
    const s = -0.58 + i * 0.36;
    const p = P(s, 0, 14);
    g.fillStyle(pick(skins, i, 0xd9a47c), 1);
    g.fillRoundedRect(p.x - 7, p.y - 3, 4, 7, 2);
    g.fillRoundedRect(p.x + 3, p.y - 3, 4, 7, 2);
    g.fillStyle(pick(vests, i, 0xff7a1a), 1);
    g.fillRoundedRect(p.x - 5, p.y - 14, 10, 12, 4);
    g.fillStyle(0xffffff, 1);
    g.fillRect(p.x - 5, p.y - 9, 10, 1.4);
    g.fillStyle(pick(skins, i, 0xd9a47c), 1);
    g.fillCircle(p.x, p.y - 19, 5.2);
    g.fillStyle(pick(hair, i, 0x2d2238), 1);
    g.fillEllipse(p.x - 0.5, p.y - 22, 10.5, 6);
    g.fillStyle(0x2d2238, 1);
    g.fillCircle(p.x + 2.4, p.y - 18.5, 1);
  }
});

// ================================================================== ANCOL

/** Masjid Apung: white mosque on a pile platform in the sea, green dome with gold crescent, slim minaret, jetty to the shore (+gy). */
function masjidApung(): AssetSpec {
  const s = 5;
  return bld("lm_masjid_apung", s, s, 200, (pen) => {
    const g = pen.g;
    const pile: BoxColors = { top: 0xbfc6cc, left: 0xb0b8bf, right: 0x939ba3 };
    for (let a = 0.5; a < s - 0.2; a += 1.0) for (let b = 0.5; b < 3.9; b += 1.0) pen.box(a - 0.08, b - 0.08, a + 0.08, b + 0.08, 0, 10, pile);
    for (const y of [4.2, 4.8]) for (const x of [2.08, 2.92]) pen.box(x - 0.06, y - 0.06, x + 0.06, y + 0.06, 0, 8, pile);
    pen.box(0.2, 0.2, s - 0.2, 3.9, 8, 5, { top: 0xece6d8, left: 0xdcd5c4, right: 0xbdb5a2 });
    const green = 0x2f9a6a;
    const [x0, y0, x1, y1] = [0.8, 0.6, 3.8, 3.4];
    pen.box(x0, y0, x1, y1, 13, 34, WHITE);
    const F = onY(y1);
    const R = onX(x1);
    for (const [f, a, b] of [[F, x0, x1], [R, y0, y1]] as const) {
      slab(pen, f, a, b, 13, 16, green);
      slab(pen, f, a, b, 43, 46, green);
      for (let u = a + 0.3; u + 0.3 < b - 0.1; u += 0.6) {
        if (f.left && Math.abs(u + 0.15 - (x0 + x1) / 2) < 0.35) continue;
        colWin(pen, f, u, u + 0.3, 19, 39, { arch: true, glass: 0x3fb8b0, bars: false });
      }
    }
    const mx = (x0 + x1) / 2;
    facePoly(pen, F, archUZ(mx - 0.42, mx + 0.42, 16, 42), 0xe6efe9);
    door(pen, F, mx - 0.3, mx + 0.3, 16, 34, 0x2f7a58, true);
    pen.box(x0 - 0.06, y0 - 0.06, x1 + 0.06, y1 + 0.06, 47, 3, { top: 0xf2eee4 });
    const kiosk = (gx: number, gy: number) => {
      cyl(pen, gx, gy, 50, 0.2, 7, 0xf7f4ee, { seg: 4 });
      const t = pen.p(gx, gy, 57);
      lathe(g, t.x, t.y, domeProf(0.22 * ISO_R, 11, 6, 0.4), green);
      finial(g, t.x, t.y - 11, 6);
    };
    kiosk(x0 + 0.25, y0 + 0.25);
    kiosk(x0 + 0.25, y1 - 0.25);
    kiosk(x1 - 0.25, y0 + 0.25);
    // central dome on an octagonal drum
    const [cx, cy] = [mx, (y0 + y1) / 2];
    cyl(pen, cx, cy, 50, 1.0, 16, 0xf7f4ee, { seg: 4 });
    for (const ang of [0.3, 0.9, 1.57, 2.25, 2.85]) {
      const q = pen.p(cx + Math.cos(ang) * 0.92, cy + Math.sin(ang) * 0.92, 53);
      g.fillStyle(0x3fb8b0, 1);
      g.fillRoundedRect(q.x - 2.5, q.y - 10, 5, 9, 2.5);
    }
    cyl(pen, cx, cy, 66, 1.06, 3, GOLD, { seg: 8 });
    const dt = pen.p(cx, cy, 69);
    lathe(g, dt.x, dt.y, domeProf(1.04 * ISO_R, 54, 9, 0.35), green, { seg: 10 });
    finial(g, dt.x, dt.y - 54, 16, true);
    kiosk(x1 - 0.25, y1 - 0.25);
    // minaret at the back-right corner of the platform
    const [nx, ny] = [4.35, 0.65];
    cyl(pen, nx, ny, 13, 0.3, 22, 0xf7f4ee, { seg: 4 });
    cyl(pen, nx, ny, 35, 0.19, 104, 0xfaf8f2, { seg: 6 });
    for (const z of [66, 102]) cyl(pen, nx, ny, z, 0.21, 3, green, { seg: 6 });
    cyl(pen, nx, ny, 139, 0.32, 4, green, { seg: 6 });
    const bal = pen.p(nx, ny, 143);
    g.lineStyle(1, 0xf2eee4, 1);
    g.strokeEllipse(bal.x, bal.y - 4, 0.32 * ISO_R * 2, 0.32 * ISO_R);
    cyl(pen, nx, ny, 143, 0.15, 20, 0xfaf8f2, { seg: 6 });
    const mt = pen.p(nx, ny, 163);
    lathe(g, mt.x, mt.y, domeProf(0.19 * ISO_R, 18, 6, 1.2), green);
    finial(g, mt.x, mt.y - 18, 12, true);
    // jetty to the shore with rails and lamps
    pen.box(2.0, 3.85, 3.0, s - 0.02, 8, 3, { top: 0xd8c7a0, left: 0xc4b28a, right: 0xa8966e });
    for (let y = 4.0; y < s; y += 0.25) pen.line(pen.p(2.02, y, 11), pen.p(2.98, y, 11), 0xb8a47c, 0.8, 0.7);
    for (const x of [2.05, 2.95]) {
      for (let y = 4.0; y < s; y += 0.32) pen.line(pen.p(x, y, 11), pen.p(x, y, 17), 0xf2eee4, 1.2);
      pen.line(pen.p(x, 3.9, 17), pen.p(x, s - 0.05, 17), 0xf2eee4, 1.6);
      const lp = pen.p(x, s - 0.25, 11);
      g.fillStyle(0x2d2a3e, 1);
      g.fillRect(lp.x - 0.8, lp.y - 22, 1.6, 22);
      g.fillStyle(0xfff3b0, 1);
      g.fillCircle(lp.x, lp.y - 23, 2.6);
    }
  }, 1.2);
}

/** A candy turret: banded pastel drum, crown ring, striped cone and a pennant. */
function turret(pen: Pen, gx: number, gy: number, r: number, h: number, accent: number, coneH: number): void {
  const g = pen.g;
  const b = pen.p(gx, gy, 0);
  const R = r * ISO_R;
  const prof: Pt2[] = [];
  for (let z = 0; z < h; z += 14) prof.push([R, z]);
  prof.push([R, h]);
  lathe(g, b.x, b.y, prof, 0xfff2f6, { bands: [0xfff2f6, 0xffd6e6] });
  for (const zz of [h * 0.5, h * 0.78]) {
    g.fillStyle(0x8f9ff0, 1);
    g.fillRoundedRect(b.x - 3, b.y - zz - 6, 6, 10, 3);
  }
  lathe(g, b.x, b.y - h, [[R * 1.18, 0], [R * 1.18, 5]], accent);
  lathe(g, b.x, b.y - h - 5, [[R * 1.22, 0], [R * 0.62, coneH * 0.45], [0, coneH]], accent, { stripes: [accent, 0xffffff], seg: 6 });
  const tip = b.y - h - 5 - coneH;
  g.lineStyle(1.2, INK, 1);
  g.lineBetween(b.x, tip, b.x, tip - 12);
  g.fillStyle(GOLD, 1);
  g.fillCircle(b.x, tip - 1, 2.4);
  g.fillStyle(accent, 1);
  g.fillTriangle(b.x + 0.6, tip - 12, b.x + 0.6, tip - 6, b.x + 10, tip - 9);
}

/** Istana Boneka: pink-and-white fairy-tale castle with candy-striped turrets and a clock over the gate. */
function istanaBoneka(): AssetSpec {
  const [w, d] = [6, 5];
  return bld("lm_istana_boneka", w, d, 160, (pen) => {
    const g = pen.g;
    ground(pen, w, d);
    pen.quad(0.2, d - 0.95, w - 0.2, d - 0.1, 0x8fd0ea);
    pen.box(w / 2 - 0.5, d - 1.0, w / 2 + 0.5, d - 0.05, 0, 3, { top: 0xf6e7c8 });
    const fy = d - 1.0;
    const fx = w - 0.5;
    const pink: BoxColors = { top: 0xffe3ee, left: 0xffd6e6, right: 0xefb6cc };
    pen.box(0.5, 0.4, fx, fy, 0, 46, pink);
    const F = onY(fy);
    const R = onX(fx);
    for (const [f, a, b] of [[F, 0.5, fx], [R, 0.4, fy]] as const) {
      slab(pen, f, a, b, 0, 5, 0xf7c4d8);
      slab(pen, f, a, b, 40, 44, 0xffffff);
      for (let u = a + 0.55; u + 0.3 < b - 0.4; u += 0.75) {
        if (f.left && Math.abs(u + 0.15 - w / 2) < 0.8) continue;
        colWin(pen, f, u, u + 0.28, 12, 26, { arch: true, glass: 0x8f9ff0, bars: false });
        colWin(pen, f, u, u + 0.28, 30, 38, { arch: true, glass: 0x8f9ff0, bars: false });
      }
    }
    facePoly(pen, F, archUZ(w / 2 - 0.75, w / 2 + 0.75, 3, 34, 10), 0xffffff);
    facePoly(pen, F, archUZ(w / 2 - 0.6, w / 2 + 0.6, 3, 31, 10), 0x9b6ae0);
    slab(pen, F, w / 2 - 0.015, w / 2 + 0.015, 3, 26, 0x7a4ec0);
    for (let u = 0.55; u < fx - 0.1; u += 0.3) pen.box(u, fy - 0.16, u + 0.15, fy, 46, 5, { top: 0xffffff });
    for (let u = 0.45; u < fy - 0.1; u += 0.3) pen.box(fx - 0.16, u, fx, u + 0.15, 46, 5, { top: 0xffffff });
    turret(pen, 0.95, 0.85, 0.42, 74, 0x4fc3e8, 40);
    turret(pen, 0.95, fy - 0.35, 0.48, 70, 0x58c46d, 42);
    // centre keep with the clock
    const [kx, ky] = [w / 2, 1.9];
    pen.box(kx - 0.75, ky - 0.75, kx + 0.75, ky + 0.75, 46, 26, pink);
    const clk = fp(pen, onY(ky + 0.75), kx, 62);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(clk.x, clk.y, 8);
    g.lineStyle(1.4, 0x9b6ae0, 1);
    g.strokeCircle(clk.x, clk.y, 8);
    g.lineBetween(clk.x, clk.y, clk.x, clk.y - 5.5);
    g.lineBetween(clk.x, clk.y, clk.x + 4, clk.y + 1);
    turret(pen, kx, ky, 0.55, 108, 0xf07fb0, 54);
    turret(pen, fx - 0.35, 0.85, 0.42, 80, 0xf2c43d, 40);
    turret(pen, fx - 0.35, fy - 0.35, 0.48, 66, 0x9b6ae0, 44);
  }, 1.2);
}

/** Dufan gate: candy-banded towers, a six-colour rainbow arch with bulbs, the DUNIA FANTASI board and a globe on top (spans along gx). */
function gerbangDufan(): AssetSpec {
  const [w, d] = [6, 1];
  return bld("gerbang_dufan", w, d, 200, (pen) => {
    const g = pen.g;
    pen.quad(0.05, 0.05, w, d, 0x000000, 0, 0.12);
    const bands = [0xe5302c, 0xff8a3d, 0xf2c43d, 0x58c46d, 0x4f8fe8, 0x9b6ae0];
    const ym = d / 2;
    for (const x of [0.55, w - 0.55]) {
      pen.box(x - 0.45, 0.08, x + 0.45, d - 0.08, 0, 6, { top: 0xffffff });
      const b = pen.p(x, ym, 6);
      const R = 0.32 * ISO_R;
      const prof: Pt2[] = [];
      for (let z = 0; z <= 90; z += 15) prof.push([R, z]);
      lathe(g, b.x, b.y, prof, 0xffffff, { bands });
      lathe(g, b.x, b.y - 90, [[R * 1.2, 0], [R * 1.2, 4]], GOLD);
      lathe(g, b.x, b.y - 94, domeProf(R * 1.1, 14, 6), 0xffffff, { stripes: [0xffffff, 0xe5302c] });
      g.fillStyle(GOLD, 1);
      g.fillCircle(b.x, b.y - 114, 7);
      g.fillStyle(0xffffff, 0.55);
      g.fillCircle(b.x - 2, b.y - 116, 2.4);
    }
    // sign board on white posts
    for (const x of [1.15, w - 1.15]) cyl(pen, x, ym, 0, 0.12, 34, 0xf4f6f8, { seg: 5 });
    for (const x of [2.1, 3.0, 3.9]) pen.box(x - 0.12, ym - 0.2, x + 0.12, ym + 0.2, 0, 10, { top: 0x9aa3ad });
    pen.box(1.0, ym - 0.2, w - 1.0, ym + 0.2, 34, 16, { top: 0xffffff, left: 0xf6f8fa, right: 0xd6dbe0 });
    const S = onY(ym + 0.2);
    slab(pen, S, 1.0, w - 1.0, 34, 36, 0x4f8fe8);
    slab(pen, S, 1.0, w - 1.0, 48, 50, 0x4f8fe8);
    lettering(pen, S, 1.25, w / 2 - 0.1, 39, 46, 0xe5302c, 31);
    lettering(pen, S, w / 2 + 0.1, w - 1.25, 39, 46, 0x4f8fe8, 37);
    // the rainbow arch
    const cx = w / 2;
    const rO = 2.25;
    const bw = 0.13;
    const z0 = 58;
    const arc = (r: number, y: number): ScreenPt[] => {
      const pts: ScreenPt[] = [];
      for (let k = 0; k <= 24; k++) {
        const a = Math.PI - (k / 24) * Math.PI;
        pts.push(pen.p(cx + Math.cos(a) * r, y, z0 + Math.sin(a) * r * TILE_PX));
      }
      return pts;
    };
    const rI = rO - bands.length * bw;
    pen.poly([...arc(rO, ym - 0.12), ...arc(rI, ym - 0.12).reverse()], 0xc9ced4);
    pen.poly([...arc(rO, ym - 0.12), ...arc(rO, ym + 0.12).reverse()], 0xf4f6f8);
    bands.forEach((c, i) => pen.poly([...arc(rO - i * bw, ym + 0.12), ...arc(rO - (i + 1) * bw, ym + 0.12).reverse()], c));
    arc(rO - 0.02, ym + 0.12).forEach((p, k) => {
      g.fillStyle(k % 2 ? 0xfff3b0 : 0xffffff, 1);
      g.fillCircle(p.x, p.y, 1.8);
    });
    // globe
    const gt = pen.p(cx, ym, z0 + rO * TILE_PX + 16);
    g.fillStyle(0x4f8fe8, 1);
    g.fillCircle(gt.x, gt.y, 16);
    g.fillStyle(0x58c46d, 1);
    g.fillEllipse(gt.x - 5, gt.y - 4, 11, 13);
    g.fillEllipse(gt.x + 6, gt.y + 6, 8, 7);
    g.lineStyle(2.2, GOLD, 1);
    g.strokeEllipse(gt.x, gt.y, 42, 12);
    g.fillStyle(0xffffff, 0.4);
    g.fillEllipse(gt.x - 6, gt.y - 8, 7, 4);
  }, 1.3);
}

/** Bianglala: Dufan's big wheel with sixteen colourful gondolas on twin rims, A-frame legs and a boarding deck. */
function bianglala(): AssetSpec {
  return prop("lm_bianglala", 240, 300, 120, 286, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    const R = 106;
    const H = 160;
    const W = (a: number, side: number, rr = R) => ({
      x: x + Math.cos(a) * rr * 0.88 - side * 6,
      y: y - H - Math.sin(a) * rr + Math.cos(a) * rr * 0.12 + side * 3,
    });
    g.fillStyle(0x000000, 0.14);
    g.fillEllipse(x, y + 2, 150, 22);
    pen.box(-0.55, -0.25, 0.55, 0.25, 0, 8, { top: 0xd9dde3 });
    const legs = (side: number) => {
      const hub = W(0, side, 0);
      for (const sx of [-1, 1]) {
        const foot = { x: x + sx * 54 - side * 6, y: y + sx * 7 + side * 3 };
        g.lineStyle(6, 0x56627a, 1);
        g.lineBetween(hub.x, hub.y, foot.x, foot.y);
        g.lineStyle(2, 0x9aa6bd, 1);
        g.lineBetween(hub.x - 1.5, hub.y, foot.x - 1.5, foot.y);
      }
      const l = { x: x - 27 - side * 6, y: y - H / 2 - 3 + side * 3 };
      const r = { x: x + 27 - side * 6, y: y - H / 2 + 4 + side * 3 };
      g.lineStyle(3, 0x56627a, 1);
      g.lineBetween(l.x, l.y, r.x, r.y);
    };
    const rim = (side: number) => {
      const hub = W(0, side, 0);
      g.lineStyle(1.3, 0xc9ced8, 1);
      for (let k = 0; k < 16; k++) {
        const p = W((k / 16) * Math.PI * 2, side);
        g.lineBetween(hub.x, hub.y, p.x, p.y);
      }
      const ring: ScreenPt[] = [];
      const inner: ScreenPt[] = [];
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        ring.push(W(a, side));
        inner.push(W(a, side, R - 9));
      }
      g.lineStyle(side < 0 ? 4 : 5, side < 0 ? 0xb8433c : 0xe8574f, 1);
      g.strokePoints(ring, true);
      g.lineStyle(1.6, 0xf6f3ea, 1);
      g.strokePoints(inner, true);
    };
    legs(-1);
    rim(-1);
    g.lineStyle(2, 0xaab2c0, 1);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const p = W(a, -1);
      const q = W(a, 1);
      g.lineBetween(p.x, p.y, q.x, q.y);
    }
    rim(1);
    for (let k = 0; k < 32; k++) {
      const p = W((k / 32) * Math.PI * 2, 1);
      g.fillStyle(k % 2 ? 0xfff3b0 : 0xffffff, 1);
      g.fillCircle(p.x, p.y, 1.6);
    }
    const colors = [0xe8574f, 0xf2c43d, 0x4f8fe8, 0x58c46d, 0x9b6ae0, 0xff8a3d, 0xf07fb0, 0x4fc3e8];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + 0.1;
      const pv = W(a, 0);
      const c = pick(colors, k, 0xe8574f);
      g.lineStyle(1.4, 0x56627a, 1);
      g.lineBetween(pv.x, pv.y, pv.x, pv.y + 6);
      g.fillStyle(shade(c, 0.8), 1);
      g.fillRoundedRect(pv.x - 8, pv.y + 5, 16, 14, 5);
      g.fillStyle(c, 1);
      g.fillRoundedRect(pv.x - 8, pv.y + 5, 13, 14, 5);
      g.fillStyle(0xbfe8ff, 1);
      g.fillRoundedRect(pv.x - 6, pv.y + 8, 11, 5, 2);
      g.fillStyle(shade(c, 0.7), 1);
      g.fillEllipse(pv.x, pv.y + 5.5, 18, 5);
    }
    legs(1);
    const hub = W(0, 0, 0);
    g.fillStyle(0x56627a, 1);
    g.fillCircle(hub.x, hub.y, 11);
    g.fillStyle(GOLD, 1);
    g.fillCircle(hub.x - 2, hub.y + 1, 6);
  }, 1.5);
}

/** Halilintar-style coaster: a red circuit with a lift hill, drops, a vertical loop, white supports, a station and a train. */
const coaster = prop("lm_coaster", 360, 240, 180, 200, (pen) => {
  const g = pen.g;
  const ox = pen.ox;
  const oy = pen.oy;
  const TAU = Math.PI * 2;
  const bump = (th: number, c: number, wd: number) => {
    let dd = Math.abs(th - c) % TAU;
    if (dd > Math.PI) dd = TAU - dd;
    return Math.exp(-Math.pow(dd / wd, 2));
  };
  const Z = (th: number) => 16 + 132 * bump(th, 4.2, 0.5) + 74 * bump(th, 5.55, 0.35) + 40 * bump(th, 0.2, 0.3) + 26 * bump(th, 2.95, 0.25);
  const T = (th: number) => ({ x: ox + 150 * Math.cos(th), d: 28 * Math.sin(th), z: Z(th) });
  g.fillStyle(0x000000, 0.1);
  g.fillEllipse(ox, oy, 330, 70);
  const items: { k: number; f: () => void }[] = [];
  const N = 120;
  for (let i = 0; i < N; i++) {
    const a = T((i / N) * TAU);
    const b = T(((i + 1) / N) * TAU);
    items.push({
      k: (a.d + b.d) / 2,
      f: () => {
        const ay = oy + a.d - a.z;
        const by = oy + b.d - b.z;
        if (i % 5 === 0 && a.z > 18) {
          g.lineStyle(2.4, 0xe6eaee, 1);
          g.lineBetween(a.x, ay + 3, a.x, oy + a.d);
          g.lineStyle(1, 0xb9c2cc, 1);
          g.lineBetween(a.x + 1.2, ay + 3, a.x + 1.2, oy + a.d);
          g.fillStyle(0xb9c2cc, 1);
          g.fillEllipse(a.x, oy + a.d, 6, 2.5);
        }
        g.lineStyle(2.4, 0xa8261f, 1);
        g.lineBetween(a.x, ay - 2.5, b.x, by - 2.5);
        g.lineStyle(1.4, 0x8a939d, 1);
        if (i % 2 === 0) g.lineBetween(a.x, ay - 2.5, a.x, ay + 2.5);
        g.lineStyle(2.8, 0xe5302c, 1);
        g.lineBetween(a.x, ay + 2.5, b.x, by + 2.5);
      },
    });
  }
  // vertical loop on the front straight
  const L = T(1.25);
  const lc = { x: L.x, y: oy + L.d - L.z - 44 };
  items.push({
    k: L.d + 0.01,
    f: () => {
      g.lineStyle(2.4, 0xe6eaee, 1);
      for (const sx of [-30, 30]) g.lineBetween(lc.x + sx, lc.y + 32, lc.x + sx, oy + L.d);
      g.lineStyle(3, 0xa8261f, 1);
      g.strokeCircle(lc.x + 3, lc.y - 1.5, 44);
      g.lineStyle(3.4, 0xe5302c, 1);
      g.strokeCircle(lc.x, lc.y, 44);
    },
  });
  // station over the track at the front left
  items.push({
    k: 20,
    f: () => {
      pen.box(-1.6, 1.85, -0.6, 2.85, 0, 18, { top: 0xf4f6f8, left: 0xf2f4f6, right: 0xd6dbe0 });
      pen.leftPanel(2.85, -1.45, -0.75, 4, 14, 0x3a4652);
      pen.hipRoof(-1.7, 1.78, -0.52, 2.93, 18, 8, 0xe5302c);
    },
  });
  // the train cresting the lift hill
  const cars = [0xf2c43d, 0x4f8fe8, 0x58c46d, 0xff8a3d];
  cars.forEach((c, k) => {
    const p = T(3.62 + k * 0.09);
    items.push({
      k: p.d + 0.02,
      f: () => {
        const py = oy + p.d - p.z;
        g.fillStyle(0xffdcc0, 1);
        g.fillCircle(p.x - 2, py - 12, 3.4);
        g.fillStyle(shade(c, 0.8), 1);
        g.fillRoundedRect(p.x - 7, py - 10, 14, 9, 3.5);
        g.fillStyle(c, 1);
        g.fillRoundedRect(p.x - 7, py - 10, 12, 7, 3.5);
      },
    });
  });
  items.sort((p, q) => p.k - q.k);
  for (const it of items) it.f();
}, 1.5);

/** Kora-Kora: a wooden pirate galleon with a dragon prow, swinging on a blue steel A-frame (caught mid-swing). */
const kora = prop("lm_kora", 200, 170, 100, 150, (pen) => {
  const g = pen.g;
  const ox = pen.ox;
  const oy = pen.oy;
  const S = (sx: number, t: number, h: number) => ({ x: ox + sx, y: oy + t * 22.6 - h });
  const PIV = 128;
  const phi = 0.3;
  const rot = (sx: number, h: number): Pt2 => {
    const dy = h - PIV;
    return [sx * Math.cos(phi) - dy * Math.sin(phi), PIV + sx * Math.sin(phi) + dy * Math.cos(phi)];
  };
  const plane = (pts: readonly Pt2[], t: number, c: number) => g.fillStyle(c, 1).fillPoints(pts.map(([sx, h]) => S(sx, t, h)), true);
  const extrude = (pts: readonly Pt2[], t0: number, t1: number, top: number, side: number) => {
    const n = Math.max(3, Math.ceil((Math.abs(t1 - t0) * 22.6) / 1.2));
    for (let k = 0; k <= n; k++) plane(pts, t0 + ((t1 - t0) * k) / n, mix(top, side, (k / n) * (k / n)));
  };
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(ox, oy + 1, 170, 34);
  const leg = (t: number) => {
    for (const sx of [-64, 64]) {
      const a = S(0, t, PIV);
      const b = S(sx, t, 0);
      g.lineStyle(7, 0x2f5fb8, 1);
      g.lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(2, 0x6f9cf0, 1);
      g.lineBetween(a.x - 1.5, a.y, b.x - 1.5, b.y);
    }
  };
  const arms = (t: number) => {
    const a = S(0, t, PIV);
    for (const sx of [-30, 30]) {
      const [ex, eh] = rot(sx, 52);
      const b = S(ex, t, eh);
      g.lineStyle(4, 0xd9a520, 1);
      g.lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(1.4, 0xffe08a, 1);
      g.lineBetween(a.x - 1, a.y, b.x - 1, b.y);
    }
  };
  leg(-0.42);
  arms(-0.3);
  const half = 62;
  const deckH = (sx: number) => 50 + 20 * Math.pow(sx / half, 2);
  const hull: Pt2[] = [];
  for (let i = 0; i <= 16; i++) {
    const sx = -half + (i / 16) * 2 * half;
    hull.push(rot(sx, deckH(sx)));
  }
  for (let i = 16; i >= 0; i--) {
    const sx = -half + (i / 16) * 2 * half;
    hull.push(rot(sx * 0.96, 26 + 24 * Math.pow(Math.abs(sx) / half, 2.2)));
  }
  extrude(hull, -0.34, 0, 0xd8a06a, 0xa8653c);
  const skins = [0xffdcc0, 0xd9a47c, 0xf0c8a0, 0xc68e64];
  for (let i = 0; i < 8; i++) {
    const sx = -45 + i * 13;
    const [px, ph] = rot(sx, deckH(sx) + 6);
    const p = S(px, -0.05, ph);
    g.lineStyle(1.6, pick(skins, i, 0xffdcc0), 1);
    g.lineBetween(p.x - 3, p.y - 2, p.x - 5, p.y - 12);
    g.lineBetween(p.x + 3, p.y - 2, p.x + 5, p.y - 12);
    g.fillStyle(pick(skins, i, 0xffdcc0), 1);
    g.fillCircle(p.x, p.y - 3, 4.2);
    g.fillStyle(pick([0x2d2238, 0x5a3b28, 0xe5302c, 0x2d2238], i, 0x2d2238), 1);
    g.fillEllipse(p.x, p.y - 5.5, 8.5, 4.5);
  }
  extrude(hull, 0, 0.34, 0xc98a5a, 0x8a4a2c);
  const band: Pt2[] = [];
  for (let i = 0; i <= 16; i++) {
    const sx = -half * 0.96 + (i / 16) * 2 * half * 0.96;
    band.push(rot(sx, deckH(sx) - 1));
  }
  for (let i = 16; i >= 0; i--) {
    const sx = -half * 0.96 + (i / 16) * 2 * half * 0.96;
    band.push(rot(sx, deckH(sx) - 5));
  }
  plane(band, 0.341, GOLD);
  for (let i = 0; i < 6; i++) {
    const [px, ph] = rot(-40 + i * 16, 39);
    const p = S(px, 0.342, ph);
    g.fillStyle(GOLD, 1);
    g.fillCircle(p.x, p.y, 5.2);
    g.fillStyle(i % 2 ? 0xffffff : 0xe5302c, 1);
    g.fillCircle(p.x, p.y, 3.8);
  }
  // dragon prow and stern flag
  const [nx, nh] = rot(half + 6, 76);
  const neck = rot(half - 4, 66);
  const nk = S(neck[0], 0.1, neck[1]);
  const hd = S(nx, 0.1, nh);
  g.lineStyle(6, 0x3f9a58, 1);
  g.lineBetween(nk.x, nk.y, hd.x, hd.y);
  g.fillStyle(0x3f9a58, 1);
  g.fillCircle(hd.x, hd.y, 6.5);
  g.fillEllipse(hd.x + 7, hd.y + 1, 10, 6);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(hd.x + 1, hd.y - 2, 2);
  g.fillStyle(INK, 1);
  g.fillCircle(hd.x + 1.5, hd.y - 2, 1);
  const [mx0, mh0] = rot(-half + 8, 64);
  const [mx1, mh1] = rot(-half + 8, 100);
  const m0 = S(mx0, 0, mh0);
  const m1 = S(mx1, 0, mh1);
  g.lineStyle(2, 0x5a3b28, 1);
  g.lineBetween(m0.x, m0.y, m1.x, m1.y);
  g.fillStyle(0x2d2a3e, 1);
  g.fillRect(m1.x + 1, m1.y, 14, 9);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(m1.x + 8, m1.y + 4.5, 2.2);
  arms(0.3);
  leg(0.42);
  const pv = S(0, 0, PIV);
  g.lineStyle(5, 0x2f5fb8, 1);
  g.lineBetween(pv.x + 9, pv.y - 9, pv.x - 9, pv.y + 9);
  g.fillStyle(0x9aa3ad, 1);
  g.fillCircle(pv.x, pv.y, 7);
  g.fillStyle(GOLD, 1);
  g.fillCircle(pv.x, pv.y, 3.5);
}, 1.5);

/** Hysteria: a tall blue lattice drop tower with a ring of riders, red crown and a purple station base. */
const hysteria = prop("lm_hysteria", 120, 380, 60, 360, (pen) => {
  const g = pen.g;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(pen.ox, pen.oy + 1, 104, 26);
  pen.box(-0.6, -0.6, 0.6, 0.6, 0, 10, { top: 0xb48ae8, left: 0x9b6ae0, right: 0x7a4ec0 });
  lettering(pen, onY(0.6), -0.45, 0.45, 3, 7, 0xffffff, 9);
  const r = 0.22;
  const tower = (z0: number, z1: number) => {
    pen.poly([pen.p(-r, r, z0), pen.p(r, r, z0), pen.p(r, r, z1), pen.p(-r, r, z1)], 0x3f6fd0);
    pen.poly([pen.p(r, -r, z0), pen.p(r, r, z0), pen.p(r, r, z1), pen.p(r, -r, z1)], 0x2f55a8);
    for (let z = z0; z < z1 - 4; z += 22) {
      const z2 = Math.min(z1, z + 22);
      pen.line(pen.p(-r, r, z), pen.p(r, r, z2), 0x9cc0ff, 1, 0.8);
      pen.line(pen.p(r, r, z), pen.p(-r, r, z2), 0x9cc0ff, 1, 0.8);
      pen.line(pen.p(r, -r, z), pen.p(r, r, z2), 0x7a9ce0, 1, 0.8);
      pen.line(pen.p(r, r, z), pen.p(r, -r, z2), 0x7a9ce0, 1, 0.8);
      pen.line(pen.p(-r, r, z), pen.p(r, r, z), 0x9cc0ff, 1, 0.8);
    }
    for (const [x, y] of [[-r, r], [r, r], [r, -r]] as const) pen.line(pen.p(x, y, z0), pen.p(x, y, z1), 0x1f3a7a, 2);
    for (const zb of [120, 280]) {
      if (zb < z0 || zb + 8 > z1) continue;
      pen.poly([pen.p(-r, r, zb), pen.p(r, r, zb), pen.p(r, r, zb + 8), pen.p(-r, r, zb + 8)], 0xe5302c);
      pen.poly([pen.p(r, -r, zb), pen.p(r, r, zb), pen.p(r, r, zb + 8), pen.p(r, -r, zb + 8)], 0xb8241f);
    }
  };
  tower(10, 206);
  pen.box(-0.48, -0.48, 0.48, 0.48, 206, 10, { top: 0xf2c43d, left: 0xe8b42a, right: 0xc8921a });
  tower(216, 320);
  const seats = [0xe5302c, 0x58c46d, 0x4f8fe8, 0xf07fb0, 0xff8a3d, 0x9b6ae0];
  const skins = [0xffdcc0, 0xd9a47c, 0xf0c8a0];
  let n = 0;
  for (const f of [onX(0.48), onY(0.48)]) {
    for (const u of [-0.3, 0, 0.3]) {
      const q = fp(pen, f, u, 212);
      const c = pick(seats, n, 0xe5302c);
      const sk = pick(skins, n, 0xffdcc0);
      g.lineStyle(2, sk, 1);
      g.lineBetween(q.x - 2, q.y, q.x - 2.5, q.y + 12);
      g.lineBetween(q.x + 2, q.y, q.x + 2.5, q.y + 12);
      g.fillStyle(0x2d2a3e, 1);
      g.fillRect(q.x - 4, q.y + 11, 3, 2);
      g.fillRect(q.x + 1, q.y + 11, 3, 2);
      g.fillStyle(c, 1);
      g.fillRoundedRect(q.x - 4.5, q.y - 12, 9, 13, 3);
      g.fillStyle(sk, 1);
      g.fillCircle(q.x, q.y - 15, 4);
      g.fillStyle(0x2d2238, 1);
      g.fillEllipse(q.x, q.y - 17, 8, 4);
      n++;
    }
  }
  pen.box(-0.32, -0.32, 0.32, 0.32, 320, 12, { top: 0xe5302c, left: 0xd9312d, right: 0xa8261f });
  cyl(pen, 0, 0, 332, 0.14, 6, GOLD, { seg: 6 });
  const t = pen.p(0, 0, 338);
  g.lineStyle(1.4, 0x9aa3ad, 1);
  g.lineBetween(t.x, t.y, t.x, t.y - 12);
  g.fillStyle(0xff4a3a, 1);
  g.fillCircle(t.x, t.y - 13, 2.6);
});

/** A chibi carousel horse; `dir` is +1 facing screen-right, −1 facing left. */
function horse(g: G, x: number, y: number, dir: number, color: number, saddle: number): void {
  const d = dir;
  g.lineStyle(2.2, shade(color, 0.78), 1);
  g.lineBetween(x + 5 * d, y + 2, x + 9 * d, y + 8);
  g.lineBetween(x + 3 * d, y + 2, x + 4 * d, y + 9);
  g.lineBetween(x - 5 * d, y + 2, x - 7 * d, y + 9);
  g.lineBetween(x - 3 * d, y + 2, x - 3 * d, y + 9);
  g.lineStyle(2.6, 0xf2c43d, 1);
  g.lineBetween(x - 9 * d, y - 1, x - 13 * d, y + 5);
  g.fillStyle(color, 1);
  g.fillEllipse(x, y, 18, 10);
  g.fillStyle(shade(color, 0.86), 1);
  g.fillEllipse(x, y + 2.5, 15, 4.5);
  g.fillStyle(color, 1);
  g.fillPoints([{ x: x + 4 * d, y: y - 2 }, { x: x + 8 * d, y: y - 11 }, { x: x + 12 * d, y: y - 9 }, { x: x + 9 * d, y: y + 1 }], true);
  g.fillEllipse(x + 12 * d, y - 11, 9, 6);
  g.fillStyle(shade(color, 0.8), 1);
  g.fillEllipse(x + 15 * d, y - 10, 4, 4);
  g.fillStyle(0xf2c43d, 1);
  g.fillEllipse(x + 7 * d, y - 9, 4, 8);
  g.fillStyle(saddle, 1);
  g.fillRoundedRect(x - 4, y - 7, 8, 5, 2);
  g.fillStyle(INK, 1);
  g.fillCircle(x + 12.5 * d, y - 12, 1);
}

/** Komidi putar: a classic carousel, striped canopy with scalloped valance and lights, prancing horses on gold poles. */
const carousel = prop("komidi_putar", 160, 160, 80, 128, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.14);
  g.fillEllipse(x, y + 2, 140, 40);
  lathe(g, x, y, [[64, 0], [64, 5], [60, 6], [60, 9]], 0xf6e7c8, { bands: [0xe5302c, 0xf6e7c8, 0xfff4dc], seg: 10 });
  const coats = [0xffffff, 0xf2c43d, 0xf07fb0, 0x6fa8ff, 0x8fd65a, 0xffffff, 0xd9a47c, 0x9b6ae0];
  const saddles = [0xe5302c, 0x4f8fe8, 0x58c46d, 0x9b6ae0];
  const horses = Array.from({ length: 8 }, (_, k) => {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    return { a, k, px: x + Math.cos(a) * 44, py: y - 9 + Math.sin(a) * 22, lift: 20 + (k % 3) * 6 };
  });
  const drawHorse = (h: (typeof horses)[number]) => {
    g.lineStyle(2, GOLD, 1);
    g.lineBetween(h.px, h.py, h.px, h.py - 70);
    const dir = Math.sin(h.a) > 0 ? -1 : 1;
    horse(g, h.px, h.py - h.lift, dir, pick(coats, h.k, 0xffffff), pick(saddles, h.k, 0xe5302c));
  };
  for (const h of horses.filter((q) => Math.sin(q.a) <= 0)) drawHorse(h);
  lathe(g, x, y - 9, [[13, 0], [13, 70]], 0xf2c43d, { stripes: [0xf2c43d, 0xfff4dc], seg: 6 });
  for (const h of horses.filter((q) => Math.sin(q.a) > 0)) drawHorse(h);
  // canopy: valance ring, scallops, lights, striped cone, top
  lathe(g, x, y, [[70, 72], [70, 84]], 0xe5302c, { stripes: [0xe5302c, 0xffffff], seg: 8 });
  for (let k = 0; k < 13; k++) {
    const a = Math.PI * (0.04 + (0.92 * k) / 12);
    g.fillStyle(k % 2 ? 0xffffff : 0xe5302c, 1);
    g.fillCircle(x + Math.cos(a) * 68, y - 72 + Math.sin(a) * 34, 5);
  }
  for (let k = 0; k < 11; k++) {
    const a = Math.PI * (0.06 + (0.88 * k) / 10);
    g.fillStyle(0xfff3b0, 1);
    g.fillCircle(x + Math.cos(a) * 70, y - 79 + Math.sin(a) * 35, 1.7);
  }
  lathe(g, x, y - 84, [[74, 0], [40, 10], [12, 20]], 0xe5302c, { stripes: [0xe5302c, 0xffffff], seg: 8 });
  lathe(g, x, y - 104, domeProf(12, 10, 5), GOLD);
  g.lineStyle(1.2, INK, 1);
  g.lineBetween(x, y - 114, x, y - 124);
  g.fillStyle(0xe5302c, 1);
  g.fillTriangle(x + 0.6, y - 124, x + 0.6, y - 118, x + 10, y - 121);
});

/** Ocean Dream Samudra: a ribbed sea-blue dome on a white drum, wave-crested entrance with leaping dolphins, a fountain. */
function oceanDream(): AssetSpec {
  const s = 8;
  return bld("lm_ocean_dream", s, s, 190, (pen) => {
    const g = pen.g;
    ground(pen, s, s);
    pen.box(0.2, 0.2, s - 0.2, s - 0.2, 0, 4, { top: 0xe8e2d4 });
    for (let u = 0.6; u < s - 0.3; u += 0.8) pen.line(pen.p(u, 0.25, 4), pen.p(u, s - 0.25, 4), 0xd8d0be, 0.8, 0.5);
    const [cx, cy] = [4, 3.6];
    cyl(pen, cx, cy, 4, 3.1, 30, 0xf6f7f8, { seg: 12 });
    for (let k = 0; k < 11; k++) {
      const a = 0.12 + (k / 10) * (Math.PI - 0.24);
      const c = pen.p(cx, cy, 9);
      const qx = c.x + Math.cos(a) * 3.1 * ISO_R;
      const qy = c.y + Math.sin(a) * 3.1 * ISO_R * 0.5;
      g.fillStyle(0x4f93c4, 1);
      g.fillRoundedRect(qx - 4, qy - 18, 8, 18, 4);
    }
    const dt = pen.p(cx, cy, 34);
    lathe(g, dt.x, dt.y, [[3.15 * ISO_R, 0], [3.15 * ISO_R, 4]], 0xffffff, { seg: 12 });
    lathe(g, dt.x, dt.y - 4, domeProf(3.0 * ISO_R, 92, 9), 0x5fb8d9, { stripes: [0x4fa8d8, 0x6cc6ea], seg: 12, cap: 0xffffff });
    const lt = pen.p(cx, cy, 130);
    lathe(g, lt.x, lt.y, [[0.32 * ISO_R, 0], [0.32 * ISO_R, 10]], 0xffffff, { seg: 6 });
    lathe(g, lt.x, lt.y - 10, domeProf(0.34 * ISO_R, 10, 5), 0x2f7fd8);
    g.fillStyle(0xd9dde3, 1);
    g.fillRect(lt.x - 0.8, lt.y - 40, 1.6, 20);
    flag(g, lt.x, lt.y - 40, 11);
    // entrance canopy with a wave crest and two leaping dolphins
    pen.box(2.5, 6.2, 5.5, 7.5, 4, 22, { top: 0xffffff, left: 0xf2f4f6, right: 0xd6dbe0 });
    const E = onY(7.5);
    pen.leftPanel(7.5, 2.8, 5.2, 4, 18, 0x6fb8e8);
    for (let u = 3.2; u < 5.2; u += 0.4) slab(pen, E, u - 0.015, u + 0.015, 4, 18, 0xffffff);
    slab(pen, E, 2.7, 5.3, 19.5, 24.5, 0x2f7fd8);
    lettering(pen, E, 2.9, 5.1, 21, 23, 0xffffff, 23);
    const w0 = pen.p(2.5, 7.5, 26);
    const w1 = pen.p(5.5, 7.5, 26);
    g.fillStyle(0x2f7fd8, 1);
    g.beginPath();
    g.moveTo(w0.x, w0.y);
    for (let k = 0; k <= 18; k++) {
      const t = k / 18;
      g.lineTo(w0.x + (w1.x - w0.x) * t, w0.y + (w1.y - w0.y) * t - 7 - Math.sin(t * Math.PI * 3) * 5);
    }
    g.lineTo(w1.x, w1.y);
    g.closePath();
    g.fillPath();
    for (const [gx, dir] of [[3.3, -1], [4.7, 1]] as const) {
      const c = pen.p(gx, 6.85, 30);
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const a = Math.PI * (0.15 + 0.7 * t);
        g.fillStyle(mix(0x7a9cc0, 0xbcd4ea, t * 0.5), 1);
        g.fillCircle(c.x - dir * Math.cos(a) * 16, c.y - Math.sin(a) * 16, 5 * Math.sin(Math.PI * (0.15 + 0.85 * t)) + 1.5);
      }
      g.fillStyle(0x6a8cb0, 1);
      g.fillTriangle(c.x - 2, c.y - 18, c.x + 3, c.y - 18, c.x + dir * 2, c.y - 25);
      g.fillTriangle(c.x + dir * 14, c.y - 3, c.x + dir * 20, c.y - 1, c.x + dir * 18, c.y - 8);
    }
    // fountain pool
    const fc = pen.p(6.9, 6.9, 4);
    lathe(g, fc.x, fc.y, [[0.55 * ISO_R, 0], [0.55 * ISO_R, 5]], 0xf2f4f6, { seg: 8, cap: 0x7fd0f0 });
    g.fillStyle(0xbfe8ff, 0.9);
    g.fillEllipse(fc.x, fc.y - 14, 6, 18);
    g.fillStyle(0xffffff, 0.8);
    g.fillCircle(fc.x, fc.y - 23, 3);
  });
}

/** Ancol main gate: a wave-edged blue canopy over four toll islands with ticket booths and striped boom barriers (cars pass along gy). */
function gerbangAncol(): AssetSpec {
  const [w, d] = [8, 2];
  return bld("gerbang_ancol", w, d, 120, (pen) => {
    const g = pen.g;
    pen.quad(0.02, 0.02, w, d, 0x7d858f, 0);
    for (const x of [1.7, 4.1, 6.47]) for (let y = 0.15; y < d; y += 0.5) pen.quad(x - 0.03, y, x + 0.03, y + 0.25, 0xf4f6f8, 0);
    pen.quad(0.05, 0.05, w, d, 0x000000, 0, 0.12);
    const islands: [number, number][] = [[0.15, 0.85], [2.55, 3.25], [4.95, 5.65], [7.3, 7.95]];
    for (const [a, b] of islands) cyl(pen, (a + b) / 2, 0.3, 3, 0.09, 53, 0xf4f6f8, { seg: 5 });
    for (const [a, b] of islands) {
      pen.box(a, 0.2, b, d - 0.2, 0, 3, { top: 0xf2c43d, left: 0x2d2a3e, right: 0x2d2a3e });
      pen.box(a + 0.1, 0.62, b - 0.1, d - 0.62, 3, 22, { top: 0xffffff, left: 0xf2f4f6, right: 0xd6dbe0 });
      pen.leftPanel(d - 0.62, a + 0.18, b - 0.18, 11, 22, 0x7fb6d9);
      pen.rightPanel(b - 0.1, 0.72, d - 0.72, 11, 22, 0x6aa0c4);
      pen.box(a + 0.05, 0.57, b - 0.05, d - 0.57, 25, 3, { top: 0xff8a3d });
      if (b < w - 0.2) {
        pen.box(b - 0.08, d - 0.42, b + 0.02, d - 0.32, 3, 10, { top: 0x2d2a3e });
        for (let k = 0; k < 6; k++) {
          const u0 = b + k * 0.24;
          pen.line(pen.p(u0, d - 0.37, 11), pen.p(u0 + 0.24, d - 0.37, 11), k % 2 ? 0xffffff : 0xe5302c, 2.6);
        }
      }
    }
    for (const [a, b] of islands) cyl(pen, (a + b) / 2, d - 0.3, 3, 0.09, 53, 0xf4f6f8, { seg: 5 });
    pen.box(0.05, 0.05, w - 0.05, d - 0.05, 56, 7, { top: 0x2f7fd8, left: 0x4f8fe8, right: 0x2f5fa8 });
    const C = onY(d - 0.05);
    lettering(pen, C, 1.0, w / 2 - 0.9, 58, 61, 0xffffff, 41);
    lettering(pen, C, w / 2 + 0.9, w - 1.0, 58, 61, 0xffffff, 43);
    const c0 = pen.p(0.05, d - 0.05, 63);
    const c1 = pen.p(w - 0.05, d - 0.05, 63);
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
      const q = pen.p(0.6 + i * 1.7, d / 2, 63);
      g.fillStyle(0xd9dde3, 1);
      g.fillRect(q.x - 1, q.y - 30, 2, 30);
      g.fillStyle(pick([0xe5302c, 0xf2c43d, 0x58c46d, 0x4fc3e8, 0xff8a3d], i, 0xe5302c), 1);
      g.fillTriangle(q.x + 1, q.y - 30, q.x + 1, q.y - 19, q.x + 15, q.y - 25);
    }
    // the logo: an orange sun over a blue wave
    const lg = pen.p(w / 2, d / 2, 66);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(lg.x, lg.y - 14, 17);
    g.fillStyle(0xff8a3d, 1);
    g.fillCircle(lg.x, lg.y - 17, 10);
    g.fillStyle(0x2f7fd8, 1);
    g.fillPoints([{ x: lg.x - 16, y: lg.y - 10 }, { x: lg.x - 6, y: lg.y - 15 }, { x: lg.x + 4, y: lg.y - 9 }, { x: lg.x + 16, y: lg.y - 13 }, { x: lg.x + 14, y: lg.y - 4 }, { x: lg.x - 14, y: lg.y - 4 }], true);
  }, 1.3);
}

/**
 * Elevated toll road (along gx, tiles every 6): a T-pier, girders, deck slab,
 * New Jersey parapets, a low median with double-arm lamp posts and lane
 * markings. No vehicles are baked in: the road surface is at z = TOL_DECK_Z
 * and the four lane centres sit at gy = TOL_LANES (two each way).
 */
export const TOL_DECK_Z = 68;
export const TOL_LANES: readonly number[] = [0.68, 1.44, 2.56, 3.32];

function tolLayang(key: string): AssetSpec {
  const [w, d] = [6, 4];
  const Z = TOL_DECK_Z;
  return bld(key, w, d, 110, (pen) => {
    const g = pen.g;
    const P = (x: number, y: number, z: number) => pen.p(x, y, z);
    pen.quad(0, 0.3, w, d, 0x000000, 0, 0.1);
    // pier: footing, column, tapered hammerhead
    pen.box(2.45, 1.4, 3.55, 2.6, 0, 3, { top: 0xbfc4ca });
    pen.box(2.62, 1.55, 3.38, 2.45, 3, 44, { top: 0xc7ccd1, left: 0xd2d7dc, right: 0xaeb5bd });
    pen.poly([P(3.5, 0.4, Z - 12), P(3.5, 3.6, Z - 12), P(3.5, 3.6, Z - 17), P(3.5, 2.45, Z - 24), P(3.5, 1.55, Z - 24), P(3.5, 0.4, Z - 17)], 0xb4bbc2);
    pen.poly([P(2.5, 3.6, Z - 17), P(3.5, 3.6, Z - 17), P(3.5, 3.6, Z - 12), P(2.5, 3.6, Z - 12)], 0xd5dade);
    // girders and deck slab edge
    pen.poly([P(0, 3.55, Z - 12), P(w, 3.55, Z - 12), P(w, 3.55, Z - 6), P(0, 3.55, Z - 6)], 0x9aa1a9);
    pen.poly([P(0, d, Z - 6), P(w, d, Z - 6), P(w, d, Z), P(0, d, Z)], 0xdfe3e7);
    pen.line(P(0, d, Z - 6), P(w, d, Z - 6), 0x9aa1a9, 1.2);
    pen.poly([P(w, 0, Z - 6), P(w, d, Z - 6), P(w, d, Z), P(w, 0, Z)], 0xb4bbc3);
    // road surface and markings
    pen.poly([P(0, 0, Z), P(w, 0, Z), P(w, d, Z), P(0, d, Z)], 0x5d6470);
    pen.line(P(0.02, 0.2, Z), P(0.02, 3.8, Z), 0x454b55, 1.2, 0.8);
    for (const y of [0.3, 3.7]) pen.quad(0, y - 0.025, w, y + 0.025, 0xf4f6f8, Z);
    for (const y of [1.82, 2.18]) pen.quad(0, y - 0.025, w, y + 0.025, 0xf2c43d, Z);
    for (const y of [1.06, 2.94]) for (let x = 0.25; x < w; x += 1) pen.quad(x, y - 0.025, x + 0.5, y + 0.025, 0xf4f6f8, Z);
    // back parapet
    pen.poly([P(0, 0.2, Z), P(w, 0.2, Z), P(w, 0.2, Z + 7), P(0, 0.2, Z + 7)], 0xd8dde2);
    pen.poly([P(0, 0, Z + 7), P(w, 0, Z + 7), P(w, 0.2, Z + 7), P(0, 0.2, Z + 7)], 0xeef1f3);
    // median barrier and lamp posts
    pen.poly([P(0, 2.08, Z), P(w, 2.08, Z), P(w, 2.08, Z + 5), P(0, 2.08, Z + 5)], 0xd2d7dc);
    pen.poly([P(0, 1.92, Z + 5), P(w, 1.92, Z + 5), P(w, 2.08, Z + 5), P(0, 2.08, Z + 5)], 0xeef1f3);
    for (const x of [1.5, 4.5]) {
      const base = P(x, 2, Z + 5);
      const top = P(x, 2, Z + 52);
      g.lineStyle(2.4, 0x8a939d, 1);
      g.lineBetween(base.x, base.y, top.x, top.y);
      g.lineStyle(1, 0xc9ced4, 1);
      g.lineBetween(base.x - 0.8, base.y, top.x - 0.8, top.y);
      for (const y of [1.35, 2.65]) {
        const e = P(x, y, Z + 54);
        g.lineStyle(1.8, 0x8a939d, 1);
        g.lineBetween(top.x, top.y, e.x, e.y);
        g.fillStyle(0x4a5058, 1);
        g.fillEllipse(e.x, e.y + 1, 8, 4);
        g.fillStyle(0xfff3b0, 1);
        g.fillEllipse(e.x, e.y + 2.2, 5, 2);
      }
    }
    // front parapet
    pen.poly([P(0, d, Z), P(w, d, Z), P(w, d, Z + 8), P(0, d, Z + 8)], 0xe6eaee);
    pen.line(P(0, d, Z + 2.5), P(w, d, Z + 2.5), 0xc9ced4, 1);
    pen.poly([P(0, 3.8, Z + 8), P(w, 3.8, Z + 8), P(w, d, Z + 8), P(0, d, Z + 8)], 0xf4f6f8);
  }, 1.2);
}

// ================================================================== export

export const COAST_ART: readonly AssetSpec[] = [
  fatahillah(),
  museumWayang(),
  seniRupa(),
  cafeBatavia(),
  kantorPos(),
  tokoMerah(),
  stasiunKota(),
  kotaIntan(),
  gapuraGlodok(),
  meriam,
  perahu("perahu_a", 0x2f7fd8, 0xf2c43d, 0xff8a3d),
  perahu("perahu_b", 0xe5302c, 0x37a85a, 0x2f7fd8),
  phinisi(),
  yacht("yacht_a", 0x2f7fd8, false),
  yacht("yacht_b", 0x1f3a64, true),
  bananaBoat,
  masjidApung(),
  istanaBoneka(),
  gerbangDufan(),
  bianglala(),
  coaster,
  kora,
  hysteria,
  carousel,
  oceanDream(),
  gerbangAncol(),
  tolLayang("tol_layang"),
  tolLayang("tol_layang_mobil"),
];
