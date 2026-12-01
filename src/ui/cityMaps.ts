/**
 * Simple, game-style city maps (inline SVG, viewBox 0 0 160 100, 16:10 like
 * the map frame so pins never drift).
 *
 * Not a real map: a flat board with a clean coastline where the city has sea,
 * a river, a few round mountains and tree clumps, a soft district patch under
 * each location, and a dashed route linking the locations in the order they
 * unlock. Pins are HTML laid over the map at each location's `map` position.
 */

import { branchesInCity, type CityId } from "@game/tycoon/data";
import { rng } from "../render/noise";

const W = 160;
const H = 100;

interface P {
  x: number;
  y: number;
}

/** Percent coordinates (as used by pins) → map units. */
const pct = (x: number, y: number): P => ({ x: (x / 100) * W, y: (y / 100) * H });

interface Board {
  /** Where the sea is, and the shore's mean position in % of the map. */
  readonly sea?: { side: "top" | "bottom"; at: number; tilt?: number };
  /** A river in % points, drawn from first to last. */
  readonly river?: readonly (readonly [number, number])[];
  readonly mountains?: readonly (readonly [number, number, number])[];
  readonly volcano?: readonly [number, number, number];
  readonly trees: readonly (readonly [number, number, number])[];
  readonly lakes?: readonly (readonly [number, number, number])[];
  readonly land: string;
}

const BOARDS: Readonly<Record<CityId, Board>> = {
  jakarta: {
    land: "#cfe9a8",
    sea: { side: "top", at: 20, tilt: 4 },
    river: [[38, 100], [42, 78], [40, 60], [46, 42], [44, 26], [47, 18]],
    trees: [[30, 88, 5], [58, 84, 4], [52, 56, 4], [24, 50, 5], [76, 64, 5], [70, 40, 3]],
    lakes: [[64, 34, 3]],
  },
  bandung: {
    land: "#d3ebae",
    mountains: [[22, 12, 16], [42, 6, 20], [80, 10, 18]],
    river: [[90, 100], [80, 80], [72, 62], [74, 44], [68, 30]],
    trees: [[30, 30, 5], [74, 22, 6], [20, 72, 5], [62, 78, 4], [86, 56, 4]],
  },
  yogyakarta: {
    land: "#d6ecaf",
    volcano: [24, 14, 22],
    river: [[30, 30], [36, 50], [34, 72], [40, 100]],
    trees: [[64, 58, 5], [86, 50, 5], [20, 62, 4], [60, 86, 4], [74, 20, 4]],
  },
  surabaya: {
    land: "#d0e8a6",
    sea: { side: "top", at: 18, tilt: -3 },
    river: [[48, 100], [52, 78], [46, 56], [50, 36], [46, 18]],
    trees: [[24, 70, 5], [70, 62, 5], [82, 84, 4], [30, 44, 3]],
  },
  bali: {
    land: "#cfeaa5",
    sea: { side: "bottom", at: 80, tilt: 8 },
    mountains: [[74, 10, 18], [88, 16, 14]],
    trees: [[56, 52, 6], [66, 30, 5], [30, 40, 5], [20, 60, 4], [80, 56, 4]],
    lakes: [[86, 30, 3]],
  },
};

/** Catmull-Rom spline through points → smooth SVG path. */
function smooth(points: readonly P[]): string {
  const n = points.length;
  if (n < 2) return "";
  const at = (i: number) => points[Math.max(0, Math.min(n - 1, i))] as P;
  let d = `M${at(0).x.toFixed(1)} ${at(0).y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

/** A gently wavy shoreline across the map at `at`% (sloping by `tilt`%). */
function shore(at: number, tilt: number, seed: number): P[] {
  const r = rng(seed);
  const pts: P[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(pct(t * 100, at + (t - 0.5) * tilt + (r() - 0.5) * 3));
  }
  return pts;
}

function sea(out: string[], b: NonNullable<Board["sea"]>, seed: number): void {
  const line = shore(b.at, b.tilt ?? 0, seed);
  const edge = smooth(line);
  const close = b.side === "top" ? ` L${W} 0 L0 0 Z` : ` L${W} ${H} L0 ${H} Z`;
  const off = b.side === "top" ? 2.6 : -2.6;
  const sand = smooth(line.map((p) => ({ x: p.x, y: p.y + off })));
  out.push(`<path d="${sand}${close}" fill="#f4e2ad"/>`);
  out.push(`<path d="${edge}${close}" fill="#86cdee"/>`);
  out.push(`<path d="${edge}" fill="none" stroke="#c6ecf8" stroke-width="1.6" stroke-linecap="round"/>`);
  // a few tidy wave marks
  const r = rng(seed + 5);
  for (let i = 0; i < 7; i++) {
    const x = 10 + i * 21 + r() * 8;
    const yLine = line[Math.min(8, Math.round((x / W) * 8))]?.y ?? 0;
    const y = b.side === "top" ? yLine - 5 - r() * 9 : yLine + 5 + r() * 9;
    out.push(`<path d="M${x.toFixed(1)} ${y.toFixed(1)} q2 -1.6 4 0 t4 0" fill="none" stroke="#e2f5fc" stroke-width="0.9" stroke-linecap="round"/>`);
  }
}

function mountain(out: string[], x: number, y: number, s: number, volcano = false): void {
  const p = pct(x, y);
  const w = s * 0.9;
  const h = s * 0.62;
  out.push(`<path d="M${p.x - w} ${p.y + h} Q${p.x - w * 0.3} ${p.y - h * 0.2} ${p.x - w * 0.12} ${p.y - h * 0.9} Q${p.x} ${p.y - h * 1.05} ${p.x + w * 0.12} ${p.y - h * 0.9} Q${p.x + w * 0.3} ${p.y - h * 0.2} ${p.x + w} ${p.y + h} Z" fill="#a7c98a"/>`);
  out.push(`<path d="M${p.x + w * 0.05} ${p.y - h * 0.98} Q${p.x + w * 0.35} ${p.y - h * 0.1} ${p.x + w} ${p.y + h} L${p.x + w * 0.2} ${p.y + h} Z" fill="#8fb675"/>`);
  if (volcano) {
    out.push(`<path d="M${p.x - w * 0.2} ${p.y - h * 0.72} L${p.x + w * 0.2} ${p.y - h * 0.72} L${p.x + w * 0.12} ${p.y - h * 0.92} L${p.x - w * 0.12} ${p.y - h * 0.92} Z" fill="#8a7a6a"/>`);
    out.push(`<circle cx="${p.x + 1}" cy="${p.y - h * 1.15}" r="${s * 0.09}" fill="#ffffff" opacity="0.85"/><circle cx="${p.x + 3.4}" cy="${p.y - h * 1.35}" r="${s * 0.12}" fill="#ffffff" opacity="0.7"/>`);
  } else {
    out.push(`<path d="M${p.x - w * 0.2} ${p.y - h * 0.62} Q${p.x} ${p.y - h * 1.15} ${p.x + w * 0.2} ${p.y - h * 0.62} Q${p.x + w * 0.06} ${p.y - h * 0.5} ${p.x} ${p.y - h * 0.6} Q${p.x - w * 0.08} ${p.y - h * 0.48} ${p.x - w * 0.2} ${p.y - h * 0.62} Z" fill="#ffffff"/>`);
  }
}

/** A clump of round trees: a dark base, a lighter crown, a highlight. */
function trees(out: string[], x: number, y: number, n: number, seed: number): void {
  const r = rng(seed);
  const c = pct(x, y);
  const pts = Array.from({ length: n }, (_, i) => ({ x: c.x + Math.cos(i * 2.4) * (i ? 3.2 : 0) + (r() - 0.5) * 2, y: c.y + Math.sin(i * 2.4) * (i ? 2 : 0) + (r() - 0.5) * 1.4, r: 2.1 + r() * 0.8 }));
  pts.sort((a, b) => a.y - b.y);
  for (const t of pts) out.push(`<circle cx="${t.x.toFixed(1)}" cy="${(t.y + 0.7).toFixed(1)}" r="${t.r.toFixed(1)}" fill="#5fa64a"/>`);
  for (const t of pts) out.push(`<circle cx="${t.x.toFixed(1)}" cy="${t.y.toFixed(1)}" r="${(t.r * 0.85).toFixed(1)}" fill="#7cc35a"/><circle cx="${(t.x - 0.6).toFixed(1)}" cy="${(t.y - 0.6).toFixed(1)}" r="${(t.r * 0.35).toFixed(1)}" fill="#a6dd7e"/>`);
}

/** A soft rounded district patch with a few toy roofs under a location pin. */
function district(out: string[], at: P, seed: number): void {
  const r = rng(seed);
  out.push(`<ellipse cx="${at.x}" cy="${at.y + 1}" rx="12" ry="7" fill="#f4ecd8" opacity="0.9"/>`);
  out.push(`<ellipse cx="${at.x}" cy="${at.y + 1}" rx="12" ry="7" fill="none" stroke="#e4d6b6" stroke-width="0.6"/>`);
  const roofs = ["#e08a5a", "#d2693c", "#9fb4c4", "#f2c46b"];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r() * 0.5;
    const x = at.x + Math.cos(a) * (6 + r() * 3);
    const y = at.y + 1 + Math.sin(a) * (3.4 + r() * 1.6);
    out.push(`<rect x="${(x - 1.3).toFixed(1)}" y="${(y - 1).toFixed(1)}" width="2.6" height="2" rx="0.5" fill="${roofs[i % roofs.length] ?? "#e08a5a"}"/>`);
  }
}

const cache = new Map<CityId, string>();

export function cityMapSvg(city: CityId): string {
  const hit = cache.get(city);
  if (hit) return hit;
  const board = BOARDS[city];
  const seed = ["jakarta", "bandung", "yogyakarta", "surabaya", "bali"].indexOf(city) * 101 + 7;
  const out: string[] = [];
  out.push(`<rect width="${W}" height="${H}" fill="${board.land}"/>`);
  // two broad, lighter fields so the land isn't one flat sheet
  out.push(`<ellipse cx="${W * 0.3}" cy="${H * 0.62}" rx="44" ry="26" fill="#ffffff" opacity="0.16"/>`);
  out.push(`<ellipse cx="${W * 0.74}" cy="${H * 0.4}" rx="38" ry="22" fill="#ffffff" opacity="0.12"/>`);
  for (const [x, y, rad] of board.lakes ?? []) {
    const p = pct(x, y);
    out.push(`<ellipse cx="${p.x}" cy="${p.y}" rx="${rad * 1.4}" ry="${rad}" fill="#86cdee" stroke="#c6ecf8" stroke-width="0.8"/>`);
  }
  if (board.river) {
    const d = smooth(board.river.map(([x, y]) => pct(x, y)));
    out.push(`<path d="${d}" fill="none" stroke="#c6ecf8" stroke-width="4.2" stroke-linecap="round"/>`);
    out.push(`<path d="${d}" fill="none" stroke="#86cdee" stroke-width="2.6" stroke-linecap="round"/>`);
  }
  if (board.sea) sea(out, board.sea, seed);
  for (const [x, y, s] of board.mountains ?? []) mountain(out, x, y, s);
  if (board.volcano) mountain(out, board.volcano[0], board.volcano[1], board.volcano[2], true);
  board.trees.forEach(([x, y, n], i) => trees(out, x, y, n, seed + i * 13));
  // districts and the route that links the locations in unlock order
  const locs = [...branchesInCity(city)].sort((a, b) => a.openCost - b.openCost);
  const stops = locs.map((l) => pct(l.map.x, l.map.y));
  stops.forEach((p, i) => district(out, p, seed + i * 31));
  if (stops.length > 1) {
    const d = smooth(stops);
    out.push(`<path d="${d}" fill="none" stroke="#e2cfa6" stroke-width="3.4" stroke-linecap="round"/>`);
    out.push(`<path d="${d}" fill="none" stroke="#fffaf0" stroke-width="2.2" stroke-linecap="round"/>`);
    out.push(`<path d="${d}" fill="none" stroke="#c99a5a" stroke-width="0.7" stroke-linecap="round" stroke-dasharray="1.6 1.8"/>`);
  }
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${out.join("")}</svg>`;
  cache.set(city, svg);
  return svg;
}
