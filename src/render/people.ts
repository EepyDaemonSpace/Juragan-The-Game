/**
 * Chibi people: guests, chefs and waiters in a 2D chibi style — a big round
 * head (about half the height), large shiny eyes, rosy cheeks, a small body
 * and stubby limbs, all with a soft dark ink outline.
 *
 * The outline is done the cartoon way: every body part is first drawn as a
 * slightly larger ink silhouette, then the colours go on top, so overlapping
 * parts merge into one clean outline. Figures face right; the scene mirrors
 * them to face left. Frames: 0/1 walking, 2 sitting.
 */

import type Phaser from "phaser";
import type { AssetSpec } from "./assets";
import { shade } from "./iso";

export type PersonRole = "guest" | "chef" | "waiter" | "farmer";

/** Farmers and tea pickers (caping hats) have their own small set of looks. */
export const FARMER_LOOKS = 4;
export type PersonFrame = 0 | 1 | 2;

export const GUEST_LOOKS = 16;

// Must match INK in registry.ts so people and objects share one outline colour.
const INK = 0x3a2a33;
const OUT = 1.7;

const SKIN = [0xffdcc0, 0xf0c09a, 0xd9a07a, 0xb87a55, 0x8f5a3c] as const;
const HAIR = [0x2b2028, 0x4a2f24, 0x6b4430, 0x1c1c2a, 0x8a5a3a] as const;
const SHIRTS = [0xff7a6e, 0x6fa8ff, 0x6fd38a, 0xffc94d, 0xb08cff, 0x4fd1d9, 0xff9fca, 0xffffff, 0xff9a4d, 0x8fd65a, 0xf2e2c4, 0x5b7bd6] as const;
const BOTTOMS = [0x3f4a6b, 0x5a4636, 0x2d2d38, 0x6b7fa8, 0x8a6a4a] as const;
const SKIRTS = [0xd9484f, 0x2f5f8f, 0x8a4a7a, 0x3c6e57, 0xe8a03a] as const;
const HIJABS = [0xf2a0b8, 0x6fa8ff, 0x3fa37a, 0xf2c46b, 0xb08cff, 0xffffff, 0x8a4a6a] as const;

type Hair = "short" | "long" | "bun" | "hijab" | "peci" | "ponytail" | "curly" | "cap" | "caping";
type Pattern = "plain" | "stripes" | "batik";

interface Look {
  readonly skin: number;
  readonly hair: number;
  readonly hairStyle: Hair;
  readonly shirt: number;
  readonly pattern: Pattern;
  readonly bottom: number;
  readonly skirt: boolean;
  readonly glasses: boolean;
  readonly backpack: number | null;
  readonly cap: number;
  readonly hijab: number;
  readonly smile: "smile" | "open" | "cat";
}

const HAIRS: readonly Hair[] = ["short", "hijab", "long", "peci", "ponytail", "hijab", "curly", "short", "bun", "cap", "long", "short", "hijab", "ponytail", "peci", "cap"];
const PATTERNS: readonly Pattern[] = ["plain", "stripes", "plain", "batik", "plain", "stripes", "batik", "plain"];

function at<T>(arr: readonly T[], i: number): T {
  const v = arr[((i % arr.length) + arr.length) % arr.length];
  if (v === undefined) throw new Error("empty palette");
  return v;
}

function guestLook(i: number): Look {
  const hairStyle = at(HAIRS, i);
  const feminine = hairStyle === "long" || hairStyle === "hijab" || hairStyle === "bun" || hairStyle === "ponytail";
  return {
    skin: at(SKIN, i * 3 + 1),
    hair: at(HAIR, i * 7 + 2),
    hairStyle,
    shirt: at(SHIRTS, i * 5 + 1),
    pattern: at(PATTERNS, i * 3),
    bottom: at(BOTTOMS, i * 2 + 1),
    skirt: feminine && i % 2 === 0,
    glasses: i % 5 === 2,
    backpack: i % 6 === 4 ? at([0x2f7fd8, 0xe5302c, 0x37a85a], i) : null,
    cap: at([0xe5302c, 0x2f7fd8, 0xf2c43d, 0x2d2d38], i),
    hijab: at(HIJABS, i * 3 + 2),
    smile: at(["smile", "open", "smile", "cat"] as const, i),
  };
}

export function personKey(role: PersonRole, look: number, frame: PersonFrame): string {
  const n = role === "guest" ? GUEST_LOOKS : role === "farmer" ? FARMER_LOOKS : 1;
  const variant = ((look % n) + n) % n;
  return `person_${role}_${variant}_${frame}`;
}

// ------------------------------------------------------------- primitives

type Shape =
  | { k: "c"; x: number; y: number; r: number; color: number }
  | { k: "e"; x: number; y: number; w: number; h: number; color: number }
  | { k: "r"; x: number; y: number; w: number; h: number; r: number; color: number }
  | { k: "t"; pts: readonly [number, number][]; color: number };

/** Draw shapes as one inked silhouette, then fill them in order. */
function paint(g: Phaser.GameObjects.Graphics, shapes: readonly Shape[]): void {
  g.fillStyle(INK, 1);
  for (const s of shapes) {
    switch (s.k) {
      case "c":
        g.fillCircle(s.x, s.y, s.r + OUT);
        break;
      case "e":
        g.fillEllipse(s.x, s.y, s.w + OUT * 2, s.h + OUT * 2);
        break;
      case "r":
        g.fillRoundedRect(s.x - OUT, s.y - OUT, s.w + OUT * 2, s.h + OUT * 2, s.r + OUT);
        break;
      case "t": {
        const cx = s.pts.reduce((a, p) => a + p[0], 0) / s.pts.length;
        const cy = s.pts.reduce((a, p) => a + p[1], 0) / s.pts.length;
        g.fillPoints(s.pts.map(([x, y]) => ({ x: cx + (x - cx) * 1.18, y: cy + (y - cy) * 1.18 })), true);
        break;
      }
    }
  }
  for (const s of shapes) {
    g.fillStyle(s.color, 1);
    switch (s.k) {
      case "c":
        g.fillCircle(s.x, s.y, s.r);
        break;
      case "e":
        g.fillEllipse(s.x, s.y, s.w, s.h);
        break;
      case "r":
        g.fillRoundedRect(s.x, s.y, s.w, s.h, s.r);
        break;
      case "t":
        g.fillPoints(s.pts.map(([x, y]) => ({ x, y })), true);
        break;
    }
  }
}

// ------------------------------------------------------------------- figure

function drawPerson(g: Phaser.GameObjects.Graphics, X: number, Y: number, role: PersonRole, look: Look, frame: PersonFrame): void {
  const sit = frame === 2;
  const step = frame === 1 ? 1 : frame === 0 ? -1 : 0;
  const by = Y - (sit ? 5 : 0); // body baseline
  const hy = by - 38; // head centre
  const skin = look.skin;
  const shirt = role === "chef" ? 0xfbfbfb : role === "waiter" ? 0x7a3f22 : look.shirt;
  const pants = role === "chef" ? 0x3b3f4a : role === "waiter" ? 0x2a2630 : look.bottom;
  const hairC = look.hair;

  // shadow
  g.fillStyle(0x000000, 0.18);
  g.fillEllipse(X, Y, 28, 9);

  const shapes: Shape[] = [];
  const back: Shape[] = [];

  // things behind the body
  if (look.backpack !== null && role === "guest") back.push({ k: "r", x: X - 14, y: by - 23, w: 9, h: 13, r: 4, color: look.backpack });
  if (role === "guest" && look.hairStyle === "long") back.push({ k: "r", x: X - 14, y: hy - 6, w: 25, h: 26, r: 10, color: hairC });
  if (role === "guest" && look.hairStyle === "ponytail") back.push({ k: "e", x: X - 15, y: hy + 4, w: 9, h: 16, color: hairC });
  if (role === "guest" && look.hairStyle === "hijab") {
    back.push({ k: "t", pts: [[X - 16, by - 12], [X + 14, by - 12], [X - 1, hy + 2]], color: look.hijab });
  }

  // legs
  if (sit) {
    shapes.push({ k: "r", x: X - 5, y: by - 9, w: 14, h: 7, r: 3.5, color: pants });
    shapes.push({ k: "r", x: X + 7, y: by - 6, w: 6, h: 5, r: 2.5, color: 0x3a3340 });
  } else {
    const back1 = step > 0 ? -2 : 0;
    const front1 = step < 0 ? -2 : 0;
    shapes.push({ k: "r", x: X - 6, y: by - 10 + back1, w: 5, h: 9, r: 2.5, color: pants });
    shapes.push({ k: "r", x: X + 1, y: by - 10 + front1, w: 5, h: 9, r: 2.5, color: pants });
    shapes.push({ k: "r", x: X - 7 - (step > 0 ? 1 : 0), y: by - 3 + back1, w: 7, h: 4, r: 2, color: 0x3a3340 });
    shapes.push({ k: "r", x: X + 1 + (step < 0 ? 1 : 0), y: by - 3 + front1, w: 7, h: 4, r: 2, color: 0x3a3340 });
  }

  // back arm
  const swing = sit ? 0 : step * 2;
  shapes.push({ k: "r", x: X - 12, y: by - 23 - swing, w: 5, h: 10, r: 2.5, color: shade(shirt, 0.88) });
  shapes.push({ k: "c", x: X - 9.5, y: by - 12 - swing, r: 2.6, color: skin });

  // torso (with skirt for some guests)
  if (role === "guest" && look.skirt && !sit) {
    shapes.push({ k: "t", pts: [[X - 9, by - 7], [X + 9, by - 7], [X + 6, by - 16], [X - 6, by - 16]], color: look.bottom === 0x2d2d38 ? 0xd9484f : at(SKIRTS, look.shirt) });
  }
  shapes.push({ k: "r", x: X - 8, y: by - 26, w: 16, h: 16, r: 6, color: shirt });

  // front arm
  shapes.push({ k: "r", x: X + 6, y: by - 23 + swing, w: 5, h: 10, r: 2.5, color: shirt });
  shapes.push({ k: "c", x: X + 8.5, y: by - 12 + swing, r: 2.6, color: skin });

  // head
  shapes.push({ k: "c", x: X + 1, y: hy, r: 15, color: skin });

  // headwear / hair that sits over the head silhouette
  const over: Shape[] = [];
  if (role === "chef") {
    over.push({ k: "r", x: X - 12, y: hy - 17, w: 26, h: 7, r: 3, color: 0xffffff });
    over.push({ k: "c", x: X - 5, y: hy - 22, r: 7.5, color: 0xffffff });
    over.push({ k: "c", x: X + 7, y: hy - 22, r: 7.5, color: 0xffffff });
    over.push({ k: "c", x: X + 1, y: hy - 27, r: 8.5, color: 0xffffff });
  } else if (role === "guest" && look.hairStyle === "hijab") {
    over.push({ k: "c", x: X + 1, y: hy - 1, r: 16.5, color: look.hijab });
  } else if (role === "guest" && look.hairStyle === "curly") {
    for (const [dx, dy, r] of [[-10, -6, 7], [-3, -12, 8], [7, -11, 7.5], [12, -4, 5.5], [-12, 3, 5]] as const) over.push({ k: "c", x: X + dx, y: hy + dy, r, color: hairC });
  } else {
    // generic hair cap with fringe, side lock
    over.push({ k: "e", x: X - 1, y: hy - 7, w: 32, h: 20, color: hairC });
    over.push({ k: "r", x: X - 15, y: hy - 7, w: 9, h: 15, r: 4, color: hairC });
    if (role === "guest" && look.hairStyle === "caping") {
      // caping: the wide conical bamboo hat of farmers and tea pickers
      over.push({ k: "e", x: X + 1, y: hy - 11, w: 46, h: 13, color: 0xd9b26a });
      over.push({ k: "e", x: X + 1, y: hy - 17, w: 26, h: 13, color: 0xe6c27a });
      over.push({ k: "c", x: X + 1, y: hy - 23, r: 4, color: 0xf0d08a });
    }
  }

  paint(g, [...back, ...shapes, ...over]);

  // face opening for the hijab
  if (role === "guest" && look.hairStyle === "hijab") {
    g.fillStyle(skin, 1);
    g.fillEllipse(X + 4, hy + 2, 21, 22);
    g.fillStyle(shade(look.hijab, 0.85), 1);
    g.fillEllipse(X - 9, hy + 4, 6, 14);
  }

  // shirt details
  if (role === "chef") {
    g.fillStyle(0xd9dde3, 1);
    for (const dy of [-22, -17, -13]) {
      g.fillCircle(X - 2, by + dy, 1.2);
      g.fillCircle(X + 3, by + dy, 1.2);
    }
    g.fillStyle(0xe5302c, 1);
    g.fillTriangle(X - 6, by - 26, X + 6, by - 26, X, by - 20);
  } else if (role === "waiter") {
    g.fillStyle(0xe8b04a, 1);
    for (const [dx, dy] of [[-4, -22], [2, -22], [-1, -18], [5, -18], [-4, -14]] as const) g.fillCircle(X + dx, by + dy, 1.4);
    g.fillStyle(0x2a2630, 1);
    g.fillRoundedRect(X - 7, by - 15, 14, 7, 2);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(X - 3, by - 26, X + 3, by - 26, X, by - 22);
  } else {
    if (look.pattern === "stripes") {
      g.fillStyle(shade(shirt, 0.78), 1);
      for (let yy = by - 23; yy < by - 11; yy += 4) g.fillRect(X - 7, yy, 14, 1.6);
    } else if (look.pattern === "batik") {
      g.fillStyle(shade(shirt, 0.65), 1);
      for (const [dx, dy] of [[-4, -21], [2, -21], [-1, -16], [5, -16], [-4, -12]] as const) {
        g.fillCircle(X + dx, by + dy, 1.5);
      }
    }
    g.fillStyle(shade(shirt, 0.8), 1);
    g.fillTriangle(X - 3, by - 26, X + 3, by - 26, X, by - 22);
  }

  // face (facing right, three-quarter)
  const ex1 = X + 3;
  const ex2 = X + 11;
  const ey = hy + 2;
  g.fillStyle(0x2d2238, 1);
  g.fillEllipse(ex1, ey, 4.6, 6.4);
  g.fillEllipse(ex2, ey, 4.6, 6.4);
  g.fillStyle(0x6a4a8a, 1);
  g.fillEllipse(ex1, ey + 1.4, 3, 2.6);
  g.fillEllipse(ex2, ey + 1.4, 3, 2.6);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(ex1 - 0.8, ey - 1.6, 1.3);
  g.fillCircle(ex2 - 0.8, ey - 1.6, 1.3);
  g.fillCircle(ex1 + 0.9, ey + 1.2, 0.6);
  g.fillCircle(ex2 + 0.9, ey + 1.2, 0.6);
  g.fillStyle(0xff8a9a, 0.55);
  g.fillEllipse(ex1 - 3, ey + 5, 5, 3);
  g.fillEllipse(ex2 + 3, ey + 5, 5, 3);
  g.lineStyle(1.3, INK, 1);
  const smile = role === "guest" ? look.smile : "smile";
  if (smile === "open") {
    g.fillStyle(0xc2414d, 1);
    g.fillEllipse(X + 7, ey + 7, 3.6, 3);
  } else if (smile === "cat") {
    g.beginPath();
    g.arc(X + 5.6, ey + 6, 1.4, 0, Math.PI, false);
    g.strokePath();
    g.beginPath();
    g.arc(X + 8.4, ey + 6, 1.4, 0, Math.PI, false);
    g.strokePath();
  } else {
    g.beginPath();
    g.arc(X + 7, ey + 5.4, 2.2, 0.15 * Math.PI, 0.85 * Math.PI, false);
    g.strokePath();
  }
  if (role === "guest" && look.glasses) {
    g.lineStyle(1.2, INK, 1);
    g.strokeCircle(ex1, ey, 3.6);
    g.strokeCircle(ex2, ey, 3.6);
    g.lineBetween(ex1 + 3.6, ey, ex2 - 3.6, ey);
  }

  // hair front: fringe, accessories
  if (role === "chef") {
    g.fillStyle(0xe4e8ec, 1);
    g.fillRect(X - 11, hy - 12, 24, 2);
  } else if (role === "guest" && look.hairStyle === "hijab") {
    g.fillStyle(0xffffff, 0.35);
    g.fillEllipse(X - 4, hy - 9, 10, 5);
  } else if (role !== "guest" || look.hairStyle !== "curly") {
    g.fillStyle(hairC, 1);
    g.fillTriangle(X - 6, hy - 10, X + 2, hy - 10, X - 3, hy - 3);
    g.fillTriangle(X, hy - 11, X + 9, hy - 10, X + 4, hy - 4);
    g.fillTriangle(X + 6, hy - 11, X + 15, hy - 7, X + 13, hy - 2);
    g.fillStyle(0xffffff, 0.25);
    g.fillEllipse(X - 4, hy - 11, 9, 3);
    if (role === "guest" && look.hairStyle === "bun") {
      g.fillStyle(INK, 1);
      g.fillCircle(X - 6, hy - 17, 6.6);
      g.fillStyle(hairC, 1);
      g.fillCircle(X - 6, hy - 17, 5);
    }
    if (role === "guest" && look.hairStyle === "peci") {
      g.fillStyle(INK, 1);
      g.fillRoundedRect(X - 12.5, hy - 21.5, 27, 11, 3);
      g.fillStyle(0x1f1f26, 1);
      g.fillRoundedRect(X - 11, hy - 20, 24, 8, 2);
      g.fillStyle(0x3a3a46, 1);
      g.fillRect(X - 11, hy - 20, 24, 2);
    }
    if (role === "guest" && look.hairStyle === "cap") {
      g.fillStyle(INK, 1);
      g.fillEllipse(X, hy - 12, 32, 15);
      g.fillRoundedRect(X + 6, hy - 9, 15, 5, 2.5);
      g.fillStyle(look.cap, 1);
      g.fillEllipse(X, hy - 12, 29, 12);
      g.fillRoundedRect(X + 7, hy - 8, 13, 3, 1.5);
      g.fillStyle(0xffffff, 0.3);
      g.fillEllipse(X - 4, hy - 15, 10, 4);
    }
  }
}

const SPEC = { w: 60, h: 92, ax: 30, ay: 86 };

export function peopleAssets(): AssetSpec[] {
  const out: AssetSpec[] = [];
  const frames: PersonFrame[] = [0, 1, 2];
  const add = (role: PersonRole, variant: number, look: Look) => {
    for (const f of frames) {
      out.push({
        key: `person_${role}_${variant}_${f}`,
        ...SPEC,
        // People draw their own ink outline.
        outline: false,
        draw: (pen) => drawPerson(pen.g, pen.ox, pen.oy, role, look, f),
      });
    }
  };
  for (let i = 0; i < GUEST_LOOKS; i++) add("guest", i, guestLook(i));
  add("chef", 0, { ...guestLook(0), hairStyle: "short", hair: 0x2b2028 });
  add("waiter", 0, { ...guestLook(7), hairStyle: "short", hair: 0x2b2028 });
  // Farmers are drawn as guests in caping hats with earthy clothes.
  const farmerShirts = [0x6b8f5a, 0x8a6a4a, 0x5b7bd6, 0xd9a05a];
  for (let i = 0; i < FARMER_LOOKS; i++) {
    const look: Look = { ...guestLook(i * 3 + 1), hairStyle: "caping", shirt: farmerShirts[i] ?? 0x6b8f5a, pattern: "plain", skirt: false, glasses: false, backpack: null };
    for (const f of frames) {
      out.push({ key: `person_farmer_${i}_${f}`, ...SPEC, outline: false, draw: (pen) => drawPerson(pen.g, pen.ox, pen.oy, "guest", look, f) });
    }
  }
  return out;
}
