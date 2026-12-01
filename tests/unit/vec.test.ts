import { describe, expect, it } from "vitest";
import { figureOps } from "../../src/render/chibiFigure";
import { birdOps, critterOps } from "../../src/render/critters";
import { guestLook } from "../../src/render/people";
import { INK, Sheet, bbox, circle, clip, inflate, path, svgOps, type Poly } from "../../src/render/vec";

const area = (p: Poly) => Math.abs(p.reduce((a, q, i) => {
  const r = p[(i + 1) % p.length] ?? q;
  return a + q.x * r.y - r.x * q.y;
}, 0) / 2);

describe("path", () => {
  it("flattens lines and curves, ending where the path ends", () => {
    const p = path("M0 0L10 0Q10 10 0 10Z", 4);
    expect(p[0]).toEqual({ x: 0, y: 0 });
    expect(p.at(-1)).toEqual({ x: 0, y: 10 });
    expect(p.length).toBe(1 + 1 + 4);
  });

  it("supports relative commands and smooth cubics", () => {
    const p = path("M1 1l2 0c0 2 2 2 2 0s2 -2 2 0", 2);
    const last = p.at(-1);
    expect(last?.x).toBeCloseTo(7);
    expect(last?.y).toBeCloseTo(1);
  });
});

describe("geometry", () => {
  const square: Poly = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];

  it("inflate grows and shrinks a polygon either way round", () => {
    expect(area(inflate(square, 1))).toBeCloseTo(144, 0);
    expect(area(inflate([...square].reverse(), 1))).toBeCloseTo(144, 0);
    expect(area(inflate(square, -1))).toBeCloseTo(64, 0);
  });

  it("clip keeps only the part inside a convex clipper", () => {
    const shifted = square.map((q) => ({ x: q.x + 5, y: q.y + 5 }));
    expect(area(clip(square, shifted))).toBeCloseTo(25);
    expect(clip(square, square.map((q) => ({ x: q.x + 20, y: q.y })))).toHaveLength(0);
  });
});

describe("Sheet", () => {
  it("emits the ink silhouette before any colour fill", () => {
    const ops = new Sheet().part(circle(0, 0, 5), 0xff0000, 0.2).group().part(circle(4, 0, 3), 0x00ff00, 0).ops();
    const firstFill = ops.findIndex((o) => o.color !== INK);
    expect(ops.slice(0, 2).every((o) => o.color === INK)).toBe(true);
    expect(firstFill).toBeGreaterThan(1);
    // outer contour is bigger than the part itself
    expect(bbox(ops[0]?.pts ?? []).x0).toBeLessThan(-5);
  });
});

describe("chibi figure", () => {
  it("every guest look and pose produces clean, finite geometry", () => {
    for (let i = 0; i < 16; i++) {
      for (const pose of i < 2 ? (["walk0", "walk1", "sit", "ride", "rideBack"] as const) : (["walk0"] as const)) {
        const ops = figureOps(guestLook(i), "guest", pose);
        expect(ops.length).toBeGreaterThan(20);
        for (const o of ops) for (const q of o.pts) expect(Number.isFinite(q.x) && Number.isFinite(q.y)).toBe(true);
      }
    }
    expect(svgOps(figureOps(guestLook(3), "chef", "stand"))).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe("critters", () => {
  it("every animal and bird frame produces clean, finite geometry", () => {
    const all = [
      ...(["ayam", "kucing", "monyet", "merpati", "rusa", "kuda"] as const).flatMap((k) => [critterOps(k, 0), critterOps(k, 1)]),
      birdOps(0x4f86d8, 0xfdf6ea, 0x3a68b8, 0xf2a93d, 0),
      birdOps(0x4f86d8, 0xfdf6ea, 0x3a68b8, 0xf2a93d, 1),
    ];
    for (const ops of all) {
      expect(ops.length).toBeGreaterThan(5);
      for (const o of ops) for (const q of o.pts) expect(Number.isFinite(q.x) && Number.isFinite(q.y)).toBe(true);
    }
  });
});
