/**
 * Chibi vehicles and boats.
 *
 * Instead of stacking boxes, each vehicle is a smooth side profile (rounded
 * body, domed cabin, banana-shaped hull) drawn in the vertical plane along
 * its direction of travel, then extruded across its width in thin layers that
 * shade from a light top to the side colour. That gives a soft, glossy, toy-like
 * volume. Oversized round wheels, big shiny windows and round "eye" headlights
 * finish the chibi look; the bake step adds the shared ink outline.
 *
 * Every road vehicle has four facings: along gx or gy (`_x` / `_y`), each in
 * the forward direction or reversed (`_r`), so traffic never drives backwards.
 */

import type { AssetSpec } from "./assets";
import { PAL } from "./assets";
import { mix, shade, type Pen, type ScreenPt } from "./iso";
import { bld, prop } from "./kit";

/** Screen pixels per tile along a grid axis. */
const TILE_PX = Math.hypot(32, 16);

type Pt2 = readonly [number, number];

/** Rounded rectangle in the travel plane: s in tiles, h in pixels. */
function rrect(s0: number, s1: number, h0: number, h1: number, rs: number, rh: number, sq: { bl?: boolean; br?: boolean } = {}): Pt2[] {
  const out: Pt2[] = [];
  const corner = (cs: number, ch: number, a0: number, square: boolean) => {
    if (square) {
      out.push([cs + Math.sign(Math.cos(a0 + Math.PI / 4)) * rs, ch + Math.sign(Math.sin(a0 + Math.PI / 4)) * rh]);
      return;
    }
    for (let i = 0; i <= 5; i++) {
      const a = a0 + (i / 5) * (Math.PI / 2);
      out.push([cs + Math.cos(a) * rs, ch + Math.sin(a) * rh]);
    }
  };
  corner(s1 - rs, h0 + rh, -Math.PI / 2, Boolean(sq.br));
  corner(s1 - rs, h1 - rh, 0, false);
  corner(s0 + rs, h1 - rh, Math.PI / 2, false);
  corner(s0 + rs, h0 + rh, Math.PI, Boolean(sq.bl));
  return out;
}

/** Drawing helper that maps (s along, t across, h up) to the screen. */
class VPen {
  constructor(
    readonly pen: Pen,
    readonly along: boolean,
    readonly rev: boolean,
    readonly bs = 0,
    readonly bt = 0,
  ) {}

  P(s: number, t: number, h: number): ScreenPt {
    const ss = (this.rev ? -s : s) + this.bs;
    const tt = t + this.bt;
    return this.along ? this.pen.p(ss, tt, h) : this.pen.p(tt, ss, h);
  }

  plane(pts: readonly Pt2[], t: number, color: number, alpha = 1): void {
    this.pen.poly(pts.map(([s, h]) => this.P(s, t, h)), color, alpha);
  }

  /**
   * Extrude a profile from t0 (far) to t1 (near), light top → side colour.
   * Layers are ~1.2px apart on screen so the volume reads as smooth, not ribbed.
   */
  extrude(pts: readonly Pt2[], t0: number, t1: number, top: number, side: number, minLayers = 3): void {
    const layers = Math.max(minLayers, Math.ceil((Math.abs(t1 - t0) * TILE_PX) / 1.2));
    for (let k = 0; k <= layers; k++) {
      const f = k / layers;
      this.plane(pts, t0 + (t1 - t0) * f, k === layers ? side : mix(top, side, f * f));
    }
  }

  /** Circle in the travel plane (a wheel), radius in pixels. */
  disc(s: number, h: number, t: number, r: number, color: number, alpha = 1): void {
    const pts: Pt2[] = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      pts.push([s + (Math.cos(a) * r) / TILE_PX, h + Math.sin(a) * r]);
    }
    this.plane(pts, t, color, alpha);
  }

  wheel(s: number, t: number, r: number, far = false): void {
    this.disc(s, r, t, r, far ? 0x1f1a22 : 0x2d2a3e);
    if (far) return;
    this.disc(s, r, t + 0.001, r * 0.55, 0xd9dde3);
    this.disc(s, r, t + 0.002, r * 0.25, 0x9aa3ad);
    this.disc(s - (r * 0.25) / TILE_PX, r * 1.3, t + 0.003, r * 0.18, 0xffffff, 0.8);
  }

  /** A flat quad spanning across the width at the front/back (windshield, lamps). */
  across(s0: number, h0: number, s1: number, h1: number, t0: number, t1: number, color: number, alpha = 1): void {
    this.pen.poly([this.P(s0, t0, h0), this.P(s0, t1, h0), this.P(s1, t1, h1), this.P(s1, t0, h1)], color, alpha);
  }

  dot(s: number, t: number, h: number, r: number, color: number, alpha = 1): void {
    const p = this.P(s, t, h);
    this.pen.g.fillStyle(color, alpha);
    this.pen.g.fillCircle(p.x, p.y, r);
  }

  /** The vehicle's front points toward the camera only when it isn't reversed. */
  get frontVisible(): boolean {
    return !this.rev;
  }

  shadow(len: number, wid: number): void {
    const c = this.P(0, 0, 0);
    this.pen.g.fillStyle(0x000000, 0.16);
    this.pen.g.fillEllipse(c.x, c.y + 2, (len + wid) * 30, (len + wid) * 13);
  }
}

/** Glossy window with a white glint. */
function windowPane(v: VPen, s0: number, s1: number, h0: number, h1: number, t: number): void {
  v.plane(rrect(s0, s1, h0, h1, 0.07, 3), t, 0x8fd3ff);
  v.plane(rrect(s0, s1, h0 + (h1 - h0) * 0.55, h1, 0.06, 2.5), t + 0.001, 0xbfe8ff);
  v.plane([[s0 + (s1 - s0) * 0.2, h0 + 1.5], [s0 + (s1 - s0) * 0.32, h0 + 1.5], [s0 + (s1 - s0) * 0.5, h1 - 1.5], [s0 + (s1 - s0) * 0.38, h1 - 1.5]], t + 0.002, 0xffffff, 0.7);
}

/** Round "eye" headlights on the front face plus a little bumper smile. */
function face(v: VPen, s: number, h: number, w: number): void {
  for (const t of [-w * 0.3, w * 0.3]) {
    v.dot(s, t, h, 3.4, 0xfff6cf);
    v.dot(s, t, h + 0.4, 1.6, 0xffd86b);
  }
  const a = v.P(s, -w * 0.18, h - 5);
  const b = v.P(s, w * 0.18, h - 5);
  v.pen.g.lineStyle(1.4, 0x3a2a33, 0.8);
  v.pen.g.lineBetween(a.x, a.y, b.x, b.y);
}

/** Red tail lights on the back face. */
function tail(v: VPen, s: number, h: number, w: number): void {
  for (const t of [-w * 0.32, w * 0.32]) {
    v.dot(s, t, h, 3, 0xe5302c);
    v.dot(s, t, h + 0.6, 1.2, 0xff9a9a);
  }
}

/** Small chibi rider: round helmet head, chunky body, little arm. */
function rider(v: VPen, s: number, h: number, jacket: number, helmet: number): void {
  v.extrude(rrect(s - 0.13, s + 0.13, h, h + 14, 0.08, 5), -0.06, 0.06, shade(jacket, 1.2), jacket, 3);
  v.plane(rrect(s + 0.04, s + 0.28, h + 8, h + 12, 0.04, 2), 0.07, shade(jacket, 0.85));
  const head = v.P(s + 0.02, 0, h + 22);
  const g = v.pen.g;
  g.fillStyle(0xffdcc0, 1);
  g.fillCircle(head.x, head.y, 7.5);
  g.fillStyle(helmet, 1);
  g.fillEllipse(head.x - 0.5, head.y - 3, 17, 12);
  g.fillStyle(0xffffff, 0.45);
  g.fillEllipse(head.x - 3, head.y - 6, 6, 3);
  g.fillStyle(0x2d2238, 1);
  const eye = v.P(s + 0.12, 0.05, h + 21);
  g.fillCircle(eye.x, eye.y, 1.4);
}

// ------------------------------------------------------------------ vehicles

type Draw = (v: VPen) => void;

/** Four facings: along gx/gy, forward/reversed. */
function vehicle(key: string, draw: Draw, size: readonly [number, number, number, number] = [140, 120, 70, 78]): AssetSpec[] {
  const out: AssetSpec[] = [];
  for (const axis of ["x", "y"] as const) {
    for (const rev of [false, true]) {
      out.push(
        prop(`${key}_${axis}${rev ? "_r" : ""}`, size[0], size[1], size[2], size[3], (pen) => {
          draw(new VPen(pen, axis === "x", rev));
        }),
      );
    }
  }
  return out;
}

function car(color: number): Draw {
  return (v) => {
    const L = 1.6;
    const W = 0.78;
    v.shadow(L, W);
    for (const s of [-0.48, 0.48]) v.wheel(s, -W / 2 + 0.06, 8, true);
    const top = shade(color, 1.28);
    v.extrude(rrect(-L / 2, L / 2, 5, 18, 0.26, 7), -W / 2, W / 2, top, color);
    v.extrude(rrect(-0.5, 0.32, 15, 30, 0.22, 9), -W / 2 + 0.08, W / 2 - 0.08, top, color === 0xffffff ? 0xf2f4f7 : shade(color, 1.05));
    windowPane(v, -0.42, -0.08, 18, 27, W / 2 - 0.079);
    windowPane(v, -0.04, 0.24, 18, 27, W / 2 - 0.079);
    if (v.frontVisible) {
      v.across(0.3, 17, 0.18, 28, -W / 2 + 0.14, W / 2 - 0.14, 0x9fdcff);
      v.across(0.27, 19, 0.22, 25, -W / 2 + 0.2, 0, 0xffffff, 0.6);
      face(v, L / 2 + 0.01, 12, W);
    } else {
      v.across(-0.5, 18, -0.42, 28, -W / 2 + 0.14, W / 2 - 0.14, 0x9fdcff);
      tail(v, -L / 2 - 0.01, 12, W);
    }
    v.plane(rrect(-L / 2 + 0.02, -L / 2 + 0.14, 10, 14, 0.04, 2), W / 2 + 0.001, 0xe5302c);
    v.plane(rrect(-0.6, 0.6, 14, 16, 0.05, 1), W / 2 + 0.001, 0xffffff, 0.35);
    for (const s of [-0.48, 0.48]) v.wheel(s, W / 2, 8);
    v.dot(-0.1, 0, 31, 4, 0xffffff, 0.45);
  };
}

function angkot(color: number): Draw {
  return (v) => {
    const L = 2.0;
    const W = 0.8;
    v.shadow(L, W);
    for (const s of [-0.62, 0.62]) v.wheel(s, -W / 2 + 0.06, 8, true);
    v.extrude(rrect(-L / 2, L / 2, 5, 36, 0.3, 11), -W / 2, W / 2, 0xf4f6f8, color);
    v.plane(rrect(-L / 2 + 0.05, L / 2 - 0.05, 14, 18, 0.05, 1.5), W / 2 + 0.001, 0xffffff);
    for (let s = -0.85; s < 0.55; s += 0.36) windowPane(v, s, s + 0.28, 21, 32, W / 2 + 0.002);
    v.extrude(rrect(0.35, 0.8, 36, 40, 0.06, 2), -0.2, 0.2, 0xffffff, 0xe8ecef, 3);
    if (v.frontVisible) {
      v.across(0.95, 20, 0.86, 33, -W / 2 + 0.14, W / 2 - 0.14, 0x9fdcff);
      face(v, L / 2 + 0.01, 11, W);
    } else {
      v.across(-0.99, 20, -0.95, 32, -W / 2 + 0.16, W / 2 - 0.16, 0x9fdcff);
      tail(v, -L / 2 - 0.01, 11, W);
    }
    for (const s of [-0.62, 0.62]) v.wheel(s, W / 2, 8);
  };
}

const bajaj: Draw = (v) => {
  const W = 0.6;
  v.shadow(1.1, W);
  v.wheel(-0.35, -W / 2 + 0.05, 7, true);
  v.wheel(0.42, 0, 7);
  v.extrude(rrect(-0.55, 0.55, 4, 26, 0.3, 11), -W / 2, W / 2, 0xffb36b, 0xff7a2e);
  v.plane(rrect(-0.35, 0.25, 11, 23, 0.1, 4), W / 2 + 0.001, 0x3a2a33);
  windowPane(v, 0.3, 0.5, 13, 23, W / 2 + 0.002);
  v.extrude(rrect(-0.6, 0.45, 25, 31, 0.2, 3), -W / 2 - 0.03, W / 2 + 0.03, 0x4a4652, 0x2d2a3e, 4);
  if (v.frontVisible) face(v, 0.56, 12, W * 0.7);
  else tail(v, -0.56, 12, W * 0.7);
  v.wheel(-0.35, W / 2, 7);
};

function ojek(jacket: number): Draw {
  return (v) => {
    v.shadow(1.0, 0.3);
    v.wheel(-0.36, -0.03, 8.5, true);
    v.extrude(rrect(-0.32, 0.36, 7, 15, 0.14, 4), -0.09, 0.09, 0x4a4652, 0x2d2a3e, 4);
    v.extrude(rrect(0.22, 0.46, 9, 22, 0.08, 4), -0.07, 0.07, 0xf4f6f8, shade(jacket, 0.9), 3);
    v.extrude(rrect(-0.3, 0.05, 15, 19, 0.1, 2), -0.08, 0.08, 0x4a4652, 0x2d2a3e, 3);
    v.dot(0.47, 0, 16, 3, 0xfff6cf);
    rider(v, -0.12, 17, jacket, jacket === 0xff8a3d ? 0xffffff : 0xf2c43d);
    v.wheel(-0.36, 0.06, 8.5);
    v.wheel(0.38, 0.06, 8.5);
  };
}

/**
 * Sepeda ontel: the old Dutch-style bicycles hired out on Taman Fatahillah,
 * painted bright, with a front basket and a rider in a wide noni hat.
 */
function sepeda(frame: number, outfit: number, hat: number): Draw {
  return (v) => {
    v.shadow(0.9, 0.22);
    v.wheel(-0.34, 0, 9);
    // frame: down tube, top tube, seat stay and fork
    v.extrude(rrect(-0.3, 0.3, 9, 12, 0.03, 1.5), -0.02, 0.02, shade(frame, 1.25), frame, 2);
    v.extrude(rrect(-0.12, 0.26, 17, 20, 0.03, 1.5), -0.02, 0.02, shade(frame, 1.25), frame, 2);
    v.extrude(rrect(-0.14, -0.08, 9, 20, 0.02, 1), -0.02, 0.02, shade(frame, 1.25), frame, 2);
    v.extrude(rrect(0.27, 0.32, 9, 25, 0.02, 1), -0.02, 0.02, shade(frame, 1.25), frame, 2);
    // basket on the handlebar, saddle
    v.extrude(rrect(0.3, 0.48, 18, 26, 0.04, 2), -0.08, 0.08, 0xe0b878, 0xb88a4a, 3);
    v.extrude(rrect(0.26, 0.34, 26, 28, 0.02, 1), -0.12, 0.12, 0x4a4652, 0x2d2a3e, 2);
    v.wheel(0.38, 0.01, 9);
    // rider: a chibi body, then a broad-brimmed hat
    rider(v, -0.12, 20, outfit, 0x3a2a33);
    const head = v.P(-0.1, 0, 44);
    const g = v.pen.g;
    g.fillStyle(shade(hat, 0.8), 1);
    g.fillEllipse(head.x, head.y + 1, 30, 9);
    g.fillStyle(hat, 1);
    g.fillEllipse(head.x, head.y, 28, 7);
    g.fillEllipse(head.x, head.y - 4, 13, 8);
    g.fillStyle(0xe5302c, 1);
    g.fillRect(head.x - 6.5, head.y - 3, 13, 2);
  };
}

/** A motorbike parked by the kerb, no rider, slightly turned handlebar. */
function parkedMotor(color: number): Draw {
  return (v) => {
    v.shadow(0.9, 0.3);
    v.wheel(-0.36, -0.03, 8, true);
    v.extrude(rrect(-0.32, 0.36, 7, 15, 0.14, 4), -0.09, 0.09, 0x4a4652, 0x2d2a3e, 4);
    v.extrude(rrect(0.2, 0.46, 9, 21, 0.08, 4), -0.07, 0.07, shade(color, 1.3), color, 3);
    v.extrude(rrect(-0.32, 0.08, 15, 20, 0.12, 2.5), -0.08, 0.08, 0x4a4652, 0x2d2a3e, 3);
    v.extrude(rrect(0.36, 0.44, 21, 26, 0.03, 1), -0.14, 0.14, 0x9aa3ad, 0x6b737d, 2);
    v.dot(0.47, 0, 16, 2.6, 0xfff6cf);
    v.wheel(-0.36, 0.06, 8);
    v.wheel(0.38, 0.06, 8);
  };
}

const becak: Draw = (v) => {
  const W = 0.68;
  v.shadow(1.4, W);
  v.wheel(0.38, -W / 2 + 0.05, 8, true);
  v.wheel(-0.52, 0, 8.5);
  v.extrude(rrect(-0.52, 0.1, 9, 13, 0.05, 2), -0.04, 0.04, 0x9aa3ad, 0x6b737d, 2);
  v.extrude(rrect(0.05, 0.62, 6, 22, 0.16, 6), -W / 2, W / 2, 0xff8a7a, 0xd9312d);
  v.plane(rrect(0.15, 0.52, 9, 19, 0.08, 3), W / 2 + 0.001, 0x2f7fd8);
  v.extrude(rrect(-0.02, 0.7, 30, 40, 0.3, 6), -W / 2 - 0.03, W / 2 + 0.03, 0xffe08a, 0xf2b33d);
  v.plane(rrect(0.0, 0.68, 31, 34, 0.05, 1), W / 2 + 0.04, 0xd9312d);
  v.extrude(rrect(0.02, 0.1, 20, 31, 0.03, 2), W / 2 - 0.05, W / 2 + 0.01, 0x9aa3ad, 0x6b737d, 2);
  rider(v, -0.45, 14, 0x58c46d, 0xf6efe0);
  v.wheel(0.38, W / 2, 8);
};

const andong: Draw = (v) => {
  const W = 0.72;
  v.shadow(2.0, W);
  // horse (chubby, in front)
  const horse = 0x9a6440;
  for (const s of [0.42, 0.78]) v.extrude(rrect(s - 0.05, s + 0.05, 0, 13, 0.04, 3), -0.12, -0.04, shade(horse, 0.9), shade(horse, 0.8), 2);
  v.extrude(rrect(0.32, 0.9, 11, 26, 0.24, 7), -0.17, 0.17, shade(horse, 1.2), horse, 5);
  v.extrude(rrect(0.78, 1.05, 20, 38, 0.12, 6), -0.12, 0.12, shade(horse, 1.2), horse, 4);
  v.plane(rrect(0.74, 0.86, 24, 40, 0.05, 3), 0.13, 0x3a2a33);
  v.dot(0.98, 0.13, 32, 1.6, 0x2d2238);
  v.dot(0.97, 0.13, 33, 0.6, 0xffffff);
  for (const s of [0.42, 0.78]) v.extrude(rrect(s - 0.05, s + 0.05, 0, 13, 0.04, 3), 0.05, 0.13, shade(horse, 0.95), shade(horse, 0.85), 2);
  // cart with a domed canopy
  v.extrude(rrect(-0.95, 0.15, 8, 22, 0.18, 5), -W / 2, W / 2, 0x6fae8a, 0x3c6e57);
  v.plane(rrect(-0.85, 0.05, 11, 19, 0.06, 2), W / 2 + 0.001, 0xe8b04a);
  v.extrude(rrect(-1.0, 0.2, 30, 40, 0.36, 7), -W / 2 - 0.03, W / 2 + 0.03, 0x4a4652, 0x2d2a3e, 5);
  for (const s of [-0.88, 0.06]) v.extrude(rrect(s, s + 0.06, 22, 31, 0.02, 2), W / 2 - 0.05, W / 2, 0x6b4a30, 0x5a3b28, 1);
  v.wheel(-0.45, W / 2 + 0.02, 12);
};

const truck: Draw = (v) => {
  const W = 0.82;
  v.shadow(2.8, W);
  for (const s of [-1.05, -0.45, 0.95]) v.wheel(s, -W / 2 + 0.06, 8, true);
  v.extrude(rrect(-1.4, 0.72, 7, 38, 0.18, 6), -W / 2, W / 2, 0xff8a8a, 0xd9484f);
  for (let s = -1.25; s < 0.65; s += 0.25) v.plane([[s, 10], [s + 0.04, 10], [s + 0.04, 35], [s, 35]], W / 2 + 0.001, 0xb83a40);
  v.extrude(rrect(0.78, 1.42, 5, 32, 0.24, 10), -W / 2, W / 2, 0xffffff, 0xe8ecef);
  windowPane(v, 0.92, 1.25, 19, 28, W / 2 + 0.002);
  if (v.frontVisible) {
    v.across(1.42, 17, 1.34, 29, -W / 2 + 0.14, W / 2 - 0.14, 0x9fdcff);
    face(v, 1.43, 11, W);
  } else {
    tail(v, -1.41, 12, W);
  }
  for (const s of [-1.05, -0.45, 0.95]) v.wheel(s, W / 2, 8);
};

/** TransJakarta single bus: blue body, white roof band, big glazing, high floor (12 m at real size). */
const busTj: Draw = (v) => {
  const L = 4.4;
  const W = 0.9;
  v.shadow(L, W);
  for (const s of [-1.5, 1.4]) v.wheel(s, -W / 2 + 0.06, 9, true);
  v.extrude(rrect(-L / 2, L / 2, 6, 50, 0.3, 10), -W / 2, W / 2, 0xf4f6f8, 0x2f6fd0);
  v.plane(rrect(-L / 2 + 0.05, L / 2 - 0.05, 44, 50, 0.1, 3), W / 2 + 0.001, 0xffffff);
  for (let s = -2.05; s < 1.8; s += 0.42) windowPane(v, s, s + 0.34, 26, 42, W / 2 + 0.002);
  v.plane(rrect(-0.2, 0.3, 8, 40, 0.04, 3), W / 2 + 0.003, 0x244a85);
  v.plane(rrect(-L / 2 + 0.1, -0.4, 14, 18, 0.04, 1.5), W / 2 + 0.003, 0xe5302c);
  if (v.frontVisible) {
    v.across(L / 2 + 0.01, 22, L / 2 - 0.04, 44, -W / 2 + 0.12, W / 2 - 0.12, 0x9fdcff);
    face(v, L / 2 + 0.02, 14, W);
  } else {
    tail(v, -L / 2 - 0.01, 14, W);
  }
  for (const s of [-1.5, 1.4]) v.wheel(s, W / 2, 9);
};

/** A pale-blue taxi with its roof light. */
const taxi: Draw = (v) => {
  car(0x7fc4ec)(v);
  v.extrude(rrect(-0.2, 0.06, 30, 35, 0.05, 2), -0.12, 0.12, 0xffffff, 0x2f5fa8, 3);
};

// --------------------------------------------------------------------- boats

/** Open deck: the strip between the two gunwales, seen from above. */
function deck(v: VPen, len: number, deckH: number, sheer: number, t0: number, t1: number, color: number): void {
  const a: ScreenPt[] = [];
  const b: ScreenPt[] = [];
  const half = len / 2;
  for (let i = 0; i <= 16; i++) {
    const s = -half + (i / 16) * len;
    const h = deckH + sheer * Math.pow(Math.abs(s) / half, 2) - 1;
    const pinch = 1 - Math.pow(Math.abs(s) / half, 3);
    a.push(v.P(s, t0 * pinch, h));
    b.push(v.P(s, t1 * pinch, h));
  }
  v.pen.poly([...a, ...b.reverse()], color);
}

/** Banana-shaped hull profile: low in the middle, rising to bow and stern. */
function hull(len: number, deck: number, sheer: number, keel: number): Pt2[] {
  const out: Pt2[] = [];
  const half = len / 2;
  for (let i = 0; i <= 16; i++) {
    const s = -half + (i / 16) * len;
    const k = Math.pow(Math.abs(s) / half, 2);
    out.push([s, deck + sheer * k]);
  }
  for (let i = 16; i >= 0; i--) {
    const s = -half + (i / 16) * len;
    const k = Math.pow(Math.abs(s) / half, 2.4);
    out.push([s * 0.97, keel * k]);
  }
  return out;
}

type BoatKind = "perahu" | "phinisi" | "cargo" | "pelni" | "tug" | "yacht";

const BOAT_SIZE: Readonly<Record<BoatKind, readonly [number, number, number]>> = {
  perahu: [2.4, 0.6, 40],
  phinisi: [5, 1.3, 140],
  cargo: [9, 2, 100],
  pelni: [11, 2.2, 130],
  tug: [2.2, 0.9, 60],
  yacht: [3.2, 1, 110],
};

function boat(key: string, kind: BoatKind, color: number): AssetSpec {
  const [len, wid, tall] = BOAT_SIZE[kind];
  return bld(key, len, wid, tall, (pen) => {
    const v = new VPen(pen, true, false, len / 2, wid / 2);
    // water ripple
    const c = v.P(0, 0, 0);
    pen.g.fillStyle(0xffffff, 0.3);
    pen.g.fillEllipse(c.x, c.y + 3, len * 34, len * 12 + 10);
    if (kind === "perahu") {
      for (const t of [-wid / 2 - 0.55, wid / 2 + 0.55]) v.extrude(rrect(-0.75, 0.75, 0, 4, 0.2, 2), t - 0.06, t + 0.06, 0xffffff, 0xe8ecef, 2);
      for (const s of [-0.4, 0.4]) v.extrude(rrect(s - 0.04, s + 0.04, 6, 9, 0.02, 1), -wid / 2 - 0.6, wid / 2 + 0.6, 0x8a6240, 0x6b4a30, 6);
      v.extrude(hull(len, 8, 7, 4), -wid / 2, wid / 2, shade(color, 1.35), color, 6);
      deck(v, len * 0.96, 8, 7, -wid / 2 + 0.08, wid / 2 - 0.1, 0x8a6240);
      v.plane(hull(len * 0.9, 7, 6, 5).slice(0, 17).concat(hull(len * 0.9, 5, 6, 3).slice(0, 17).reverse()), wid / 2 + 0.001, 0xffffff);
      v.dot(len / 2 - 0.25, wid / 2, 11, 2.4, 0xffffff);
      v.dot(len / 2 - 0.25, wid / 2, 11, 1.2, 0x2d2238);
    } else if (kind === "phinisi") {
      v.extrude(hull(len, 18, 12, 4), -wid / 2, wid / 2, 0xe0b07a, color, 8);
      deck(v, len * 0.97, 18, 12, -wid / 2 + 0.1, wid / 2 - 0.12, 0xc99a62);
      v.plane(hull(len * 0.94, 15, 10, 12).slice(0, 17).concat(hull(len * 0.94, 12, 10, 9).slice(0, 17).reverse()), wid / 2 + 0.001, 0xf6efe0);
      v.extrude(rrect(-1.6, -0.6, 18, 28, 0.2, 5), -0.4, 0.4, 0xe0b07a, 0x8a5a3c, 4);
      const g = pen.g;
      for (const s of [-0.5, 1.0]) {
        const base = v.P(s, 0, 18);
        g.fillStyle(0x5a3b28, 1);
        g.fillRoundedRect(base.x - 2, base.y - 112, 4, 112, 2);
        g.fillStyle(0xf6efe0, 1);
        g.fillPoints([{ x: base.x + 3, y: base.y - 104 }, { x: base.x + 48, y: base.y - 36 }, { x: base.x + 40, y: base.y - 24 }, { x: base.x + 3, y: base.y - 22 }], true);
        g.fillStyle(0xffffff, 0.6);
        g.fillEllipse(base.x + 16, base.y - 64, 10, 30);
        g.fillStyle(0xe9dcc0, 1);
        g.fillPoints([{ x: base.x - 3, y: base.y - 98 }, { x: base.x - 34, y: base.y - 40 }, { x: base.x - 3, y: base.y - 30 }], true);
      }
      const flag = v.P(1.0, 0, 132);
      g.fillStyle(0xe5302c, 1);
      g.fillRoundedRect(flag.x, flag.y, 14, 5, 1.5);
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(flag.x, flag.y + 5, 14, 5, 1.5);
    } else if (kind === "pelni") {
      // passenger liner: white hull with an orange stripe, stacked decks, yellow funnel
      v.extrude(hull(len, 26, 8, 2), -wid / 2, wid / 2, 0xf4f6f8, 0xffffff, 10);
      v.plane(hull(len * 0.98, 12, 5, 0).slice(0, 17).concat(hull(len * 0.98, 8, 4, 0).slice(0, 17).reverse()), wid / 2 + 0.001, 0xff8a3d);
      deck(v, len * 0.98, 26, 8, -wid / 2 + 0.12, wid / 2 - 0.12, 0xd9dde3);
      for (const [s0, s1, z] of [[-3.6, 2.6, 26], [-3.2, 1.8, 40], [-2.6, 0.8, 54]] as const) {
        v.extrude(rrect(s0, s1, z, z + 14, 0.2, 4), -wid / 2 + 0.25, wid / 2 - 0.25, 0xffffff, 0xf2f4f6, 4);
        for (let s = s0 + 0.2; s < s1 - 0.2; s += 0.35) v.plane(rrect(s, s + 0.2, z + 4, z + 10, 0.04, 2), wid / 2 - 0.249, 0x4f8fe8);
      }
      v.extrude(rrect(-1.6, -0.8, 68, 92, 0.2, 5), -0.3, 0.3, 0xffe08a, 0xf2b33d, 4);
      v.plane(rrect(-1.6, -0.8, 86, 92, 0.1, 2), 0.301, 0x2d2a3e);
    } else if (kind === "tug") {
      v.extrude(hull(len, 12, 5, 3), -wid / 2, wid / 2, 0xff8a8a, color, 6);
      deck(v, len * 0.95, 12, 5, -wid / 2 + 0.08, wid / 2 - 0.08, 0x5b636e);
      v.extrude(rrect(-0.5, 0.4, 12, 30, 0.15, 5), -0.3, 0.3, 0xffffff, 0xf2f4f6, 4);
      windowPane(v, -0.35, 0.25, 20, 27, 0.301);
      v.extrude(rrect(-0.35, -0.1, 30, 42, 0.08, 3), -0.1, 0.1, 0x4a4652, 0x2d2a3e, 3);
      for (const s of [-0.8, 0.8]) v.dot(s, wid / 2 + 0.02, 8, 3.5, 0x2d2a3e);
    } else if (kind === "yacht") {
      v.extrude(hull(len, 14, 6, 3), -wid / 2, wid / 2, 0xffffff, 0xf4f6f8, 6);
      v.plane(hull(len * 0.96, 7, 4, 0).slice(0, 17).concat(hull(len * 0.96, 5, 3, 0).slice(0, 17).reverse()), wid / 2 + 0.001, color);
      deck(v, len * 0.96, 14, 6, -wid / 2 + 0.1, wid / 2 - 0.1, 0xc99a62);
      v.extrude(rrect(-0.7, 0.5, 14, 24, 0.2, 5), -0.3, 0.3, 0xffffff, 0xf2f4f6, 4);
      windowPane(v, -0.6, 0.4, 16, 22, 0.301);
      const base = v.P(0.2, 0, 24);
      const g = pen.g;
      g.fillStyle(0xd9dde3, 1);
      g.fillRect(base.x - 1, base.y - 80, 2, 80);
      g.fillStyle(0xffffff, 1);
      g.fillPoints([{ x: base.x + 2, y: base.y - 76 }, { x: base.x + 30, y: base.y - 6 }, { x: base.x + 2, y: base.y - 6 }], true);
    } else {
      v.extrude(hull(len, 22, 8, 2), -wid / 2, wid / 2, 0x6b737d, color, 10);
      deck(v, len * 0.98, 22, 8, -wid / 2 + 0.12, wid / 2 - 0.12, 0x8a939d);
      v.plane(hull(len * 0.98, 6, 4, 0).slice(0, 17).concat(hull(len * 0.98, 0, 0, 2).slice(0, 17).reverse()), wid / 2 + 0.001, 0xd9484f);
      const cols = [0xd9484f, 0x2f7fd8, 0xf2b33d, 0x37a85a];
      for (let i = 0; i < 5; i++) {
        const s0 = -1.6 + i * 1.15;
        for (const [t, k] of [[-0.45, 0], [0.45, 1]] as const) {
          v.extrude(rrect(s0, s0 + 1.0, 22, 36, 0.12, 4), t - 0.4, t + 0.4, shade(cols[(i + k) % 4] ?? 0xd9484f, 1.25), cols[(i + k) % 4] ?? 0xd9484f, 3);
        }
      }
      v.extrude(rrect(-4.0, -2.6, 22, 64, 0.3, 8), -0.7, 0.7, 0xffffff, 0xe8ecef, 6);
      for (let s = -3.85; s < -2.8; s += 0.32) windowPane(v, s, s + 0.22, 48, 56, 0.701);
      v.extrude(rrect(-3.5, -3.2, 64, 80, 0.1, 3), -0.15, 0.15, 0xff8a8a, 0xd9484f, 3);
    }
  }, 1.3);
}

// ----------------------------------------------------------------- exports

export const CAR_COUNT = PAL.carColors.length;

export const VEHICLE_ASSETS: readonly AssetSpec[] = [
  ...PAL.carColors.flatMap((c, i) => vehicle(`car_${i}`, car(c))),
  ...[0x2f7fd8, 0x37a85a, 0xe5302c].flatMap((c, i) => vehicle(`angkot_${i}`, angkot(c))),
  ...vehicle("bajaj", bajaj),
  ...[0x2f7fd8, 0xff8a3d, 0x37a85a].flatMap((c, i) => vehicle(`ojek_${i}`, ojek(c))),
  ...vehicle("bus_tj", busTj, [320, 220, 160, 140]),
  ...vehicle("taxi", taxi),
  ...[0xe5302c, 0x2d2a3e, 0x4f8fe8].flatMap((c, i) => vehicle(`motor_${i}`, parkedMotor(c))),
  ...vehicle("becak", becak),
  ...vehicle("andong", andong),
  ...vehicle("sepeda_0", sepeda(0xe5302c, 0xffffff, 0xf2e2b0)),
  ...vehicle("sepeda_1", sepeda(0x4f8fe8, 0xf07fb0, 0xffffff)),
  ...vehicle("sepeda_2", sepeda(0xf2c43d, 0x58c46d, 0xf6d38a)),
  ...vehicle("sepeda_3", sepeda(0x58c46d, 0xf2c43d, 0xffe0ec)),
  ...vehicle("truck", truck),
  boat("ship_cargo", "cargo", 0x2d2a3e),
  boat("ship_phinisi", "phinisi", 0x8a5a3c),
  boat("perahu_a", "perahu", 0x2f7fd8),
  boat("perahu_b", "perahu", 0xe5302c),
  boat("ship_pelni", "pelni", 0xffffff),
  boat("kapal_tunda", "tug", 0xd9484f),
  boat("yacht_a", "yacht", 0x2f7fd8),
  boat("yacht_b", "yacht", 0x2d2a3e),
];

/** Texture key for a vehicle kind heading along an axis in a direction. */
export function vehicleKey(kind: string, axis: "x" | "y", i: number, dir: 1 | -1 = 1): string {
  const base = kind === "car" ? `car_${i % CAR_COUNT}` : kind;
  return `${base}_${axis}${dir < 0 ? "_r" : ""}`;
}
