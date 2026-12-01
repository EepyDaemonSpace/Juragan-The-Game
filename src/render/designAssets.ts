/**
 * Baked art for restaurant customization (design/GAME_DESIGN.md): the bought
 * furniture sets and stove finishes (same shapes as the originals in
 * assets.ts, new materials) and the decor props that are new to the game.
 * Restaurant scale: 1 m per tile, ~20 px per metre of height.
 */

import { FURNITURE_SETS, STOVE_FINISHES } from "@game/tycoon/designCatalog";
import type { AssetSpec } from "./assets";
import { shade, type Pen } from "./iso";

const shadowQuad = (pen: Pen, r: number, alpha = 0.16): void => pen.quad(-r, -r, r + 0.1, r + 0.1, 0x000000, 0, alpha);

function tableAsset(key: string, top: number, leg: number): AssetSpec {
  return {
    key,
    w: 80,
    h: 64,
    ax: 40,
    ay: 40,
    draw: (pen) => {
      shadowQuad(pen, 0.4);
      pen.box(-0.07, -0.07, 0.07, 0.07, 0, 15, { top: leg });
      pen.box(-0.42, -0.42, 0.42, 0.42, 15, 3, { top });
      pen.ellipse(-0.12, 0.05, 10, 5, 0xffffff, 1, 18);
      pen.ellipse(0.18, -0.1, 4, 6, 0xf2b33d, 1, 21);
    },
  };
}

function chairAsset(key: string, color: number, side: -1 | 1, back: number): AssetSpec {
  return {
    key,
    w: 64,
    h: 72,
    ax: 32,
    ay: 52,
    draw: (pen) => {
      shadowQuad(pen, 0.3, 0.12);
      pen.box(-0.28, -0.4, 0.28, 0.4, 0, 9, { top: color });
      if (side < 0) pen.box(-0.32, -0.4, -0.18, 0.4, 0, back, { top: shade(color, 0.9) });
      else pen.box(0.18, -0.4, 0.32, 0.4, 0, back, { top: shade(color, 0.9) });
    },
  };
}

/** The original stove with its body in another finish. */
function stoveAsset(key: string, body: number): AssetSpec {
  return {
    key,
    w: 96,
    h: 96,
    ax: 48,
    ay: 60,
    draw: (pen) => {
      shadowQuad(pen, 0.5);
      pen.box(-0.5, -0.38, 0.5, 0.38, 0, 22, { top: body });
      pen.quad(-0.42, -0.3, 0.42, 0.3, 0x3c4148, 22.2);
      pen.leftPanel(0.38, -0.35, 0.35, 5, 15, shade(body, 0.55));
      pen.ellipse(-0.2, 0, 14, 7, 0x6b737d, 1, 22.5);
      pen.ellipse(0.22, 0, 14, 7, 0x6b737d, 1, 22.5);
      pen.ellipse(-0.2, 0, 16, 8, 0x2d2a3e, 1, 25);
      pen.ellipse(-0.2, 0, 11, 5, 0xe8a54a, 1, 26);
      pen.box(0.08, -0.12, 0.36, 0.12, 23, 10, { top: 0xd9484f });
      pen.ellipse(0.22, 0, 10, 5, 0xf2e2c4, 1, 33.5);
    },
  };
}

/** A standing electric fan (kipas angin). */
const kipas: AssetSpec = {
  key: "kipas",
  w: 48,
  h: 80,
  ax: 24,
  ay: 64,
  draw: (pen) => {
    shadowQuad(pen, 0.22, 0.14);
    pen.ellipse(0, 0, 18, 9, 0x5b6170, 1, 0);
    pen.box(-0.03, -0.03, 0.03, 0.03, 0, 26, { top: 0x9aa3ad });
    const c = pen.p(0, 0, 34);
    pen.g.fillStyle(0xdfe5ea, 1);
    pen.g.fillCircle(c.x, c.y, 10);
    pen.g.fillStyle(0x4f8fe8, 0.55);
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3 - Math.PI / 2;
      pen.g.fillEllipse(c.x + Math.cos(a) * 4.6, c.y + Math.sin(a) * 4.6, 7, 4.4);
    }
    pen.g.fillStyle(0x2d2a3e, 1);
    pen.g.fillCircle(c.x, c.y, 2);
    pen.g.lineStyle(1, 0x9aa3ad, 1);
    pen.g.strokeCircle(c.x, c.y, 10);
  },
};

/** A fish tank on a wooden cabinet. */
const akuarium: AssetSpec = {
  key: "akuarium",
  w: 88,
  h: 96,
  ax: 44,
  ay: 62,
  draw: (pen) => {
    shadowQuad(pen, 0.5, 0.15);
    pen.box(-0.46, -0.26, 0.46, 0.26, 0, 14, { top: 0x8a5a3c });
    pen.box(-0.43, -0.23, 0.43, 0.23, 14, 20, { top: 0xbfe8f7, left: 0x8fd3ee, right: 0x6fc0e2 });
    pen.quad(-0.4, -0.2, 0.4, 0.2, 0x9fdcf3, 34.2);
    // fish and weed on the front glass
    pen.leftPanel(0.23, -0.3, -0.18, 15, 24, 0x3f9a48);
    pen.leftPanel(0.23, 0.24, 0.34, 15, 22, 0x5cb85c);
    for (const [a, z, c] of [
      [-0.05, 27, 0xff8a3d],
      [0.16, 20, 0xf2c43d],
      [-0.2, 21, 0xe8574f],
    ] as const) {
      const p = pen.p(a, 0.23, z);
      pen.g.fillStyle(c, 1);
      pen.g.fillEllipse(p.x, p.y, 7, 4);
      pen.g.fillTriangle(p.x + 3, p.y, p.x + 6, p.y - 2.5, p.x + 6, p.y + 2.5);
    }
  },
};

/** A gunungan (kayon) wayang figure on a carved stand. */
const gunungan: AssetSpec = {
  key: "gunungan",
  w: 72,
  h: 112,
  ax: 36,
  ay: 92,
  draw: (pen) => {
    shadowQuad(pen, 0.3, 0.16);
    pen.box(-0.28, -0.16, 0.28, 0.16, 0, 5, { top: 0x6b3f2a });
    pen.box(-0.025, -0.025, 0.025, 0.025, 5, 6, { top: 0x4a2a1a });
    const c = pen.p(0, 0, 10);
    const leaf = (s: number): { x: number; y: number }[] =>
      [
        [-12, -2],
        [-16, -16],
        [-11, -33],
        [0, -52],
        [11, -33],
        [16, -16],
        [12, -2],
      ].map(([x, y]) => ({ x: c.x + (x ?? 0) * s, y: c.y + (y ?? 0) * s + (1 - s) * -20 }));
    pen.poly(leaf(1), 0xa0622c);
    pen.poly(leaf(0.82), 0xf0c04a);
    pen.g.fillStyle(0xd9484f, 1);
    pen.g.fillEllipse(c.x, c.y - 14, 10, 12);
    pen.g.fillStyle(0x2d2a3e, 1);
    pen.g.fillRect(c.x - 0.8, c.y - 40, 1.6, 26);
    for (const [x, y] of [
      [-5, -30],
      [5, -30],
      [-7, -22],
      [7, -22],
      [0, -36],
    ] as const) {
      pen.g.fillStyle(0x3f9a48, 1);
      pen.g.fillCircle(c.x + x, c.y + y, 2.4);
    }
  },
};

export function designAssets(): AssetSpec[] {
  const out: AssetSpec[] = [];
  for (const set of FURNITURE_SETS) {
    // starter sets keep the original drawings
    if (!set.table.startsWith("ftable_")) continue;
    out.push(tableAsset(set.table, set.top, set.leg));
    out.push(chairAsset(`${set.chair}_l`, set.seat, -1, set.back));
    out.push(chairAsset(`${set.chair}_r`, set.seat, 1, set.back));
  }
  for (const f of STOVE_FINISHES) if (f.asset !== "stove") out.push(stoveAsset(f.asset, f.body));
  out.push(kipas, akuarium, gunungan);
  return out;
}

export const DESIGN_ASSETS: readonly AssetSpec[] = designAssets();
