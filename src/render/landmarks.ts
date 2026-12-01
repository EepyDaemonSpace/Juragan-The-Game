/**
 * Signature landmarks, one set per location, as stylised chibi takes on the
 * real buildings (original drawings that evoke the place, not copies of
 * photographs). Footprint buildings use `bld` (back corner at the origin);
 * free-standing things use `prop` (anchored at the ground centre).
 */

import type Phaser from "phaser";
import type { AssetSpec } from "./assets";
import { onionTip, puffyDome } from "./chibi";
import { critterBackOps, critterOps } from "./critters";
import { drawOps, transform } from "./vec";
import { shade, type Pen } from "./iso";
import { bld, prop } from "./kit";

type G = Phaser.GameObjects.Graphics;

const WHITE = { top: 0xf7f4ee, left: 0xf3efe4, right: 0xd8d2c4 };

function shadow(pen: Pen, w: number, d: number): void {
  pen.quad(-0.15, -0.15, w + 0.5, d + 0.45, 0x000000, 0, 0.14);
}

/** Rows of windows on the two visible faces. */
function windows(pen: Pen, w: number, d: number, z0: number, z1: number, o: { spacing?: number; ww?: number; wh?: number; floor?: number; color?: number; frame?: number } = {}): void {
  const sp = o.spacing ?? 0.7;
  const ww = o.ww ?? 0.38;
  const wh = o.wh ?? 11;
  const fl = o.floor ?? 18;
  const c = o.color ?? 0x7fb6d9;
  for (let z = z0; z + wh <= z1; z += fl) {
    for (let a = 0.3; a + ww <= w - 0.2; a += sp) {
      if (o.frame !== undefined) pen.leftPanel(d, a - 0.05, a + ww + 0.05, z - 1.5, z + wh + 1.5, o.frame);
      pen.leftPanel(d, a, a + ww, z, z + wh, c);
    }
    for (let a = 0.3; a + ww <= d - 0.2; a += sp) pen.rightPanel(w, a, a + ww, z, z + wh, shade(c, 0.8));
  }
}

function columns(pen: Pen, y: number, a: number, b: number, z0: number, h: number, n: number, color = 0xffffff): void {
  for (let i = 0; i < n; i++) {
    const x = a + ((b - a) * (i + 0.5)) / n;
    pen.box(x - 0.09, y - 0.09, x + 0.09, y + 0.09, z0, h, { top: color });
  }
}

function flagOn(g: G, x: number, y: number, h = 30): void {
  g.fillStyle(0xd9dde3, 1);
  g.fillRect(x - 1, y - h, 2, h);
  g.fillStyle(0xe5302c, 1);
  g.fillRoundedRect(x + 1, y - h, 14, 5, 1.5);
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(x + 1, y - h + 5, 14, 5, 1.5);
}

// ===================================================================== JAKARTA

/** Istiqlal Mosque: wide white hall, one great dome, a single tall minaret. */
function istiqlal(): AssetSpec {
  const [w, d] = [9, 9];
  return bld("lm_istiqlal", w, d, 480, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 8, { top: 0xe8e2d4 });
    pen.box(0.8, 0.8, w - 0.8, d - 0.8, 8, 34, WHITE);
    for (let a = 1.2; a < w - 1; a += 0.9) {
      pen.leftPanel(d - 0.8, a, a + 0.5, 12, 34, 0xcfd6de);
      pen.circle(a + 0.25, d - 0.8, 34, 4.5, 0xcfd6de);
    }
    for (let a = 1.2; a < d - 1; a += 0.9) pen.rightPanel(w - 0.8, a, a + 0.5, 12, 34, 0xb9c2cc);
    // drum + the great dome
    pen.box(2.2, 2.2, w - 2.2, d - 2.2, 42, 18, WHITE);
    for (let a = 2.6; a < w - 2.4; a += 0.7) pen.leftPanel(d - 2.2, a, a + 0.35, 46, 56, 0xcfd6de);
    const c = pen.p(w / 2, d / 2, 60);
    puffyDome(pen.g, c.x, c.y, 100, 50, 96, 0xc9d6e2, [], false);
    onionTip(pen.g, c.x, c.y - 98, 7, 0xb9c6d2);
    // minaret at the front-right corner
    const mx = w - 0.4;
    const my = 0.6;
    // the minaret: 66.66 m of tower plus a 30 m steel spire
    for (let i = 0; i < 18; i++) pen.box(mx - 0.32, my - 0.32, mx + 0.32, my + 0.32, 8 + i * 24, 24, WHITE);
    for (const z of [120, 240, 360, 420]) pen.box(mx - 0.45, my - 0.45, mx + 0.45, my + 0.45, z, 4, { top: 0xdfe6ec });
    const t = pen.p(mx, my, 440);
    onionTip(pen.g, t.x, t.y, 6, 0xc9d3dc);
  }, 1.1);
}

/** The presidential palace: white colonnaded front, flag on the roof. */
function istana(key: string): AssetSpec {
  const [w, d] = [8, 4];
  return bld(key, w, d, 90, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 6, { top: 0xe8e2d4 });
    pen.box(0.2, 0.2, w - 0.2, d - 0.6, 6, 38, WHITE);
    windows(pen, w - 0.2, d - 0.6, 12, 40, { spacing: 0.7, ww: 0.34, wh: 12, floor: 16, color: 0x6b8fa8 });
    pen.box(2.2, d - 0.9, w - 2.2, d - 0.1, 6, 3, { top: 0xf0ece2 });
    columns(pen, d - 0.3, 2.3, w - 2.3, 9, 30, 6);
    pen.box(2.1, d - 1, w - 2.1, d, 39, 6, WHITE);
    pen.hipRoof(0.1, 0.1, w - 0.1, d - 0.5, 44, 12, 0x9aa3ad);
    const f = pen.p(w / 2, d / 2, 64);
    flagOn(pen.g, f.x, f.y, 26);
  }, 1.2);
}

/** A long green-and-white terminal hall with a barrel roof (Tanjung Perak passenger terminal). */
function terminalHall(): AssetSpec {
  const [w, d] = [11, 3];
  return bld("lm_terminal", w, d, 60, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 4, { top: 0xd9dde3 });
    pen.box(0.2, 0.2, w - 0.2, d - 0.2, 4, 22, { top: 0xf4f6f8, left: 0xf2f4f6, right: 0xd6dbe0 });
    for (let a = 0.5; a < w - 0.5; a += 0.6) pen.leftPanel(d - 0.2, a, a + 0.36, 8, 22, 0x58b88a);
    pen.gableRoof(-0.1, 0, w + 0.1, d, 26, 14, 0x3fa66a, 0xf4f6f8);
  }, 1.2);
}

/** Jembatan Kota Intan: red wooden drawbridge (spans along gx across a canal running along gy). */
function kotaIntan(): AssetSpec {
  const [w, d] = [6, 2];
  return bld("lm_kota_intan", w, d, 70, (pen) => {
    pen.box(0, 0.4, w, d - 0.4, 8, 4, { top: 0x8a5a3c });
    for (const x of [0.8, w - 0.8]) {
      for (const y of [0.35, d - 0.35]) pen.box(x - 0.12, y - 0.12, x + 0.12, y + 0.12, 0, 46, { top: 0xc8312d });
      pen.box(x - 0.15, 0.2, x + 0.15, d - 0.2, 46, 5, { top: 0xc8312d });
    }
    for (let a = 0.3; a < w - 0.2; a += 0.45) pen.box(a, d - 0.45, a + 0.06, d - 0.4, 12, 8, { top: 0xffffff });
    pen.box(0.2, d - 0.47, w - 0.2, d - 0.4, 19, 2, { top: 0xffffff });
    const g = pen.g;
    g.lineStyle(1.2, 0x3a2a33, 0.8);
    for (const x of [0.8, w - 0.8]) {
      const top = pen.p(x, d / 2, 46);
      const end = pen.p(x < w / 2 ? x + 1.8 : x - 1.8, d / 2, 12);
      g.lineBetween(top.x, top.y, end.x, end.y);
    }
  });
}

const meriam = prop("meriam", 70, 46, 35, 36, (pen) => {
  pen.quad(-0.45, -0.2, 0.5, 0.28, 0x000000, 0, 0.14);
  pen.box(-0.3, -0.18, 0.3, 0.18, 4, 6, { top: 0x8a5a3c });
  pen.ellipse(-0.25, 0.2, 10, 10, 0x5a3b28, 1, 5);
  pen.ellipse(0.25, 0.2, 10, 10, 0x5a3b28, 1, 5);
  const g = pen.g;
  const a = pen.p(-0.55, 0, 13);
  const b = pen.p(0.6, 0, 16);
  g.lineStyle(9, 0x2d2a3e, 1);
  g.lineBetween(a.x, a.y, b.x, b.y);
  g.fillStyle(0x2d2a3e, 1);
  g.fillCircle(a.x, a.y, 6);
  g.fillStyle(0x4a4652, 1);
  g.fillCircle(b.x, b.y, 4.5);
  g.fillStyle(0x1a1620, 1);
  g.fillCircle(b.x + 1, b.y, 2.4);
});

/** Dufan-style roller coaster: a looping red track on white supports. */
const coaster = prop("lm_coaster", 360, 240, 180, 200, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y, 320, 70);
  const track: { x: number; y: number }[] = [];
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const tx = x - 150 + t * 300;
    const ty = y - 40 - Math.sin(t * Math.PI * 2.2) * 50 - Math.sin(t * Math.PI) * 60;
    track.push({ x: tx, y: ty });
  }
  g.lineStyle(3, 0xf4f6f8, 1);
  for (let i = 0; i < track.length; i += 6) {
    const p = track[i];
    if (p) g.lineBetween(p.x, p.y, p.x, y - 6 + (i % 12) * 0.4);
  }
  // the loop
  g.lineStyle(7, 0xd9312d, 1);
  g.strokeCircle(x + 40, y - 120, 42);
  g.lineStyle(7, 0xe5302c, 1);
  g.beginPath();
  track.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
  g.strokePath();
  g.lineStyle(2, 0xffb0a8, 1);
  g.beginPath();
  track.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y - 2) : g.lineTo(p.x, p.y - 2)));
  g.strokePath();
  const cars = [0xf2c43d, 0x4f8fe8, 0x58c46d];
  cars.forEach((c, k) => {
    const p = track[12 + k * 3];
    if (!p) return;
    g.fillStyle(c, 1);
    g.fillRoundedRect(p.x - 8, p.y - 12, 16, 10, 4);
  });
}, 1.5);

/** Kora-kora swing boat on an A-frame. */
const kora = prop("lm_kora", 200, 170, 100, 150, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y, 170, 40);
  g.lineStyle(8, 0x4f8fe8, 1);
  g.lineBetween(x - 70, y, x, y - 120);
  g.lineBetween(x + 70, y, x, y - 120);
  g.lineStyle(4, 0x9aa3ad, 1);
  g.lineBetween(x, y - 120, x - 40, y - 46);
  g.lineBetween(x, y - 120, x + 40, y - 46);
  // swing boat, tilted
  g.fillStyle(0x8a5a3c, 1);
  g.fillPoints([{ x: x - 70, y: y - 66 }, { x: x + 64, y: y - 40 }, { x: x + 48, y: y - 22 }, { x: x - 50, y: y - 40 }], true);
  g.fillStyle(0xf2c43d, 1);
  g.fillPoints([{ x: x - 66, y: y - 62 }, { x: x + 60, y: y - 38 }, { x: x + 58, y: y - 33 }, { x: x - 62, y: y - 56 }], true);
  g.fillStyle(0xe5302c, 1);
  g.fillCircle(x - 70, y - 70, 9);
  g.fillCircle(x + 66, y - 44, 9);
  g.fillStyle(0xf0c04a, 1);
  g.fillCircle(x, y - 120, 6);
}, 1.5);

/** Asia-Afrika monument: a globe on a stepped plinth. */
function globe(): AssetSpec {
  const [w, d] = [2.4, 2.4];
  return bld("lm_globe", w, d, 90, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 6, { top: 0xe6e1d4 });
    pen.box(0.4, 0.4, w - 0.4, d - 0.4, 6, 10, { top: 0xf0eadc });
    pen.box(0.98, 0.98, 1.42, 1.42, 16, 18, { top: 0xb7bfc8 });
    const c = pen.p(1.2, 1.2, 54);
    const g = pen.g;
    // brass cradle ring behind the globe
    g.lineStyle(3, 0xb8861c, 1);
    g.strokeEllipse(c.x, c.y, 62, 18);
    g.fillStyle(0x2f6fd0, 1);
    g.fillCircle(c.x, c.y, 24);
    g.fillStyle(0x4f8fe8, 1);
    g.fillCircle(c.x - 1.5, c.y - 1.5, 22);
    g.fillStyle(0x58c46d, 1);
    g.fillEllipse(c.x - 7, c.y - 7, 15, 19);
    g.fillEllipse(c.x + 10, c.y + 4, 13, 11);
    g.fillEllipse(c.x - 2, c.y + 13, 9, 6);
    g.fillStyle(0x3a9b53, 1);
    g.fillEllipse(c.x + 10, c.y + 7, 9, 5);
    g.fillStyle(0x1f4fa0, 0.45);
    g.fillEllipse(c.x + 12, c.y + 6, 12, 36);
    g.lineStyle(0.9, 0xffffff, 0.3);
    g.strokeEllipse(c.x, c.y, 24, 46);
    g.strokeEllipse(c.x, c.y, 46, 20);
    g.fillStyle(0xffffff, 0.45);
    g.fillEllipse(c.x - 10, c.y - 12, 11, 7);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(c.x - 13, c.y - 14, 1.6);
    g.lineStyle(2.4, 0xf0c04a, 1);
    g.beginPath();
    g.arc(c.x, c.y, 30, 0, Math.PI, false);
    g.strokePath();
    g.lineStyle(1, 0xfff3b8, 0.9);
    g.beginPath();
    g.arc(c.x, c.y - 0.8, 30, 0.2, 1.4, false);
    g.strokePath();
  });
}

/** Gedung Merdeka: white art deco block with a round corner tower. */
function gedungMerdeka(): AssetSpec {
  const [w, d] = [8, 4];
  return bld("lm_gedung_merdeka", w, d, 100, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 5, { top: 0xd9d4c8 });
    pen.box(0.1, 0.1, w - 0.1, d - 0.1, 5, 34, WHITE);
    for (let a = 0.4; a < w - 1.6; a += 0.55) pen.leftPanel(d - 0.1, a, a + 0.12, 8, 36, 0xe8e2d4);
    windows(pen, w - 0.1, d - 0.1, 12, 36, { spacing: 0.55, ww: 0.3, wh: 18, floor: 30, color: 0x5a7a8a });
    pen.box(w - 1.8, d - 1.8, w - 0.1, d - 0.1, 5, 52, WHITE);
    const c = pen.p(w - 0.95, d - 0.95, 57);
    puffyDome(pen.g, c.x, c.y, 26, 12, 16, 0xdfe6ec, [], false);
    pen.leftPanel(d - 0.1, w - 1.6, w - 0.3, 44, 52, 0x2d2a3e);
  }, 1.2);
}

/** Masjid Raya Bandung: twin slender minarets either side of a wide hall. */
function masjidRaya(): AssetSpec {
  const [w, d] = [8, 6];
  return bld("lm_masjid_raya", w, d, 240, (pen) => {
    shadow(pen, w, d);
    pen.box(1.2, 1, w - 1.2, d - 0.4, 0, 30, WHITE);
    for (let a = 1.6; a < w - 1.6; a += 0.8) {
      pen.leftPanel(d - 0.4, a, a + 0.45, 6, 26, 0x58a88a);
      pen.circle(a + 0.22, d - 0.4, 26, 4, 0x58a88a);
    }
    const c = pen.p(w / 2, d / 2, 30);
    pen.hipRoof(1, 0.8, w - 1, d - 0.2, 30, 16, 0x3fa66a);
    puffyDome(pen.g, c.x, c.y - 22, 34, 16, 22, 0x3fa66a, [], false);
    for (const mx of [0.5, w - 0.5]) {
      for (let i = 0; i < 8; i++) pen.box(mx - 0.3, d - 0.8, mx + 0.3, d - 0.2, i * 24, 24, WHITE);
      for (const z of [70, 130, 176]) pen.box(mx - 0.42, d - 0.92, mx + 0.42, d - 0.08, z, 4, { top: 0x3fa66a });
      const t = pen.p(mx, d - 0.5, 192);
      onionTip(pen.g, t.x, t.y, 6, 0x3fa66a);
    }
  }, 1.1);
}

/** Bosscha observatory: white drum with a silver dome and an open slit. */
function bosscha(key: string, r: number): AssetSpec {
  const s = r * 2 + 0.4;
  return bld(key, s, s, 80, (pen) => {
    shadow(pen, s, s);
    pen.box(0.2, 0.2, s - 0.2, s - 0.2, 0, 26, WHITE);
    pen.leftPanel(s - 0.2, s / 2 - 0.2, s / 2 + 0.2, 0, 14, 0x6b4a30);
    const c = pen.p(s / 2, s / 2, 26);
    puffyDome(pen.g, c.x, c.y, r * 34, r * 17, r * 30, 0xc9d3dc, [], false);
    pen.g.fillStyle(0x3a3a46, 1);
    pen.g.fillRoundedRect(c.x - 3, c.y - r * 30 + 2, 6, r * 26, 2);
  }, 1.4);
}

// ================================================================== YOGYAKARTA

/** Pasar Beringharjo: long two-storey market with a big green-and-yellow front. */
function beringharjo(): AssetSpec {
  const [w, d] = [11, 5];
  return bld("lm_beringharjo", w, d, 90, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 40, { top: 0xf2e6cc, left: 0xf4ead4, right: 0xd8ccb2 });
    windows(pen, w, d, 22, 38, { spacing: 0.6, ww: 0.34, wh: 10, floor: 16, color: 0x6b8f5a });
    pen.leftPanel(d, 0.3, w - 0.3, 2, 18, 0x4a3b33);
    for (let a = 0.6; a < w - 0.5; a += 1.1) pen.leftPanel(d, a, a + 0.7, 2, 16, 0x7a5a3a);
    // big entrance block with signboard
    pen.box(w / 2 - 2, d - 0.4, w / 2 + 2, d + 0.3, 0, 52, { top: 0x3fa66a, left: 0x3fa66a, right: 0x2f8a55 });
    pen.leftPanel(d + 0.3, w / 2 - 1.8, w / 2 + 1.8, 40, 50, 0xf2c43d);
    pen.leftPanel(d + 0.3, w / 2 - 1.5, w / 2 + 1.5, 43, 47, 0xd9312d);
    pen.leftPanel(d + 0.3, w / 2 - 0.9, w / 2 + 0.9, 0, 28, 0x2d2a3e);
    pen.box(0, 0, w, d, 40, 4, { top: 0xd9ccb2 });
  }, 1.2);
}

/** Benteng Vredeburg: low white walls with diamond bastions and a gate. */
function vredeburg(): AssetSpec {
  const [w, d] = [9, 9];
  return bld("lm_vredeburg", w, d, 60, (pen) => {
    shadow(pen, w, d);
    pen.quad(0.6, 0.6, w - 0.6, d - 0.6, 0x93d65c);
    pen.box(2.5, 2, w - 2.5, 4.5, 0, 22, WHITE);
    pen.hipRoof(2.4, 1.9, w - 2.4, 4.6, 22, 12, 0xb84a2e);
    for (const [a0, b0, a1, b1] of [[0.6, 0.6, w - 0.6, 1.1], [0.6, 0.6, 1.1, d - 0.6], [w - 1.1, 0.6, w - 0.6, d - 0.6], [0.6, d - 1.1, w - 0.6, d - 0.6]] as const) {
      pen.box(a0, b0, a1, b1, 0, 14, WHITE);
    }
    for (const [x, y] of [[0.85, 0.85], [w - 0.85, 0.85], [0.85, d - 0.85], [w - 0.85, d - 0.85]] as const) {
      pen.box(x - 0.9, y - 0.9, x + 0.9, y + 0.9, 0, 18, WHITE);
    }
    pen.box(w / 2 - 1, d - 1.3, w / 2 + 1, d - 0.3, 0, 26, WHITE);
    pen.leftPanel(d - 0.3, w / 2 - 0.45, w / 2 + 0.45, 0, 16, 0x5a3b28);
    const f = pen.p(w / 2, d - 0.8, 26);
    flagOn(pen.g, f.x, f.y, 28);
  }, 1.2);
}

const lesehan = prop("lesehan", 90, 60, 45, 40, (pen) => {
  pen.quad(-0.6, -0.35, 0.6, 0.35, 0x8a4a3a);
  for (let a = -0.55; a < 0.55; a += 0.2) pen.quad(a, -0.32, a + 0.1, 0.32, 0xc96a4a);
  pen.box(-0.25, -0.15, 0.25, 0.15, 0, 7, { top: 0x8a5a3c });
  pen.ellipse(-0.05, 0, 8, 5, 0xffffff, 1, 8);
  pen.box(0.08, -0.05, 0.18, 0.05, 7, 6, { top: 0xe8e2d4 });
});

/** Masjid Gedhe Kauman: Javanese mosque with a three-tier tajug roof. */
function masjidGedhe(): AssetSpec {
  const [w, d] = [8, 8];
  return bld("lm_masjid_gedhe", w, d, 150, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 4, { top: 0xe8e2d4 });
    // front serambi (open porch) with its own roof
    pen.box(0.4, 5, w - 0.4, d - 0.4, 4, 2, { top: 0xd9d4c8 });
    columns(pen, d - 0.6, 0.6, w - 0.6, 6, 18, 6, 0xf6f3ea);
    pen.hipRoof(0.2, 4.8, w - 0.2, d - 0.2, 24, 10, 0x5a6470);
    // main hall and the stacked tajug roofs
    pen.box(1.2, 1, w - 1.2, 5, 4, 24, WHITE);
    for (let a = 1.6; a < w - 1.4; a += 0.9) pen.leftPanel(5, a, a + 0.5, 8, 24, 0x5a3b28);
    pen.hipRoof(0.8, 0.6, w - 0.8, 5.4, 28, 16, 0x4a5462);
    pen.hipRoof(2.1, 1.4, w - 2.1, 4.6, 48, 14, 0x4a5462);
    pen.hipRoof(3.1, 2.1, w - 3.1, 3.9, 66, 14, 0x4a5462);
    const t = pen.p(w / 2, 3, 82);
    onionTip(pen.g, t.x, t.y, 5, 0xf0c04a);
  }, 1.2);
}

/** Pagelaran: the Kraton's great open pendopo facing the alun-alun. */
function pagelaran(): AssetSpec {
  const [w, d] = [12, 4];
  return bld("lm_pagelaran", w, d, 70, (pen) => {
    shadow(pen, w, d);
    pen.box(-0.1, -0.1, w + 0.1, d + 0.1, 0, 8, { top: 0xeee6d4, left: 0xf6f3ea, right: 0xd8d2c4 });
    for (let x = 0.5; x < w; x += 1.25) for (const y of [0.4, d - 0.4]) pen.box(x - 0.1, y - 0.1, x + 0.1, y + 0.1, 8, 26, { top: 0x2f5a46 });
    pen.quad(0.5, 0.5, w - 0.5, d - 0.5, 0xe9dcc0, 8.5);
    pen.hipRoof(-0.5, -0.4, w + 0.5, d + 0.4, 34, 22, 0x4a5a52);
    pen.box(w / 2 - 1.4, d + 0.1, w / 2 + 1.4, d + 0.8, 0, 5, { top: 0xeee6d4 });
  }, 1.2);
}

/** Taman Sari: bathing pools edged in stone with a little pavilion tower. */
function tamanSari(): AssetSpec {
  const [w, d] = [8, 6];
  return bld("lm_tamansari", w, d, 70, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 5, { top: 0xe0d2b4, left: 0xd8c8a6, right: 0xbfae8c });
    pen.quad(0.6, 0.6, 3.6, d - 0.6, 0x5fc3e0, 5.2);
    pen.quad(4.4, 0.6, w - 0.6, d - 0.6, 0x5fc3e0, 5.2);
    pen.quad(0.8, 0.8, 3.4, 2, 0x9fe0f0, 5.4);
    pen.quad(4.6, 0.8, w - 0.8, 2, 0x9fe0f0, 5.4);
    pen.box(3.6, 0.4, 4.4, d - 0.4, 5, 3, { top: 0xe8dcc0 });
    pen.box(3.4, 0.2, 4.6, 1.6, 5, 30, { top: 0xf2e6cc, left: 0xf4ead4, right: 0xd8ccb2 });
    pen.leftPanel(1.6, 3.7, 4.3, 8, 26, 0x6b4a30);
    pen.hipRoof(3.2, 0, 4.8, 1.8, 35, 14, 0x8a5a3c);
    for (const [x, y] of [[0.7, d - 0.7], [w - 0.7, d - 0.7]] as const) pen.circle(x, y, 10, 5, 0xf2c46b);
  }, 1.2);
}

/** A low white fence ring, as around the alun-alun's twin banyan trees. */
function fenceRing(key: string, s: number): AssetSpec {
  return bld(key, s, s, 20, (pen) => {
    for (let a = 0; a < s; a += 0.5) {
      for (const [x, y] of [[a, 0], [a, s - 0.1], [0, a], [s - 0.1, a]] as const) pen.box(x, y, x + 0.1, y + 0.1, 0, 9, { top: 0xffffff });
    }
    pen.box(0, s - 0.12, s, s - 0.04, 6, 2, { top: 0xffffff });
    pen.box(s - 0.12, 0, s - 0.04, s, 6, 2, { top: 0xffffff });
  });
}

/** A stretch of the Kraton's whitewashed perimeter wall. */
function tembok(key: string, len: number, alongX: boolean): AssetSpec {
  const [w, d] = alongX ? [len, 0.5] : [0.5, len];
  return bld(key, w, d, 30, (pen) => {
    pen.box(0, 0, w, d, 0, 18, WHITE);
    pen.box(-0.05, -0.05, w + 0.05, d + 0.05, 18, 3, { top: 0xd2693c });
  });
}

// ===================================================================== SURABAYA

/** Monumen Kapal Selam: a real submarine displayed on land. */
function kapalSelam(): AssetSpec {
  const [w, d] = [9, 3];
  return bld("lm_kapal_selam", w, d, 70, (pen) => {
    shadow(pen, w, d);
    pen.box(0.5, 0.5, w - 0.5, d - 0.5, 0, 6, { top: 0xd9d4c8 });
    for (const x of [2, 4.5, 7]) pen.box(x - 0.3, 1.2, x + 0.3, 1.8, 6, 8, { top: 0x9aa3ad });
    pen.box(0.8, 1, w - 0.8, 2, 14, 18, { top: 0x5b636e, left: 0x4a5260, right: 0x3a414d });
    pen.box(1, 1, w - 1, 2, 22, 3, { top: 0xd9484f });
    pen.box(4, 1.15, 5.6, 1.85, 32, 16, { top: 0x5b636e, left: 0x4a5260, right: 0x3a414d });
    pen.box(4.6, 1.35, 4.8, 1.55, 48, 14, { top: 0x2d2a3e });
    pen.leftPanel(2, 4.2, 5.4, 38, 44, 0xffffff);
    const g = pen.g;
    const nose = pen.p(w - 0.6, 1.5, 22);
    g.fillStyle(0x5b636e, 1);
    g.fillEllipse(nose.x, nose.y, 16, 22);
    const tail = pen.p(0.6, 1.5, 22);
    g.fillEllipse(tail.x, tail.y, 14, 18);
  }, 1.2);
}

/** Hotel Majapahit: long white colonial hotel with an arcade and a central entrance. */
function majapahit(): AssetSpec {
  const [w, d] = [12, 3];
  return bld("lm_majapahit", w, d, 80, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 32, WHITE);
    for (let a = 0.3; a < w - 0.3; a += 0.6) {
      pen.leftPanel(d, a, a + 0.4, 4, 14, 0xe8e2d4);
      pen.circle(a + 0.2, d, 14, 3.4, 0xe8e2d4);
    }
    windows(pen, w, d, 18, 30, { spacing: 0.6, ww: 0.3, wh: 9, floor: 14, color: 0x3c6e8c });
    pen.box(w / 2 - 1, d - 0.2, w / 2 + 1, d + 0.4, 0, 44, WHITE);
    pen.leftPanel(d + 0.4, w / 2 - 0.5, w / 2 + 0.5, 0, 20, 0x5a3b28);
    pen.leftPanel(d + 0.4, w / 2 - 0.8, w / 2 + 0.8, 34, 40, 0x3c6e8c);
    pen.box(-0.05, -0.05, w + 0.05, d + 0.05, 32, 3, { top: 0xe8e2d4 });
  }, 1.2);
}

/** Siola: art deco corner building with a round tower. */
function siola(): AssetSpec {
  const [w, d] = [5, 5];
  return bld("lm_siola", w, d, 120, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 48, { top: 0xf2e6cc, left: 0xf4ead4, right: 0xd8ccb2 });
    for (let a = 0.3; a < w - 1.6; a += 0.45) pen.leftPanel(d, a, a + 0.1, 6, 46, 0xe0d2b4);
    windows(pen, w, d, 10, 46, { spacing: 0.45, ww: 0.26, wh: 10, floor: 14, color: 0x4f7a8c });
    pen.box(w - 1.8, d - 1.8, w, d, 0, 76, { top: 0xf2e6cc, left: 0xf4ead4, right: 0xd8ccb2 });
    pen.leftPanel(d, w - 1.5, w - 0.3, 52, 70, 0x4f7a8c);
    const c = pen.p(w - 0.9, d - 0.9, 76);
    puffyDome(pen.g, c.x, c.y, 28, 13, 16, 0xe5302c, [], false);
    onionTip(pen.g, c.x, c.y - 17, 4, 0xf0c04a);
  }, 1.2);
}

/** Dewi Kwan Im: the giant white Guanyin statue at Sanggar Agung, Kenjeran. */
function kwanIm(): AssetSpec {
  const [w, d] = [4, 4];
  return bld("lm_kwanim", w, d, 260, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 8, { top: 0xe3ded2 });
    pen.box(0.6, 0.6, w - 0.6, d - 0.6, 8, 12, { top: 0xf0eadc });
    const b = pen.p(w / 2, d / 2, 20);
    const g = pen.g;
    const W = 0xfbf8f1;
    const WS = 0xe3dccd;
    // lotus base: two rows of plump petals with a lit edge
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 9 - row * 2; i++) {
        const px = b.x - 32 + row * 8 + i * 8;
        const py = b.y - 4 - row * 5;
        g.fillStyle(shade(i % 2 ? 0xf6b5c8 : 0xf28ab0, row ? 1.08 : 0.94), 1);
        g.fillEllipse(px, py, 16, 22);
        g.fillStyle(0xffffff, 0.35);
        g.fillEllipse(px - 2, py - 5, 5, 9);
      }
    }
    // chubby bell-shaped robe
    g.fillStyle(WS, 1);
    g.fillEllipse(b.x, b.y - 14, 66, 24);
    g.fillStyle(W, 1);
    g.fillEllipse(b.x, b.y - 18, 60, 22);
    g.fillPoints([{ x: b.x - 28, y: b.y - 18 }, { x: b.x + 28, y: b.y - 18 }, { x: b.x + 17, y: b.y - 112 }, { x: b.x - 17, y: b.y - 112 }], true);
    g.fillEllipse(b.x, b.y - 96, 46, 40);
    g.fillStyle(WS, 1);
    g.fillPoints([{ x: b.x + 6, y: b.y - 10 }, { x: b.x + 28, y: b.y - 18 }, { x: b.x + 18, y: b.y - 100 }, { x: b.x + 8, y: b.y - 108 }], true);
    g.fillStyle(0xffffff, 0.7);
    g.fillEllipse(b.x - 12, b.y - 62, 6, 52);
    g.lineStyle(1.6, 0xd6cfbf, 1);
    for (let i = 1; i < 5; i++) g.lineBetween(b.x - 18 + i * 7, b.y - 12, b.x - 10 + i * 4, b.y - 100);
    // sash, hands and a jade vase
    g.fillStyle(0x9bd3c4, 1);
    g.fillEllipse(b.x, b.y - 72, 38, 10);
    g.fillStyle(W, 1);
    g.fillEllipse(b.x, b.y - 80, 24, 16);
    g.fillStyle(0x7fb6d9, 1);
    g.fillEllipse(b.x + 3, b.y - 90, 9, 14);
    g.fillStyle(0xffffff, 0.7);
    g.fillEllipse(b.x + 1, b.y - 92, 2.5, 7);
    g.fillStyle(0x58c46d, 1);
    g.fillEllipse(b.x + 3, b.y - 100, 4, 8);
    // halo with a gold rim and sparkle
    g.fillStyle(0xe0a82e, 1);
    g.fillCircle(b.x, b.y - 142, 29);
    g.fillStyle(0xf8d36a, 1);
    g.fillCircle(b.x, b.y - 142, 26);
    g.fillStyle(0xfff3c0, 1);
    g.fillCircle(b.x, b.y - 142, 22);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.fillStyle(0xf0c04a, 1);
      g.fillCircle(b.x + Math.cos(a) * 27, b.y - 142 + Math.sin(a) * 27, 2.4);
    }
    // big chibi head: oversized, round, with hair buns and veil
    g.fillStyle(0xe9e2d3, 1);
    g.fillEllipse(b.x, b.y - 118, 40, 22);
    g.fillStyle(W, 1);
    g.fillCircle(b.x, b.y - 138, 19);
    g.fillEllipse(b.x, b.y - 122, 32, 16);
    g.fillStyle(WS, 1);
    g.fillEllipse(b.x + 11, b.y - 132, 12, 24);
    g.fillStyle(W, 1);
    g.fillCircle(b.x, b.y - 160, 8);
    g.fillStyle(0x4d3f66, 1);
    g.fillEllipse(b.x, b.y - 154, 30, 10);
    g.fillStyle(0xf0c04a, 1);
    g.fillCircle(b.x, b.y - 154, 3);
    g.fillStyle(0xfdf0e0, 1);
    g.fillEllipse(b.x, b.y - 134, 26, 22);
    g.lineStyle(1.8, 0x2d2238, 1);
    for (const sx of [-6, 6]) {
      g.beginPath();
      g.arc(b.x + sx, b.y - 135, 3, Math.PI * 1.1, Math.PI * 1.9, false);
      g.strokePath();
    }
    g.fillStyle(0xf28b82, 0.6);
    g.fillCircle(b.x - 9, b.y - 130, 3.2);
    g.fillCircle(b.x + 9, b.y - 130, 3.2);
    g.fillStyle(0xd4605a, 1);
    g.fillEllipse(b.x, b.y - 127, 4, 2.2);
    g.fillStyle(0xffffff, 0.6);
    g.fillEllipse(b.x - 7, b.y - 141, 6, 3);
  }, 1.2);
}

/** Jembatan Suroboyo: a seaside bridge of colourful arches (along gx). */
function suroboyo(): AssetSpec {
  const [w, d] = [14, 1.4];
  return bld("lm_suroboyo", w, d, 70, (pen) => {
    for (let x = 0.5; x < w; x += 2) pen.box(x - 0.15, 0.4, x + 0.15, 1, -20, 34, { top: 0xd9dde3 });
    pen.box(0, 0.2, w, 1.2, 14, 4, { top: 0x6b737d, left: 0xf4f6f8, right: 0xd9dde3 });
    const g = pen.g;
    const cols = [0xe5302c, 0xff8a3d, 0xf2c43d, 0x58c46d, 0x4f8fe8, 0x9b6ae0, 0xf07fb0];
    for (let k = 0; k < 6; k++) {
      const a = pen.p(0.5 + k * 2.2, 1.2, 18);
      const bb = pen.p(2.5 + k * 2.2, 1.2, 18);
      g.lineStyle(4, cols[k % cols.length] ?? 0xe5302c, 1);
      g.beginPath();
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const x = a.x + (bb.x - a.x) * t;
        const y = a.y + (bb.y - a.y) * t - Math.sin(t * Math.PI) * 34;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokePath();
    }
  }, 1.2);
}

const jemuranIkan = prop("jemuran_ikan", 110, 70, 55, 54, (pen) => {
  pen.quad(-0.8, -0.3, 0.8, 0.35, 0x000000, 0, 0.12);
  for (const [x, y] of [[-0.75, -0.25], [0.75, -0.25], [-0.75, 0.25], [0.75, 0.25]] as const) pen.box(x - 0.04, y - 0.04, x + 0.04, y + 0.04, 0, 14, { top: 0xc9a46a });
  pen.box(-0.8, -0.3, 0.8, 0.3, 14, 2, { top: 0xd9b26a });
  for (let x = -0.65; x < 0.7; x += 0.18) {
    for (const y of [-0.15, 0.1]) {
      pen.ellipse(x, y, 8, 4, 0xc4ccd5, 1, 16.5);
      pen.ellipse(x - 0.02, y, 3, 2, 0xe8ecef, 1, 17);
    }
  }
});

// ========================================================================= BALI

function beanbag(key: string, color: number): AssetSpec {
  return prop(key, 40, 34, 20, 26, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(x, y, 30, 9);
    g.fillStyle(shade(color, 0.85), 1);
    g.fillEllipse(x, y - 5, 28, 14);
    g.fillStyle(color, 1);
    g.fillEllipse(x - 2, y - 9, 22, 14);
    g.fillStyle(0xffffff, 0.35);
    g.fillEllipse(x - 6, y - 12, 8, 4);
  });
}

/** Beach club: timber deck, a bright infinity pool and a thatched cabana. */
function beachClub(): AssetSpec {
  const [w, d] = [8, 5];
  return bld("lm_beachclub", w, d, 70, (pen) => {
    shadow(pen, w, d);
    pen.box(0, 0, w, d, 0, 4, { top: 0xc98b4e, left: 0xb07a45, right: 0x9a6a3c });
    for (let x = 0; x < w; x += 0.4) pen.quad(x, 0, x + 0.03, d, 0xb07a45, 4.1);
    pen.quad(0.4, 2.2, 5.6, d - 0.3, 0x3fc3e8, 4.2);
    pen.quad(0.6, 2.4, 5.4, 3, 0xa8ecf7, 4.3);
    pen.box(6, 0.4, 7.6, 2.2, 4, 18, { top: 0xffffff, left: 0xf4ead4, right: 0xd8ccb2 });
    pen.hipRoof(5.8, 0.2, 7.8, 2.4, 22, 16, 0xb08a4a);
    for (let x = 0.8; x < 5.4; x += 1.2) pen.box(x, 0.6, x + 0.8, 1.2, 4, 3, { top: 0xffffff });
  }, 1.2);
}

/** Puri Saren Agung (Ubud Palace): red-brick walls, a soaring kori agung gate, bale inside. */
function puriSaren(): AssetSpec {
  const [w, d] = [10, 7];
  return bld("lm_puri_saren", w, d, 120, (pen) => {
    shadow(pen, w, d);
    pen.quad(0.3, 0.3, w - 0.3, d - 0.3, 0x8fcf62);
    const brick = { top: 0xc46a4c, left: 0xb5523b, right: 0x8f3f2c };
    pen.box(0, 0, w, 0.4, 0, 14, brick);
    pen.box(0, 0, 0.4, d, 0, 14, brick);
    pen.box(w - 0.4, 0, w, d, 0, 14, brick);
    pen.box(0, d - 0.4, w / 2 - 1.2, d, 0, 14, brick);
    pen.box(w / 2 + 1.2, d - 0.4, w, d, 0, 14, brick);
    // bale pavilions inside
    for (const [x, y] of [[1.2, 1.2], [6.2, 1.2]] as const) {
      pen.box(x, y, x + 2.6, y + 2.2, 0, 8, { top: 0x9a8f7e });
      for (const [cx, cy] of [[x + 0.3, y + 0.3], [x + 2.3, y + 0.3], [x + 0.3, y + 1.9], [x + 2.3, y + 1.9]] as const) pen.box(cx - 0.08, cy - 0.08, cx + 0.08, cy + 0.08, 8, 16, { top: 0xc8a050 });
      pen.hipRoof(x - 0.3, y - 0.3, x + 2.9, y + 2.5, 24, 22, 0x6b5a3a);
    }
    // kori agung: tiered brick gate with gilded doors
    let z = 0;
    for (let i = 0; i < 6; i++) {
      const r = 1.3 - i * 0.16;
      pen.box(w / 2 - r, d - 0.7 + i * 0.03, w / 2 + r, d - 0.1 - i * 0.03, z, 14, brick);
      pen.leftPanel(d - 0.1 - i * 0.03, w / 2 - r + 0.05, w / 2 + r - 0.05, z + 11, z + 14, 0xa69c8e);
      z += 14;
    }
    pen.leftPanel(d - 0.1, w / 2 - 0.4, w / 2 + 0.4, 4, 30, 0xf0c04a);
    pen.leftPanel(d - 0.1, w / 2 - 0.02, w / 2 + 0.02, 4, 30, 0x8a6a2a);
  }, 1.2);
}

/** Bali swing over the rice terraces: two tall trunks, a rope and a seat. */
const ayunan = prop("ayunan_bali", 90, 170, 45, 160, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(x, y, 60, 14);
  g.fillStyle(0x9c7148, 1);
  g.fillRoundedRect(x - 30, y - 140, 6, 140, 3);
  g.fillRoundedRect(x + 24, y - 140, 6, 140, 3);
  g.fillRoundedRect(x - 32, y - 144, 64, 7, 3);
  g.lineStyle(1.6, 0x6b4a30, 1);
  g.lineBetween(x - 6, y - 138, x - 2, y - 40);
  g.lineBetween(x + 6, y - 138, x + 10, y - 40);
  g.fillStyle(0xc98b4e, 1);
  g.fillRoundedRect(x - 6, y - 42, 20, 5, 2);
  for (const [dx, c] of [[-34, 0x5cb85c], [28, 0x3f9a48]] as const) {
    g.fillStyle(c, 1);
    g.fillEllipse(x + dx, y - 150, 30, 12);
  }
});

/** Kecak amphitheatre: tiers of stone seats around a fire, open to the ocean. */
function kecak(): AssetSpec {
  const [w, d] = [8, 8];
  return bld("lm_kecak", w, d, 50, (pen) => {
    const cx = w / 2;
    const cy = d / 2 + 1;
    // stone forecourt on the clifftop
    const court = [];
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      court.push(pen.p(cx + Math.cos(a) * 3.9, cy - 0.6 + Math.sin(a) * 3.5, 0));
    }
    pen.poly(court, 0xd6cdb9);
    // stepped half-ring of seats: outer tiers first so inner ones overlap them
    const arc = (r: number, z: number): { x: number; y: number }[] => {
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const a = Math.PI * (1 + i / 20);
        pts.push(pen.p(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z));
      }
      return pts;
    };
    for (let k = 3; k >= 0; k--) {
      const r = 1.4 + k * 0.75;
      const z = 4 + k * 5;
      const top = k % 2 ? 0xb8ad9c : 0xa69c8e;
      pen.poly([...arc(r, z), ...arc(r - 0.7, z).reverse()], top);
      pen.poly([...arc(r - 0.7, z), ...arc(r - 0.7, 0).reverse()], shade(top, 0.78));
    }
    pen.quad(cx - 1.3, cy - 0.6, cx + 1.3, cy + 1.2, 0xc9bfa6, 0.5);
    pen.box(cx - 0.2, cy - 0.2, cx + 0.2, cy + 0.2, 0, 10, { top: 0x5a3b28 });
    const f = pen.p(cx, cy, 14);
    const g = pen.g;
    g.fillStyle(0xff8a3d, 1);
    g.fillEllipse(f.x, f.y - 6, 14, 18);
    g.fillStyle(0xf2c43d, 1);
    g.fillEllipse(f.x, f.y - 4, 8, 10);
  }, 1.2);
}

const surfer = prop("peselancar", 50, 50, 25, 38, (pen) => {
  const g = pen.g;
  const x = pen.ox;
  const y = pen.oy;
  g.fillStyle(0xffffff, 0.5);
  g.fillEllipse(x, y + 2, 40, 10);
  g.fillStyle(0xf2c43d, 1);
  g.fillEllipse(x, y, 34, 8);
  g.fillStyle(0x4f8fe8, 1);
  g.fillRoundedRect(x - 4, y - 18, 8, 12, 3);
  g.fillStyle(0xd9a07a, 1);
  g.fillCircle(x, y - 22, 5);
  g.fillStyle(0x3a2a33, 1);
  g.fillEllipse(x - 1, y - 25, 10, 5);
  g.lineStyle(2.5, 0xd9a07a, 1);
  g.lineBetween(x - 4, y - 14, x - 12, y - 10);
  g.lineBetween(x + 4, y - 14, x + 12, y - 16);
});

/** Pura Petitenget style shrine gate by the beach (a small paduraksa). */
function puraGate(): AssetSpec {
  const [w, d] = [3, 2];
  return bld("lm_pura_gate", w, d, 110, (pen) => {
    shadow(pen, w, d);
    const brick = { top: 0xc46a4c, left: 0xb5523b, right: 0x8f3f2c };
    let z = 0;
    for (let i = 0; i < 6; i++) {
      const r = 1.3 - i * 0.17;
      pen.box(1.5 - r, 1 - 0.6 + i * 0.04, 1.5 + r, 1 + 0.6 - i * 0.04, z, 13, brick);
      pen.leftPanel(1 + 0.6 - i * 0.04, 1.5 - r + 0.05, 1.5 + r - 0.05, z + 10, z + 13, 0xa69c8e);
      z += 13;
    }
    pen.leftPanel(1.6, 1.15, 1.85, 2, 26, 0x2d2a3e);
    const t = pen.p(1.5, 1, z);
    onionTip(pen.g, t.x, t.y, 4, 0xa69c8e);
  }, 1.3);
}

// ======================================================================== animals

/** Chibi deer and horse (critters.ts), drawing their own sticker outline. */
function quadruped(kind: "rusa" | "kuda"): AssetSpec[] {
  // frames 0/1 toward the camera, 2/3 walking away
  return ([0, 1, 2, 3] as const).map((f) => {
    const ops = f < 2 ? critterOps(kind, f as 0 | 1) : critterBackOps(kind, (f - 2) as 0 | 1);
    return { ...prop(`${kind}_${f}`, 60, 64, 30, 56, (pen) => drawOps(pen.g, transform(ops, (p) => ({ x: pen.ox + p.x, y: pen.oy + p.y }))), 3), outline: false };
  });
}

export const LANDMARK_ASSETS: readonly AssetSpec[] = [
  istiqlal(),
  istana("lm_istana"),
  terminalHall(),
  kotaIntan(),
  meriam,
  coaster,
  kora,
  globe(),
  gedungMerdeka(),
  masjidRaya(),
  bosscha("lm_bosscha", 1.4),
  bosscha("lm_bosscha_s", 0.9),
  beringharjo(),
  vredeburg(),
  istana("lm_gedung_agung"),
  lesehan,
  masjidGedhe(),
  pagelaran(),
  tamanSari(),
  fenceRing("pagar_beringin", 3),
  tembok("tembok_x", 6, true),
  tembok("tembok_y", 6, false),
  kapalSelam(),
  majapahit(),
  siola(),
  kwanIm(),
  suroboyo(),
  jemuranIkan,
  beanbag("beanbag_a", 0xff8a3d),
  beanbag("beanbag_b", 0x4fc3e8),
  beanbag("beanbag_c", 0xf2c43d),
  beachClub(),
  puriSaren(),
  ayunan,
  kecak(),
  surfer,
  puraGate(),
  ...quadruped("rusa"),
  ...quadruped("kuda"),
];
