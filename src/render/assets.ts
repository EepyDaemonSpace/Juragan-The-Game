/**
 * Original vector asset set for tycoon mode, authored in code and baked into
 * textures at boot (see docs/art/tycoon-art-direction.md for the brief and
 * docs/art/tycoon-asset-manifest.json for the full list).
 *
 * Every texture has a ground anchor: place the image at the screen position
 * of its ground point and call setOrigin(ax / w, ay / h).
 */

import type { Pen} from "./iso";
import { puffyDome } from "./chibi";
import { shade } from "./iso";

export interface AssetSpec {
  readonly key: string;
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  /** Bake resolution override (big scenery uses less to save memory). */
  readonly res?: number;
  /**
   * Texture px per drawn px for assets baked lazily (vehicles, scenery),
   * before the size factor; overrides the registry's default density.
   */
  readonly density?: number;
  /** Add the chibi ink outline around the silhouette when baking (default true). */
  readonly outline?: boolean;
  readonly draw: (pen: Pen) => void;
}

// ------------------------------------------------------------------ palette

export const PAL = {
  outline: 0x2d2a3e,
  skin: [0xf5d0b0, 0xd9a47c, 0x9c6a48] as const,
  hair: [0x2b2321, 0x5a3b28, 0x1c1c2a, 0xb0602f] as const,
  shirts: [0xe8574f, 0x4f8fe8, 0x58c46d, 0xf2b33d, 0x9b6ae0, 0x3fc1c9, 0xf07fb0, 0xffffff, 0x6d7a8c, 0xff8a3d, 0x2f5fa8, 0x9bd65a] as const,
  pants: [0x34405a, 0x4a3b33, 0x2b2b33, 0x5b6c8f] as const,
  steel: 0xc4ccd5,
  steelDark: 0x7b8591,
  booth: 0xd9484f,
  tableTop: 0x5cc6b8,
  wood: 0xc98b4e,
  darkWood: 0x6b3f2a,
  gold: 0xf0c04a,
  velvet: 0x7b4bb7,
  leaf: 0x5cb85c,
  leafLight: 0x86d66b,
  leafDark: 0x3f9a48,
  trunk: 0x8a5a3c,
  carColors: [0xe8574f, 0xf2c43d, 0x4f8fe8, 0x58c46d, 0xffffff, 0x9b6ae0] as const,
};

// People live in people.ts (chibi style).

// --------------------------------------------------------------- furniture

const shadowQuad = (pen: Pen, r: number, alpha = 0.16) => pen.quad(-r, -r, r + 0.1, r + 0.1, 0x000000, 0, alpha);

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

function furnitureAssets(): AssetSpec[] {
  const A: AssetSpec[] = [];

  A.push({
    key: "table_dining",
    w: 80,
    h: 64,
    ax: 40,
    ay: 40,
    draw: (pen) => {
      shadowQuad(pen, 0.4);
      pen.box(-0.07, -0.07, 0.07, 0.07, 0, 15, { top: PAL.steelDark });
      pen.box(-0.42, -0.42, 0.42, 0.42, 15, 3, { top: PAL.tableTop });
      pen.ellipse(-0.12, 0.05, 10, 5, 0xffffff, 1, 18);
      pen.ellipse(0.18, -0.1, 4, 6, 0xf2b33d, 1, 21);
    },
  });
  A.push(chairAsset("booth_l", PAL.booth, -1, 24));
  A.push(chairAsset("booth_r", PAL.booth, 1, 24));

  A.push({
    key: "table_vip",
    w: 80,
    h: 72,
    ax: 40,
    ay: 44,
    draw: (pen) => {
      shadowQuad(pen, 0.42);
      pen.box(-0.08, -0.08, 0.08, 0.08, 0, 15, { top: PAL.gold });
      pen.box(-0.45, -0.45, 0.45, 0.45, 15, 3, { top: PAL.darkWood });
      pen.quad(-0.38, -0.38, 0.38, 0.38, 0xf6efe0, 18.2);
      pen.box(-0.04, -0.04, 0.04, 0.04, 18, 10, { top: 0xfff3d0 });
      pen.circle(0, 0, 30, 2.5, 0xffc94a);
    },
  });
  A.push(chairAsset("vipchair_l", PAL.velvet, -1, 28));
  A.push(chairAsset("vipchair_r", PAL.velvet, 1, 28));

  A.push({
    key: "table_terrace",
    w: 128,
    h: 128,
    ax: 64,
    ay: 92,
    draw: (pen) => {
      shadowQuad(pen, 0.45);
      pen.box(-0.06, -0.06, 0.06, 0.06, 0, 15, { top: 0x6d5038 });
      pen.box(-0.42, -0.42, 0.42, 0.42, 15, 3, { top: PAL.wood });
      pen.box(-0.025, -0.025, 0.025, 0.025, 18, 44, { top: 0xeeeeee });
      // puffy striped umbrella
      const rim = pen.p(0, 0, 58);
      puffyDome(pen.g, rim.x, rim.y, 44, 20, 18, 0xf06b5b, [0xffffff, 0xe5484f]);
    },
  });
  A.push(chairAsset("chair_l", 0xb07a45, -1, 18));
  A.push(chairAsset("chair_r", 0xb07a45, 1, 18));

  A.push({
    key: "stove",
    w: 96,
    h: 96,
    ax: 48,
    ay: 60,
    draw: (pen) => {
      shadowQuad(pen, 0.5);
      pen.box(-0.5, -0.38, 0.5, 0.38, 0, 22, { top: PAL.steel });
      pen.quad(-0.42, -0.3, 0.42, 0.3, 0x3c4148, 22.2);
      pen.leftPanel(0.38, -0.35, 0.35, 5, 15, 0x4d555f);
      pen.ellipse(-0.2, 0, 14, 7, 0x6b737d, 1, 22.5);
      pen.ellipse(0.22, 0, 14, 7, 0x6b737d, 1, 22.5);
      // wok + pot
      pen.ellipse(-0.2, 0, 16, 8, 0x2d2a3e, 1, 25);
      pen.ellipse(-0.2, 0, 11, 5, 0xe8a54a, 1, 26);
      pen.box(0.08, -0.12, 0.36, 0.12, 23, 10, { top: 0xd9484f });
      pen.ellipse(0.22, 0, 10, 5, 0xf2e2c4, 1, 33.5);
    },
  });

  A.push({
    key: "fridge",
    w: 72,
    h: 120,
    ax: 36,
    ay: 92,
    draw: (pen) => {
      shadowQuad(pen, 0.4);
      pen.box(-0.4, -0.32, 0.4, 0.32, 0, 60, { top: 0xeef3f6 });
      pen.leftPanel(0.32, -0.36, 0.36, 22, 23, 0xb8c2cc);
      pen.leftPanel(0.32, 0.26, 0.3, 28, 44, 0x9aa5b1);
      pen.leftPanel(0.32, 0.26, 0.3, 8, 18, 0x9aa5b1);
    },
  });

  A.push({
    key: "counter",
    w: 160,
    h: 96,
    ax: 80,
    ay: 56,
    draw: (pen) => {
      shadowQuad(pen, 0.5);
      pen.box(-1.1, -0.28, 1.1, 0.28, 0, 18, { top: 0xdfe5ea });
      pen.leftPanel(0.28, -1.05, 1.05, 3, 15, 0xb7c0c9);
      pen.ellipse(-0.6, 0, 12, 6, 0xffffff, 1, 18.5);
      pen.ellipse(0.1, 0, 12, 6, 0xffffff, 1, 18.5);
      pen.box(0.55, -0.12, 0.8, 0.12, 18, 6, { top: 0xf2b33d });
    },
  });

  A.push({
    key: "oven",
    w: 80,
    h: 100,
    ax: 40,
    ay: 70,
    draw: (pen) => {
      shadowQuad(pen, 0.42);
      pen.box(-0.42, -0.36, 0.42, 0.36, 0, 34, { top: 0x4d555f });
      pen.leftPanel(0.36, -0.3, 0.3, 8, 24, 0xf2b33d, 0.85);
      pen.leftPanel(0.36, -0.25, 0.25, 11, 21, 0xffde8a, 0.9);
    },
  });

  A.push({
    key: "sink",
    w: 80,
    h: 72,
    ax: 40,
    ay: 46,
    draw: (pen) => {
      shadowQuad(pen, 0.42);
      pen.box(-0.45, -0.32, 0.45, 0.32, 0, 18, { top: PAL.steel });
      pen.quad(-0.32, -0.2, 0.32, 0.2, 0x8fa3b5, 18.3);
      pen.box(-0.03, -0.3, 0.03, -0.24, 18, 10, { top: PAL.steelDark });
    },
  });

  A.push({
    key: "toilet_stall",
    w: 96,
    h: 120,
    ax: 48,
    ay: 80,
    draw: (pen) => {
      shadowQuad(pen, 0.45, 0.1);
      pen.box(-0.48, -0.5, -0.42, 0.5, 0, 40, { top: 0x6fb3d2 });
      pen.box(-0.48, -0.5, 0.48, -0.44, 0, 40, { top: 0x6fb3d2 });
      pen.ellipse(0, -0.12, 16, 9, 0xffffff, 1, 6);
      pen.box(-0.12, -0.42, 0.12, -0.28, 0, 16, { top: 0xffffff });
      pen.box(0.42, -0.5, 0.48, 0.15, 0, 40, { top: 0x5b9fc0 });
    },
  });

  A.push({
    key: "shelf",
    w: 96,
    h: 120,
    ax: 48,
    ay: 76,
    draw: (pen) => {
      shadowQuad(pen, 0.45);
      const colors = [0xf2b33d, 0xd9484f, 0x4f8fe8, 0x58c46d, 0xc98b4e];
      for (let lvl = 0; lvl < 3; lvl++) {
        const z = 4 + lvl * 16;
        pen.box(-0.55, -0.25, 0.55, 0.25, z, 2, { top: PAL.steelDark });
        for (let i = 0; i < 3; i++) {
          const x = -0.45 + i * 0.32;
          pen.box(x, -0.18, x + 0.24, 0.18, z + 2, 9, { top: colors[(i + lvl * 2) % colors.length] ?? 0xc98b4e });
        }
      }
      pen.box(-0.58, 0.2, -0.53, 0.25, 0, 52, { top: 0x5b636e });
      pen.box(0.53, 0.2, 0.58, 0.25, 0, 52, { top: 0x5b636e });
    },
  });

  A.push({
    key: "crate",
    w: 64,
    h: 64,
    ax: 32,
    ay: 44,
    draw: (pen) => {
      shadowQuad(pen, 0.3);
      pen.box(-0.3, -0.3, 0.3, 0.3, 0, 16, { top: 0xd6a467 });
      pen.leftPanel(0.3, -0.28, 0.28, 7, 9, 0xa8763f);
    },
  });

  A.push({
    key: "freezer",
    w: 96,
    h: 80,
    ax: 48,
    ay: 54,
    draw: (pen) => {
      shadowQuad(pen, 0.5);
      pen.box(-0.6, -0.32, 0.6, 0.32, 0, 20, { top: 0xf4f8fb });
      pen.quad(-0.5, -0.24, 0.5, 0.24, 0xbfe3f2, 20.3);
    },
  });

  A.push({
    key: "sofa",
    w: 128,
    h: 80,
    ax: 64,
    ay: 52,
    draw: (pen) => {
      shadowQuad(pen, 0.55);
      pen.box(-0.9, -0.35, 0.9, 0.35, 0, 10, { top: 0xe0704a });
      pen.box(-0.9, -0.42, 0.9, -0.22, 0, 24, { top: 0xc95c3a });
      pen.box(-0.98, -0.42, -0.8, 0.35, 0, 16, { top: 0xc95c3a });
      pen.box(0.8, -0.42, 0.98, 0.35, 0, 16, { top: 0xc95c3a });
    },
  });

  A.push({
    key: "lockers",
    w: 96,
    h: 128,
    ax: 48,
    ay: 84,
    draw: (pen) => {
      shadowQuad(pen, 0.45);
      pen.box(-0.6, -0.25, 0.6, 0.25, 0, 52, { top: 0x6fa8dc });
      for (let i = 0; i < 3; i++) {
        const a = -0.55 + i * 0.4;
        pen.leftPanel(0.25, a, a + 0.34, 4, 48, 0x5b93c7);
        pen.leftPanel(0.25, a + 0.26, a + 0.3, 26, 30, 0xeef3f6);
      }
    },
  });

  A.push({
    key: "coffee_table",
    w: 80,
    h: 56,
    ax: 40,
    ay: 36,
    draw: (pen) => {
      shadowQuad(pen, 0.35);
      pen.box(-0.4, -0.3, 0.4, 0.3, 0, 8, { top: PAL.wood });
      pen.ellipse(0.1, 0, 6, 4, 0xffffff, 1, 10);
    },
  });

  A.push({
    key: "desk",
    w: 128,
    h: 96,
    ax: 64,
    ay: 60,
    draw: (pen) => {
      shadowQuad(pen, 0.55);
      pen.box(-0.8, -0.35, 0.8, 0.35, 0, 18, { top: PAL.darkWood });
      pen.box(-0.25, -0.2, 0.25, -0.12, 18, 18, { top: 0x2d2a3e });
      pen.leftPanel(-0.12, -0.22, 0.22, 21, 34, 0x6fc3ff);
      pen.box(0.4, -0.1, 0.62, 0.15, 18, 3, { top: 0xffffff });
    },
  });

  A.push({
    key: "bookshelf",
    w: 96,
    h: 128,
    ax: 48,
    ay: 84,
    draw: (pen) => {
      shadowQuad(pen, 0.45);
      pen.box(-0.6, -0.2, 0.6, 0.2, 0, 56, { top: PAL.darkWood });
      const cols = [0xd9484f, 0x4f8fe8, 0xf2b33d, 0x58c46d, 0x9b6ae0];
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < 5; i++) {
          const a = -0.52 + i * 0.21;
          pen.leftPanel(0.2, a, a + 0.15, 6 + r * 17, 18 + r * 17, cols[(i + r) % cols.length] ?? 0xffffff);
        }
      }
    },
  });

  A.push({
    key: "plant",
    w: 56,
    h: 80,
    ax: 28,
    ay: 64,
    draw: (pen) => {
      shadowQuad(pen, 0.2);
      pen.box(-0.17, -0.17, 0.17, 0.17, 0, 12, { top: 0xc8633f });
      pen.circle(0, 0, 22, 9, PAL.leafDark);
      pen.circle(-0.12, 0.08, 26, 7, PAL.leaf);
      pen.circle(0.1, -0.08, 30, 6, PAL.leafLight);
    },
  });




  A.push({
    key: "lamp",
    w: 48,
    h: 128,
    ax: 24,
    ay: 116,
    draw: (pen) => {
      pen.ellipse(0, 0, 14, 6, 0x000000, 0.15);
      pen.box(-0.04, -0.04, 0.04, 0.04, 0, 84, { top: 0x4d555f });
      pen.box(-0.14, -0.1, 0.14, 0.1, 84, 5, { top: 0x5b636e });
      pen.ellipse(0, 0, 12, 4, 0xfff3b0, 1, 83);
    },
  });

  A.push({
    key: "cone",
    w: 40,
    h: 48,
    ax: 20,
    ay: 38,
    draw: (pen) => {
      pen.quad(-0.18, -0.18, 0.18, 0.18, 0xff8a3d, 0);
      const g = pen.g;
      const b = pen.p(0, 0, 2);
      g.fillStyle(0xff8a3d, 1);
      g.fillTriangle(b.x - 7, b.y, b.x + 7, b.y, b.x, b.y - 22);
      g.fillStyle(0xffffff, 1);
      g.fillRect(b.x - 4.5, b.y - 12, 9, 3);
    },
  });

  A.push({
    key: "parking_booth",
    w: 128,
    h: 110,
    ax: 40,
    ay: 80,
    draw: (pen) => {
      pen.quad(-0.4, -0.4, 0.5, 0.5, 0x000000, 0, 0.15);
      pen.box(-0.35, -0.35, 0.35, 0.35, 0, 34, { top: 0xf4f8fb });
      pen.leftPanel(0.35, -0.25, 0.25, 14, 28, 0x6fc3ff);
      pen.box(-0.38, -0.38, 0.38, 0.38, 34, 4, { top: 0x4f8fe8 });
      // barrier arm along +gx
      for (let i = 0; i < 6; i++) {
        pen.box(0.4 + i * 0.3, -0.04, 0.7 + i * 0.3, 0.04, 16, 3, { top: i % 2 === 0 ? 0xd9484f : 0xffffff });
      }
    },
  });

  A.push({
    key: "coin",
    w: 24,
    h: 24,
    ax: 12,
    ay: 12,
    draw: (pen) => {
      const g = pen.g;
      g.fillStyle(0xc9962c, 1);
      g.fillCircle(12, 13, 10);
      g.fillStyle(0xf6c84c, 1);
      g.fillCircle(12, 11.5, 10);
      g.fillStyle(0xffe58a, 1);
      g.fillCircle(12, 11.5, 6.5);
      g.fillStyle(0xe0a93a, 1);
      g.fillRect(10.5, 7.5, 3, 8);
    },
  });

  // Flat, screen-facing sign boards (text is overlaid at runtime).
  A.push({
    key: "sign_pylon",
    w: 150,
    h: 170,
    ax: 75,
    ay: 160,
    draw: (pen) => {
      const g = pen.g;
      const x = pen.ox;
      const y = pen.oy;
      g.fillStyle(0x000000, 0.15);
      g.fillEllipse(x, y, 30, 10);
      g.fillStyle(0x4d555f, 1);
      g.fillRect(x - 4, y - 70, 8, 70);
      g.fillStyle(0x2d2a3e, 1);
      g.fillRoundedRect(x - 70, y - 150, 140, 82, 12);
      g.lineStyle(4, 0xff5fa2, 1);
      g.strokeRoundedRect(x - 64, y - 144, 128, 70, 9);
      g.lineStyle(2, 0x6fe3ff, 1);
      g.strokeRoundedRect(x - 58, y - 138, 116, 58, 7);
    },
  });

  A.push({
    key: "billboard",
    w: 240,
    h: 200,
    ax: 120,
    ay: 190,
    draw: (pen) => {
      const g = pen.g;
      const x = pen.ox;
      const y = pen.oy;
      g.fillStyle(0x000000, 0.15);
      g.fillEllipse(x, y, 120, 20);
      g.fillStyle(0x5b636e, 1);
      g.fillRect(x - 70, y - 80, 8, 80);
      g.fillRect(x + 62, y - 80, 8, 80);
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(x - 112, y - 180, 224, 104, 10);
      g.fillStyle(0xf2b33d, 1);
      g.fillRoundedRect(x - 104, y - 172, 208, 88, 8);
      g.fillStyle(0xd9484f, 1);
      g.fillRect(x - 104, y - 110, 208, 26);
    },
  });

  A.push({
    key: "sale_sign",
    w: 170,
    h: 120,
    ax: 85,
    ay: 110,
    draw: (pen) => {
      const g = pen.g;
      const x = pen.ox;
      const y = pen.oy;
      // a banner (spanduk) board on two posts: wide enough for the label and the price
      g.fillStyle(0x000000, 0.15);
      g.fillEllipse(x - 58, y, 18, 6);
      g.fillEllipse(x + 58, y, 18, 6);
      g.fillStyle(0x6b4a30, 1);
      g.fillRect(x - 62, y - 50, 7, 50);
      g.fillRect(x + 55, y - 50, 7, 50);
      g.fillStyle(0x8a5a3c, 1);
      g.fillRect(x - 61, y - 50, 3, 50);
      g.fillRect(x + 56, y - 50, 3, 50);
      g.fillStyle(0x3a2a33, 0.25);
      g.fillRoundedRect(x - 76, y - 101, 156, 62, 8);
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(x - 78, y - 104, 156, 62, 8);
      g.lineStyle(3, 0xd9484f, 1);
      g.strokeRoundedRect(x - 74, y - 100, 148, 54, 6);
      g.fillStyle(0xd9484f, 1);
      g.fillRect(x - 74, y - 75, 148, 2);
      for (const dx of [-70, 70]) {
        g.fillStyle(0x9aa3ad, 1);
        g.fillCircle(x + dx, y - 98, 2.5);
        g.fillCircle(x + dx, y - 48, 2.5);
      }
    },
  });

  return A;
}

// Vehicles live in vehicles.ts (chibi style).

export const BASE_ASSETS: readonly AssetSpec[] = [...furnitureAssets()];
