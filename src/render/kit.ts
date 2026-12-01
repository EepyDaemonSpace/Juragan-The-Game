/**
 * Indonesian location kit — original vector art for the neighbourhoods
 * around each branch: building styles (ruko, kampung houses with genteng
 * roofs, colonial halls, pecinan shophouses, joglo pavilions, Balinese bale,
 * art deco, towers), landmarks (stylised national monuments, temples,
 * mosque, Ferris wheel, port cranes), nature (palms, banyan, pines) and street
 * life (angkot, bajaj, ojek, becak, andong, gerobak, flags, penjor).
 *
 * Buildings are drawn with their back grid corner at the origin and occupy
 * [0,w)×[0,d); `FOOTPRINT` gives w/d so scenery can place and depth-sort them.
 */

import type { AssetSpec } from "./assets";
import type { Pen} from "./iso";
import { onionTip, puffyDome } from "./chibi";
import { shade } from "./iso";
import { drawHotel, drawHouse, drawMall, drawRuko, drawTower, type RukoUnit } from "./town";
import { drawArtDeco, drawBale, drawCafe, drawColonial, drawJoglo, drawPecinan, drawVilla, drawWarehouse } from "./town2";

const M = 8; // texture margin, px

export interface Footprint {
  readonly w: number;
  readonly d: number;
}

export const FOOTPRINT = new Map<string, Footprint>();

/** Spec for something occupying [0,w)×[0,d) and rising `tall` px. */
export function bld(key: string, w: number, d: number, tall: number, draw: (pen: Pen) => void, res = 1.5): AssetSpec {
  FOOTPRINT.set(key, { w, d });
  return {
    key,
    w: (w + d) * 32 + M * 2,
    h: (w + d) * 16 + tall + M * 2,
    ax: d * 32 + M,
    ay: tall + M,
    res,
    draw,
  };
}

/** Spec for a small prop anchored at its ground centre. */
export function prop(key: string, w: number, h: number, ax: number, ay: number, draw: (pen: Pen) => void, res = 2): AssetSpec {
  return { key, w, h, ax, ay, res, draw };
}

function windows(
  pen: Pen,
  w: number,
  d: number,
  h: number,
  o: { z0?: number; floor?: number; spacing?: number; ww?: number; wh?: number; color?: number; frame?: number } = {},
): void {
  const z0 = o.z0 ?? 10;
  const floor = o.floor ?? 22;
  const spacing = o.spacing ?? 0.8;
  const ww = o.ww ?? 0.45;
  const wh = o.wh ?? 12;
  const c = o.color ?? 0x6fb8e8;
  for (let z = z0; z + wh <= h - 4; z += floor) {
    for (let a = 0.3; a + ww <= w - 0.2; a += spacing) {
      if (o.frame !== undefined) pen.leftPanel(d, a - 0.04, a + ww + 0.04, z - 1.5, z + wh + 1.5, o.frame);
      pen.leftPanel(d, a, a + ww, z, z + wh, c);
      pen.leftPanel(d, a, a + ww, z + wh - 3, z + wh, shade(c, 1.25));
    }
    for (let a = 0.3; a + ww <= d - 0.2; a += spacing) {
      if (o.frame !== undefined) pen.rightPanel(w, a - 0.04, a + ww + 0.04, z - 1.5, z + wh + 1.5, shade(o.frame, 0.85));
      pen.rightPanel(w, a, a + ww, z, z + wh, shade(c, 0.78));
    }
  }
}

function shadow(pen: Pen, w: number, d: number): void {
  pen.quad(-0.1, -0.1, w + 0.45, d + 0.45, 0x000000, 0, 0.14);
}

// ------------------------------------------------------------ city blocks

function tower(key: string, w: number, d: number, h: number, body: number, glass: number): AssetSpec {
  const style = key.endsWith("b") ? "ribbon" : "grid";
  return bld(key, w, d, h + 30, (pen) => {
    drawTower(pen, { w, d, pod: 44, th: h - 44, body, glass, style, crown: key.endsWith("a") ? "mast" : key.endsWith("b") ? "helipad" : "setback", inset: 0.3, seed: w * 7 + h });
  });
}

function office(key: string, w: number, d: number, h: number, body: number): AssetSpec {
  return bld(key, w, d, h + 16, (pen) => {
    drawTower(pen, { w, d, pod: 26, th: h - 26, body, glass: 0x6fb8e8, style: "strip", crown: "flat", inset: 0.22, seed: h });
  });
}

function mall(key: string): AssetSpec {
  const [w, d, h] = [6, 4, 80];
  return bld(key, w, d, h + 10, (pen) => drawMall(pen, w, d, h));
}

const RUKO_SIGNS = [0xe5302c, 0x2f7fd8, 0xf2c43d, 0x37a85a, 0xff8a3d];

function ruko(key: string, body: number, awning: number): AssetSpec {
  const [w, d, fd, floors, FH] = [3, 1.5, 2, 2, 30];
  return bld(key, w, fd, floors * FH + 8, (pen) => {
    const units: RukoUnit[] = [0, 1].map((k) => ({
      sign: k ? awning : (RUKO_SIGNS[(w + body) % RUKO_SIGNS.length] ?? 0xe5302c),
      awning: k ? -1 : awning,
      kind: k ? "rolling" : "open",
      ac: k === 1,
      plants: k === 0,
      balkon: k === 0,
      rail: k ? "besi" : "kaca",
      seed: k + body,
    }));
    drawRuko(pen, { w, d, fd, floors, FH, body, units, tank: 0x2f7fd8, banner: -1, bikes: 1, bikeColor: awning, glass: 0x7fc3ea });
  });
}

const YARD = [0x9fd56f, 0xd8c7a0, 0xc9c4b8, 0x9fd56f];

function rumah(key: string, wall: number, roof: number): AssetSpec {
  const [fw, fd, hw, hd] = [2, 2, 1.28, 1.2];
  const x0 = 0.1;
  const y0 = 0.1;
  const gable = key.endsWith("b") || key.endsWith("d");
  return bld(key, fw, fd, 56, (pen) => {
    drawHouse(pen, {
      fw, fd, x0, y0, x1: x0 + hw, y1: y0 + hd, wallH: 27, roofH: 17, wall, roof, gable, twoStory: false,
      doorX: 0.45, door: key.endsWith("c") ? 0x3c6e57 : 0x6b3f2a, porch: true, tank: true, tankColor: key.endsWith("d") ? 0xff8a3d : 0x2f7fd8,
      laundry: false, bike: key.endsWith("a") || key.endsWith("c"), bikeColor: 0xe5302c, carport: false, carColor: 0xf4f6f8,
      ac: false, dish: key.endsWith("c"), grille: true, stone: !key.endsWith("b"), yard: YARD[key.charCodeAt(key.length - 1) % 4] ?? 0x9fd56f, seed: key.charCodeAt(key.length - 1),
    });
  });
}

function colonial(key: string, w: number, d: number, roof: number): AssetSpec {
  const h = 56;
  return bld(key, w, d, h + 30, (pen) => {
    drawColonial(pen, { w, d: d - 0.5, fd: d, h, wall: 0xf6f3ea, trim: 0x3c6e57, roof, roofH: 24, porch: true });
  });
}

function pecinan(key: string, wall: number): AssetSpec {
  const [w, d, h] = [3, 2, 46];
  return bld(key, w, d, h + 24, (pen) => drawPecinan(pen, w, d, h, wall));
}

function joglo(key: string, w: number, roof: number): AssetSpec {
  return bld(key, w, w, 92, (pen) => drawJoglo(pen, w, roof));
}

function bale(key: string, w: number): AssetSpec {
  return bld(key, w, w, 78, (pen) => drawBale(pen, w));
}

function villa(key: string): AssetSpec {
  const [w, d] = [4, 4];
  return bld(key, w, d, 56, (pen) => drawVilla(pen, w, d));
}

function artdeco(key: string, body: number): AssetSpec {
  const [w, d, h] = [3, 3, 78];
  return bld(key, w, d, h + 40, (pen) => drawArtDeco(pen, body, w, d, h));
}

function warehouse(key: string, roof: number): AssetSpec {
  const [w, d, h] = [5, 3, 60];
  return bld(key, w, d, h + 22, (pen) => drawWarehouse(pen, w, d, h, roof));
}

function hotel(key: string, body: number): AssetSpec {
  const [w, d, h] = [4, 3, 118];
  return bld(key, w, d, h + 14, (pen) => drawHotel(pen, { w, d, h, body }));
}

function cafe(key: string, awning: number): AssetSpec {
  const [w, d, h] = [2, 2, 28];
  return bld(key, w, d, h + 20, (pen) => drawCafe(pen, w, d, h, awning));
}

function masjid(key: string): AssetSpec {
  const [w, d, h] = [4, 4, 34];
  return bld(key, w, d, 150, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, h, { top: 0xf6f3ea, left: 0xf3efe4, right: 0xd8d2c4 });
    for (let a = 0.4; a < w - 0.3; a += 0.9) {
      pen.leftPanel(d, a, a + 0.45, 6, 26, 0x2f8f6a);
      pen.circle(a + 0.22, d, 26, 4, 0x2f8f6a);
    }
    pen.box(0.2, 0.2, w - 0.2, d - 0.2, h, 4, { top: 0xe8e2d4 });
    // dome
    const c = pen.p(w / 2, d / 2, h + 4);
    const g = pen.g;
    g.fillStyle(0x2f8f6a, 1);
    g.fillEllipse(c.x, c.y - 14, 76, 56);
    g.fillStyle(0x3fa67c, 1);
    g.fillEllipse(c.x - 10, c.y - 22, 34, 22);
    g.fillStyle(0xf0c04a, 1);
    g.fillRect(c.x - 1.5, c.y - 54, 3, 14);
    g.fillCircle(c.x, c.y - 56, 4);
    // minaret
    pen.box(w - 0.6, d - 0.6, w - 0.1, d - 0.1, 0, 120, { top: 0xf6f3ea, left: 0xf3efe4, right: 0xd8d2c4 });
    pen.box(w - 0.7, d - 0.7, w, d, 96, 4, { top: 0x2f8f6a });
    const m = pen.p(w - 0.35, d - 0.35, 124);
    g.fillStyle(0x2f8f6a, 1);
    g.fillEllipse(m.x, m.y, 16, 14);
    g.fillStyle(0xf0c04a, 1);
    g.fillRect(m.x - 1, m.y - 16, 2, 10);
  });
}

// --------------------------------------------------------------- landmarks

function tugu(key: string, h: number, tip: number): AssetSpec {
  const [w, d] = [2, 2];
  return bld(key, w, d, h + 40, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 8, { top: 0xd9d4c8 });
    pen.box(0.5, 0.5, 1.5, 1.5, 8, 14, { top: 0xf6f3ea });
    for (let i = 0; i < 6; i++) {
      const r = 0.3 - i * 0.03;
      pen.box(1 - r, 1 - r, 1 + r, 1 + r, 22 + i * ((h - 22) / 6), (h - 22) / 6, { top: 0xf7f4ee, left: 0xf2eee5, right: 0xd2ccbf });
    }
    const t = pen.p(1, 1, h);
    const g = pen.g;
    onionTip(g, t.x, t.y, 7, tip);
  });
}

function tuguPahlawan(): AssetSpec {
  const [w, d] = [3, 3];
  return bld("lm_tugu_pahlawan", w, d, 200, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 10, { top: 0xd9d4c8 });
    const b = pen.p(1.5, 1.5, 10);
    const g = pen.g;
    // chubby rounded "bullet" column: curved sides tapering to a round top
    const side = (sgn: number) => {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        pts.push({ x: b.x + sgn * 19 * Math.pow(1 - t, 0.55), y: b.y - t * 160 });
      }
      return pts;
    };
    g.fillStyle(0xf7f4ee, 1);
    g.fillPoints([{ x: b.x, y: b.y + 6 }, ...side(-1), { x: b.x, y: b.y - 166 }], true);
    g.fillStyle(0xd2ccbf, 1);
    g.fillPoints([{ x: b.x, y: b.y + 6 }, ...side(1), { x: b.x, y: b.y - 166 }], true);
    g.fillStyle(0xf7f4ee, 1);
    g.fillCircle(b.x, b.y - 162, 5);
    // cylinder shading: warm lit flank on the left, glossy streak, cool core shadow
    g.fillStyle(0xffe9c8, 0.5);
    g.fillPoints([{ x: b.x - 19, y: b.y }, ...side(-1).filter((_, i) => i < 9), { x: b.x - 4, y: b.y - 124 }, { x: b.x - 6, y: b.y }], true);
    g.fillStyle(0xffffff, 0.75);
    g.fillEllipse(b.x - 9, b.y - 90, 5, 110);
    g.fillStyle(0x9aa3ad, 0.25);
    g.fillEllipse(b.x + 13, b.y - 70, 8, 120);
    g.lineStyle(1.6, 0xc4beb0, 1);
    for (let i = 1; i < 6; i++) {
      const hw = 19 * Math.pow(1 - (i * 26) / 160, 0.55);
      g.lineBetween(b.x - hw, b.y - i * 26, b.x + hw, b.y - i * 26);
      g.lineStyle(1, 0xffffff, 0.6);
      g.lineBetween(b.x - hw + 1, b.y - i * 26 - 1.5, b.x + hw * 0.4, b.y - i * 26 - 1.5);
      g.lineStyle(1.6, 0xc4beb0, 1);
    }
    g.fillStyle(0x2a1a20, 0.22);
    g.fillEllipse(b.x, b.y + 4, 46, 9);
  });
}

function candi(key: string, w: number, tiers: number): AssetSpec {
  const d = w;
  const stone = 0x8d8478;
  return bld(key, w, d, 40 + tiers * 34 + 40, (pen) => {
    shadow(pen, w, d);
    let z = 0;
    for (let i = 0; i < 3; i++) {
      const r = i * (w * 0.08);
      pen.box(r, r, w - r, d - r, z, 10, { top: 0xa69c8e, left: 0x938a7d, right: 0x7a7266 });
      z += 10;
    }
    const c = w / 2;
    for (let i = 0; i < tiers; i++) {
      const r = w * 0.32 * (1 - i / (tiers + 1));
      pen.box(c - r, c - r, c + r, c + r, z, 26, { top: 0xa69c8e, left: stone, right: 0x6f675c });
      pen.leftPanel(c + r, c - r * 0.3, c + r * 0.3, z + 6, z + 20, 0x5a5348);
      // corner mini stupas
      for (const [x, y] of [[c - r, c + r], [c + r, c + r], [c + r, c - r]] as const) pen.circle(x, y, z + 30, 3.5, 0x9a907f);
      z += 34;
    }
    const t = pen.p(c, c, z);
    const g = pen.g;
    // stacked round bell tip (ratna) instead of a sharp spike
    g.fillStyle(0x8d8478, 1);
    g.fillEllipse(t.x, t.y - 3, 18, 10);
    g.fillEllipse(t.x, t.y - 12, 13, 12);
    onionTip(g, t.x, t.y - 16, 5, 0x9a907f);
  });
}

function candiBentar(): AssetSpec {
  const [w, d] = [4, 1];
  return bld("lm_candi_bentar", w, d, 130, (pen) => {
    shadow(pen, w, d);
    for (const x0 of [0, w / 2 + 0.45]) {
      const x1 = x0 + w / 2 - 0.45;
      let z = 0;
      for (let i = 0; i < 6; i++) {
        const r = i * 0.08;
        pen.box(x0 + r, r * 0.5, x1 - r, d - r * 0.5, z, 18, { top: 0xc46a4c, left: 0xb5523b, right: 0x8f3f2c });
        pen.leftPanel(d - r * 0.5, x0 + r + 0.05, x1 - r - 0.05, z + 15, z + 18, 0xa69c8e);
        z += 18;
      }
    }
  });
}

function pura(): AssetSpec {
  const [w, d] = [2, 2];
  return bld("lm_pura", w, d, 200, (pen) => {
    shadow(pen, w, d);
    pen.box(0.1, 0.1, w - 0.1, d - 0.1, 0, 22, { top: 0xa69c8e, left: 0xb5523b, right: 0x8f3f2c });
    pen.box(0.9, 0.9, 1.1, 1.1, 22, 130, { top: 0x5a3b28 });
    for (let i = 0; i < 7; i++) {
      const r = 1.05 - i * 0.11;
      pen.hipRoof(1 - r, 1 - r, 1 + r, 1 + r, 30 + i * 22, 12, 0x2e2a26);
    }
  });
}

function klenteng(): AssetSpec {
  const [w, d, h] = [5, 3, 40];
  return bld("lm_klenteng", w, d, h + 60, (pen) => {
    shadow(pen, w, d);
    pen.box(-0.1, -0.1, w + 0.1, d + 0.1, 0, 6, { top: 0xd9d4c8 });
    pen.box(0, 0, w, d, 6, h, { top: 0xd9312d, left: 0xc8312d, right: 0x9e2522 });
    pen.leftPanel(d, 1.8, 3.2, 6, 34, 0x5a2c16);
    pen.leftPanel(d, 1.9, 3.1, 8, 32, 0xe8b04a);
    pen.hipRoof(-0.4, -0.4, w + 0.4, d + 0.4, h + 6, 16, 0x2f8f5a);
    pen.hipRoof(0.8, 0.5, w - 0.8, d - 0.5, h + 26, 20, 0x2f8f5a);
    const r = pen.p(w / 2, d / 2, h + 46);
    const g = pen.g;
    g.fillStyle(0xf0c04a, 1);
    g.fillCircle(r.x, r.y - 4, 5);
    for (const a of [0.6, 1.4, 3.6, 4.4]) pen.circle(a, d + 0.2, 30, 4, 0xd9484f);
  });
}

function gedungSate(): AssetSpec {
  const [w, d, h] = [7, 3, 40];
  return bld("lm_gedung_sate", w, d, 150, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, h, { top: 0xf6f3ea, left: 0xf3efe4, right: 0xd8d2c4 });
    windows(pen, w, d, h, { z0: 8, floor: 16, spacing: 0.5, ww: 0.28, wh: 10, color: 0x6b5a4a });
    pen.hipRoof(-0.1, -0.1, w + 0.1, d + 0.1, h, 14, 0x7a7a7a);
    // central tower with tiered roof and skewer spire
    pen.box(2.8, 0.6, 4.2, 2.4, h, 34, { top: 0xf6f3ea, left: 0xf3efe4, right: 0xd8d2c4 });
    pen.hipRoof(2.6, 0.4, 4.4, 2.6, h + 34, 18, 0x6b6b6b);
    pen.hipRoof(3.0, 0.9, 4.0, 2.1, h + 50, 16, 0x6b6b6b);
    const t = pen.p(3.5, 1.5, h + 66);
    const g = pen.g;
    g.fillStyle(0x3a3a3a, 1);
    g.fillRect(t.x - 1, t.y - 34, 2, 34);
    for (let i = 0; i < 6; i++) g.fillCircle(t.x, t.y - 8 - i * 4.5, 2.4);
  });
}

function bianglala(): AssetSpec {
  return prop("lm_bianglala", 240, 300, 120, 286, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.fillStyle(0x000000, 0.14);
    g.fillEllipse(x, y, 140, 30);
    g.lineStyle(7, 0x6d7a8c, 1);
    g.lineBetween(x - 50, y, x, y - 140);
    g.lineBetween(x + 50, y, x, y - 140);
    const cy = y - 150;
    g.lineStyle(5, 0xe8574f, 1);
    g.strokeCircle(x, cy, 110);
    g.lineStyle(2, 0xf6f3ea, 1);
    g.strokeCircle(x, cy, 100);
    const colors = [0xe8574f, 0xf2c43d, 0x4f8fe8, 0x58c46d, 0x9b6ae0, 0xff8a3d];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.lineStyle(1.5, 0xd9dde3, 1);
      g.lineBetween(x, cy, x + Math.cos(a) * 110, cy + Math.sin(a) * 110);
      g.fillStyle(colors[i % colors.length] ?? 0xffffff, 1);
      g.fillRoundedRect(x + Math.cos(a) * 110 - 9, cy + Math.sin(a) * 110 - 4, 18, 16, 4);
    }
    g.fillStyle(0xf0c04a, 1);
    g.fillCircle(x, cy, 10);
  }, 1.5);
}

function lighthouse(): AssetSpec {
  return prop("lm_lighthouse", 80, 220, 40, 206, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.fillStyle(0x000000, 0.15);
    g.fillEllipse(x, y, 50, 14);
    for (let i = 0; i < 7; i++) {
      const y0 = y - i * 24;
      const wBottom = 20 - i * 1.6;
      const wTop = 20 - (i + 1) * 1.6;
      g.fillStyle(i % 2 === 0 ? 0xffffff : 0xd9484f, 1);
      g.fillPoints([{ x: x - wBottom, y: y0 }, { x: x + wBottom, y: y0 }, { x: x + wTop, y: y0 - 24 }, { x: x - wTop, y: y0 - 24 }], true);
    }
    g.fillStyle(0x2d2a3e, 1);
    g.fillRect(x - 12, y - 182, 24, 16);
    g.fillStyle(0xfff3b0, 1);
    g.fillRect(x - 9, y - 180, 18, 11);
    puffyDome(g, x, y - 182, 15, 6, 14, 0xd9484f);
  });
}

function crane(): AssetSpec {
  // Gantry legs stand on the quay at gy 6..8; the boom reaches out to gy 0 over the water.
  const [w, d] = [2, 9];
  return bld("lm_crane", w, d, 220, (pen) => {
    pen.quad(-0.1, 5.9, w + 0.4, d + 0.3, 0x000000, 0, 0.14);
    for (const [x, y] of [[0, 6], [w - 0.3, 6], [0, 8.4], [w - 0.3, 8.4]] as const) {
      pen.box(x, y, x + 0.3, y + 0.3, 0, 120, { top: 0x2f7fd8 });
    }
    pen.box(-0.1, 5.9, w + 0.1, 8.8, 120, 16, { top: 0x2f7fd8 });
    pen.box(0.7, 0, 1.3, d, 136, 10, { top: 0xf2b33d });
    pen.box(0.85, 6.6, 1.15, 6.9, 146, 60, { top: 0xf2b33d });
    pen.box(0.6, 2.4, 1.4, 3.0, 100, 30, { top: 0x5b636e });
  }, 1.2);
}

function containers(): AssetSpec {
  const [w, d] = [3, 2];
  const cols = [0xd9484f, 0x2f7fd8, 0xf2b33d, 0x37a85a, 0xff8a3d, 0x9b6ae0];
  return bld("lm_containers", w, d, 50, (pen) => {
    shadow(pen, w, d);
    let k = 0;
    for (let z = 0; z < 3; z++) {
      for (let y = 0; y < 2; y++) {
        if (z === 2 && y === 0) continue;
        pen.box(0.1, y * 1 + 0.05, w - 0.1, y * 1 + 0.95, z * 14, 14, { top: cols[(k++ * 7) % cols.length] ?? 0xd9484f });
      }
    }
  });
}

function bridgeSpan(): AssetSpec {
  // One 4-tile span of a cable-stayed bridge along gy, deck raised 60px.
  const [w, d] = [2, 4];
  return bld("lm_bridge_span", w, d, 70, (pen) => {
    pen.box(0.8, 1.8, 1.2, 2.2, -30, 90, { top: 0xbfc6ce });
    pen.box(0, 0, w, d, 60, 6, { top: 0x5d6470, left: 0xd9dde3, right: 0xbfc6ce });
    pen.box(0, 0, 0.1, d, 66, 3, { top: 0xf4f6f8 });
    pen.box(w - 0.1, 0, w, d, 66, 3, { top: 0xf4f6f8 });
  });
}

function bridgePylon(): AssetSpec {
  const [w, d] = [2, 2];
  return bld("lm_bridge_pylon", w, d, 240, (pen) => {
    pen.box(0.1, 0.4, 0.4, 0.7, -30, 260, { top: 0xd9dde3 });
    pen.box(1.6, 0.4, 1.9, 0.7, -30, 260, { top: 0xd9dde3 });
    pen.box(0.1, 0.4, 1.9, 0.7, 190, 12, { top: 0xd9dde3 });
    pen.box(0, 0, w, d, 60, 6, { top: 0x5d6470, left: 0xd9dde3, right: 0xbfc6ce });
    const g = pen.g;
    const top = pen.p(1, 0.55, 225);
    g.lineStyle(1.2, 0xf4f6f8, 0.9);
    for (let i = -4; i <= 4; i++) {
      if (i === 0) continue;
      const end = pen.p(1, 1 + i * 1.6, 66);
      g.lineBetween(top.x, top.y, end.x, end.y);
    }
  });
}

// ------------------------------------------------------------------- nature





// --------------------------------------------------------------- street life

function flag(): AssetSpec {
  return prop("flag_id", 40, 110, 20, 104, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(x, y, 14, 5);
    g.fillStyle(0xd9dde3, 1);
    g.fillRect(x - 1.5, y - 96, 3, 96);
    g.fillStyle(0xe5302c, 1);
    g.fillRect(x + 1.5, y - 94, 24, 9);
    g.fillStyle(0xffffff, 1);
    g.fillRect(x + 1.5, y - 85, 24, 9);
  });
}

function penjor(): AssetSpec {
  return prop("penjor", 70, 160, 20, 150, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.lineStyle(3, 0xd6b25a, 1);
    let px = x;
    let py = y;
    for (let i = 1; i <= 20; i++) {
      const t = i / 20;
      const nx = x + Math.pow(t, 2.4) * 44;
      const ny = y - t * 140 + Math.pow(t, 3) * 30;
      g.lineBetween(px, py, nx, ny);
      px = nx;
      py = ny;
    }
    g.fillStyle(0xf2e2a0, 1);
    g.fillTriangle(px - 4, py, px + 4, py, px, py + 26);
    g.fillStyle(0xf6efe0, 1);
    for (let i = 6; i < 14; i += 2) {
      const t = i / 20;
      g.fillRect(x + Math.pow(t, 2.4) * 44 - 1, y - t * 140, 2, 10);
    }
  });
}

function umbulUmbul(): AssetSpec {
  return prop("umbul", 30, 120, 15, 112, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.fillStyle(0x8a6240, 1);
    g.fillRect(x - 1.2, y - 108, 2.4, 108);
    const cols = [0xe5302c, 0xffffff, 0xf2c43d, 0x4f8fe8];
    for (let i = 0; i < 4; i++) {
      g.fillStyle(cols[i] ?? 0xffffff, 1);
      g.fillRect(x + 1.2, y - 104 + i * 14, 9, 14);
    }
  });
}

function lampion(): AssetSpec {
  return prop("lampion", 40, 90, 20, 84, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.fillStyle(0x3a2418, 1);
    g.fillRect(x - 1.5, y - 74, 3, 74);
    g.fillRect(x - 1.5, y - 74, 14, 2.5);
    g.fillStyle(0xd9312d, 1);
    g.fillEllipse(x + 12, y - 62, 16, 18);
    g.fillStyle(0xf0c04a, 1);
    g.fillRect(x + 8, y - 72, 8, 2.5);
    g.fillRect(x + 8, y - 54, 8, 2.5);
  });
}

function gerobak(): AssetSpec {
  return prop("gerobak", 90, 100, 45, 76, (pen) => {
    pen.ellipse(0, 0, 60, 18, 0x000000, 0.12);
    pen.box(-0.45, -0.25, 0.45, 0.25, 8, 20, { top: 0xc98b4e });
    pen.box(-0.4, -0.2, 0.4, 0.2, 28, 14, { top: 0xdff3f8, left: 0xcfeaf4, right: 0xb9dce9 });
    pen.ellipse(-0.3, 0.3, 10, 10, 0x2d2a3e, 1, 6);
    pen.ellipse(0.3, 0.3, 10, 10, 0x2d2a3e, 1, 6);
    const g = pen.g;
    const t = pen.p(0, 0, 50);
    g.fillStyle(0xd9dde3, 1);
    g.fillRect(t.x - 1, t.y - 2, 2, 12);
    puffyDome(g, t.x, t.y, 33, 14, 15, 0xe5302c, [0xffffff, 0xe5302c]);
  });
}

function warungTenda(color: number, key: string): AssetSpec {
  return bld(key, 2, 1.2, 46, (pen) => {
    shadow(pen, 2, 1.2);
    for (const [x, y] of [[0.05, 0.05], [1.85, 0.05], [0.05, 1.05], [1.85, 1.05]] as const) pen.box(x, y, x + 0.08, y + 0.08, 0, 30, { top: 0x9aa3ad });
    pen.box(0.3, 0.6, 1.7, 0.9, 0, 12, { top: 0xc98b4e });
    pen.box(0.2, 0.2, 1.8, 0.5, 0, 16, { top: 0xdfe5ea });
    pen.hipRoof(-0.1, -0.1, 2.1, 1.3, 30, 12, color);
    pen.leftPanel(1.3, 0.1, 1.9, 22, 30, 0xffffff);
  });
}

function ontel(key: string, color: number): AssetSpec {
  return prop(key, 60, 46, 30, 40, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.lineStyle(2, 0x2d2a3e, 1);
    g.strokeCircle(x - 12, y - 8, 8);
    g.strokeCircle(x + 12, y - 8, 8);
    g.lineStyle(2.5, color, 1);
    g.lineBetween(x - 12, y - 8, x, y - 20);
    g.lineBetween(x, y - 20, x + 12, y - 8);
    g.lineBetween(x, y - 20, x - 2, y - 8);
    g.lineBetween(x + 6, y - 24, x + 12, y - 8);
    g.fillStyle(0x2d2a3e, 1);
    g.fillRect(x - 5, y - 23, 7, 2.5);
    g.fillStyle(0xc98b4e, 1);
    g.fillRect(x + 8, y - 20, 10, 6);
  });
}

function easel(): AssetSpec {
  return prop("easel", 46, 70, 23, 64, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.lineStyle(2, 0x8a6240, 1);
    g.lineBetween(x - 10, y, x, y - 50);
    g.lineBetween(x + 10, y, x, y - 50);
    g.lineBetween(x, y - 40, x + 4, y);
    g.fillStyle(0xffffff, 1);
    g.fillRect(x - 14, y - 50, 28, 22);
    g.fillStyle(0x4f8fe8, 1);
    g.fillRect(x - 12, y - 48, 24, 10);
    g.fillStyle(0x58c46d, 1);
    g.fillRect(x - 12, y - 38, 24, 8);
    g.fillStyle(0xf2c43d, 1);
    g.fillCircle(x + 6, y - 44, 3);
  });
}

function parasol(key: string, color: number): AssetSpec {
  return prop(key, 90, 90, 45, 70, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.fillStyle(0x000000, 0.1);
    g.fillEllipse(x + 6, y + 2, 60, 16);
    pen.box(-0.1, 0.2, 0.7, 0.55, 0, 4, { top: 0xffffff });
    g.fillStyle(0xd9dde3, 1);
    g.fillRect(x - 1, y - 50, 2, 50);
    puffyDome(g, x, y - 44, 34, 14, 14, color, [0xffffff, color]);
  });
}

function fountain(): AssetSpec {
  return bld("fountain", 3, 3, 40, (pen) => {
    pen.box(0, 0, 3, 3, 0, 6, { top: 0xd9d4c8 });
    pen.quad(0.25, 0.25, 2.75, 2.75, 0x7fd0ef, 6.2);
    pen.box(1.3, 1.3, 1.7, 1.7, 6, 20, { top: 0xe8e2d4 });
    const t = pen.p(1.5, 1.5, 30);
    const g = pen.g;
    g.fillStyle(0xbfeaff, 0.9);
    g.fillEllipse(t.x, t.y - 4, 18, 14);
  });
}

function gapura(): AssetSpec {
  // Painted village gate (red & white), along gx so roads pass beneath.
  return bld("gapura", 3, 0.5, 80, (pen) => {
    pen.box(0, 0, 0.4, 0.5, 0, 56, { top: 0xffffff, left: 0xe5302c, right: 0xffffff });
    pen.box(2.6, 0, 3, 0.5, 0, 56, { top: 0xffffff, left: 0xe5302c, right: 0xffffff });
    pen.box(-0.1, 0, 3.1, 0.5, 56, 10, { top: 0xffffff, left: 0xe5302c, right: 0xc92a26 });
    pen.leftPanel(0.5, 0.6, 2.4, 58, 64, 0xffffff);
    pen.hipRoof(-0.2, -0.05, 3.2, 0.55, 66, 10, 0xd2693c);
  });
}

// ---------------------------------------------------------------- exports

export const KIT_ASSETS: readonly AssetSpec[] = [
  // mid-rise towers: 300–370 drawn px including the crown
  tower("bld_tower_a", 4, 4, 310, 0x9fd3e6, 0x6fb8e8),
  tower("bld_tower_b", 3, 3, 290, 0xd9dde3, 0x4f93c4),
  tower("bld_tower_c", 4, 3, 320, 0x7fa7d9, 0xa8dcf7),
  office("bld_office_a", 4, 3, 120, 0xf2e2c4),
  office("bld_office_b", 4, 3, 140, 0xe8794f),
  office("bld_office_c", 3, 3, 100, 0xc9b6e4),
  mall("bld_mall"),
  ruko("bld_ruko_a", 0xf2b33d, 0xe5302c),
  ruko("bld_ruko_b", 0x6fc3b8, 0x2f7fd8),
  ruko("bld_ruko_c", 0xf29b88, 0x37a85a),
  ruko("bld_ruko_d", 0xf6efe0, 0xff8a3d),
  rumah("bld_rumah_a", 0xf6efe0, 0xd2693c),
  rumah("bld_rumah_b", 0xc9e8c0, 0xc2562e),
  rumah("bld_rumah_c", 0xf2d9a0, 0xd2693c),
  rumah("bld_rumah_d", 0xbfe0f2, 0xb84a2e),
  colonial("bld_colonial_a", 4, 3, 0xb84a2e),
  colonial("bld_colonial_b", 5, 3, 0x9a3f28),
  pecinan("bld_pecinan_a", 0xc8312d),
  pecinan("bld_pecinan_b", 0xf2c46b),
  joglo("bld_joglo", 4, 0x7a4a2c),
  joglo("bld_joglo_big", 6, 0x6b3f2a),
  bale("bld_bale", 3),
  bale("bld_bale_s", 2),
  villa("bld_villa"),
  artdeco("bld_artdeco_a", 0xf1e3c6),
  artdeco("bld_artdeco_b", 0xe8f0f2),
  warehouse("bld_warehouse_a", 0x2f7fd8),
  warehouse("bld_warehouse_b", 0xd9484f),
  hotel("bld_hotel_a", 0xffffff),
  hotel("bld_hotel_b", 0xf6e7c8),
  cafe("bld_cafe_a", 0x37a85a),
  cafe("bld_cafe_b", 0xe5302c),
  masjid("lm_masjid"),
  tugu("lm_tugu_jogja", 90, 0xf0c04a),
  tuguPahlawan(),
  candi("lm_candi", 6, 4),
  candi("lm_candi_s", 3, 2),
  candi("lm_candi_shiva", 7, 6),
  candi("lm_candi_xs", 1.6, 1),
  candiBentar(),
  pura(),
  klenteng(),
  gedungSate(),
  bianglala(),
  lighthouse(),
  crane(),
  containers(),
  bridgeSpan(),
  bridgePylon(),
  flag(),
  penjor(),
  umbulUmbul(),
  lampion(),
  gerobak(),
  warungTenda(0x2f7fd8, "tenda_a"),
  warungTenda(0xff8a3d, "tenda_b"),
  ontel("ontel_a", 0xe5302c),
  ontel("ontel_b", 0x4f8fe8),
  ontel("ontel_c", 0xf2c43d),
  easel(),
  parasol("parasol_a", 0xe5302c),
  parasol("parasol_b", 0x4fc3e8),
  parasol("parasol_c", 0xf2c43d),
  fountain(),
  gapura(),
];
