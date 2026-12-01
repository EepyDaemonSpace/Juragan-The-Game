/**
 * Draw routines for the ordinary town buildings (rumah, ruko, towers, offices,
 * hotels, malls). They take a plain spec and a Pen, so the fixed kit assets
 * (kit.ts) and the seeded variants (variants.ts) share one set of details.
 * Each draws back-to-front and stays inside its footprint.
 */

import { balcony, acUnit, awning, car, curtain, door, fp, foldGate, glassFront, hash01, lettering, motorbike, onX, onY, pot, rail, rollDoor, roster, shopInterior, signBoard, slab, tiles, toren, win, type RailStyle } from "./bldparts";
import { shade, type Pen } from "./iso";
import { pickOf, rng } from "./noise";

// ====================================================================== rumah

export interface HouseSpec {
  fw: number;
  fd: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  wallH: number;
  roofH: number;
  wall: number;
  roof: number;
  gable: boolean;
  twoStory: boolean;
  doorX: number;
  door: number;
  porch: boolean;
  tank: boolean;
  tankColor: number;
  laundry: boolean;
  bike: boolean;
  bikeColor: number;
  carport: boolean;
  carColor: number;
  ac: boolean;
  dish: boolean;
  grille: boolean;
  stone: boolean;
  yard: number;
  seed: number;
}

const LEAF = [0x4f9a48, 0x6cbf4f, 0x3f8a52];

/** A perumahan / kampung house: rendered walls, genteng roof, teras, teralis windows. */
export function drawHouse(pen: Pen, s: HouseSpec, fence?: (pen: Pen) => void): void {
  const { fw, fd, x0, y0, x1, y1, wallH: H, wall } = s;
  const r = rng(s.seed);
  const front = onY(y1);
  const side = onX(x1);
  pen.quad(0.05, 0.05, fw, fd, 0x000000, 0, 0.08);
  pen.quad(0, y1, fw, fd, s.yard, 0, 0.9);
  pen.quad(x1, 0, fw, y1, 0xc9c4b8, 0, 0.85);
  pen.quad(s.doorX - 0.05, y1, s.doorX + 0.45, fd, 0xd9d4c8, 0, 0.95);

  // body
  pen.box(x0 - 0.04, y0 - 0.04, x1 + 0.04, y1 + 0.04, 0, 3, { top: 0xcdbfa3 });
  pen.box(x0, y0, x1, y1, 3, H - 3, { top: wall, left: wall, right: shade(wall, 0.8) });
  if (s.stone) {
    slab(pen, front, x0 + 0.26, x1 - 0.26, 3, 8, 0x9a7a5a);
    slab(pen, side, y0 + 0.26, y1 - 0.26, 3, 8, 0x9a7a5a);
    for (const z of [5.5]) pen.line(fp(pen, front, x0 + 0.26, z), fp(pen, front, x1 - 0.26, z), 0x6f5238, 0.9, 0.6);
  }
  if (s.twoStory) {
    slab(pen, front, x0 + 0.24, x1 - 0.24, 21, 23.5, shade(wall, 0.9));
    slab(pen, side, y0 + 0.24, y1 - 0.24, 21, 23.5, shade(wall, 0.9));
  }

  // front: door, windows with frames, grilles and ventilation rosters
  const floors = s.twoStory ? [0, 26] : [0];
  door(pen, front, s.doorX, s.doorX + 0.4, 3, 18, s.door);
  for (const fz of floors) {
    for (let a = x0 + 0.3; a + 0.5 < x1 - 0.28; a += 0.85) {
      if (fz === 0 && a + 0.5 > s.doorX - 0.12 && a < s.doorX + 0.52) continue;
      win(pen, front, a, a + 0.5, 8 + fz, 16.5 + fz, { grille: s.grille && fz === 0 });
      roster(pen, front, a, a + 0.5, 18 + fz, H - 5.5, wall);
    }
  }
  if (s.twoStory) win(pen, front, s.doorX, s.doorX + 0.42, 8 + 26, 16.5 + 26);
  for (const fz of floors) {
    for (let a = y0 + 0.3; a + 0.42 < y1 - 0.3; a += 0.8) {
      win(pen, side, a, a + 0.42, 8 + fz, 16.5 + fz, { grille: s.grille && fz === 0 });
      roster(pen, side, a, a + 0.42, 18 + fz, H - 5.5, wall);
    }
  }
  if (s.ac && y1 - y0 >= 1.8) acUnit(pen, side, y1 - 0.65, 20 + (s.twoStory ? 0 : -3), 0.3);

  // roof with its overhang
  if (s.gable) pen.gableRoof(x0 - 0.12, y0 - 0.12, x1 + 0.12, y1 + 0.12, H, s.roofH, s.roof, wall);
  else pen.hipRoof(x0 - 0.15, y0 - 0.15, x1 + 0.15, y1 + 0.15, H, s.roofH, s.roof);
  if (s.dish) {
    const c = pen.p(x0 + 0.5, y0 + 0.4, H + s.roofH * 0.55);
    pen.g.fillStyle(0x8a929c, 1);
    pen.g.fillRect(c.x - 0.6, c.y, 1.2, 4);
    pen.g.fillStyle(0xf4f6f8, 1);
    pen.g.fillEllipse(c.x, c.y - 1, 9, 6.5);
    pen.g.fillStyle(0xc4ccd5, 1);
    pen.g.fillCircle(c.x + 1, c.y - 1, 1);
  }

  // water tower (toren) on its steel stand beside the house
  if (s.tank) toren(pen, x1 + 0.18, y0 + 0.08, 0, s.tankColor);

  // teras: tiled floor, square columns, a flat roof slab in front of the door
  const pa = Math.max(x0 + 0.04, s.doorX - 0.3);
  const pb = Math.min(x1 - 0.04, s.doorX + 0.7);
  if (s.porch) {
    pen.box(pa, y1, pb, y1 + 0.55, 0, 3.2, { top: 0xe6dccb });
    tiles(pen, pa + 0.03, y1 + 0.02, pb - 0.03, y1 + 0.53, 3.3, 0xe6dccb, 0xb5a98f, 0.17);
    pen.box(pa + 0.06, y1 + 0.42, pa + 0.17, y1 + 0.53, 3.2, H - 6, { top: 0xf6efe0, left: 0xf6efe0, right: 0xd8d0bd });
    pen.box(pb - 0.17, y1 + 0.42, pb - 0.06, y1 + 0.53, 3.2, H - 6, { top: 0xf6efe0, left: 0xf6efe0, right: 0xd8d0bd });
    const pz = s.twoStory ? 21.5 : H - 2.5;
    pen.box(pa - 0.04, y1, pb + 0.04, y1 + 0.56, pz, 2.4, { top: shade(s.roof, 1.05), left: shade(s.roof, 0.9), right: shade(s.roof, 0.7) });
    if (s.twoStory) rail(pen, onY(y1 + 0.54), pa, pb, pz + 2.4, 7, "besi", 0x3a3a44);
  }

  // carport on the side away from the door, or a parked bike in front
  const cx1 = Math.min(fw - 0.05, x1 + 0.4);
  const cx0 = cx1 - 1.1;
  if (s.carport && cx0 >= pb + 0.05 && fd - y1 >= 0.95) {
    car(pen, cx0 + 0.08, y1 + 0.2, s.carColor);
    for (const px of [cx0 + 0.03, cx1 - 0.13]) pen.box(px, y1 + 0.76, px + 0.1, y1 + 0.86, 0, 17, { top: 0xcfd6dd });
    pen.box(cx0, y1, cx1, y1 + 0.9, 17, 1.8, { top: 0x9fc6d9, left: 0xcfd6dd, right: 0xaab3bd });
  } else if (s.bike) {
    motorbike(pen, x1 - 0.95, y1 + 0.55, s.bikeColor);
  }

  // plants or a clothes line
  if (s.laundry) {
    const lx = x0 + 0.1;
    const ly = fd - 0.45;
    const len = Math.min(1.4, x1 - x0 - 0.3);
    pen.box(lx, ly, lx + 0.05, ly + 0.05, 0, 18, { top: 0x8a6240 });
    pen.box(lx + len, ly, lx + len + 0.05, ly + 0.05, 0, 18, { top: 0x8a6240 });
    pen.line(pen.p(lx + 0.02, ly + 0.05, 17), pen.p(lx + len + 0.02, ly + 0.05, 17), 0x5b636e, 1);
    const cloth = [0xe5302c, 0xffffff, 0x4f8fe8, 0xf2c43d, 0x58c46d, 0xf07fb0, 0x9b6ae0];
    for (let a = lx + 0.12; a < lx + len - 0.15; a += 0.24) {
      if (r() < 0.2) continue;
      pen.leftPanel(ly + 0.05, a, a + 0.18, 9 + r() * 3, 17, pickOf(r, cloth));
    }
  } else {
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const px = x0 + 0.05 + i * 0.3;
      if (s.porch && px + 0.14 > pa - 0.05 && px < pb + 0.05) continue;
      pot(pen, px, y1 + 0.2, pickOf(r, LEAF));
    }
  }
  if (fence) fence(pen);
}

// ======================================================================= ruko

export interface RukoUnit {
  sign: number;
  awning: number;
  kind: "rolling" | "open" | "glass" | "fold";
  ac: boolean;
  plants: boolean;
  balkon: boolean;
  rail: RailStyle;
  seed: number;
}

export interface RukoSpec {
  w: number;
  d: number;
  fd: number;
  floors: number;
  FH: number;
  body: number;
  units: RukoUnit[];
  tank: number;
  banner: number;
  bikes: number;
  bikeColor: number;
  glass: number;
}

const GOODS = [0xe5302c, 0xf2c43d, 0x2f7fd8, 0x58c46d, 0xff8a3d, 0xffffff];

/** A shophouse row: shutters or shop, sign board, balconies or window bands, flat roof. */
export function drawRuko(pen: Pen, s: RukoSpec): void {
  const { w, d, fd, floors, FH, body } = s;
  const h = floors * FH + 10;
  const roofZ = h - 6;
  const accent = shade(body, 0.9);
  const front = onY(d);
  const side = onX(w);
  pen.quad(0, 0, w, fd, 0x000000, 0, 0.1);
  pen.quad(0, d, w, fd, 0xd5d9de);
  pen.quad(0, fd - 0.05, w, fd, 0xb8bdc4);
  pen.box(0, 0, w, d, 0, roofZ, { top: 0x9a9fa6, left: body, right: shade(body, 0.78) });
  pen.box(0, 0, w, 0.14, roofZ, 6, { top: accent, left: body, right: shade(body, 0.78) });
  pen.box(0, 0, 0.14, d, roofZ, 6, { top: accent, left: body, right: shade(body, 0.78) });

  // floor bands and pilasters between units
  for (let f = 1; f < floors; f++) {
    slab(pen, front, 0.22, w - 0.22, FH * f, FH * f + 2.4, accent);
    slab(pen, side, 0.22, d - 0.22, FH * f, FH * f + 2.4, accent);
  }
  for (let k = 1; k < s.units.length; k++) slab(pen, front, k * 1.5 - 0.06, k * 1.5 + 0.06, 0, roofZ, accent);

  s.units.forEach((u, k) => {
    const ca = Math.max(k * 1.5 + 0.12, 0.28);
    const cb = Math.min((k + 1) * 1.5 - 0.12, w - 0.28);
    // ground floor: shutter, shop or glass front
    slab(pen, front, ca - 0.02, cb + 0.02, 0, 1.2, 0xaab0b8);
    if (u.kind === "rolling") rollDoor(pen, front, ca + 0.04, cb - 0.04, 1.2, 22, k % 2 ? 0xc4ccd5 : 0xa9b3be);
    else if (u.kind === "fold") foldGate(pen, front, ca + 0.04, cb - 0.04, 1.2, 22);
    else if (u.kind === "glass") glassFront(pen, front, ca + 0.04, cb - 0.04, 1.2, 22);
    else shopInterior(pen, front, ca + 0.04, cb - 0.04, 1.2, 22, u.seed, GOODS);
    signBoard(pen, front, ca + 0.02, cb - 0.02, 24, 30, u.sign, 0xffffff, u.seed);
    if (u.awning >= 0) awning(pen, ca, cb, d, 22, 0.26, 3.5, u.awning, 0xffffff);

    // upper floors: balcony with glass door, or window with grille
    for (let f = 1; f < floors; f++) {
      const zb = FH * f;
      if (u.balkon) {
        win(pen, front, ca + 0.18, cb - 0.18, zb + 5, zb + 24, { sill: false, glass: s.glass });
        balcony(pen, ca, cb, d, zb + 2.4, 0.3, u.rail, 0xe8e2d4, 0x4a4a52);
        if (u.ac) acUnit(pen, onY(d + 0.06), cb - 0.4, zb + 2.4, 0.3);
        if (u.plants && f === 1) pot(pen, ca + 0.04, d + 0.08, 0x4f9a48);
      } else {
        win(pen, front, ca + 0.06, ca + 0.62, zb + 9, zb + 22, { grille: f === 1, glass: s.glass });
        if (u.ac) acUnit(pen, front, cb - 0.38, zb + 12, 0.3);
        else win(pen, front, cb - 0.46, cb - 0.06, zb + 9, zb + 22, { grille: f === 1, glass: s.glass });
      }
    }
  });

  // side wall: windows on every upper floor, a side door, a drain pipe
  door(pen, side, 0.5, 0.9, 1.2, 19, 0x6b3f2a);
  for (let f = 1; f < floors; f++) {
    for (let a = 0.4; a + 0.42 < d - 0.3; a += 0.9) win(pen, side, a, a + 0.42, FH * f + 9, FH * f + 22, { grille: f === 1, glass: s.glass });
  }
  pen.line(pen.p(w, d - 0.3, 0), pen.p(w, d - 0.3, roofZ), 0x7b8591, 1.6, 0.9);

  // roof deck: water tank, then the front and side parapets
  if (s.tank >= 0) toren(pen, 0.4, 0.4, roofZ, s.tank);
  pen.box(0, d - 0.14, w, d, roofZ, 6, { top: accent, left: body, right: shade(body, 0.78) });
  pen.box(w - 0.14, 0, w, d, roofZ, 6, { top: accent, left: body, right: shade(body, 0.78) });

  // vertical shop sign sticking out, and parked motorbikes on the forecourt
  if (s.banner >= 0) {
    pen.box(w - 0.4, d, w - 0.28, d + 0.5, roofZ - 56, 50, { top: s.banner, left: s.banner, right: shade(s.banner, 0.8) });
    slab(pen, onX(w - 0.28), d + 0.06, d + 0.44, roofZ - 52, roofZ - 8, 0xffffff, 0.92);
    lettering(pen, onX(w - 0.28), d + 0.1, d + 0.4, roofZ - 46, roofZ - 14, shade(s.banner, 0.7), s.units[0]?.seed ?? 1);
  }
  for (let i = 0; i < s.bikes; i++) motorbike(pen, 0.15 + i * 0.95, d + 0.2, i % 2 ? s.bikeColor : 0x2d2a3e);
}

// ===================================================================== towers

export interface TowerSpec {
  w: number;
  d: number;
  pod: number;
  th: number;
  body: number;
  glass: number;
  style: "grid" | "ribbon" | "strip";
  crown: "flat" | "helipad" | "mast" | "setback";
  inset: number;
  seed: number;
}

/** Podium with a lobby canopy under a glass-curtain shaft and a rooftop crown. */
export function drawTower(pen: Pen, s: TowerSpec): void {
  const { w, d, pod, th, body, glass } = s;
  const pd = d - 0.35;
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.quad(0, pd, w, d, 0xc9cdd3);
  const podC = 0xe4e8ec;
  pen.box(0, 0, w, pd, 0, pod, { top: 0xd9dde3, left: podC, right: shade(podC, 0.8) });
  const pf = onY(pd);
  const ps = onX(w);
  // granite plinth
  slab(pen, pf, 0, w, 0, 3, 0x8a8f96);
  slab(pen, ps, 0, pd, 0, 3, 0x8a8f96);
  // podium: lobby glass at the base, ribbon glazing above, cornice
  slab(pen, pf, 0.3, w - 0.3, 3, 22, 0x3f6f94);
  curtain(pen, pf, 0.3, w - 0.3, 3, 22, shade(glass, 0.8), 0xe8ecef, { floor: 19, mull: 0.45 });
  door(pen, pf, w / 2 - 0.3, w / 2 - 0.02, 3, 18, 0x9fd0e8, false);
  door(pen, pf, w / 2 + 0.02, w / 2 + 0.3, 3, 18, 0x9fd0e8, false);
  if (pod > 44) curtain(pen, pf, 0.3, w - 0.3, 26, pod - 7, glass, 0xe8ecef, { floor: 14, ribbon: true });
  if (pod > 44) curtain(pen, ps, 0.3, pd - 0.3, 26, pod - 7, glass, 0xe8ecef, { floor: 14, ribbon: true });
  curtain(pen, ps, 0.3, pd - 0.3, 3, 22, shade(glass, 0.8), 0xe8ecef, { floor: 19, mull: 0.45 });
  slab(pen, pf, 0.1, w - 0.1, pod - 5, pod - 2.5, 0xc4ccd5);
  slab(pen, ps, 0.1, pd - 0.1, pod - 5, pod - 2.5, 0xc4ccd5);

  // shaft
  const [x0, y0, x1, y1] = [s.inset, s.inset, w - s.inset, pd - s.inset];
  const z0 = pod;
  pen.box(x0, y0, x1, y1, z0, th, { top: shade(body, 1.08), left: body, right: shade(body, 0.78) });
  const m = 0.26;
  const top = z0 + th;
  for (const f of [onY(y1), onX(x1)]) {
    const a = (f.left ? x0 : y0) + m;
    const b = (f.left ? x1 : y1) - m;
    if (s.style === "strip") {
      for (let u = a; u + 0.3 < b; u += 0.45) slab(pen, f, u, u + 0.3, z0 + 6, top - 6, glass);
      for (let z = z0 + 12; z < top - 6; z += 12) slab(pen, f, a, b, z, z + 1.6, shade(body, 0.85));
    } else {
      curtain(pen, f, a, b, z0 + 5, top - 5, glass, shade(body, 0.95), { floor: 12, ribbon: s.style === "ribbon", mull: 0.5 });
    }
    // mechanical floor louvres two thirds up
    if (th > 200) {
      const zm = z0 + Math.round((th * 0.62) / 12) * 12;
      slab(pen, f, a, b, zm, zm + 12, shade(body, 0.72));
      for (let z = zm + 2; z < zm + 11; z += 2.4) pen.line(fp(pen, f, a, z), fp(pen, f, b, z), shade(body, 0.5), 0.9, 0.7);
    }
    // a central spine on wide grid faces, a shadowed base line and a lit crown band under the parapet
    if (s.style === "grid" && b - a > 2) slab(pen, f, (a + b) / 2 - 0.06, (a + b) / 2 + 0.06, z0 + 5, top - 5, shade(body, 0.96));
    slab(pen, f, a - m, b + m, z0, z0 + 2, shade(body, 0.6));
    if (th > 60) {
      slab(pen, f, a, b, top - 16, top - 6, shade(glass, 1.22));
      slab(pen, f, a, b, top - 6, top - 4.5, 0xfff2c4);
    }
    slab(pen, f, a - m, b + m, top - 3, top, shade(body, 1.15));
  }
  // podium roof garden in front of the shaft
  if (pod >= 36 && s.inset >= 0.35) {
    pen.quad(0.15, y1 + 0.05, w - 0.15, pd - 0.1, 0x8cc865, pod);
    for (let u = 0.35; u < w - 0.2; u += 0.62) {
      pen.circle(u, pd - 0.18, pod + 4, 4, 0x4f9a42);
      pen.circle(u - 0.03, pd - 0.2, pod + 6, 2.4, 0x7fc46a);
    }
  }
  // lobby canopy on slim columns, with the building name above it
  const cw = Math.min(1.7, w - 1);
  pen.box(w / 2 - cw / 2, pd, w / 2 + cw / 2, d - 0.03, 19, 2.4, { top: 0xf4f6f8, left: 0xe8ecef, right: 0xc4ccd5 });
  for (const px of [w / 2 - cw / 2 + 0.05, w / 2 + cw / 2 - 0.13]) pen.box(px, d - 0.14, px + 0.08, d - 0.06, 0, 19, { top: 0xf4f6f8 });
  lettering(pen, onY(pd), w / 2 - 0.55, w / 2 + 0.55, 24, 29, 0xffffff, s.seed);

  // crown
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const box = { top: 0xc4ccd5, left: 0xd6dbe1, right: 0xaeb7c1 };
  if (s.crown === "helipad") {
    pen.box(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1, top, 3, { top: 0x6a727c });
    pen.ellipse(cx, cy, 40, 20, 0x4d555f, 1, top + 3);
    pen.ellipse(cx, cy, 30, 15, 0xf2c43d, 1, top + 3.5);
    pen.box(x1 - 0.7, y0 + 0.2, x1 - 0.2, y0 + 0.6, top + 3, 9, box);
  } else if (s.crown === "mast") {
    pen.box(x0 + 0.35, y0 + 0.35, x1 - 0.35, y1 - 0.35, top, 12, box);
    slab(pen, onY(y1 - 0.35), x0 + 0.5, x1 - 0.5, top + 3, top + 10, 0x7b8591);
    pen.box(cx - 0.04, cy - 0.04, cx + 0.04, cy + 0.04, top + 12, 34, { top: 0xd9484f });
    pen.circle(cx, cy, top + 47, 2, 0xff5a5a);
  } else if (s.crown === "setback") {
    pen.box(x0 + 0.4, y0 + 0.4, x1 - 0.4, y1 - 0.4, top, 26, { top: shade(body, 1.08), left: body, right: shade(body, 0.78) });
    slab(pen, onY(y1 - 0.4), x0 + 0.66, x1 - 0.66, top + 6, top + 20, glass);
    slab(pen, onY(y1 - 0.4), x0 + 0.5, x1 - 0.5, top + 22, top + 24, 0xfff2c4);
    pen.box(cx - 0.04, cy - 0.04, cx + 0.04, cy + 0.04, top + 26, 24, { top: 0xd9484f });
  } else {
    pen.box(x0 + 0.3, y0 + 0.3, x0 + 1.1, y0 + 0.9, top, 9, box);
    pen.box(x1 - 0.9, y0 + 0.3, x1 - 0.4, y1 - 0.5, top, 5, { top: 0xaeb7c1, left: 0xc4ccd5, right: 0x9aa3ad });
    pen.box(cx - 0.04, y1 - 0.5, cx + 0.04, y1 - 0.42, top, 22, { top: 0xd9484f });
  }
}

export interface HotelSpec {
  w: number;
  d: number;
  h: number;
  body: number;
}

/** Hotel: porte-cochere podium, floors of glass doors with balcony slabs, rooftop sign. */
export function drawHotel(pen: Pen, s: HotelSpec): void {
  const { w, d, h, body } = s;
  const pd = d - 0.4;
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.quad(0, pd, w, d, 0xc9cdd3);
  pen.box(0, 0, w, pd, 0, 30, { top: shade(body, 0.95), left: shade(body, 0.97), right: shade(body, 0.78) });
  const pf = onY(pd);
  curtain(pen, pf, 0.3, w - 0.3, 3, 26, 0x5a9bc4, 0xffffff, { floor: 23, mull: 0.5 });
  door(pen, pf, w / 2 - 0.3, w / 2 - 0.02, 3, 19, 0x9fd0e8);
  door(pen, pf, w / 2 + 0.02, w / 2 + 0.3, 3, 19, 0x9fd0e8);
  curtain(pen, onX(w), 0.3, pd - 0.3, 3, 26, 0x4f93c4, 0xffffff, { floor: 23, mull: 0.5 });
  // shaft
  const [x0, y0, x1, y1] = [0.2, 0.2, w - 0.2, pd - 0.2];
  pen.box(x0, y0, x1, y1, 30, h - 30, { top: shade(body, 1.05), left: body, right: shade(body, 0.8) });
  const top = h;
  const bw = 0.5;
  for (let z = 34; z + 13 <= top - 6; z += 13) {
    for (let a = x0 + 0.28; a + bw <= x1 - 0.26; a += bw + 0.06) {
      slab(pen, onY(y1), a, a + bw, z + 1, z + 9, 0x8fd3ff);
      slab(pen, onY(y1), a + bw / 2 - 0.01, a + bw / 2 + 0.01, z + 1, z + 9, 0xffffff);
      slab(pen, onY(y1), a, a + bw, z, z + 1.2, shade(body, 0.8));
    }
    for (let a = y0 + 0.28; a + bw <= y1 - 0.26; a += bw + 0.06) slab(pen, onX(x1), a, a + bw, z + 1, z + 9, 0x6fb8e8);
    pen.box(x0 + 0.24, y1, x1 - 0.24, Math.min(y1 + 0.1, d - 0.02), z + 9, 2.2, { top: 0xffffff, left: 0xffffff, right: 0xd8d8d8 });
    slab(pen, onX(x1), y0 + 0.26, y1 - 0.26, z + 9, z + 11.2, 0xffffff);
  }
  // porte-cochere canopy
  pen.box(w / 2 - 1.1, pd, w / 2 + 1.1, d - 0.03, 20, 2.6, { top: 0xf4f6f8, left: 0xe8ecef, right: 0xc4ccd5 });
  for (const px of [w / 2 - 1.05, w / 2 + 0.95]) pen.box(px, d - 0.16, px + 0.1, d - 0.06, 0, 20, { top: 0xffffff });
  // rooftop: crown box with the hotel sign
  pen.box(x0 + 0.5, y0 + 0.4, x1 - 0.5, y1 - 0.5, top, 12, { top: 0xc4ccd5, left: shade(body, 0.95), right: shade(body, 0.75) });
  signBoard(pen, onY(y1 - 0.5), x0 + 0.7, x1 - 0.7, top + 2, top + 10, 0x2f5f8f, 0xffffff, 5);
  pen.box(x1 - 0.9, y0 + 0.2, x1 - 0.4, y0 + 0.6, top, 8, { top: 0xaeb7c1 });
}

/** Shopping mall: glass atrium, entrance canopy, a huge sign band, louvred upper cladding, a media screen. */
export function drawMall(pen: Pen, w: number, d: number, h: number): void {
  const pd = d - 0.7;
  pen.quad(0, 0, w, d, 0x000000, 0, 0.14);
  pen.quad(0, pd, w, d, 0xc9cdd3);
  pen.box(0, 0, w, pd, 0, h, { top: 0xaeb7c1, left: 0xf0f2f4, right: 0xcfd4da });
  const pf = onY(pd);
  const ps = onX(w);
  // glass storefront with atrium bulge
  curtain(pen, pf, 0.3, w - 0.3, 3, 40, 0x6fb8e8, 0xffffff, { floor: 18, mull: 0.5 });
  curtain(pen, pf, 1.9, w - 1.9, 3, 42, 0x8fd0ee, 0xffffff, { floor: 14, mull: 0.45 });
  curtain(pen, ps, 0.3, pd - 0.3, 3, 40, 0x4f93c4, 0xffffff, { floor: 18, mull: 0.5 });
  // giant sign band
  signBoard(pen, pf, 0.7, w - 0.7, 46, 60, 0xe8574f, 0xffffff, 9);
  slab(pen, pf, 0.7, w - 0.7, 61.5, 63, 0xffffff);
  // louvred upper cladding
  for (let z = 66; z < h - 4; z += 5) {
    slab(pen, pf, 0.3, w - 0.3, z, z + 2.6, z % 10 === 6 ? 0xe2e6ea : 0xc9cfd6);
    slab(pen, ps, 0.3, pd - 0.3, z, z + 2.6, z % 10 === 6 ? 0xe2e6ea : 0xc9cfd6);
  }
  // media screen on the right face
  slab(pen, ps, 0.5, pd - 0.5, 46, 62, 0x23232b);
  const cols = [0xf2c43d, 0xe5302c, 0x4fc3e8, 0xffffff, 0x58c46d];
  for (let i = 0; i < 6; i++) slab(pen, ps, 0.6 + i * 0.35, 0.8 + i * 0.35, 49 + hash01(i, 3) * 5, 59, cols[i % cols.length] ?? 0xffffff);
  // entrance canopy on columns
  pen.box(1.4, pd, w - 1.4, d - 0.03, 22, 3, { top: 0xf4f6f8, left: 0xe8ecef, right: 0xc9cfd6 });
  for (const px of [1.5, w / 2 - 0.05, w - 1.6]) pen.box(px, d - 0.16, px + 0.1, d - 0.06, 0, 22, { top: 0xffffff });
  door(pen, pf, w / 2 - 0.5, w / 2 - 0.05, 3, 20, 0x9fd0e8);
  door(pen, pf, w / 2 + 0.05, w / 2 + 0.5, 3, 20, 0x9fd0e8);
  // roof plant
  pen.box(1, 0.8, 2.6, 2, h, 8, { top: 0xc4ccd5 });
  pen.box(w - 2, 1, w - 0.8, 1.8, h, 6, { top: 0xaeb7c1 });
}
