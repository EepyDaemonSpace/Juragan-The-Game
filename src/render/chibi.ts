/**
 * Screen-space chibi shapes for things that used to be sharp triangles:
 * umbrella and parasol canopies, domed caps, round-tipped tree tiers and
 * onion-bulb spires. Everything is built from ellipses and circles so it
 * reads soft and puffy, matching the people and vehicles.
 */

import type Phaser from "phaser";
import { mix, shade } from "./iso";

type G = Phaser.GameObjects.Graphics;

/**
 * A puffy dome (umbrella, parasol, cap) whose rim sits at (x, y), rising h px.
 * `stripes` colours the scalloped rim in alternation, like a beach umbrella.
 */
export function puffyDome(g: G, x: number, y: number, rx: number, ry: number, h: number, base: number, stripes: readonly number[] = [], knob = true): void {
  const n = Math.max(8, Math.ceil(h / 1.1));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (t * Math.PI) / 2;
    const w = rx * Math.cos(a);
    const hh = ry * Math.cos(a);
    g.fillStyle(mix(shade(base, 0.86), shade(base, 1.18), t), 1);
    g.fillEllipse(x, y - h * Math.sin(a), Math.max(1, w * 2), Math.max(1, hh * 2));
  }
  // scalloped rim along the front half
  const k = 9;
  const sr = rx * 0.19;
  for (let j = 0; j < k; j++) {
    const ang = Math.PI * (0.04 + (0.92 * j) / (k - 1));
    const color = stripes.length > 0 ? (stripes[j % stripes.length] ?? base) : shade(base, 0.92);
    g.fillStyle(color, 1);
    g.fillCircle(x + Math.cos(ang) * rx * 0.92, y + Math.sin(ang) * ry * 0.9, sr);
  }
  // glossy highlight + knob
  g.fillStyle(0xffffff, 0.35);
  g.fillEllipse(x - rx * 0.35, y - h * 0.65, rx * 0.5, ry * 0.45);
  if (knob) {
    g.fillStyle(shade(base, 0.8), 1);
    g.fillCircle(x, y - h - 1.5, Math.max(2, rx * 0.09));
  }
}

/** A soft rounded tier for chubby conifers: a fat triangle with a round tip. */
export function roundTier(g: G, x: number, by: number, w: number, h: number, color: number): void {
  g.fillStyle(color, 1);
  g.fillPoints(
    [
      { x: x - w, y: by },
      { x: x - w * 0.55, y: by - h * 0.55 },
      { x: x - w * 0.18, y: by - h * 0.92 },
      { x: x + w * 0.18, y: by - h * 0.92 },
      { x: x + w * 0.55, y: by - h * 0.55 },
      { x: x + w, y: by },
    ],
    true,
  );
  g.fillCircle(x, by - h * 0.86, w * 0.26);
  g.fillEllipse(x, by, w * 2, h * 0.28);
  g.fillStyle(shade(color, 0.84), 1);
  g.fillPoints([{ x: x + 2, y: by + 2 }, { x: x + w, y: by }, { x: x + w * 0.55, y: by - h * 0.55 }, { x: x + w * 0.18, y: by - h * 0.9 }], true);
  g.fillStyle(0xffffff, 0.2);
  g.fillEllipse(x - w * 0.4, by - h * 0.35, w * 0.45, h * 0.25);
}

/** A glossy vertical sheen band on a rounded metal/stone form: soft wide stripe plus a bright core. */
export function sheen(g: G, x: number, y: number, w: number, h: number, alpha = 0.4): void {
  g.fillStyle(0xffffff, alpha * 0.55);
  g.fillEllipse(x, y, w, h);
  g.fillStyle(0xffffff, alpha);
  g.fillEllipse(x - w * 0.08, y - h * 0.05, w * 0.45, h * 0.8);
}

/** A little four-point glint (polished metal sparkle). */
export function glint(g: G, x: number, y: number, r: number): void {
  g.fillStyle(0xffffff, 0.9);
  g.fillCircle(x, y, r * 0.45);
  g.fillStyle(0xffffff, 0.6);
  g.fillRect(x - r, y - 0.5, r * 2, 1);
  g.fillRect(x - 0.5, y - r, 1, r * 2);
}

/** Onion-bulb spire tip (stupa / tugu / temple finial): shaded, with a collar, sheen and sparkle. */
export function onionTip(g: G, x: number, y: number, r: number, color: number): void {
  g.fillStyle(shade(color, 0.72), 1);
  g.fillEllipse(x, y - r * 0.15, r * 2.3, r * 0.9);
  g.fillStyle(color, 1);
  g.fillCircle(x, y - r, r);
  g.fillEllipse(x, y - r * 2.2, r * 1.1, r * 1.6);
  g.fillCircle(x, y - r * 3.1, r * 0.45);
  // shaded right side of the bulb
  g.fillStyle(shade(color, 0.78), 0.8);
  g.fillEllipse(x + r * 0.5, y - r * 0.9, r * 0.9, r * 1.4);
  g.fillStyle(shade(color, 1.3), 1);
  g.fillEllipse(x, y - r * 1.95, r * 1.4, r * 0.4);
  g.fillStyle(0xffffff, 0.5);
  g.fillCircle(x - r * 0.38, y - r * 1.3, r * 0.34);
  glint(g, x - r * 0.4, y - r * 1.5, Math.max(1.6, r * 0.38));
}
