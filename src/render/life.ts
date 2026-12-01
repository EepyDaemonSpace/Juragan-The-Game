/**
 * Chibi assets that make neighbourhoods feel alive: animals (chicken, cat,
 * monkey, pigeon), birds in flight, puffy clouds, and the everyday street
 * things of an Indonesian town — power poles, benches, bins, flower planters,
 * an ondel-ondel puppet and a fairground carousel. Same chibi rules as the
 * rest: round shapes, big eyes, highlights; the bake step adds the ink outline.
 */

import type Phaser from "phaser";
import type { AssetSpec } from "./assets";
import { puffyDome } from "./chibi";
import { birdOps, critterBackOps, critterOps, type CritterKind } from "./critters";
import { drawOps, transform } from "./vec";
import { rng } from "./noise";
import { prop } from "./kit";

type G = Phaser.GameObjects.Graphics;

function eye(g: G, x: number, y: number, r = 1.8): void {
  g.fillStyle(0x2d2238, 1);
  g.fillCircle(x, y, r);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(x - r * 0.35, y - r * 0.4, r * 0.4);
}

function shadow(g: G, x: number, y: number, w: number): void {
  g.fillStyle(0x000000, 0.16);
  g.fillEllipse(x, y, w, w * 0.35);
}

// -------------------------------------------------------------------- animals


/**
 * Animal sprites from critters.ts: they draw their own sticker outline.
 * Frames 0/1 walk toward the camera (side view), 2/3 walk away (rear view);
 * the scene mirrors either for the other two isometric directions.
 */
const critter = (kind: CritterKind, w: number, h: number, ax: number, ay: number): AssetSpec[] =>
  ([0, 1, 2, 3] as const).map((f) => {
    const ops = f < 2 ? critterOps(kind, f as 0 | 1) : critterBackOps(kind, (f - 2) as 0 | 1);
    return { ...prop(`${kind}_${f}`, w, h, ax, ay, (pen) => drawOps(pen.g, transform(ops, (p) => ({ x: pen.ox + p.x, y: pen.oy + p.y }))), 3), outline: false };
  });

const chicken = critter("ayam", 36, 36, 18, 32);
const cat = critter("kucing", 40, 34, 20, 30);
const monkey = critter("monyet", 40, 44, 20, 40);
const pigeon = critter("merpati", 30, 28, 15, 25);

// ------------------------------------------------------------------- birds

/** Flying chibi birds (critters.ts): frame 0 wings up, frame 1 down. */
function bird(key: string, back: number, belly: number, wing: number, beak: number): AssetSpec[] {
  return ([0, 1] as const).map((f) => {
    const ops = birdOps(back, belly, wing, beak, f);
    return { ...prop(`${key}_${f}`, 40, 32, 20, 16, (pen) => drawOps(pen.g, transform(ops, (p) => ({ x: pen.ox + p.x, y: pen.oy + p.y }))), 3), outline: false };
  });
}

// ------------------------------------------------------------------ clouds

/**
 * Chibi cloud: a flattened base heaped with a few big round bumps (biggest in
 * the middle), a cool lavender-blue belly, white bodies, and glossy highlights
 * on each bump toward the light. Reads as a toy cloud at any zoom.
 */
function cloud(key: string, bumps: readonly (readonly [number, number])[], seed: number): AssetSpec {
  return prop(key, 320, 170, 160, 132, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    const r = rng(seed);
    const left = Math.min(...bumps.map(([dx, rad]) => dx - rad));
    const right = Math.max(...bumps.map(([dx, rad]) => dx + rad));
    const base = { x0: x + left + 8, x1: x + right - 8, y: y - 18 };
    const tops = bumps.map(([dx, rad]) => ({ x: x + dx, y: base.y - rad * 0.55 - r() * 4, r: rad }));
    // belly: the base and the lower halves, in shadow
    g.fillStyle(0xc9d4ee, 1);
    g.fillRoundedRect(base.x0 - 6, base.y - 6, base.x1 - base.x0 + 12, 24, 12);
    for (const t of tops) g.fillCircle(t.x + 2, t.y + 5, t.r);
    // body
    g.fillStyle(0xf4f8ff, 1);
    g.fillRoundedRect(base.x0, base.y - 8, base.x1 - base.x0, 18, 9);
    for (const t of tops) g.fillCircle(t.x, t.y, t.r * 0.95);
    // belly band blending into the body
    g.fillStyle(0xdfe7f7, 1);
    g.fillRoundedRect(base.x0 + 4, base.y + 2, base.x1 - base.x0 - 8, 8, 4);
    // sunlit caps and glossy highlights
    g.fillStyle(0xffffff, 1);
    for (const t of tops) g.fillCircle(t.x - t.r * 0.16, t.y - t.r * 0.18, t.r * 0.72);
    g.fillStyle(0xffffff, 1);
    for (const t of tops) {
      g.fillEllipse(t.x - t.r * 0.42, t.y - t.r * 0.48, t.r * 0.42, t.r * 0.24);
      g.fillCircle(t.x - t.r * 0.1, t.y - t.r * 0.62, t.r * 0.09);
    }
  }, 1);
}

// --------------------------------------------------------------- street life

const powerPole = prop("tiang_listrik", 50, 140, 25, 132, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  shadow(g, x, y, 16);
  g.fillStyle(0x9aa3ad, 1);
  g.fillRoundedRect(x - 3.5, y - 110, 7, 110, 3);
  g.fillStyle(0xc4ccd5, 1);
  g.fillRoundedRect(x - 3.5, y - 110, 3, 110, 2);
  g.fillStyle(0x6b737d, 1);
  g.fillRoundedRect(x - 20, y - 104, 40, 5, 2.5);
  for (const dx of [-16, -6, 6, 16]) {
    g.fillStyle(0xf4f6f8, 1);
    g.fillCircle(x + dx, y - 106, 2.4);
  }
  g.fillStyle(0x5b636e, 1);
  g.fillRoundedRect(x - 7, y - 86, 14, 12, 4);
  g.fillStyle(0xf2c43d, 1);
  g.fillRoundedRect(x - 3, y - 60, 6, 6, 1.5);
});

const bench = prop("bangku", 70, 50, 35, 38, (pen) => {
  pen.quad(-0.45, -0.18, 0.5, 0.25, 0x000000, 0, 0.12);
  for (const [a, b] of [[-0.38, -0.08], [0.3, -0.08], [-0.38, 0.12], [0.3, 0.12]] as const) pen.box(a, b, a + 0.07, b + 0.07, 0, 9, { top: 0x4d555f });
  pen.box(-0.42, -0.14, 0.42, 0.18, 9, 3, { top: 0xc98b4e });
  pen.box(-0.42, -0.16, 0.42, -0.08, 12, 11, { top: 0xb87a40 });
});

const bin = prop("tong_sampah", 30, 44, 15, 38, (pen) => {
  pen.quad(-0.12, -0.12, 0.18, 0.18, 0x000000, 0, 0.14);
  pen.box(-0.12, -0.12, 0.12, 0.12, 0, 16, { top: 0x37a85a });
  pen.box(-0.14, -0.14, 0.14, 0.14, 16, 3, { top: 0x2f8f5a });
});

const planter = prop("pot_bunga", 70, 50, 35, 36, (pen) => {
  pen.quad(-0.45, -0.2, 0.5, 0.26, 0x000000, 0, 0.12);
  pen.box(-0.42, -0.16, 0.42, 0.18, 0, 8, { top: 0x6b4a30, left: 0xc8633f, right: 0xa8502f });
  const flowers = [0xe5302c, 0xf2c43d, 0xffffff, 0xf07fb0, 0x9b6ae0];
  for (let i = 0; i < 9; i++) {
    const gx = -0.34 + (i % 5) * 0.17;
    const gy = -0.06 + Math.floor(i / 5) * 0.14;
    pen.circle(gx, gy, 12, 4, 0x4f9a48);
    pen.circle(gx, gy, 15, 2.6, flowers[i % flowers.length] ?? 0xe5302c);
  }
});

const ondel = prop("ondel_ondel", 60, 150, 30, 140, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  shadow(g, x, y, 30);
  // skirt / body
  g.fillStyle(0xe5302c, 1);
  g.fillPoints([{ x: x - 16, y }, { x: x + 16, y }, { x: x + 12, y: y - 60 }, { x: x - 12, y: y - 60 }], true);
  g.fillStyle(0xf2c43d, 1);
  for (let i = 0; i < 4; i++) g.fillRect(x - 15 + i * 0.5, y - 12 - i * 14, 30 - i, 3);
  g.fillStyle(0x2f8f5a, 1);
  g.fillRoundedRect(x - 14, y - 72, 28, 16, 6);
  // big friendly mask
  g.fillStyle(0xf6efe0, 1);
  g.fillCircle(x, y - 90, 17);
  g.fillStyle(0xe5302c, 1);
  g.fillEllipse(x - 8, y - 82, 7, 4);
  g.fillEllipse(x + 8, y - 82, 7, 4);
  eye(g, x - 6, y - 92, 3);
  eye(g, x + 6, y - 92, 3);
  g.lineStyle(1.6, 0x3a2a33, 1);
  g.beginPath();
  g.arc(x, y - 84, 4, 0.15 * Math.PI, 0.85 * Math.PI, false);
  g.strokePath();
  // crown of coconut-leaf ribbons
  const cols = [0xf2c43d, 0xe5302c, 0x4f8fe8, 0x58c46d, 0xf07fb0];
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.05 + (i / 8) * 0.9);
    g.fillStyle(cols[i % cols.length] ?? 0xf2c43d, 1);
    g.fillEllipse(x + Math.cos(a) * 18, y - 104 + Math.sin(a) * 14, 6, 14);
  }
  g.fillStyle(0xf2c43d, 1);
  g.fillRoundedRect(x - 15, y - 108, 30, 6, 3);
});

const carousel = prop("komidi_putar", 160, 160, 80, 128, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  shadow(g, x, y, 130);
  g.fillStyle(0xd9dde3, 1);
  g.fillEllipse(x, y - 4, 120, 40);
  g.fillStyle(0xf4f6f8, 1);
  g.fillEllipse(x, y - 8, 116, 36);
  const horses = [0xffffff, 0xf2c43d, 0xf07fb0, 0x6fa8ff, 0x8fd65a];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.1 + (i / 4) * 0.8);
    const hx = x + Math.cos(a) * 46;
    const hy = y - 10 + Math.sin(a) * 12;
    g.fillStyle(0xf0c04a, 1);
    g.fillRect(hx - 1, hy - 70, 2, 64);
    g.fillStyle(horses[i] ?? 0xffffff, 1);
    g.fillEllipse(hx, hy - 24, 20, 12);
    g.fillCircle(hx + 9, hy - 30, 5.5);
  }
  g.fillStyle(0xf0c04a, 1);
  g.fillRect(x - 3, y - 92, 6, 84);
  puffyDome(g, x, y - 82, 62, 20, 30, 0xe5302c, [0xffffff, 0xf2c43d, 0xe5302c]);
  g.fillStyle(0xf2c43d, 1);
  g.fillCircle(x, y - 116, 5);
});

export const LIFE_ASSETS: readonly AssetSpec[] = [
  ...chicken,
  ...cat,
  ...monkey,
  ...pigeon,
  ...bird("burung", 0x4f86d8, 0xfdf6ea, 0x3a68b8, 0xf2a93d),
  ...bird("camar", 0xf6f8fb, 0xffffff, 0xaab4c0, 0xf2c43d),
  cloud("awan_a", [[-70, 30], [-30, 44], [16, 54], [62, 38], [100, 24]], 17),
  cloud("awan_b", [[-40, 28], [0, 40], [40, 30]], 29),
  cloud("awan_c", [[-100, 26], [-58, 40], [-10, 50], [40, 46], [86, 34], [120, 22]], 43),
  powerPole,
  bench,
  bin,
  planter,
  ondel,
  carousel,
];

export const ANIMALS = ["ayam", "kucing", "monyet", "merpati", "rusa", "kuda"] as const;
export type AnimalKind = (typeof ANIMALS)[number];
