/**
 * Draw routines for the characterful town building types: colonial, art deco,
 * warehouse, pecinan shophouse, café, Balinese villa, joglo and bale. Shared
 * by kit.ts and variants.ts; every shape stays inside the asset footprint.
 */

import { awning, cylinder, door, fp, lettering, onX, onY, pot, rollDoor, slab, win } from "./bldparts";
import { shade, type Pen } from "./iso";

// ==================================================================== colonial

export interface ColonialSpec {
  w: number;
  /** Depth of the main block. */
  d: number;
  /** Footprint depth (the portico sits in the difference). */
  fd: number;
  h: number;
  wall: number;
  trim: number;
  roof: number;
  roofH: number;
  porch: boolean;
}

/** Dutch-colonial hall: raised plinth, tall shuttered windows, columned portico with pediment, hip roof. */
export function drawColonial(pen: Pen, s: ColonialSpec): void {
  const { w, d, fd, h, wall, trim } = s;
  const front = onY(d - 0.1);
  const side = onX(w - 0.1);
  pen.quad(0, 0, w, fd, 0x000000, 0, 0.12);
  pen.quad(0, d, w, fd, 0xd9d4c8, 0, 0.7);
  pen.box(0, 0, w, d, 0, 6, { top: 0xd9d4c8, left: 0xcfc9ba, right: 0xaaa595 });
  pen.box(0.1, 0.1, w - 0.1, d - 0.1, 6, h - 6, { top: wall, left: wall, right: shade(wall, 0.84) });
  slab(pen, front, 0.3, w - 0.3, 6, 8, shade(wall, 0.9));
  slab(pen, side, 0.3, d - 0.3, 6, 8, shade(wall, 0.9));
  const floors = Math.max(1, Math.floor((h - 12) / 22));
  const n = Math.max(1, Math.floor((w - 0.5) / 0.75));
  const a0 = (w - n * 0.75) / 2 + 0.15;
  for (let k = 0; k < floors; k++) {
    const z0 = 11 + k * 22;
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 0.75;
      if (s.porch && k === 0 && a + 0.45 > w / 2 - 0.5 && a < w / 2 + 0.5) continue;
      // louvred shutters either side of a white-framed window, pediment-like hood above
      slab(pen, front, a - 0.13, a - 0.02, z0 - 1, z0 + 15, trim);
      slab(pen, front, a + 0.47, a + 0.58, z0 - 1, z0 + 15, trim);
      win(pen, front, a, a + 0.45, z0, z0 + 14, { sill: true });
      slab(pen, front, a - 0.14, a + 0.59, z0 + 15.5, z0 + 17.2, 0xffffff);
    }
    for (let a = 0.35; a + 0.4 <= d - 0.35; a += 0.8) {
      slab(pen, side, a - 0.1, a, z0 - 1, z0 + 15, shade(trim, 0.9));
      slab(pen, side, a + 0.4, a + 0.5, z0 - 1, z0 + 15, shade(trim, 0.9));
      win(pen, side, a, a + 0.4, z0, z0 + 14);
    }
  }
  pen.hipRoof(0, 0, w, d, h, s.roofH, s.roof);
  // a small roof vent on the ridge
  pen.box(w / 2 - 0.2, d / 2 - 0.2, w / 2 + 0.2, d / 2 + 0.2, h + s.roofH * 1.1, 5, { top: shade(s.roof, 1.1), left: shade(s.roof, 1.05), right: shade(s.roof, 0.8) });
  if (s.porch) {
    const [pa, pb] = [w / 2 - 0.85, w / 2 + 0.85];
    door(pen, front, w / 2 - 0.35, w / 2 + 0.35, 7, 28, trim, true);
    pen.box(pa, d, pb, fd - 0.02, 0, 5, { top: 0xe8e2d4, left: 0xd9d4c8, right: 0xaaa595 });
    pen.box(pa + 0.18, fd - 0.3, pb - 0.18, fd - 0.02, 5, 1, { top: 0xcfc9ba });
    for (const x of [pa + 0.08, pa + 0.5, pb - 0.6, pb - 0.18]) {
      pen.box(x, fd - 0.2, x + 0.12, fd - 0.08, 5, 28, { top: 0xffffff, left: 0xffffff, right: 0xd8d4c8 });
    }
    pen.box(pa, d + 0.05, pb, fd, 33, 2.5, { top: 0xf4efe4, left: 0xf2ede2, right: 0xc9c3b2 });
    pen.gableRoof(pa - 0.02, d - 0.02, pb + 0.02, fd, 35.5, 9, s.roof, wall);
  }
}

// ==================================================================== art deco

/** Art deco block: stepped massing, vertical fins, a gilded sunburst entrance, a lit spire. */
export function drawArtDeco(pen: Pen, body: number, w: number, d: number, h: number): void {
  const gold = 0xd9b45a;
  const dark = 0x2d4a5a;
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  const tiers: [number, number, number, number][] = [
    [0, 0, 44, 0],
    [0.2, 44, 70, 0.2],
    [0.55, 70, h + 14, 0.55],
  ];
  for (const [ins, z0, z1] of tiers) {
    const [x0, y0, x1, y1] = [ins, ins, w - ins, d - ins];
    pen.box(x0, y0, x1, y1, z0, z1 - z0, { top: shade(body, 1.08), left: body, right: shade(body, 0.8) });
    const f = onY(y1);
    const g = onX(x1);
    const m = 0.28;
    // tall narrow windows between pilasters
    for (const [face, a, b] of [[f, x0 + m, x1 - m], [g, y0 + m, y1 - m]] as const) {
      for (let z = z0 + (z0 === 0 ? 28 : 6); z + 14 < z1 - 4; z += 18) {
        for (let u = a + 0.05; u + 0.2 <= b; u += 0.45) {
          slab(pen, face, u - 0.03, u + 0.23, z - 1, z + 15, gold);
          slab(pen, face, u, u + 0.2, z, z + 14, dark);
          slab(pen, face, u, u + 0.2, z + 9, z + 14, 0x6aa0b8);
        }
        slab(pen, face, a, b, z + 15, z + 17, shade(body, 0.86));
      }
      slab(pen, face, a - 0.04, b + 0.04, z1 - 3.4, z1 - 1.4, gold);
    }
  }
  // gilded sunburst entrance
  const f = onY(d);
  slab(pen, f, w / 2 - 0.55, w / 2 + 0.55, 3, 30, gold);
  slab(pen, f, w / 2 - 0.45, w / 2 + 0.45, 3, 27, dark);
  const c = [w / 2, 27];
  for (let i = 0; i <= 6; i++) pen.line(fp(pen, f, c[0] ?? 0, 5), fp(pen, f, (c[0] ?? 0) - 0.42 + i * 0.14, 27), gold, 0.9, 0.9);
  door(pen, f, w / 2 - 0.22, w / 2 + 0.22, 3, 17, 0x6b3f2a, true);
  // spire with a lit band
  const top = h + 14;
  pen.box(w / 2 - 0.3, d / 2 - 0.3, w / 2 + 0.3, d / 2 + 0.3, top, 12, { top: gold, left: gold, right: shade(gold, 0.8) });
  pen.box(w / 2 - 0.05, d / 2 - 0.05, w / 2 + 0.05, d / 2 + 0.05, top + 12, 20, { top: 0xf2e2a8 });
  pen.circle(w / 2, d / 2, top + 33, 1.8, 0xfff2a8);
}

// =================================================================== warehouse

/** Gudang: corrugated cladding, loading dock with roller doors, high windows, ridge ventilators. */
export function drawWarehouse(pen: Pen, w: number, d: number, h: number, roof: number): void {
  const bd = d - 0.4;
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.quad(0, bd, w, d, 0xaeb3ba);
  pen.box(0.1, 0.1, w - 0.1, bd, 0, h, { top: 0xc4ccd5, left: 0xc9d0d8, right: 0xa3acb6 });
  const f = onY(bd);
  const g = onX(w - 0.1);
  for (let a = 0.3; a < w - 0.3; a += 0.2) slab(pen, f, a, a + 0.04, 8, h - 7, 0xaab3bd);
  for (let a = 0.3; a < bd - 0.3; a += 0.2) slab(pen, g, a, a + 0.04, 8, h - 7, 0xaab3bd);
  slab(pen, f, 0.3, w - 0.3, 0, 8, 0x9aa3ad);
  slab(pen, g, 0.3, bd - 0.3, 0, 8, 0x9aa3ad);
  // high-level windows
  for (let a = 0.5; a + 0.5 < w - 0.3; a += 0.8) slab(pen, f, a, a + 0.5, h - 22, h - 12, 0x8fc3dd);
  for (let a = 0.5; a + 0.5 < bd - 0.3; a += 0.8) slab(pen, g, a, a + 0.5, h - 22, h - 12, 0x6aa8c8);
  // loading dock platform and roller doors
  pen.box(0.25, bd, w - 0.25, d - 0.02, 0, 7, { top: 0xaeb3ba, left: 0x9aa3ad, right: 0x7b8591 });
  for (let i = 0; i < 3; i++) {
    const a = 0.7 + i * 1.4;
    if (a + 1 > w - 0.4) break;
    rollDoor(pen, f, a, a + 1, 7, 34, i === 1 ? 0xf2c43d : 0xd9484f);
    slab(pen, f, a + 0.2, a + 0.8, 38, 44, 0xffffff);
    lettering(pen, f, a + 0.28, a + 0.72, 39.5, 42.5, 0x3a3a44, i + 3);
    pen.box(a + 0.1, d - 0.06, a + 0.2, d - 0.02, 0, 7, { top: 0xf2c43d });
    pen.box(a + 0.8, d - 0.06, a + 0.9, d - 0.02, 0, 7, { top: 0xf2c43d });
  }
  // small office door at the side
  door(pen, g, 0.5, 0.9, 0, 18, 0x2f5f8f);
  pen.gableRoof(0, 0, w, bd + 0.05, h, 18, roof, 0xc4ccd5);
  // turbine ventilators along the ridge
  for (const a of [0.9, w / 2, w - 0.9]) {
    const c = pen.p(a, bd / 2, h + 20);
    pen.g.fillStyle(0xe8ecef, 1);
    pen.g.fillEllipse(c.x, c.y - 4, 8, 9);
    pen.g.fillStyle(0xaab3bd, 1);
    pen.g.fillRect(c.x - 0.8, c.y, 1.6, 3);
    pen.g.lineStyle(0.9, 0x7b8591, 0.8);
    pen.g.lineBetween(c.x - 3.5, c.y - 4, c.x + 3.5, c.y - 4);
  }
}

// ==================================================================== pecinan

/** Chinese shophouse: red facade, gold plaque and door, lanterns, moon window, glazed roof with swallow-tail ridge. */
export function drawPecinan(pen: Pen, w: number, d: number, h: number, wall: number): void {
  const green = 0x2f8f5a;
  const front = onY(d);
  const side = onX(w);
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.box(0, 0, w, d, 0, h, { top: shade(wall, 1.08), left: wall, right: shade(wall, 0.78) });
  slab(pen, front, 0.25, w - 0.25, 0, 3, 0x7a5a42);
  slab(pen, front, 0.25, w - 0.25, 25, 27, 0xe8b04a);
  // ground floor: gold-studded double door, couplets, plaque
  door(pen, front, w / 2 - 0.45, w / 2 + 0.45, 3, 21, 0x8a1f1c, true);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) pen.circle(w / 2 - 0.3 + i * 0.12, d, 6 + j * 4.5, 1, 0xe8b04a);
  for (const a of [0.34, w - 0.5]) {
    slab(pen, front, a, a + 0.16, 4, 22, 0xd9302c);
    slab(pen, front, a + 0.05, a + 0.11, 7, 10, 0xe8b04a);
    slab(pen, front, a + 0.05, a + 0.11, 13, 16, 0xe8b04a);
  }
  slab(pen, front, w / 2 - 0.7, w / 2 + 0.7, 28, 36, 0x5a2c16);
  slab(pen, front, w / 2 - 0.66, w / 2 + 0.66, 28.8, 35.2, 0xe8b04a);
  lettering(pen, front, w / 2 - 0.5, w / 2 + 0.5, 30.5, 33.5, 0xb8261f, 11);
  // upper floor: moon window and red lattice balcony
  const mc = fp(pen, front, w / 2, 42);
  pen.g.fillStyle(0xe8b04a, 1);
  pen.g.fillCircle(mc.x, mc.y, 7);
  pen.g.fillStyle(0xc9302c, 1);
  pen.g.fillCircle(mc.x, mc.y, 5.6);
  pen.g.fillStyle(0xf2d57a, 1);
  pen.g.fillCircle(mc.x, mc.y, 4.4);
  pen.g.lineStyle(0.9, 0xb8261f, 0.8);
  pen.g.lineBetween(mc.x - 4.4, mc.y, mc.x + 4.4, mc.y);
  pen.g.lineBetween(mc.x, mc.y - 4.4, mc.x, mc.y + 4.4);
  for (const a of [0.45, w - 0.95]) win(pen, front, a, a + 0.5, 33, 43, { glass: 0xf2c46b, frame: 0xe8b04a });
  for (let a = 0.4; a + 0.4 < d - 0.3; a += 0.8) win(pen, side, a, a + 0.4, 28, 40, { glass: 0xf2c46b, frame: 0xe8b04a });
  // lanterns
  for (const a of [0.7, w - 0.7]) {
    pen.line(pen.p(a, d - 0.05, 26), pen.p(a, d - 0.05, 23), 0x5a2c16, 1);
    pen.circle(a, d - 0.05, 20, 3.8, 0xd9302c);
    pen.circle(a - 0.02, d - 0.05, 21, 1.4, 0xff7a6a);
    pen.line(pen.p(a, d - 0.05, 16), pen.p(a, d - 0.05, 13), 0xe8b04a, 1);
  }
  // glazed-tile hip roof with upturned eave corners and swallow-tail ridge ends
  pen.hipRoof(0, 0, w, d, h, 16, green);
  const top = h + 16 * 1.15;
  const a = pen.p(d / 2, d / 2, top);
  const b = pen.p(w - d / 2, d / 2, top);
  const horn = (p: { x: number; y: number }, s: 1 | -1) => {
    pen.poly([{ x: p.x, y: p.y + 1 }, { x: p.x + s * 4, y: p.y + 2 }, { x: p.x + s * 9, y: p.y - 3 }, { x: p.x + s * 11, y: p.y - 10 }, { x: p.x + s * 7, y: p.y - 6 }, { x: p.x + s * 3, y: p.y - 3 }], 0x3fa66a);
    pen.line({ x: p.x + s * 3, y: p.y - 2 }, { x: p.x + s * 10, y: p.y - 9 }, 0xe8b04a, 1);
  };
  horn(a, -1);
  horn(b, 1);
  for (const [x, y] of [[0, d], [w, d], [w, 0]] as const) {
    const p = pen.p(x, y, h);
    const s = x > 0 ? 1 : -1;
    pen.poly([{ x: p.x, y: p.y + 1 }, { x: p.x + s * 5, y: p.y - 1 }, { x: p.x + s * 8, y: p.y - 6 }, { x: p.x + s * 4, y: p.y - 2 }], 0x3fa66a);
  }
}

// ======================================================================== café

/** Small café: glass shopfront, striped awning, string-lit terrace with a table and chairs, chalkboard, rooftop planter. */
export function drawCafe(pen: Pen, w: number, d: number, h: number, awn: number): void {
  const by = d - 0.6;
  const front = onY(by);
  const side = onX(w - 0.1);
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.quad(0, by, w, d, 0xd9cfc0);
  pen.box(0.1, 0.1, w - 0.1, by, 0, h, { top: 0x5b4a3e, left: 0xf2e6d4, right: 0xd8c8b0 });
  slab(pen, front, 0.3, w - 0.3, 0, 3, 0x8a6a4a);
  slab(pen, front, 0.3, w - 0.3, 22, 25, 0x4a3b33);
  lettering(pen, front, 0.55, w - 0.55, 23, 24.2, 0xf2e6d4, 7);
  // big shopfront window with timber frame, plus the door
  slab(pen, front, 0.28, 1.22, 5, 20, 0x8a6a4a);
  slab(pen, front, 0.33, 1.17, 6, 19, 0x8fd3ff);
  slab(pen, front, 0.75 - 0.012, 0.75 + 0.012, 6, 19, 0x8a6a4a);
  door(pen, front, 1.4, 1.78, 3, 19, 0x6b3f2a);
  win(pen, side, 0.3, 0.9, 8, 20, { sill: false });
  awning(pen, 0.2, w - 0.2, by, 21, 0.4, 4, awn, 0xffffff);
  // rooftop planter hedge
  pen.box(0.2, 0.2, w - 0.2, 0.5, h, 4, { top: 0x6b4a30 });
  for (const [a, c] of [[0.5, 0x5cb85c], [1.0, 0x86d66b], [1.5, 0x5cb85c]] as const) pen.circle(a, 0.35, h + 7, 4.5, c);
  // terrace: chalkboard, small round table, two chairs
  pen.box(1.55, d - 0.3, 1.8, d - 0.2, 0, 9, { top: 0x2d3a33, left: 0x2d3a33, right: 0x1f2a25 });
  slab(pen, onY(d - 0.2), 1.58, 1.77, 3, 8, 0xf2e6d4);
  cylinder(pen, 0.7, d - 0.28, 4, 4.5, 4, 0xc98b4e);
  for (const a of [0.4, 0.95]) pen.box(a, d - 0.36, a + 0.13, d - 0.23, 0, 5, { top: awn, left: awn, right: shade(awn, 0.8) });
  pot(pen, 0.15, d - 0.3, 0x4f9a48, true);
}

// ================================================================ Balinese villa

/** Balinese villa: cream walls, glass sliding doors, alang-alang roof on timber posts, pool deck with loungers. */
export function drawVilla(pen: Pen, w: number, d: number): void {
  pen.quad(0, 0, w, d, 0x000000, 0, 0.12);
  pen.quad(0, 0, w, d, 0x8fcf6a, 0, 0.9);
  // pool, deck and coping
  pen.quad(0.25, 2.55, 3.45, 3.85, 0xd9c7a0);
  pen.quad(0.4, 2.7, 3.3, 3.7, 0xf2ead8);
  pen.quad(0.5, 2.8, 3.2, 3.6, 0x4fc3e8);
  pen.quad(0.7, 2.95, 1.8, 3.1, 0xbfeaff, 0, 0.8);
  pen.quad(2.2, 3.2, 3.0, 3.35, 0x7fd8f2, 0, 0.8);
  // stone path
  for (let i = 0; i < 4; i++) pen.quad(3.55, 0.5 + i * 0.6, 3.9, 0.8 + i * 0.6, 0xb5ae9d, 0, 0.9);
  // house: stone plinth, cream walls, glass doors
  pen.box(0.3, 0.3, 3.7, 2.3, 0, 4, { top: 0xaaa595, left: 0xb5ae9d, right: 0x8f8a7b });
  pen.box(0.4, 0.4, 3.6, 2.2, 4, 22, { top: 0xffffff, left: 0xf7f4ee, right: 0xdcd6cc });
  const f = onY(2.2);
  for (const [a, b] of [[0.7, 1.7], [2.3, 3.3]] as const) {
    slab(pen, f, a - 0.05, b + 0.05, 5, 24, 0x6b3f2a);
    slab(pen, f, a, b, 6, 23, 0x8fd3ff);
    slab(pen, f, (a + b) / 2 - 0.015, (a + b) / 2 + 0.015, 6, 23, 0x6b3f2a);
  }
  slab(pen, f, 1.85, 2.15, 5, 22, 0xc98b4e);
  for (let z = 7; z < 22; z += 3) slab(pen, f, 1.85, 2.15, z, z + 0.5, 0x8a5a3c);
  win(pen, onX(3.6), 0.7, 1.5, 10, 22, { frame: 0xc98b4e });
  // alang-alang roof, then the timber posts under its front overhang
  pen.hipRoof(0, 0, w, 2.6, 26, 24, 0xc9a15a);
  for (const x of [0.5, 1.5, 2.5, 3.5]) pen.box(x, 2.3, x + 0.1, 2.4, 4, 22, { top: 0x8a5a3c, left: 0x8a5a3c, right: 0x6b3f2a });
  // loungers
  for (const a of [0.8, 1.45]) {
    pen.box(a, 2.62, a + 0.5, 2.78, 0, 3, { top: 0xffffff, left: 0xf2ece0, right: 0xd8d2c4 });
    pen.box(a, 2.62, a + 0.12, 2.78, 3, 4, { top: 0xffffff });
  }
  // frangipani and a palm
  const t = pen.p(3.5, 3.5, 0);
  pen.g.fillStyle(0x8a6a4a, 1);
  pen.g.fillRect(t.x - 1.6, t.y - 26, 3.2, 26);
  pen.g.fillStyle(0x6cbf4f, 1);
  pen.g.fillCircle(t.x - 7, t.y - 30, 9);
  pen.g.fillCircle(t.x + 7, t.y - 32, 9);
  pen.g.fillStyle(0xffffff, 1);
  for (const [dx, dy] of [[-9, -33], [5, -37], [9, -28], [-3, -25]] as const) pen.g.fillCircle(t.x + dx, t.y + dy, 2);
}

// ==================================================================== joglo/bale

/** Joglo pendopo: stone umpak, carved timber posts, inner back wall, stepped brunjung roof with a gold finial. */
export function drawJoglo(pen: Pen, w: number, roof: number): void {
  const d = w;
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.box(0.05, 0.05, w - 0.05, d - 0.05, 0, 6, { top: 0xd6c3a0, left: 0xb8a684, right: 0x948565 });
  // steps at the front centre
  pen.box(w / 2 - 0.5, d - 0.15, w / 2 + 0.5, d - 0.02, 0, 3, { top: 0xc9b89a });
  // carved back and side walls seen from inside
  slab(pen, onY(0.3), 0.4, w - 0.4, 6, 30, 0x5a3a26);
  for (let a = 0.5; a < w - 0.45; a += 0.35) slab(pen, onY(0.3), a, a + 0.22, 9, 27, a % 0.7 < 0.35 ? 0x7a4a2c : 0x6b3f2a);
  slab(pen, onY(0.3), w / 2 - 0.3, w / 2 + 0.3, 6, 24, 0x3a2418);
  slab(pen, onX(0.3), 0.4, d - 0.4, 6, 24, 0x4a2f1e);
  pen.quad(0.4, 0.4, w - 0.4, d - 0.4, 0xe9dcc0, 6.5);
  // posts on stone bases: four tall soko guru at the centre, a ring around the edge
  const post = (x: number, y: number, hh: number) => {
    pen.box(x - 0.04, y - 0.04, x + 0.17, y + 0.17, 6, 2.5, { top: 0x8f8a7b });
    pen.box(x, y, x + 0.12, y + 0.12, 8.5, hh, { top: 0x6b3f2a, left: 0x8a5a3c, right: 0x5a3a26 });
  };
  const cx = w / 2;
  for (const x of [cx - 0.5, cx + 0.38]) for (const y of [cx - 0.5, cx + 0.38]) post(x, y, 30);
  const ring: number[] = [0.4, w / 2 - 0.06, w - 0.52];
  for (const x of ring) for (const y of ring) if (x !== ring[1] || y !== ring[1]) post(x, y, 26);
  // roof: wide skirt, middle tier, steep brunjung
  pen.hipRoof(0, 0, w, d, 36, 12, roof);
  pen.hipRoof(w * 0.2, d * 0.2, w * 0.8, d * 0.8, 44, 22, shade(roof, 0.95));
  pen.hipRoof(w * 0.34, d * 0.34, w * 0.66, d * 0.66, 58, 28, shade(roof, 0.88));
  const t = pen.p(w / 2, d / 2, 58 + 28 * 1.15);
  pen.g.fillStyle(0xe8c25a, 1);
  pen.g.fillCircle(t.x, t.y - 3, 2.6);
  pen.g.fillRect(t.x - 0.6, t.y - 10, 1.2, 8);
}

/** Bale bengong: stone-and-brick plinth with steps, carved posts, thick alang-alang roof with a gilded ridge. */
export function drawBale(pen: Pen, w: number): void {
  const d = w;
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.box(0.05, 0.05, w - 0.05, d - 0.05, 0, 10, { top: 0x9a8f7e, left: 0x8d8272, right: 0x766c5e });
  slab(pen, onY(d - 0.05), 0.2, w - 0.2, 2, 4, 0xb5523b);
  slab(pen, onX(w - 0.05), 0.2, d - 0.2, 2, 4, 0xb5523b);
  slab(pen, onY(d - 0.05), 0.2, w - 0.2, 7, 8.5, 0x6f6658);
  pen.box(w / 2 - 0.3, d - 0.2, w / 2 + 0.3, d - 0.03, 0, 4, { top: 0xaaa090 });
  pen.quad(0.35, 0.35, w - 0.35, d - 0.35, 0xc79a6b, 10.5);
  for (const x of [0.3, w - 0.5]) {
    for (const y of [0.3, d - 0.5]) {
      pen.box(x, y, x + 0.2, y + 0.2, 10.5, 24, { top: 0xb5523b, left: 0xb5523b, right: 0x8f3f2c });
      slab(pen, x < w / 2 ? onY(y + 0.2) : onY(y + 0.2), x + 0.03, x + 0.17, 14, 16, 0xe8c25a);
      slab(pen, onY(y + 0.2), x + 0.03, x + 0.17, 26, 28, 0xe8c25a);
    }
  }
  pen.hipRoof(0, 0, w, d, 34, 34, 0xb08a4a);
  const g = pen.g;
  g.lineStyle(1, 0x8a6a35, 0.6);
  for (let i = 1; i < 5; i++) {
    const a = pen.p(0 + i * 0.25, d - i * 0.25, 34 + i * 6.5);
    const b = pen.p(w - i * 0.25, d - i * 0.25, 34 + i * 6.5);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  const t = pen.p(w / 2, d / 2, 34 + 34 * 1.15);
  g.fillStyle(0xe8c25a, 1);
  g.fillCircle(t.x, t.y - 3, 2.4);
  g.fillRect(t.x - 0.6, t.y - 9, 1.2, 7);
}

