/**
 * Draw routines for the Kemang buildings (cafés, walled villa, Kem Chicks,
 * Kemang Village tower, Lippo Mall, beach cottage). jakarta.ts wraps them in
 * `bld` with the original keys and footprints.
 */

import { acUnit, awning, curtain, door, fp, lettering, onX, onY, pot, rail, signBoard, slab, win } from "./bldparts";
import { puffyDome } from "./chibi";
import { shade, type Pen } from "./iso";

function ball(pen: Pen, gx: number, gy: number, z: number, r: number, c: number): void {
  pen.circle(gx, gy, z, r, c);
  pen.circle(gx - 0.03, gy, z + r * 0.5, r * 0.5, shade(c, 1.25));
}

// ================================================================ Kemang cafés

export function drawKemangCafe(pen: Pen, style: 0 | 1 | 2): void {
  const [w, d] = [4, 3];
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.box(0, 0, w, d, 0, 3, { top: 0xd2cfc6 });
  if (style === 0) {
    // tropical modern: grey concrete box, black-framed glass, timber screen, roof garden
    const by = d - 0.4;
    pen.box(0.1, 0.1, w - 0.1, by, 3, 44, { top: 0xb9bcbf, left: 0xc4c7ca, right: 0xa2a6aa });
    const f = onY(by);
    curtain(pen, f, 0.3, 2.6, 5, 27, 0x9fd3e6, 0x2d2a33, { floor: 22, mull: 0.55 });
    for (let a = 2.7; a < w - 0.3; a += 0.15) slab(pen, f, a, a + 0.08, 5, 46, 0xb07a48);
    slab(pen, f, 2.65, w - 0.25, 27, 30, 0x8a5a3c);
    for (let a = 0.3; a < by - 0.3; a += 0.15) slab(pen, onX(w - 0.1), a, a + 0.08, 28, 46, 0xb07a48);
    curtain(pen, onX(w - 0.1), 0.3, by - 0.3, 5, 26, 0x9fd3e6, 0x2d2a33, { floor: 21, mull: 0.55 });
    slab(pen, f, 0.3, 2.6, 28, 31, 0x2d2a33);
    lettering(pen, f, 0.5, 2.3, 32, 37, 0xf4f6f8, 21);
    for (let a = 0.3; a < w - 0.3; a += 0.55) ball(pen, a + 0.25, by / 2, 51, 6.5, 0x58b04a);
    pen.box(0.2, by, w - 0.2, d, 3, 1, { top: 0xb07a48 });
    pot(pen, 0.3, by + 0.2, 0x4f9a48, true);
    pot(pen, 3.4, by + 0.2, 0x6cbf4f, true);
  } else if (style === 1) {
    // whitewashed brick villa with a dark gabled roof, shutters and a terrace
    const by = d - 0.7;
    pen.box(0.1, 0.1, w - 0.1, by, 3, 40, { top: 0xf6f3ea, left: 0xf3efe4, right: 0xd8d2c4 });
    const f = onY(by);
    for (let z = 7; z < 40; z += 4) slab(pen, f, 0.3, w - 0.3, z, z + 0.5, 0xe2dccd);
    for (const a of [0.5, 2.2]) {
      slab(pen, f, a - 0.18, a - 0.05, 4, 32, 0x3a3a40);
      slab(pen, f, a + 1.35, a + 1.48, 4, 32, 0x3a3a40);
      win(pen, f, a, a + 1.3, 6, 30, { frame: 0x2d3640, glass: 0xf2d39a });
    }
    win(pen, onX(w - 0.1), 0.4, 1.6, 12, 30, { frame: 0x2d3640, glass: 0xd9b77a });
    pen.gableRoof(0, 0, w, by + 0.1, 43, 22, 0x3a3a40, 0xf3efe4);
    pen.box(0.1, by, w - 0.1, d, 3, 2, { top: 0xb07a48 });
    for (const a of [0.8, 2.6]) {
      const q = pen.p(a, d - 0.3, 3);
      puffyDome(pen.g, q.x, q.y - 26, 16, 7, 8, 0xf6efe0, [0xffffff, 0x2f7fd8]);
      pen.g.fillStyle(0xd9dde3, 1);
      pen.g.fillRect(q.x - 1, q.y - 26, 2, 26);
    }
    pot(pen, 3.5, d - 0.3, 0x4f9a48);
  } else {
    // industrial: black steel frame, full glazing, roof deck with railing and festoon lights
    const by = d - 0.2;
    pen.box(0.1, 0.1, w - 0.1, by, 3, 50, { top: 0x4a4652, left: 0x3a3640, right: 0x2d2a33 });
    const f = onY(by);
    curtain(pen, f, 0.25, w - 0.25, 5, 46, 0xf2d39a, 0x1f1d24, { floor: 20, mull: 0.6 });
    curtain(pen, onX(w - 0.1), 0.25, by - 0.25, 5, 46, 0xd9b77a, 0x1f1d24, { floor: 20, mull: 0.6 });
    slab(pen, f, 0.2, w - 0.2, 25, 27, 0x2d2a33);
    signBoard(pen, f, 0.8, 3, 36, 43, 0x2d2a33, 0xf07fb0, 31);
    pen.quad(0.2, 0.2, w - 0.2, by - 0.2, 0xb07a48, 53);
    for (let a = 0.3; a < w - 0.2; a += 0.3) pen.quad(a, 0.2, a + 0.03, by - 0.2, 0x8a5a3c, 53.2);
    for (let a = 0.2; a <= w - 0.2; a += 0.4) pen.box(a, by - 0.25, a + 0.05, by - 0.2, 53, 9, { top: 0x2d2a33 });
    pen.box(0.2, by - 0.25, w - 0.2, by - 0.2, 61, 1.5, { top: 0x2d2a33 });
    for (let a = 0.4; a < w - 0.3; a += 0.35) pen.circle(a, by - 0.22, 66 - Math.sin(((a - 0.4) / (w - 0.7)) * Math.PI) * 4, 1.8, 0xfff2a8);
    for (const a of [0.9, 2.6]) {
      const q = pen.p(a, 1.2, 53);
      puffyDome(pen.g, q.x, q.y - 20, 14, 6, 7, 0xf6efe0, [0xffffff, 0x2d2a33]);
      pen.g.fillStyle(0xd9dde3, 1);
      pen.g.fillRect(q.x - 1, q.y - 20, 2, 20);
    }
    for (const a of [0.6, 2, 3.4]) pen.box(a - 0.2, by, a + 0.2, d - 0.02, 3, 8, { top: 0xb07a48 });
  }
}

// ================================================================ walled villa

export function drawWalledVilla(pen: Pen, w: number, d: number, wallTone: number, roof: number | null): void {
  pen.quad(0, 0, w, d, 0x7fc85a);
  const wall = { top: shade(wallTone, 0.9), left: wallTone, right: shade(wallTone, 0.8) };
  const cap = { top: shade(wallTone, 1.08), left: shade(wallTone, 1.1), right: shade(wallTone, 0.9) };
  // the far walls first, so the house stands in front of them
  pen.box(0, 0, w, 0.25, 0, 22, wall);
  pen.box(0, 0, 0.25, d, 0, 22, wall);
  pen.box(0, 0, w, 0.29, 20, 3, cap);
  pen.box(0, 0, 0.29, d, 20, 3, cap);
  // pool, deck, coping and a path
  pen.quad(0.5, 3.5, 3.3, 5.3, 0xd9c7a0);
  pen.quad(0.7, 3.7, 3.1, 5.1, 0xf2ead8);
  pen.quad(0.8, 3.8, 3.0, 5.0, 0x4fc3e8);
  pen.quad(1.0, 4.0, 2.2, 4.2, 0xbfeaff, 0, 0.8);
  for (let i = 0; i < 3; i++) pen.quad(3.6, 3.6 + i * 0.55, 4.0, 3.9 + i * 0.55, 0xc9c4b8, 0, 0.9);
  // the house
  pen.box(1, 0.6, w - 0.6, 3.2, 0, 50, { top: 0xf7f4ee, left: 0xf3efe4, right: 0xd8d2c4 });
  const f = onY(3.2);
  slab(pen, f, 1.3, 3.4, 3, 26, 0x6b3f2a);
  curtain(pen, f, 1.35, 3.35, 4, 25, 0x7fb6d9, 0x6b3f2a, { floor: 21, mull: 0.5 });
  slab(pen, f, 1.3, w - 1.3, 26, 28, 0xe2dccd);
  win(pen, f, 3.7, 4.1, 33, 45, { grille: true });
  win(pen, f, 4.4, 4.8, 33, 45, { grille: true });
  win(pen, f, 1.5, 3.0, 33, 45, { glass: 0x7fb6d9 });
  win(pen, onX(w - 0.6), 1, 2.6, 28, 46, { glass: 0x5f96b9 });
  acUnit(pen, onX(w - 0.6), 0.9, 8, 0.3);
  if (roof === null) {
    pen.box(0.9, 0.5, w - 0.5, 3.3, 50, 4, { top: 0xd9dde3 });
    pen.box(0.9, 3.0, w - 0.5, 3.3, 54, 7, { top: 0xe8ecef, left: 0xf2f4f6, right: 0xcfd4da });
  } else {
    pen.hipRoof(0.8, 0.4, w - 0.4, 3.4, 50, 18, roof);
  }
  // loungers by the pool
  for (const a of [0.9, 1.5]) {
    pen.box(a, 3.35, a + 0.5, 3.5, 0, 3, { top: 0xffffff, left: 0xf2ece0, right: 0xd8d2c4 });
    pen.box(a, 3.35, a + 0.12, 3.5, 3, 4, { top: 0xffffff });
  }
  // the near walls, gate on the +gy side, pillars with lamps
  pen.box(w - 0.25, 0, w, d, 0, 22, wall);
  pen.box(w - 0.29, 0, w, d, 20, 3, cap);
  pen.box(0, d - 0.25, 1.4, d, 0, 22, wall);
  pen.box(4.2, d - 0.25, w, d, 0, 22, wall);
  pen.box(0, d - 0.29, 1.4, d, 20, 3, cap);
  pen.box(4.2, d - 0.29, w, d, 20, 3, cap);
  for (const x of [1.4, 4.1]) {
    pen.box(x - 0.05, d - 0.3, x + 0.15, d - 0.05, 0, 26, { top: cap.top, left: cap.left, right: cap.right });
    pen.circle(x + 0.05, d - 0.17, 30, 3, 0xfff2a8);
  }
  pen.box(1.55, d - 0.2, 4.1, d - 0.05, 0, 18, { top: 0x2d2a33, left: 0x3a3640, right: 0x2d2a33 });
  for (let a = 1.6; a < 4.1; a += 0.2) pen.leftPanel(d - 0.04, a, a + 0.06, 2, 17, 0x5b636e);
  slab(pen, onY(d - 0.04), 1.6, 4.1, 8, 9, 0x8a929c);
  for (let a = 0.45; a < w; a += 0.6) {
    if (a > 1.3 && a < 4.3) continue;
    ball(pen, a, d - 0.1, 23, 4.5, 0x4f9a48);
  }
  // a frangipani in the corner
  const t = pen.p(w - 0.9, d - 1.2, 0);
  pen.g.fillStyle(0x8a6a4a, 1);
  pen.g.fillRect(t.x - 2, t.y - 26, 4, 26);
  pen.g.fillStyle(0x6cbf4f, 1);
  pen.g.fillCircle(t.x - 8, t.y - 30, 11);
  pen.g.fillCircle(t.x + 8, t.y - 32, 11);
  pen.g.fillStyle(0xffffff, 1);
  for (const [dx, dy] of [[-10, -34], [6, -38], [10, -28], [-4, -26]] as const) pen.g.fillCircle(t.x + dx, t.y + dy, 2.2);
}

// ================================================================== Kem Chicks

export function drawKemChicks(pen: Pen, w: number, d: number): void {
  const by = d - 0.9;
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.quad(0, by, w, d, 0xd2cfc6);
  pen.box(0.15, 0.15, w - 0.15, by, 3, 26, { top: 0xe8ecef, left: 0xf2f4f6, right: 0xd6dbe0 });
  const f = onY(by);
  // ground floor: glass shopfront with green mullions and sliding doors
  curtain(pen, f, 0.3, w - 0.3, 4, 26, 0x9fd3e6, 0x2f6f3a, { floor: 22, mull: 0.55 });
  door(pen, f, w / 2 - 0.55, w / 2 - 0.05, 4, 21, 0xaee0f2);
  door(pen, f, w / 2 + 0.05, w / 2 + 0.55, 4, 21, 0xaee0f2);
  curtain(pen, onX(w - 0.15), 0.3, by - 0.3, 4, 26, 0x7fb6d9, 0x2f6f3a, { floor: 22, mull: 0.55 });
  // upper floor: cream cladding with window strip
  pen.box(0.15, 0.15, w - 0.15, by, 29, 26, { top: 0xf2ead8, left: 0xf6efe0, right: 0xd8ccb2 });
  for (let a = 0.4; a < w - 0.9; a += 0.7) win(pen, f, a, a + 0.45, 35, 47, { glass: 0x7fb6d9, sill: false });
  for (let a = 0.4; a < by - 0.7; a += 0.7) win(pen, onX(w - 0.15), a, a + 0.45, 35, 47, { glass: 0x5f96b9, sill: false });
  // green parapet band carrying the sign
  pen.box(0.1, 0.1, w - 0.1, by + 0.05, 55, 9, { top: 0x2f6f3a, left: 0x37a85a, right: 0x2f6f3a });
  signBoard(pen, f, 1.2, w - 1.2, 56, 63, 0x37a85a, 0xffffff, 17);
  // rooftop: plant deck and a services box
  for (let a = 0.6; a < w - 0.6; a += 0.7) pen.circle(a, 1, 68, 6.5, 0x58b04a);
  pen.box(w - 1.8, 0.4, w - 0.6, 1.6, 64, 10, { top: 0xc4ccd5 });
  // deep canopy over the shopfront on slim columns
  pen.box(0, by, w, d - 0.02, 26, 3, { top: 0x37a85a, left: 0x2f8f4a, right: 0x26703a });
  for (let a = 0.3; a < w - 0.2; a += 1.6) pen.box(a, d - 0.2, a + 0.1, d - 0.1, 3, 23, { top: 0xf4f6f8 });
  awning(pen, 0.4, 1.7, by + 0.05, 22, 0.35, 3, 0xe5302c, 0xffffff);
  // produce crates and trolleys under the canopy
  for (const [a, c] of [[2.2, 0xf2c43d], [2.55, 0xe5302c], [2.9, 0x58c46d]] as const) pen.box(a, d - 0.55, a + 0.3, d - 0.25, 3, 5, { top: c });
  for (const a of [4.5, 4.9, 5.3]) pen.box(a, d - 0.6, a + 0.3, d - 0.3, 3, 7, { top: 0xc4ccd5 });
}

// ============================================================ Kemang Village

export function drawKvTower(pen: Pen, h: number, crown: number): void {
  const [w, d] = [4, 3];
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  const pd = d - 0.3;
  pen.box(0, 0, w, pd, 0, 26, { top: 0xd9dde3, left: 0xe8ecef, right: 0xc4ccd5 });
  curtain(pen, onY(pd), 0.4, w - 0.4, 3, 22, 0x6fb8e8, 0xffffff, { floor: 19, mull: 0.5 });
  curtain(pen, onX(w), 0.3, pd - 0.3, 3, 22, 0x4f93c4, 0xffffff, { floor: 19, mull: 0.5 });
  pen.box(w / 2 - 0.8, pd, w / 2 + 0.8, d - 0.02, 18, 4, { top: 0xf4f6f8 });
  for (const x of [w / 2 - 0.75, w / 2 + 0.65]) pen.box(x, d - 0.14, x + 0.1, d - 0.06, 0, 18, { top: 0xffffff });
  // shaft
  const top = h;
  const y1 = pd - 0.2;
  pen.box(0.2, 0.2, w - 0.2, y1, 26, top - 26, { top: 0xf4f6f8, left: 0xf0f3f6, right: 0xd2d8de });
  const f = onY(y1);
  const g = onX(w - 0.2);
  // recessed glass corner
  curtain(pen, f, w - 1.2, w - 0.45, 30, top - 6, 0x8fc0dc, 0xffffff, { floor: 12, mull: 0.4 });
  curtain(pen, g, y1 - 1.2, y1 - 0.45, 30, top - 6, 0x6d9fbd, 0xffffff, { floor: 12, mull: 0.4 });
  // floors: glass doors, then a balcony slab with a glass rail every floor
  for (let z = 32; z < top - 10; z += 12) {
    slab(pen, f, 0.5, w - 1.3, z, z + 8, 0x8fc0dc);
    for (let a = 0.5 + 0.7; a < w - 1.3; a += 0.7) slab(pen, f, a - 0.012, a + 0.012, z, z + 8, 0xffffff);
    slab(pen, g, 0.5, y1 - 1.3, z, z + 8, 0x6d9fbd);
    slab(pen, f, 0.4, w - 1.2, z - 2, z, 0xffffff);
    slab(pen, f, 0.4, w - 1.2, z + 8, z + 9, 0xcfe6f2, 0.7);
  }
  for (const a of [0.45, 1.3, 2.2]) slab(pen, f, a, a + 0.09, 28, top - 4, 0xe2e7ec);
  // stepped crown with a lit band
  pen.box(0.35, 0.35, w - 0.35, y1 - 0.15, top, 18, { top: shade(crown, 1.08), left: crown, right: shade(crown, 0.8) });
  slab(pen, onY(y1 - 0.15), 0.5, w - 0.5, top + 6, top + 10, 0xfff2c4);
  pen.box(0.8, 0.7, w - 0.8, y1 - 0.5, top + 18, 16, { top: 0xe8ecef });
  pen.box(w / 2 - 0.05, 1.2, w / 2 + 0.05, 1.3, top + 34, 26, { top: 0xd9484f });
}

// ============================================================== Lippo Mall

export function drawLippo(pen: Pen, w: number, d: number): void {
  const by = d - 0.5;
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.quad(0, by, w, d, 0xc9cdd3);
  // retail floors, the lowest behind a colonnade
  pen.box(0.3, 0.3, w - 0.3, by, 3, 24, { top: 0xe8ecef, left: 0xf2f4f6, right: 0xd2d8de });
  curtain(pen, onY(by), 0.5, w - 0.5, 4, 24, 0x9fd3e6, 0xffffff, { floor: 20, mull: 0.55 });
  curtain(pen, onX(w - 0.3), 0.5, by - 0.7, 4, 24, 0x7fb6d9, 0xffffff, { floor: 20, mull: 0.55 });
  pen.box(0.1, 0.1, w - 0.1, by + 0.1, 27, 46, { top: 0xf4f6f8, left: 0xf2ece0, right: 0xd8ccb2 });
  for (let z = 33; z < 70; z += 13) {
    slab(pen, onY(by + 0.1), 0.3, w - 0.3, z, z + 3, 0xd8ccb2);
    slab(pen, onX(w - 0.1), 0.3, by - 0.2, z, z + 3, 0xbfb196);
    for (let a = 0.6; a < w - 0.6; a += 0.9) if (a < 2.6 || a > 6.4) win(pen, onY(by + 0.1), a, a + 0.5, z + 4, z + 10, { sill: false, glass: 0x8fc3dd });
  }
  for (let a = 0.4; a < w; a += 1.5) pen.box(a, by - 0.05, a + 0.14, by + 0.09, 3, 24, { top: 0xffffff });
  // the glass atrium bulging out of the middle of the front
  pen.box(3, by - 0.1, 6, d - 0.05, 3, 72, { top: 0xbfe0f2, left: 0x8fc9e8, right: 0x6fb8e8 });
  curtain(pen, onY(d - 0.05), 3.15, 5.85, 5, 70, 0x8fd0ee, 0xffffff, { floor: 12, mull: 0.45 });
  pen.box(2.6, by + 0.05, 6.4, d - 0.02, 22, 3, { top: 0xf4f6f8, left: 0xe8ecef, right: 0xc9cfd6 });
  door(pen, onY(d - 0.05), 3.9, 4.45, 3, 19, 0x9fd0e8);
  door(pen, onY(d - 0.05), 4.55, 5.1, 3, 19, 0x9fd0e8);
  // roof: car-park deck and the cinema box with the sign
  pen.box(0.2, 0.2, w - 0.2, by - 0.2, 73, 2, { top: 0x8a8f96 });
  for (let a = 0.6; a < 4.6; a += 0.5) pen.quad(a, 0.5, a + 0.04, 2.4, 0xf4f6f8, 75.5);
  pen.box(5, 0.6, w - 0.6, 3.6, 75, 40, { top: 0xd9dde3, left: 0x4a4652, right: 0x3a3640 });
  signBoard(pen, onY(3.6), 5.3, w - 0.9, 96, 109, 0xe5302c, 0xffffff, 23);
  slab(pen, onX(w - 0.6), 0.9, 3.3, 94, 110, 0x23232b);
  for (let i = 0; i < 5; i++) slab(pen, onX(w - 0.6), 1 + i * 0.45, 1.3 + i * 0.45, 97, 106, [0xf2c43d, 0xe5302c, 0x4fc3e8, 0xffffff, 0x58c46d][i] ?? 0xffffff);
  // planters along the front
  for (let a = 0.4; a < w - 0.3; a += 0.9) {
    if (a > 2.5 && a < 6.5) continue;
    ball(pen, a, d - 0.15, 4, 5.5, 0x58b04a);
  }
}

// ================================================================== cottage

export function drawCottage(pen: Pen, w: number, d: number, roof: number): void {
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  for (const [x, y] of [[0.3, 0.3], [w - 0.4, 0.3], [0.3, d - 0.4], [w - 0.4, d - 0.4]] as const) pen.box(x, y, x + 0.1, y + 0.1, 0, 10, { top: 0x8a6240 });
  pen.box(0.2, 0.2, w - 0.2, d - 0.2, 10, 3, { top: 0xc98b4e, left: 0xb07a48, right: 0x8a5a3c });
  pen.box(0.4, 0.4, w - 0.4, d - 1.1, 13, 22, { top: 0xf7f4ee, left: 0xf6f3ea, right: 0xd8d2c4 });
  const f = onY(d - 1.1);
  door(pen, f, 0.8, 1.3, 13, 30, 0x8a5a3c, false);
  win(pen, f, 1.7, 2.4, 20, 30, { glass: 0x7fb6d9, frame: 0xffffff });
  win(pen, onX(w - 0.4), 0.7, 1.4, 20, 30, { glass: 0x5f96b9 });
  pen.hipRoof(0.05, 0.05, w - 0.05, d - 0.05, 35, 20, roof);
  // veranda railing, two chairs and a hanging lantern
  rail(pen, onY(d - 0.28), 0.25, w - 0.25, 13, 7, "besi", 0xffffff);
  rail(pen, onX(w - 0.25), 0.3, d - 0.3, 13, 7, "besi", 0xffffff);
  for (const a of [0.7, 1.6]) pen.box(a, d - 0.8, a + 0.3, d - 0.5, 13, 5, { top: 0x2f7fd8 });
  pen.line(fp(pen, onY(d - 0.3), 1.5, 34), fp(pen, onY(d - 0.3), 1.5, 28), 0x5b4a3e, 1);
  pen.circle(1.5, d - 0.3, 26, 2.6, 0xffd36a);
}
