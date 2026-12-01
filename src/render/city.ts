/**
 * The neighbourhood around a branch. Every location has its own map: terrain
 * (sea, cliffs, rice terraces, tea gardens, plazas, ports), building styles,
 * landmark, street life and traffic — all around the same restaurant plot.
 *
 * Layout: the plot is gx [0,36) × gy [0,20) inside a ring of roads. Four bands
 * surround the ring: BACK (top-right of the screen), LEFT (top-left), RIGHT
 * (bottom-right) and FRONT (bottom-left).
 *
 * To avoid a copy-paste look, everything is organic: coastlines, rivers,
 * paddies and tea rows follow noise; neighbourhoods grow along gang lanes with
 * yards, empty lots and tree clumps; buildings come from seeded variant pools
 * and every copy is randomly mirrored and tinted. Ground shapes live in one
 * Graphics; buildings and props are baked images sorted by depth.
 */

import type Phaser from "phaser";
import type { BranchId } from "@game/tycoon/data";
import { Pen, depthAt, shade, toScreen, type ScreenPt } from "./iso";
import { FOOTPRINT } from "./kit";
import type { AnimalKind } from "./life";
import { fbm, makeNoise, rng } from "./noise";
import { ASSET_BY_KEY, mirroredTexture, placeAsset, resOf } from "./registry";
import { OUT, sizeOf } from "./scale";
import { COLONIAL_POOL, HOUSE_POOL, RUKO_POOL, TOWER_POOL, TREE_KEYS } from "./variants";
import { TOL_DECK_Z, TOL_LANES } from "./coastArt";
import { vehicleKey } from "./vehicles";

/**
 * The location's extent in layout tiles. Scenes are authored on this coarse
 * grid; see `toWorld` for how it maps to metres.
 */
export const WORLD = { x0: -34, y0: -30, x1: 72, y1: 54 } as const;

/**
 * Where the layout's central block sits. Scenes leave layout [0,36)×[0,20)
 * for the restaurant; at OUT metres per tile that is a 180 × 100 m city
 * block. The restaurant itself (36 × 20 m in world metres, its own 1 m grid)
 * sits centred on the block's front edge, on the main road, and the rest of
 * the block is filled with the location's ordinary buildings.
 */
const X0 = 18 - 18 / OUT;

/** Layout tiles → metres: a uniform OUT metres per tile, so nothing is stretched. */
export function toWorld(lx: number, ly: number): { x: number; y: number } {
  return { x: (lx - X0) * OUT, y: 20 + (ly - 20) * OUT };
}

/** Metres → layout tiles. */
function toLayout(wx: number, wy: number): { x: number; y: number } {
  return { x: wx / OUT + X0, y: 20 + (wy - 20) / OUT };
}

/** The location's extent in metres (camera bounds, clouds). */
export const WORLD_M = (() => {
  const a = toWorld(WORLD.x0, WORLD.y0);
  const b = toWorld(WORLD.x1, WORLD.y1);
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y } as const;
})();

/** Layout tiles per metre outside the plot. */
const PER_M = 1 / OUT;

/** A ground pen that takes layout coordinates and draws them in metres. */
class LayoutPen extends Pen {
  override p(gx: number, gy: number, z = 0): ScreenPt {
    const w = toWorld(gx, gy);
    return super.p(w.x, w.y, z);
  }
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Do two rects overlap? */
function overlaps(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

/** One vertical slice of a footprint asset: screen columns c0..c1 and the front-edge point under it. */
interface Slice {
  readonly c0: number;
  readonly c1: number;
  readonly front: { readonly x: number; readonly y: number };
}

/**
 * Split a w × d footprint (drawn tiles, back corner at 0,0) into vertical
 * screen slices. A column is gx − gy. The left face spans columns −d..w−d and
 * the right face w−d..w. Each slice sorts at the front-edge point at its
 * lowest-depth end, which is correct for anything in front of or behind that
 * part of the building as long as a left slice is narrower than 2·d columns
 * (and a right slice than 2·w); slices are cut a bit narrower than that.
 */
function depthSlices(w: number, d: number): Slice[] {
  const out: Slice[] = [];
  const nl = Math.min(8, Math.max(1, Math.ceil(w / (1.6 * d))));
  const nr = Math.min(8, Math.max(1, Math.ceil(d / (1.6 * w))));
  for (let i = 0; i < nl; i++) {
    const a = -d + (w * i) / nl;
    const b = -d + (w * (i + 1)) / nl;
    out.push({ c0: i === 0 ? -1e4 : a, c1: b, front: { x: a + d, y: d } });
  }
  for (let i = 0; i < nr; i++) {
    const a = w - d + (d * i) / nr;
    const b = w - d + (d * (i + 1)) / nr;
    out.push({ c0: a, c1: i === nr - 1 ? 1e4 : b, front: { x: w, y: w - b } });
  }
  return out;
}

/** Crop an image to screen columns c0..c1 (drawn tiles, relative to its anchor). */
function cropColumns(img: Phaser.GameObjects.Image, key: string, c0: number, c1: number, flip: boolean): void {
  const spec = ASSET_BY_KEY.get(key);
  if (!spec) return;
  const ax = flip ? spec.w - spec.ax : spec.ax;
  const x0 = Math.max(0, Math.min(spec.w, ax + c0 * 32));
  const x1 = Math.max(0, Math.min(spec.w, ax + c1 * 32));
  if (x1 <= x0) {
    img.setVisible(false);
    return;
  }
  const r = resOf(key);
  // Crop in texture pixels, kept inside the frame (Phaser doesn't clamp, and an
  // out-of-range crop garbles the slice). A mirrored building uses a mirrored
  // texture, so display columns are texture columns either way.
  const fw = img.frame.width;
  const tx0 = Math.max(0, Math.min(fw, Math.floor(x0 * r)));
  const tx1 = Math.max(0, Math.min(fw, Math.ceil(x1 * r)));
  if (tx1 <= tx0) {
    img.setVisible(false);
    return;
  }
  img.setCrop(tx0, 0, tx1 - tx0, img.frame.height);
}

/** Bands around the ring road. */
const LEFT: Rect = { x0: -33, y0: -1, x1: -8, y1: 53 };
const RIGHT: Rect = { x0: 42, y0: -1, x1: 71, y1: 53 };
const FRONT: Rect = { x0: -1, y0: 26, x1: 35, y1: 53 };

const C = {
  grass: 0x86d64b,
  road: 0x646b77,
  roadEdge: 0x555b66,
  mark: 0xf4f6f8,
  walk: 0xdfe3e8,
  curb: 0xb9c0c9,
  sea: 0x4fb7e0,
  seaDeep: 0x3fa6d4,
  shallow: 0x7fd3e8,
  foam: 0xffffff,
  sand: 0xf3dfa8,
  plaza: 0xe3dccd,
  cobble: 0xcfc3b0,
  field: 0xe8d9b0,
  concrete: 0xc7ccd1,
  park: 0x7fd05a,
  forest: 0x4f9a48,
  rock: 0x9a8f7e,
  gang: 0xd6d2c6,
  dirt: 0xcbb68c,
};

/**
 * Props big enough to need sliced depth sorting, with the side (drawn tiles)
 * of the square footprint centred on their anchor.
 */
const BIG_PROPS: Readonly<Record<string, number>> = {
  lm_coaster: 4.5,
  lm_bianglala: 2,
  lm_kora: 3,
  komidi_putar: 2.4,
  lm_hysteria: 1.6,
  waterslide: 2.6,
  lm_irian_barat: 1.8,
  lm_lighthouse: 1.6,
};

/** Gang (alley) width in layout tiles: about 3 m. */
const GANG = 0.6;

const TINTS = [0xffffff, 0xffffff, 0xfff6ec, 0xf4f8ff, 0xfdf0f0, 0xf2f7ea, 0xfff9e0];

/** A straight road (or pedestrian street) running along gx ("x") or gy ("y"). */
export interface RoadSeg {
  readonly axis: "x" | "y";
  /** Cross-axis extent of the carriageway (sidewalks add one tile each side). */
  readonly c0: number;
  readonly c1: number;
  /** Along-axis extent. */
  readonly from: number;
  readonly to: number;
  /** road: asphalt with lanes; street: narrow asphalt, no lane marks; plaza: cobbled, pedestrians only. */
  readonly kind: "road" | "street" | "plaza";
}

/** A traffic lane: vehicles loop from `from` to `to` heading `dir`. */
export interface Lane {
  readonly axis: "x" | "y";
  readonly at: number;
  readonly dir: 1 | -1;
  readonly from: number;
  readonly to: number;
  /** Only this vehicle kind uses the lane (e.g. a busway); otherwise the location's mix. */
  readonly kind?: string;
}

type SideRoad = false | { from?: number; to?: number; kind?: RoadSeg["kind"] };

/**
 * A location's street structure. Only the front road is fixed (guests and
 * staff use its sidewalk); the ring's other sides can be moved, shortened,
 * turned into pedestrian streets or removed, and extra roads added.
 */
export interface RoadPlan {
  front?: { from?: number; to?: number };
  back?: SideRoad;
  left?: SideRoad;
  right?: SideRoad;
  extra?: readonly RoadSeg[];
}

export interface LifeSpot {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly count: number;
  /** wander around, stand chatting, sit, or stand snapping photos (a flash now and then). */
  readonly mode: "wander" | "idle" | "sit" | "photo";
  readonly who: "guest" | "farmer";
}

export interface AnimalSpot {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly count: number;
  readonly kind: AnimalKind;
}

/**
 * Things that travel a fixed route: ontel cyclists round a square, a delman
 * round Monas, an ondel-ondel troupe down a street, joggers, gondola cabins.
 */
export interface Mover {
  readonly pts: { x: number; y: number }[];
  /**
   * vehicle: four-facing textures `${key}_${axis}[_r]` picked per segment;
   * sprite: one texture, mirrored to its heading; person: a walking townsperson.
   */
  readonly kind: "vehicle" | "sprite" | "person";
  readonly keys: readonly string[];
  readonly count: number;
  /** Metres per second. */
  readonly speed: number;
  /** true: keep going round (repeat the first point last for a closed loop); false: turn back at the ends. */
  readonly loop: boolean;
  /** Sway side to side as it goes (a dancing puppet). */
  readonly sway?: boolean;
  /** Screen pixels the route dips midway between its points (cabins on a sagging cable). */
  readonly sag?: number;
  readonly bias?: number;
  /** Screen pixels above the ground (traffic on an elevated deck). */
  readonly z?: number;
}

/** Point effects: fountain spray, glows, glints on water. */
export interface FxSpec {
  /** Spray from a spout `z` screen pixels above the ground point. */
  readonly fountains: { x: number; y: number; z: number; r: number }[];
  /** A soft pulsing light `z` pixels up (the Monas flame, lanterns). */
  readonly glows: { x: number; y: number; z: number; color: number; size: number }[];
  /** Water areas that glint in the sun. */
  readonly sparkles: { x0: number; y0: number; x1: number; y1: number }[];
}

/** Everything ambient that brings a location to life (see scenes/ambient.ts). */
export interface LifeSpec {
  readonly paths: { pts: { x: number; y: number }[]; weight: number }[];
  readonly spots: LifeSpot[];
  readonly animals: AnimalSpot[];
  readonly smoke: { x: number; y: number }[];
  readonly bob: Phaser.GameObjects.Image[];
  readonly movers: Mover[];
  readonly fx: FxSpec;
  birds: "burung" | "camar";
}

export interface LocationWorld {
  readonly objs: Phaser.GameObjects.GameObject[];
  /** Vehicle keys without the axis suffix ("car" means a random car colour). */
  readonly traffic: readonly string[];
  /** Background colour beyond the world edge. */
  readonly background: number;
  /** Traffic lanes for this location's roads. */
  readonly lanes: readonly Lane[];
  readonly life: LifeSpec;
  /** Hand-placed buildings that didn't fit (a layout bug; logged in dev). */
  readonly missed: readonly string[];
}

interface NeighbourhoodOpts {
  /** Building pool for ordinary parcels. */
  readonly homes: readonly string[];
  /** Trees for yards and clumps. */
  readonly trees: readonly string[];
  /** 0..1 share of parcels that get a building. */
  readonly density?: number;
  /** Gang lane spacing range in tiles; omit lanes with `lanes: false`. */
  readonly lanes?: boolean;
  readonly laneColor?: number;
  /** Occasional special buildings dropped into a block (mosque, café…). */
  readonly specials?: readonly string[];
  /** Extra street props for lanes. */
  readonly props?: readonly string[];
}

class Builder {
  readonly objs: Phaser.GameObjects.GameObject[] = [];
  readonly missed: string[] = [];
  readonly ground: Phaser.GameObjects.Graphics;
  readonly pen: Pen;
  readonly rand: () => number;
  readonly noise: (x: number, y: number) => number;
  /** Ground in use. "solid" (buildings, carriageways, water) blocks everything; "open" (pavements, plazas, paths) blocks only buildings. */
  private readonly taken: (Rect & { solid: boolean })[] = [];
  /** Small props already standing, so props don't stack on each other. */
  private readonly props: Rect[] = [];
  readonly segs: RoadSeg[] = [];
  readonly lanes: Lane[] = [];
  readonly life: LifeSpec = { paths: [], spots: [], animals: [], smoke: [], bob: [], movers: [], fx: { fountains: [], glows: [], sparkles: [] }, birds: "burung" };
  /** Where sidewalk dressing (lamps, street trees) must not go, e.g. a busway median. */
  readonly noDecor: Rect[] = [];

  // ------------------------------------------------------------- life

  walk(pts: { x: number; y: number }[], weight = 1): void {
    if (pts.length > 1) this.life.paths.push({ pts, weight });
  }

  spot(x: number, y: number, r: number, count: number, mode: LifeSpot["mode"] = "wander", who: LifeSpot["who"] = "guest"): void {
    this.life.spots.push({ x, y, r, count, mode, who });
  }

  critters(x: number, y: number, r: number, count: number, kind: AnimalKind): void {
    this.life.animals.push({ x, y, r, count, kind });
  }

  /** Something that travels a route (see Mover). Points in layout tiles. */
  mover(m: Mover): void {
    if (m.pts.length > 1 && m.count > 0) this.life.movers.push(m);
  }

  /** A closed rectangular route (x0,y0)→(x1,y0)→(x1,y1)→(x0,y1)→start. */
  ring(r: Rect): { x: number; y: number }[] {
    return [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }, { x: r.x0, y: r.y0 }];
  }

  fountainFx(x: number, y: number, z: number, r = 1): void {
    this.life.fx.fountains.push({ x, y, z, r });
  }

  glow(x: number, y: number, z: number, color: number, size: number): void {
    this.life.fx.glows.push({ x, y, z, color, size });
  }

  sparkle(r: Rect): void {
    this.life.fx.sparkles.push({ x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 });
  }

  constructor(
    readonly scene: Phaser.Scene,
    seed: number,
    readonly base: number,
  ) {
    this.ground = scene.add.graphics().setDepth(-1_000_000);
    this.objs.push(this.ground);
    this.pen = new LayoutPen(this.ground);
    this.rand = rng(seed);
    this.noise = makeNoise(seed * 7 + 3);
    this.pen.quad(WORLD.x0, WORLD.y0, WORLD.x1, WORLD.y1, base);
  }

  pick<T>(arr: readonly T[]): T {
    const v = arr[Math.floor(this.rand() * arr.length)];
    if (v === undefined) throw new Error("empty pick");
    return v;
  }

  range(a: number, b: number): number {
    return a + this.rand() * (b - a);
  }

  // ---------------------------------------------------------- occupancy

  /** True if nothing (solid or open) is reserved over r: a building may go here. */
  isFree(r: Rect): boolean {
    return !this.taken.some((t) => overlaps(r, t));
  }

  /** True if a prop may stand on r: no building, carriageway or water, and no other prop. */
  propFree(r: Rect): boolean {
    return !this.taken.some((t) => t.solid && overlaps(r, t)) && !this.props.some((t) => overlaps(r, t));
  }

  /** Mark ground as used. `open` ground (pavements, plazas, paths) still takes props. */
  reserve(r: Rect, open = false): void {
    this.taken.push({ ...r, solid: !open, src: r } as Rect & { solid: boolean });
  }

  /** Release a rect previously passed to reserve(). */
  unreserve(r: Rect): void {
    const i = this.taken.findIndex((t) => (t as { src?: Rect }).src === r);
    if (i >= 0) this.taken.splice(i, 1);
  }

  // ------------------------------------------------------------- ground

  fill(r: Rect, color: number, alpha = 1, z = 0): void {
    this.pen.quad(r.x0, r.y0, r.x1, r.y1, color, z, alpha);
  }

  /** Polygon in grid space. */
  gpoly(pts: readonly { x: number; y: number }[], color: number, alpha = 1, z = 0): void {
    this.pen.poly(pts.map((p) => this.pen.p(p.x, p.y, z)), color, alpha);
  }

  /** Strip between two curves y = top(x) and y = bottom(x) over [x0, x1]. */
  band(x0: number, x1: number, top: (x: number) => number, bottom: (x: number) => number, color: number, alpha = 1, step = 1): void {
    const a: ScreenPt[] = [];
    const b: ScreenPt[] = [];
    for (let x = x0; x <= x1 + 1e-6; x += step) {
      a.push(this.pen.p(x, top(x)));
      b.push(this.pen.p(x, bottom(x)));
    }
    this.pen.poly([...a, ...b.reverse()], color, alpha);
  }

  /** Soft patches of lighter/darker grass so open ground isn't one flat colour. */
  mottle(r: Rect, count: number, colors: readonly number[] = [shade(this.base, 1.07), shade(this.base, 0.93), shade(this.base, 1.12)]): void {
    for (let i = 0; i < count; i++) {
      const x = this.range(r.x0, r.x1);
      const y = this.range(r.y0, r.y1);
      const s = this.range(2.5, 8);
      this.pen.ellipse(x, y, s * 64 * OUT, s * 26 * OUT, this.pick(colors), this.range(0.25, 0.55));
    }
  }

  /** Soft patches that stay inside r (mottle() spills past its rect; use this once roads are down). */
  patches(r: Rect, count: number, colors: readonly number[]): void {
    for (let i = 0; i < count; i++) {
      const rx = this.range(0.6, Math.max(0.7, Math.min(3, (r.x1 - r.x0) / 3)));
      const ry = this.range(0.6, Math.max(0.7, Math.min(3, (r.y1 - r.y0) / 3)));
      if (r.x1 - r.x0 < rx * 2 || r.y1 - r.y0 < ry * 2) continue;
      const x = this.range(r.x0 + rx, r.x1 - rx);
      const y = this.range(r.y0 + ry, r.y1 - ry);
      this.isoEllipse(x, y, rx, ry, this.pick(colors), this.range(0.35, 0.7));
    }
  }

  /** Tiny flowers and grass tufts. */
  tufts(r: Rect, count: number, colors: readonly number[] = [0xffffff, 0xf2c43d, 0xf07fb0, shade(this.base, 0.8)]): void {
    for (let i = 0; i < count; i++) {
      const x = this.range(r.x0, r.x1);
      const y = this.range(r.y0, r.y1);
      this.pen.quad(x, y, x + 0.12, y + 0.12, this.pick(colors), 0, 0.9);
    }
  }

  isoEllipse(cx: number, cy: number, rx: number, ry: number, color: number, alpha = 1): void {
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const t = (i / 28) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(t) * rx, y: cy + Math.sin(t) * ry });
    }
    this.gpoly(pts, color, alpha);
  }

  /** A paved path following a smooth polyline. */
  path(points: readonly { x: number; y: number }[], width: number, color: number): void {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * (width / 2);
      const ny = (dx / len) * (width / 2);
      this.gpoly([{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }], color);
      this.pen.ellipse(b.x, b.y, width * 46 * OUT, width * 23 * OUT, color);
    }
  }

  /** Lay out this location's streets from a plan. Draw after terrain fills. */
  roads(plan: RoadPlan = {}): void {
    const side = (o: SideRoad | undefined, axis: "x" | "y", c0: number, from: number, to: number): void => {
      if (o === false) return;
      this.segs.push({ axis, c0, c1: c0 + 3, from: o?.from ?? from, to: o?.to ?? to, kind: o?.kind ?? "road" });
    };
    this.segs.push({ axis: "x", c0: 21, c1: 24, from: plan.front?.from ?? WORLD.x0, to: plan.front?.to ?? WORLD.x1, kind: "road" });
    side(plan.back, "x", -6, WORLD.x0, WORLD.x1);
    side(plan.left, "y", -6, WORLD.y0, WORLD.y1);
    side(plan.right, "y", 37, WORLD.y0, WORLD.y1);
    for (const e of plan.extra ?? []) this.segs.push(e);

    const rect = (sg: RoadSeg, pad: number) =>
      sg.axis === "x" ? { x0: sg.from, y0: sg.c0 - pad, x1: sg.to, y1: sg.c1 + pad } : { x0: sg.c0 - pad, y0: sg.from, x1: sg.c1 + pad, y1: sg.to };
    const fill = (r: Rect, color: number) => this.pen.quad(r.x0, r.y0, r.x1, r.y1, color);

    // sidewalks, then carriageways (so crossings stay clean)
    for (const sg of this.segs) {
      if (sg.kind === "plaza") continue;
      const r = rect(sg, 1);
      fill(r, C.curb);
      fill({ x0: r.x0 + 0.05, y0: r.y0 + 0.05, x1: r.x1 - 0.05, y1: r.y1 - 0.05 }, sg.kind === "street" ? C.cobble : C.walk);
    }
    for (const sg of this.segs) {
      const r = rect(sg, 0);
      if (sg.kind === "plaza") {
        fill(r, C.cobble);
        for (let a = sg.from; a < sg.to; a += 1.2) {
          if (sg.axis === "x") this.pen.quad(a, sg.c0, a + 0.05, sg.c1, shade(C.cobble, 0.9));
          else this.pen.quad(sg.c0, a, sg.c1, a + 0.05, shade(C.cobble, 0.9));
        }
        continue;
      }
      fill(r, C.roadEdge);
      fill({ x0: r.x0 + 0.08, y0: r.y0 + 0.08, x1: r.x1 - 0.08, y1: r.y1 - 0.08 }, C.road);
    }
    const crossing = (sg: RoadSeg, a: number) =>
      this.segs.some((o) => o !== sg && o.axis !== sg.axis && o.kind !== "plaza" && a > o.c0 - 1.5 && a < o.c1 + 1.5 && (sg.c0 + sg.c1) / 2 > o.from && (sg.c0 + sg.c1) / 2 < o.to);
    for (const sg of this.segs) {
      if (sg.kind === "plaza") continue;
      const mid = (sg.c0 + sg.c1) / 2;
      // centre line: long dashes on roads, shorter ones on two-way streets
      const [dash, gap, hw] = sg.kind === "road" ? [0.9, 2, 0.03] : [0.55, 1.3, 0.025];
      for (let a = sg.from; a < sg.to - dash; a += gap) {
        if (crossing(sg, a) || crossing(sg, a + dash)) continue;
        if (sg.axis === "x") this.pen.quad(a, mid - hw, a + dash, mid + hw, C.mark, 0, 0.92);
        else this.pen.quad(mid - hw, a, mid + hw, a + dash, C.mark, 0, 0.92);
      }
      // zebra crossings either side of each junction
      for (const o of this.segs) {
        if (o.axis === sg.axis || o.kind === "plaza" || mid < o.from || mid > o.to) continue;
        if (o.c1 < sg.from || o.c0 > sg.to) continue;
        for (const start of [o.c0 - 2.2, o.c1 + 0.6]) {
          if (start < sg.from || start + 1.6 > sg.to) continue;
          for (let a = start; a < start + 1.6; a += 0.35) {
            if (sg.axis === "x") this.pen.quad(a, sg.c0 + 0.2, a + 0.18, sg.c1 - 0.2, C.mark, 0, 0.9);
            else this.pen.quad(sg.c0 + 0.2, a, sg.c1 - 0.2, a + 0.18, C.mark, 0, 0.9);
          }
        }
      }
    }
    // Surface detail, drawn in runs that stop short of every junction so no line crosses another road.
    const runs = (sg: RoadSeg): [number, number][] => {
      const out: [number, number][] = [];
      let start: number | null = null;
      for (let a = sg.from; a <= sg.to; a += 0.5) {
        const free = !crossing(sg, a);
        if (free && start === null) start = a;
        if ((!free || a + 0.5 > sg.to) && start !== null) {
          if (a - start > 0.6) out.push([start, free ? sg.to : a]);
          start = null;
        }
      }
      return out;
    };
    const strip = (sg: RoadSeg, a0: number, a1: number, c0: number, c1: number, color: number, alpha = 1) => {
      if (sg.axis === "x") this.pen.quad(a0, c0, a1, c1, color, 0, alpha);
      else this.pen.quad(c0, a0, c1, a1, color, 0, alpha);
    };
    for (const sg of this.segs) {
      if (sg.kind === "plaza") continue;
      const wheel = sg.kind === "road" ? [sg.c0 + 0.8, sg.c0 + 1.4, sg.c0 + 1.7, sg.c0 + 2.3] : [(sg.c0 + sg.c1) / 2 - 0.35, (sg.c0 + sg.c1) / 2 + 0.25];
      const walkTone = sg.kind === "street" ? C.cobble : C.walk;
      for (const [a0, a1] of runs(sg)) {
        // worn wheel tracks and a darker gutter along each kerb
        for (const c of wheel) strip(sg, a0, a1, c, c + 0.1, shade(C.road, 0.93), 0.8);
        strip(sg, a0, a1, sg.c0 + 0.08, sg.c0 + 0.2, shade(C.roadEdge, 0.85));
        strip(sg, a0, a1, sg.c1 - 0.2, sg.c1 - 0.08, shade(C.roadEdge, 0.85));
        // raised kerb: a lit edge on the pavement side
        strip(sg, a0, a1, sg.c0 - 0.12, sg.c0, shade(C.curb, 1.12));
        strip(sg, a0, a1, sg.c1, sg.c1 + 0.12, shade(C.curb, 0.9));
        if (sg.kind === "road") {
          // solid white edge lines
          strip(sg, a0, a1, sg.c0 + 0.26, sg.c0 + 0.31, C.mark, 0.85);
          strip(sg, a0, a1, sg.c1 - 0.31, sg.c1 - 0.26, C.mark, 0.85);
        }
        // pavement slab joints
        for (let a = a0 + 0.7; a < a1 - 0.2; a += 1.4) {
          strip(sg, a, a + 0.04, sg.c0 - 0.9, sg.c0 - 0.12, shade(walkTone, 0.88));
          strip(sg, a, a + 0.04, sg.c1 + 0.12, sg.c1 + 0.9, shade(walkTone, 0.88));
        }
        strip(sg, a0, a1, sg.c0 - 0.52, sg.c0 - 0.49, shade(walkTone, 0.92));
        strip(sg, a0, a1, sg.c1 + 0.49, sg.c1 + 0.52, shade(walkTone, 0.92));
        // manhole covers now and then
        for (let a = a0 + 3 + this.rand() * 6; a < a1 - 1; a += 9 + this.rand() * 8) {
          const c = wheel[Math.floor(this.rand() * wheel.length)] ?? sg.c0 + 1;
          const p = sg.axis === "x" ? { x: a, y: c + 0.3 } : { x: c + 0.3, y: a };
          this.isoEllipse(p.x, p.y, 0.22, 0.22, shade(C.road, 0.78));
          this.isoEllipse(p.x, p.y, 0.16, 0.16, shade(C.road, 0.9));
        }
      }
      // stop lines where a road meets a junction
      if (sg.kind === "road") {
        for (const o of this.segs) {
          if (o.axis === sg.axis || o.kind === "plaza") continue;
          const mid = (sg.c0 + sg.c1) / 2;
          if (mid < o.from || mid > o.to || o.c1 < sg.from || o.c0 > sg.to) continue;
          const before = o.c0 - 2.5;
          const after = o.c1 + 2.4;
          if (before > sg.from) strip(sg, before, before + 0.12, (sg.c0 + sg.c1) / 2, sg.c1 - 0.3, C.mark, 0.9);
          if (after < sg.to) strip(sg, after, after + 0.12, sg.c0 + 0.3, (sg.c0 + sg.c1) / 2, C.mark, 0.9);
        }
      }
    }
    for (const sg of this.segs) {
      // the carriageway is solid; pavements and plazas are open ground (lamps, trees, stalls, people)
      if (sg.kind === "plaza") this.reserve(rect(sg, 0), true);
      else {
        this.reserve(rect(sg, 0));
        this.reserve(rect(sg, 1), true);
      }
      // townsfolk on both sidewalks (or all over a plaza)
      if (sg.kind === "plaza") {
        const mid = (sg.c0 + sg.c1) / 2;
        this.walk(sg.axis === "x" ? [{ x: sg.from + 1, y: mid }, { x: sg.to - 1, y: mid }] : [{ x: mid, y: sg.from + 1 }, { x: mid, y: sg.to - 1 }], 2);
      } else {
        for (const [c, w] of [[sg.c0 - 0.45, 1], [sg.c1 + 0.45, 2]] as const) {
          this.walk(sg.axis === "x" ? [{ x: sg.from + 1, y: c }, { x: sg.to - 1, y: c }] : [{ x: c, y: sg.from + 1 }, { x: c, y: sg.to - 1 }], w);
        }
      }
      if (sg.kind === "road") {
        this.lanes.push({ axis: sg.axis, at: sg.c0 + 1.1, dir: 1, from: sg.from, to: sg.to });
        this.lanes.push({ axis: sg.axis, at: sg.c0 + 2.0, dir: -1, from: sg.from, to: sg.to });
      }
    }
  }

  /** A curving road (no traffic), e.g. hill or cliff roads. */
  curveRoad(pts: readonly { x: number; y: number }[], width = 2.2): void {
    this.path(pts, width + 0.6, C.curb);
    this.path(pts, width, C.road);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 1.6);
      for (let k = 0; k < n; k += 2) {
        const t0 = k / n;
        const t1 = Math.min(1, (k + 0.6) / n);
        this.pen.line(this.pen.p(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0), this.pen.p(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1), C.mark, 1.6 * OUT);
      }
      this.reserve({ x0: Math.min(a.x, b.x) - width / 2, y0: Math.min(a.y, b.y) - width / 2, x1: Math.max(a.x, b.x) + width / 2, y1: Math.max(a.y, b.y) + width / 2 });
    }
    this.walk(pts.map((q) => ({ x: q.x, y: q.y })), 1);
  }

  /**
   * Sea along the BACK edge with a wavy, noise-driven shoreline: deep water,
   * shallows, surf and a beach of varying width. Returns the shoreline.
   */
  coast(base: number, amp: number, beach: number): (x: number) => number {
    const n = this.noise;
    const edge = (x: number) => base + (fbm(n, x * 0.05, 11.3) - 0.5) * 2 * amp + Math.sin(x * 0.09) * amp * 0.4;
    const beachW = (x: number) => beach * (0.6 + fbm(n, x * 0.08, 41.7) * 0.8);
    const top = () => WORLD.y0;
    this.band(WORLD.x0, WORLD.x1, top, (x) => edge(x) - 4, C.seaDeep);
    this.band(WORLD.x0, WORLD.x1, (x) => edge(x) - 4.2, (x) => edge(x) - 1.6, C.sea);
    this.band(WORLD.x0, WORLD.x1, (x) => edge(x) - 1.8, (x) => edge(x), C.shallow);
    if (beach > 0) this.band(WORLD.x0, WORLD.x1, (x) => edge(x) - 0.05, (x) => edge(x) + beachW(x), C.sand);
    this.band(WORLD.x0, WORLD.x1, (x) => edge(x) - 0.3, (x) => edge(x) + 0.15, C.foam, 0.75, 0.5);
    for (let i = 0; i < 160; i++) {
      const x = this.range(WORLD.x0, WORLD.x1 - 1);
      const y = this.range(WORLD.y0, edge(x) - 2.5);
      this.pen.quad(x, y, x + this.range(0.5, 1.1), y + 0.08, 0xbfe8f7, 0, 0.7);
    }
    if (beach > 0) {
      for (let i = 0; i < 120; i++) {
        const x = this.range(WORLD.x0, WORLD.x1);
        const y = edge(x) + this.range(0.6, beachW(x));
        this.pen.quad(x, y, x + 0.18, y + 0.18, 0xe6cc8e);
      }
    }
    if (beach > 0) {
      for (let x = WORLD.x0 + 4; x < WORLD.x1 - 4; x += this.range(6, 10)) {
        this.spot(x, edge(x) + beachW(x) * 0.45, 2.2, 1 + Math.floor(this.rand() * 3), this.rand() < 0.3 ? "sit" : "wander");
      }
      this.life.birds = "camar";
    }
    return (x: number) => edge(x) + (beach > 0 ? beachW(x) : 0);
  }

  /**
   * River meandering along gy around x = cx (or along gx around y = cx when
   * `axis` is "x"). Returns the centre line so bridges can be placed on it.
   */
  river(cx: number, width: number, amp: number, axis: "x" | "y" = "y", water = 0x5fb2d9): (a: number) => number {
    const n = this.noise;
    const center = (y: number) => cx + Math.sin(y * 0.11) * amp + (fbm(n, 3.1, y * 0.07) - 0.5) * amp * 1.4;
    const wAt = (y: number) => width * (0.8 + fbm(n, 9.4, y * 0.1) * 0.5);
    // (u across, v along) → grid
    const G = (u: number, v: number) => (axis === "y" ? this.pen.p(u, v) : this.pen.p(v, u));
    const [v0, v1] = axis === "y" ? [WORLD.y0, WORLD.y1] : [WORLD.x0, WORLD.x1];
    const pts = (off: number, sign: number) => {
      const out: ScreenPt[] = [];
      for (let v = v0; v <= v1; v += 1) out.push(G(center(v) + sign * (wAt(v) / 2 + off), v));
      return out;
    };
    // a grassy verge, the concrete embankment (turap) with its coping, the
    // retaining wall dropping to the water, then the water: darker along the
    // banks, lighter mid-channel, with drifting ripple streaks
    this.pen.poly([...pts(0.75, -1), ...pts(0.75, 1).reverse()], shade(this.base, 0.9));
    this.pen.poly([...pts(0.5, -1), ...pts(0.5, 1).reverse()], 0xcfc8b6);
    this.pen.poly([...pts(0.42, -1), ...pts(0.42, 1).reverse()], 0xe6e0d0);
    this.pen.poly([...pts(0.3, -1), ...pts(0.3, 1).reverse()], 0x9a9384);
    this.pen.poly([...pts(0.06, -1), ...pts(0.06, 1).reverse()], 0x7f7a6e);
    this.pen.poly([...pts(0, -1), ...pts(0, 1).reverse()], shade(water, 0.86));
    this.pen.poly([...pts(-0.25, -1), ...pts(-0.25, 1).reverse()], water);
    this.pen.poly([...pts(-0.28 * width, -1), ...pts(-0.28 * width, 1).reverse()], shade(water, 1.07));
    // wall joints along the embankment
    for (let v = v0; v < v1; v += 1.6) {
      for (const sign of [-1, 1]) {
        const u0 = center(v) + sign * (wAt(v) / 2 + 0.06);
        const u1 = center(v) + sign * (wAt(v) / 2 + 0.3);
        const [a, b] = sign < 0 ? [u1, u0] : [u0, u1];
        if (axis === "y") this.pen.quad(a, v, b, v + 0.05, 0x6f6a60, 0, 0.8);
        else this.pen.quad(v, a, v + 0.05, b, 0x6f6a60, 0, 0.8);
      }
    }
    for (let i = 0; i < 90; i++) {
      const v = this.range(v0, v1);
      const u = center(v) + this.range(-0.32, 0.32) * wAt(v);
      const len = this.range(0.4, 1.1);
      if (axis === "y") this.pen.quad(u, v, u + 0.08, v + len, shade(water, 1.3), 0, 0.7);
      else this.pen.quad(v, u, v + len, u + 0.08, shade(water, 1.3), 0, 0.7);
    }
    for (let v = v0; v < v1; v += 1) {
      const a = center(v) - wAt(v) / 2 - 0.8;
      const b = center(v) + wAt(v) / 2 + 0.8;
      this.reserve(axis === "y" ? { x0: a, y0: v, x1: b, y1: v + 1 } : { x0: v, y0: a, x1: v + 1, y1: b });
    }
    return center;
  }

  /**
   * Road bridges wherever a road along gy crosses a river along gx (call after
   * roads()): a parapet on each side of the pavements, the near one showing
   * the deck's edge over the water.
   */
  roadBridges(center: (x: number) => number): void {
    const len = 6;
    for (const sg of this.segs) {
      if (sg.axis !== "y" || sg.kind === "plaza") continue;
      const c = center((sg.c0 + sg.c1) / 2);
      if (c - len / 2 < sg.from || c + len / 2 > sg.to) continue;
      this.over("pagar_jembatan", sg.c0 - 1.15, c - len / 2);
      this.over("pagar_jembatan_tepi", sg.c1 + 0.85, c - len / 2);
    }
  }

  /**
   * Road bridges over a straight canal along gy (call after roads()): every
   * road along gx crossing [x0, x1] gets a parapet on each side, mirrored to
   * run along gx; the near one shows the deck's edge over the water.
   */
  canalBridges(x0: number, x1: number): void {
    const len = 5;
    const bx = (x0 + x1) / 2 - len / 2;
    for (const sg of this.segs) {
      if (sg.axis !== "x" || sg.kind === "plaza" || sg.from > x0 || sg.to < x1) continue;
      this.over("pagar_jembatan_5", bx, sg.c0 - 1.15, { flip: true });
      this.over("pagar_jembatan_tepi_5", bx, sg.c1 + 0.85, { flip: true });
    }
  }

  /** A straight canal along gy between stone embankments with a promenade edge. */
  canal(x0: number, x1: number, from: number = WORLD.y0, to: number = WORLD.y1): void {
    this.fill({ x0: x0 - 0.35, y0: from, x1: x1 + 0.35, y1: to }, 0xb9b2a2);
    this.fill({ x0: x0 - 0.12, y0: from, x1: x1 + 0.12, y1: to }, 0x8a8478);
    this.fill({ x0, y0: from, x1, y1: to }, 0x4f9fbf);
    for (let i = 0; i < (to - from) * 1.2; i++) {
      const y = this.range(from, to - 1);
      const x = this.range(x0 + 0.3, x1 - 0.6);
      this.pen.quad(x, y, x + 0.12, y + this.range(0.5, 1.1), 0x8fd0e8, 0, 0.8);
    }
    for (let y = from; y < to; y += 2.5) {
      for (const x of [x0 - 0.3, x1 + 0.1]) this.pen.quad(x, y, x + 0.2, y + 0.2, 0x6b6458);
    }
    this.reserve({ x0: x0 - 0.4, y0: from, x1: x1 + 0.4, y1: to });
  }

  /** Reserve ground along a polyline so trees and buildings keep off it. */
  reservePath(pts: readonly { x: number; y: number }[], width: number, open = false): void {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.6);
      for (let k = 0; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n;
        const y = a.y + ((b.y - a.y) * k) / n;
        this.reserve({ x0: x - width / 2, y0: y - width / 2, x1: x + width / 2, y1: y + width / 2 }, open);
      }
    }
  }

  /** A paved footpath through a park: drawn, kept clear and walked by townsfolk. */
  footpath(pts: readonly { x: number; y: number }[], width: number, color = C.plaza, weight = 2): void {
    this.path(pts, width, color);
    this.reservePath(pts, width + 0.4, true);
    this.walk(pts.map((p) => ({ x: p.x, y: p.y })), weight);
  }

  /** A run of fence segments along gx or gy, leaving gaps (gates) open. */
  fence(axis: "x" | "y", at: number, from: number, to: number, gaps: readonly (readonly [number, number])[] = [], keys: readonly [string, string] = ["pagar_monas_x", "pagar_monas_y"]): void {
    const len = this.fp(keys[0], false).w;
    for (let a = from; a + len <= to + 0.01; a += len) {
      if (gaps.some(([g0, g1]) => a < g1 && a + len > g0)) {
        // shorten around the gap with single posts so the opening reads as a gate
        continue;
      }
      if (axis === "x") this.over(keys[0], a, at);
      else this.over(keys[1], at, a);
    }
    this.reserve(axis === "x" ? { x0: from, y0: at, x1: to, y1: at + 0.3 } : { x0: at, y0: from, x1: at + 0.3, y1: to });
  }

  /** Trees planted in a straight row (boulevard or park allée). */
  treeRow(axis: "x" | "y", at: number, from: number, to: number, step: number, keys: readonly string[], scale = 1): void {
    for (let a = from; a <= to; a += step) {
      const [x, y] = axis === "x" ? [a, at] : [at, a];
      if (!this.isFree({ x0: x - 0.3, y0: y - 0.3, x1: x + 0.3, y1: y + 0.3 })) continue;
      this.tree(keys, x, y, scale);
      this.reserve({ x0: x - 0.4, y0: y - 0.4, x1: x + 0.4, y1: y + 0.4 });
    }
  }

  /** An at-grade railway along gy: ballast, sleepers and two rails. */
  rails(x0: number, from: number, to: number): void {
    // a 3.5 m track bed: ballast, sleepers every ~0.6 m and two rails 1.07 m apart
    const w = 3.5 * PER_M;
    this.fill({ x0, y0: from, x1: x0 + w, y1: to }, 0x9a8f7e);
    for (let y = from; y < to; y += 0.12) this.pen.quad(x0 + 0.06, y, x0 + w - 0.06, y + 0.04, 0x7a5a3c);
    for (const x of [x0 + w / 2 - 0.107, x0 + w / 2 + 0.107]) this.pen.quad(x, from, x + 0.012, to, 0xc4ccd5);
    this.reserve({ x0, y0: from, x1: x0 + w, y1: to });
  }

  /** Sagging cables between screen points at height z (gondola, power). */
  cable(pts: readonly { x: number; y: number }[], z: number, sag = 14, color = 0x2d2a3e, width = 1.6): void {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      const wa = toWorld(a.x, a.y);
      const wb = toWorld(b.x, b.y);
      const sa = toScreen(wa.x, wa.y, z);
      const sb = toScreen(wb.x, wb.y, z);
      const g = this.scene.add.graphics().setDepth(depthAt((wa.x + wb.x) / 2, (wa.y + wb.y) / 2, 50));
      g.lineStyle(width, color, 0.85);
      g.beginPath();
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        const px = sa.x + (sb.x - sa.x) * t;
        const py = sa.y + (sb.y - sa.y) * t + Math.sin(t * Math.PI) * sag;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();
      this.objs.push(g);
    }
  }

  /**
   * A string of red lanterns (lampion) slung across a street between two
   * points at height z, as over Glodok's lanes at Imlek.
   */
  lanternString(a: { x: number; y: number }, b: { x: number; y: number }, z: number, n = 7): void {
    const wa = toWorld(a.x, a.y);
    const wb = toWorld(b.x, b.y);
    const sa = toScreen(wa.x, wa.y, z);
    const sb = toScreen(wb.x, wb.y, z);
    const sag = 18;
    const g = this.scene.add.graphics().setDepth(depthAt((wa.x + wb.x) / 2, (wa.y + wb.y) / 2, 60));
    const at = (t: number) => ({ x: sa.x + (sb.x - sa.x) * t, y: sa.y + (sb.y - sa.y) * t + Math.sin(t * Math.PI) * sag });
    g.lineStyle(1.4, 0x3a2418, 0.9);
    g.beginPath();
    for (let k = 0; k <= 12; k++) {
      const p = at(k / 12);
      if (k === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.strokePath();
    for (let i = 1; i <= n; i++) {
      const p = at(i / (n + 1));
      g.fillStyle(0x3a2418, 1);
      g.fillRect(p.x - 0.6, p.y, 1.2, 6);
      g.fillStyle(0xd9312d, 1);
      g.fillEllipse(p.x, p.y + 14, 14, 16);
      g.fillStyle(0xff6a5a, 0.8);
      g.fillEllipse(p.x - 2.5, p.y + 12, 4, 8);
      g.fillStyle(0xf0c04a, 1);
      g.fillRect(p.x - 4, p.y + 5, 8, 2.5);
      g.fillRect(p.x - 4, p.y + 21, 8, 2.5);
      g.fillRect(p.x - 0.6, p.y + 23, 1.2, 5);
    }
    // the poles at each end
    for (const [w, s] of [[wa, sa], [wb, sb]] as const) {
      const base = toScreen(w.x, w.y);
      const pole = this.scene.add.graphics().setDepth(depthAt(w.x, w.y, 2));
      pole.fillStyle(0x5a3b28, 1);
      pole.fillRect(base.x - 1.5, s.y, 3, base.y - s.y);
      this.objs.push(pole);
    }
    this.objs.push(g);
  }

  /** A lane that only one vehicle kind uses (busway). */
  busLane(axis: "x" | "y", at: number, dir: 1 | -1, from: number, to: number, kind: string): void {
    this.lanes.push({ axis, at, dir, from, to, kind });
  }

  /**
   * Rice paddies: irregular cells with shared jittered corners, bunds between
   * them, a mix of young green, flooded and ripening fields. `terrace` bends
   * the rows into contour-like curves.
   */
  paddies(r: Rect, terrace: number): void {
    const cw = terrace > 0.5 ? 2.6 : 3.2;
    const ch = terrace > 0.5 ? 1.8 : 2.4;
    const cols = Math.ceil((r.x1 - r.x0) / cw);
    const rows = Math.ceil((r.y1 - r.y0) / ch);
    const n = this.noise;
    const corner = (i: number, j: number) => {
      const edgeI = i === 0 || i === cols;
      const edgeJ = j === 0 || j === rows;
      const jx = edgeI ? 0 : (n(i * 1.7, j * 2.3 + 50) - 0.5) * 1.4;
      const jy = edgeJ ? 0 : (n(i * 2.9 + 20, j * 1.3) - 0.5) * 0.9 + Math.sin(i * 0.55 + j * 0.9) * terrace;
      return { x: Math.min(r.x1, r.x0 + i * cw + jx), y: Math.min(r.y1, Math.max(r.y0, r.y0 + j * ch + jy)) };
    };
    for (let i = 0; i < ((r.x1 - r.x0) * (r.y1 - r.y0)) / 140; i++) {
      this.spot(this.range(r.x0 + 1, r.x1 - 1), this.range(r.y0 + 1, r.y1 - 1), 1.4, 1 + Math.floor(this.rand() * 2), "wander", "farmer");
    }
    // Mostly young green, with neighbouring fields sharing a stage of growth
    // (noise), some flooded for planting and a few ripening gold.
    const greens = [0x9ad85a, 0xa6e06a, 0x8fd052, 0x93d45a, 0x86c84a];
    const FLOODED = 0xa8d8b0;
    const RIPE = 0xd2d46a;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const quad = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
        const t = fbm(n, i * 0.3 + 100, j * 0.3);
        const color = t < 0.3 ? FLOODED : t > 0.72 ? RIPE : (greens[Math.floor(this.rand() * greens.length)] ?? 0x9ad85a);
        this.gpoly(quad, color);
        const screen = quad.map((p) => this.pen.p(p.x, p.y));
        this.pen.outline(screen, 0x86b356, 1.2, 0.7);
        if (color === FLOODED && this.rand() < 0.5) {
          const c = { x: (quad[0]!.x + quad[2]!.x) / 2, y: (quad[0]!.y + quad[2]!.y) / 2 };
          this.pen.quad(c.x - 0.6, c.y - 0.15, c.x + 0.4, c.y + 0.05, 0xd8f2f7, 0, 0.8);
        }
      }
    }
  }

  /** Tea rows that follow the slope as wavy contour lines. */
  teaRows(r: Rect): void {
    this.fill(r, 0x9fd56f);
    for (let i = 0; i < ((r.x1 - r.x0) * (r.y1 - r.y0)) / 160; i++) {
      this.spot(this.range(r.x0 + 1, r.x1 - 1), this.range(r.y0 + 1, r.y1 - 1), 1.2, 1 + Math.floor(this.rand() * 2), "wander", "farmer");
    }
    let k = 0;
    for (let y = r.y0 - 3; y < r.y1 + 3; y += 1.05, k++) {
      const top = (x: number) => Math.max(r.y0, Math.min(r.y1, y + Math.sin(x * 0.11 + k * 0.22) * 1.6));
      const bottom = (x: number) => Math.max(r.y0, Math.min(r.y1, top(x) + 0.62));
      this.band(r.x0, r.x1, top, bottom, k % 5 === 0 ? 0x4f9a48 : 0x3f8a40, 1, 1.5);
    }
  }

  /**
   * Lowered sea on the front (+gy) and right (+gx) sides with visible cliff
   * faces. Both seas are drawn before either face so the corner stays clean.
   */
  cliffs(frontEdge: number, rightEdge: number): void {
    const drop = -70 * OUT;
    this.fill({ x0: WORLD.x0, y0: frontEdge, x1: WORLD.x1, y1: WORLD.y1 }, C.sea, 1, drop);
    this.fill({ x0: rightEdge, y0: WORLD.y0, x1: WORLD.x1, y1: WORLD.y1 }, C.sea, 1, drop);
    for (let i = 0; i < 140; i++) {
      const front = this.rand() < 0.5;
      const x = front ? this.range(WORLD.x0, WORLD.x1) : this.range(rightEdge + 1, WORLD.x1);
      const y = front ? this.range(frontEdge + 1, WORLD.y1) : this.range(WORLD.y0, WORLD.y1);
      this.pen.quad(x, y, x + 0.8, y + 0.08, 0xbfe8f7, drop, 0.7);
    }
    const face = (side: "front" | "right", edge: number, start: number, limit: number) => {
      for (let a = start; a < limit; a += 1) {
        const a1 = Math.min(limit, a + 1);
        const c = this.rand() < 0.5 ? 0xb8a98c : 0xa69878;
        if (side === "front") this.pen.leftPanel(edge, a, a1, drop, 0, c);
        else this.pen.rightPanel(edge, a, a1, drop, 0, shade(c, 0.85));
        if (this.rand() < 0.5) {
          const z = this.range(drop + 10 * OUT, -10 * OUT);
          if (side === "front") this.pen.leftPanel(edge, a, a1, z, z + 4, shade(c, 0.85));
          else this.pen.rightPanel(edge, a, a1, z, z + 4, shade(c, 0.72));
        }
      }
      for (let a = start; a < limit - 0.25; a += this.range(0.4, 1)) {
        if (side === "front") this.pen.leftPanel(edge, a, a + 0.3, drop, drop + 6, C.foam, 0.8);
        else this.pen.rightPanel(edge, a, a + 0.3, drop, drop + 6, C.foam, 0.8);
      }
    };
    face("front", frontEdge, WORLD.x0, rightEdge);
    face("right", rightEdge, WORLD.y0, frontEdge);
  }

  /** Distant mountains drawn behind the world's top edge. */
  backdrop(kind: "volcano" | "flat" | "hills", smoke = false): void {
    const g = this.scene.add.graphics().setDepth(-2_000_000);
    this.objs.push(g);
    // distant hills, sized for a world a few hundred metres across
    const top = toScreen(WORLD_M.x0, WORLD_M.y0);
    const S = OUT;
    const cx = top.x + 300 * S;
    const base = top.y + 220 * S;
    const ridge = (x0: number, x1: number, h: number, color: number, seed: number) => {
      const pts: { x: number; y: number }[] = [{ x: x0, y: base }];
      const n = makeNoise(seed);
      for (let x = x0; x <= x1; x += 40 * S) {
        const t = (x - x0) / (x1 - x0);
        const env = Math.sin(t * Math.PI);
        pts.push({ x, y: base - env * h * (0.75 + fbm(n, (x / S) * 0.004, 0.5) * 0.5) });
      }
      pts.push({ x: x1, y: base });
      g.fillStyle(color, 1);
      g.fillPoints(pts, true);
    };
    ridge(cx - 1900 * S, cx + 2000 * S, 220 * S, 0xa9c99a, 5);
    if (kind === "hills") {
      ridge(cx - 1400 * S, cx + 300 * S, 330 * S, 0x8fae7c, 8);
      ridge(cx - 300 * S, cx + 1500 * S, 380 * S, 0x7f9c6a, 9);
      return;
    }
    const peak = (kind === "flat" ? 300 : 540) * S;
    const half = (kind === "flat" ? 1100 : 900) * S;
    const flatTop = (kind === "flat" ? 260 : 36) * S;
    const px = cx + 100 * S;
    const slope = (side: number) => {
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const x = px + side * (flatTop + (half - flatTop) * t);
        const y = base - peak * Math.pow(1 - t, 1.6) - (1 - t) * t * 30 * S * Math.sin(i * 1.7);
        pts.push({ x, y });
      }
      return pts;
    };
    const left = slope(-1);
    const right = slope(1);
    g.fillStyle(0x7f9c6a, 1);
    g.fillPoints([...left.reverse(), ...right, { x: px + half, y: base }, { x: px - half, y: base }], true);
    g.fillStyle(0x6a8757, 1);
    g.fillPoints([{ x: px + flatTop, y: base - peak }, ...right.slice(1), { x: px + 120 * S, y: base }], true);
    if (kind === "volcano") {
      g.fillStyle(0x8a8478, 1);
      g.fillPoints([{ x: px - flatTop - 60 * S, y: base - peak + 70 * S }, { x: px - flatTop, y: base - peak }, { x: px + flatTop, y: base - peak }, { x: px + flatTop + 70 * S, y: base - peak + 80 * S }], true);
    }
    if (smoke) {
      g.fillStyle(0xffffff, 0.75);
      g.fillCircle(px + 20 * S, base - peak - 40 * S, 40 * S);
      g.fillCircle(px + 70 * S, base - peak - 100 * S, 56 * S);
      g.fillCircle(px + 140 * S, base - peak - 170 * S, 70 * S);
    }
  }

  // ----------------------------------------------------------- objects

  /** A prop at its ground point, optionally scaled, mirrored and tinted. */
  place(key: string, gx: number, gy: number, o: { bias?: number; scale?: number; flip?: boolean; tint?: number; force?: boolean } = {}): void {
    // Props never stand inside a building, on a carriageway or in water, nor on
    // top of another prop (`force` skips the check for deliberate placements).
    if (!o.force) {
      const fp = FOOTPRINT.get(key);
      const k = sizeOf(key) * PER_M * (o.scale ?? 1);
      const side = BIG_PROPS[key];
      const box = fp
        ? { x0: gx, y0: gy, x1: gx + fp.w * k, y1: gy + fp.d * k }
        : side !== undefined
          ? { x0: gx - (side * k) / 2, y0: gy - (side * k) / 2, x1: gx + (side * k) / 2, y1: gy + (side * k) / 2 }
          : { x0: gx - 0.14, y0: gy - 0.14, x1: gx + 0.14, y1: gy + 0.14 };
      if (!this.propFree(box)) return;
      this.props.push(box);
    }
    if (key === "gerobak" || key.startsWith("tenda_")) {
      // a food stall: steam rising and a couple of customers chatting
      this.life.smoke.push({ x: gx, y: gy });
      this.spot(gx + 0.25, gy + 0.25, 0.2, 1 + Math.floor(this.rand() * 2), this.rand() < 0.3 ? "sit" : "idle");
    }
    // footprint assets (stalls, tents) and big rides are drawn sliced, like buildings
    const big = BIG_PROPS[key];
    if (FOOTPRINT.has(key) || big !== undefined) {
      const k = sizeOf(key) * PER_M * (o.scale ?? 1);
      const side = big ?? 0;
      this.put(key, gx - (side * k) / 2, gy - (side * k) / 2, { ...o, centre: big !== undefined });
      return;
    }
    const p = toWorld(gx, gy);
    const s = toScreen(p.x, p.y);
    const img = placeAsset(this.scene, key, s.x, s.y).setDepth(depthAt(p.x, p.y, o.bias ?? 0));
    if (o.scale !== undefined) img.setScale(img.scaleX * o.scale);
    if (o.flip) img.setFlipX(true);
    if (o.tint !== undefined) img.setTint(o.tint);
    this.objs.push(img);
  }

  /** A tree with natural size/mirror/tint variation. */
  tree(keys: readonly string[], gx: number, gy: number, scale = 1): void {
    this.place(this.pick(keys), gx, gy, {
      scale: scale * this.range(0.8, 1.2),
      flip: this.rand() < 0.5,
      tint: this.pick([0xffffff, 0xf2fff0, 0xeef8e8, 0xffffff]),
    });
  }

  /**
   * Place a footprint building with its back corner at (bx, by). Mirroring
   * swaps the footprint (the building then faces +gx instead of +gy).
   */
  building(key: string, bx: number, by: number, o: { flip?: boolean; tint?: number; optional?: boolean } = {}): boolean {
    const ok = this.tryBuild(key, bx, by, o);
    if (!ok && !o.optional) this.missed.push(`${key}@${bx.toFixed(1)},${by.toFixed(1)}`);
    return ok;
  }

  /** Like building(), but a blocked spot is expected (used by the fillers). */
  private tryBuild(key: string, bx: number, by: number, o: { flip?: boolean; tint?: number } = {}): boolean {
    if (!FOOTPRINT.has(key)) return false;
    const { w, d } = this.fp(key, Boolean(o.flip));
    const r = { x0: bx, y0: by, x1: bx + w, y1: by + d };
    if (!this.isFree(r)) return false;
    this.reserve(r);
    this.put(key, bx, by, o);
    return true;
  }

  /**
   * Place a footprint asset without checking or reserving the ground: for
   * things raised above it (viaducts, toll roads, bridges, gates over a road)
   * or standing in water.
   */
  over(key: string, bx: number, by: number, o: { flip?: boolean; tint?: number; bias?: number } = {}): void {
    this.put(key, bx, by, o);
  }

  /**
   * Draw an asset as a few vertical slices, each sorted by the point of the
   * footprint's front edge directly below it. One depth for a whole building
   * can't be right for a wide or deep footprint (someone on the pavement in
   * front of the left end of a shop row would sort behind the row's front
   * corner and vanish under it); per-slice depths keep anything standing in
   * front of a façade in front, and anything behind it behind.
   *
   * (bx, by) is the footprint's back corner in layout tiles. Props with a
   * `centre` anchor (big rides) use a square footprint of BIG_PROPS[key] drawn
   * tiles centred on their anchor.
   */
  private put(key: string, bx: number, by: number, o: { flip?: boolean; tint?: number; bias?: number; scale?: number; centre?: boolean }): void {
    const bias = o.bias ?? -20;
    const bob = key.startsWith("perahu") || key.startsWith("ship_") || key.startsWith("yacht");
    const flip = o.flip === true;
    const scale = o.scale ?? 1;
    const fpD = FOOTPRINT.get(key);
    const side = BIG_PROPS[key] ?? 1;
    const [w, d] = o.centre || !fpD ? [side, side] : flip ? [fpD.d, fpD.w] : [fpD.w, fpD.d];
    const k = sizeOf(key) * PER_M * scale;
    // the image anchor: a building's back corner, or a prop's centre
    const ax = o.centre ? bx + (side * k) / 2 : bx;
    const ay = o.centre ? by + (side * k) / 2 : by;
    for (const sl of depthSlices(w, d)) {
      const p = toWorld(ax, ay);
      const s = toScreen(p.x, p.y);
      const img = placeAsset(this.scene, key, s.x, s.y);
      const spec = ASSET_BY_KEY.get(key);
      if (flip && spec) {
        // a mirrored texture rather than flipX: Phaser misplaces crops of flipped images
        img.setTexture(mirroredTexture(this.scene, key));
        img.setOrigin((spec.w - spec.ax) / spec.w, spec.ay / spec.h);
      }
      if (scale !== 1) img.setScale(img.scaleX * scale);
      const f = toWorld(bx + sl.front.x * k, by + sl.front.y * k);
      img.setDepth(depthAt(f.x, f.y, bias));
      cropColumns(img, key, sl.c0, sl.c1, flip);
      if (o.tint !== undefined) img.setTint(o.tint);
      this.objs.push(img);
      if (bob) this.life.bob.push(img);
    }
  }

  /** Footprint of a key in layout tiles (real size), after an optional mirror. */
  private fp(key: string, flip: boolean): { w: number; d: number } {
    const fp = FOOTPRINT.get(key) ?? { w: 2, d: 2 };
    const k = sizeOf(key) * PER_M;
    return flip ? { w: fp.d * k, d: fp.w * k } : { w: fp.w * k, d: fp.d * k };
  }

  /** Trees clumped by noise, thinner at the edges, never on taken ground. */
  forest(r: Rect, keys: readonly string[], density: number, scale = 1): void {
    const n = this.noise;
    // Bigger trees are spaced further apart, which also keeps object counts sane.
    const step = 1.3 * Math.max(1, scale);
    for (let x = r.x0; x < r.x1; x += step) {
      for (let y = r.y0; y < r.y1; y += step) {
        const gx = x + this.range(-0.5, 0.5);
        const gy = y + this.range(-0.5, 0.5);
        const v = fbm(n, gx * 0.12, gy * 0.12);
        if (v < 1 - density || this.rand() > 0.85) continue;
        if (!this.isFree({ x0: gx - 0.3, y0: gy - 0.3, x1: gx + 0.3, y1: gy + 0.3 })) continue;
        this.tree(keys, gx, gy, scale);
      }
    }
  }

  /** A row of power poles with sagging cables between them (tiang listrik), ~40 m apart. */
  powerLine(y: number, x0: number, x1: number): void {
    const poles: number[] = [];
    for (let x = x0; x < x1; x += this.range(7, 9)) {
      if ((x > -8 && x < -1) || (x > 35 && x < 42)) continue;
      poles.push(x);
      this.place("tiang_listrik", x, y);
    }
    // cross-arm height and spread follow the pole's real size
    const k = sizeOf("tiang_listrik");
    for (let i = 0; i < poles.length - 1; i++) {
      const x0p = poles[i] as number;
      const x1p = poles[i + 1] as number;
      if (Math.abs(x1p - x0p) > 10) continue;
      const pa = toWorld(x0p, y);
      const pb = toWorld(x1p, y);
      const a = toScreen(pa.x, pa.y);
      const b = toScreen(pb.x, pb.y);
      const g = this.scene.add.graphics().setDepth(depthAt((pa.x + pb.x) / 2, pa.y, -1));
      g.lineStyle(1.6, 0x2d2a3e, 0.75);
      for (const dx of [-16, -6, 6, 16]) {
        g.beginPath();
        for (let q = 0; q <= 12; q++) {
          const t = q / 12;
          const px = a.x + dx * k + (b.x - a.x) * t;
          const py = a.y - 106 * k + (b.y - a.y) * t + Math.sin(t * Math.PI) * 9 * k;
          if (q === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.strokePath();
      }
      this.objs.push(g);
    }
  }
  /** Scatter props at random free spots. */
  scatter(r: Rect, keys: readonly string[], count: number, scale = 1): void {
    for (let i = 0; i < count; i++) {
      const x = this.range(r.x0, r.x1);
      const y = this.range(r.y0, r.y1);
      if (!this.isFree({ x0: x - 0.3, y0: y - 0.3, x1: x + 0.3, y1: y + 0.3 })) continue;
      this.place(this.pick(keys), x, y, { scale: scale * this.range(0.85, 1.15), flip: this.rand() < 0.5 });
    }
  }

  /** Buildings scattered with jitter (towers, villas) instead of strict rows. */
  cluster(r: Rect, keys: readonly string[], tries: number, gap = 1): void {
    for (let i = 0; i < tries; i++) {
      const key = this.pick(keys);
      const flip = this.rand() < 0.5;
      const fp = this.fp(key, flip);
      const bx = this.range(r.x0, r.x1 - fp.w);
      const by = this.range(r.y0, r.y1 - fp.d);
      if (!this.isFree({ x0: bx - gap, y0: by - gap, x1: bx + fp.w + gap, y1: by + fp.d + gap })) continue;
      this.tryBuild(key, bx, by, { flip, tint: this.pick(TINTS) });
    }
  }

  /** A row of shops along a road edge (`side` is where the road is). */
  frontage(r: Rect, side: "y1" | "x1" | "y0" | "x0", keys: readonly string[], fill = 0.85, gap: readonly [number, number] = [0.1, 0.8]): void {
    const alongX = side === "y1" || side === "y0";
    const flip = !alongX;
    const end = alongX ? r.x1 : r.y1;
    // pick a building that fits the room left on the row (a big one shouldn't end the row early)
    const fitting = (room: number): string | null => {
      for (let k = 0; k < 6; k++) {
        const key = this.pick(keys);
        const fp = this.fp(key, flip);
        if ((alongX ? fp.w : fp.d) <= room && (alongX ? fp.d : fp.w) <= (alongX ? r.y1 - r.y0 : r.x1 - r.x0)) return key;
      }
      return null;
    };
    let a = (alongX ? r.x0 : r.y0) + this.range(0, 0.6);
    while (a < end) {
      const key = fitting(end - a);
      if (!key) break;
      const fp = this.fp(key, flip);
      const len = alongX ? fp.w : fp.d;
      if (this.rand() >= fill) {
        a += len * 0.6;
        continue;
      }
      let ok: boolean;
      if (alongX) {
        const y = side === "y1" ? r.y1 - fp.d - this.range(0, 0.3) : r.y0 + this.range(0, 0.3);
        ok = this.tryBuild(key, a, y, { tint: this.pick(TINTS) });
        if (ok && side === "y1") {
          for (let m = 0; m < Math.floor(this.rand() * 3); m++) this.place(`motor_${Math.floor(this.rand() * 3)}_y`, a + 0.4 + m * 0.5, r.y1 + 0.35);
          if (this.rand() < 0.4) this.spot(a + fp.w / 2, r.y1 + 0.5, 0.5, 1, "idle");
        }
      } else {
        const x = side === "x1" ? r.x1 - fp.w - this.range(0, 0.3) : r.x0 + this.range(0, 0.3);
        ok = this.tryBuild(key, x, a, { flip: true, tint: this.pick(TINTS) });
        if (ok && side === "x1") {
          for (let m = 0; m < Math.floor(this.rand() * 3); m++) this.place(`motor_${Math.floor(this.rand() * 3)}_x`, r.x1 + 0.35, a + 0.4 + m * 0.5);
        }
      }
      // built: step past it; blocked (a lane, a corner house): edge forward a little and try again
      a += ok ? len + this.range(gap[0], gap[1]) : 0.5;
    }
  }


  /**
   * An organised city block between streets: its ground, an unbroken row of
   * buildings along each listed street edge (façades to the street, as Jakarta
   * shop rows stand), then the interior filled with gang-lane housing.
   * Edges are filled in order, so list the most important street first.
   */
  block(
    r: Rect,
    o: {
      ground?: number;
      edges?: readonly { side: "y1" | "x1" | "y0" | "x0"; keys: readonly string[]; fill?: number }[];
      inner?: NeighbourhoodOpts;
      trees?: readonly string[];
    },
  ): void {
    if (o.ground !== undefined) this.fill(r, o.ground);
    // a paved forecourt (teras toko) where each shop row meets the pavement: parking for motorbikes, a step up to the shops
    for (const e of o.edges ?? []) {
      const d = 0.7;
      const strip = e.side === "y1" ? { ...r, y0: r.y1 - d } : e.side === "y0" ? { ...r, y1: r.y0 + d } : e.side === "x1" ? { ...r, x0: r.x1 - d } : { ...r, x1: r.x0 + d };
      this.fill(strip, 0xcfcbc0);
      this.fill({ x0: strip.x0 + 0.05, y0: strip.y0 + 0.05, x1: strip.x1 - 0.05, y1: strip.y1 - 0.05 }, 0xdedad0);
    }
    const ri = { x0: r.x0 + 0.12, y0: r.y0 + 0.12, x1: r.x1 - 0.12, y1: r.y1 - 0.12 };
    // lanes first, so the shop rows leave a gap where each lane meets the road
    const clear: Partial<Record<"x0" | "y0" | "x1" | "y1", number>> = {};
    for (const e of o.edges ?? []) clear[e.side] = 3.6;
    const grid = o.inner ? this.laneGrid(ri, o.inner, clear) : null;
    // shops stand behind their forecourt
    for (const e of o.edges ?? []) {
      const rf = { ...ri };
      rf[e.side] += e.side === "x0" || e.side === "y0" ? 0.6 : -0.6;
      this.frontage(rf, e.side, e.keys, e.fill ?? 0.97, [0.03, 0.25]);
    }
    if (o.inner && grid) this.parcels(o.inner, grid);
    if (o.trees) this.forest(ri, o.trees, 0.3);
  }

  /** Trees planted on a regular grid (park lawns, avenues), skipping anything in the way. */
  grove(r: Rect, keys: readonly string[], step = 2.6, jitter = 0.25): void {
    for (let x = r.x0 + step / 2; x < r.x1; x += step) {
      for (let y = r.y0 + step / 2; y < r.y1; y += step) {
        const gx = x + this.range(-jitter, jitter);
        const gy = y + this.range(-jitter, jitter);
        if (!this.isFree({ x0: gx - 0.4, y0: gy - 0.4, x1: gx + 0.4, y1: gy + 0.4 })) continue;
        this.tree(keys, gx, gy);
      }
    }
  }

  /**
   * An organic neighbourhood: gang lanes at irregular spacing, blocks split
   * into parcels with houses (mirrored, tinted, set back by different amounts),
   * yards, empty lots and clumps of trees.
   */
  neighbourhood(r: Rect, o: NeighbourhoodOpts): void {
    this.parcels(o, this.laneGrid(r, o));
  }

  /** The gang lanes of a neighbourhood: drawn, reserved and walked; returns the parcel grid lines. */
  laneGrid(r: Rect, o: NeighbourhoodOpts, clear: { x0?: number; y0?: number; x1?: number; y1?: number } = {}): { xs: number[]; ys: number[] } {
    const xs: number[] = [r.x0];
    const ys: number[] = [r.y0];
    if (o.lanes !== false) {
      const lane = o.laneColor ?? C.gang;
      // a paved gang: a darker kerb line each side of a lighter concrete strip
      const paveLane = (q: Rect) => {
        this.fill(q, shade(lane, 0.86));
        this.fill(q.x1 - q.x0 < q.y1 - q.y0 ? { ...q, x0: q.x0 + 0.06, x1: q.x1 - 0.06 } : { ...q, y0: q.y0 + 0.06, y1: q.y1 - 0.06 }, lane);
      };
      // lanes never run along a shop row (`clear` keeps them off those strips); cross lanes still reach the road through it
      for (let x = r.x0 + (clear.x0 ?? 0) + this.range(5, 9); x < r.x1 - (clear.x1 ?? 0) - 4; x += this.range(8, 12)) {
        const y0 = this.rand() < 0.25 ? r.y0 + this.range(3, (r.y1 - r.y0) / 2) : r.y0;
        paveLane({ x0: x, y0, x1: x + GANG, y1: r.y1 });
        this.reserve({ x0: x, y0, x1: x + GANG, y1: r.y1 });
        this.walk([{ x: x + GANG / 2, y: y0 + 0.5 }, { x: x + GANG / 2, y: r.y1 - 0.5 }], 1);
        xs.push(x + GANG);
        if (o.props && o.props.length > 0 && this.rand() < 0.7) this.place(this.pick(o.props), x + GANG / 2, this.range(y0 + 1, r.y1 - 1));
      }
      for (let y = r.y0 + (clear.y0 ?? 0) + this.range(5, 8); y < r.y1 - (clear.y1 ?? 0) - 4; y += this.range(7, 10)) {
        paveLane({ x0: r.x0, y0: y, x1: r.x1, y1: y + GANG });
        this.reserve({ x0: r.x0, y0: y, x1: r.x1, y1: y + GANG });
        this.walk([{ x: r.x0 + 0.5, y: y + GANG / 2 }, { x: r.x1 - 0.5, y: y + GANG / 2 }], 1);
        if (this.rand() < 0.6) this.critters(this.range(r.x0 + 2, r.x1 - 2), y + GANG / 2, 1.5, 2 + Math.floor(this.rand() * 3), "ayam");
        if (this.rand() < 0.4) this.critters(this.range(r.x0 + 2, r.x1 - 2), y + GANG / 2, 1.2, 1, "kucing");
        if (this.rand() < 0.5) this.spot(this.range(r.x0 + 2, r.x1 - 2), y + GANG / 2, 0.5, 2, "idle");
        ys.push(y + GANG);
      }
    }
    xs.push(r.x1);
    ys.push(r.y1);
    xs.sort((a, b) => a - b);
    ys.sort((a, b) => a - b);
    return { xs, ys };
  }

  /** Fill the parcels between lanes with houses, empty lots and yard trees. */
  parcels(o: NeighbourhoodOpts, grid: { xs: number[]; ys: number[] }): void {
    const density = o.density ?? 0.8;
    const { xs, ys } = grid;

    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < ys.length - 1; j++) {
        const bx0 = xs[i]! + 0.2;
        const bx1 = xs[i + 1]! - 0.2;
        const by0 = ys[j]! + 0.2;
        const by1 = ys[j + 1]! - 0.2;
        if (bx1 - bx0 < 2 || by1 - by0 < 2) continue;
        // houses first line the lanes round the parcel, then the middle fills in
        if (o.homes.length > 0) {
          const cell = { x0: bx0, y0: by0, x1: bx1, y1: by1 };
          for (const side of ["y1", "x1", "y0", "x0"] as const) this.frontage(cell, side, o.homes, density, [0.2, 0.55]);
        }
        if (o.specials && o.specials.length > 0 && this.rand() < 0.12) {
          const key = this.pick(o.specials);
          const fp = this.fp(key, false);
          if (fp.w <= bx1 - bx0 && fp.d <= by1 - by0) this.tryBuild(key, bx0 + this.range(0, bx1 - bx0 - fp.w), by0 + this.range(0, by1 - by0 - fp.d));
        }
        let y = by0;
        while (y < by1 - 1.5) {
          let x = bx0;
          let rowD = 2;
          while (x < bx1 - 1.5) {
            const roll = this.rand();
            if (roll < density) {
              const key = this.pick(o.homes);
              const flip = this.rand() < 0.5;
              const fp = this.fp(key, flip);
              if (x + fp.w <= bx1 && y + fp.d <= by1) {
                // a small set-back variation only: big jitter pushed one house's walls over the next one's yard
                const jy = this.range(0, 0.15);
                if (this.tryBuild(key, x, Math.min(by1 - fp.d, y + jy), { flip, tint: this.pick(TINTS) })) {
                  rowD = Math.max(rowD, fp.d + jy);
                  x += fp.w + this.range(0.35, 0.9);
                  continue;
                }
              }
              x += 1;
            } else if (roll < density + 0.12) {
              // empty lot: bare earth or long grass, maybe a tree
              const w = this.range(1.6, 2.8);
              this.fill({ x0: x, y0: y, x1: Math.min(bx1, x + w), y1: Math.min(by1, y + 1.8) }, this.rand() < 0.5 ? C.dirt : shade(this.base, 0.92), 0.8);
              if (this.rand() < 0.6) this.tree(o.trees, x + w / 2, y + 1);
              x += w + 0.3;
            } else {
              // yard with a clump of trees
              const k = 1 + Math.floor(this.rand() * 3);
              for (let t = 0; t < k; t++) this.tree(o.trees, x + this.range(0.3, 1.7), y + this.range(0.3, 1.7));
              x += 2.2;
            }
          }
          y += rowD + this.range(0.2, 0.8);
        }
        // whatever is left inside the parcel becomes back gardens under fruit and shade trees
        if (o.trees.length > 0) this.forest({ x0: bx0, y0: by0, x1: bx1, y1: by1 }, o.trees, 0.3);
      }
    }
  }
}

/** Street trees, lamps and street furniture along the outer side of every road. */
function sidewalks(b: Builder, trees: readonly string[], extrasIn: readonly string[] = []): void {
  const extras = [...extrasIn, "bangku", "tong_sampah", "pot_bunga", "motor_0_x", "motor_1_x"];
  for (const sg of b.segs) {
    if (sg.kind === "plaza") continue;
    // decorate the side facing away from the restaurant plot
    const outer = sg.axis === "x" ? (Math.abs(sg.c0 - 0.6 - 10) > Math.abs(sg.c1 + 0.6 - 10) ? sg.c0 - 0.6 : sg.c1 + 0.6) : Math.abs(sg.c0 - 0.6 - 18) > Math.abs(sg.c1 + 0.6 - 18) ? sg.c0 - 0.6 : sg.c1 + 0.6;
    for (let a = sg.from + 2; a < sg.to - 1; a += b.range(2.5, 5)) {
      const gx = sg.axis === "x" ? a : outer;
      const gy = sg.axis === "x" ? outer : a;
      const other = b.segs.some((o) => o !== sg && o.axis !== sg.axis && a > o.c0 - 2 && a < o.c1 + 2);
      if (other) continue;
      if (b.noDecor.some((r) => gx >= r.x0 && gx < r.x1 && gy >= r.y0 && gy < r.y1)) continue;
      const roll = b.rand();
      if (roll < 0.35) b.place("lamp", gx, gy);
      else if (roll < 0.8) b.tree(trees, gx, gy, 0.9);
      else b.place(b.pick(extras), gx, gy);
    }
  }
  for (let x = 1; x < 35; x += 9) b.place("flag_id", x, 24.6);
  const back = b.segs.find((sg) => sg.axis === "x" && sg.c0 < 0 && sg.kind === "road");
  if (back) b.powerLine(back.c0 - 0.95, back.from + 3, back.to - 2);
}

const KAMPUNG_TREES = [...TREE_KEYS.round, "tree_pisang", "tree_mangga", "bamboo"] as const;
const TROPICAL = [...TREE_KEYS.tropical, "tree_kamboja"] as const;
const PINES = TREE_KEYS.highland;
const STREET_TREES = ["tree_ketapang", "tree_mangga_s", "tree_round", "tree_ketapang", "tree_mangga", "tree_flamboyan"] as const;

type Scenery = (b: Builder) => readonly string[];

/**
 * One scenery function per location. Each lays out the street plan, then
 * places the place's real landmarks where they sit relative to each other
 * (compressed to fit), its typical buildings, and its life. Comments name
 * the real streets and buildings each piece stands in for.
 */
const SCENES: Readonly<Record<BranchId, Scenery>> = {
  // Kemang, South Jakarta. Orientation: north is −gx, east −gy, south +gx,
  // west +gy. Layout tiles are 5 m. The restaurant fronts Jl. Kemang Raya
  // (the front road). East of the road: rows of cafés, galleries and Kem Chicks
  // along the road, walled villas on the quiet lanes behind, and Kemang Village
  // (Lippo Mall and six towers) on Jl. Pangeran Antasari. West of the road: a
  // second row of shops, then the kampung on both banks of the Kali Krukut
  // with footbridges, and Jl. Kemang Selatan with its villas beyond.
  kemang: (b) => {
    b.mottle(WORLD, 120);
    // the Krukut is concreted here, so it runs fairly straight
    const krukut = b.river(38.8, 2.3, 0.55, "x", 0x6aa8b8);
    b.roads({
      back: { kind: "street" },
      left: { to: 21, kind: "street" },
      extra: [
        { axis: "x", c0: -24, c1: -21, from: WORLD.x0, to: WORLD.x1, kind: "road" }, // Jl. Pangeran Antasari
        { axis: "x", c0: 51.3, c1: 53, from: WORLD.x0, to: WORLD.x1, kind: "street" }, // Jl. Kemang Selatan, along the map's edge
        { axis: "y", c0: 8.2, c1: 10, from: 24, to: 51.3, kind: "street" }, // a lane west to Kemang Selatan
        { axis: "y", c0: -20, c1: -18.2, from: -21, to: -6, kind: "street" }, // a lane east to Antasari
      ],
    });
    b.roadBridges(krukut);
    const CAFES = ["kemang_cafe_a", "kemang_cafe_b", "kemang_cafe_c", "kemang_cafe_a", "bld_cafe_a", "bld_cafe_b", ...RUKO_POOL.slice(0, 6)];
    const VILLAS = ["villa_tembok_a", "villa_tembok_b", "villa_tembok_c", "villa_tembok_a", "bld_villa", ...HOUSE_POOL.slice(0, 8)];
    const villaLanes: NeighbourhoodOpts = { homes: VILLAS, trees: KAMPUNG_TREES, density: 0.8, laneColor: 0xa8acb2, props: ["pos_satpam", "tong_sampah"] };
    // ---- east of Kemang Raya: shop rows on the road, villas behind
    b.building("lm_kemchicks", -28.2, 15.3);
    b.block({ x0: -34, y0: -1.8, x1: -7.2, y1: 19.8 }, { edges: [{ side: "y1", keys: CAFES }, { side: "x1", keys: CAFES }], inner: villaLanes });
    b.block({ x0: 41.2, y0: -1.8, x1: 72, y1: 19.8 }, { edges: [{ side: "y1", keys: CAFES }, { side: "x0", keys: CAFES }], inner: villaLanes });
    // the corner of the side road: an ojek stand and a warkop on the pavement
    for (let k = 0; k < 4; k++) b.place("ojek_2_x", 42 + k * 0.5, 20.5, { flip: k % 2 === 1, force: true });
    b.place("warkop", 44.6, 20.5);
    b.spot(43, 20.5, 0.6, 3, "idle");
    for (const [x, y] of [[36.3, 20.3], [40.7, 24.7], [-2.3, 20.3], [7.8, 24.7], [10.4, 24.7]] as const) b.place("lampu_merah", x, y);
    // quiet lanes of walled villas east of the shops
    for (const r of [{ x0: -34, x1: -21.2 }, { x0: -17, x1: -7.2 }, { x0: -1.8, x1: 35.8 }]) b.block({ ...r, y0: -19.8, y1: -7.2 }, { inner: villaLanes });
    // Kemang Village: Lippo Mall and six residential towers in a landscaped garden
    b.block({ x0: 41.2, y0: -19.8, x1: 72, y1: -7.2 }, { ground: 0x9be070 });
    b.building("lm_lippo_kemang", 42.4, -15.1);
    for (const [x, y, k] of [[55, -12.2, "a"], [60.2, -12.2, "b"], [65.4, -12.2, "a"], [55, -19.2, "b"], [60.2, -19.2, "a"], [65.4, -19.2, "b"]] as const) b.building(`lm_kv_tower_${k}`, x, y);
    b.fill({ x0: 53.6, y0: -8.6, x1: 55.6, y1: -7.6 }, 0x4fc3e8);
    b.grove({ x0: 41.2, y0: -19.8, x1: 72, y1: -7.2 }, ["palm_a", "tree_ketapang", "tree_round"], 2.4);
    b.spot(48, -7.6, 2, 6, "idle");
    // shops facing Antasari
    b.block({ x0: -34, y0: -30, x1: 72, y1: -25.2 }, { edges: [{ side: "y1", keys: [...RUKO_POOL, "bld_office_a", "bld_cafe_b", "bld_mall"] }] });
    // ---- west of Kemang Raya: a shop row on the road, then the Krukut kampung.
    // The kampung is a real gang network: a service lane behind the shops, gangs
    // running down to the river, an inspection lane (jalan inspeksi) along each
    // bank, footbridges exactly where gangs meet the river, and gangs again on
    // the far bank up to Jl. Kemang Selatan.
    const GANG_C = 0xd6d0c2;
    const GW = 0.8;
    const segments: [number, number][] = [[WORLD.x0, 7.2], [11, 36], [41, WORLD.x1]];
    const gangs = [-25.5, -16.5, -7.5, 1, 19, 27.5, 49, 57.5, 65];
    const bridged = new Set([-16.5, 1, 19, 49, 65]);
    const lane = (r: Rect) => {
      b.fill(r, shade(GANG_C, 0.92));
      b.fill({ x0: r.x0 + 0.06, y0: r.y0 + 0.06, x1: r.x1 - 0.06, y1: r.y1 - 0.06 }, GANG_C);
      b.reserve(r, true);
    };
    for (const [x0, x1] of segments) {
      b.block({ x0, y0: 25.2, x1, y1: 28.9 }, { edges: [{ side: "y0", keys: CAFES }] });
      lane({ x0: x0 + 0.1, y0: 28.95, x1: x1 - 0.1, y1: 28.95 + GW });
      b.walk([{ x: x0 + 0.5, y: 29.35 }, { x: x1 - 0.5, y: 29.35 }], 1);
    }
    const bankN = (x: number) => krukut(x) - 2.85;
    const bankS = (x: number) => krukut(x) + 2.85;
    // inspection lanes hug both banks, broken where the streets cross on their bridges
    for (const [x0, x1] of segments) {
      for (const bank of [bankN, bankS]) {
        const pts: { x: number; y: number }[] = [];
        for (let x = x0 + 0.2; x <= x1 - 0.2; x += 0.5) pts.push({ x, y: bank(x) });
        b.path(pts, 0.7, GANG_C);
        b.reservePath(pts, 0.7, true);
        b.walk(pts, 1);
      }
    }
    // gangs down to the river and on from the far bank to Kemang Selatan
    for (const gx of gangs) {
      const top = bankN(gx) - 0.3;
      const bot = bankS(gx) + 0.3;
      lane({ x0: gx - GW / 2, y0: 29.7, x1: gx + GW / 2, y1: top });
      lane({ x0: gx - GW / 2, y0: bot, x1: gx + GW / 2, y1: 50.35 });
      b.walk([{ x: gx, y: 29.7 }, { x: gx, y: top }], 1);
      b.walk([{ x: gx, y: bot }, { x: gx, y: 50.3 }], 1);
      if (bridged.has(gx)) {
        const len = 8 * sizeOf("jembatan_kali") * PER_M;
        const wid = 1.4 * sizeOf("jembatan_kali") * PER_M;
        const c = krukut(gx);
        // paved landings join each inspection lane to the bridge's abutments
        b.fill({ x0: gx - GW / 2, y0: bankN(gx), x1: gx + GW / 2, y1: c - len / 2 + 0.4 }, GANG_C);
        b.fill({ x0: gx - GW / 2, y0: c + len / 2 - 0.4, x1: gx + GW / 2, y1: bankS(gx) }, GANG_C);
        b.over("jembatan_kali", gx - wid / 2, c - len / 2);
        b.walk([{ x: gx, y: top }, { x: gx, y: bot }], 2);
        b.place("pemancing", gx + 0.9, bankN(gx + 0.9) + 0.35, { force: true });
      }
      // a warung at the gang mouth
      // a warung or a pos ronda at the gang mouth, with people hanging about
      if (b.rand() < 0.6) {
        b.place(b.pick(["warkop", "gerobak", "warkop"]), gx + GW / 2 + 0.5, 30.3);
        b.spot(gx + GW / 2 + 0.8, 30.6, 0.5, 2 + Math.floor(b.rand() * 2), b.rand() < 0.5 ? "sit" : "idle");
      }
    }
    // the parcels between gangs: houses north and south of the river
    const kampungHomes: NeighbourhoodOpts = { homes: HOUSE_POOL, trees: KAMPUNG_TREES, density: 0.92, lanes: false };
    // a kampung parcel: houses shoulder to shoulder along every lane round it,
    // façades to the lanes they can face, then anything left in the middle
    const kampungCell = (r: Rect) => {
      if (r.x1 - r.x0 < 2 || r.y1 - r.y0 < 2) return;
      // yards of packed earth and worn grass rather than park lawn
      b.fill(r, 0xa4c873);
      b.patches(r, Math.ceil(((r.x1 - r.x0) * (r.y1 - r.y0)) / 5), [0xb9c48e, 0x93c25e, 0xc9bf95, 0x8cbc58]);
      b.neighbourhood(r, kampungHomes);
      // the backyards: fruit trees, bananas, a clump of bamboo, chickens scratching about
      b.forest(r, ["tree_mangga_s", "tree_pisang", "tree_pisang", "tree_mangga", "bamboo", "bush", "tree_kamboja"], 0.22);
      if (b.rand() < 0.6) b.critters((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 1.2, 2 + Math.floor(b.rand() * 3), "ayam");
    };
    b.building("lm_masjid", 11.6, 30, { optional: true });
    b.spot(13.5, 30.2, 1.2, 4, "idle");
    // a kampung football pitch (lapangan) on the far bank: worn grass, chalk lines, two little goals, kids playing
    const pitch = { x0: 20.3, y0: 45.6, x1: 26.3, y1: 49.6 };
    b.reserve({ x0: pitch.x0 - 0.2, y0: pitch.y0 - 0.2, x1: pitch.x1 + 0.2, y1: pitch.y1 + 0.2 }, true);
    for (const [x0, x1] of segments) {
      const cuts = [x0, ...gangs.filter((g) => g > x0 && g < x1), x1];
      for (let i = 0; i < cuts.length - 1; i++) {
        const a = (cuts[i] ?? x0) + (i === 0 ? 0.3 : GW / 2 + 0.25);
        const z = (cuts[i + 1] ?? x1) - (i === cuts.length - 2 ? 0.3 : GW / 2 + 0.25);
        let nMin = Infinity;
        let sMax = -Infinity;
        for (let x = a; x <= z; x += 0.5) {
          nMin = Math.min(nMin, bankN(x));
          sMax = Math.max(sMax, bankS(x));
        }
        kampungCell({ x0: a, y0: 30, x1: z, y1: nMin - 0.55 });
        kampungCell({ x0: a, y0: sMax + 0.55, x1: z, y1: 50.2 });
      }
    }
    b.fill({ x0: pitch.x0 - 0.2, y0: pitch.y0 - 0.2, x1: pitch.x1 + 0.2, y1: pitch.y1 + 0.2 }, 0xc4b98a);
    b.fill(pitch, 0x9cc35e);
    b.patches(pitch, 6, [0xb9b98a, 0xa9c26e]);
    const chalk = (r: Rect) => b.fill(r, 0xf4f6f0, 0.9);
    chalk({ x0: pitch.x0, y0: pitch.y0, x1: pitch.x1, y1: pitch.y0 + 0.06 });
    chalk({ x0: pitch.x0, y0: pitch.y1 - 0.06, x1: pitch.x1, y1: pitch.y1 });
    chalk({ x0: pitch.x0, y0: pitch.y0, x1: pitch.x0 + 0.06, y1: pitch.y1 });
    chalk({ x0: pitch.x1 - 0.06, y0: pitch.y0, x1: pitch.x1, y1: pitch.y1 });
    chalk({ x0: (pitch.x0 + pitch.x1) / 2 - 0.03, y0: pitch.y0, x1: (pitch.x0 + pitch.x1) / 2 + 0.03, y1: pitch.y1 });
    b.isoEllipse((pitch.x0 + pitch.x1) / 2, (pitch.y0 + pitch.y1) / 2, 0.8, 0.8, 0xf4f6f0, 0.5);
    for (const gx of [pitch.x0 + 0.1, pitch.x1 - 0.3]) b.fill({ x0: gx, y0: 47.1, x1: gx + 0.2, y1: 48.1 }, 0xffffff);
    b.spot(23.3, 47.6, 2.2, 10);
    b.spot(23.3, 45.3, 1.8, 5, "sit");
    // billboards stand on the corners where the side streets meet Kemang Raya
    for (const [x, y, k] of [[6.4, 25.7, "baliho_a"], [41.6, 25.7, "baliho_b"], [-2.4, 19.4, "baliho_c"]] as const) b.place(k, x, y);
    // café terraces on both pavements of Kemang Raya, the evening crowd at their tables
    const TABLES = ["meja_kafe_a", "meja_kafe_b", "meja_kafe_c"];
    for (const [x0, x1] of [[-33, -8.4], [42.4, 71]] as const) {
      for (let x = x0; x < x1; x += b.range(1.3, 2.4)) {
        if (b.rand() < 0.25) continue;
        b.place(b.pick(TABLES), x, 20.45);
        if (b.rand() < 0.6) b.spot(x, 20.5, 0.3, 1 + Math.floor(b.rand() * 2), "sit");
      }
    }
    for (const [x0, x1] of [[-33, 6.6], [11.6, 35.2], [41.8, 71]] as const) {
      for (let x = x0; x < x1; x += b.range(1.6, 2.8)) {
        if (b.rand() < 0.35) continue;
        b.place(b.pick(TABLES), x, 25);
        if (b.rand() < 0.5) b.spot(x, 25, 0.3, 1 + Math.floor(b.rand() * 2), "sit");
      }
    }
    // Kali Krukut glints between the kampung banks
    b.sparkle({ x0: WORLD.x0, y0: 38.2, x1: WORLD.x1, y1: 39.4 });
    // joggers and dog-walkers round Kemang Village's garden
    b.mover({ pts: b.ring({ x0: 41.8, y0: -19.4, x1: 71.4, y1: -7.6 }), kind: "person", keys: ["jog"], count: 7, speed: 2.9, loop: true });
    b.mover({ pts: [{ x: 9.1, y: 25.6 }, { x: 9.1, y: 51 }], kind: "vehicle", keys: ["sepeda_2"], count: 1, speed: 3, loop: false });
    // ojeks and neighbours' motorbikes threading the service lane and the riverside lanes
    for (const [x0, x1] of segments) {
      if (x1 - x0 < 6) continue;
      const OJ = ["ojek_0", "ojek_1", "ojek_2", "ojek_2"];
      b.mover({ pts: [{ x: x0 + 0.6, y: 29.25 }, { x: x1 - 0.6, y: 29.25 }], kind: "vehicle", keys: OJ, count: 2, speed: 3.4, loop: false, bias: 2 });
      for (const bank of [bankN, bankS]) {
        const pts: { x: number; y: number }[] = [];
        for (let x = x0 + 0.6; x <= x1 - 0.6; x += 1) pts.push({ x, y: bank(x) });
        b.mover({ pts, kind: "vehicle", keys: OJ, count: 1, speed: 3, loop: false, bias: 2 });
      }
    }
    // bananas, bamboo and small mango trees on the house side of each inspection lane
    for (let x = WORLD.x0 + 0.6; x < WORLD.x1; x += b.range(1.8, 3)) {
      if (gangs.some((g) => Math.abs(g - x) < 1.2) || (x > 6.8 && x < 11.4) || (x > 35.6 && x < 41.4)) continue;
      for (const [bank, side] of [[bankN, -1], [bankS, 1]] as const) {
        if (b.rand() < 0.3) continue;
        b.tree(["tree_pisang", "bamboo", "tree_mangga_s", "tree_pisang", "bush"], x, bank(x) + side * 0.75);
      }
    }
    b.powerLine(24.85, WORLD.x0 + 2, WORLD.x1 - 2);
    sidewalks(b, STREET_TREES, ["gerobak", "warkop", "pos_satpam"]);

    return ["car", "ojek_2", "car", "taxi", "ojek_0", "angkot_0", "ojek_2", "car"];
  },

  // Gambir, Central Jakarta. Orientation: north is +gy, east −gx, west +gx.
  // The restaurant is on Jl. Medan Merdeka Selatan, facing Medan Merdeka:
  // the fenced square with Monas on its court, the ring walk and axis paths,
  // rows of shade trees, the deer park, Lenggang Jakarta by the IRTI gate and
  // Patung Arjuna Wijaya at the south-west corner. East, along Jl. Medan
  // Merdeka Timur: Gambir station on the elevated line, Gereja Immanuel,
  // Gedung Pancasila, Lapangan Banteng with the Irian Barat monument, the
  // Cathedral and Istiqlal. West: the Balai Kota compound and Jl. M.H. Thamrin
  // with its busway, shelter and footbridge. South: Jl. Kebon Sirih, Jl. Jaksa,
  // Jl. H. Agus Salim (Sabang), Jl. Wahid Hasyim and Sarinah.
  monas: (b) => {
    const PAVE = 0xd9d5c7;
    const sq = { x0: -1.6, y0: 25.4, x1: 53, y1: 54 };
    b.fill(WORLD, PAVE);
    b.mottle(WORLD, 40, [0xcfcabb, 0xe2ddcf]);
    b.fill(sq, C.park);
    b.mottle(sq, 70, [0x8fdc62, 0x72c652, 0x9be070]);
    const lb = { x0: -26.8, y0: 25.4, x1: -17, y1: 39 };
    b.fill(lb, C.park);
    // the TransJakarta busway down the middle of Thamrin
    const bw = { x0: 58.5, y0: WORLD.y0, x1: 62.2, y1: WORLD.y1 };
    b.fill(bw, 0x5b616b);
    b.fill({ x0: 58.5, y0: WORLD.y0, x1: 58.7, y1: WORLD.y1 }, 0xf2c43d);
    b.fill({ x0: 62, y0: WORLD.y0, x1: 62.2, y1: WORLD.y1 }, 0xf2c43d);
    b.noDecor.push(bw);
    // Monas court (90 m square), the ring walk and the paths out to the gates
    const mc = { x: 26, y: 40 };
    const court = { x0: mc.x - 9, y0: mc.y - 9, x1: mc.x + 9, y1: mc.y + 9 };
    const ring = { x0: court.x0 - 2.6, y0: court.y0 - 2.6, x1: court.x1 + 2.6, y1: court.y1 + 2.6 };
    b.footpath([{ x: ring.x0, y: ring.y0 }, { x: ring.x1, y: ring.y0 }, { x: ring.x1, y: ring.y1 }, { x: ring.x0, y: ring.y1 }, { x: ring.x0, y: ring.y0 }], 1, C.plaza, 3);
    b.footpath([{ x: mc.x, y: court.y0 }, { x: mc.x, y: sq.y0 }], 1.8, C.plaza, 4);
    b.footpath([{ x: court.x0, y: mc.y }, { x: sq.x0, y: mc.y }], 1.4);
    b.footpath([{ x: court.x1, y: mc.y }, { x: sq.x1, y: mc.y }], 1.4);
    b.footpath([{ x: mc.x, y: court.y1 }, { x: mc.x, y: WORLD.y1 }], 1.4);
    b.footpath([{ x: court.x0, y: court.y1 }, { x: sq.x0 + 0.6, y: WORLD.y1 }], 1);
    b.footpath([{ x: court.x1, y: court.y1 }, { x: sq.x1 - 0.6, y: WORLD.y1 }], 1);
    b.footpath([{ x: 40, y: sq.y0 }, { x: 40, y: 27.4 }], 1.2);
    b.fill({ x0: court.x0 - 0.3, y0: court.y0 - 0.3, x1: court.x1 + 0.3, y1: court.y1 + 0.3 }, 0xcfc6b4);
    b.fill(court, 0xe8e2d4);
    for (let a = court.x0 + 2.25; a < court.x1; a += 2.25) b.fill({ x0: a, y0: court.y0, x1: a + 0.05, y1: court.y1 }, 0xd6cfbf);
    for (let a = court.y0 + 2.25; a < court.y1; a += 2.25) b.fill({ x0: court.x0, y0: a, x1: court.x1, y1: a + 0.05 }, 0xd6cfbf);
    // Lapangan Banteng: cross paths around the monument
    b.footpath([{ x: lb.x0 + 0.3, y: 32 }, { x: lb.x1 - 0.8, y: 32 }], 0.8);
    b.footpath([{ x: -22, y: lb.y0 }, { x: -22, y: 38.2 }], 0.8);
    b.isoEllipse(-22, 32, 2.6, 2.2, C.plaza);
    b.roads({
      left: {},
      right: false,
      extra: [
        { axis: "y", c0: 54.5, c1: 57.5, from: WORLD.y0, to: WORLD.y1, kind: "road" }, // Thamrin / Merdeka Barat, east carriageway
        { axis: "y", c0: 63.2, c1: 66.2, from: WORLD.y0, to: WORLD.y1, kind: "road" }, // west carriageway
        { axis: "x", c0: -24, c1: -21, from: WORLD.x0, to: WORLD.x1, kind: "road" }, // Jl. KH Wahid Hasyim
        { axis: "y", c0: 30, c1: 32, from: WORLD.y0, to: -6, kind: "street" }, // Jl. H. Agus Salim (Sabang)
        { axis: "y", c0: 10, c1: 11.6, from: WORLD.y0, to: -6, kind: "street" }, // Jl. Jaksa
      ],
    });
    b.busLane("y", 59.1, 1, WORLD.y0, WORLD.y1, "bus_tj");
    b.busLane("y", 61.6, -1, WORLD.y0, WORLD.y1, "bus_tj");
    b.reserve(bw, true);
    // ---- Medan Merdeka
    b.over("lm_monas", mc.x - (6 * 11) / OUT / 2, mc.y - (6 * 11) / OUT / 2);
    b.reserve(court, true);
    for (const [x, y] of [[court.x0 + 0.5, court.y0 + 0.5], [court.x1 - 0.5, court.y0 + 0.5], [court.x0 + 0.5, court.y1 - 0.5], [court.x1 - 0.5, court.y1 - 0.5]] as const) b.place("lamp", x, y);
    for (const x of [court.x0 + 2, court.x1 - 2]) {
      b.place("bangku", x, court.y0 + 0.7);
      b.place("flag_id", x, court.y1 - 0.6);
    }
    b.spot(mc.x, court.y0 + 1.6, 4, 12);
    b.spot(mc.x - 2, court.y0 + 2.6, 3, 10, "photo");
    b.spot(court.x0 + 1.8, mc.y, 2.5, 6);
    b.spot(court.x1 - 1.8, mc.y - 2, 2.5, 6, "idle");
    b.spot(court.x1 - 2.4, court.y1 - 2.4, 2, 5, "photo");
    b.critters(mc.x + 4, court.y0 + 2, 2.5, 10, "merpati");
    // the gilded flame catches the light; delman carts and joggers go round the ring walk
    b.glow(mc.x, mc.y, 432 * sizeOf("lm_monas"), 0xffd86b, 210);
    b.mover({ pts: b.ring(ring), kind: "vehicle", keys: ["andong"], count: 3, speed: 2.4, loop: true });
    b.mover({ pts: b.ring({ x0: ring.x0 + 0.35, y0: ring.y0 + 0.35, x1: ring.x1 - 0.35, y1: ring.y1 - 0.35 }).reverse(), kind: "person", keys: ["jog"], count: 8, speed: 3.1, loop: true });
    b.mover({ pts: b.ring({ x0: ring.x0 - 0.3, y0: ring.y0 - 0.3, x1: ring.x1 + 0.3, y1: ring.y1 + 0.3 }), kind: "vehicle", keys: ["sepeda_1", "sepeda_3"], count: 3, speed: 3.6, loop: true });
    b.walk([{ x: court.x0 + 0.6, y: court.y0 + 0.6 }, { x: court.x1 - 0.6, y: court.y0 + 0.6 }, { x: court.x1 - 0.6, y: court.y1 - 0.6 }, { x: court.x0 + 0.6, y: court.y1 - 0.6 }, { x: court.x0 + 0.6, y: court.y0 + 0.6 }], 4);
    // the iron fence, with the south gate facing the restaurant and the IRTI gate
    b.fence("x", 25.05, -1.6, 52.6, [[24.6, 27.4], [38.6, 41.4]]);
    b.fence("y", -1.9, 25.4, 54, [[38.6, 41.4]]);
    b.fence("y", 52.75, 31.4, 54, [[38.6, 41.4]]);
    b.over("gerbang_monas", mc.x - 2, 24.85);
    b.over("gerbang_monas", 38, 24.85);
    b.spot(mc.x, 26.2, 1.4, 4, "idle");
    // Lenggang Jakarta food court behind the IRTI gate; Patung Arjuna Wijaya at the corner
    b.building("lm_arjuna", 46.9, 25.6);
    b.fountainFx(46.9 + (4 * sizeOf("lm_arjuna") * PER_M) / 2, 25.6 + (4 * sizeOf("lm_arjuna") * PER_M) / 2, 160, 2.2);
    b.spot(49, 31.4, 1.4, 4, "photo");
    b.place("kerak_telor", 38.3, 27.9);
    b.place("kerak_telor", 38.3, 31);
    b.building("lenggang_kios", 39.6, 31.9);
    b.building("lenggang_kios", 44.8, 31.9);
    b.fill({ x0: 39, y0: 27.6, x1: 46.4, y1: 31.8 }, C.plaza);
    b.reserve({ x0: 39, y0: 27.6, x1: 46.4, y1: 31.8 }, true);
    for (let x = 40; x < 46; x += 1.5) b.place(b.pick(["bangku", "parasol_a", "parasol_c"]), x, 29.8);
    b.spot(42.6, 29.6, 3, 12, "sit");
    b.spot(50, 32, 1.4, 3, "idle");
    // the deer park, fenced, in the south-east lawn
    const deer = { x0: 2, y0: 28, x1: 13.5, y1: 36 };
    b.fill(deer, 0xa6e070);
    b.fence("x", deer.y0, deer.x0, deer.x1);
    b.fence("x", deer.y1 - 0.25, deer.x0, deer.x1);
    b.fence("y", deer.x0, deer.y0, deer.y1);
    b.fence("y", deer.x1 - 0.25, deer.y0, deer.y1);
    b.reserve(deer, true);
    b.critters(7.7, 32, 3.5, 7, "rusa");
    for (const [x, y] of [[4, 30.2], [11.3, 34]] as const) b.place("tree_beringin", x, y);
    // open lawns inside the ring walk; rows of shade trees everywhere else
    b.reserve(ring, true);
    for (const [x, y] of [[ring.x0 + 1.4, ring.y0 + 1.4], [ring.x1 - 1.4, ring.y0 + 1.4], [ring.x0 + 1.4, ring.y1 - 1.4], [ring.x1 - 1.4, ring.y1 - 1.4]] as const) b.place("tree_flamboyan", x, y);
    b.grove({ x0: sq.x0 + 0.4, y0: sq.y0 + 0.4, x1: sq.x1 - 0.4, y1: sq.y1 }, ["tree_ketapang", "tree_mangga", "tree_round", "tree_beringin"], 2.6);
    b.spot(8, 46, 4, 6);
    b.spot(45, 46, 4, 6);
    // ---- east: Medan Merdeka Timur, Gambir station and the elevated line
    b.building("lm_gambir", -16.5, 25);
    b.fill({ x0: -8.1, y0: 25, x1: -7, y1: 50.2 }, C.plaza);
    for (const y of [26.5, 27.5, 35, 36, 44]) b.place("taxi_y", -7.6, y, { force: true });
    b.spot(-7.6, 31, 1, 8, "idle");
    b.spot(-7.6, 40, 1, 4);
    const seg = (k: string) => (FOOTPRINT.get(k)?.d ?? 4) * sizeOf(k) * PER_M;
    for (let y = 25 + seg("lm_gambir"); y < WORLD.y1; y += seg("rel_layang")) b.over("rel_layang", -16.5, y);
    let vy = 25;
    for (const k of ["rel_layang", "rel_layang_krl", "rel_layang", "rel_layang", "rel_layang_argo", "rel_layang", "rel_layang", "rel_layang"]) {
      vy -= seg(k);
      b.over(k, -16.5, vy);
    }
    b.reserve({ x0: -16.6, y0: WORLD.y0, x1: -13.1, y1: WORLD.y1 }, true);
    // north of the station: Lapangan Banteng, the Cathedral and Istiqlal
    b.place("lm_irian_barat", -22, 32);
    b.reserve({ x0: -24, y0: 30.2, x1: -20, y1: 33.8 }, true);
    b.spot(-22, 35, 2.4, 6);
    b.building("lm_katedral", -33.6, 26, { flip: true });
    b.building("lm_istiqlal", -31, 39.4);
    b.grove(lb, ["tree_round", "tree_ketapang", "tree_flamboyan"], 2.2);
    b.grove({ x0: -34, y0: 37.4, x1: -31.2, y1: 54 }, ["tree_round", "tree_ketapang"], 2.2);
    b.spot(-24, 53, 2, 5);
    // south of the front road: Gereja Immanuel on its corner, Gedung Pancasila, ministries
    b.building("lm_immanuel", -13, 2);
    b.grove({ x0: -13, y0: 8.4, x1: -7.2, y1: 19.6 }, STREET_TREES, 2.4);
    b.spot(-8, 5, 1.2, 3, "idle");
    b.building("lm_pancasila", -27.2, -1.6);
    b.block({ x0: -34, y0: 9.6, x1: -16.8, y1: 19.8 }, { edges: [{ side: "y1", keys: [...COLONIAL_POOL, "bld_office_a"] }], trees: STREET_TREES });
    b.block({ x0: -34, y0: -1.8, x1: -27.4, y1: 9.4 }, { edges: [{ side: "x1", keys: COLONIAL_POOL }] });
    // ---- west: the Balai Kota compound and Thamrin
    // the Balai Kota compound sits on lawns under big shade trees, not bare paving
    b.fill({ x0: 37, y0: -1.8, x1: 53.3, y1: 19.8 }, 0x9fcf68);
    b.patches({ x0: 37, y0: -1.8, x1: 53.3, y1: 19.8 }, 10, [0xa9d672, 0x93c45e]);
    b.building("lm_balaikota", 40.8, 14.9);
    b.place("flag_id", 46.8, 19.9);
    b.building("bld_balaikota_g", 45.2, 5.6);
    b.block({ x0: 37, y0: -1.8, x1: 53.3, y1: 14.6 }, { edges: [{ side: "y0", keys: [...COLONIAL_POOL.slice(0, 4), "bld_office_a"] }], trees: ["tree_round", "tree_ketapang"] });
    b.fence("y", 36.7, -1.6, 19.6, [], ["pagar_monas_x", "pagar_monas_y"]);
    b.grove({ x0: 37.2, y0: -1.6, x1: 53.1, y1: 19.6 }, ["tree_ketapang", "tree_mangga", "tree_flamboyan", "tree_beringin"], 2.8);
    b.spot(44, 19, 2, 5);
    b.over("halte_tj", 59.6, 5);
    b.over("jpo", 53.6, 11.2);
    b.spot(60.3, 8, 0.6, 4, "idle");
    for (const y of [-9, 16, 30, 44]) b.place("kios_berita", 53.9, y);
    for (const y of [-14, 22]) b.place("kios_berita", 67, y);
    for (const r of [{ y0: -19.8, y1: -7.2 }, { y0: -1.8, y1: 19.8 }, { y0: 25.2, y1: 54 }]) {
      // Thamrin: towers spaced out between lower offices and hotels, with plazas in the gaps (not a solid wall)
      b.block({ x0: 67.4, x1: 72, ...r }, { edges: [{ side: "x0", keys: ["bld_kantor_thamrin", "bld_office_b", "bld_hotel_a", ...TOWER_POOL.slice(0, 3), "bld_office_a", "bld_hotel_b"], fill: 0.72 }] });
      b.grove({ x0: 67.4, x1: 72, ...r }, ["tree_ketapang", "tree_mangga", "palm_a"], 2.4);
    }
    b.block({ x0: 67.4, y0: -30, x1: 72, y1: -25.2 }, { edges: [{ side: "y1", keys: [...TOWER_POOL.slice(0, 2), "bld_hotel_a", "bld_office_b"], fill: 0.7 }] });
    // ---- south: Kebon Sirih, Jaksa, Sabang, Wahid Hasyim, Sarinah
    const SHOPS = [...RUKO_POOL, "bld_cafe_a", "bld_cafe_b"];
    const dense: NeighbourhoodOpts = { homes: [...HOUSE_POOL, ...RUKO_POOL], trees: KAMPUNG_TREES, density: 0.97, laneColor: 0xc9c4b6, props: ["gerobak", "warkop", "tong_sampah"] };
    b.building("lm_sarinah", 48.1, -19.9, { flip: true });
    b.block({ x0: -1.8, y0: -19.8, x1: 8.8, y1: -7.2 }, { edges: [{ side: "y1", keys: SHOPS }, { side: "x1", keys: SHOPS }], inner: dense });
    b.block({ x0: 12.8, y0: -19.8, x1: 28.8, y1: -7.2 }, { edges: [{ side: "y1", keys: SHOPS }, { side: "x1", keys: SHOPS }, { side: "x0", keys: RUKO_POOL }], inner: dense });
    b.block({ x0: 33.2, y0: -19.8, x1: 53.3, y1: -7.2 }, { edges: [{ side: "y1", keys: SHOPS }, { side: "x1", keys: ["bld_office_a", "bld_office_b", ...TOWER_POOL.slice(0, 4)] }, { side: "x0", keys: RUKO_POOL }], inner: dense });
    b.block({ x0: -34, y0: -19.8, x1: -16.8, y1: -7.2 }, { edges: [{ side: "y1", keys: ["bld_office_a", "bld_office_c", "bld_hotel_b", ...TOWER_POOL.slice(4, 6)] }], inner: { homes: HOUSE_POOL, trees: KAMPUNG_TREES, density: 0.85 } });
    b.block({ x0: -13, y0: -19.8, x1: -7.2, y1: -7.2 }, { edges: [{ side: "y1", keys: SHOPS }, { side: "x1", keys: SHOPS }] });
    b.block({ x0: -34, y0: -30, x1: 53.3, y1: -25.2 }, { edges: [{ side: "y1", keys: ["bld_hotel_a", "bld_hotel_b", "bld_office_a", ...TOWER_POOL.slice(0, 2), ...RUKO_POOL.slice(0, 8)] }] });
    // the nasi goreng kambing tents on Kebon Sirih; the food carts of Sabang
    for (let x = 33.6; x < 41; x += 1.3) b.place(b.pick(["tenda_a", "tenda_b"]), x, -6.95);
    for (let y = -19.5; y < -8; y += 1.4) {
      b.place(b.pick(["gerobak", "gerobak", "warkop"]), 29.5, y);
      if (b.rand() < 0.5) b.place("gerobak", 32.5, y + 0.7);
    }
    sidewalks(b, STREET_TREES, ["flag_id", "lampu_merah"]);
    return ["car", "taxi", "bajaj", "ojek_2", "car", "ojek_0", "bus_tj", "taxi"];
  },

  // Kota Tua, the old town of Batavia. Orientation: north is +gy, east −gx,
  // west +gx. The restaurant is on Jl. Lada behind Museum Fatahillah, which
  // faces north onto the cobbled Taman Fatahillah: fountain, the Si Jagur
  // cannon, ontel bikes for hire, ondel-ondel and living statues. Around it:
  // Museum Seni Rupa dan Keramik (east), Museum Wayang (west), the Kantor Pos
  // and Café Batavia (north). West again: the Kali Besar canal between its two
  // streets, Toko Merah on the far bank, the Kota Intan drawbridge to the
  // north. South-east: Stasiun Jakarta Kota and its tracks; south: Glodok's
  // shophouse blocks, the Petak Sembilan market lane and the vihara.
  kotatua: (b) => {
    b.fill(WORLD, 0xd8cdb8);
    b.mottle(WORLD, 50, [0xcfc3ad, 0xe0d6c2]);
    const sq = { x0: -1.6, y0: 30, x1: 36, y1: 47.2 };
    const fc = { x: 17.2, y: 38.5 };
    // Taman Fatahillah's paving: warm cobbles in a dark andesite frame, a
    // lighter stone cross from the museum steps, rings of setts round the fountain
    b.fill(sq, 0x8f8578);
    const inner = { x0: sq.x0 + 0.5, y0: sq.y0 + 0.5, x1: sq.x1 - 0.5, y1: sq.y1 - 0.5 };
    b.fill(inner, C.cobble);
    b.mottle(inner, 60, [shade(C.cobble, 0.95), shade(C.cobble, 1.04), 0xd6c8b0]);
    for (let x = inner.x0 + 1.2; x < inner.x1; x += 1.2) b.fill({ x0: x, y0: inner.y0, x1: x + 0.04, y1: inner.y1 }, shade(C.cobble, 0.9), 0.6);
    for (let y = inner.y0 + 1.2; y < inner.y1; y += 1.2) b.fill({ x0: inner.x0, y0: y, x1: inner.x1, y1: y + 0.04 }, shade(C.cobble, 0.92), 0.6);
    b.fill({ x0: fc.x - 1.4, y0: inner.y0, x1: fc.x + 1.4, y1: inner.y1 }, 0xe6dccb);
    b.fill({ x0: inner.x0, y0: fc.y - 1.1, x1: inner.x1, y1: fc.y + 1.1 }, 0xe6dccb);
    for (const [r, c] of [[4.4, 0x9c8f80], [4.1, 0xe3d8c2], [3.3, 0xcabca5], [3, 0xe9e0cf]] as const) b.isoEllipse(fc.x, fc.y, r, r, c);
    b.canal(53.3, 57.5);
    b.sparkle({ x0: 53.6, y0: WORLD.y0, x1: 57.2, y1: WORLD.y1 });
    for (let x = -31.6; x < -15; x += 1.6) b.rails(x, WORLD.y0, -21.7);
    b.roads({
      left: { kind: "street" }, // Jl. Pos Kota
      right: { kind: "street" }, // Jl. Pintu Besar Utara
      extra: [
        { axis: "y", c0: 50, c1: 52, from: WORLD.y0, to: WORLD.y1, kind: "street" }, // Jl. Kali Besar Timur
        { axis: "y", c0: 58.6, c1: 60.6, from: WORLD.y0, to: WORLD.y1, kind: "street" }, // Jl. Kali Besar Barat
        { axis: "x", c0: -20, c1: -17, from: -12.4, to: WORLD.x1, kind: "road" }, // Jl. Pancoran (Glodok)
        { axis: "y", c0: 20, c1: 21.6, from: WORLD.y0, to: -6, kind: "street" }, // Petak Sembilan
      ],
    });
    b.canalBridges(53.3, 57.5);
    // ---- Taman Fatahillah and the buildings that frame it
    b.building("lm_fatahillah", 11.3, 25.3);
    b.building("fountain", 15.85, 37.15);
    b.place("meriam", 26, 44.6, { force: true });
    b.building("lm_seni_rupa", -14, 31);
    b.building("lm_museum_wayang", 42.4, 31);
    b.building("lm_cafe_batavia", 30.9, 47.4);
    b.building("lm_pos_kota", 3.6, 47.5);
    const OLD = [...COLONIAL_POOL, "bld_artdeco_a"];
    b.block({ x0: -1.6, y0: 25.2, x1: 11.2, y1: 29.9 }, { edges: [{ side: "y1", keys: OLD }] });
    b.block({ x0: 24, y0: 25.2, x1: 36, y1: 29.9 }, { edges: [{ side: "y1", keys: OLD }] });
    b.block({ x0: 11, y0: 47.3, x1: 30.8, y1: 54 }, { edges: [{ side: "y0", keys: OLD }] });
    b.block({ x0: -1.6, y0: 47.3, x1: 3.5, y1: 54 }, { edges: [{ side: "y0", keys: OLD }] });
    b.reserve(sq, true);
    for (let x = 1; x < 9.6; x += 0.7) b.place(b.pick(["ontel_a", "ontel_b", "ontel_c"]), x, 30.6, { force: true });
    for (let x = 26.4; x < 35; x += 0.7) b.place(b.pick(["ontel_a", "ontel_b", "ontel_c"]), x, 30.6, { force: true });
    b.spot(5, 31.6, 2, 4, "idle");
    b.spot(30.5, 31.6, 2, 4, "idle");
    b.fountainFx(fc.x, fc.y, 135, 0.9);
    b.place("ondel_ondel", 9, 40);
    b.place("manusia_patung", 12.5, 44);
    b.place("manusia_patung", 22.8, 32.4);
    // old cast-iron lamps all round the frame and along the stone cross
    for (let x = sq.x0 + 0.3; x <= sq.x1; x += 4.6) for (const y of [sq.y0 + 0.25, sq.y1 - 0.25]) b.place("lamp", x, y);
    for (const y of [34.2, 38.6, 43]) for (const x of [sq.x0 + 0.25, sq.x1 - 0.25]) b.place("lamp", x, y);
    for (const y of [32.5, 35.5, 41.5, 44.5]) for (const x of [fc.x - 1.6, fc.x + 1.6]) b.place("lamp", x, y);
    for (const [x, y] of [[4, 46.4], [31, 46.4], [-0.6, 36.2], [35, 41.5], [-0.6, 41], [35, 36.2]] as const) b.place("bangku", x, y);
    for (const [x, y] of [[-0.6, 43], [35, 33], [1.6, 46.3], [33.6, 46.3], [-0.6, 32.2], [35, 45]] as const) b.place("tree_ketapang", x, y);
    // kerak telor sellers squatting by their anglo, and the push-carts
    for (const [x, y] of [[3.2, 33.6], [6.4, 44.6], [27.8, 44.6], [31.6, 35.2], [13.6, 31.4]] as const) {
      b.place("kerak_telor", x, y);
      b.life.smoke.push({ x: x - 0.2, y });
      b.spot(x + 0.5, y + 0.5, 0.6, 2, "idle");
    }
    for (const [x, y] of [[-0.6, 34.6], [35, 39.8], [10, 46.4], [24, 46.4]] as const) b.place("gerobak", x, y);
    // Café Batavia's and the Kantor Pos' terraces spill onto the square
    for (let x = 31.4; x < 35.6; x += 1.3) b.place(b.pick(["meja_kafe_b", "meja_kafe_b", "meja_kafe_c"]), x, 46.1);
    for (let x = 4.4; x < 9.6; x += 1.3) b.place("meja_kafe_a", x, 46.1);
    b.spot(33.4, 46, 1.8, 6, "sit");
    b.spot(7, 46, 2, 5, "sit");
    // the crowd: strollers, tourists posing for photos at the museum steps and the cannon
    b.spot(fc.x, fc.y, 11, 22);
    b.spot(fc.x, 32, 4, 6, "idle");
    b.spot(fc.x, 33, 3.2, 7, "photo");
    b.spot(26, 43.4, 1.6, 4, "photo");
    b.spot(9.6, 41, 1.6, 3, "photo");
    b.spot(fc.x, fc.y, 3.2, 6, "sit");
    b.critters(20, 41, 4, 16, "merpati");
    b.critters(12, 36, 3, 8, "merpati");
    // ontel riders in their noni hats circling the square; an ondel-ondel troupe dancing along its north side
    b.mover({ pts: b.ring({ x0: 1.4, y0: 32.6, x1: 33.2, y1: 44.6 }), kind: "vehicle", keys: ["sepeda_0", "sepeda_1", "sepeda_2", "sepeda_3"], count: 9, speed: 3.4, loop: true });
    b.mover({ pts: b.ring({ x0: fc.x - 5.6, y0: fc.y - 4.6, x1: fc.x + 5.6, y1: fc.y + 4.6 }).reverse(), kind: "vehicle", keys: ["sepeda_1", "sepeda_2"], count: 3, speed: 2.6, loop: true });
    b.mover({ pts: [{ x: 3, y: 45.4 }, { x: 31, y: 45.4 }], kind: "sprite", keys: ["ondel_ondel"], count: 2, speed: 0.7, loop: false, sway: true });
    b.walk([{ x: 3, y: 45 }, { x: 31, y: 45 }], 3);
    // ---- east of Jl. Pos Kota: old trading houses, some abandoned
    const WAREHOUSE = [...COLONIAL_POOL, "bld_warehouse_b", "bld_warehouse_a", "bld_artdeco_a"];
    b.block({ x0: -14, y0: 24.8, x1: -7.2, y1: 30.8 }, { edges: [{ side: "x1", keys: OLD }] });
    b.block({ x0: -14, y0: 42.2, x1: -7.2, y1: 54 }, { edges: [{ side: "x1", keys: OLD }] });
    b.block({ x0: -34, y0: 24.8, x1: -14.4, y1: 54 }, { edges: [{ side: "y0", keys: WAREHOUSE }], inner: { homes: WAREHOUSE, trees: STREET_TREES, density: 0.9, laneColor: 0xc9bfa8 } });
    // ---- west: Kali Besar, both banks, and the Kota Intan bridge
    b.block({ x0: 40.8, y0: 35, x1: 48.9, y1: 54 }, { edges: [{ side: "x1", keys: OLD }, { side: "x0", keys: OLD }] });
    b.block({ x0: 40.8, y0: 24.8, x1: 48.9, y1: 30.8 }, { edges: [{ side: "x1", keys: OLD }, { side: "y1", keys: OLD }] });
    b.building("lm_toko_merah", 62.6, 27.8);
    b.block({ x0: 61.7, y0: 24.8, x1: 72, y1: 54 }, { edges: [{ side: "x0", keys: [...OLD, "bld_warehouse_a"] }, { side: "y0", keys: OLD }], inner: { homes: WAREHOUSE, trees: STREET_TREES, density: 0.9, lanes: false } });
    b.over("lm_kota_intan", 52.3, 49);
    b.spot(55.4, 50, 2, 6, "idle");
    for (const y of [-27, -12, 3, 10, 30, 36, 42]) {
      b.place("bangku", 52.6, y);
      b.spot(52.6, y + 0.6, 0.6, 2, "sit");
    }
    b.grove({ x0: 52.4, y0: WORLD.y0, x1: 53.2, y1: WORLD.y1 }, ["tree_ketapang"], 4);
    // anglers on the embankment, a couple of sampans moored in Kali Besar
    for (const y of [-20, -4, 14, 24, 39]) b.place("pemancing", 52.95, y, { force: true });
    for (const y of [-16, 6, 33]) b.over(b.pick(["perahu_a", "perahu_b"]), 54.2, y);
    // ---- between Jl. Lada and the back lane: the old banks, warehouses on the canal
    b.block({ x0: -34, y0: -1.8, x1: -7.2, y1: 19.8 }, { edges: [{ side: "y1", keys: ["bld_artdeco_a", "bld_artdeco_b", ...COLONIAL_POOL.slice(0, 4)] }, { side: "x1", keys: OLD }], inner: { homes: WAREHOUSE, trees: STREET_TREES, density: 0.85, laneColor: 0xc9bfa8 } });
    b.block({ x0: 40.8, y0: -1.8, x1: 48.9, y1: 19.8 }, { edges: [{ side: "x1", keys: [...OLD, "bld_warehouse_b"] }, { side: "y1", keys: OLD }], inner: { homes: WAREHOUSE, trees: STREET_TREES, lanes: false } });
    b.block({ x0: 61.7, y0: -1.8, x1: 72, y1: 19.8 }, { edges: [{ side: "y1", keys: OLD }, { side: "x0", keys: ["bld_warehouse_a", "bld_warehouse_b"] }], inner: { homes: WAREHOUSE, trees: STREET_TREES, lanes: false } });
    // ---- Stasiun Jakarta Kota and its tracks
    b.building("lm_stasiun_kota", -32.6, -21.5);
    for (const [x, y] of [[-31.6, -30.5], [-26.8, -28], [-22, -31], [-18.8, -26.5]] as const) b.over("krl_diam", x, y);
    b.spot(-23, -6.6, 2.5, 8, "idle");
    b.block({ x0: -13, y0: -21.6, x1: -7.2, y1: -7.2 }, { edges: [{ side: "y1", keys: RUKO_POOL }, { side: "x1", keys: RUKO_POOL }] });
    // ---- Glodok: shophouse blocks, the Petak Sembilan lane and the vihara
    const PECINAN = ["bld_pecinan_a", "bld_pecinan_b", "bld_pecinan_a", ...RUKO_POOL.slice(0, 8)];
    const pecinan: NeighbourhoodOpts = { homes: PECINAN, trees: STREET_TREES, density: 0.97, laneColor: 0xc9bfa8, props: ["lampion", "gerobak", "lampion"] };
    b.building("lm_klenteng", 23.4, -15.6);
    b.over("gapura_glodok", 19.5, -7.6);
    for (const r of [
      { x0: -1.8, y0: -15.8, x1: 18.8, y1: -7.2 },
      { x0: -12.2, y0: -30, x1: 18.8, y1: -21.2 },
      { x0: 22.8, y0: -15.8, x1: 35.8, y1: -7.2 },
      { x0: 22.8, y0: -30, x1: 35.8, y1: -21.2 },
      { x0: 40.8, y0: -15.8, x1: 48.9, y1: -7.2 },
      { x0: 40.8, y0: -30, x1: 48.9, y1: -21.2 },
      { x0: 61.7, y0: -15.8, x1: 72, y1: -7.2 },
    ]) {
      b.block(r, { edges: [{ side: "y1", keys: PECINAN }, { side: "x1", keys: PECINAN }, { side: "x0", keys: PECINAN }], inner: pecinan });
    }
    b.building("bld_mall", 63, -30);
    b.block({ x0: 61.7, y0: -30, x1: 72, y1: -21.2 }, { edges: [{ side: "y1", keys: PECINAN }], inner: pecinan });
    for (let y = -29.5; y < -8; y += 1.2) {
      b.place(b.pick(["tenda_a", "tenda_b", "gerobak"]), 19.5, y);
      b.place("lampion", 22.1, y + 0.6);
    }
    for (let x = -12; x < 49; x += 2.5) b.place("lampion", x, -6.6);
    // lantern strings across Petak Sembilan and over Jl. Pancoran by the gate
    for (let y = -28.5; y < -9; y += 3.2) b.lanternString({ x: 19.6, y }, { x: 22.2, y: y + 0.4 }, 150, 4);
    for (const x of [6, 14, 28, 36, 44]) b.lanternString({ x, y: -20.2 }, { x: x + 0.4, y: -16.8 }, 170, 5);
    b.spot(21, -18, 1.4, 6, "photo");
    b.spot(21, -25, 1.6, 8);
    // Toko Merah and the Kota Intan bridge draw the photographers too
    b.spot(61.4, 31, 1.6, 4, "photo");
    b.spot(55.4, 47.4, 1.4, 3, "photo");
    b.mover({ pts: [{ x: 51, y: WORLD.y0 + 1 }, { x: 51, y: WORLD.y1 - 1 }], kind: "vehicle", keys: ["sepeda_0", "sepeda_3"], count: 3, speed: 3.2, loop: false });
    sidewalks(b, STREET_TREES, ["lampion", "ontel_b", "gerobak"]);
    return ["bajaj", "ojek_2", "car", "angkot_0", "ojek_0", "bus_tj", "taxi"];
  },

  // Ancol, North Jakarta, on the bay. Orientation: north (the sea) is −gy,
  // east +gx, west −gx. The restaurant is on the park's main road, its block a
  // grove of palms. North: Pantai Festival's beach and promenade with the
  // gondola along the shore, the Jembatan Cinta pier, breakwaters, the
  // floating mosque and the marina. West: Dufan behind its rainbow gate.
  // East: the Atlantis water park and seaside cottages. South: the Ocean Dream
  // dome and car park, Pasar Seni's galleries, the eco-park lake, the main
  // gate and the elevated harbour toll road over Jl. R.E. Martadinata.
  ancol: (b) => {
    const shore = b.coast(-13, 1.6, 6);
    const dufan = { x0: -33, y0: -6, x1: -3, y1: 19.6 };
    b.fill(dufan, 0xe2dccf);
    b.mottle({ x0: -34, y0: 24, x1: 72, y1: 54 }, 60);
    const atlantis = { x0: 42, y0: -4.6, x1: 71, y1: 18 };
    b.fill(atlantis, 0xe9dfc6);
    for (const [x, y, rx, ry] of [[51, 4, 5.5, 3.6], [63, 9, 5, 3.4], [50, 13, 3, 2.4], [66, 0, 3, 2]] as const) {
      b.isoEllipse(x, y, rx + 0.6, ry + 0.6, 0xf3dfa8);
      b.isoEllipse(x, y, rx, ry, 0x4fc3e8);
      b.isoEllipse(x - rx * 0.3, y - ry * 0.3, rx * 0.4, ry * 0.3, 0xbfeaff);
    }
    b.isoEllipse(31, 33, 7, 5, 0x8fb27a);
    b.isoEllipse(31, 33, 6.3, 4.4, 0x5fb2d9);
    b.reserve({ x0: 24.5, y0: 28.5, x1: 37.5, y1: 37.5 });
    b.roads({
      front: { from: -3 },
      back: false,
      left: false,
      right: { from: -7 },
      extra: [
        { axis: "x", c0: 50.5, c1: 53.5, from: WORLD.x0, to: WORLD.x1, kind: "road" }, // Jl. R.E. Martadinata
        { axis: "y", c0: 21, c1: 24, from: 24, to: 50.5, kind: "road" }, // the road in from the main gate
      ],
    });
    // the beach promenade, palms and parasols on the sand
    b.footpath([{ x: WORLD.x0, y: -5.6 }, { x: WORLD.x1, y: -5.6 }], 1.4, C.plaza, 4);
    for (let x = WORLD.x0 + 1; x < WORLD.x1; x += b.range(1.6, 2.6)) {
      const y = shore(x) - b.range(0.8, 3.5);
      if (b.rand() < 0.45) b.tree(["palm_a", "palm_b", "tree_ketapang"], x, y);
      else b.place(b.pick(["parasol_a", "parasol_b", "parasol_c"]), x, y);
    }
    // the gondola along the shore
    const pylons = [-28, -14, 0, 14, 28, 42, 56, 70];
    for (const x of pylons) b.place("gondola_tiang", x, -8.4, { force: true });
    b.cable(pylons.map((x) => ({ x, y: -8.4 })), 172 * sizeOf("gondola_tiang"), 10 * sizeOf("gondola_tiang"));
    // the cabins ride the cable: eastbound on one side of the pylons, westbound on the other
    const gsag = 10 * sizeOf("gondola_tiang");
    const east = [{ x: WORLD.x0, y: -8.25 }, ...pylons.map((x) => ({ x, y: -8.25 })), { x: WORLD.x1, y: -8.25 }];
    b.mover({ pts: east, kind: "sprite", keys: ["gondola_a", "gondola_b", "gondola_c"], count: 9, speed: 2.2, loop: true, sag: gsag, bias: 60 });
    b.mover({ pts: east.map((p) => ({ x: p.x, y: -8.6 })).reverse(), kind: "sprite", keys: ["gondola_a", "gondola_b", "gondola_c"], count: 9, speed: 2.2, loop: true, sag: gsag, bias: 60 });
    // the sea: pier, breakwaters, floating mosque, marina and boats
    b.over("lm_jembatan_cinta", 18, -25.4);
    b.spot(18.8, -24.4, 0.8, 4, "idle");
    b.walk([{ x: 18.8, y: -13 }, { x: 18.8, y: -24.6 }], 3);
    for (const x of [-12, -4, 30, 62]) b.over("pemecah_ombak", x, -24);
    b.fill({ x0: 47.6, y0: -20, x1: 48.4, y1: -13 }, 0xc98b4e);
    b.over("lm_masjid_apung", 45, -26);
    b.walk([{ x: 48, y: -13 }, { x: 48, y: -20 }], 2);
    for (let x = -32; x < -20; x += 3.5) b.fill({ x0: x, y0: -28, x1: x + 0.5, y1: -17 }, 0xd9d4c8);
    for (const x of [-31.6, -28.1, -24.6]) b.over(b.pick(["yacht_a", "yacht_b"]), x, -24.5);
    b.over("ship_phinisi", 2, -29);
    b.over("perahu_a", 34, -20);
    b.over("perahu_b", 56, -18.5);
    b.mover({ pts: [{ x: -6, y: -17.6 }, { x: 40, y: -18.4 }], kind: "sprite", keys: ["banana_boat"], count: 1, speed: 5, loop: false });
    b.sparkle({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: -17.5 });
    // anglers at the end of the pier and on the breakwaters
    for (const [x, y] of [[19.6, -25.2], [-11.4, -23.6], [30.6, -23.6], [62.4, -23.6]] as const) b.place("pemancing", x, y, { force: true });
    // the beach: loungers, lifeguard towers, sunbathers, paddlers at the water's edge
    for (let x = WORLD.x0 + 3; x < WORLD.x1 - 2; x += 9.5) b.place("menara_lifeguard", x, shore(x) - 3, { force: true });
    for (let x = WORLD.x0 + 1.5; x < WORLD.x1; x += b.range(2.2, 3.6)) {
      if (x > 16 && x < 21) continue;
      b.place("kursi_pantai", x, shore(x) - b.range(1.6, 2.6));
      if (b.rand() < 0.5) b.spot(x, shore(x) - 2, 0.4, 1, "sit");
    }
    for (const x of [-24, -8, 6, 26, 40, 58]) b.spot(x, shore(x) - 6.6, 1.6, 4);
    for (const x of [-16, 12, 34, 52]) b.spot(x, shore(x) - 3, 1.6, 3, "photo");
    // ---- Dufan: rides around a loop promenade, food stalls, the rainbow gate
    b.footpath([{ x: -29, y: -2 }, { x: -7, y: -2 }, { x: -7, y: 17 }, { x: -29, y: 17 }, { x: -29, y: -2 }], 1.4, C.plaza, 4);
    b.footpath([{ x: -13, y: 17 }, { x: -13, y: 19.6 }], 1.6, C.plaza, 4);
    b.building("lm_istana_boneka", -27.4, 6.4);
    // shade trees go in before the rides claim their ground
    for (const r of [{ x0: -33, y0: -6, x1: -29.8, y1: 19.6 }, { x0: -6.2, y0: -6, x1: -3, y1: 19.6 }, { x0: -29, y0: 17.8, x1: -15, y1: 19.6 }]) b.grove(r, ["tree_round", "palm_a", "tree_flamboyan"], 2.4);
    b.reserve(dufan, true);
    b.place("lm_bianglala", -25, 1);
    b.place("lm_coaster", -14.2, 4.2);
    b.place("lm_kora", -9.4, 0.8);
    b.place("lm_hysteria", -9, 10.2);
    b.place("komidi_putar", -17.2, 14.4);
    b.place("komidi_putar", -12, 14.4, { flip: true });
    b.over("gerbang_dufan", -15.4, 18.8);
    for (let x = -28; x < -8; x += 1.6) b.place(b.pick(["tenda_a", "tenda_b", "gerobak", "parasol_a"]), x, -3.4);
    b.spot(-18, 4, 7, 18);
    b.spot(-18, 13, 6, 12);
    b.spot(-13, 20.4, 1.6, 6, "idle");
    b.spot(-15.4, 21.2, 1.4, 4, "photo");
    b.spot(-22, 9.6, 2, 5, "photo");
    for (const [x, y] of [[-27, -3.4], [-20, 16.8], [-9, 16.8]] as const) b.place("kerak_telor", x, y);
    // ---- east: Atlantis water park, then the cottages
    b.reserve({ x0: 44.9, y0: 0, x1: 57.1, y1: 8 });
    b.reserve({ x0: 57.4, y0: 5.2, x1: 68.6, y1: 12.8 });
    b.reserve({ x0: 46.4, y0: 10.2, x1: 53.6, y1: 15.8 });
    b.reserve({ x0: 62.4, y0: -2.6, x1: 69.6, y1: 2.6 });
    b.grove(atlantis, ["palm_a", "palm_b"], 2.6);
    b.reserve(atlantis, true);
    // the slides run down into the pools
    for (const [x, y] of [[57.4, 4.6], [45.6, 9.6], [69, 13.4]] as const) b.place("waterslide", x, y, { force: true });
    b.spot(51, 4, 4.5, 12, "sit");
    b.spot(63, 9, 4, 8, "sit");
    b.fountainFx(51, 4, 70, 1.4);
    b.fountainFx(63, 9, 50, 1.1);
    b.sparkle({ x0: 47, y0: 1.5, x1: 55, y1: 6.5 });
    b.sparkle({ x0: 59.5, y0: 7, x1: 66.5, y1: 11 });
    // the seaside resort east of the park road: rows of cottages (and a hotel or two) facing sandy promenades lined with palms
    const resort = { x0: 41.2, y0: 25.2, x1: 72, y1: 45.4 };
    b.fill(resort, 0xa8d872);
    for (let y = resort.y0; y < resort.y1 - 3; y += 5.6) {
      const row = { x0: resort.x0 + 0.2, y0: y + 0.2, x1: resort.x1 - 0.2, y1: Math.min(resort.y1 - 0.2, y + 4.5) };
      if (y + 5.4 < resort.y1) {
        const prom = { x0: resort.x0, y0: y + 4.6, x1: resort.x1, y1: y + 5.4 };
        b.fill(prom, 0xd9cba6);
        b.fill({ ...prom, y0: prom.y0 + 0.06, y1: prom.y1 - 0.06 }, 0xefe3c4);
        b.reserve(prom, true);
        b.walk([{ x: prom.x0 + 0.4, y: prom.y0 + 0.4 }, { x: prom.x1 - 0.4, y: prom.y0 + 0.4 }], 2);
      }
      b.frontage({ ...row, y1: row.y1 - 0.15 }, "y1", ["cottage_ancol_a", "cottage_ancol_b", "cottage_ancol_a", "cottage_ancol_b", "cottage_ancol_a", "cottage_ancol_b", "bld_hotel_b"], 0.92, [0.45, 0.8]);
      for (let x = row.x0 + 1.2; x < row.x1 - 0.5; x += 2.6) b.place(b.pick(["palm_a", "palm_b"]), x, row.y1 - 0.1);
      b.forest({ ...row, y1: row.y0 + 1.5 }, ["palm_a", "palm_b", "tree_kamboja", "bush"], 0.35);
      b.spot((row.x0 + row.x1) / 2, row.y1 + 0.4, 6, 4);
    }
    // ---- south: Ocean Dream dome and the car park, Pasar Seni, the lake, the gate
    b.building("lm_ocean_dream", -33.4, 25.6);
    b.spot(-25, 30, 1.6, 6, "idle");
    const park = { x0: -24, y0: 25.6, x1: -4, y1: 44.6 };
    b.fill(park, 0x8a8f96);
    b.reserve(park);
    for (let x = park.x0 + 0.6; x < park.x1 - 0.6; x += 0.56) {
      for (const y of [27.2, 30.6, 34, 37.4, 40.8]) {
        b.pen.quad(x, y - 0.9, x + 0.03, y + 0.9, 0xf4f6f8);
        if (b.rand() < 0.7) b.place(`car_${Math.floor(b.rand() * 4)}_y`, x + 0.28, y, { force: true });
      }
    }
    b.grove({ x0: -34, y0: 31, x1: -24.4, y1: 48.4 }, ["tree_ketapang", "palm_a", "tree_round"], 2.4);
    // Pasar Seni: galleries in rows along little lanes, painters at their easels
    const ps = { x0: -1.8, y0: 25.2, x1: 19.8, y1: 45.2 };
    b.fill(ps, 0xd8cdb5);
    for (let y = ps.y0 + 0.4; y < ps.y1 - 2; y += 3.4) {
      for (let x = ps.x0 + 0.4; x < ps.x1 - 2; x += 3.2) b.building(b.rand() < 0.15 ? "bld_joglo" : b.pick(["galeri_seni_a", "galeri_seni_b"]), x, y, { optional: true });
    }
    for (let i = 0; i < 12; i++) b.place("easel", b.range(ps.x0, ps.x1), b.range(ps.y0, ps.y1));
    b.spot(9, 35, 8, 14);
    b.grove({ x0: 24, y0: 25.2, x1: 37.8, y1: 45.2 }, ["tree_round", "tree_ketapang", "bamboo"], 2.4);
    b.over("gerbang_ancol", 20.55, 40.5);
    // the elevated harbour toll road, with its own traffic driving on the deck
    const TOL_Y = 46;
    // deck height and lane centres come from the overpass drawing itself (one tile per layout tile at its scale 5)
    const DECK_Z = TOL_DECK_Z * sizeOf("tol_layang");
    const lanePos = (i: number) => (TOL_LANES[i] ?? 1) * sizeOf("tol_layang") * PER_M;
    for (let x = WORLD.x0; x < WORLD.x1; x += 6) b.over("tol_layang", x, TOL_Y);
    const TOLL_TRAFFIC = ["car_0", "car_1", "car_2", "car_3", "taxi", "bus_tj", "truck", "car_4"];
    TOL_LANES.forEach((_, i) => {
      // the two lanes nearer the back edge run one way, the two nearer the front the other
      const dir = i < 2 ? 1 : -1;
      const pts = [{ x: WORLD.x0, y: TOL_Y + lanePos(i) }, { x: WORLD.x1, y: TOL_Y + lanePos(i) }];
      b.mover({ pts: dir > 0 ? pts : pts.reverse(), kind: "vehicle", keys: TOLL_TRAFFIC, count: 6, speed: 10 + i * 1.5, loop: true, z: DECK_Z, bias: 1600 });
    });
    sidewalks(b, ["palm_a", "palm_b", "tree_ketapang"]);
    return ["car", "taxi", "ojek_2", "car", "angkot_1", "bus_tj"];
  },

  // Dago, Bandung: Jl. Ir. H. Juanda under its tall old trees, factory outlets
  // in Dutch villas, a winding road up to the pine forest of Dago Pakar, and
  // Gedung Sate with the Gasibu field in front.
  dago: (b) => {
    b.backdrop("hills");
    b.fill({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: -16 }, C.forest);
    b.mottle({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: -16 }, 40, [0x4f9a48, 0x66b452, 0x47903f]);
    b.mottle({ x0: WORLD.x0, y0: -16, x1: WORLD.x1, y1: WORLD.y1 }, 100);
    b.fill({ x0: 44, y0: 8, x1: 58, y1: 18 }, 0x9be070);
    b.roads();
    b.curveRoad([{ x: 20, y: -7 }, { x: 18, y: -13 }, { x: 24, y: -18 }, { x: 16, y: -23 }, { x: 22, y: -29 }]);
    // the boulevard's tall trees and the factory outlets in old villas
    for (let x = -30; x < 70; x += 3) b.place(b.pick(["tree_mangga", "tree_ketapang"]), x, -7.6, { scale: 1.35 });
    b.frontage({ x0: -30, y0: -15, x1: 70, y1: -9 }, "y1", [...COLONIAL_POOL, "bld_cafe_a", "bld_cafe_b"], 0.8);
    for (const [x, y] of [[10, -20], [28, -22], [-14, -24], [44, -26]] as const) b.building(b.pick(["bld_cafe_a", "bld_villa", "bld_cafe_b"]), x, y);
    b.forest({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: -16 }, PINES, 0.6, 1.35);
    // Gedung Sate and the Gasibu field
    b.building("lm_gedung_sate", 46, 0.5);
    b.reserve({ x0: 44, y0: 8, x1: 58, y1: 18 });
    b.spot(51, 13, 5, 10);
    b.walk([{ x: 44.5, y: 8.5 }, { x: 57.5, y: 8.5 }, { x: 57.5, y: 17.5 }, { x: 44.5, y: 17.5 }, { x: 44.5, y: 8.5 }], 3);
    b.cluster({ x0: 59, y0: -5, x1: 71, y1: 53 }, [...COLONIAL_POOL, ...TOWER_POOL.slice(0, 3)], 20, 1.5);
    b.neighbourhood({ x0: 42, y0: 20, x1: 58, y1: 53 }, { homes: HOUSE_POOL, trees: PINES });
    b.neighbourhood(LEFT, { homes: [...HOUSE_POOL, ...COLONIAL_POOL], trees: [...PINES, "tree_round"], density: 0.6 });
    b.neighbourhood(FRONT, { homes: [...HOUSE_POOL, "bld_cafe_a"], trees: PINES });
    sidewalks(b, ["pine_light", "tree_round"]);
    return ["car", "angkot_1", "ojek_0", "ojek_1"];
  },

  // Braga: narrow Jl. Braga of art-deco shopfronts and painters, Gedung Merdeka
  // and its flags on Jl. Asia-Afrika, the globe monument, and Masjid Raya
  // Bandung's twin minarets over the green alun-alun.
  braga: (b) => {
    b.mottle(WORLD, 60);
    b.fill({ x0: 12, y0: 36, x1: 32, y1: 46 }, 0x6fd36a);
    for (let x = 12; x < 32; x += 2) b.fill({ x0: x, y0: 36, x1: x + 1, y1: 46 }, 0x62c460, 0.6);
    b.roads({ back: { kind: "street" } });
    // Jl. Braga: art deco on both sides, easels on the cobbles
    b.frontage({ x0: -33, y0: -14, x1: 71, y1: -8 }, "y1", ["bld_artdeco_a", "bld_artdeco_b", "lm_siola", "bld_cafe_b"], 1);
    for (let x = -30; x < 70; x += b.range(2.5, 4.5)) {
      b.place("easel", x, -7.5, { flip: b.rand() < 0.5 });
      if (b.rand() < 0.5) b.spot(x + 0.6, -7.3, 0.4, 1, "idle");
    }
    b.neighbourhood({ x0: -33, y0: -29, x1: 71, y1: -15 }, { homes: [...HOUSE_POOL.slice(0, 14), ...COLONIAL_POOL], trees: STREET_TREES });
    // across Jl. Asia-Afrika: Gedung Merdeka with its row of flags, the globe
    b.building("lm_gedung_merdeka", 0, 27);
    for (let x = 0; x < 9; x += 1.1) b.place("umbul", x, 26.2);
    b.building("lm_globe", 42, 26);
    b.spot(43, 27, 2, 4);
    // Masjid Raya and the alun-alun
    b.building("lm_masjid_raya", 18, 27.5);
    b.reserve({ x0: 12, y0: 36, x1: 32, y1: 46 });
    b.spot(22, 41, 7, 14);
    b.cluster(RIGHT, ["bld_artdeco_a", "bld_artdeco_b", ...TOWER_POOL.slice(0, 4), ...COLONIAL_POOL], 50, 0.9);
    b.neighbourhood(LEFT, { homes: [...HOUSE_POOL, ...COLONIAL_POOL], trees: STREET_TREES });
    b.neighbourhood({ x0: -1, y0: 47, x1: 35, y1: 53 }, { homes: HOUSE_POOL, trees: STREET_TREES, lanes: false });
    b.cluster({ x0: 33, y0: 30, x1: 41, y1: 53 }, ["bld_artdeco_a", "bld_cafe_a"], 8, 0.8);
    sidewalks(b, STREET_TREES, ["flag_id"]);
    return ["car", "angkot_1", "ojek_0", "ojek_1"];
  },

  // Lembang: tea slopes under Tangkuban Perahu, the Bosscha Observatory domes
  // on the hill, the floating market lake, strawberry farms and horses.
  lembang: (b) => {
    b.backdrop("flat");
    b.teaRows({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: -3 });
    b.fill({ x0: 14, y0: -26, x1: 30, y1: -14 }, 0x9be070);
    b.isoEllipse(-18, 8, 9, 7, 0x5fb2d9);
    b.isoEllipse(-18, 8, 7.5, 5.8, 0x7cc6e8);
    b.fill({ x0: -33, y0: 27, x1: -6, y1: 53 }, 0x8fd35c);
    for (let x = -32; x < -7; x += 1.1) for (let y = 28; y < 52; y += 1.1) if (b.rand() < 0.75) b.pen.circle(x, y, 0, 2.2, 0xe5302c);
    b.mottle({ x0: -2, y0: -2, x1: 71, y1: 53 }, 90);
    b.roads({ back: false, left: false });
    b.curveRoad([{ x: 40, y: -2 }, { x: 34, y: -8 }, { x: 30, y: -14 }, { x: 34, y: -22 }, { x: 46, y: -28 }]);
    b.curveRoad([{ x: -3, y: 21 }, { x: -7, y: 16 }, { x: -7.5, y: 4 }, { x: -10, y: -3 }, { x: -22, y: -8 }, { x: -32, y: -12 }]);
    // Bosscha Observatory on its hilltop
    b.building("lm_bosscha", 19, -23);
    b.building("lm_bosscha_s", 15, -18);
    b.building("lm_bosscha_s", 24, -17);
    b.building("var_colonial_5", 16, -14);
    b.reserve({ x0: 14, y0: -26, x1: 30, y1: -12 });
    b.spot(21, -15, 3, 5);
    b.forest({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: -3 }, PINES, 0.25, 1.2);
    for (let i = 0; i < 4; i++) b.building("gubuk", b.range(-28, 66), b.range(-26, -6), { optional: true });
    // floating market: boats and stall pavilions on the lake
    for (const [x, y] of [[-24, 6], [-20, 10], [-15, 5], [-13, 10], [-21, 3]] as const) b.building(b.pick(["perahu_a", "perahu_b"]), x, y, { flip: b.rand() < 0.4 });
    b.reserve({ x0: -27, y0: 1, x1: -9, y1: 15 });
    for (const [x, y] of [[-27, 12], [-12, 14], [-28, 2]] as const) b.place(b.pick(["tenda_a", "tenda_b"]), x, y);
    b.spot(-18, 15.5, 4, 8);
    b.scatter({ x0: -32, y0: 28, x1: -8, y1: 52 }, ["gubuk"], 2);
    b.spot(-20, 40, 8, 6, "wander", "farmer");
    // farmhouses, villas and horses for riding
    b.neighbourhood(RIGHT, { homes: [...HOUSE_POOL, "bld_villa"], trees: [...PINES, "bamboo"], density: 0.55 });
    b.critters(46, 4, 3, 4, "kuda");
    b.critters(20, 30, 3, 3, "kuda");
    b.neighbourhood({ x0: -1, y0: 33, x1: 35, y1: 53 }, { homes: [...HOUSE_POOL, "bld_villa"], trees: [...PINES, "bamboo"], density: 0.55 });
    b.forest({ x0: -1, y0: 26, x1: 35, y1: 32 }, PINES, 0.4);
    sidewalks(b, PINES);
    return ["car", "ojek_0", "angkot_1", "andong"];
  },

  // Malioboro: the street itself — arcaded shopfronts, lesehan mats, becak and
  // andong — running north to the Tugu; Pasar Beringharjo, Benteng Vredeburg
  // and Gedung Agung on the far side.
  malioboro: (b) => {
    b.mottle(WORLD, 50);
    b.isoEllipse(61.5, 22.5, 3.6, 3.2, C.plaza);
    b.roads({
      front: { to: 58 },
      extra: [{ axis: "y", c0: 64, c1: 67, from: WORLD.y0, to: WORLD.y1, kind: "road" }],
    });
    b.building("lm_tugu_jogja", 60.5, 21.5);
    b.reserve({ x0: 58.5, y0: 19, x1: 63.5, y1: 26 });
    // the arcades across Malioboro, lesehan on the pavement
    b.frontage({ x0: -33, y0: 26, x1: 58, y1: 31 }, "y1", RUKO_POOL, 1);
    for (let x = -30; x < 56; x += b.range(2.2, 3.6)) {
      b.place(b.pick(["lesehan", "lesehan", "gerobak", "becak_x", "andong_x"]), x, 25.6);
      if (b.rand() < 0.6) b.spot(x + 0.4, 25.8, 0.4, 2, "sit");
    }
    b.neighbourhood({ x0: -33, y0: 32, x1: 58, y1: 53 }, { homes: [...HOUSE_POOL, ...RUKO_POOL], trees: KAMPUNG_TREES, props: ["gerobak"] });
    // Pasar Beringharjo, Benteng Vredeburg and Gedung Agung beyond
    b.building("lm_gedung_agung", -21, -15);
    b.building("lm_beringharjo", 2, -14);
    b.building("lm_vredeburg", 18, -17);
    b.place("tenda_a", 4, -8);
    b.place("tenda_b", 9, -8);
    b.spot(7, -8, 4, 10);
    b.frontage({ x0: 30, y0: -14, x1: 71, y1: -8 }, "y1", RUKO_POOL, 1);
    b.neighbourhood({ x0: -33, y0: -29, x1: 71, y1: -18 }, { homes: [...HOUSE_POOL, ...RUKO_POOL, "bld_pecinan_a"], trees: KAMPUNG_TREES, props: ["becak_x"] });
    b.cluster({ x0: 42, y0: -1, x1: 62, y1: 18 }, ["bld_mall", ...RUKO_POOL], 10, 0.6);
    b.cluster({ x0: 68, y0: -29, x1: 71, y1: 53 }, RUKO_POOL, 10, 0.5);
    b.neighbourhood(LEFT, { homes: [...HOUSE_POOL, "bld_pecinan_a", "bld_pecinan_b"], trees: KAMPUNG_TREES });
    sidewalks(b, STREET_TREES, ["umbul", "gerobak"]);
    return ["becak", "andong", "ojek_0", "ojek_1", "car"];
  },

  // Kraton: the north alun-alun with its fenced twin banyans, the Pagelaran
  // pavilion and the palace walls; Masjid Gedhe Kauman to the west; Taman Sari's
  // pools; abdi dalem kampung with joglo houses.
  kraton: (b) => {
    b.backdrop("volcano", true);
    b.mottle(WORLD, 70);
    const aa = { x0: -13, y0: -24, x1: 50, y1: -8 };
    b.fill(aa, C.field);
    b.mottle(aa, 40, [0xe0cfa2, 0xeee0bc, 0xdcca9a]);
    b.path([{ x: 18.5, y: -8 }, { x: 18.5, y: -24 }], 1.4, 0xd8c79c);
    b.roads({
      back: { from: -16, to: 72 },
      left: { from: -2 },
      right: { from: -2 },
      extra: [
        { axis: "y", c0: -19, c1: -16, from: WORLD.y0, to: WORLD.y1, kind: "road" },
        { axis: "y", c0: 52, c1: 55, from: WORLD.y0, to: -2, kind: "road" },
      ],
    });
    // twin banyans in their fences
    b.building("pagar_beringin", 12, -18);
    b.building("pagar_beringin", 22, -18);
    b.place("tree_beringin", 13.5, -16.5, { scale: 1.1 });
    b.place("tree_beringin", 23.5, -16.5, { scale: 1.1, flip: true });
    // the palace front: Pagelaran and the whitewashed walls
    b.building("lm_pagelaran", 12.5, -29.5);
    for (let x = -13; x + 6 < 52; x += 6) if (x + 6 < 12 || x > 25) b.building("tembok_x", x, -25.5);
    // inside the walls: the palace's joglo halls and pavilions
    b.cluster({ x0: -13, y0: -30, x1: 52, y1: -25.5 }, ["bld_joglo", "bld_bale_s", "bld_bale"], 40, 0.5);
    b.forest({ x0: -13, y0: -30, x1: 52, y1: -25.5 }, ["tree_mangga", "tree_round", "tree_beringin"], 0.25);
    b.reserve(aa);
    b.spot(18, -14, 12, 16);
    b.spot(5, -11, 4, 4);
    for (const [x, y] of [[-10, -10], [0, -10], [36, -10], [46, -10]] as const) b.place("gerobak", x, y);
    // Masjid Gedhe Kauman west of the square
    b.building("lm_masjid_gedhe", -30, -27);
    b.spot(-26, -18, 3, 5);
    b.neighbourhood({ x0: -33, y0: -14, x1: -21, y1: -2 }, { homes: [...HOUSE_POOL, "bld_joglo"], trees: KAMPUNG_TREES, lanes: false });
    // Taman Sari's pools in the south-west
    b.building("lm_tamansari", -30, 4);
    b.spot(-26, 12, 3, 5);
    b.neighbourhood({ x0: -14, y0: -1, x1: -8, y1: 53 }, { homes: HOUSE_POOL, trees: KAMPUNG_TREES, lanes: false });
    b.neighbourhood({ x0: -33, y0: 14, x1: -21, y1: 53 }, { homes: [...HOUSE_POOL, "bld_joglo"], trees: KAMPUNG_TREES });
    b.neighbourhood({ x0: 42, y0: -1, x1: 71, y1: 53 }, { homes: [...HOUSE_POOL, "bld_joglo", ...RUKO_POOL.slice(0, 4)], trees: KAMPUNG_TREES });
    b.neighbourhood({ x0: 56, y0: -29, x1: 71, y1: -8 }, { homes: [...HOUSE_POOL, "bld_joglo"], trees: KAMPUNG_TREES, lanes: false });
    b.neighbourhood(FRONT, { homes: HOUSE_POOL, trees: [...KAMPUNG_TREES, "bamboo"], specials: ["bld_joglo"] });
    for (let y = 0; y < 18; y += b.range(2.5, 4)) b.place(b.pick(["becak_y", "andong_y"]), -7.6, y);
    sidewalks(b, KAMPUNG_TREES);
    return ["becak", "andong", "ojek_0", "ojek_1"];
  },

  // Prambanan: the temple court — Shiva's tall candi between Brahma and Vishnu,
  // the vahana temples facing them, rows of small perwara shrines — amid rice
  // fields, with Merapi smoking in the distance.
  prambanan: (b) => {
    b.backdrop("volcano", true);
    b.paddies({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: -2 }, 0.25);
    b.isoEllipse(17, -17, 18, 13, 0x9fd56f);
    b.fill({ x0: 1, y0: -30, x1: 33, y1: -4 }, 0xc9bfa6);
    b.fill({ x0: 7, y0: -27.5, x1: 27, y1: -9 }, 0xd6cdb9);
    b.paddies(LEFT, 0.2);
    b.paddies({ x0: 56, y0: -1, x1: 71, y1: 53 }, 0.2);
    b.roads({ back: false, left: false });
    // perwara shrines in rows around the court
    for (let x = 1.6; x < 31; x += 2.4) {
      b.building("lm_candi_xs", x, -29.6);
      b.building("lm_candi_xs", x, -6);
    }
    for (let y = -27; y < -7; y += 2.4) {
      b.building("lm_candi_xs", 1.6, y);
      b.building("lm_candi_xs", 30.6, y);
    }
    // the three great temples and the vahana temples facing them
    b.building("lm_candi", 6.6, -26.5);
    b.building("lm_candi_shiva", 13.1, -27.4);
    b.building("lm_candi", 22.9, -26.5);
    for (const x of [9.5, 15.5, 22.5]) b.building("lm_candi_s", x, -15);
    b.building("lm_candi_s", 26, -20);
    b.building("lm_candi_s", 4.5, -20);
    b.reserve({ x0: 1, y0: -30, x1: 33, y1: -3 });
    b.spot(17, -11, 5, 10);
    b.spot(17, -18, 6, 6);
    b.walk([{ x: 17, y: -2 }, { x: 17, y: -9 }], 3);
    b.forest({ x0: 33, y0: -29, x1: 40, y1: -4 }, ["palm_a", "palm_b", "tree_mangga"], 0.4);
    for (let i = 0; i < 5; i++) b.building("gubuk", b.range(-30, -6), b.range(-28, -6), { optional: true });
    b.scatter(LEFT, ["palm_a", "palm_b", "gubuk"], 10);
    b.neighbourhood({ x0: 42, y0: -1, x1: 55, y1: 53 }, { homes: HOUSE_POOL, trees: [...TROPICAL, "bamboo"], density: 0.55 });
    b.neighbourhood(FRONT, { homes: HOUSE_POOL, trees: [...TROPICAL, "bamboo"], density: 0.6 });
    sidewalks(b, ["palm_a", "tree_mangga"]);
    return ["ojek_0", "becak", "car", "ojek_1"];
  },

  // Tunjungan, Surabaya: Jl. Tunjungan's heritage front — Hotel Majapahit and
  // the Siola tower — malls and towers behind; the submarine monument beside
  // the Kalimas river; the Heroes Monument park.
  tunjungan: (b) => {
    b.mottle(WORLD, 50);
    b.fill({ x0: -1, y0: 26, x1: 35, y1: 42 }, C.park);
    b.isoEllipse(16, 34, 7, 5, C.plaza);
    b.path([{ x: 0, y: 30 }, { x: 9, y: 34 }, { x: 16, y: 34 }], 1, C.plaza);
    b.path([{ x: 16, y: 34 }, { x: 25, y: 38 }, { x: 35, y: 37 }], 1, C.plaza);
    b.river(48, 3, 0.6);
    b.roads();
    b.building("lm_tugu_pahlawan", 14.5, 32.5);
    b.reserve({ x0: 9, y0: 29, x1: 23, y1: 39 });
    b.spot(16, 35, 5, 7);
    b.critters(18, 37, 2, 4, "merpati");
    b.forest({ x0: -1, y0: 26, x1: 35, y1: 42 }, ["tree_round", "tree_flamboyan", "tree_ketapang"], 0.4);
    b.building("var_colonial_1", 26, 27);
    // Jl. Tunjungan's heritage frontage, malls and towers behind
    b.building("lm_majapahit", -22, -11);
    b.building("lm_siola", 8, -13);
    b.frontage({ x0: 14, y0: -14, x1: 71, y1: -8 }, "y1", ["bld_artdeco_a", "bld_artdeco_b", ...COLONIAL_POOL.slice(0, 4)], 1);
    b.cluster({ x0: -33, y0: -29, x1: 71, y1: -15 }, [...TOWER_POOL, "bld_mall", "bld_mall"], 130, 1.2);
    // the submarine monument on the bank of the Kalimas
    b.building("lm_kapal_selam", 52, 2);
    b.spot(56, 6, 3, 6);
    b.cluster({ x0: 52, y0: 8, x1: 71, y1: 53 }, [...TOWER_POOL, "bld_hotel_a"], 40, 1.2);
    b.cluster({ x0: 42, y0: 8, x1: 46, y1: 53 }, ["bld_cafe_a", "bld_cafe_b"], 8, 1);
    b.cluster(LEFT, ["bld_hotel_b", ...COLONIAL_POOL, ...TOWER_POOL], 70, 1.2);
    b.cluster({ x0: -1, y0: 43, x1: 35, y1: 53 }, [...COLONIAL_POOL, ...TOWER_POOL], 30, 1);
    sidewalks(b, STREET_TREES, ["flag_id"]);
    return ["car", "angkot_2", "ojek_0", "truck", "ojek_1"];
  },

  // Tanjung Perak: the port — the passenger terminal with a Pelni liner and
  // tugboats, cargo ships under the gantry cranes, container yards, the
  // lighthouse, and the warehouses of the harbour district.
  perak: (b) => {
    const quayEdge = -14;
    b.fill({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: quayEdge }, C.seaDeep);
    b.fill({ x0: WORLD.x0, y0: quayEdge - 2, x1: WORLD.x1, y1: quayEdge }, C.sea);
    for (let i = 0; i < 120; i++) {
      const x = b.range(WORLD.x0, WORLD.x1);
      const y = b.range(WORLD.y0, quayEdge - 1);
      b.pen.quad(x, y, x + b.range(0.5, 1.1), y + 0.08, 0xbfe8f7, 0, 0.7);
    }
    b.fill({ x0: WORLD.x0, y0: quayEdge, x1: WORLD.x1, y1: -7 }, C.concrete);
    b.fill({ x0: WORLD.x0, y0: quayEdge, x1: WORLD.x1, y1: quayEdge + 0.4 }, 0xf2b33d);
    b.fill(LEFT, C.concrete);
    for (let x = -33; x < -8; x += 4) b.fill({ x0: x, y0: -1, x1: x + 0.08, y1: 53 }, 0xf4f6f8, 0.6);
    b.roads({ left: { from: quayEdge }, right: { from: quayEdge } });
    b.life.birds = "camar";
    // passenger terminal, the Pelni liner and tugs
    b.building("lm_terminal", -30, -13, { tint: 0xcfe6ff });
    b.building("ship_pelni", -16, -19.5);
    b.building("kapal_tunda", -2, -21);
    b.building("kapal_tunda", 2, -25);
    b.spot(-6, -9, 4, 8);
    // cargo wharf: gantry cranes over the ships, stacked containers
    b.building("ship_cargo", 12, -21);
    b.building("ship_cargo", 34, -20.5);
    for (const x of [14, 24, 34, 44]) b.place("lm_crane", x + b.range(-0.5, 0.5), -23, { bias: 11 * 100 - 20 });
    b.building("ship_phinisi", 56, -24);
    b.place("lm_lighthouse", 66, -12);
    for (let x = 12; x < 60; x += b.range(3.3, 4.5)) if (b.rand() < 0.75) b.building("lm_containers", x, -11 + b.range(-0.5, 0.5), { flip: b.rand() < 0.3, optional: true });
    for (let x = -32; x < -10; x += b.range(3.3, 4.5)) for (let y = 0; y < 50; y += b.range(2.4, 3.5)) if (b.rand() < 0.65) b.building("lm_containers", x, y, { flip: b.rand() < 0.4, optional: true });
    for (const x of [16, 26, 36, 46]) b.spot(x, -12, 2, 2, "wander");
    b.cluster(RIGHT, ["bld_warehouse_a", "bld_warehouse_b"], 70, 0.8);
    b.neighbourhood(FRONT, { homes: [...HOUSE_POOL, "bld_warehouse_a"], trees: STREET_TREES, density: 0.75 });
    sidewalks(b, STREET_TREES);
    return ["truck", "car", "ojek_0", "truck", "angkot_2"];
  },

  // Kenjeran: the fishing village and its beach — boats pulled up on the sand,
  // fish drying on racks — Sanggar Agung's giant Kwan Im statue by the sea,
  // the arches of Jembatan Suroboyo, and Suramadu out across the strait.
  kenjeran: (b) => {
    const shore = b.coast(-13, 2, 6);
    b.mottle({ x0: WORLD.x0, y0: -1, x1: WORLD.x1, y1: WORLD.y1 }, 90);
    b.roads({ back: false, left: false, right: { from: -9 } });
    // Jembatan Suroboyo along the shore, Suramadu offshore
    b.building("lm_suroboyo", 4, -20);
    b.over("lm_bridge_pylon", 61.2, -24.6);
    for (const y of [-19.8, -31.8, -39]) b.over("lm_bridge_span", 61.8, y);
    // Sanggar Agung: temple and the giant Kwan Im on the seafront
    b.building("lm_klenteng", 42, -8);
    b.building("lm_kwanim", 50, -13);
    b.spot(47, -4, 3, 8);
    // fishing boats on the water and pulled up on the sand
    for (const [x, y] of [[-26, -21], [-12, -24], [20, -26], [34, -22]] as const) b.building(b.pick(["perahu_a", "perahu_b"]), x, y);
    for (let x = -30; x < 36; x += b.range(2.6, 4.5)) b.building(b.pick(["perahu_a", "perahu_b"]), x, shore(x) - b.range(2.5, 4), { flip: b.rand() < 0.3 });
    for (let x = -30; x < 30; x += b.range(5, 8)) {
      b.place("jemuran_ikan", x, shore(x) - 1);
      b.spot(x + 1, shore(x) - 0.6, 0.8, 1, "idle");
    }
    // kampung nelayan: tight lanes of small houses
    b.neighbourhood({ x0: -33, y0: -6, x1: -2, y1: 53 }, { homes: HOUSE_POOL.slice(0, 16), trees: TROPICAL, density: 0.9, props: ["jemuran_ikan", "gerobak"] });
    b.neighbourhood({ x0: 42, y0: 6, x1: 71, y1: 53 }, { homes: [...HOUSE_POOL, ...RUKO_POOL.slice(0, 6)], trees: TROPICAL });
    b.frontage({ x0: -1, y0: 26, x1: 36, y1: 31 }, "y1", RUKO_POOL, 0.7);
    b.neighbourhood({ x0: -1, y0: 32, x1: 36, y1: 53 }, { homes: HOUSE_POOL, trees: TROPICAL });
    sidewalks(b, ["palm_a", "tree_ketapang"]);
    return ["car", "ojek_0", "angkot_2", "ojek_1"];
  },

  // Seminyak: the wide sunset beach — beanbags, umbrellas, surfers — a beach
  // club with its pool, Pura Petitenget by the sand, villas and boutiques.
  seminyak: (b) => {
    const shore = b.coast(-15, 2.5, 9);
    b.mottle({ x0: WORLD.x0, y0: -6, x1: WORLD.x1, y1: WORLD.y1 }, 110, [0x93dc58, 0x7ccc48, 0x9fe06a]);
    b.roads({ back: false, left: false, right: { from: -8 } });
    for (let x = WORLD.x0 + 1; x < WORLD.x1; x += b.range(1.2, 2.4)) {
      const y = shore(x) - b.range(0.5, 6);
      const roll = b.rand();
      if (roll < 0.3) b.tree(["palm_a", "palm_b"], x, y);
      else if (roll < 0.65) b.place(b.pick(["beanbag_a", "beanbag_b", "beanbag_c"]), x, y);
      else b.place(b.pick(["parasol_a", "parasol_b", "parasol_c"]), x, y);
    }
    for (const [x, y] of [[-20, -22], [6, -24], [30, -21], [50, -25]] as const) b.place("peselancar", x, y);
    b.building("lm_beachclub", 44, -9);
    b.spot(48, -6, 3, 8);
    b.building("lm_pura_gate", -20, -8);
    b.building("bld_bale_s", -16, -7);
    b.spot(-18, -4, 2, 4);
    b.cluster(LEFT, ["bld_villa", "bld_bale", "bld_bale_s"], 45, 1.2);
    b.forest(LEFT, TROPICAL, 0.5);
    b.cluster({ x0: 42, y0: -1, x1: 71, y1: 53 }, ["bld_villa", "bld_cafe_a", "bld_bale", "bld_hotel_a"], 50, 1.2);
    b.forest({ x0: 42, y0: -1, x1: 71, y1: 53 }, TROPICAL, 0.4);
    b.frontage({ x0: -1, y0: 26, x1: 36, y1: 30 }, "y1", ["bld_cafe_a", "bld_cafe_b", ...RUKO_POOL.slice(8, 14)], 0.9);
    b.cluster({ x0: -1, y0: 31, x1: 36, y1: 53 }, ["bld_villa", "bld_bale", "bld_bale_s"], 40, 1);
    b.forest({ x0: -1, y0: 31, x1: 36, y1: 53 }, TROPICAL, 0.45);
    sidewalks(b, ["palm_a", "tree_kamboja"], ["penjor"]);
    return ["ojek_0", "ojek_1", "car", "ojek_0"];
  },

  // Ubud: Puri Saren (the palace) and the art market on Jl. Raya Ubud, the
  // Monkey Forest down Jl. Monkey Forest, the Tegallalang terraces and their
  // swing to the north, and Campuhan ridge to the west.
  ubud: (b) => {
    b.backdrop("volcano");
    b.paddies({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: -2 }, 1.6);
    b.fill({ x0: 42, y0: -1, x1: 71, y1: 53 }, C.forest);
    b.mottle({ x0: 42, y0: -1, x1: 71, y1: 53 }, 30, [0x447f3c, 0x5aa84a]);
    b.fill({ x0: -33, y0: -1, x1: -2, y1: 53 }, 0x9be070);
    b.river(-22, 2, 1.8);
    b.roads({ back: false, left: false, right: { from: -2 } });
    b.curveRoad([{ x: -4, y: 22 }, { x: -12, y: 16 }, { x: -14, y: 4 }, { x: -10, y: -6 }, { x: -16, y: -18 }, { x: -12, y: -29 }], 1.4);
    // Tegallalang: the swing and terrace cafés
    b.place("ayunan_bali", 12, -12);
    b.place("ayunan_bali", 30, -20);
    b.building("bld_cafe_a", 20, -6);
    b.building("bld_cafe_b", 40, -8);
    b.spot(12, -10, 2, 4);
    for (let i = 0; i < 6; i++) b.building("gubuk", b.range(-30, 70), b.range(-28, -6), { optional: true });
    b.forest({ x0: WORLD.x0, y0: WORLD.y0, x1: WORLD.x1, y1: -2 }, ["palm_a", "palm_b", "tree_kamboja"], 0.18);
    // Monkey Forest: dense trees, the temple and its monkeys
    b.building("lm_pura_gate", 50, 14);
    b.building("lm_pura", 55, 10);
    b.reserve({ x0: 48, y0: 8, x1: 60, y1: 18 });
    b.critters(52, 18, 4, 8, "monyet");
    b.critters(60, 30, 5, 6, "monyet");
    b.spot(52, 20, 3, 6);
    b.forest({ x0: 42, y0: -1, x1: 71, y1: 53 }, ["tree_beringin", "tree_mangga", "bamboo", "palm_a", "tree_round"], 0.85, 1.3);
    // Puri Saren and the art market across Jl. Raya Ubud
    b.building("lm_puri_saren", 2, 26);
    for (let x = 14; x < 34; x += 2.4) b.place(b.pick(["tenda_a", "tenda_b"]), x, 27);
    b.spot(24, 28, 5, 10);
    b.cluster({ x0: -1, y0: 34, x1: 36, y1: 53 }, ["bld_bale_s", "bld_bale", "bld_cafe_a", "bld_villa"], 40, 1);
    b.forest({ x0: -1, y0: 34, x1: 36, y1: 53 }, [...TROPICAL, "bamboo"], 0.5);
    // Campuhan ridge: villas and a walking path along the grassy crest
    b.cluster({ x0: -33, y0: -1, x1: -17, y1: 53 }, ["bld_villa", "bld_bale"], 20, 1.6);
    b.spot(-12, 4, 3, 4);
    sidewalks(b, ["tree_kamboja", "palm_a"], ["penjor", "penjor"]);
    return ["ojek_0", "ojek_1", "car"];
  },

  // Uluwatu: the clifftop — Pura Luhur at the edge, the kecak amphitheatre
  // facing the ocean, monkeys, villas on the dry plateau, surfers below.
  uluwatu: (b) => {
    b.cliffs(31, 48);
    b.mottle({ x0: WORLD.x0, y0: WORLD.y0, x1: 48, y1: 31 }, 120, [0xa9bb6c, 0xc4d088, 0xb0c475, 0xcabf8e]);
    b.roads({ front: { to: 46 }, back: false, left: false, right: false });
    b.curveRoad([{ x: 36, y: 21 }, { x: 34, y: 15 }, { x: 33, y: 0 }, { x: 30, y: -12 }, { x: 36, y: -28 }], 1.8);
    // Pura Luhur on the cliff edge with its gate
    b.building("lm_pura", 45, 27);
    b.building("lm_candi_bentar", 38, 26.5);
    b.building("bld_bale_s", 42, 28);
    b.critters(42, 25, 3, 6, "monyet");
    b.spot(40, 28, 2.5, 6);
    // the kecak amphitheatre facing the sea
    b.building("lm_kecak", 39.5, 4);
    b.spot(43.5, 8, 1.2, 8, "sit");
    b.spot(43.5, 10, 2.5, 4);
    b.critters(44, 2, 2, 3, "monyet");
    b.cluster({ x0: -33, y0: -29, x1: 47, y1: -3 }, ["bld_villa", "bld_bale", "bld_bale_s"], 60, 1.6);
    b.forest({ x0: -33, y0: -29, x1: 47, y1: -3 }, ["palm_a", "palm_b", "bush", "tree_kamboja"], 0.4, 0.9);
    b.cluster({ x0: -33, y0: -1, x1: -3, y1: 30 }, ["bld_villa", "bld_bale_s"], 30, 1.6);
    b.forest({ x0: -33, y0: -1, x1: -3, y1: 30 }, ["palm_b", "bush"], 0.35, 0.9);
    b.forest({ x0: -2, y0: 25, x1: 36, y1: 30 }, ["bush", "palm_a"], 0.3, 0.9);
    for (const [x, y] of [[4, 40], [22, 44], [56, 12], [60, 30], [14, 48]] as const) b.place("peselancar", x, y);
    for (const [x, y] of [[0, 46], [58, 40]] as const) b.building(b.pick(["perahu_a", "perahu_b"]), x, y);
    for (let x = -30; x < 46; x += b.range(3.5, 6)) b.place(b.rand() < 0.6 ? "penjor" : "lamp", x, 24.6);
    return ["ojek_0", "ojek_1", "car"];
  },
};

/**
 * What fills the rest of the restaurant's city block at each location (the
 * block is 180 × 100 m; the restaurant takes 36 × 20 m of its front edge).
 */
const BLOCK_FILL: Readonly<Record<BranchId, NeighbourhoodOpts>> = {
  kemang: { homes: ["villa_tembok_a", "villa_tembok_b", "villa_tembok_c", ...HOUSE_POOL.slice(0, 10)], trees: KAMPUNG_TREES, density: 0.75, laneColor: 0xa8acb2 },
  monas: { homes: [...COLONIAL_POOL, "bld_office_a", "bld_office_c"], trees: STREET_TREES, density: 0.8, laneColor: 0xc9c4b6 },
  kotatua: { homes: [...COLONIAL_POOL, "bld_warehouse_b"], trees: STREET_TREES, density: 0.85, laneColor: 0xc9bfa8 },
  ancol: { homes: ["cottage_ancol_a", "cottage_ancol_b", "bld_bale_s"], trees: ["palm_a", "palm_b", "tree_ketapang", "tree_kamboja"], density: 0.5, lanes: false },
  dago: { homes: [...HOUSE_POOL.slice(0, 14), "bld_villa", ...COLONIAL_POOL.slice(0, 3)], trees: [...TREE_KEYS.round, "pine"], density: 0.7 },
  braga: { homes: ["bld_artdeco_a", "bld_artdeco_b", ...COLONIAL_POOL, ...RUKO_POOL.slice(0, 6)], trees: STREET_TREES, density: 0.85 },
  lembang: { homes: [...HOUSE_POOL.slice(10, 20), "bld_villa"], trees: [...PINES, "bamboo"], density: 0.45 },
  malioboro: { homes: [...RUKO_POOL, "bld_pecinan_a", "bld_pecinan_b", ...HOUSE_POOL.slice(0, 6)], trees: KAMPUNG_TREES, density: 0.9 },
  kraton: { homes: [...HOUSE_POOL, "bld_joglo"], trees: KAMPUNG_TREES, density: 0.8 },
  prambanan: { homes: [...HOUSE_POOL.slice(0, 10), "bld_joglo"], trees: [...TROPICAL, "bamboo"], density: 0.45 },
  tunjungan: { homes: [...COLONIAL_POOL, ...RUKO_POOL.slice(0, 8), "bld_office_a", "bld_office_b"], trees: STREET_TREES, density: 0.85 },
  perak: { homes: ["bld_warehouse_a", "bld_warehouse_b", ...RUKO_POOL.slice(0, 6)], trees: STREET_TREES, density: 0.8 },
  kenjeran: { homes: [...HOUSE_POOL, ...RUKO_POOL.slice(0, 4)], trees: TROPICAL, density: 0.8 },
  seminyak: { homes: ["bld_villa", "bld_bale", "bld_bale_s", ...HOUSE_POOL.slice(0, 6)], trees: TROPICAL, density: 0.6 },
  ubud: { homes: ["bld_bale", "bld_bale_s", "bld_joglo"], trees: [...TROPICAL, "bamboo"], density: 0.4 },
  uluwatu: { homes: ["bld_villa", "bld_bale_s"], trees: ["palm_a", "tree_kamboja", "bush"], density: 0.35 },
};

const BACKGROUND: Partial<Record<BranchId, number>> = {
  // the city runs on past the edge of the map
  monas: 0xcfcabb,
  // a deeper green past the edge frames leafy Kemang instead of floating it on neon
  kemang: 0x6f9f4c,
  kotatua: 0xcdc1aa,
  ancol: C.seaDeep,
  perak: C.seaDeep,
  kenjeran: C.seaDeep,
  seminyak: C.seaDeep,
  uluwatu: C.sea,
};

/** How a location's own block (around the restaurant) is laid out: see estate(). */
interface EstateCfg {
  /** Buildings for the rows inside the block. */
  readonly homes: readonly string[];
  /** The row on the main road either side of the restaurant. */
  readonly shops: readonly string[];
  /** Inner streets: asphalt estate road, cobbled old-town street, or a sandy resort promenade. */
  readonly street: "asphalt" | "cobble" | "promenade";
  /** Trees along the front verge of each row, and in the back gardens. */
  readonly verge: readonly string[];
  readonly garden: readonly string[];
  readonly gardenDensity: number;
  /** Street light along the verges. */
  readonly lamp: string;
  /** A guard post where the inner streets meet the side roads. */
  readonly guard: boolean;
  /** Things riding the inner streets (vehicle keys with four facings). */
  readonly riders: readonly string[];
  /** Ground for the rows (null keeps the location's ground). */
  readonly ground: number | null;
}

const ESTATES: Partial<Record<BranchId, EstateCfg>> = {
  // Kemang: a perumahan of family houses with gardens; cafés on Kemang Raya
  kemang: {
    homes: [...HOUSE_POOL, "bld_villa", ...HOUSE_POOL.slice(0, 6)],
    shops: ["kemang_cafe_a", "kemang_cafe_b", "kemang_cafe_c", "bld_cafe_a", "bld_cafe_b", ...RUKO_POOL.slice(0, 6)],
    street: "asphalt",
    verge: ["tree_mangga_s", "tree_kamboja", "tree_ketapang", "tree_mangga_s"],
    garden: ["tree_mangga", "tree_pisang", "tree_mangga_s", "bamboo", "bush"],
    gardenDensity: 0.45,
    lamp: "lamp",
    guard: true,
    riders: ["ojek_0", "ojek_2", "sepeda_1"],
    ground: null,
  },
  // Gambir: the ministry quarter behind Medan Merdeka Selatan: colonial offices on lawns, shade trees
  monas: {
    homes: [...COLONIAL_POOL, "bld_office_a", "bld_office_c", "bld_artdeco_b", ...COLONIAL_POOL.slice(0, 4)],
    shops: [...COLONIAL_POOL, "bld_office_a", "bld_artdeco_a"],
    street: "asphalt",
    verge: ["tree_ketapang", "tree_mangga", "tree_flamboyan"],
    garden: ["tree_mangga", "tree_ketapang", "bush", "tree_kamboja"],
    gardenDensity: 0.4,
    lamp: "lamp",
    guard: true,
    riders: ["taxi", "ojek_2", "bajaj"],
    ground: 0x9fcf68,
  },
  // Kota Tua: old-town streets of colonial houses, art-deco offices and shophouses
  kotatua: {
    homes: [...COLONIAL_POOL, "bld_pecinan_a", "bld_pecinan_b", "bld_artdeco_a", "bld_warehouse_b", ...COLONIAL_POOL.slice(0, 4)],
    shops: [...COLONIAL_POOL, "bld_artdeco_a", "bld_artdeco_b", ...RUKO_POOL.slice(0, 4)],
    street: "cobble",
    verge: ["tree_ketapang", "tree_mangga_s"],
    garden: ["tree_mangga_s", "tree_pisang", "bush"],
    gardenDensity: 0.3,
    lamp: "lamp",
    guard: false,
    riders: ["sepeda_0", "sepeda_3", "bajaj"],
    ground: null,
  },
  // Ancol: a beach park of cottages along palm-lined promenades; cafés on the park road
  ancol: {
    homes: ["cottage_ancol_a", "cottage_ancol_b", "cottage_ancol_a", "bld_bale_s"],
    shops: ["bld_cafe_a", "bld_cafe_b", "kemang_cafe_c", "cottage_ancol_b"],
    street: "promenade",
    verge: ["palm_a", "palm_b"],
    garden: ["palm_a", "palm_b", "tree_kamboja", "bush"],
    gardenDensity: 0.4,
    lamp: "lamp",
    guard: false,
    riders: ["sepeda_1", "sepeda_2"],
    ground: 0xa8d872,
  },
};

/**
 * A location's own block, laid out like a planned quarter rather than
 * scattered: two inner streets run the length of the block and a spine lane
 * crosses them; every row of buildings faces the street in front of it with
 * its garden behind; the main-road side is a continuous row of shops on a
 * forecourt either side of the restaurant, with a service lane behind.
 * Verge trees and lamps line the inner streets.
 */
function estate(b: Builder, lot: Rect, cfg: EstateCfg): void {
  const X0 = -1.7;
  const X1 = 35.8;
  const Y0 = -1.8;
  const [edge, surface] = cfg.street === "asphalt" ? [0xc9ccd2, 0x7a808a] : cfg.street === "cobble" ? [0xa89c86, 0xc2b6a0] : [0xd9cba6, 0xefe3c4];
  if (cfg.ground !== null) b.fill({ x0: X0, y0: Y0, x1: X1, y1: 19.8 }, cfg.ground);
  const street = (r: Rect) => {
    b.fill(r, edge);
    b.fill({ ...r, y0: r.y0 + 0.08, y1: r.y1 - 0.08 }, surface);
    if (cfg.street === "cobble") for (let x = r.x0 + 0.6; x < r.x1; x += 0.6) b.fill({ x0: x, y0: r.y0 + 0.1, x1: x + 0.03, y1: r.y1 - 0.1 }, shade(surface, 0.9));
    b.reserve(r, cfg.street !== "asphalt");
  };
  const gang = (r: Rect) => {
    b.fill(r, 0xc7c2b4);
    b.fill({ x0: r.x0 + 0.05, y0: r.y0 + 0.05, x1: r.x1 - 0.05, y1: r.y1 - 0.05 }, cfg.street === "promenade" ? surface : 0xd8d3c6);
    b.reserve(r, true);
  };
  const streets = [
    { x0: X0, y0: 3.3, x1: X1, y1: 4.3 },
    { x0: X0, y0: 9.5, x1: X1, y1: 10.5 },
  ];
  for (const r of streets) {
    street(r);
    b.walk([{ x: X0 + 0.4, y: r.y0 + 0.2 }, { x: X1 - 0.4, y: r.y0 + 0.2 }], 2);
    b.walk([{ x: X0 + 0.4, y: r.y1 - 0.2 }, { x: X1 - 0.4, y: r.y1 - 0.2 }], 1);
    b.mover({ pts: [{ x: X0 + 0.5, y: (r.y0 + r.y1) / 2 }, { x: X1 - 0.5, y: (r.y0 + r.y1) / 2 }], kind: "vehicle", keys: cfg.riders, count: 2, speed: 3, loop: false });
  }
  const spine = { x0: 17.55, y0: Y0, x1: 18.45, y1: lot.y0 - 0.3 };
  gang(spine);
  b.walk([{ x: 18, y: Y0 + 0.3 }, { x: 18, y: spine.y1 - 0.2 }], 2);
  if (cfg.guard) {
    for (const r of streets) {
      b.place("pos_satpam", X0 + 0.6, r.y0 - 0.45, { force: true });
      b.place("pos_satpam", X1 - 0.6, r.y1 + 0.45, { force: true });
      b.spot(X0 + 0.9, r.y0 - 0.4, 0.3, 1, "sit");
    }
  }
  const rows: Rect[] = [
    { x0: X0, y0: Y0, x1: X1, y1: 3.25 },
    { x0: X0, y0: 4.35, x1: X1, y1: 9.45 },
    { x0: X0, y0: 10.55, x1: X1, y1: 15.3 },
  ];
  for (const row of rows) {
    for (const part of [{ ...row, x1: spine.x0 - 0.1 }, { ...row, x0: spine.x1 + 0.1 }]) {
      // every building a fixed step back from its street
      b.frontage({ ...part, y1: part.y1 - 0.15 }, "y1", cfg.homes, 0.96, [0.3, 0.45]);
      for (let x = part.x0 + 1.4; x < part.x1 - 0.5; x += 3.1) {
        b.place(b.pick(cfg.verge), x, part.y1 - 0.12);
        b.place(cfg.lamp, x + 1.5, part.y1 - 0.1);
      }
      b.forest({ ...part, y1: part.y0 + 1.6 }, cfg.garden, cfg.gardenDensity);
    }
  }
  for (const r of [{ x0: X0, x1: lot.x0 - 0.5 }, { x0: lot.x1 + 0.5, x1: X1 }]) {
    gang({ x0: r.x0, y0: 15.4, x1: r.x1, y1: 16 });
    b.walk([{ x: r.x0 + 0.3, y: 15.7 }, { x: r.x1 - 0.3, y: 15.7 }], 1);
    b.block({ x0: r.x0, y0: 16.05, x1: r.x1, y1: 19.8 }, { edges: [{ side: "y1", keys: cfg.shops }] });
  }
  for (const r of streets) {
    for (let k = 0; k < 4; k++) b.spot(b.range(X0 + 2, X1 - 2), r.y0 - 0.3, 0.5, 2, "idle");
    b.critters(b.range(X0 + 4, X1 - 4), r.y1 + 0.3, 1.5, 2, "kucing");
  }
}

export function drawCity(scene: Phaser.Scene, branch: BranchId, seed: number): LocationWorld {
  const base = branch === "uluwatu" ? 0xb8c97a : branch === "ubud" || branch === "prambanan" ? 0x93d65c : branch === "kemang" ? 0x92c862 : branch === "ancol" ? 0x9ccf64 : C.grass;
  const b = new Builder(scene, seed, base);
  // Scenes keep off the central block; it is filled below once their roads
  // and landmarks are in place.
  const block = { x0: -1.5, y0: -1.8, x1: 36.5, y1: 20 };
  b.reserve(block);
  const traffic = SCENES[branch](b);
  b.unreserve(block);

  // the restaurant's own lot (36 × 20 m), centred on the block's front edge
  const a = toLayout(-1.5, -1.5);
  const c = toLayout(37.5, 20);
  const lot = { x0: a.x, y0: a.y, x1: c.x, y1: 20 };
  b.reserve(lot);
  // hedges ringing the lot are the same everywhere (placed in metres)
  const bush = (wx: number, wy: number) => {
    const p = toLayout(wx, wy);
    b.place("bush", p.x, p.y);
  };
  for (let x = 0.5; x < 36; x += 2.5) bush(x, 19.85);
  for (let y = 0.5; y < 19; y += 2.5) bush(36.6, y);
  for (let x = 0.5; x < 36; x += 3) bush(x, -0.8);
  for (let y = 1; y < 19; y += 3) bush(-0.8, y);
  // the rest of the block: the location's ordinary buildings, behind and beside the restaurant
  const fill = BLOCK_FILL[branch];
  const plan = ESTATES[branch];
  if (plan) {
    estate(b, lot, plan);
    return { objs: b.objs, traffic, background: BACKGROUND[branch] ?? base, lanes: b.lanes.map(laneToWorld), life: lifeToWorld(b.life), missed: b.missed };
  }
  for (const r of [
    { x0: 0, y0: 0, x1: lot.x0 - 0.4, y1: 19.6 },
    { x0: lot.x1 + 0.4, y0: 0, x1: 36, y1: 19.6 },
    { x0: lot.x0 - 0.4, y0: 0, x1: lot.x1 + 0.4, y1: lot.y0 - 0.4 },
  ]) {
    if (fill.homes.length > 0) b.neighbourhood(r, fill);
    b.forest(r, fill.trees, fill.homes.length > 0 ? 0.35 : 0.6);
    if (branch === "ancol") b.spot((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 3, 6, "sit");
  }

  return { objs: b.objs, traffic, background: BACKGROUND[branch] ?? base, lanes: b.lanes.map(laneToWorld), life: lifeToWorld(b.life), missed: b.missed };
}

/** A lane in layout tiles → metres. */
function laneToWorld(l: Lane): Lane {
  const at = l.axis === "x" ? toWorld(0, l.at).y : toWorld(l.at, 0).x;
  const a = l.axis === "x" ? toWorld(l.from, 0).x : toWorld(0, l.from).y;
  const b = l.axis === "x" ? toWorld(l.to, 0).x : toWorld(0, l.to).y;
  return { ...l, at, from: a, to: b };
}

/** Ambient life in layout tiles → metres (spot radii scale with the outdoor grid). */
function lifeToWorld(l: LifeSpec): LifeSpec {
  const pt = (p: { x: number; y: number }) => toWorld(p.x, p.y);
  return {
    paths: l.paths.map((p) => ({ pts: p.pts.map(pt), weight: p.weight })),
    spots: l.spots.map((s) => ({ ...s, ...pt(s), r: s.r * OUT })),
    animals: l.animals.map((a) => ({ ...a, ...pt(a), r: a.r * OUT })),
    smoke: l.smoke.map(pt),
    bob: l.bob,
    movers: l.movers.map((m) => ({ ...m, pts: m.pts.map(pt) })),
    fx: {
      fountains: l.fx.fountains.map((f) => ({ ...f, ...pt(f), r: f.r * OUT })),
      glows: l.fx.glows.map((g) => ({ ...g, ...pt(g) })),
      sparkles: l.fx.sparkles.map((r) => {
        const a = toWorld(r.x0, r.y0);
        const c = toWorld(r.x1, r.y1);
        return { x0: a.x, y0: a.y, x1: c.x, y1: c.y };
      }),
    },
    birds: l.birds,
  };
}

/** Texture for a traffic vehicle heading along `axis` in direction `dir`. */
export function carKey(kind: string, axis: "x" | "y", i: number, dir: 1 | -1 = 1): string {
  return vehicleKey(kind, axis, i, dir);
}
