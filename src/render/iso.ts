/**
 * Isometric projection + vector drawing helpers shared by every asset.
 *
 * Grid (gx, gy) → screen: x = (gx − gy)·TW/2, y = (gx + gy)·TH/2.
 * Light comes from the upper-left: top faces are brightest, the gy-facing
 * (left) side is mid, the gx-facing (right) side is darkest.
 */

import type Phaser from "phaser";

export const TW = 64;
export const TH = 32;
export const HALF_W = TW / 2;
export const HALF_H = TH / 2;

export interface ScreenPt {
  x: number;
  y: number;
}

export function toScreen(gx: number, gy: number, z = 0): ScreenPt {
  return { x: (gx - gy) * HALF_W, y: (gx + gy) * HALF_H - z };
}

export function fromScreen(sx: number, sy: number): { x: number; y: number } {
  const a = sx / HALF_W;
  const b = sy / HALF_H;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** Depth for an object whose front-most ground point is (gx, gy). */
export function depthAt(gx: number, gy: number, bias = 0): number {
  return (gx + gy) * 100 + bias;
}

export function shade(color: number, f: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((color >> 16) & 0xff) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((color >> 8) & 0xff) * f)));
  const b = Math.min(255, Math.max(0, Math.round((color & 0xff) * f)));
  return (r << 16) | (g << 8) | b;
}

export function mix(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

export const LEFT_SHADE = 0.86;
/** Screen pixels per tile along a grid axis. */
const TILE_PX = Math.hypot(HALF_W, HALF_H);
export const RIGHT_SHADE = 0.7;

export interface BoxColors {
  readonly top: number;
  readonly left?: number;
  readonly right?: number;
}

/**
 * Vector pen that draws grid-space shapes into a Graphics object with a
 * screen-space offset (used both for world drawing and for baking textures
 * where the asset's ground anchor sits at (ox, oy)).
 */
export class Pen {
  constructor(
    readonly g: Phaser.GameObjects.Graphics,
    readonly ox = 0,
    readonly oy = 0,
    /** Chibi shapes: rounded boxes and puffy roofs (used for every baked asset). */
    readonly soft = false,
    /** Chibi detailing: edge lines, rim highlights, roof tiles and window shine. */
    readonly inked = false,
  ) {}

  /** A shaded face of a solid: fill plus, when inked, a darker edge line. */
  face(pts: readonly ScreenPt[], color: number): void {
    this.poly(pts, color);
    if (this.inked) this.outline(pts, shade(color, 0.55), 0.9, 0.7);
  }

  p(gx: number, gy: number, z = 0): ScreenPt {
    const s = toScreen(gx, gy, z);
    return { x: s.x + this.ox, y: s.y + this.oy };
  }

  poly(pts: readonly ScreenPt[], color: number, alpha = 1): void {
    this.g.fillStyle(color, alpha);
    this.g.beginPath();
    pts.forEach((pt, i) => (i === 0 ? this.g.moveTo(pt.x, pt.y) : this.g.lineTo(pt.x, pt.y)));
    this.g.closePath();
    this.g.fillPath();
  }

  outline(pts: readonly ScreenPt[], color: number, width = 1, alpha = 1): void {
    this.g.lineStyle(width, color, alpha);
    this.g.beginPath();
    pts.forEach((pt, i) => (i === 0 ? this.g.moveTo(pt.x, pt.y) : this.g.lineTo(pt.x, pt.y)));
    this.g.closePath();
    this.g.strokePath();
  }

  /** Flat diamond/rectangle on the ground (or at height z). */
  quad(x0: number, y0: number, x1: number, y1: number, color: number, z = 0, alpha = 1): void {
    this.poly([this.p(x0, y0, z), this.p(x1, y0, z), this.p(x1, y1, z), this.p(x0, y1, z)], color, alpha);
  }

  /** Solid box with base [x0,x1)×[y0,y1) from height z0 up h pixels. */
  box(x0: number, y0: number, x1: number, y1: number, z0: number, h: number, c: BoxColors): void {
    const z1 = z0 + h;
    const left = c.left ?? shade(c.top, LEFT_SHADE);
    const right = c.right ?? shade(c.top, RIGHT_SHADE);
    const r = Math.min(0.24, Math.min(x1 - x0, y1 - y0) * 0.3);
    if (this.soft && r > 0.025) {
      this.pillowBox(x0, y0, x1, y1, z0, z1, r, c.top, left, right);
      return;
    }
    if (h > 0) {
      // Left visible face: the gy = y1 side.
      this.face([this.p(x0, y1, z0), this.p(x1, y1, z0), this.p(x1, y1, z1), this.p(x0, y1, z1)], left);
      // Right visible face: the gx = x1 side.
      this.face([this.p(x1, y0, z0), this.p(x1, y1, z0), this.p(x1, y1, z1), this.p(x1, y0, z1)], right);
    }
    this.face([this.p(x0, y0, z1), this.p(x1, y0, z1), this.p(x1, y1, z1), this.p(x0, y1, z1)], c.top);
  }

  /**
   * Rounded ("soft") box: the footprint gets rounded corners, the visible sides
   * shade smoothly around each curve, and the top rim catches a highlight.
   */
  private softBox(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, r: number, top: number, left: number, right: number, drawTop = true, base = false): void {
    // `drawTop` false: still fill the top, but skip the rim line and highlight.
    const pts: { x: number; y: number; nx: number; ny: number }[] = [];
    const arc = (cx: number, cy: number, a0: number) => {
      for (let i = 0; i <= 4; i++) {
        const a = a0 + (i / 4) * (Math.PI / 2);
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) });
      }
    };
    arc(x1 - r, y0 + r, -Math.PI / 2);
    arc(x1 - r, y1 - r, 0);
    arc(x0 + r, y1 - r, Math.PI / 2);
    arc(x0 + r, y0 + r, Math.PI);
    // sides that face the camera (normal toward +gx or +gy)
    if (z1 > z0) {
      // One solid base fill under the shaded strips, so anti-aliasing gaps
      // between strips never let the ink outline show through as lines.
      const chain: typeof pts = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (!a || !b || (a.nx + b.nx) / 2 + (a.ny + b.ny) / 2 <= 0.001) continue;
        if (chain.length === 0) chain.push(a);
        chain.push(b);
      }
      if (chain.length > 1) {
        this.poly([...chain.map((q) => this.p(q.x, q.y, z1)), ...chain.map((q) => this.p(q.x, q.y, z0)).reverse()], mix(left, right, 0.5));
      }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (!a || !b) continue;
        const nx = (a.nx + b.nx) / 2;
        const ny = (a.ny + b.ny) / 2;
        if (nx + ny <= 0.001) continue;
        const t = Math.max(0, Math.min(1, nx / (Math.max(0, nx) + Math.max(0, ny) || 1)));
        const color = mix(left, right, t);
        this.poly([this.p(a.x, a.y, z0), this.p(b.x, b.y, z0), this.p(b.x, b.y, z1), this.p(a.x, a.y, z1)], color);
        if (this.inked && z1 - z0 > 6) {
          // soft vertical shading: a lighter band near the top of each side
          const zz = z1 - Math.min(5, (z1 - z0) * 0.25);
          this.poly([this.p(a.x, a.y, zz), this.p(b.x, b.y, zz), this.p(b.x, b.y, z1), this.p(a.x, a.y, z1)], shade(color, 1.08));
        }
      }
    }
    if (base && this.inked && z1 - z0 > 5) this.contactBands(pts, z0, z1);
    // Always fill the top (stacked slices rely on it to cover the ink layer);
    // only the final slice gets the rim line and highlight.
    const topPts = pts.map((q) => this.p(q.x, q.y, z1));
    this.poly(topPts, top);
    if (!drawTop) return;
    if (this.inked) {
      // soft sheen: a lighter inner patch pushed toward the upper-left light
      let cx = 0;
      let cy = 0;
      for (const q of topPts) {
        cx += q.x;
        cy += q.y;
      }
      cx /= topPts.length;
      cy /= topPts.length;
      this.poly(topPts.map((q) => ({ x: cx + (q.x - cx) * 0.72 - 1, y: cy + (q.y - cy) * 0.72 - 0.6 })), shade(top, 1.09), 0.55);
      this.outline(topPts, shade(top, 0.62), 0.9, 0.55);
      // bevel highlight along the front rim of the top
      this.g.lineStyle(1.4, shade(top, 1.22), 0.9);
      this.g.beginPath();
      let started = false;
      pts.forEach((q, i) => {
        const next = pts[(i + 1) % pts.length];
        if (!next || q.nx + q.ny <= 0) {
          started = false;
          return;
        }
        const sp = this.p(q.x, q.y, z1 - 0.6);
        if (!started) {
          this.g.moveTo(sp.x, sp.y);
          started = true;
        } else this.g.lineTo(sp.x, sp.y);
      });
      this.g.strokePath();
    }
  }

  /** Ambient-occlusion band at the foot of the visible walls plus a warm ground bounce above it. */
  private contactBands(pts: readonly { x: number; y: number; nx: number; ny: number }[], z0: number, z1: number): void {
    const chain: typeof pts[number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (!a || !b || (a.nx + b.nx) / 2 + (a.ny + b.ny) / 2 <= 0.001) continue;
      if (chain.length === 0) chain.push(a);
      chain.push(b);
    }
    if (chain.length < 2) return;
    const band = (h0: number, h1: number, color: number, alpha: number) =>
      this.poly([...chain.map((q) => this.p(q.x, q.y, z0 + h1)), ...chain.map((q) => this.p(q.x, q.y, z0 + h0)).reverse()], color, alpha);
    const hgt = z1 - z0;
    band(1.5, Math.min(5.5, hgt * 0.3), 0xffb878, 0.13);
    band(0, Math.min(2.2, hgt * 0.2), 0x2a1a20, 0.2);
  }

  /**
   * Chibi "pillow" box: a rounded box whose top edge also rolls over softly,
   * like a cushion. The straight part is one soft box; the top few pixels are
   * thin slices that shrink inward along a quarter circle.
   */
  private pillowBox(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, r: number, top: number, left: number, right: number): void {
    const minSide = Math.min(x1 - x0, y1 - y0);
    const cap = Math.min(8, (z1 - z0) * 0.4, minSide * TILE_PX * 0.35);
    if (cap < 2.5) {
      this.softBox(x0, y0, x1, y1, z0, z1, r, top, left, right, true, true);
      return;
    }
    const zb = z1 - cap;
    this.softBox(x0, y0, x1, y1, z0, zb, r, top, left, right, false, true);
    const n = Math.max(2, Math.ceil(cap / 1.2));
    const maxIn = Math.min(cap / TILE_PX, minSide * 0.3);
    for (let i = 0; i < n; i++) {
      const t1 = (i + 1) / n;
      const inset = maxIn * (1 - Math.cos((t1 * Math.PI) / 2));
      this.softBox(
        x0 + inset, y0 + inset, x1 - inset, y1 - inset,
        zb + (cap * i) / n - 1, zb + cap * t1,
        Math.max(0.026, Math.min(r, (minSide - inset * 2) * 0.45)),
        top, mix(left, top, t1 * 0.55), mix(right, top, t1 * 0.35),
        i === n - 1,
      );
    }
  }

  /**
   * Chibi tiled roof plane: a flat sloped face between its eave edge (e0→e1)
   * and its top edge (t0→t1, a single point for a hip end), shaded, with tile
   * courses parallel to the eave and, on clay-tile roofs, seams down the slope.
   */
  private roofPlane(e0: ScreenPt, e1: ScreenPt, t0: ScreenPt, t1: ScreenPt, color: number, courses: number): void {
    const pts = t0.x === t1.x && t0.y === t1.y ? [e0, e1, t0] : [e0, e1, t1, t0];
    this.poly(pts, color);
    if (!this.inked) return;
    const L = (a: ScreenPt, b: ScreenPt, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    // a soft highlight up near the ridge
    this.poly([L(e0, t0, 0.72), L(e1, t1, 0.72), t1, t0], shade(color, 1.08), 0.8);
    this.g.lineStyle(1, shade(color, 0.8), 0.55);
    for (let k = 1; k < courses; k++) {
      const t = k / courses;
      const a = L(e0, t0, t);
      const b = L(e1, t1, t);
      this.g.lineBetween(a.x, a.y, b.x, b.y);
    }
    // lighter rim just below each course line: the lit edge of the tile row
    this.g.lineStyle(1, shade(color, 1.28), 0.42);
    for (let k = 1; k < courses; k++) {
      const t = k / courses;
      const a = L(e0, t0, t);
      const b = L(e1, t1, t);
      this.g.lineBetween(a.x, a.y + 1.1, b.x, b.y + 1.1);
    }
    const len = Math.hypot(e1.x - e0.x, e1.y - e0.y);
    const seams = Math.floor(len / 9);
    this.g.lineStyle(0.8, shade(color, 0.85), 0.28);
    for (let k = 1; k < seams; k++) {
      const u = k / seams;
      const a = L(e0, e1, u);
      const b = L(t0, t1, u);
      this.g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  /** Fascia board under a visible eave, and the shadow the overhang casts on the wall below. */
  private eave(a: ScreenPt, b: ScreenPt, color: number): void {
    this.poly([a, b, { x: b.x, y: b.y + 11 }, { x: a.x, y: a.y + 11 }], 0x2a1a20, 0.1);
    this.poly([a, b, { x: b.x, y: b.y + 6 }, { x: a.x, y: a.y + 6 }], 0x2a1a20, 0.12);
    this.poly([a, b, { x: b.x, y: b.y + 3.6 }, { x: a.x, y: a.y + 3.6 }], shade(color, 0.58));
    if (!this.inked) return;
    // rounded tile ends scalloping the fascia
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const k = Math.max(2, Math.floor(len / 5.2));
    for (let i = 0; i < k; i++) {
      const t = (i + 0.5) / k;
      const cx = a.x + (b.x - a.x) * t;
      const cy = a.y + (b.y - a.y) * t + 3.4;
      this.g.fillStyle(shade(color, i % 2 ? 0.72 : 0.8), 1);
      this.g.fillCircle(cx, cy, len / k / 2 + 0.2);
      this.g.fillStyle(shade(color, 1.2), 0.55);
      this.g.fillCircle(cx - 0.7, cy - 0.9, 0.9);
    }
    this.g.lineStyle(1.3, shade(color, 1.28), 0.9);
    this.g.lineBetween(a.x, a.y + 0.3, b.x, b.y + 0.3);
  }

  /** A raised capping line along a ridge or hip. */
  private capLine(a: ScreenPt, b: ScreenPt, color: number, w: number): void {
    this.g.lineStyle(w + 1.4, shade(color, 0.62), 0.8);
    this.g.lineBetween(a.x, a.y + 0.6, b.x, b.y + 0.6);
    this.g.lineStyle(w, shade(color, 1.22), 1);
    this.g.lineBetween(a.x, a.y, b.x, b.y);
  }

  /** Soft-mode hip (perisai) roof: four tiled planes, hips and a ridge. */
  private chibiHip(x0: number, y0: number, x1: number, y1: number, z: number, h: number, color: number): void {
    const w = x1 - x0;
    const d = y1 - y0;
    const top = z + h * 1.15;
    const P = (x: number, y: number, zz: number) => this.p(x, y, zz);
    const [a, b] = w >= d ? [P(x0 + d / 2, (y0 + y1) / 2, top), P(x1 - d / 2, (y0 + y1) / 2, top)] : [P((x0 + x1) / 2, y0 + w / 2, top), P((x0 + x1) / 2, y1 - w / 2, top)];
    // a = the ridge end toward x0/y0, b = toward x1/y1
    const c00 = P(x0, y0, z);
    const c10 = P(x1, y0, z);
    const c01 = P(x0, y1, z);
    const c11 = P(x1, y1, z);
    const n = Math.max(3, Math.round((h * 1.15) / 5));
    const wide = w >= d;
    // back planes first (only their tops peek over the ridge), then the two visible ones
    this.roofPlane(c00, c10, wide ? a : a, wide ? b : a, shade(color, 1.1), n);
    this.roofPlane(c00, c01, a, wide ? a : b, shade(color, 1.16), n);
    this.roofPlane(c01, c11, wide ? a : b, b, shade(color, 0.9), n);
    this.roofPlane(c10, c11, wide ? b : a, b, shade(color, 0.74), n);
    this.eave(c01, c11, color);
    this.eave(c10, c11, color);
    if (!this.inked) return;
    this.capLine(c11, b, color, 1.6);
    this.capLine(c01, wide ? a : b, color, 1.4);
    this.capLine(c10, wide ? b : a, color, 1.4);
    if (a.x !== b.x || a.y !== b.y) this.capLine(a, b, color, 2.4);
    this.g.fillStyle(shade(color, 1.25), 1);
    this.g.fillCircle(b.x, b.y, 1.8);
  }

  /** Soft-mode gable (pelana) roof: two tiled slopes and a gable end with barge boards. */
  private chibiGable(x0: number, y0: number, x1: number, y1: number, z: number, h: number, color: number, wallColor: number): void {
    const top = z + h * 1.15;
    const P = (x: number, y: number, zz: number) => this.p(x, y, zz);
    const n = Math.max(3, Math.round((h * 1.15) / 5));
    if (x1 - x0 >= y1 - y0) {
      const cy = (y0 + y1) / 2;
      const r0 = P(x0, cy, top);
      const r1 = P(x1, cy, top);
      this.roofPlane(P(x0, y0, z), P(x1, y0, z), r0, r1, shade(color, 1.1), n);
      const g0 = P(x1, y0 + 0.06, z);
      const g1 = P(x1, y1 - 0.06, z);
      this.poly([g0, g1, P(x1, cy, top - 1.5)], shade(wallColor, 0.84));
      const v = P(x1, cy, z + (top - z) * 0.45);
      this.g.fillStyle(shade(wallColor, 0.6), 1);
      this.g.fillCircle(v.x, v.y, 2.2);
      this.roofPlane(P(x0, y1, z), P(x1, y1, z), r0, r1, shade(color, 0.88), n);
      this.eave(P(x0, y1, z), P(x1, y1, z), color);
      if (!this.inked) return;
      this.capLine(P(x1, y1, z), r1, color, 1.8);
      this.capLine(P(x1, y0, z), r1, color, 1.4);
      this.capLine(r0, r1, color, 2.4);
    } else {
      const cx = (x0 + x1) / 2;
      const r0 = P(cx, y0, top);
      const r1 = P(cx, y1, top);
      this.roofPlane(P(x0, y0, z), P(x0, y1, z), r0, r1, shade(color, 1.14), n);
      const g0 = P(x0 + 0.06, y1, z);
      const g1 = P(x1 - 0.06, y1, z);
      this.poly([g0, g1, P(cx, y1, top - 1.5)], wallColor);
      const v = P(cx, y1, z + (top - z) * 0.45);
      this.g.fillStyle(shade(wallColor, 0.65), 1);
      this.g.fillCircle(v.x, v.y, 2.2);
      this.roofPlane(P(x1, y0, z), P(x1, y1, z), r0, r1, shade(color, 0.74), n);
      this.eave(P(x1, y0, z), P(x1, y1, z), color);
      if (!this.inked) return;
      this.capLine(P(x0, y1, z), r1, color, 1.8);
      this.capLine(P(x1, y1, z), r1, color, 1.8);
      this.capLine(r0, r1, color, 2.4);
    }
  }

  /** Rounded window/panel outline on a vertical face, in screen points. */
  private panelPts(onLeft: boolean, at: number, a: number, b: number, z0: number, z1: number, inset = 0): ScreenPt[] {
    const rs = Math.min(0.07, (b - a) * 0.3);
    const rz = Math.min(3, (z1 - z0) * 0.3);
    const a0 = a - inset;
    const b0 = b + inset;
    const lo = z0 - inset * TILE_PX * 0.5;
    const hi = z1 + inset * TILE_PX * 0.5;
    const out: ScreenPt[] = [];
    const corner = (cu: number, cz: number, ang0: number) => {
      for (let i = 0; i <= 3; i++) {
        const ang = ang0 + (i / 3) * (Math.PI / 2);
        const u = cu + Math.cos(ang) * rs;
        const zz = cz + Math.sin(ang) * rz;
        out.push(onLeft ? this.p(u, at, zz) : this.p(at, u, zz));
      }
    };
    corner(b0 - rs, lo + rz, -Math.PI / 2);
    corner(b0 - rs, hi - rz, 0);
    corner(a0 + rs, hi - rz, Math.PI / 2);
    corner(a0 + rs, lo + rz, Math.PI);
    return out;
  }

  /** True for blue-ish glass colours, which get a chibi shine. */
  private static glassy(color: number): boolean {
    const r = (color >> 16) & 0xff;
    const g = (color >> 8) & 0xff;
    const b = color & 0xff;
    return b > r + 25 && b >= g - 10 && b > 120;
  }

  /** Warm lamp-lit lower glass, a curtain drape on one side and a lit sill. Varies per window. */
  private windowDress(onLeft: boolean, at: number, a: number, b: number, z0: number, z1: number, glass: number, k: number): void {
    const w = b - a;
    const h = z1 - z0;
    const P = (u: number, z: number) => (onLeft ? this.p(u, at, z) : this.p(at, u, z));
    const hv = Math.abs(Math.sin((a * 37.1 + at * 11.3 + z0 * 0.7) * 12.9898)) % 1;
    // lit sill with a little shadow under it
    this.poly([P(a - 0.05, z0 - 1.6), P(b + 0.05, z0 - 1.6), P(b + 0.05, z0 + 0.2), P(a - 0.05, z0 + 0.2)], shade(0xf1ecdf, k), 1);
    this.poly([P(a - 0.05, z0 - 3.2), P(b + 0.05, z0 - 3.2), P(b + 0.05, z0 - 1.6), P(a - 0.05, z0 - 1.6)], 0x2a1a20, 0.14);
    if (hv < 0.55) {
      // warm interior glow low in the glass
      this.poly([P(a, z0), P(b, z0), P(b, z0 + h * 0.42), P(a, z0 + h * 0.42)], mix(0xffd9a0, glass, 0.15), 0.26);
    }
    if (w >= 0.24 && hv > 0.3) {
      const cc = hv > 0.75 ? 0xf08a7a : hv > 0.5 ? 0xf6e7b4 : 0xa9d8c6;
      const cw = w * 0.3;
      const left = hv > 0.62;
      const u0 = left ? a : b - cw;
      const u1 = left ? a + cw : b;
      const tip = left ? u1 : u0;
      const root = left ? u0 : u1;
      this.poly([P(root, z1), P(tip, z1), P(tip - (left ? 0.03 : -0.03), z0 + h * 0.3), P(root, z0 + h * 0.18)], shade(cc, k), 0.78);
    }
  }

  /** Window/panel on the left (gy = y) face, between gx a..b and heights z0..z1. */
  leftPanel(y: number, a: number, b: number, z0: number, z1: number, color: number, alpha = 1): void {
    if (this.soft && b - a >= 0.12 && z1 - z0 >= 4) {
      if (this.inked && alpha === 1 && Pen.glassy(color)) this.poly(this.panelPts(true, y, a, b, z0, z1, 0.04), 0xfdf8ee);
      this.poly(this.panelPts(true, y, a, b, z0, z1), color, alpha);
    } else {
      this.poly([this.p(a, y, z0), this.p(b, y, z0), this.p(b, y, z1), this.p(a, y, z1)], color, alpha);
    }
    if (this.inked && alpha === 1 && b - a >= 0.18 && z1 - z0 >= 6 && Pen.glassy(color)) {
      const w = b - a;
      const h = z1 - z0;
      this.poly([this.p(a, y, z1 - h * 0.35), this.p(b, y, z1 - h * 0.35), this.p(b, y, z1), this.p(a, y, z1)], shade(color, 1.18));
      this.poly([this.p(a + w * 0.18, y, z0 + h * 0.2), this.p(a + w * 0.3, y, z0 + h * 0.2), this.p(a + w * 0.48, y, z1 - h * 0.15), this.p(a + w * 0.36, y, z1 - h * 0.15)], 0xffffff, 0.75);
      this.poly([this.p(a + w * 0.52, y, z0 + h * 0.2), this.p(a + w * 0.58, y, z0 + h * 0.2), this.p(a + w * 0.7, y, z1 - h * 0.15), this.p(a + w * 0.64, y, z1 - h * 0.15)], 0xffffff, 0.5);
      this.windowDress(true, y, a, b, z0, z1, color, 1);
    }
  }

  /** Window/panel on the right (gx = x) face, between gy a..b. */
  rightPanel(x: number, a: number, b: number, z0: number, z1: number, color: number, alpha = 1): void {
    if (this.soft && b - a >= 0.12 && z1 - z0 >= 4) {
      if (this.inked && alpha === 1 && Pen.glassy(color)) this.poly(this.panelPts(false, x, a, b, z0, z1, 0.04), 0xe9e2d4);
      this.poly(this.panelPts(false, x, a, b, z0, z1), color, alpha);
    } else {
      this.poly([this.p(x, a, z0), this.p(x, b, z0), this.p(x, b, z1), this.p(x, a, z1)], color, alpha);
    }
    if (this.inked && alpha === 1 && b - a >= 0.18 && z1 - z0 >= 6 && Pen.glassy(color)) {
      const w = b - a;
      const h = z1 - z0;
      this.poly([this.p(x, a + w * 0.18, z0 + h * 0.2), this.p(x, a + w * 0.3, z0 + h * 0.2), this.p(x, a + w * 0.48, z1 - h * 0.15), this.p(x, a + w * 0.36, z1 - h * 0.15)], 0xffffff, 0.45);
      this.poly([this.p(x, a + w * 0.52, z0 + h * 0.2), this.p(x, a + w * 0.58, z0 + h * 0.2), this.p(x, a + w * 0.7, z1 - h * 0.15), this.p(x, a + w * 0.64, z1 - h * 0.15)], 0xffffff, 0.3);
      this.windowDress(false, x, a, b, z0, z1, color, 0.8);
    }
  }

  /** Chibi roof trim: a chunky eave rim, tile rows and a bright ridge. */
  private roofTrim(eaves: readonly [ScreenPt, ScreenPt][], ridge: readonly [ScreenPt, ScreenPt][], color: number): void {
    if (!this.inked) return;
    for (const [a, b] of eaves) {
      // tile rows parallel to the eave
      this.g.lineStyle(1, shade(color, 0.72), 0.7);
      for (const [c, d] of ridge.length > 0 ? ridge : []) {
        for (const t of [0.3, 0.6]) {
          const p = { x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t };
          const q = { x: b.x + (d.x - b.x) * t, y: b.y + (d.y - b.y) * t };
          this.g.lineBetween(p.x, p.y, q.x, q.y);
        }
      }
      // chunky fascia under the eave
      this.poly([a, b, { x: b.x, y: b.y + 3.2 }, { x: a.x, y: a.y + 3.2 }], shade(color, 0.62));
      this.g.lineStyle(1.2, shade(color, 1.25), 0.85);
      this.g.lineBetween(a.x, a.y + 0.4, b.x, b.y + 0.4);
    }
    for (const [a, b] of ridge) {
      this.g.lineStyle(1.6, shade(color, 1.3), 0.9);
      this.g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  /**
   * Hip roof over [x0,x1)×[y0,y1) starting at height z, rising h pixels.
   * A square base gives a pyramid (joglo / pura style).
   */
  hipRoof(x0: number, y0: number, x1: number, y1: number, z: number, h: number, color: number): void {
    if (this.soft) {
      this.chibiHip(x0, y0, x1, y1, z, h, color);
      return;
    }
    const w = x1 - x0;
    const d = y1 - y0;
    const top = z + h * (this.soft ? 1.18 : 1);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const P = (x: number, y: number, zz: number) => this.p(x, y, zz);
    if (w >= d) {
      const r = d / 2;
      const a = P(x0 + r, cy, top);
      const b = P(x1 - r, cy, top);
      this.face([P(x0, y0, z), P(x1, y0, z), b, a], shade(color, 1.05));
      this.face([P(x0, y0, z), P(x0, y1, z), a], shade(color, 1.12));
      this.face([P(x0, y1, z), P(x1, y1, z), b, a], shade(color, 0.88));
      this.face([P(x1, y0, z), P(x1, y1, z), b], shade(color, 0.72));
      this.roofTrim([[P(x0, y1, z), P(x1, y1, z)], [P(x1, y0, z), P(x1, y1, z)]], [[a, b]], color);
    } else {
      const r = w / 2;
      const a = P(cx, y0 + r, top);
      const b = P(cx, y1 - r, top);
      this.face([P(x0, y0, z), P(x0, y1, z), b, a], shade(color, 1.12));
      this.face([P(x0, y0, z), P(x1, y0, z), a], shade(color, 1.05));
      this.face([P(x1, y0, z), P(x1, y1, z), b, a], shade(color, 0.72));
      this.face([P(x0, y1, z), P(x1, y1, z), b], shade(color, 0.88));
      this.roofTrim([[P(x0, y1, z), P(x1, y1, z)], [P(x1, y0, z), P(x1, y1, z)]], [[a, b]], color);
    }
  }

  /**
   * Gable (pelana) roof: ridge along the longer axis, with the visible gable
   * end filled in `wallColor`.
   */
  gableRoof(x0: number, y0: number, x1: number, y1: number, z: number, h: number, color: number, wallColor: number): void {
    if (this.soft) {
      this.chibiGable(x0, y0, x1, y1, z, h, color, wallColor);
      return;
    }
    const top = z + h;
    const P = (x: number, y: number, zz: number) => this.p(x, y, zz);
    if (x1 - x0 >= y1 - y0) {
      const cy = (y0 + y1) / 2;
      this.face([P(x0, y0, z), P(x1, y0, z), P(x1, cy, top), P(x0, cy, top)], shade(color, 1.05));
      this.face([P(x1, y0 + 0.08, z), P(x1, y1 - 0.08, z), P(x1, cy, top - 1)], shade(wallColor, 0.8));
      this.face([P(x0, y1, z), P(x1, y1, z), P(x1, cy, top), P(x0, cy, top)], shade(color, 0.86));
      this.roofTrim([[P(x0, y1, z), P(x1, y1, z)]], [[P(x0, cy, top), P(x1, cy, top)]], color);
    } else {
      const cx = (x0 + x1) / 2;
      this.face([P(x0, y0, z), P(x0, y1, z), P(cx, y1, top), P(cx, y0, top)], shade(color, 1.1));
      this.face([P(x0 + 0.08, y1, z), P(x1 - 0.08, y1, z), P(cx, y1, top - 1)], wallColor);
      this.face([P(x1, y0, z), P(x1, y1, z), P(cx, y1, top), P(cx, y0, top)], shade(color, 0.74));
      this.roofTrim([[P(x1, y0, z), P(x1, y1, z)]], [[P(cx, y0, top), P(cx, y1, top)]], color);
    }
  }

  ellipse(gx: number, gy: number, w: number, h: number, color: number, alpha = 1, z = 0): void {
    const c = this.p(gx, gy, z);
    this.g.fillStyle(color, alpha);
    this.g.fillEllipse(c.x, c.y, w, h);
  }

  circle(gx: number, gy: number, z: number, r: number, color: number, alpha = 1): void {
    const c = this.p(gx, gy, z);
    this.g.fillStyle(color, alpha);
    this.g.fillCircle(c.x, c.y, r);
  }

  line(a: ScreenPt, b: ScreenPt, color: number, width = 1, alpha = 1): void {
    this.g.lineStyle(width, color, alpha);
    this.g.lineBetween(a.x, a.y, b.x, b.y);
  }
}
