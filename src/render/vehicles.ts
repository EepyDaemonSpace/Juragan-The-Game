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
import { drawRider, type RiderLook } from "./people";
import { critterBackOps, critterOps } from "./critters";
import { INK, Sheet, capsule, circle, clip, drawOps, ellipse, path, transform, type Poly, type Pt } from "./vec";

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
    this.gloss(pts, t1, side);
  }

  /** Soft top highlight and warm bottom bounce band on a near face (toy-plastic sheen). */
  gloss(pts: readonly Pt2[], t: number, side: number): void {
    let h0 = Infinity;
    let h1 = -Infinity;
    for (const [, h] of pts) {
      h0 = Math.min(h0, h);
      h1 = Math.max(h1, h);
    }
    const hh = h1 - h0;
    if (hh < 8) return;
    const poly: Poly = pts.map(([s, h]) => ({ x: s, y: h }));
    const band = (y0: number, y1: number): Poly => clip(poly, [{ x: -99, y: y0 }, { x: 99, y: y0 }, { x: 99, y: y1 }, { x: -99, y: y1 }]);
    const proj = (p: Poly): ScreenPt[] => p.map((q) => this.P(q.x, t + 0.0004, q.y));
    const hi = band(h1 - hh * 0.2, h1 + 1);
    if (hi.length > 2) this.pen.poly(proj(hi), mix(side, 0xffffff, 0.4), 0.5);
    const lo = band(h0 - 1, h0 + hh * 0.14);
    if (lo.length > 2) this.pen.poly(proj(lo), mix(side, 0xfff0d8, 0.38), 0.45);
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
    this.disc(s - (r * 0.12) / TILE_PX, r * 1.12, t + 0.0005, r * 0.82, 0x474560, 0.55);
    this.disc(s, r, t + 0.001, r * 0.6, 0xe6e9ee);
    this.disc(s, r, t + 0.0015, r * 0.5, 0xc9ced6);
    this.disc(s, r, t + 0.002, r * 0.26, 0x8d97a3);
    this.disc(s, r, t + 0.0025, r * 0.1, 0x4a5260);
    this.disc(s - (r * 0.2) / TILE_PX, r * 1.22, t + 0.003, r * 0.17, 0xffffff, 0.9);
    this.disc(s - (r * 0.55) / TILE_PX, r * 1.62, t + 0.0035, r * 0.12, 0xffffff, 0.6);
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
  const w = s1 - s0;
  v.plane(rrect(s0 - 0.015, s1 + 0.015, h0 - 0.8, h1 + 0.8, 0.08, 3.4), t - 0.0005, 0x3a5a8a);
  v.plane(rrect(s0, s1, h0, h1, 0.07, 3), t, 0x7fc8f8);
  v.plane(rrect(s0, s1, h0 + (h1 - h0) * 0.55, h1, 0.06, 2.5), t + 0.001, 0xbfe8ff);
  v.plane([[s0 + w * 0.2, h0 + 1.5], [s0 + w * 0.34, h0 + 1.5], [s0 + w * 0.56, h1 - 1.5], [s0 + w * 0.42, h1 - 1.5]], t + 0.002, 0xffffff, 0.75);
  v.plane([[s0 + w * 0.42, h0 + 1.5], [s0 + w * 0.48, h0 + 1.5], [s0 + w * 0.66, h1 - 1.5], [s0 + w * 0.6, h1 - 1.5]], t + 0.0025, 0xffffff, 0.55);
}

/** Round "eye" headlights on the front face plus a little bumper smile. */
function face(v: VPen, s: number, h: number, w: number): void {
  const bar = v.P(s, 0, h - 5);
  v.pen.g.fillStyle(0xe9edf2, 1);
  v.pen.g.fillRoundedRect(bar.x - w * 14, bar.y - 1.6, w * 28, 3.2, 1.6);
  v.pen.g.fillStyle(0xffffff, 0.9);
  v.pen.g.fillRoundedRect(bar.x - w * 11, bar.y - 1.2, w * 12, 1, 0.5);
  for (const t of [-w * 0.3, w * 0.3]) {
    v.dot(s, t, h, 4.3, 0xb89a4a);
    v.dot(s, t, h, 3.7, 0xfff6cf);
    v.dot(s, t, h + 0.4, 2.1, 0xffd86b);
    v.dot(s, t - 0.04, h + 1.6, 1.1, 0xffffff);
    v.dot(s, t + 0.03, h - 1.1, 0.55, 0xffffff, 0.85);
  }
  const a = v.P(s, -w * 0.14, h - 7.4);
  const b = v.P(s, w * 0.14, h - 7.4);
  v.pen.g.lineStyle(1.4, 0x3a2a33, 0.8);
  v.pen.g.lineBetween(a.x, a.y, b.x, b.y);
}

/** Red tail lights on the back face. */
function tail(v: VPen, s: number, h: number, w: number): void {
  for (const t of [-w * 0.32, w * 0.32]) {
    v.dot(s, t, h, 3.6, 0x8a1f24);
    v.dot(s, t, h, 3, 0xe5302c);
    v.dot(s, t - 0.03, h + 1.2, 1.1, 0xffc4c4);
  }
}

/** Riders are the chibi-anime people, shrunk to the vehicle's drawn size. */
const RIDER_SCALE = 0.55;

/**
 * A chibi rider whose hip sits on the seat at (s, h). The figure faces the
 * way the vehicle travels on screen and is seen from behind when the vehicle
 * drives away from the camera.
 */
function rider(v: VPen, s: number, h: number, look: RiderLook): void {
  const p = v.P(s, 0, h);
  const q = v.P(s + 0.1, 0, h);
  drawRider(v.pen.g, p.x, p.y, RIDER_SCALE, q.x >= p.x ? 1 : -1, q.y < p.y, look);
}

// ------------------------------------------------------------------ vehicles

type Draw = (v: VPen) => void;

/** Four facings: along gx/gy, forward/reversed. */
function vehicle(key: string, draw: Draw, size: readonly [number, number, number, number] = [140, 120, 70, 78], extra: Partial<AssetSpec> = {}): AssetSpec[] {
  const out: AssetSpec[] = [];
  for (const axis of ["x", "y"] as const) {
    for (const rev of [false, true]) {
      out.push({
        ...prop(`${key}_${axis}${rev ? "_r" : ""}`, size[0], size[1], size[2], size[3], (pen) => {
          draw(new VPen(pen, axis === "x", rev));
        }),
        ...extra,
      });
    }
  }
  return out;
}

/**
 * Bikes and their riders: a tight canvas (they're small) baked at the closest
 * camera zoom's density, with the sticker outline drawn by the parts
 * themselves instead of the bake step.
 */
const BIKE: readonly [number, number, number, number] = [92, 96, 46, 70];
const bike = (key: string, draw: Draw) => vehicle(key, draw, BIKE, { outline: false, density: 2.2 });

function car(color: number): Draw {
  return (v) => {
    const L = 1.6;
    const W = 0.78;
    v.shadow(L, W);
    for (const s of [-0.48, 0.48]) v.wheel(s, -W / 2 + 0.06, 9, true);
    const top = shade(color, 1.28);
    v.extrude(rrect(-L / 2, L / 2, 5, 19, 0.3, 7), -W / 2, W / 2, top, color);
    v.extrude(rrect(-0.5, 0.32, 16, 31, 0.26, 7.5), -W / 2 + 0.08, W / 2 - 0.08, top, color === 0xffffff ? 0xf2f4f7 : shade(color, 1.05));
    windowPane(v, -0.42, -0.08, 19, 28, W / 2 - 0.079);
    windowPane(v, -0.04, 0.24, 19, 28, W / 2 - 0.079);
    if (v.frontVisible) {
      v.across(0.3, 17, 0.18, 28, -W / 2 + 0.14, W / 2 - 0.14, 0x9fdcff);
      v.across(0.27, 19, 0.22, 25, -W / 2 + 0.2, 0, 0xffffff, 0.6);
      face(v, L / 2 + 0.01, 12, W);
    } else {
      v.across(-0.5, 19, -0.42, 29, -W / 2 + 0.14, W / 2 - 0.14, 0x9fdcff);
      tail(v, -L / 2 - 0.01, 12, W);
    }
    v.plane(rrect(-L / 2 + 0.02, -L / 2 + 0.14, 10, 14, 0.04, 2), W / 2 + 0.001, 0xe5302c);
    v.plane(rrect(-0.6, 0.6, 14, 16, 0.05, 1), W / 2 + 0.001, 0xffffff, 0.35);
    // door seam, handle, wing mirror
    v.plane([[-0.05, 7], [-0.035, 7], [-0.035, 18], [-0.05, 18]], W / 2 + 0.0015, shade(color, 0.7), 0.7);
    v.plane(rrect(0.04, 0.16, 15.2, 16.6, 0.03, 0.6), W / 2 + 0.002, 0xe9edf2);
    v.dot(0.3, W / 2 + 0.02, 19.5, 2, shade(color, 0.85));
    v.dot(0.3, W / 2 + 0.02, 20, 1, 0xffffff, 0.6);
    for (const s of [-0.48, 0.48]) v.wheel(s, W / 2, 9);
    v.dot(-0.1, 0, 32, 4, 0xffffff, 0.45);
  };
}

function angkot(color: number): Draw {
  return (v) => {
    const L = 2.0;
    const W = 0.8;
    v.shadow(L, W);
    for (const s of [-0.62, 0.62]) v.wheel(s, -W / 2 + 0.06, 9, true);
    v.extrude(rrect(-L / 2, L / 2, 5, 36, 0.34, 11), -W / 2, W / 2, 0xf4f6f8, color);
    v.plane(rrect(-L / 2 + 0.05, L / 2 - 0.05, 14, 18, 0.05, 1.5), W / 2 + 0.001, 0xffffff);
    for (let s = -0.85; s < 0.55; s += 0.36) windowPane(v, s, s + 0.28, 21, 32, W / 2 + 0.002);
    for (const s of [-0.9, 0.9]) v.dot(s, W / 2 + 0.01, 9.5, 1.4, 0xffffff, 0.7);
    v.plane(rrect(-0.2, 0.28, 9, 12.4, 0.05, 1.5), W / 2 + 0.0012, 0xf4c445);
    v.extrude(rrect(0.35, 0.8, 36, 40, 0.06, 2), -0.2, 0.2, 0xffffff, 0xe8ecef, 3);
    if (v.frontVisible) {
      v.across(0.95, 20, 0.86, 33, -W / 2 + 0.14, W / 2 - 0.14, 0x9fdcff);
      face(v, L / 2 + 0.01, 11, W);
    } else {
      v.across(-0.99, 20, -0.95, 32, -W / 2 + 0.16, W / 2 - 0.16, 0x9fdcff);
      tail(v, -L / 2 - 0.01, 11, W);
    }
    for (const s of [-0.62, 0.62]) v.wheel(s, W / 2, 9);
  };
}

const bajaj: Draw = (v) => {
  const W = 0.6;
  v.shadow(1.1, W);
  v.wheel(-0.35, -W / 2 + 0.05, 8, true);
  v.wheel(0.42, 0, 8);
  v.extrude(rrect(-0.55, 0.55, 4, 26, 0.3, 11), -W / 2, W / 2, 0xffb36b, 0xff7a2e);
  v.plane(rrect(-0.35, 0.25, 11, 23, 0.1, 4), W / 2 + 0.001, 0x3a2a33);
  windowPane(v, 0.3, 0.5, 13, 23, W / 2 + 0.002);
  v.extrude(rrect(-0.6, 0.45, 25, 31, 0.2, 3), -W / 2 - 0.03, W / 2 + 0.03, 0x4a4652, 0x2d2a3e, 4);
  if (v.frontVisible) face(v, 0.56, 12, W * 0.7);
  else tail(v, -0.56, 12, W * 0.7);
  v.plane(rrect(-0.5, 0.5, 18, 20, 0.04, 1), W / 2 + 0.001, 0xffe2b8, 0.7);
  v.wheel(-0.35, W / 2, 8);
};

/**
 * Bikes are drawn the character way: smooth side-profile stickers (vec.ts)
 * authored in (u px along travel, y px down from the ground), projected onto a
 * vertical plane across the vehicle (t) so they sit in the isometric street.
 * A darker copy on the far plane gives the body its thickness.
 */
function profile(v: VPen, sheet: Sheet, t: number): void {
  drawOps(v.pen.g, transform(sheet.ops(), (p) => v.P(p.x / TILE_PX, t, -p.y)));
}

/** Screen-space sticker (handlebars, mirrors): points already projected. */
function screenSheet(v: VPen, build: (s: Sheet, P: (u: number, t: number, h: number) => ScreenPt) => void): void {
  const s = new Sheet(1.3, 0.7);
  build(s, (u, t, h) => v.P(u / TILE_PX, t, h));
  drawOps(v.pen.g, s.ops());
}

function tyre(s: Sheet, u: number, r: number): void {
  s.group();
  s.part(circle(u, -r, r), 0x2d2a3e, 0);
  s.detail(ellipse(u - r * 0.3, -r * 1.55, r * 0.5, r * 0.14, -0.5), 0x5a5878, 0.8);
  s.detail(circle(u, -r, r * 0.62), 0xe6e9ee);
  s.detail(circle(u + r * 0.08, -r + r * 0.08, r * 0.46), 0xc9ced6);
  s.detail(circle(u, -r, r * 0.24), 0x7b8591);
  s.detail(circle(u, -r, r * 0.09), 0x3a3a48);
  s.detail(ellipse(u - r * 0.34, -r * 1.34, r * 0.2, r * 0.11, -0.7), 0xffffff, 0.85);
  s.detail(circle(u + r * 0.3, -r * 0.62, r * 0.07), 0xffffff, 0.6);
}

const SCOOTER_COWL = "M-22 -15C-22 -20 -18 -21 -12 -20.5L-2 -19.5C-1 -16 -3 -8.6 -9 -7.6C-15 -6.6 -22 -9 -22 -15Z";
const SCOOTER_SHIELD = "M4.6 -10.6C9 -10.6 11.2 -17 12.6 -26C13.2 -30 12.6 -32.2 10.6 -32.2C8.8 -32.2 8 -30.8 7.4 -28C6.4 -22 5 -15.4 3.4 -11.6Z";

/**
 * Chibi matic scooter (the everyday Indonesian motor): bubble rear cowl,
 * step-through floorboard, a tall leg shield, round headlight and big toy
 * wheels. `ride` puts a chibi rider on it.
 */
function scooter(color: number, ride: RiderLook | null): Draw {
  return (v) => {
    const dark = 0x3d3a48;
    v.shadow(1.0, 0.3);
    // far side: tyres, then the body's darker far face (its thickness)
    const far = new Sheet();
    tyre(far, -13, 8);
    tyre(far, 15, 8);
    profile(v, far, -0.06);
    const back = new Sheet();
    back.part(path(SCOOTER_COWL), shade(color, 0.62), 0);
    back.part(path(SCOOTER_SHIELD), shade(color, 0.62), 0);
    profile(v, back, -0.05);
    // near side
    const s = new Sheet();
    s.group().part(capsule(-4, -10, 8, -10, 2.3, 2.3), dark, 0.2);
    s.group().part(path(SCOOTER_COWL), color, 0.26);
    s.detail(path("M-20.4 -15.6C-15 -17.6 -8 -17.6 -3 -16.6L-3.4 -15C-8 -15.8 -15 -15.8 -20 -14Z", 6), 0xffffff, 0.8);
    s.detail(ellipse(-21.2, -15.2, 1.5, 2.2), 0xe5302c);
    s.detail(circle(-21.6, -16, 0.6), 0xffb3b3);
    s.detail(circle(-12, -12.6, 2.6), 0xffffff, 0.85);
    s.detail(circle(-12, -12.6, 1.3), shade(color, 0.85));
    s.detail(ellipse(-15, -18.6, 3.4, 1, -0.1), 0xffffff, 0.45);
    s.group().part(path(SCOOTER_SHIELD), color, 0.26);
    s.group().part(path("M9.6 -13.6C11.6 -18.6 19 -19 21.6 -14L20.4 -12.8C18 -16.4 13 -16.4 11 -12.4Z", 8), color, 0.15);
    s.group().part(path("M-20 -21.6C-20 -24.4 -15 -25.6 -8 -25.2C-2 -24.8 2.2 -24.2 2.2 -22.6C2.2 -21.2 -2 -20.8 -8 -21C-14 -21.2 -20 -20.4 -20 -21.6Z", 8), 0x4a3a44, 0.2);
    s.detail(ellipse(-10, -24.2, 4.6, 0.8), 0xffffff, 0.3);
    s.group().part(ellipse(11.6, -31.4, 4.6, 3.2), color, 0.22);
    s.detail(circle(15.2, -31.2, 2.9), 0xb89a4a);
    s.detail(circle(15.2, -31.2, 2.4), 0xfff6cf);
    s.detail(circle(15.4, -31, 1.2), 0xffd86b);
    s.detail(circle(14.4, -32.2, 0.8), 0xffffff);
    s.detail(circle(16.2, -30, 0.4), 0xffffff, 0.85);
    s.group().part(capsule(-20, -7.2, -9, -8.4, 1.7, 1.4), 0xdfe4ea, 0.3);
    profile(v, s, 0.1);

    const bars = () =>
      screenSheet(v, (b, P) => {
        const l = P(10.5, -0.19, 33.5);
        const r = P(10.5, 0.19, 33.5);
        b.part(capsule(l.x, l.y, r.x, r.y, 1.3, 1.3), 0x6b6878, 0);
        for (const t of [-0.15, 0.15]) {
          const a = P(10.5, t, 33.5);
          const m = P(11, t * 1.12, 40);
          b.line([a, m], 0.9, dark);
          b.part(ellipse(m.x, m.y, 2.1, 1.7), 0x9fdcff, 0.2);
        }
      });
    if (!v.frontVisible) bars();
    if (ride) rider(v, -0.07, 22, ride);
    if (v.frontVisible) bars();

    const near = new Sheet();
    tyre(near, -13, 8);
    tyre(near, 15, 8);
    profile(v, near, 0.13);
  };
}

/** Ojek: scooter plus rider in a ride-hail style jacket and helmet (no logos). */
function ojek(bike: number, jacket: number, helmet: number, seed: number): Draw {
  return scooter(bike, { jacket, headwear: "helmet", hat: helmet, seed });
}

/** A motorbike parked by the kerb, no rider. */
function parkedMotor(color: number): Draw {
  return scooter(color, null);
}

/** A tube with its own ink edge (bicycle frames, handlebars). */
function tube(s: Sheet, pts: readonly Pt[], w: number, color: number): void {
  s.line(pts, w + 1.4, INK);
  s.line(pts, w, color);
}

/**
 * Sepeda ontel: the old Dutch-style bicycles hired out on Taman Fatahillah,
 * painted bright, with a wicker basket and a rider in a wide noni hat.
 */
function sepeda(frame: number, outfit: number, hat: number, seed: number): Draw {
  return (v) => {
    v.shadow(0.9, 0.22);
    const s = new Sheet();
    s.group();
    for (const u of [-12.5, 14]) {
      const ring = circle(u, -9, 8.4);
      tube(s, [...ring, ring[0] as Pt], 1.6, 0x2d2a3e);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI;
        s.line([{ x: u + Math.cos(a) * 7.6, y: -9 + Math.sin(a) * 7.6 }, { x: u - Math.cos(a) * 7.6, y: -9 - Math.sin(a) * 7.6 }], 0.4, 0xb7bec8);
      }
      s.detail(circle(u, -9, 1.8), 0x7b8591);
      s.detail(circle(u, -9, 0.7), 0xe9edf2);
      s.detail(ellipse(u - 4.6, -14.6, 2.2, 0.8, -0.8), 0xffffff, 0.7);
    }
    const hi = shade(frame, 1.2);
    tube(s, [{ x: -12.5, y: -9 }, { x: 0, y: -9 }, { x: -3, y: -24 }, { x: -12.5, y: -9 }], 1.8, frame);
    tube(s, [{ x: 0, y: -9 }, { x: 10.5, y: -25 }, { x: -3, y: -22.4 }], 1.8, frame);
    tube(s, [{ x: 10.5, y: -27 }, { x: 14, y: -9 }], 1.8, frame);
    s.line([{ x: -2, y: -23 }, { x: 9.5, y: -25 }], 0.6, hi, 0.8);
    s.detail(circle(0, -9, 2.6), 0x6b6878);
    s.detail(circle(8.6, -29.6, 1.6), 0xf2c43d);
    s.detail(circle(8.2, -30, 0.5), 0xffffff);
    s.group().part(path("M-8 -26.2C-8 -28.4 -4.4 -28.8 -1 -28.4C1.2 -28.1 2 -27.4 2 -26.6C2 -25.6 -1 -25.2 -4 -25.2C-6.6 -25.2 -8 -25.4 -8 -26.2Z", 8), 0x4a3a44, 0.2);
    profile(v, s, 0);
    const seat = -0.084;
    const bars = () =>
      screenSheet(v, (b, P) => {
        const pts = [P(10.5, -0.16, 33), P(9.6, -0.1, 31.6), P(10.5, 0, 30.4), P(9.6, 0.1, 31.6), P(10.5, 0.16, 33)];
        b.line(pts, 3.2, INK);
        b.line(pts, 1.8, 0x6b6878);
        // wicker basket on the front
        const c = P(17.5, 0, 24);
        b.part(path(`M${c.x - 5.5} ${c.y - 4}H${c.x + 5.5}L${c.x + 4.6} ${c.y + 4}Q${c.x} ${c.y + 5.6} ${c.x - 4.6} ${c.y + 4}Z`, 6), 0xe8c48a, 0.25);
        for (const dy of [-1.4, 1.4]) b.line([{ x: c.x - 4.6, y: c.y + dy }, { x: c.x + 4.6, y: c.y + dy }], 0.6, 0xb88a4a);
        for (const [dx, col] of [[-2.6, 0xff7fa8], [0, 0xffe066], [2.6, 0xff7fa8]] as const) {
          b.detail(circle(c.x + dx, c.y - 4.6, 1.5), col);
          b.detail(circle(c.x + dx, c.y - 4.6, 0.6), 0xfff6cf);
        }
      });
    if (!v.frontVisible) bars();
    rider(v, seat, 27, { jacket: outfit, headwear: "noni", hat, seed });
    if (v.frontVisible) bars();
  };
}

/**
 * A sticker slab: a side profile (u px along travel, y px down) swept across
 * the vehicle from t0 (far) to t1 (near). The swept body gets one ink contour
 * and a flat top tone; the near face gets its own thin line, a clean cel
 * shadow and any flat details (panels, trims) painted on it.
 */
function slab(v: VPen, profile: Poly, t0: number, t1: number, color: number, top: number, details: readonly (readonly [Poly, number, number?])[] = []): void {
  const proj = (p: Poly, t: number): Poly => p.map((q) => v.P(q.x / TILE_PX, t, -q.y));
  const n = Math.max(2, Math.ceil((Math.abs(t1 - t0) * TILE_PX) / 1.4));
  const s = new Sheet();
  s.group();
  for (let k = 0; k < n; k++) s.part(proj(profile, t0 + ((t1 - t0) * k) / n), top, 0);
  s.group();
  s.part(proj(profile, t1), color, 0.24);
  for (const [p, c, a] of details) s.detail(proj(p, t1), c, a ?? 1);
  drawOps(v.pen.g, s.ops());
}

/** Spoked wheel seen from the side: tyre ring, spokes, hub. */
function spokedWheel(s: Sheet, u: number, r: number, tyreColor = 0x2d2a3e, spokeColor = 0xb7bec8): void {
  const ring = circle(u, -r, r - 0.8);
  tube(s, [...ring, ring[0] as Pt], 1.8, tyreColor);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI;
    s.line([{ x: u + Math.cos(a) * (r - 1.4), y: -r + Math.sin(a) * (r - 1.4) }, { x: u - Math.cos(a) * (r - 1.4), y: -r - Math.sin(a) * (r - 1.4) }], 0.5, spokeColor);
  }
  s.detail(circle(u, -r, r * 0.18 + 0.8), 0x7b8591);
  s.detail(circle(u - 0.3, -r - 0.3, 0.7), 0xffffff, 0.85);
  s.detail(ellipse(u - r * 0.5, -r * 1.55, r * 0.22, r * 0.09, -0.7), 0xffffff, 0.7);
}

const BECAK_BOX = path("M0.5 -9H21.5C23.4 -9 24.4 -10 24.2 -12L23.6 -19C23.4 -20.6 22.4 -21.4 20.8 -21.4H7V-27.6C7 -29.4 6 -30.4 4.2 -30.4H2.6C1.2 -30.4 0.5 -29.4 0.5 -27.8Z");
const BECAK_HOOD = path("M0.4 -29C0.4 -38.6 6.4 -45 14.6 -45C20.6 -45 25.4 -42 26.2 -37L23.6 -36.4C21.6 -40 18 -41.6 14 -41.6C8.6 -41.6 4.4 -37 4.4 -29Z");

/**
 * Becak: a painted passenger cart with a folding hood in front, pedalled by
 * a chibi driver on the bicycle half behind.
 */
const becak: Draw = (v) => {
  const W = 0.68;
  v.shadow(1.4, W);
  const farWheel = new Sheet();
  tyre(farWheel, 14, 8);
  profile(v, farWheel, -W / 2 + 0.02);
  const driver = () => {
    const s = new Sheet();
    spokedWheel(s, -17, 8.5);
    tube(s, [{ x: -17, y: -8.5 }, { x: -15, y: -26 }], 1.8, 0x6b737d);
    tube(s, [{ x: -17, y: -8.5 }, { x: 1, y: -10.5 }], 1.8, 0x6b737d);
    tube(s, [{ x: -15.6, y: -18 }, { x: 1, y: -18 }], 1.6, 0x6b737d);
    s.group().part(path("M-19.6 -26.4C-19.6 -28.4 -16.4 -28.8 -13.4 -28.4C-11.4 -28.2 -10.8 -27.4 -10.8 -26.8C-10.8 -25.8 -13.4 -25.4 -16 -25.4C-18.4 -25.4 -19.6 -25.6 -19.6 -26.4Z", 8), 0x4a3a44, 0.2);
    profile(v, s, 0);
    rider(v, -15 / TILE_PX, 27, { jacket: 0x58c46d, headwear: "cap", hat: 0xf6efe0, seed: 5 });
  };
  if (v.frontVisible) driver();
  slab(v, BECAK_BOX, -W / 2, W / 2, 0xe8524a, 0xf47a68, [
    [path("M9 -11.4H21.4C22.2 -11.4 22.6 -12 22.5 -12.8L22 -18C21.9 -18.8 21.4 -19.2 20.6 -19.2H9C8.2 -19.2 7.8 -18.8 7.8 -18V-12.6C7.8 -11.8 8.2 -11.4 9 -11.4Z"), 0x3f7fd8],
    [circle(12, -15.3, 1.6), 0xfdf6ea],
    [circle(16, -15.3, 1.6), 0xf4c445],
    [circle(20, -15.3, 1.6), 0xfdf6ea],
    [path("M1.6 -12H6V-10.6H1.6Z"), 0xf4c445],
    [circle(23, -11.5, 1.2), 0xfff6cf],
    [path("M9 -20.4H21.2V-19.7H9Z"), 0xffb3a8, 0.8],
  ]);
  slab(v, BECAK_HOOD, -W / 2 - 0.03, W / 2 + 0.03, 0xf4c445, 0xffd96e, [
    [path("M1.4 -30.6C1.6 -38.4 7 -43.6 14.4 -43.8L14.4 -42.6C7.6 -42.4 2.8 -37.8 2.6 -30.6Z", 8), 0xe8524a],
    [ellipse(14, -41, 5, 0.9, -0.15), 0xffffff, 0.45],
    [circle(5.4, -32, 1.1), 0xe8524a],
    [circle(10.4, -32, 1.1), 0xe8524a],
  ]);
  if (!v.frontVisible) driver();
  const nearWheel = new Sheet();
  tyre(nearWheel, 14, 8);
  profile(v, nearWheel, W / 2 + 0.03);
};

const ANDONG_BOX = path("M-30 -12C-30 -10.8 -29 -10 -27.6 -10H1C2.6 -10 3.4 -11 3.4 -12.6V-24H-30Z");
const ANDONG_ROOF = path("M-33 -32C-33 -38 -26 -41.6 -14 -41.6C-2 -41.6 5 -38 5 -32C5 -31 4.4 -30.6 3.6 -30.6H-31.6C-32.4 -30.6 -33 -31 -33 -32Z");

/** Andong: the chibi horse (critters.ts) pulling a green cart with a dark domed roof. */
const andong: Draw = (v) => {
  const W = 0.72;
  v.shadow(2.0, W);
  const wheel = (t: number) => {
    const s = new Sheet();
    spokedWheel(s, -14, 12, 0x5a3b28, 0xd9b27a);
    profile(v, s, t);
  };
  const posts = (t: number) => {
    const s = new Sheet();
    for (const u of [-28.6, 1.6]) tube(s, [{ x: u, y: -23 }, { x: u, y: -31 }], 1.6, 0x6b4a30);
    profile(v, s, t);
  };
  const horse = () => {
    const p = v.P(24 / TILE_PX, 0, 0);
    const q = v.P(25 / TILE_PX, 0, 0);
    const dir = q.x >= p.x ? 1 : -1;
    const shafts = new Sheet();
    for (const t of [-0.2, 0.2]) {
      const a = v.P(3 / TILE_PX, t, 14);
      const b = v.P(17 / TILE_PX, t, 17);
      tube(shafts, [a, b], 1.4, 0x6b4a30);
    }
    drawOps(v.pen.g, shafts.ops());
    // pulling away from the camera we see the horse's rump, toward it its side
    const ops = v.frontVisible ? critterOps("kuda", 0, false) : critterBackOps("kuda", 0, false);
    drawOps(v.pen.g, transform(ops, (o) => ({ x: p.x + o.x * 0.6 * dir, y: p.y + o.y * 0.6 })));
  };
  wheel(-W / 2 - 0.02);
  if (!v.frontVisible) horse();
  posts(-W / 2 + 0.05);
  slab(v, ANDONG_BOX, -W / 2, W / 2, 0x5e9e7a, 0x7ab896, [
    [path("M-27 -13H0V-11.8H-27Z"), 0xe8b04a],
    [path("M-24 -15.6H-4C-3.2 -15.6 -2.8 -16 -2.8 -16.8V-20.4C-2.8 -21.2 -3.2 -21.6 -4 -21.6H-24C-24.8 -21.6 -25.2 -21.2 -25.2 -20.4V-16.8C-25.2 -16 -24.8 -15.6 -24 -15.6Z"), 0x3f6e57],
  ]);
  posts(W / 2 - 0.05);
  slab(v, ANDONG_ROOF, -W / 2 - 0.04, W / 2 + 0.04, 0x4a4652, 0x5e5a68, [
    [path("M-31 -32.4H3V-31.2H-31Z"), 0xe8b04a],
    [ellipse(-14, -39.6, 12, 1.1, 0), 0xffffff, 0.35],
    [circle(-26, -35, 1.3), 0xe8b04a],
    [circle(-14, -36.4, 1.3), 0xe8b04a],
    [circle(-2, -35, 1.3), 0xe8b04a],
  ]);
  if (v.frontVisible) horse();
  wheel(W / 2 + 0.03);
};

const truck: Draw = (v) => {
  const W = 0.82;
  v.shadow(2.8, W);
  for (const s of [-1.05, -0.45, 0.95]) v.wheel(s, -W / 2 + 0.06, 9, true);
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
  for (const s of [-1.05, -0.45, 0.95]) v.wheel(s, W / 2, 9);
};

/** TransJakarta single bus: blue body, white roof band, big glazing, high floor (12 m at real size). */
const busTj: Draw = (v) => {
  const L = 4.4;
  const W = 0.9;
  v.shadow(L, W);
  for (const s of [-1.5, 1.4]) v.wheel(s, -W / 2 + 0.06, 10, true);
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
  for (const s of [-1.5, 1.4]) v.wheel(s, W / 2, 10);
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
  ...bike("ojek_0", ojek(0xfdf6ea, 0x3f8fe8, 0xfdf6ea, 3)),
  ...bike("ojek_1", ojek(0xe8524a, 0xff8a3d, 0x3d3d4d, 6)),
  ...bike("ojek_2", ojek(0x3d4150, 0x3fae5c, 0x3fae5c, 9)),
  ...vehicle("bus_tj", busTj, [320, 220, 160, 140]),
  ...vehicle("taxi", taxi),
  ...[0xe5302c, 0x2d2a3e, 0x4f8fe8].flatMap((c, i) => bike(`motor_${i}`, parkedMotor(c))),
  ...vehicle("becak", becak, undefined, { density: 2, outline: false }),
  ...vehicle("andong", andong, [150, 120, 75, 78], { density: 1.6, outline: false }),
  ...bike("sepeda_0", sepeda(0xe5302c, 0xfdf6ea, 0xf2e2b0, 2)),
  ...bike("sepeda_1", sepeda(0x4f8fe8, 0xff9ec7, 0xfdf6ea, 4)),
  ...bike("sepeda_2", sepeda(0xf2c43d, 0x6fd6a0, 0xf6d38a, 10)),
  ...bike("sepeda_3", sepeda(0x58c46d, 0xffd166, 0xffe0ec, 13)),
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
