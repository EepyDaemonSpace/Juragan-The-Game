/**
 * Seeded building variants, so no two neighbours look alike.
 *
 * Each generator draws one unique building from a seed: size, colours, roof
 * type and material, and the small things that make an Indonesian street feel
 * lived-in (porches, fences, blue water tanks, laundry lines, parked
 * motorbikes, potted plants, AC units, shop signs and awnings).
 * Scenery picks from these pools and also mirrors/tints each copy.
 */

import type { AssetSpec } from "./assets";
import { shade, type Pen } from "./iso";
import { bld } from "./kit";
import { drawHouse, drawRuko, drawTower, type RukoUnit } from "./town";
import { drawColonial } from "./town2";
import { pickOf, rng } from "./noise";

const WALLS = [0xf6efe0, 0xc9e8c0, 0xf2d9a0, 0xbfe0f2, 0xf6c9c9, 0xe9f2c4, 0xffffff, 0xd8e6f2, 0xf4e1c1, 0xb9dcc8, 0xf7d7b0, 0xe2d4f0];
const GENTENG = [0xd2693c, 0xc2562e, 0xb84a2e, 0xa94a2a, 0xc96a3a, 0x9c4a30];
const SENG = [0x8fa3b0, 0x4f8fa8, 0x4a8f5a, 0xa9b4bb, 0x9b5a4a];
const DOORS = [0x8a5a3c, 0x6b3f2a, 0x3c6e57, 0x2f5f8f, 0x7a3f22];
const FENCES = [0xffffff, 0x2f8f5a, 0x2d2a3e, 0xb5523b, 0x4f8fe8];
const TANKS = [0x2f7fd8, 0xff8a3d, 0x2f7fd8, 0x9aa3ad];

const CAR_COLORS = [0xf4f6f8, 0x2d2a3e, 0xb8261f, 0x8fa3b0, 0x2f5f8f];

// ------------------------------------------------------------------- houses

/**
 * A continuous low fence round the front yard, inside the footprint so it
 * never pokes into a neighbour: the side at gx = 0, the street side at
 * gy = fd (with a gate at the door) and the side at gx = fw. Styles: iron
 * railings on a plinth, a rendered wall with a cap, or a wooden picket fence.
 */
function yardFence(pen: Pen, fw: number, fd: number, y1: number, doorX: number, color: number, style: "besi" | "tembok" | "kayu"): void {
  const e = 0.04;
  const front = fd - e;
  const side = fw - e;
  const plinth = style === "kayu" ? 0 : 4;
  const tall = style === "tembok" ? 11 : 12;
  const wall = 0xf0ebe0;
  const g0 = doorX - 0.05;
  const g1 = doorX + 0.5;
  const runs: [boolean, number, number, number][] = [
    [false, e, y1 + 0.05, front],
    [true, front, e, g0],
    [true, front, g1, side],
    [false, side, y1 + 0.05, front],
  ];
  for (const [onLeft, at, a, b] of runs) {
    if (b - a < 0.05) continue;
    const panel = (z0: number, z1: number, c: number) => (onLeft ? pen.leftPanel(at, a, b, z0, z1, c) : pen.rightPanel(at, a, b, z0, z1, c));
    const P = (u: number, z: number) => (onLeft ? pen.p(u, at, z) : pen.p(at, u, z));
    if (style === "tembok") {
      panel(0, tall, onLeft ? wall : shade(wall, 0.84));
      panel(tall - 2.5, tall, shade(color, onLeft ? 1 : 0.85));
      continue;
    }
    if (plinth > 0) panel(0, plinth, onLeft ? wall : shade(wall, 0.84));
    const step = style === "besi" ? 0.09 : 0.14;
    const w = style === "besi" ? 1.1 : 3;
    for (let u = a + step / 2; u < b; u += step) pen.line(P(u, plinth), P(u, tall - (style === "kayu" && Math.round(u / step) % 2 ? 1.5 : 0)), onLeft ? color : shade(color, 0.85), w);
    for (const z of style === "besi" ? [plinth + 1, tall] : [plinth + 3.5, tall - 3]) pen.line(P(a, z), P(b, z), shade(color, onLeft ? 0.9 : 0.75), style === "besi" ? 1.4 : 2);
  }
  // pillars at the corners and either side of the gate
  const posts: [number, number][] = [[e, front], [side, front], [g0, front], [g1, front]];
  for (const [x, y] of posts) {
    if (x < 0 || x > fw) continue;
    pen.box(x - 0.05, y - 0.05, x + 0.05, y + 0.05, 0, tall + 3, { top: 0xfaf7f0, left: wall, right: shade(wall, 0.82) });
  }
}

function rumahVariant(i: number): AssetSpec {
  const r = rng(7001 + i * 131);
  const w = pickOf(r, [2, 2.4, 2.8, 3.2]);
  const d = pickOf(r, [1.8, 2.2, 2.6]);
  const twoStory = r() < 0.22;
  const wallH = twoStory ? 42 : 26 + Math.round(r() * 4);
  const wall = pickOf(r, WALLS);
  const zinc = r() < 0.28;
  const roof = zinc ? pickOf(r, SENG) : pickOf(r, GENTENG);
  const roofH = zinc ? 10 + r() * 4 : 14 + r() * 8;
  const gable = r() < 0.5;
  // room beside the house for the water tank, and a front yard
  const fw = w + 0.75;
  const fd = d + 1.2;
  const x0 = 0.2;
  const y0 = 0.15;
  const x1 = x0 + w;
  const y1 = y0 + d;
  const fenceStyle = pickOf(r, ["besi", "besi", "tembok", "kayu"] as const);
  const feat = { porch: r() < 0.75, fence: r() < 0.55, tank: r() < 0.6, laundry: r() < 0.3, bike: r() < 0.4, ac: r() < 0.5, dish: r() < 0.18 };
  const fence = pickOf(r, FENCES);
  const door = pickOf(r, DOORS);
  const tank = pickOf(r, TANKS);
  const bike = pickOf(r, [0xe5302c, 0x2d2a3e, 0x4f8fe8, 0xffffff]);
  const yard = pickOf(r, [0x9fd56f, 0xd8c7a0, 0xc9c4b8, 0x9fd56f]);
  const doorX = x0 + 0.3 + r() * Math.max(0.1, w - 1.2);
  const carport = !feat.fence && r() < 0.5;
  const carColor = pickOf(r, CAR_COLORS);
  const grille = r() < 0.7;
  const stone = r() < 0.35;

  return bld(`var_rumah_${i}`, fw, fd, wallH + roofH + 50, (pen) => {
    drawHouse(
      pen,
      {
        fw, fd, x0, y0, x1, y1, wallH, roofH, wall, roof, gable, twoStory, doorX, door,
        porch: feat.porch || twoStory, tank: feat.tank, tankColor: tank, laundry: feat.laundry, bike: feat.bike, bikeColor: bike,
        carport, carColor, ac: feat.ac, dish: feat.dish, grille, stone, yard, seed: 7001 + i,
      },
      feat.fence ? (p) => yardFence(p, fw, fd, y1, doorX, fence, fenceStyle) : undefined,
    );
  }, 1.4);
}

// --------------------------------------------------------------------- ruko

const SIGN_COLORS = [0xe5302c, 0x2f7fd8, 0xf2c43d, 0x37a85a, 0xff8a3d, 0x9b6ae0, 0x2d2a3e];

function rukoVariant(i: number): AssetSpec {
  const r = rng(9001 + i * 97);
  const units = pickOf(r, [1, 2, 2, 3]);
  const w = units * 1.5;
  const d = 2.2;
  const floors = pickOf(r, [2, 2, 3, 3, 4]);
  // ~3.4 m per floor at the kit's 4.5 m-per-tile scale
  const FH = 30;
  const body = pickOf(r, [...WALLS, 0xf2b33d, 0x6fc3b8, 0xf29b88]);
  const fd = d + 0.6;
  const unitSpecs: RukoUnit[] = Array.from({ length: units }, (_, k) => ({
    sign: pickOf(r, SIGN_COLORS),
    awning: r() < 0.6 ? pickOf(r, SIGN_COLORS) : -1,
    kind: pickOf(r, ["rolling", "rolling", "open", "fold", "glass"] as const),
    ac: r() < 0.5,
    plants: r() < 0.4,
    balkon: r() < 0.55,
    rail: pickOf(r, ["besi", "kaca", "tembok"] as const),
    seed: i * 7 + k,
  }));
  const tank = r() < 0.6 ? pickOf(r, TANKS) : -1;
  const banner = r() < 0.3 ? pickOf(r, SIGN_COLORS) : -1;
  const bikes = Math.min(units, 1 + Math.floor(r() * 2));
  const bikeColor = pickOf(r, [0xe5302c, 0x4f8fe8, 0xffffff]);

  return bld(`var_ruko_${i}`, w, fd, floors * FH + 50, (pen) => {
    drawRuko(pen, { w, d, fd, floors, FH, body, units: unitSpecs, tank, banner, bikes, bikeColor, glass: pickOf(rng(i + 5), [0x7fc3ea, 0x6aa8c8, 0x8fd0ee]) });
  }, 1.3);
}

// -------------------------------------------------------------------- towers

const TOWER_SKINS: readonly [number, number][] = [
  [0x9fd3e6, 0x6fb8e8],
  [0xd9dde3, 0x4f93c4],
  [0x7fa7d9, 0xa8dcf7],
  [0xf2e2c4, 0x5a8fb8],
  [0xc9b6e4, 0x7fa7d9],
  [0xe8794f, 0x9fd3e6],
  [0xf4f6f8, 0x3c6e8c],
];

function towerVariant(i: number): AssetSpec {
  const r = rng(12001 + i * 61);
  const [body, glass] = pickOf(r, TOWER_SKINS);
  const pw = pickOf(r, [4, 4.5, 5]);
  const pd = pickOf(r, [3.5, 4]);
  // average city towers, not skyscrapers: 220–420 drawn px in all, crown
  // included (~25–48 m at 4.5 m per drawn tile), on a 4–7 m podium
  const podium = 36 + Math.round(r() * 24);
  const inset = 0.45 + r() * 0.35;
  const bands = r() < 0.45;
  const crown = pickOf(r, ["flat", "helipad", "mast", "setback"] as const);
  const style = bands ? "ribbon" : pickOf(r, ["grid", "strip"] as const);
  const crownH = crown === "mast" || crown === "setback" ? 50 : crown === "helipad" ? 12 : 22;
  const th = 220 + Math.round(r() * 200) - podium - crownH;

  return bld(`var_tower_${i}`, pw, pd, podium + th + 50, (pen) => {
    drawTower(pen, { w: pw, d: pd, pod: podium, th, body, glass, style, crown, inset, seed: i });
  }, 1.2);
}

// ----------------------------------------------------------------- colonial

function colonialVariant(i: number): AssetSpec {
  const r = rng(15001 + i * 73);
  const w = pickOf(r, [3, 4, 5]);
  const d = pickOf(r, [2.5, 3]);
  // two storeys of tall colonial rooms: 7–10 m to the eaves at the kit's 4.5 m-per-tile scale
  const h = pickOf(r, [64, 80, 92]);
  const wall = pickOf(r, [0xf6f3ea, 0xf3e6c4, 0xf4e3a1, 0xdfeee0, 0xf6efe0]);
  const trim = pickOf(r, [0x3c6e57, 0x2f5f8f, 0x6b3f2a, 0x2d2a3e]);
  const roof = pickOf(r, [0xb84a2e, 0x9a3f28, 0x7a7a7a, 0xa94a2a]);
  const porch = r() < 0.5;
  const roofH = 18 + r() * 12;
  return bld(`var_colonial_${i}`, w, d + 0.6, h + 40, (pen) => {
    drawColonial(pen, { w, d, fd: d + 0.6, h, wall, trim, roof, roofH, porch });
  }, 1.3);
}

// -------------------------------------------------------------------- trees



function gubuk(): AssetSpec {
  return bld("gubuk", 1.4, 1.4, 44, (pen) => {
    pen.quad(-0.05, -0.05, 1.6, 1.6, 0x000000, 0, 0.12);
    for (const [x, y] of [[0.1, 0.1], [1.2, 0.1], [0.1, 1.2], [1.2, 1.2]] as const) pen.box(x, y, x + 0.08, y + 0.08, 0, 18, { top: 0x8a6240 });
    pen.box(0.1, 0.1, 1.3, 1.3, 8, 2, { top: 0xc9a46a });
    pen.hipRoof(-0.1, -0.1, 1.5, 1.5, 18, 16, 0xb08a4a);
  });
}

// ---------------------------------------------------------------- exports

export const HOUSE_POOL = Array.from({ length: 28 }, (_, i) => `var_rumah_${i}`);
export const RUKO_POOL = Array.from({ length: 18 }, (_, i) => `var_ruko_${i}`);
export const TOWER_POOL = Array.from({ length: 12 }, (_, i) => `var_tower_${i}`);
export const COLONIAL_POOL = Array.from({ length: 8 }, (_, i) => `var_colonial_${i}`);

export const TREE_KEYS = {
  round: ["tree_round", "tree_mangga", "tree_mangga_s", "tree_ketapang"],
  flowering: ["tree_flamboyan", "tree_kamboja"],
  tropical: ["palm_a", "palm_b", "tree_pisang", "tree_mangga"],
  highland: ["pine", "pine_light", "tree_round", "pine"],
} as const;

export const VARIANT_ASSETS: readonly AssetSpec[] = [
  ...HOUSE_POOL.map((_, i) => rumahVariant(i)),
  ...RUKO_POOL.map((_, i) => rukoVariant(i)),
  ...TOWER_POOL.map((_, i) => towerVariant(i)),
  ...COLONIAL_POOL.map((_, i) => colonialVariant(i)),
  gubuk(),
];
