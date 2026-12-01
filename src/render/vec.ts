/**
 * A tiny renderer-agnostic vector kit for the chibi characters.
 *
 * Everything is a filled polygon: smooth Bézier silhouettes are flattened
 * from SVG-style path data, limbs are tapered capsules, strokes are chains of
 * capsules. A `Sheet` collects parts in groups and turns them into an ordered
 * list of fills (`Op`s):
 *
 *   1. one thick ink contour around the union of every inked part (the
 *      sticker silhouette),
 *   2. then group by group: a thin ink line around the group's parts (so an
 *      arm still reads in front of a same-coloured shirt), the parts in their
 *      shadow tone, the lit area clipped to a clean curved shape (anime cel
 *      shading, never an offset blob), and the group's details.
 *
 * The same ops draw into a Phaser Graphics (baked game textures) and into SVG
 * markup (UI stickers, stall portraits), so every character shares one look.
 * No runtime Phaser import: this module also runs in Node scripts.
 */

import type Phaser from "phaser";
import { mix, shade } from "./iso";

export interface Pt {
  x: number;
  y: number;
}
export type Poly = Pt[];
export interface Op {
  readonly pts: Poly;
  readonly color: number;
  readonly alpha: number;
}

// ------------------------------------------------------------------ shapes

export function ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0, n = 36): Poly {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const out: Poly = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const ex = Math.cos(a) * rx;
    const ey = Math.sin(a) * ry;
    out.push({ x: cx + ex * c - ey * s, y: cy + ex * s + ey * c });
  }
  return out;
}

export const circle = (cx: number, cy: number, r: number): Poly => ellipse(cx, cy, r, r);

/** Tapered capsule from (x1,y1) radius r1 to (x2,y2) radius r2: limbs, strokes. */
export function capsule(x1: number, y1: number, x2: number, y2: number, r1: number, r2: number = r1, n = 10): Poly {
  const len = Math.hypot(x2 - x1, y2 - y1) || 0.001;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const out: Poly = [];
  for (let i = 0; i <= n; i++) {
    const t = a - Math.PI / 2 + (i / n) * Math.PI;
    out.push({ x: x2 + Math.cos(t) * r2, y: y2 + Math.sin(t) * r2 });
  }
  for (let i = 0; i <= n; i++) {
    const t = a + Math.PI / 2 + (i / n) * Math.PI;
    out.push({ x: x1 + Math.cos(t) * r1, y: y1 + Math.sin(t) * r1 });
  }
  return len < 0.01 ? circle(x1, y1, Math.max(r1, r2)) : out;
}

/** Flatten an SVG path (M L H V C S Q T Z, absolute or relative; one subpath). */
export function path(d: string, steps = 10): Poly {
  const tok = d.match(/[MLHVCSQTZmlhvcsqtz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const out: Poly = [];
  let i = 0;
  let cmd = "M";
  let x = 0;
  let y = 0;
  let cx = 0; // last control point (for S / T)
  let cy = 0;
  let prev = "";
  const num = (): number => Number(tok[i++] ?? 0);
  const cubic = (x1: number, y1: number, x2: number, y2: number, ex: number, ey: number) => {
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      out.push({
        x: u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * ex,
        y: u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * ey,
      });
    }
    cx = x2;
    cy = y2;
    x = ex;
    y = ey;
  };
  const quad = (x1: number, y1: number, ex: number, ey: number) => {
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      out.push({ x: u * u * x + 2 * u * t * x1 + t * t * ex, y: u * u * y + 2 * u * t * y1 + t * t * ey });
    }
    cx = x1;
    cy = y1;
    x = ex;
    y = ey;
  };
  while (i < tok.length) {
    const t = tok[i] ?? "";
    if (/[A-Za-z]/.test(t)) {
      cmd = t;
      i++;
      if (cmd === "Z" || cmd === "z") {
        prev = "Z";
        continue;
      }
    }
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case "M":
        x = ox + num();
        y = oy + num();
        out.push({ x, y });
        cmd = rel ? "l" : "L";
        break;
      case "L":
        x = ox + num();
        y = oy + num();
        out.push({ x, y });
        break;
      case "H":
        x = ox + num();
        out.push({ x, y });
        break;
      case "V":
        y = oy + num();
        out.push({ x, y });
        break;
      case "C": {
        const x1 = ox + num();
        const y1 = oy + num();
        const x2 = ox + num();
        const y2 = oy + num();
        cubic(x1, y1, x2, y2, ox + num(), oy + num());
        break;
      }
      case "S": {
        const smooth = "CS".includes(prev.toUpperCase());
        const x1 = smooth ? 2 * x - cx : x;
        const y1 = smooth ? 2 * y - cy : y;
        const x2 = ox + num();
        const y2 = oy + num();
        cubic(x1, y1, x2, y2, ox + num(), oy + num());
        break;
      }
      case "Q": {
        const x1 = ox + num();
        const y1 = oy + num();
        quad(x1, y1, ox + num(), oy + num());
        break;
      }
      case "T": {
        const smooth = "QT".includes(prev.toUpperCase());
        quad(smooth ? 2 * x - cx : x, smooth ? 2 * y - cy : y, ox + num(), oy + num());
        break;
      }
      default:
        i++;
    }
    prev = cmd;
  }
  return out;
}

// --------------------------------------------------------------- geometry

function area(p: Poly): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[i] as Pt;
    const r = p[(i + 1) % p.length] as Pt;
    a += q.x * r.y - r.x * q.y;
  }
  return a / 2;
}

/** Grow (d > 0) or shrink (d < 0) a polygon along its vertex normals, mitres clamped. */
export function inflate(p: Poly, d: number): Poly {
  const n = p.length;
  if (n < 3) return p;
  const s = area(p) >= 0 ? 1 : -1;
  const out: Poly = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n] as Pt;
    const b = p[i] as Pt;
    const c = p[(i + 1) % n] as Pt;
    const l1 = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const l2 = Math.hypot(c.x - b.x, c.y - b.y) || 1;
    const n1x = (s * (b.y - a.y)) / l1;
    const n1y = (s * -(b.x - a.x)) / l1;
    const n2x = (s * (c.y - b.y)) / l2;
    const n2y = (s * -(c.x - b.x)) / l2;
    let mx = n1x + n2x;
    let my = n1y + n2y;
    const ml = Math.hypot(mx, my) || 1;
    mx /= ml;
    my /= ml;
    const k = d / Math.max(0.55, mx * n1x + my * n1y);
    out.push({ x: b.x + mx * k, y: b.y + my * k });
  }
  return out;
}

/** Sutherland–Hodgman: the part of `subject` inside the convex polygon `clipper`. */
export function clip(subject: Poly, clipper: Poly): Poly {
  const s = area(clipper) >= 0 ? 1 : -1;
  let out = subject;
  for (let i = 0; i < clipper.length && out.length > 0; i++) {
    const a = clipper[i] as Pt;
    const b = clipper[(i + 1) % clipper.length] as Pt;
    const inside = (p: Pt) => s * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) >= 0;
    const cross = (p: Pt, q: Pt): Pt => {
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const den = dx * ey - dy * ex || 1e-9;
      const t = ((a.x - p.x) * ey - (a.y - p.y) * ex) / den;
      return { x: p.x + dx * t, y: p.y + dy * t };
    };
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j] as Pt;
      const q = input[(j + 1) % input.length] as Pt;
      const pin = inside(p);
      const qin = inside(q);
      if (pin) out.push(p);
      if (pin !== qin) out.push(cross(p, q));
    }
  }
  return out;
}

export function bbox(p: Poly): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const q of p) {
    x0 = Math.min(x0, q.x);
    y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x);
    y1 = Math.max(y1, q.y);
  }
  return { x0, y0, x1, y1 };
}

export const move = (p: Poly, dx: number, dy: number): Poly => p.map((q) => ({ x: q.x + dx, y: q.y + dy }));

/** Map every point of every op (scale, mirror, place). */
export function transform(ops: readonly Op[], f: (p: Pt) => Pt): Op[] {
  return ops.map((o) => ({ ...o, pts: o.pts.map(f) }));
}

// ------------------------------------------------------------------ sheet

export const INK = 0x3a2a33;

interface Part {
  readonly pts: Poly;
  readonly color: number;
  /** Shadow band thickness as a fraction of the part's size (0 = flat). */
  readonly sh: number;
  readonly ink: boolean;
}

interface Group {
  readonly parts: Part[];
  readonly details: Op[];
}

/** Cool, slightly violet shadow tone (painterly cel shading, never grey). */
export const shadowTone = (c: number): number => mix(shade(c, 0.8), 0x5a4a8a, 0.1);
/** Warm bounce light along the shadowed bottom-right edge. */
const RIM = 0xfff0d8;
/** Inner lines take a darkened tint of the part they wrap (coloured line art). */
const lineTone = (c: number): number => mix(INK, shade(c, 0.5), 0.35);

/** The part of `p` within `band` of its edge facing the far point (dx, dy). */
function edgeBand(p: Poly, b: ReturnType<typeof bbox>, dx: number, dy: number, band: number): Poly {
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  const cx = (b.x0 + b.x1) / 2 + dx * w * 1.6;
  const cy = (b.y0 + b.y1) / 2 + dy * h * 1.6;
  let dmin = Infinity;
  for (const q of p) dmin = Math.min(dmin, Math.hypot(q.x - cx, q.y - cy));
  return clip(p, ellipse(cx, cy, dmin + band, dmin + band, 0, 72));
}

/** Collects grouped parts and details, then emits the ordered fills. */
export class Sheet {
  private readonly groups: Group[] = [];
  /**
   * Maps every point added from now on (parts, details, lines). Figures use
   * it to give each body its own proportions without redrawing the paths.
   */
  xf: ((p: Pt) => Pt) | null = null;

  constructor(
    /** Outer silhouette ink width. */
    readonly outer = 2,
    /** Inner line width between groups. */
    readonly inner = 0.85,
    /** Top-left highlight edge and bottom-right bounce light on shaded parts. */
    readonly rich = true,
  ) {}

  private get cur(): Group {
    if (this.groups.length === 0) this.group();
    return this.groups[this.groups.length - 1] as Group;
  }

  private map(pts: Poly): Poly {
    const f = this.xf;
    return f ? pts.map(f) : pts;
  }

  /** Start a new layer: it gets its own thin ink line over what came before. */
  group(): this {
    this.groups.push({ parts: [], details: [] });
    return this;
  }

  part(pts: Poly, color: number, sh = 0.2, ink = true): this {
    this.cur.parts.push({ pts: this.map(pts), color, sh, ink });
    return this;
  }

  /** A flat fill drawn after the current group's parts (eyes, stripes, shines). */
  detail(pts: Poly, color: number, alpha = 1): this {
    this.cur.details.push({ pts: this.map(pts), color, alpha });
    return this;
  }

  /** A rounded stroke through points (mouths, partings, straps). */
  line(pts: readonly Pt[], w: number, color: number = INK, alpha = 1): this {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i] as Pt;
      const b = pts[i + 1] as Pt;
      this.detail(capsule(a.x, a.y, b.x, b.y, w / 2, w / 2, 6), color, alpha);
    }
    return this;
  }

  ops(): Op[] {
    const out: Op[] = [];
    for (const g of this.groups) for (const p of g.parts) if (p.ink) out.push({ pts: inflate(p.pts, this.outer), color: INK, alpha: 1 });
    for (const g of this.groups) {
      for (const p of g.parts) if (p.ink) out.push({ pts: inflate(p.pts, this.inner), color: lineTone(p.color), alpha: 1 });
      for (const p of g.parts) {
        if (p.sh <= 0) {
          out.push({ pts: p.pts, color: p.color, alpha: 1 });
          continue;
        }
        const dark = shadowTone(p.color);
        out.push({ pts: p.pts, color: dark, alpha: 1 });
        const b = bbox(p.pts);
        const w = b.x1 - b.x0;
        const h = b.y1 - b.y0;
        const small = Math.min(w, h);
        if (this.rich && small > 3) {
          const rim = edgeBand(p.pts, b, 0.75, 1, small * 0.13);
          if (rim.length > 2) out.push({ pts: rim, color: mix(dark, RIM, 0.28), alpha: 1 });
        }
        // lit area: the part inside a big circle pulled toward the top-left light
        const cx = b.x0 + w * 0.5 - w * 0.55;
        const cy = b.y0 + h * 0.5 - h * 0.6;
        const far = Math.hypot(b.x1 - cx, b.y1 - cy);
        const lit = clip(p.pts, circle(cx, cy, far - Math.max(w, h) * p.sh * 1.4));
        if (lit.length > 2) out.push({ pts: lit, color: p.color, alpha: 1 });
        if (this.rich && small > 4) {
          const hi = edgeBand(p.pts, b, -0.8, -1, small * 0.12);
          if (hi.length > 2) out.push({ pts: hi, color: mix(p.color, 0xffffff, 0.32), alpha: 0.9 });
        }
      }
      out.push(...g.details);
    }
    return out;
  }
}

// --------------------------------------------------------------- backends

export function drawOps(g: Phaser.GameObjects.Graphics, ops: readonly Op[]): void {
  for (const o of ops) {
    if (o.pts.length < 3) continue;
    g.fillStyle(o.color, o.alpha);
    g.fillPoints(o.pts, true);
  }
}

const hex = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** SVG markup for the ops (no wrapper): paths with explicit fill and no stroke. */
export function svgOps(ops: readonly Op[]): string {
  return ops
    .filter((o) => o.pts.length > 2)
    .map((o) => {
      const d = o.pts.map((p, i) => `${i ? "L" : "M"}${r2(p.x)} ${r2(p.y)}`).join("") + "Z";
      return `<path d="${d}" fill="${hex(o.color)}"${o.alpha < 1 ? ` fill-opacity="${r2(o.alpha)}"` : ""} stroke="none"/>`;
    })
    .join("");
}
