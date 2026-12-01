/**
 * Shared building parts for the ordinary town assets: windows with frames and
 * iron grilles, ventilation rosters, doors, rolling shutters, shop signs,
 * balconies, AC units, water tanks, plants, cars and motorbikes. Everything
 * draws on a visible face (gy = y "left" or gx = x "right") and darkens itself
 * on right faces, so callers pass light colours.
 */

import { shade, type Pen, type ScreenPt } from "./iso";

export interface Face {
  readonly left: boolean;
  readonly at: number;
}

/** The front-left visible face, at gy = y. */
export const onY = (y: number): Face => ({ left: true, at: y });
/** The front-right visible face, at gx = x. */
export const onX = (x: number): Face => ({ left: false, at: x });

export const RIGHT_TONE = 0.8;

export function tone(f: Face, c: number): number {
  return f.left ? c : shade(c, RIGHT_TONE);
}

export function fp(pen: Pen, f: Face, u: number, z: number): ScreenPt {
  return f.left ? pen.p(u, f.at, z) : pen.p(f.at, u, z);
}

/** Deterministic hash in [0,1). */
export function hash01(n: number, seed = 0): number {
  const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Flat rectangle on a face (no ink, no shine). */
export function slab(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, c: number, alpha = 1): void {
  pen.poly([fp(pen, f, a, z0), fp(pen, f, b, z0), fp(pen, f, b, z1), fp(pen, f, a, z1)], tone(f, c), alpha);
}

export function stroke(pen: Pen, f: Face, a: number, z0: number, b: number, z1: number, c: number, w = 1, alpha = 1): void {
  pen.line(fp(pen, f, a, z0), fp(pen, f, b, z1), tone(f, c), w, alpha);
}

// ----------------------------------------------------------------- openings

export interface WinOpts {
  glass?: number;
  frame?: number;
  grille?: boolean;
  sill?: boolean;
}

/** Glass window: white frame, mullion, sill and optionally an iron teralis grille. */
export function win(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, o: WinOpts = {}): void {
  const frame = o.frame ?? 0xffffff;
  const glass = o.glass ?? 0x7fc3ea;
  if (o.sill !== false) slab(pen, f, a - 0.06, b + 0.06, z0 - 3, z0 - 1.2, 0xd9d4c8);
  slab(pen, f, a - 0.04, b + 0.04, z0 - 1.5, z1 + 1.5, frame);
  if (f.left) pen.leftPanel(f.at, a, b, z0, z1, glass);
  else pen.rightPanel(f.at, a, b, z0, z1, shade(glass, 0.82));
  const m = (a + b) / 2;
  slab(pen, f, m - 0.016, m + 0.016, z0, z1, frame);
  if (o.grille) {
    const gc = 0x34343c;
    for (let u = a + 0.07; u < b - 0.02; u += 0.1) pen.line(fp(pen, f, u, z0), fp(pen, f, u, z1), tone(f, gc), 0.9, 0.85);
    const zm = (z0 + z1) / 2;
    pen.line(fp(pen, f, a, zm), fp(pen, f, b, zm), tone(f, gc), 1, 0.85);
  }
}

/** Ventilation block (roster) of patterned concrete. */
export function roster(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, wall: number): void {
  if (z1 - z0 < 2.2) return;
  slab(pen, f, a, b, z0, z1, shade(wall, 0.93));
  for (let z = z0 + 1; z < z1 - 0.4; z += 1.7) pen.line(fp(pen, f, a + 0.03, z), fp(pen, f, b - 0.03, z), tone(f, shade(wall, 0.55)), 1, 0.7);
  for (let u = a + 0.07; u < b - 0.02; u += 0.09) pen.line(fp(pen, f, u, z0 + 0.5), fp(pen, f, u, z1 - 0.5), tone(f, shade(wall, 0.7)), 0.8, 0.5);
}

/** Panel door with inset panels and a brass handle. */
export function door(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, color: number, double = false): void {
  slab(pen, f, a - 0.04, b + 0.04, z0, z1 + 1.5, 0xf2ece0);
  slab(pen, f, a, b, z0, z1, color);
  const mid = (z0 + z1) / 2;
  const inset = shade(color, 0.8);
  slab(pen, f, a + 0.05, b - 0.05, z0 + 2, mid - 1.5, inset);
  slab(pen, f, a + 0.05, b - 0.05, mid + 1, z1 - 2, inset);
  if (double) slab(pen, f, (a + b) / 2 - 0.012, (a + b) / 2 + 0.012, z0, z1, shade(color, 0.55));
  // lit left edge, chunky step and a lintel shadow
  slab(pen, f, a, a + 0.03, z0, z1, shade(color, 1.25), 0.8);
  slab(pen, f, a - 0.08, b + 0.08, z0 - 2.2, z0, 0xd8d1c2);
  slab(pen, f, a - 0.08, b + 0.08, z0 - 0.8, z0, 0xf3eee2);
  slab(pen, f, a, b, z1 - 2.5, z1, 0x2a1a20, 0.18);
  const h = fp(pen, f, double ? (a + b) / 2 + 0.05 : b - 0.07, mid);
  pen.g.fillStyle(0x8a6a22, 1);
  pen.g.fillCircle(h.x, h.y + 0.5, 1.7);
  pen.g.fillStyle(0xe8c25a, 1);
  pen.g.fillCircle(h.x, h.y, 1.4);
  pen.g.fillStyle(0xfff3b8, 0.9);
  pen.g.fillCircle(h.x - 0.4, h.y - 0.5, 0.5);
}

/** Folding steel rolling door with slats and a housing box on top. */
export function rollDoor(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, color = 0xb9c2cc): void {
  slab(pen, f, a - 0.03, b + 0.03, z1, z1 + 2.5, 0x6f7782);
  slab(pen, f, a, b, z0, z1, color);
  for (let z = z0 + 2; z < z1; z += 2.2) pen.line(fp(pen, f, a, z), fp(pen, f, b, z), tone(f, shade(color, 0.72)), 0.9, 0.7);
  slab(pen, f, a, b, z0, z0 + 1.5, 0x5a626c);
  slab(pen, f, (a + b) / 2 - 0.07, (a + b) / 2 + 0.07, z0 + 2.5, z0 + 4, 0x4a5058);
}

/** Open scissor gate (pintu lipat): dark shop interior behind a zig-zag lattice. */
export function foldGate(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, interior = 0x3a3430): void {
  slab(pen, f, a, b, z0, z1, interior);
  const n = Math.max(3, Math.round((b - a) / 0.14));
  const st = (b - a) / n;
  for (let i = 0; i < n; i++) {
    const u0 = a + i * st;
    const u1 = u0 + st;
    pen.line(fp(pen, f, u0, i % 2 ? z1 : z0), fp(pen, f, u1, i % 2 ? z0 : z1), tone(f, 0xaab3bd), 0.9, 0.9);
    pen.line(fp(pen, f, u0, i % 2 ? z0 : z1), fp(pen, f, u1, i % 2 ? z1 : z0), tone(f, 0xaab3bd), 0.9, 0.9);
  }
}

/** Fake lettering: blocks of varying width. */
export function lettering(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, fg: number, seed: number): void {
  let u = a;
  let i = 0;
  while (u < b - 0.05) {
    const w = 0.07 + hash01(i, seed) * 0.12;
    if (hash01(i + 40, seed) > 0.18) slab(pen, f, u, Math.min(b, u + w), z0, z1, fg);
    u += w + 0.045;
    i++;
  }
}

/** Shop name board: dark rim, coloured plate, lettering. */
export function signBoard(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, bg: number, fg: number, seed: number): void {
  slab(pen, f, a - 0.02, b + 0.02, z0 - 1, z1 + 1, shade(bg, 0.5));
  slab(pen, f, a, b, z0, z1, bg);
  const h = z1 - z0;
  lettering(pen, f, a + 0.08, b - 0.08, z0 + h * 0.27, z1 - h * 0.27, fg, seed);
}

/** Shelves of goods inside an open shopfront. */
export function shopInterior(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, seed: number, palette: readonly number[]): void {
  slab(pen, f, a, b, z0, z1, 0x453a33);
  for (const z of [z0 + 5, z0 + 11, z0 + 17]) {
    if (z + 3 > z1) continue;
    slab(pen, f, a, b, z - 0.8, z, 0x8a6a4a);
    for (let u = a + 0.05, i = 0; u < b - 0.12; u += 0.14, i++) {
      const c = palette[Math.floor(hash01(i + z, seed) * palette.length)] ?? 0xe5302c;
      slab(pen, f, u, u + 0.1, z, z + 2.5 + hash01(i, seed + z) * 2.5, c);
    }
  }
  slab(pen, f, a, b, z0, z0 + 3.5, 0xc98b4e);
}

/** Glass shopfront with aluminium frame and a door. */
export function glassFront(pen: Pen, f: Face, a: number, b: number, z0: number, z1: number, glass = 0x8fd0ee): void {
  slab(pen, f, a - 0.03, b + 0.03, z0, z1 + 1, 0xcfd6dd);
  if (f.left) pen.leftPanel(f.at, a, b, z0 + 1, z1, glass);
  else pen.rightPanel(f.at, a, b, z0 + 1, z1, shade(glass, 0.82));
  const m = (a + b) / 2;
  slab(pen, f, m - 0.2, m + 0.2, z0, z1 - 1, 0xcfd6dd);
  slab(pen, f, m - 0.17, m + 0.17, z0 + 1, z1 - 3, shade(glass, 0.9));
  slab(pen, f, m - 0.015, m + 0.015, z0 + 1, z1 - 3, 0xcfd6dd);
}

// -------------------------------------------------------------- projections

/** A sloped canvas awning over the front-left face: striped, with a drop edge. */
export function awning(pen: Pen, a: number, b: number, y: number, zTop: number, depth: number, drop: number, c1: number, c2: number): void {
  const n = Math.max(2, Math.round((b - a) / 0.25));
  const st = (b - a) / n;
  for (let i = 0; i < n; i++) {
    const u0 = a + i * st;
    const u1 = u0 + st;
    const c = i % 2 ? c2 : c1;
    pen.poly([pen.p(u0, y, zTop), pen.p(u1, y, zTop), pen.p(u1, y + depth, zTop - drop), pen.p(u0, y + depth, zTop - drop)], c);
    pen.poly([pen.p(u0, y + depth, zTop - drop), pen.p(u1, y + depth, zTop - drop), pen.p(u1, y + depth, zTop - drop - 2.2), pen.p(u0, y + depth, zTop - drop - 2.2)], shade(c, 0.82));
    // rounded scallop hanging off each stripe, with a glint
    const mid = pen.p((u0 + u1) / 2, y + depth, zTop - drop - 1.6);
    const sr = Math.max(2, st * 32 * 0.5);
    pen.g.fillStyle(shade(c, 0.9), 1);
    pen.g.fillCircle(mid.x, mid.y, sr);
    pen.g.fillStyle(0xffffff, 0.22);
    pen.g.fillCircle(mid.x - sr * 0.3, mid.y - sr * 0.3, sr * 0.35);
  }
  // soft sheen along the top of the canvas and a shadow thrown on the wall under it
  pen.poly([pen.p(a, y, zTop), pen.p(b, y, zTop), pen.p(b, y + depth * 0.35, zTop - drop * 0.35), pen.p(a, y + depth * 0.35, zTop - drop * 0.35)], 0xffffff, 0.14);
  pen.poly([pen.p(a, y + depth, zTop - drop - 3), pen.p(b, y + depth, zTop - drop - 3), pen.p(b, y + depth, zTop - drop - 9), pen.p(a, y + depth, zTop - drop - 9)], 0x2a1a20, 0.1);
}

export type RailStyle = "besi" | "kaca" | "tembok";

/** A railing along a face between a..b, rising h px from z. */
export function rail(pen: Pen, f: Face, a: number, b: number, z: number, h: number, style: RailStyle, color: number): void {
  if (b - a < 0.05) return;
  if (style === "tembok") {
    slab(pen, f, a, b, z, z + h, color);
    slab(pen, f, a - 0.02, b + 0.02, z + h - 1.4, z + h, shade(color, 1.1));
    return;
  }
  if (style === "kaca") slab(pen, f, a, b, z, z + h, 0xaee0f2, 0.5);
  else for (let u = a + 0.04; u < b; u += 0.1) pen.line(fp(pen, f, u, z), fp(pen, f, u, z + h), tone(f, color), 1, 0.95);
  slab(pen, f, a, b, z + h - 1.2, z + h, color);
  slab(pen, f, a, b, z, z + 1, color);
}

/** A balcony slab off the front-left face with a railing (front and right return). */
export function balcony(pen: Pen, a: number, b: number, y: number, z: number, depth: number, style: RailStyle, slabC: number, railC: number): void {
  pen.box(a, y, b, y + depth, z - 2, 2, { top: slabC, left: slabC, right: shade(slabC, 0.8) });
  rail(pen, onY(y + depth - 0.015), a + 0.03, b - 0.03, z, 8, style, railC);
  rail(pen, onX(b - 0.015), y + 0.03, y + depth - 0.03, z, 8, style, railC);
}

/** Outdoor AC condenser hung on a face, with a fan grille. */
export function acUnit(pen: Pen, f: Face, u: number, z: number, wU = 0.3): void {
  if (f.left) pen.box(u, f.at, u + wU, f.at + 0.1, z, 7, { top: 0xf2f4f6, left: 0xeef1f4, right: 0xcdd3d9 });
  else pen.box(f.at, u, f.at + 0.1, u + wU, z, 7, { top: 0xf2f4f6, left: 0xeef1f4, right: 0xcdd3d9 });
  const c = f.left ? pen.p(u + wU * 0.5, f.at + 0.1, z + 3.5) : pen.p(f.at + 0.1, u + wU * 0.5, z + 3.5);
  pen.g.fillStyle(0x6b737d, 1);
  pen.g.fillCircle(c.x, c.y, 2.3);
  pen.g.fillStyle(0xcfd6dd, 1);
  pen.g.fillCircle(c.x, c.y, 0.9);
  pen.g.lineStyle(0.8, 0xa9b1ba, 0.8);
  pen.g.strokeCircle(c.x, c.y, 3.4);
  pen.g.fillStyle(0xffffff, 0.7);
  pen.g.fillCircle(c.x - 1.2, c.y - 1.4, 0.6);
}

/** Round water tank (toren) on a steel stand. Needs a 0.34 square. */
export function toren(pen: Pen, x: number, y: number, z: number, color: number): void {
  const legs: [number, number][] = [[0.02, 0.02], [0.3, 0.02], [0.02, 0.3], [0.3, 0.3]];
  for (const [dx, dy] of legs) pen.box(x + dx, y + dy, x + dx + 0.03, y + dy + 0.03, z, 14, { top: 0x5b636e });
  const a = pen.p(x + 0.03, y + 0.31, z + 4);
  const b = pen.p(x + 0.32, y + 0.31, z + 12);
  pen.line(a, b, 0x5b636e, 0.9, 0.8);
  pen.line(pen.p(x + 0.03, y + 0.31, z + 12), pen.p(x + 0.32, y + 0.31, z + 4), 0x5b636e, 0.9, 0.8);
  pen.box(x, y, x + 0.34, y + 0.34, z + 14, 1.8, { top: 0x6b737d });
  cylinder(pen, x + 0.17, y + 0.17, z + 15.8, 8.5, 13, color);
}

/** An upright cylinder (tank/drum) standing at a grid point. */
export function cylinder(pen: Pen, gx: number, gy: number, z: number, rpx: number, hpx: number, color: number): void {
  const c = pen.p(gx, gy, z);
  const g = pen.g;
  g.fillStyle(shade(color, 0.85), 1);
  g.fillEllipse(c.x, c.y, rpx * 2, rpx);
  g.fillStyle(color, 1);
  g.fillRect(c.x - rpx, c.y - hpx, rpx * 2, hpx);
  g.fillStyle(shade(color, 1.22), 1);
  g.fillRect(c.x - rpx * 0.62, c.y - hpx, rpx * 0.32, hpx);
  g.fillStyle(shade(color, 0.72), 1);
  g.fillRect(c.x + rpx * 0.45, c.y - hpx, rpx * 0.55, hpx);
  g.lineStyle(0.9, shade(color, 0.7), 0.7);
  for (const t of [0.35, 0.68]) g.lineBetween(c.x - rpx, c.y - hpx * t, c.x + rpx, c.y - hpx * t);
  g.fillStyle(shade(color, 1.18), 1);
  g.fillEllipse(c.x, c.y - hpx, rpx * 2, rpx);
  g.fillStyle(shade(color, 1.35), 1);
  g.fillEllipse(c.x, c.y - hpx - 0.5, rpx * 1.1, rpx * 0.55);
}

// ------------------------------------------------------------------- yard bits

export function pot(pen: Pen, x: number, y: number, leaf: number, big = false): void {
  pen.box(x, y, x + 0.14, y + 0.14, 0, 4, { top: 0xc8633f });
  pen.box(x - 0.01, y - 0.01, x + 0.15, y + 0.15, 3.2, 1.4, { top: 0xe08a5e });
  pen.circle(x + 0.07, y + 0.07, big ? 10 : 8, big ? 5.5 : 4, leaf);
  pen.circle(x + 0.03, y + 0.05, big ? 11 : 9.5, big ? 4 : 3, shade(leaf, 0.88));
  pen.circle(x + 0.1, y + 0.09, big ? 11 : 9.5, big ? 4 : 3, shade(leaf, 1.05));
  pen.circle(x + 0.05, y + 0.06, big ? 12 : 10, big ? 3.5 : 2.6, shade(leaf, 1.25));
  const bl = pen.p(x + 0.1, y + 0.05, big ? 13 : 11);
  pen.g.fillStyle(0xff8fb0, 1);
  pen.g.fillCircle(bl.x, bl.y, 1.3);
  pen.g.fillStyle(0xfff0a0, 1);
  pen.g.fillCircle(bl.x, bl.y, 0.5);
}

/** Parked motorbike, long axis along gx. */
export function motorbike(pen: Pen, x: number, y: number, color: number): void {
  pen.quad(x - 0.05, y - 0.05, x + 0.75, y + 0.2, 0x000000, 0, 0.14);
  pen.ellipse(x + 0.08, y + 0.08, 6, 6, 0x23232b, 1, 3);
  pen.ellipse(x + 0.62, y + 0.08, 6, 6, 0x23232b, 1, 3);
  pen.box(x + 0.1, y + 0.02, x + 0.6, y + 0.14, 4, 6, { top: 0x2d2a3e, left: color, right: shade(color, 0.8) });
  pen.box(x + 0.5, y + 0.03, x + 0.62, y + 0.13, 6, 8, { top: 0xd9dde3 });
}

/** A small hatchback/MPV, long axis along gx (0.95 x 0.42). */
export function car(pen: Pen, x: number, y: number, color: number): void {
  pen.quad(x - 0.04, y - 0.04, x + 1.0, y + 0.46, 0x000000, 0, 0.16);
  pen.box(x, y, x + 0.95, y + 0.42, 1.5, 6.5, { top: shade(color, 1.1), left: color, right: shade(color, 0.78) });
  pen.box(x + 0.2, y + 0.03, x + 0.72, y + 0.39, 8, 5, { top: shade(color, 1.1), left: shade(color, 1.05), right: shade(color, 0.75) });
  pen.leftPanel(y + 0.39, x + 0.24, x + 0.68, 8.8, 12.2, 0x8fd0ee);
  pen.rightPanel(x + 0.72, y + 0.07, y + 0.35, 8.8, 12.2, 0x6aa8c8);
  pen.rightPanel(x + 0.95, y + 0.05, y + 0.12, 3.5, 5.5, 0xfff2a8);
  pen.rightPanel(x + 0.95, y + 0.3, y + 0.37, 3.5, 5.5, 0xfff2a8);
  for (const dx of [0.2, 0.75]) pen.ellipse(x + dx, y + 0.42, 6.5, 5, 0x23232b, 1, 2);
}

/** A tiled floor: base colour plus a faint grid. */
export function tiles(pen: Pen, x0: number, y0: number, x1: number, y1: number, z: number, base: number, line: number, step = 0.2): void {
  pen.quad(x0, y0, x1, y1, base, z);
  for (let x = x0 + step; x < x1 - 0.01; x += step) pen.line(pen.p(x, y0, z), pen.p(x, y1, z), line, 0.8, 0.5);
  for (let y = y0 + step; y < y1 - 0.01; y += step) pen.line(pen.p(x0, y, z), pen.p(x1, y, z), line, 0.8, 0.5);
}

/** Glass curtain wall on a face: floor spandrels, mullions and reflection streaks. */
export function curtain(
  pen: Pen,
  f: Face,
  a: number,
  b: number,
  z0: number,
  z1: number,
  glass: number,
  frame: number,
  o: { floor?: number; mull?: number; ribbon?: boolean } = {},
): void {
  const fl = o.floor ?? 12;
  const mull = o.mull ?? 0.5;
  slab(pen, f, a, b, z0, z1, glass);
  // lighter upper half gives the glass some depth
  slab(pen, f, a, b, (z0 + z1) / 2, z1, shade(glass, 1.08), 0.6);
  for (let z = z0 + fl * 0.55; z < z1 - 1; z += fl) slab(pen, f, a, b, z, z + (o.ribbon ? 4.6 : 2.4), frame);
  if (!o.ribbon) {
    for (let u = a + mull; u < b - 0.05; u += mull) pen.line(fp(pen, f, u, z0), fp(pen, f, u, z1), tone(f, frame), 0.9, 0.75);
  }
  const L = b - a;
  const sk = Math.min(0.16 * L, 0.4);
  for (const t of [0.2, 0.58]) {
    const u = a + L * t;
    const m = (v: number) => Math.min(b, v);
    pen.poly([fp(pen, f, u, z0), fp(pen, f, m(u + L * 0.1), z0), fp(pen, f, m(u + L * 0.1 + sk), z1), fp(pen, f, m(u + sk), z1)], 0xffffff, 0.14);
  }
}
