/**
 * Chibi animals and birds as stickers on the vector kit (vec.ts), matching
 * the people: smooth silhouettes, one ink contour plus thin inner lines,
 * clean cel shadows, big sparkly eyes and blush.
 *
 * Proportions are toy-like: a head that is nearly half the animal, a round
 * body and stubby legs. Units are sprite pixels, origin at the ground point
 * (birds: body centre), facing right. Frame 0/1 swap the leg lift, bob the
 * body, nod/tilt the head and swish the tail (or beat the wings).
 */

import { mix, shade } from "./iso";
import { type Op, type Poly, Sheet, capsule, circle, ellipse, path } from "./vec";

export type CritterKind = "ayam" | "kucing" | "monyet" | "merpati" | "rusa" | "kuda";

const EYE = 0x2a1f33;
const WHITE = 0xffffff;
const BLUSH = 0xff8f9e;

/** Big glossy eye: dark oval, coloured iris, pupil, lower glow and two sparkles. */
function eye(s: Sheet, x: number, y: number, r: number, iris = 0x8a5232): void {
  s.detail(ellipse(x, y, r, r * 1.3), EYE);
  s.detail(ellipse(x, y + r * 0.34, r * 0.82, r * 0.84), iris);
  s.detail(ellipse(x, y + r * 0.3, r * 0.4, r * 0.5), EYE);
  s.detail(ellipse(x, y + r * 0.66, r * 0.56, r * 0.3), mix(iris, WHITE, 0.5), 0.85);
  s.detail(ellipse(x - r * 0.32, y - r * 0.46, r * 0.46, r * 0.54, -0.3), WHITE);
  s.detail(circle(x + r * 0.4, y + r * 0.52, r * 0.2), WHITE);
}

const blush = (s: Sheet, x: number, y: number, w: number) => s.detail(ellipse(x, y, w, w * 0.55), BLUSH, 0.55);
const shadowOp = (w: number): Op => ({ pts: ellipse(0, 0, w / 2, w * 0.17), color: 0x2a1f2a, alpha: 0.18 });

/** Rotate a polygon about (cx, cy). */
function rot(p: Poly, cx: number, cy: number, a: number): Poly {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return p.map((q) => ({ x: cx + (q.x - cx) * c - (q.y - cy) * s, y: cy + (q.x - cx) * s + (q.y - cy) * c }));
}

/** A leaf/teardrop: wings, feathers, ears. Root at (x, y), pointing at angle a. */
function leaf(x: number, y: number, len: number, w: number, a: number): Poly {
  return rot(path(`M${x} ${y}C${x + len * 0.3} ${y - w} ${x + len * 0.8} ${y - w * 0.9} ${x + len} ${y}C${x + len * 0.8} ${y + w * 0.9} ${x + len * 0.3} ${y + w} ${x} ${y}Z`, 8), x, y, a);
}

/** Run `fn` with every added point nudged (and optionally tilted about a centre): head nods, tilts. */
function at(s: Sheet, dx: number, dy: number, fn: () => void, tilt = 0, cx = 0, cy = 0): void {
  const c = Math.cos(tilt);
  const n = Math.sin(tilt);
  s.xf = (p) => ({ x: cx + (p.x - cx) * c - (p.y - cy) * n + dx, y: cy + (p.x - cx) * n + (p.y - cy) * c + dy });
  fn();
  s.xf = null;
}

/** A chain of capsules (tails) as separate unshaded parts, tapering r0 to r1. */
function chain(s: Sheet, pts: readonly { x: number; y: number }[], r0: number, r1: number, color: number): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a || !b) continue;
    const k0 = r0 + ((r1 - r0) * i) / (pts.length - 1);
    const k1 = r0 + ((r1 - r0) * (i + 1)) / (pts.length - 1);
    s.part(capsule(a.x, a.y, b.x, b.y, k0, k1), color, 0);
  }
}

// ------------------------------------------------------------------ animals

function chicken(s: Sheet, f: number): void {
  const bob = f ? -0.8 : 0;
  const cream = 0xfdf6ea;
  s.group();
  for (const [a, c] of [[-2.6, 0x3f8a5a], [-2.2, 0xd96a3a], [-3.0, 0x2f6e8a]] as const) s.part(leaf(-8, -14 + bob, 8.4, 2.9, a + (f ? -0.14 : 0.12)), c, 0.2);
  s.group();
  for (const [x, lift] of [[-3, f], [2.6, 1 - f]] as const) {
    s.part(capsule(x, -5.5, x, -1.4 - lift * 2.6, 1.1), 0xf2a93d, 0);
    s.part(ellipse(x + 1.3, -0.9 - lift * 2.6, 2.3, 1), 0xf2a93d, 0);
  }
  s.group();
  s.part(ellipse(-1, -11 + bob, 10.6, 8.8, -0.08), cream, 0.26);
  s.detail(ellipse(0.5, -7.2 + bob, 6.6, 2.4), 0xf3e3c4, 0.9);
  s.group();
  s.part(leaf(3.4, -12.4 + bob, 9, 3.6, Math.PI - 0.2 + (f ? -0.3 : 0.12)), 0xf1e2c6, 0.25);
  s.detail(path(`M-3.4 ${-11.6 + bob}Q-0.6 ${-10.4 + bob} 2 ${-12.2 + bob}`, 4), 0xdcc8a4, 0.9);
  at(s, f ? 0.5 : 0, f ? 1.5 : 0, () => {
    s.group();
    for (const [x, y, r] of [[2.4, -28.2, 2.3], [5.6, -29.6, 2.6], [8.8, -28.2, 2.2]] as const) s.part(circle(x, y, r), 0xe8524a, 0.15);
    s.group();
    s.part(path("M13.6 -21.6Q17.4 -21 17.2 -19.6Q17 -18.2 13.6 -18Z", 6), 0xf2a93d, 0.1);
    s.part(ellipse(12.4, -14.2, 1.4, 2.2), 0xe8524a, 0);
    s.group();
    s.part(ellipse(5.5, -20, 9.2, 8.4), cream, 0.26);
    s.detail(ellipse(2.4, -25.2, 3, 1.3, -0.4), WHITE, 0.65);
    eye(s, 9, -21, 2.3);
    blush(s, 10.8, -16.6, 2.3);
    blush(s, -0.4, -16.8, 1.6);
  });
}

function cat(s: Sheet, f: number): void {
  const fur = 0xf4a85a;
  const dark = shade(fur, 0.72);
  const cream = 0xfdf6ea;
  const bob = f ? -0.8 : 0;
  s.group();
  const sw = f ? 2.2 : -0.6;
  const tail = [{ x: -11, y: -8 }, { x: -16, y: -8.4 }, { x: -18.6, y: -12.6 }, { x: -17.2 + sw * 0.3, y: -17.6 }, { x: -13.6 + sw, y: -19.4 }, { x: -11.6 + sw, y: -16.4 }];
  chain(s, tail, 2.5, 1.9, shade(fur, 0.94));
  s.part(circle(-11.6 + sw, -16.4, 2), cream, 0);
  s.detail(circle(-17.8, -12.4, 0.9), dark, 0.8);
  s.detail(circle(-17, -16.2, 0.9), dark, 0.8);
  s.group();
  s.part(capsule(-8.6, -6, -8.6, -1.6 - f * 2.4, 2.2), shade(fur, 0.82), 0);
  s.part(capsule(3, -6, 3.4, -1.6 - (1 - f) * 2.4, 2.2), shade(fur, 0.82), 0);
  s.group();
  s.part(ellipse(-4, -9.2 + bob, 10.4, 7), fur, 0.26);
  s.detail(ellipse(-0.8, -5.6 + bob, 5.4, 2.4), cream, 0.9);
  for (let i = 0; i < 3; i++) s.line([{ x: -8.6 + i * 3.6, y: -15.4 + bob }, { x: -8.2 + i * 3.6, y: -11.8 + bob }], 1.2, dark);
  s.group();
  s.part(capsule(-5, -6, -4.8, -1.6 - (1 - f) * 2.4, 2.2), fur, 0);
  s.part(capsule(7, -6, 7.6, -1.6 - f * 2.4, 2.2), fur, 0);
  s.part(ellipse(-4.6, -1.3 - (1 - f) * 2.4, 2.8, 1.5), cream, 0);
  s.part(ellipse(8.2, -1.3 - f * 2.4, 2.8, 1.5), cream, 0);
  at(
    s,
    0,
    bob * 0.5,
    () => {
      s.group();
      s.part(path("M-1.4 -21C-1.6 -28.4 1.2 -30.6 3 -29.6Q5.6 -27 7 -22.6Z", 6), fur, 0.2);
      s.part(path("M12 -22.8Q14.4 -29.4 16.6 -29Q18.4 -26.6 17.6 -20Z", 6), fur, 0.2);
      s.detail(path("M0.4 -22.4Q0.4 -26.6 2.4 -27Q4 -25.6 5 -23.4Z", 5), 0xff9fb0);
      s.detail(path("M13.4 -23.4Q15 -26.6 16.2 -26.2Q16.8 -24.2 16.2 -21.4Z", 5), 0xff9fb0);
      s.part(ellipse(6.5, -15.4, 11.8, 9.4), fur, 0.22);
      for (const dx of [-2.4, 0, 2.4]) s.line([{ x: 6.5 + dx, y: -24 }, { x: 6.5 + dx * 0.8, y: -20.8 }], 1.1, dark);
      s.line([{ x: -3.8, y: -17.4 }, { x: -1.2, y: -17 }], 1, dark);
      s.line([{ x: 16.8, y: -17.4 }, { x: 14.2, y: -17 }], 1, dark);
      s.detail(ellipse(6.6, -9.8, 4.2, 2.6), cream);
      eye(s, 1.8, -15.4, 2.5, 0x3f8a5a);
      eye(s, 11.2, -15.4, 2.7, 0x3f8a5a);
      s.detail(path("M5.6 -12.4H7.8L6.7 -11.2Z", 3), 0xff7f95);
      s.line([{ x: 4.2, y: -9.6 }, { x: 5.4, y: -8.6 }, { x: 6.7, y: -9.6 }, { x: 8, y: -8.6 }, { x: 9.2, y: -9.6 }], 0.6, 0x8a5a4a);
      s.line([{ x: 14.4, y: -12.4 }, { x: 19.2, y: -13.4 }], 0.5, 0x8a6a5a);
      s.line([{ x: 14.4, y: -11 }, { x: 19.2, y: -10.6 }], 0.5, 0x8a6a5a);
      blush(s, -0.4, -11.2, 2.2);
      blush(s, 13.8, -11.2, 2.2);
    },
    f ? 0.06 : -0.04,
    6.5,
    -8,
  );
}

function monkey(s: Sheet, f: number): void {
  const fur = 0x9a7052;
  const face = 0xf6d4aa;
  const bob = f ? -0.8 : 0;
  s.group();
  const sw = f ? 1.8 : 0;
  chain(s, [{ x: -6, y: -8 }, { x: -11, y: -8.6 }, { x: -15.6, y: -12.6 }, { x: -16.6, y: -18 - sw }, { x: -13.4, y: -21.4 - sw }, { x: -10.6, y: -19 - sw }], 2, 1.5, shade(fur, 0.9));
  s.group();
  s.part(ellipse(-4.6, -3 - f * 2.4, 3.6, 2.3), shade(fur, 0.9), 0);
  s.part(ellipse(4.2, -3 - (1 - f) * 2.4, 3.6, 2.3), fur, 0);
  s.group();
  s.part(capsule(-4.4, -12 + bob, -7.4 - f * 0.5, -6.8 - (1 - f) * 2, 2.2, 1.9), shade(fur, 0.88), 0);
  s.part(ellipse(-1, -9.4 + bob, 7.8, 6.8), fur, 0.24);
  s.detail(ellipse(0.4, -8 + bob, 4.4, 4.2), face, 0.95);
  s.group();
  s.part(capsule(4.6, -12.4 + bob, 8.6 + f * 0.6, -7.6 - f * 2.4, 2.2, 1.9), fur, 0.15);
  s.part(circle(8.8 + f * 0.6, -7 - f * 2.4, 2.3), face, 0);
  at(s, 0, f ? -0.8 : 0, () => {
    s.group();
    for (const x of [-9.2, 15.2]) {
      s.part(circle(x, -25.4, 4.4), fur, 0.2);
      s.detail(circle(x, -25.4, 2.5), face);
    }
    s.part(leaf(3, -34, 4.2, 1.8, -1.9), fur, 0.1);
    s.part(ellipse(3, -25, 12.4, 10.6), fur, 0.22);
    s.detail(path("M3.5 -28.6C2 -31.6 -4.4 -30.6 -4.4 -24.2C-4.4 -19.6 -0.8 -16.4 3.5 -15.8C7.8 -16.4 11.4 -19.6 11.4 -24.2C11.4 -30.6 5 -31.6 3.5 -28.6Z"), face);
    s.detail(ellipse(0, -30.4, 3, 1, -0.4), WHITE, 0.45);
    eye(s, -0.4, -24.6, 2.1);
    eye(s, 7.4, -24.6, 2.2);
    s.detail(circle(2.4, -20.4, 0.5), 0x5a3b28);
    s.detail(circle(4.6, -20.4, 0.5), 0x5a3b28);
    s.line([{ x: 1.4, y: -18.6 }, { x: 3.5, y: -17.4 }, { x: 5.6, y: -18.6 }], 0.9);
    blush(s, -2.6, -20.6, 1.9);
    blush(s, 9.6, -20.6, 1.9);
  });
}

function pigeon(s: Sheet, f: number): void {
  const bob = f ? -0.6 : 0;
  s.group();
  for (const [x, lift] of [[-2.4, f], [1.4, 1 - f]] as const) {
    s.part(capsule(x, -4.4, x, -1 - lift * 1.6, 0.8), 0xf08a9a, 0);
    s.part(ellipse(x + 1, -0.7 - lift * 1.6, 1.8, 0.8), 0xf08a9a, 0);
  }
  s.group();
  s.part(leaf(-8, -10 + bob, 6.8, 2.8, Math.PI + 0.3 + (f ? -0.1 : 0)), 0x6b7584, 0.15);
  s.part(leaf(-8, -9 + bob, 6.4, 2.4, Math.PI - 0.1), 0x58606e, 0.1);
  s.group();
  s.part(ellipse(-1, -9.6 + bob, 9.4, 7.2), 0xa3adba, 0.26);
  s.detail(ellipse(1.6, -6.2 + bob, 5.6, 2.2), 0xdfe5ec, 0.85);
  s.group();
  s.part(leaf(5, -12 + bob, 10, 4, Math.PI + (f ? -0.38 : 0.1)), 0x8a95a5, 0.2);
  s.line([{ x: -2.6, y: -12 + bob }, { x: 0.8, y: -12.2 + bob }], 0.9, 0x4a5260);
  s.line([{ x: -2, y: -10.2 + bob }, { x: 1.4, y: -10.4 + bob }], 0.9, 0x4a5260);
  at(s, f ? 0.8 : 0, bob * 0.5, () => {
    s.group();
    s.part(ellipse(4.2, -13.6, 5.2, 3.6, -0.5), 0x58b08a, 0.1);
    s.detail(ellipse(3.8, -12.6, 3, 1.6, -0.4), 0xa07ad0, 0.8);
    s.group();
    s.part(path("M10.6 -18.4Q13.8 -17.6 13.6 -16.6Q13.4 -15.8 10.6 -15.6Z", 5), 0x4a4652, 0);
    s.part(ellipse(5.6, -17.2, 6.6, 6.2), 0xa3adba, 0.24);
    s.detail(ellipse(3.4, -21, 2.4, 1, -0.4), WHITE, 0.55);
    eye(s, 7.6, -18.2, 1.9, 0xe8823a);
    blush(s, 8.6, -14.2, 1.8);
  });
}

function quadruped(s: Sheet, f: number, body: number, light: number, deer: boolean, mane: number): void {
  const lo = shade(body, 0.84);
  const bob = f ? -0.8 : 0;
  const leg = (x: number, up: number, c: number) => {
    s.group();
    s.part(capsule(x, -14, x + 0.4, -3.6 - up * 2.6, 3, 2.6), c, 0);
    s.part(ellipse(x + 0.8, -2.2 - up * 2.6, 3.2, 2), deer ? 0x4a3a44 : light, 0);
    if (!deer) s.detail(ellipse(x + 0.8, -2.8 - up * 2.6, 3, 1), 0x4a3a44);
  };
  // tail
  s.group();
  if (deer) s.part(circle(-19.4, -21 + (f ? 1 : 0), 3), 0xfff6e8, 0.15);
  else for (const [a, w] of [[2.3, 4], [2.75, 3.6], [3.15, 3.2]] as const) s.part(leaf(-17, -22, 12, w, a + (f ? 0.18 : -0.1)), mane, 0.2);
  leg(-12.6, f, lo);
  leg(2.8, 1 - f, lo);
  s.group();
  s.part(ellipse(-4, -17 + bob, 14.8, 9.4), body, 0.26);
  s.detail(ellipse(-3, -11.4 + bob, 10, 2.6), light, 0.95);
  if (deer) for (const [x, y] of [[-11, -20.4], [-5.4, -22.6], [-8.6, -16.4], [-0.6, -19.6], [4.4, -21.6], [-2.4, -15.4]] as const) s.detail(circle(x, y + bob, 1.5), 0xfff6e8, 0.92);
  else s.detail(ellipse(-4, -23 + bob, 9, 1.2, 0.02), WHITE, 0.3);
  leg(-6.4, 1 - f, body);
  leg(8.2, f, body);
  // neck
  s.group();
  s.part(capsule(5.4, -23 + bob, 11, -31, 6.2, 5.4), body, 0.2);
  at(s, f ? 0.4 : 0, f ? 1.4 : 0, () => {
    if (deer) {
      s.group();
      for (const side of [-1, 1]) {
        const bx = 12.6 + side * 3;
        const pts = [{ x: bx, y: -42.4 }, { x: bx + side * 2.4, y: -48 }, { x: bx + side * 3.2, y: -52.4 }];
        s.line(pts, 2.6);
        s.line([{ x: bx + side * 2, y: -47 }, { x: bx + side * 5.6, y: -49.6 }], 2.6);
        s.line(pts, 1.3, 0xc49a68);
        s.line([{ x: bx + side * 2, y: -47 }, { x: bx + side * 5.6, y: -49.6 }], 1.3, 0xc49a68);
      }
    } else {
      s.group();
      for (const [x, y, r] of [[6.2, -41, 3.6], [3.4, -37.4, 3.6], [1.8, -33.4, 3.4], [1.8, -29.2, 3.2], [3.6, -26.2, 3]] as const) s.part(circle(x, y, r), mane, 0.2);
    }
    s.group();
    s.part(leaf(8.4, -41, 7.6, 3, -2.0), body, 0.15);
    s.detail(leaf(8.8, -41.4, 5, 1.3, -2.0), 0xffb3bf);
    s.part(leaf(13.6, -42.4, 7.6, 3, -1.5), shade(body, 0.9), 0.15);
    s.part(ellipse(13, -33.6, 11.6, 10.2), body, 0.2);
    s.part(ellipse(21.2, -28.8, 6.2, 4.7), light, 0.15);
    s.detail(ellipse(25.6, -29.8, 1.1, 0.9), 0x4a3a44);
    s.line([{ x: 20, y: -26.6 }, { x: 21.6, y: -25.8 }, { x: 23.2, y: -26.6 }], 0.8);
    if (!deer) s.detail(ellipse(17.6, -35.4, 1.5, 6.2, -1.1), WHITE, 0.8);
    if (!deer) {
      s.group();
      for (const [x, y, r] of [[11.4, -44, 3.4], [15.4, -44.4, 3.2], [9.4, -41.2, 2.8], [18, -42, 2.4]] as const) s.part(circle(x, y, r), mane, 0.2);
    }
    eye(s, 14.4, -34.4, 2.7);
    blush(s, 15.6, -29.2, 2.6);
    s.detail(ellipse(8.4, -39.6, 3, 1.2, -0.7), WHITE, 0.35);
  });
}

/** Ops for an animal frame (ground shadow included), facing right. */
export function critterOps(kind: CritterKind, f: 0 | 1, withShadow = true): Op[] {
  const s = new Sheet(1.4, 0.7);
  switch (kind) {
    case "ayam":
      chicken(s, f);
      break;
    case "kucing":
      cat(s, f);
      break;
    case "monyet":
      monkey(s, f);
      break;
    case "merpati":
      pigeon(s, f);
      break;
    case "rusa":
      quadruped(s, f, 0xc98b4e, 0xf2e2c4, true, 0);
      break;
    case "kuda":
      quadruped(s, f, 0x9a6440, 0xd9aa78, false, 0x4a2f24);
      break;
  }
  const w = { ayam: 20, kucing: 26, monyet: 22, merpati: 16, rusa: 38, kuda: 38 }[kind];
  return withShadow ? [shadowOp(w), ...s.ops()] : s.ops();
}

// ------------------------------------------------------------ rear views

/*
 * Walking away from the camera (up-right; the scene mirrors for up-left):
 * the rump and tail toward us, the head behind the body, turned up and
 * right, ears and crest showing but no face. Same palette and parts as the
 * side view, so the two read as one animal.
 */

function chickenBack(s: Sheet, f: number): void {
  const bob = f ? -0.8 : 0;
  const cream = 0xfdf6ea;
  s.group();
  for (const [x, lift] of [[-3, f], [3, 1 - f]] as const) {
    s.part(capsule(x, -5.5, x, -1.4 - lift * 2.4, 1.1), 0xf2a93d, 0);
    s.part(ellipse(x, -1 - lift * 2.4, 1.8, 1), 0xf2a93d, 0);
  }
  // head behind the body, turned away: comb on top, a beak tip peeking out
  s.group();
  s.part(path(`M11.6 ${-21.4 + bob}Q14.6 ${-20.6 + bob} 14 ${-19.4 + bob}Q13.4 ${-18.8 + bob} 11.4 ${-19.2 + bob}Z`, 5), 0xf2a93d, 0);
  for (const [x, y, r] of [[2.8, -27, 2.1], [5.6, -28.4, 2.4], [8.4, -27, 2]] as const) s.part(circle(x, y + bob, r), 0xe8524a, 0.15);
  s.group();
  s.part(ellipse(5.6, -20.4 + bob, 7, 6.6), cream, 0.24);
  s.group();
  s.part(ellipse(0, -11 + bob, 9.4, 8.6), cream, 0.26);
  s.line([{ x: -6.6, y: -14 + bob }, { x: -4, y: -9 + bob }], 0.8, 0xdcc8a4);
  s.line([{ x: 6.6, y: -14 + bob }, { x: 4, y: -9 + bob }], 0.8, 0xdcc8a4);
  // tail feathers fan up toward us
  s.group();
  for (const [a, c] of [[-1.9, 0x3f8a5a], [-1.45, 0xd96a3a], [-2.35, 0x2f6e8a]] as const) s.part(leaf(-1, -13 + bob, 8.6, 2.8, a + (f ? -0.1 : 0.08)), c, 0.2);
}

function catBack(s: Sheet, f: number): void {
  const fur = 0xf4a85a;
  const dark = shade(fur, 0.72);
  const cream = 0xfdf6ea;
  const bob = f ? -0.8 : 0;
  // front paws, further away
  s.group();
  s.part(capsule(3.4, -8, 3.6, -3.2 - (1 - f) * 2, 2), shade(fur, 0.82), 0);
  s.part(capsule(10, -8, 10.2, -3.2 - f * 2, 2), shade(fur, 0.82), 0);
  // head behind the body: back of the head, ears without the pink
  s.group();
  s.part(path(`M1 ${-21 + bob}C0.8 ${-28 + bob} 3.4 ${-30 + bob} 5 ${-29 + bob}Q7 ${-26.6 + bob} 7.6 ${-22.4 + bob}Z`, 6), fur, 0.2);
  s.part(path(`M10.4 ${-22.4 + bob}Q12.6 ${-28.6 + bob} 14.6 ${-28.2 + bob}Q16.4 ${-26 + bob} 15.6 ${-19.6 + bob}Z`, 6), fur, 0.2);
  s.part(ellipse(8, -17.4 + bob, 9.4, 7.8), fur, 0.22);
  for (const dx of [-2.4, 0, 2.4]) s.line([{ x: 8 + dx, y: -24.4 + bob }, { x: 8 + dx * 0.8, y: -20.6 + bob }], 1.1, dark);
  // body and hind legs toward us
  s.group();
  s.part(ellipse(0, -9.6 + bob, 9.6, 7.6), fur, 0.26);
  for (let i = 0; i < 3; i++) s.line([{ x: -5 + i * 4.6, y: -15.4 + bob }, { x: -4.2 + i * 4, y: -12 + bob }], 1.2, dark);
  s.group();
  s.part(capsule(-5, -6, -5.2, -1.6 - f * 2.4, 2.3), fur, 0);
  s.part(capsule(5, -6, 5.2, -1.6 - (1 - f) * 2.4, 2.3), fur, 0);
  s.part(ellipse(-5.2, -1.3 - f * 2.4, 2.6, 1.5), cream, 0);
  s.part(ellipse(5.2, -1.3 - (1 - f) * 2.4, 2.6, 1.5), cream, 0);
  // the curled tail, swishing, right in front
  const sw = f ? 2 : -1;
  s.group();
  chain(s, [{ x: -2, y: -5.4 }, { x: -7, y: -5.8 }, { x: -11, y: -9.6 }, { x: -11.6 + sw * 0.4, y: -15.4 }, { x: -9 + sw, y: -18.6 }, { x: -6.6 + sw, y: -16.4 }], 2.4, 1.8, shade(fur, 0.94));
  s.part(circle(-6.6 + sw, -16.4, 1.9), cream, 0);
}

function monkeyBack(s: Sheet, f: number): void {
  const fur = 0x9a7052;
  const face = 0xf6d4aa;
  const bob = f ? -0.8 : 0;
  s.group();
  s.part(ellipse(-4.4, -3 - f * 2.4, 3.4, 2.2), shade(fur, 0.9), 0);
  s.part(ellipse(4.4, -3 - (1 - f) * 2.4, 3.4, 2.2), shade(fur, 0.9), 0);
  // back of the head with both ears
  s.group();
  for (const x of [-8, 14.4]) {
    s.part(circle(x, -24 + bob, 4.2), fur, 0.2);
    s.detail(circle(x, -24 + bob, 2.4), face);
  }
  s.part(leaf(3.2, -33.6 + bob, 4, 1.8, -1.9), fur, 0.1);
  s.part(ellipse(3.2, -24 + bob, 11.6, 10), fur, 0.22);
  s.detail(ellipse(0, -29.6 + bob, 3.4, 1.2, -0.4), 0xffffff, 0.4);
  // body and arms
  s.group();
  s.part(capsule(-6.2, -13 + bob, -8 - f * 0.6, -6.4 - (1 - f) * 2, 2.1, 1.9), fur, 0);
  s.part(capsule(6.2, -13 + bob, 8 + f * 0.6, -6.4 - f * 2, 2.1, 1.9), fur, 0);
  s.part(ellipse(0, -9.6 + bob, 7.4, 6.8), fur, 0.24);
  // curled tail toward us
  const sw = f ? 1.6 : 0;
  s.group();
  chain(s, [{ x: -2, y: -4.6 }, { x: -7, y: -5.4 }, { x: -10.4, y: -10.2 }, { x: -10.8, y: -16 - sw }, { x: -7.8, y: -19 - sw }, { x: -5.8, y: -16.8 - sw }], 2, 1.5, shade(fur, 0.9));
}

function pigeonBack(s: Sheet, f: number): void {
  const bob = f ? -0.6 : 0;
  s.group();
  for (const [x, lift] of [[-2, f], [2, 1 - f]] as const) {
    s.part(capsule(x, -4.4, x, -1 - lift * 1.6, 0.8), 0xf08a9a, 0);
    s.part(ellipse(x, -0.7 - lift * 1.6, 1.5, 0.8), 0xf08a9a, 0);
  }
  // head behind, the green neck sheen showing
  s.group();
  s.part(path(`M8.6 ${-17.8 + bob}Q11.4 ${-17.4 + bob} 11.2 ${-16.4 + bob}Q11 ${-15.8 + bob} 8.6 ${-15.8 + bob}Z`, 5), 0x4a4652, 0);
  s.part(ellipse(4.4, -16.4 + bob, 5.4, 5.2), 0xa3adba, 0.24);
  s.detail(ellipse(3.6, -12.6 + bob, 4.4, 2, -0.2), 0x58b08a, 0.9);
  s.group();
  s.part(ellipse(0, -9.4 + bob, 7.6, 6.8), 0xa3adba, 0.26);
  // folded wings meeting over the back, tail fan toward us
  s.group();
  s.part(leaf(-4.6, -13 + bob, 8, 3, 1.15), 0x8a95a5, 0.2);
  s.part(leaf(4.6, -13 + bob, 8, 3, 1.99), 0x8a95a5, 0.2);
  s.line([{ x: -3.2, y: -10 + bob }, { x: -1, y: -7.4 + bob }], 0.8, 0x4a5260);
  s.line([{ x: 3.2, y: -10 + bob }, { x: 1, y: -7.4 + bob }], 0.8, 0x4a5260);
  s.part(leaf(0, -5.6 + bob, 5.6, 3, Math.PI / 2 + (f ? 0.12 : -0.08)), 0x58606e, 0.1);
}

function quadrupedBack(s: Sheet, f: number, body: number, light: number, deer: boolean, mane: number): void {
  const lo = shade(body, 0.8);
  const bob = f ? -0.8 : 0;
  const hoof = (x: number, y: number) => s.part(ellipse(x, y, 2.8, 1.7), deer ? 0x4a3a44 : 0x4a3a44, 0);
  // front legs, further away and partly hidden
  for (const [x, up] of [[3.6, f], [11.4, 1 - f]] as const) {
    s.group();
    s.part(capsule(x, -16, x, -6.6 - up * 2.2, 2.6, 2.3), lo, 0);
    hoof(x, -5.4 - up * 2.2);
  }
  // neck and head, turned away up and to the right
  s.group();
  s.part(capsule(5, -26 + bob, 11, -35, 6, 5.4), body, 0.2);
  if (!deer) for (const [x, y, r] of [[3.4, -27.6, 3.2], [5, -31.6, 3.4], [7.6, -35.4, 3.4], [10.4, -39.6, 3.2]] as const) s.part(circle(x, y + bob, r), mane, 0.2);
  s.group();
  s.part(leaf(9, -44 + bob, 7, 2.8, -2.0), body, 0.15);
  s.part(leaf(14.4, -44.6 + bob, 7, 2.8, -1.2), shade(body, 0.9), 0.15);
  s.part(ellipse(12, -37 + bob, 8.6, 8), body, 0.2);
  s.part(ellipse(17.4, -34.6 + bob, 3.6, 3), light, 0.15);
  if (deer) {
    for (const side of [-1, 1]) {
      const bx = 12 + side * 3;
      const pts = [{ x: bx, y: -44 + bob }, { x: bx + side * 2.4, y: -49.4 + bob }, { x: bx + side * 3.2, y: -53.6 + bob }];
      s.line(pts, 2.6);
      s.line(pts, 1.3, 0xc49a68);
    }
  } else {
    for (const [x, y, r] of [[10.6, -45, 3], [14, -45.4, 2.8]] as const) s.part(circle(x, y + bob, r), mane, 0.2);
  }
  // rump toward us
  s.group();
  s.part(ellipse(1, -19.6 + bob, 11.8, 10.6), body, 0.26);
  if (deer) {
    s.detail(ellipse(1, -17.6 + bob, 6.4, 5.4), 0xfff6e8, 0.95);
    for (const [x, y] of [[-6, -25.6], [6.4, -26.4], [-2, -28]] as const) s.detail(circle(x, y + bob, 1.4), 0xfff6e8, 0.92);
  } else {
    s.detail(ellipse(-3.6, -26.4 + bob, 5.4, 1.4, -0.2), 0xffffff, 0.3);
  }
  // hind legs
  for (const [x, up] of [[-5.6, 1 - f], [7.4, f]] as const) {
    s.group();
    s.part(capsule(x, -14, x, -3.4 - up * 2.6, 3.2, 2.7), body, 0);
    hoof(x, -2.2 - up * 2.6);
  }
  // tail
  s.group();
  if (deer) s.part(circle(1, -26.4 + bob, 2.6), 0xfff6e8, 0.15);
  else for (const [a, w] of [[1.42, 3.8], [1.72, 3.4], [1.2, 3]] as const) s.part(leaf(1, -27 + bob, 15, w, a + (f ? 0.12 : -0.08)), mane, 0.2);
}

/** Ops for an animal walking away from the camera (ground shadow included). */
export function critterBackOps(kind: CritterKind, f: 0 | 1, withShadow = true): Op[] {
  const s = new Sheet(1.4, 0.7);
  switch (kind) {
    case "ayam":
      chickenBack(s, f);
      break;
    case "kucing":
      catBack(s, f);
      break;
    case "monyet":
      monkeyBack(s, f);
      break;
    case "merpati":
      pigeonBack(s, f);
      break;
    case "rusa":
      quadrupedBack(s, f, 0xc98b4e, 0xf2e2c4, true, 0);
      break;
    case "kuda":
      quadrupedBack(s, f, 0x9a6440, 0xd9aa78, false, 0x4a2f24);
      break;
  }
  const w = { ayam: 18, kucing: 22, monyet: 20, merpati: 14, rusa: 30, kuda: 30 }[kind];
  return withShadow ? [shadowOp(w), ...s.ops()] : s.ops();
}

// ------------------------------------------------------------------- birds

/**
 * Flying chibi bird: a round puffball body with a big sparkly eye, tiny beak,
 * head tuft, fanned tail and rounded leaf wings with a lighter inner feather.
 * Frame 0 wings up, 1 down.
 */
export function birdOps(back: number, belly: number, wing: number, beak: number, f: 0 | 1): Op[] {
  const s = new Sheet(1.3, 0.65);
  const up = f === 0;
  const wa = up ? -1.9 : 1.75;
  s.group();
  s.part(leaf(-0.5, -1, 11, 3.4, wa + (up ? 0.35 : -0.3)), shade(wing, 0.78), 0);
  s.group();
  s.part(leaf(-6, 0.4, 6.4, 2.4, Math.PI + 0.28 + (up ? 0.1 : -0.1)), shade(back, 0.9), 0);
  s.part(leaf(-6, 1.6, 6.4, 2.4, Math.PI - 0.22 + (up ? 0.1 : -0.1)), shade(back, 0.82), 0);
  s.part(leaf(-6.4, 1, 6.8, 2.2, Math.PI + 0.03), shade(back, 0.74), 0);
  s.group();
  s.part(leaf(-1, -6.4, 4.6, 1.8, -1.9), shade(back, 0.9), 0.1);
  s.part(ellipse(0.6, 0.6, 9, 7.8, -0.05), back, 0.26);
  s.detail(path("M-4.6 3.4C-1.6 1.8 3.6 1.6 7.4 2.8C6.2 5.6 3.4 6.8 0.4 6.8C-2 6.8 -3.8 5.4 -4.6 3.4Z", 6), belly);
  s.detail(ellipse(-2.6, -4.8, 3, 1.2, -0.3), WHITE, 0.55);
  s.group();
  s.part(path("M8 -1.4Q12 -0.4 11.6 0.7Q11.2 1.5 7.8 1.7Z", 5), beak, 0);
  eye(s, 4.2, -1.8, 2.1);
  blush(s, 5.4, 3, 1.7);
  s.group();
  s.part(leaf(-2.4, 0, 12.4, 3.8, wa), wing, 0.2);
  s.detail(leaf(-2.4, 0, 8, 1.6, wa + (up ? 0.12 : -0.12)), shade(wing, 1.2));
  return s.ops();
}
