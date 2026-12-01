/**
 * Trees and plants.
 *
 * Every canopy is built the same way: a cluster of leaf "puffs" laid out in
 * an ellipse, painted in four passes that model one warm light from the upper
 * left: a dark underside offset down-right, the mid body, a lit cap on each
 * puff toward the light, then a sprinkle of leaf glints. Species differ in
 * the cluster's shape (dome, umbrella, flat tiers, loose sprigs), their
 * palette, trunk and extras (flowers, fruit, aerial roots). The bake step adds
 * the shared ink outline, so nothing here draws outlines.
 *
 * Keys and drawn sizes match the old set so scale.ts and every layout keep working.
 */

import type Phaser from "phaser";
import type { AssetSpec } from "./assets";
import { mix, shade } from "./iso";
import { prop } from "./kit";
import { rng } from "./noise";

type G = Phaser.GameObjects.Graphics;

interface Leaf {
  readonly dark: number;
  readonly mid: number;
  readonly light: number;
  readonly glint: number;
}

const GREEN: Leaf = { dark: 0x2f7a3a, mid: 0x47a24a, light: 0x72c95a, glint: 0xb5ec8c };
const DEEP: Leaf = { dark: 0x22633a, mid: 0x347f3c, light: 0x58a849, glint: 0x9bd77a };
const BRIGHT: Leaf = { dark: 0x3d8f3e, mid: 0x5cb84f, light: 0x8ad866, glint: 0xc8f29b };

/** Soft ground shadow, cast down-right by the light. */
function groundShadow(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle(0x1a2a14, 0.16);
  g.fillEllipse(x + w * 0.08, y + 1, w, h);
  g.fillStyle(0x1a2a14, 0.1);
  g.fillEllipse(x + w * 0.12, y + 2, w * 1.2, h * 1.25);
}

/** A tapered trunk with bark streaks, from the ground up to `top` pixels. */
function trunk(g: G, x: number, y: number, top: number, w: number, color: number, lean = 0): void {
  const tx = x + lean;
  g.fillStyle(shade(color, 0.78), 1);
  g.fillPoints([{ x: x - w, y }, { x: x + w, y }, { x: tx + w * 0.6, y: y - top }, { x: tx - w * 0.6, y: y - top }], true);
  g.fillStyle(color, 1);
  g.fillPoints([{ x: x - w, y }, { x: x + w * 0.2, y }, { x: tx, y: y - top }, { x: tx - w * 0.6, y: y - top }], true);
  // root flare
  g.fillStyle(shade(color, 0.85), 1);
  g.fillEllipse(x, y - 1, w * 3.2, w * 1.1);
  g.lineStyle(1, shade(color, 0.62), 0.55);
  for (const f of [-0.4, 0.15]) g.lineBetween(x + w * f, y - 3, x + w * f * 0.6 + lean * 0.6, y - top * 0.7);
}

/** A forked branch peeking out under the canopy. */
function branch(g: G, x: number, y: number, dx: number, dy: number, w: number, color: number): void {
  g.lineStyle(w, color, 1);
  g.lineBetween(x, y, x + dx, y + dy);
  g.lineStyle(w * 0.6, color, 1);
  g.lineBetween(x + dx * 0.6, y + dy * 0.6, x + dx * 1.1, y + dy * 1.25);
}

interface Puff {
  x: number;
  y: number;
  r: number;
}

/**
 * Leaf puffs filling an ellipse (rx, ry) centred at (cx, cy). Bigger puffs
 * in the middle, smaller at the rim, so the silhouette stays lumpy but round.
 */
function cluster(seed: number, cx: number, cy: number, rx: number, ry: number, n: number, size: number): Puff[] {
  const r = rng(seed);
  const out: Puff[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.6;
    const d = i < n * 0.3 ? r() * 0.4 : 0.55 + r() * 0.4;
    out.push({ x: cx + Math.cos(a) * rx * d, y: cy + Math.sin(a) * ry * d, r: size * (1.05 - d * 0.45) * (0.85 + r() * 0.3) });
  }
  // back-to-front: higher puffs (further) first
  return out.sort((p, q) => p.y - q.y);
}

/** Paint a puff cluster with the four-pass light model. */
function foliage(g: G, puffs: readonly Puff[], leaf: Leaf, seed: number): void {
  const r = rng(seed * 3 + 11);
  g.fillStyle(leaf.dark, 1);
  for (const p of puffs) g.fillCircle(p.x + p.r * 0.14, p.y + p.r * 0.18, p.r * 1.04);
  g.fillStyle(leaf.mid, 1);
  for (const p of puffs) g.fillCircle(p.x, p.y, p.r * 0.92);
  g.fillStyle(leaf.light, 1);
  for (const p of puffs) g.fillCircle(p.x - p.r * 0.22, p.y - p.r * 0.26, p.r * 0.58);
  g.fillStyle(mix(leaf.light, leaf.glint, 0.5), 1);
  for (const p of puffs) g.fillCircle(p.x - p.r * 0.34, p.y - p.r * 0.4, p.r * 0.26);
  // leaf glints and a few dark leaf gaps for texture
  for (const p of puffs) {
    for (let k = 0; k < 2; k++) {
      const a = r() * Math.PI * 2;
      g.fillStyle(r() < 0.6 ? leaf.glint : leaf.dark, r() < 0.6 ? 0.85 : 0.6);
      g.fillEllipse(p.x + Math.cos(a) * p.r * 0.55, p.y + Math.sin(a) * p.r * 0.5, p.r * 0.2, p.r * 0.13);
    }
  }
}

/** Little round dots over a canopy: flowers or fruit. */
function dots(g: G, puffs: readonly Puff[], color: number, n: number, rad: number, seed: number, centre = -1): void {
  const r = rng(seed * 7 + 5);
  for (let i = 0; i < n; i++) {
    const p = puffs[Math.floor(r() * puffs.length)];
    if (!p) continue;
    const a = r() * Math.PI * 2;
    const px = p.x + Math.cos(a) * p.r * 0.6;
    const py = p.y + Math.sin(a) * p.r * 0.5 - p.r * 0.1;
    g.fillStyle(shade(color, 0.8), 1);
    g.fillCircle(px + 0.6, py + 0.8, rad);
    g.fillStyle(color, 1);
    g.fillCircle(px, py, rad);
    if (centre >= 0) {
      g.fillStyle(centre, 1);
      g.fillCircle(px, py, rad * 0.4);
    }
  }
}

// ------------------------------------------------------------------- species

/** A broadleaf shade tree: round dome canopy on a sturdy trunk. */
function broadleaf(key: string, o: { size: number; leaf: Leaf; trunk: number; seed: number; flowers?: number; fruit?: number }): AssetSpec {
  const s = o.size;
  return prop(key, 130 * s, 170 * s, 65 * s, 156 * s, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 70 * s, 22 * s);
    trunk(g, x, y, 60 * s, 5 * s, o.trunk);
    branch(g, x, y - 44 * s, -16 * s, -14 * s, 3.4 * s, shade(o.trunk, 0.9));
    branch(g, x, y - 48 * s, 14 * s, -16 * s, 3 * s, shade(o.trunk, 0.8));
    const puffs = cluster(o.seed, x, y - 88 * s, 40 * s, 30 * s, 15, 19 * s);
    foliage(g, puffs, o.leaf, o.seed);
    if (o.fruit !== undefined) dots(g, puffs, o.fruit, 7, 3.2 * s, o.seed);
    if (o.flowers !== undefined) dots(g, puffs, o.flowers, 16, 2.8 * s, o.seed + 1);
  });
}

/** Flamboyan: a wide, flat umbrella crown blazing with red-orange flowers. */
function flamboyan(): AssetSpec {
  const s = 1.05;
  return prop("tree_flamboyan", 150 * s, 160 * s, 75 * s, 146 * s, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 96 * s, 26 * s);
    trunk(g, x, y, 56 * s, 5 * s, 0x6b4a30, 4);
    branch(g, x + 3, y - 50 * s, -30 * s, -12 * s, 3.6 * s, 0x5a3b28);
    branch(g, x + 3, y - 52 * s, 28 * s, -14 * s, 3.2 * s, 0x5a3b28);
    const puffs = cluster(31, x, y - 84 * s, 58 * s, 20 * s, 18, 16 * s);
    foliage(g, puffs, BRIGHT, 31);
    dots(g, puffs, 0xe5432c, 34, 3.2 * s, 31);
    dots(g, puffs, 0xff8a3d, 14, 2.4 * s, 32);
  });
}

/** Ketapang: the tiered "pagoda" tree, flat layers of leaves on horizontal branches. */
function ketapang(): AssetSpec {
  return prop("tree_ketapang", 130, 170, 65, 156, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 76, 22);
    trunk(g, x, y, 112, 4.6, 0x7a5232);
    const tiers = [
      { z: 58, rx: 54, ry: 17 },
      { z: 80, rx: 44, ry: 15 },
      { z: 100, rx: 32, ry: 13 },
      { z: 118, rx: 20, ry: 10 },
    ];
    tiers.forEach((t, i) => {
      g.lineStyle(2.6, 0x6b4a30, 1);
      g.lineBetween(x - t.rx * 0.7, y - t.z + 7, x + t.rx * 0.7, y - t.z + 7);
      foliage(g, cluster(41 + i, x, y - t.z, t.rx, t.ry, 13, 15 - i * 1.6), i % 2 ? GREEN : BRIGHT, 41 + i);
    });
    // a few leaves turning red, as ketapang leaves do before they drop
    dots(g, cluster(45, x, y - 70, 40, 18, 6, 8), 0xd9543a, 5, 2.4, 45);
  });
}

/** Kamboja (frangipani): a gnarled, branching trunk with tufts of leaves and white-yellow flowers. */
function kamboja(): AssetSpec {
  const s = 0.75;
  return prop("tree_kamboja", 130 * s, 160 * s, 65 * s, 148 * s, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 60 * s, 18 * s);
    trunk(g, x, y, 40 * s, 5 * s, 0x9a8a72);
    const tips: [number, number][] = [[-36, -86], [-14, -104], [12, -100], [36, -84], [0, -78]];
    for (const [dx, dy] of tips) {
      g.lineStyle(4.2 * s, 0x8a7a62, 1);
      g.lineBetween(x, y - 38 * s, x + dx * s * 0.6, y + dy * s * 0.75);
      g.lineStyle(3.2 * s, 0x9a8a72, 1);
      g.lineBetween(x + dx * s * 0.6, y + dy * s * 0.75, x + dx * s, y + dy * s);
    }
    tips.forEach(([dx, dy], i) => {
      const puffs = cluster(51 + i, x + dx * s, y + dy * s, 16 * s, 10 * s, 6, 10 * s);
      foliage(g, puffs, GREEN, 51 + i);
      dots(g, puffs, 0xfff6e6, 6, 3.2 * s, 51 + i, 0xf2c43d);
    });
  });
}

/** Banana: a soft trunk and big paddle leaves with pale midribs, one torn, one drooping and dry. */
function pisang(): AssetSpec {
  return prop("tree_pisang", 100, 120, 50, 108, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 44, 14);
    g.fillStyle(0x6f8f3a, 1);
    g.fillRoundedRect(x - 4.5, y - 56, 9, 56, 4);
    g.fillStyle(0x8aae4a, 1);
    g.fillRoundedRect(x - 4.5, y - 56, 4, 56, 2);
    const leaves: [number, number, number][] = [[-40, -42, 0x5aa83f], [38, -48, 0x4f9a3a], [-30, -88, 0x7cc455], [26, -92, 0x6cbf4f], [-6, -104, 0x8ad866], [44, -20, 0xb5a24a]];
    for (const [dx, dy, c] of leaves) {
      const tip = { x: x + dx, y: y + dy };
      const base = { x, y: y - 58 };
      const mx = (base.x + tip.x) / 2;
      const my = (base.y + tip.y) / 2;
      const nx = -(tip.y - base.y) * 0.22;
      const ny = (tip.x - base.x) * 0.22;
      g.fillStyle(shade(c, 0.85), 1);
      g.fillTriangle(base.x, base.y, tip.x, tip.y, mx + nx, my + ny);
      g.fillStyle(c, 1);
      g.fillTriangle(base.x, base.y, tip.x, tip.y, mx - nx, my - ny);
      g.lineStyle(1.2, shade(c, 1.35), 0.9);
      g.lineBetween(base.x, base.y, tip.x, tip.y);
    }
    // a hanging bunch
    g.fillStyle(0x9ac44a, 1);
    g.fillEllipse(x + 8, y - 50, 9, 13);
    g.fillStyle(0x7a3a4a, 1);
    g.fillEllipse(x + 9, y - 40, 5, 8);
  });
}

/** Coconut palm: a curving ringed trunk and a crown of arching, fringed fronds. */
function palm(key: string, lean: number): AssetSpec {
  return prop(key, 140, 180, 70, 168, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x + lean * 0.6, y, 46, 14);
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      pts.push({ x: x + lean * t * t, y: y - t * 128 });
    }
    for (let i = 0; i < 14; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      const w = 5 - i * 0.12;
      g.lineStyle(w * 2, i % 2 ? 0x9c7148 : 0x8a6240, 1);
      g.lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(1, 0x6b4a30, 0.7);
      g.lineBetween(a.x - w, a.y, a.x + w, a.y);
    }
    const top = pts[14] ?? { x, y: y - 128 };
    const fronds: [number, number, number][] = [[-56, 18, 0x3f9a48], [-44, -14, 0x47a24a], [-14, -30, 0x5cb84f], [18, -28, 0x47a24a], [46, -10, 0x5cb84f], [54, 20, 0x3f9a48], [-22, 26, 0x2f7a3a], [24, 28, 0x347f3c]];
    for (const [dx, dy, c] of fronds) {
      // the rachis arcs up then droops to the tip
      const steps = 12;
      let px = top.x;
      let py = top.y - 4;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const qx = top.x + dx * t;
        const qy = top.y - 4 + dy * t - Math.sin(t * Math.PI) * 16 + t * t * 10;
        const leafLen = 9 * Math.sin(t * Math.PI) + 2;
        g.lineStyle(2.2, shade(c, 0.85), 1);
        g.lineBetween(qx, qy, qx + (dy > 0 ? -2 : 2) * Math.sign(dx || 1), qy + leafLen);
        g.lineStyle(2.2, c, 1);
        g.lineBetween(qx, qy, qx - (dy > 0 ? 2 : -2) * Math.sign(dx || 1), qy + leafLen * 0.8 - 1);
        g.lineStyle(1.6, shade(c, 0.7), 1);
        g.lineBetween(px, py, qx, qy);
        px = qx;
        py = qy;
      }
    }
    for (const [dx, dy] of [[-4, 4], [3, 5], [0, 8]] as const) {
      g.fillStyle(0x6b4a24, 1);
      g.fillCircle(top.x + dx, top.y + dy, 4);
      g.fillStyle(0x8a6a34, 1);
      g.fillCircle(top.x + dx - 1, top.y + dy - 1, 2);
    }
  });
}

/** Beringin (banyan): a vast layered crown and curtains of aerial roots. */
function beringin(): AssetSpec {
  return prop("tree_beringin", 210, 200, 105, 184, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 170, 46);
    g.lineStyle(1.4, 0x6b4a30, 0.85);
    for (let i = -76; i <= 76; i += 9) g.lineBetween(x + i, y - 74 + Math.abs(i) * 0.15, x + i * 0.97, y - 6 + Math.abs(i) * 0.05);
    trunk(g, x, y, 80, 12, 0x6b4a30);
    branch(g, x, y - 66, -50, -10, 6, 0x5a3b28);
    branch(g, x, y - 70, 48, -12, 6, 0x5a3b28);
    const puffs = cluster(71, x, y - 112, 92, 46, 28, 26);
    foliage(g, puffs, DEEP, 71);
  }, 1.5);
}

/** Pine: a chunky stacked cone with soft drooping tiers. */
function pine(key: string, dark: number): AssetSpec {
  return prop(key, 70, 160, 35, 150, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 30, 10);
    trunk(g, x, y, 26, 3.6, 0x6b4a30);
    for (let i = 0; i < 4; i++) {
      const by = y - 18 - i * 26;
      const w = 30 - i * 6;
      const c = shade(dark, 1 + i * 0.07);
      g.fillStyle(shade(c, 0.78), 1);
      g.fillTriangle(x - w, by + 2, x + w + 2, by + 2, x + 1, by - 44);
      g.fillStyle(c, 1);
      g.fillTriangle(x - w, by, x + w * 0.35, by, x, by - 44);
      g.fillStyle(shade(c, 1.18), 1);
      g.fillTriangle(x - w * 0.6, by - 6, x - w * 0.1, by - 6, x - 1, by - 36);
      g.fillStyle(shade(c, 0.85), 1);
      g.fillEllipse(x, by, w * 2, 7);
    }
  });
}

/**
 * Bamboo (bambu): a clump of tall, slender culms fanning out and arching over
 * at the top, ringed at the nodes, each carrying drooping sprays of narrow leaves.
 */
function bamboo(): AssetSpec {
  return prop("bamboo", 110, 160, 55, 146, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 46, 13);
    const culms = [[-9, -34, 0x6f9a34], [-5, -16, 0x86b33e], [-1, -2, 0x7fae3a], [3, 12, 0x93c04a], [7, 26, 0x6f9a34], [10, 40, 0x86b33e]] as const;
    const r = rng(83);
    const sprays: { x: number; y: number; dir: number; c: number }[] = [];
    for (const [dx, lean, c] of culms) {
      let px = x + dx;
      let py = y;
      for (let i = 1; i <= 12; i++) {
        const t = i / 12;
        const qx = x + dx + lean * t * t;
        const qy = y - t * 128 + t * t * Math.abs(lean) * 0.5;
        g.lineStyle(3.2 - t * 1.6, c, 1);
        g.lineBetween(px, py, qx, qy);
        if (i % 2 === 0) {
          g.lineStyle(1, shade(c, 0.62), 0.9);
          g.lineBetween(qx - 1.8, qy, qx + 1.8, qy);
        }
        if (i >= 6 && i % 2 === 0) sprays.push({ x: qx, y: qy, dir: Math.sign(lean) || (r() < 0.5 ? -1 : 1), c: i > 9 ? 0x9ccf5a : 0x6fae44 });
        px = qx;
        py = qy;
      }
    }
    // drooping leaf sprays: fans of narrow blades hanging off each node
    for (const sp of sprays) {
      for (let k = 0; k < 5; k++) {
        const a = (sp.dir > 0 ? 0.15 : Math.PI - 0.15) + (k - 2) * 0.32 * sp.dir + 0.5;
        const len = 9 + r() * 6;
        const tx = sp.x + Math.cos(a) * len;
        const ty = sp.y + Math.sin(a) * len * 0.8;
        g.fillStyle(k % 2 ? sp.c : shade(sp.c, 0.82), 1);
        g.fillTriangle(sp.x, sp.y, tx, ty, sp.x + Math.cos(a + 0.25) * len * 0.5, sp.y + Math.sin(a + 0.25) * len * 0.45);
      }
    }
  });
}

/** Generic street/park tree used by the restaurant grounds. */
function treeRound(): AssetSpec {
  return prop("tree_round", 110, 150, 55, 134, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 52, 18);
    trunk(g, x, y, 46, 4.4, 0x8a5a3c);
    branch(g, x, y - 36, -12, -10, 3, 0x7a4e34);
    const puffs = cluster(91, x, y - 74, 32, 26, 12, 17);
    foliage(g, puffs, GREEN, 91);
  });
}

/** Conifer for the restaurant grounds: a tall rounded cone. */
function treeCone(): AssetSpec {
  return prop("tree_cone", 80, 160, 40, 146, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 34, 12);
    trunk(g, x, y, 18, 3.4, 0x8a5a3c);
    const puffs: Puff[] = [];
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const w = 26 * (1 - t * 0.75);
      for (const k of [-1, 0, 1]) puffs.push({ x: x + k * w * 0.6, y: y - 24 - t * 96, r: 9 + (1 - t) * 6 });
    }
    foliage(g, puffs.sort((p, q) => p.y - q.y), DEEP, 93);
  });
}

/** A clipped hedge bush with a few flowers. */
function bush(): AssetSpec {
  return prop("bush", 70, 60, 35, 44, (pen) => {
    const g = pen.g;
    const x = pen.ox;
    const y = pen.oy;
    groundShadow(g, x, y, 42, 13);
    const puffs = cluster(97, x, y - 14, 18, 9, 7, 10);
    foliage(g, puffs, BRIGHT, 97);
    dots(g, puffs, 0xffffff, 4, 2, 97, 0xf2c43d);
    dots(g, puffs, 0xf07fb0, 3, 2, 98);
  });
}

export const FLORA_ASSETS: readonly AssetSpec[] = [
  treeRound(),
  treeCone(),
  bush(),
  broadleaf("tree_mangga", { size: 1.1, leaf: DEEP, trunk: 0x6b4a30, seed: 11, fruit: 0xf2b33d }),
  broadleaf("tree_mangga_s", { size: 0.8, leaf: GREEN, trunk: 0x7a5232, seed: 13, fruit: 0x9ac44a }),
  ketapang(),
  flamboyan(),
  kamboja(),
  pisang(),
  palm("palm_a", 18),
  palm("palm_b", -14),
  beringin(),
  pine("pine", 0x2f6e3a),
  pine("pine_light", 0x3f8a48),
  bamboo(),
];
