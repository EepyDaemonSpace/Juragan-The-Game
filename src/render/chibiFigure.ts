/**
 * The chibi-anime figure as pure geometry (see vec.ts): one definition feeds
 * the baked game sprites (people.ts), the riders on vehicles, the UI stickers
 * (ui/art.ts) and the stall portraits (scripts/build-portraits.ts).
 *
 * Units are sprite pixels; the origin is the ground point under the feet and
 * the figure faces right in three-quarter view. The paths are authored for
 * one body; `Build` then gives every character its own proportions through
 * point transforms (body scaled from the feet, head scaled about the neck,
 * limbs shifted with the shoulders and hips), so a kid, a chubby uncle and a
 * stooped grandma all come from the same drawing. Average adults are a big
 * head (~38 units) on a short body (~28 units). Shapes are smooth Bézier
 * silhouettes and tapered limbs; the sticker contour, coloured inner lines,
 * cel shadows, bounce light and highlight edges come from `Sheet`.
 */

import { shade } from "./iso";
import { type Op, type Pt, type Poly, Sheet, capsule, circle, clip, ellipse, move, path } from "./vec";

export type Role = "guest" | "chef" | "waiter" | "farmer";
export type Hair =
  | "short" | "long" | "bun" | "hijab" | "peci" | "ponytail" | "curly" | "cap" | "caping" | "helmet" | "noni"
  | "spiky" | "bob" | "twintails" | "sidepart" | "bald" | "buzz";
/** Body type: proportions, not clothes. `rider` is the seated vehicle pose's short-legged average. */
export type Build = "kid" | "teen" | "slim" | "average" | "stocky" | "chubby" | "tall" | "elder" | "rider";
export type Eyes = "sparkle" | "wide" | "bean" | "smiley" | "sharp" | "sleepy";
export type Brows = "none" | "soft" | "thick" | "raised" | "stern";
export type HeadShape = "round" | "long" | "wide";
export type Mark = "kumis" | "beard" | "stubble" | "freckles" | "mole" | "wrinkles" | "bandaid";
/** Something held in the front hand. */
export type Prop = "phone" | "drink" | "cane" | "fan" | "bag" | "camera" | "icecream";
export type Mouth = "smile" | "open" | "cat" | "grin" | "o" | "smirk" | "tongue";
export type Pattern = "plain" | "stripes" | "batik";
/** `back0`/`back1`: walking away from the camera, seen from behind. */
export type Pose = "walk0" | "walk1" | "sit" | "ride" | "rideBack" | "stand" | "back0" | "back1";

export interface Look {
  readonly skin: number;
  readonly hair: number;
  readonly hairStyle: Hair;
  readonly shirt: number;
  readonly pattern: Pattern;
  readonly bottom: number;
  readonly skirt: boolean;
  readonly glasses: boolean;
  readonly backpack: number | null;
  /** Cap, helmet or hat colour. */
  readonly cap: number;
  readonly hijab: number;
  readonly smile: Mouth;
  readonly iris: number;
  readonly shoes: number;
  readonly longSleeves: boolean;
  readonly lashes: boolean;
  /** Optional outfit extras (stall portraits). */
  readonly apron?: number;
  readonly tie?: number;
  readonly band?: boolean;
  readonly tired?: boolean;
  /** Personality (all optional: an unset field draws the default adult). */
  readonly build?: Build;
  readonly eyes?: Eyes;
  readonly brows?: Brows;
  readonly head?: HeadShape;
  readonly marks?: readonly Mark[];
  readonly prop?: Prop;
  /** Bare shins (school shorts, sporty). */
  readonly shorts?: boolean;
  /** Hair clip / tie colour (bob, twintails, ponytail). */
  readonly clip?: number;
  /** Skirt colour (school uniforms, sarong); otherwise picked from SKIRTS. */
  readonly skirtColor?: number;
}

interface BuildSpec {
  /** Body width. */
  readonly bw: number;
  /** Torso height (hip to neck). */
  readonly th: number;
  /** Leg length (ground to hip). */
  readonly lh: number;
  /** Head scale about the neck. */
  readonly hs: number;
  /** Head nudge forward and down (stoop). */
  readonly lean: number;
}

/**
 * Proportions: super-deformed. The head is about two thirds of the figure,
 * on a short boxy torso and stubby legs planted apart; kids are even rounder,
 * tall folk get a little more leg. The authored drawing has 13-unit legs and
 * a 17-unit torso under a 34-unit head.
 */
export const BUILDS: Readonly<Record<Build, BuildSpec>> = {
  kid: { bw: 0.9, th: 0.66, lh: 0.5, hs: 1.06, lean: 0 },
  teen: { bw: 0.94, th: 0.74, lh: 0.62, hs: 1.1, lean: 0 },
  slim: { bw: 0.88, th: 0.82, lh: 0.76, hs: 1.1, lean: 0 },
  average: { bw: 1, th: 0.78, lh: 0.7, hs: 1.12, lean: 0 },
  stocky: { bw: 1.14, th: 0.76, lh: 0.62, hs: 1.12, lean: 0 },
  chubby: { bw: 1.28, th: 0.8, lh: 0.6, hs: 1.14, lean: 0 },
  tall: { bw: 0.94, th: 0.9, lh: 0.9, hs: 1.08, lean: 0 },
  elder: { bw: 1.02, th: 0.74, lh: 0.6, hs: 1.1, lean: 1 },
  rider: { bw: 1, th: 0.82, lh: 0.85, hs: 1.08, lean: 0 },
};

const HEAD_SHAPES: Readonly<Record<HeadShape, readonly [number, number]>> = { round: [1, 1], long: [0.94, 1.07], wide: [1.08, 0.95] };

/** Where the head joins the body, in authored units. */
const NECK: Pt = { x: 1, y: -30 };
/** Where the legs meet the torso, in authored units. */
const HIP = -13;
/** The seat line of the sitting and riding poses, in authored units. */
const SEAT = -12;
/** Sitting figures put their seat this high above the ground point, whatever their build. */
const SIT_HIP = 17;

/** Authored y to built y: legs stretch by `lh` below the hip, the torso by `th` above it. */
const bodyY = (b: BuildSpec, y: number): number => (y >= HIP ? y * b.lh : HIP * b.lh + (y - HIP) * b.th);

/** Seat height of a figure above its ground point (riders sit on this). */
export const hipOf = (look: Look): number => -bodyY(BUILDS[look.build ?? "average"], SEAT);

// Palette roles: skin light → deep, one candy clothes family of even lightness.
export const SKIN = [0xffe3cf, 0xf8cba6, 0xe6ab81, 0xc4885e, 0x965f3e] as const;
export const HAIR = [0x3b2a3c, 0x60392a, 0x8e5636, 0x2b304d, 0xcb8d4a] as const;
export const IRIS = [0x8a5232, 0x5a3f8a, 0x2f6f8a, 0x7a5a2a] as const;
export const SHIRTS = [0xff8577, 0x6fb2ff, 0x6fd6a0, 0xffd166, 0xb79cff, 0x4cc9c9, 0xff9ec7, 0xfdf6ea, 0xffa155, 0x9edb63, 0xf0dcb8, 0x6f84e6] as const;
export const BOTTOMS = [0x4a5a85, 0x6a5040, 0x3d3d4d, 0x7a90bd, 0xa08060] as const;
export const SKIRTS = [0xe2575e, 0x3f6fa8, 0x9a5a8c, 0x3f8a6a, 0xf0a845] as const;
export const HIJABS = [0xf5a9c0, 0x7fb6ff, 0x4fb38a, 0xf4cd78, 0xbea2ff, 0xfdf6ea, 0x9a5a7a] as const;
export const SHOES = [0xfdf6ea, 0xe85a5a, 0x3d3545, 0x5a8fe0, 0xf2b33d] as const;

const BLUSH = 0xff8f9e;
const EYE = 0x2a1f33;
const WHITE = 0xffffff;

export function at<T>(arr: readonly T[], i: number): T {
  const v = arr[((i % arr.length) + arr.length) % arr.length];
  if (v === undefined) throw new Error("empty palette");
  return v;
}

// ------------------------------------------------------------- body parts

/** Head: wide soft cranium, cheek and chin leaning toward the facing side. */
const HEAD = "M1 -63.5C12.5 -63.5 20 -56 20 -46.5C20 -38 15.5 -31.5 8 -29.6C3.5 -28.6 -2 -28.8 -6.5 -30.6C-13.5 -33.4 -18 -39.5 -18 -46.5C-18 -56.5 -10 -63.5 1 -63.5Z";

/** Pear torso: narrow shoulders, round belly pushed a little forward. */
const TORSO = "M-8.6 -31.4C-4 -32.8 6 -32.8 10.4 -31.4C12.4 -30.4 12.8 -27 12.8 -23L13 -13.8C13 -11.6 11.6 -10.4 9.4 -10.4H-7.6C-9.8 -10.4 -11.2 -11.6 -11.2 -13.8L-11 -23C-11 -27 -10.6 -30.4 -8.6 -31.4Z";

/** Hair cap with an anime fringe: pointed clumps whose tips stop above the eyes. */
const FRINGE =
  "M21 -45C22.5 -58 13.5 -67.8 1.5 -67.8C-10.5 -67.8 -20.5 -60 -20.5 -48.5L-16 -49.5" +
  "Q-11 -53.5 -7.5 -46.2Q-4.5 -53 0.2 -45.6Q3.5 -53 7.4 -45.8Q10.2 -52.6 13.8 -46.6Q17 -51 19.6 -39.5Z";

/** Back of the head in three-quarter view (over the skull, behind the face). */
const NAPE = "M2 -66C-10 -66 -20.8 -58 -20.8 -46C-20.8 -39 -18.5 -33.6 -14 -31.2C-11.5 -33.6 -8.5 -36.5 -7 -41C-6 -45 -5 -49 -3 -52Z";

/** Spiky anime crop: an even crown of spikes, the usual clumps over the brow. */
const SPIKY = ((): string => {
  const pts: string[] = [];
  const n = 15;
  for (let k = 0; k <= n; k++) {
    const a = (Math.PI * (22 + (136 * k) / n)) / 180;
    const r = k % 2 === 1 ? 1.2 : 1;
    pts.push(`${(1 + Math.cos(a) * 21.4 * r).toFixed(2)} ${(-47 - Math.sin(a) * 20.4 * r).toFixed(2)}`);
  }
  return `M21 -45L${pts.join("L")}L-20.5 -48.5L-16 -49.5Q-11 -54 -7.5 -46.2Q-4.5 -53.5 0.2 -45.6Q3.5 -53.5 7.4 -45.8Q10.2 -53 13.8 -46.6Q17 -51.5 19.6 -39.5Z`;
})();
/** Bob: blunt-cut bangs, a lock over the near cheek, the back cut at the jaw. */
const BOB = "M21 -45C22.5 -58 13.5 -67.8 1.5 -67.8C-10.5 -67.8 -20.5 -60 -20.5 -48.5L-16.5 -48.2C-10 -50.2 -2 -50.8 5 -50.4C11 -50 16.5 -48.8 20.6 -46.4Z";
const BOB_LOCK = "M17.2 -52C21.8 -47 22.8 -39 21.4 -32.4C20.6 -30.4 18.4 -30 16.8 -30.8C18 -35.6 18.2 -42 16 -47.6Z";
const BOB_BACK = "M-20.5 -52C-23.6 -44 -23 -35 -19.6 -30C-16.4 -27.6 -11.4 -28 -8.6 -30.6L-6 -52Z";
const TAIL_L = "M-15.6 -56C-23.6 -58 -29 -50 -28.6 -40.6C-28.4 -34 -25.4 -28 -21 -25.6C-22.2 -31 -22 -37.6 -19.6 -43C-18.4 -46 -17 -49 -15.6 -56Z";
const TAIL_R = "M15.4 -60C23.4 -63 29.4 -56.4 29.6 -47C29.8 -40 27.6 -33.6 24 -30.6C24.6 -36.4 23.6 -43 21.4 -48C20.2 -51 18.4 -54 15.4 -60Z";
/** Neat side parting that shows the forehead (office workers, students). */
const SIDEPART = "M21 -45C22.5 -58 13.5 -67.8 1.5 -67.8C-10.5 -67.8 -20.5 -60 -20.5 -48.5L-17 -47.6C-14 -54 -6 -58.6 3 -57.6C10 -56.8 15.6 -52.6 18.6 -46.8Q19.4 -43 19.8 -40Z";
/** A grey ring around the back of a bald head. */
const BALD = "M-16.4 -52.6C-18.8 -48 -19.2 -41.6 -17 -36C-15.8 -33.6 -13.8 -32.6 -12.6 -33.4C-13.8 -37 -14.2 -42.2 -13.6 -46.6C-13.2 -49.4 -14.2 -51.6 -16.4 -52.6Z";
/** Buzz cut: a close cap with a clean hairline. */
const BUZZ = "M20.4 -47C21.4 -58.4 13 -66.4 1.4 -66.4C-10.4 -66.4 -20 -58.6 -19.8 -47.6C-17 -45.6 -15 -42 -14.4 -36.6C-12.4 -40.6 -11 -47.4 -9 -51.4C-2 -54.4 8 -54.4 14.6 -52.4C17.4 -51.4 19.2 -49.6 20.4 -47Z";

/** One eye. `outerLeft`: the eye's outer corner is on the left (the far eye). */
/**
 * One cartoon eye: white sclera, a big iris and pupil looking the way the
 * figure faces, a heavy upper lid with a thick lid line. `outerLeft`: the
 * eye's outer corner is on the left (the far eye).
 */
function eye(s: Sheet, cx: number, cy: number, rx: number, ry: number, iris: number, style: Eyes, skin: number, outerLeft: boolean): void {
  if (style === "smiley") {
    // closed happy arcs ^ ^
    s.line([{ x: cx - rx - 0.4, y: cy + 1.4 }, { x: cx - rx * 0.4, y: cy - 1.4 }, { x: cx + rx * 0.4, y: cy - 1.4 }, { x: cx + rx + 0.4, y: cy + 1.4 }], 1.8);
    return;
  }
  if (style === "bean") {
    // simple dot eyes with one glint
    s.detail(ellipse(cx + rx * 0.1, cy + 0.6, rx * 0.62, ry * 0.7), EYE);
    s.detail(circle(cx - rx * 0.1, cy - ry * 0.14, rx * 0.24), WHITE);
    return;
  }
  const o = outerLeft ? -1 : 1;
  const ball = ellipse(cx, cy, rx, ry, 0, 30);
  s.detail(ball, 0xfdfbf8);
  // iris and pupil look toward the facing side
  const px = cx + rx * 0.3;
  const py = cy + ry * 0.12;
  const pr = rx * (style === "wide" ? 0.72 : 0.66);
  s.detail(clip(circle(px, py, pr), ball), shade(iris, 0.8));
  s.detail(clip(circle(px, py, pr * 0.62), ball), EYE);
  s.detail(circle(px - pr * 0.36, py - pr * 0.42, pr * 0.3), WHITE);
  s.detail(circle(px + pr * 0.4, py + pr * 0.36, pr * 0.14), WHITE, 0.8);
  // the lower rim only, in a skin tone: a full dark ring reads as glasses at game size
  s.line(ball.slice(2, 14), 0.7, shade(skin, 0.6));
  // heavy upper lid: covers the top of the eye, slanted toward the nose for "sharp"
  const [fo, fi] = style === "wide" ? [0.1, 0.1] : style === "sleepy" ? [0.5, 0.5] : style === "sharp" ? [0.24, 0.5] : [0.28, 0.3];
  const xo = cx + o * (rx + 1);
  const xi = cx - o * (rx + 1);
  const yo = cy - ry + 2 * ry * fo;
  const yi = cy - ry + 2 * ry * fi;
  const top = cy - ry - 3;
  s.detail(clip(ellipse(cx, cy, rx + 0.9, ry + 0.9), path(`M${xi} ${yi}L${xo} ${yo}L${xo} ${top}L${xi} ${top}Z`)), shade(skin, 0.9));
  s.line([{ x: xi, y: yi + 0.2 }, { x: (xi + xo) / 2, y: (yi + yo) / 2 - 0.5 }, { x: xo + o * 0.4, y: yo - 0.2 }], 1.8);
}

/** The far-side ear: a big C with a little inner fold, sitting on the side hair. */
function ear(s: Sheet, skin: number): void {
  s.group();
  s.part(ellipse(-7.6, -38.8, 3.4, 4.6, -0.15), skin, 0.25);
  s.line([{ x: -6.4, y: -41.6 }, { x: -8.4, y: -41 }, { x: -8.8, y: -38.6 }, { x: -7.6, y: -36.6 }], 0.9, shade(skin, 0.66));
}

/** Hair that leaves the far ear showing. */
const EAR_OUT: ReadonlySet<Hair> = new Set(["short", "sidepart", "spiky", "buzz", "bald", "cap", "peci", "caping", "noni", "bun", "ponytail", "twintails"]);

function brows(s: Sheet, look: Look): void {
  const kind = look.brows ?? "soft";
  if (kind === "none") return;
  const lum = ((look.hair >> 16) & 0xff) + ((look.hair >> 8) & 0xff) + (look.hair & 0xff);
  const c = look.hairStyle === "hijab" ? 0x4a3028 : shade(look.hair, lum > 560 ? 0.78 : 0.62);
  for (const [cx, y, h, far] of [[3.4, -47.4, 3.2, true], [13.6, -48.2, 3.9, false]] as const) {
    const inner = far ? 1 : -1; // direction toward the nose
    if (kind === "soft") s.line([{ x: cx - h, y: y + 0.6 }, { x: cx, y: y - 0.5 }, { x: cx + h, y: y + 0.3 }], 1.5, c);
    else if (kind === "raised") s.line([{ x: cx - h, y: y - 0.4 }, { x: cx, y: y - 2.2 }, { x: cx + h, y: y - 0.8 }], 1.5, c);
    else if (kind === "thick") s.line([{ x: cx - h, y: y + 0.4 }, { x: cx, y: y - 0.4 }, { x: cx + h, y: y }], 2.4, c);
    else s.line([{ x: cx - inner * h, y: y - 1 }, { x: cx + inner * h, y: y + 1 }], 2.1, c);
  }
}

function face(s: Sheet, look: Look, role: Role): void {
  const ey = -40;
  const style: Eyes = look.eyes ?? "sparkle";
  const marks = look.marks ?? [];
  const skin = look.skin;
  const eyes = look.tired && style !== "smiley" && style !== "bean" ? "sleepy" : style;
  eye(s, 3.4, ey - 0.8, 3.4, 4, look.iris, eyes, skin, true);
  eye(s, 13.4, ey - 1, 4.2, 4.6, look.iris, eyes, skin, false);
  if (look.tired) {
    // overtime: bags under the eyes
    s.line([{ x: 1, y: -35.8 }, { x: 5.6, y: -35.6 }], 0.6, 0xb98a9a);
    s.line([{ x: 10.6, y: -35.4 }, { x: 16.4, y: -35.2 }], 0.6, 0xb98a9a);
  }
  if (look.lashes && role === "guest" && style !== "bean" && style !== "smiley") {
    s.line([{ x: 17.6, y: -42.6 }, { x: 19.4, y: -44.2 }], 1);
    s.line([{ x: 17.6, y: -41.4 }, { x: 19.6, y: -42 }], 0.9);
    s.line([{ x: -0.2, y: -42.2 }, { x: -1.6, y: -43.6 }], 0.9);
  }
  // small nose just below the eyes, soft blush (kids glow pinker)
  s.line([{ x: 10.2, y: -36.8 }, { x: 11.2, y: -35.6 }, { x: 10, y: -35 }], 0.85, shade(skin, 0.62));
  const blush = look.build === "kid" ? 0.6 : 0.32;
  s.detail(ellipse(0.2, -34.6, 3, 1.5), BLUSH, blush);
  s.detail(ellipse(17.4, -34.8, 2.6, 1.5), BLUSH, blush);
  const fine = shade(skin, 0.74);
  for (const m of marks) {
    if (m === "freckles") {
      for (const [x, y] of [[14.4, -35.8], [16.4, -36.4], [15.6, -34.6], [0.6, -36], [-1.2, -35.2]] as const) s.detail(circle(x, y, 0.45), 0xb8735a, 0.75);
    } else if (m === "wrinkles") {
      s.line([{ x: 18.6, y: -42 }, { x: 19.8, y: -41.2 }], 0.6, fine);
      s.line([{ x: 18.4, y: -40.2 }, { x: 19.6, y: -39.8 }], 0.6, fine);
      s.line([{ x: 6.4, y: -35 }, { x: 5.8, y: -33 }], 0.6, fine);
      s.line([{ x: 13.4, y: -35 }, { x: 14, y: -33 }], 0.6, fine);
    } else if (m === "bandaid") {
      s.detail(capsule(-2.4, -37, 2.2, -35.2, 1.25, 1.25), 0xf3cf9a);
      s.detail(circle(-0.6, -36.4, 0.3), 0xc99a62);
      s.detail(circle(0.6, -35.9, 0.3), 0xc99a62);
    } else if (m === "mole") {
      s.detail(circle(13.6, -31.4, 0.45), 0x5a3a30);
    } else if (m === "beard") {
      s.detail(path("M-6 -31.4C-2 -33 3 -31.6 6 -31.8C9 -32 12 -33.6 16 -35.6C15.4 -32.6 12.6 -29.8 8 -28.8C3 -27.8 -2.6 -28.4 -6 -31.4Z"), look.hair);
    } else if (m === "stubble") {
      for (const [x, y] of [[-2, -31.4], [0.6, -30.6], [3.2, -30], [5.8, -29.8], [12.2, -30.8], [14.4, -32.2], [1.6, -32.2], [13.4, -33.4]] as const) s.detail(circle(x, y, 0.42), shade(skin, 0.62), 0.6);
    }
  }
  // mouth
  const smile: Mouth = role === "guest" ? look.smile : "smile";
  const lip = 0x8a2a3a;
  if (smile === "open") {
    s.detail(path("M7.6 -33.6Q9.6 -33.2 11.6 -33.6Q11.2 -30.4 9.6 -30.4Q8 -30.4 7.6 -33.6Z", 6), lip);
    s.detail(ellipse(9.7, -31.2, 1.2, 0.6), 0xff8f9e);
  } else if (smile === "grin") {
    const m = path("M6.8 -34Q9.6 -33 12.4 -34Q12 -29.8 9.6 -29.8Q7.2 -29.8 6.8 -34Z", 6);
    s.detail(m, lip);
    s.detail(clip(path("M6 -34.4H13V-32.6H6Z"), m), WHITE);
    s.detail(clip(ellipse(9.6, -30.2, 1.8, 0.9), m), 0xff8f9e);
  } else if (smile === "o") {
    s.detail(ellipse(9.6, -32.2, 1.1, 1.35), lip);
  } else if (smile === "smirk") {
    s.line([{ x: 7.8, y: -32.8 }, { x: 9.8, y: -32.6 }, { x: 11.6, y: -34 }], 0.95);
  } else if (smile === "tongue") {
    s.line([{ x: 7.8, y: -33.2 }, { x: 9.6, y: -32.2 }, { x: 11.2, y: -33.2 }], 0.95);
    s.detail(path("M9.2 -32.6Q10.6 -32.4 11.2 -33Q11.6 -31 10.4 -30.8Q9.4 -30.8 9.2 -32.6Z", 5), 0xff7f90);
  } else if (smile === "cat") {
    s.line([{ x: 7.4, y: -33.4 }, { x: 8.4, y: -32.4 }, { x: 9.4, y: -33.2 }, { x: 10.4, y: -32.4 }, { x: 11.4, y: -33.4 }], 0.9);
  } else {
    s.line([{ x: 7.8, y: -33.2 }, { x: 9.6, y: -32.2 }, { x: 11.2, y: -33.2 }], 0.95);
  }
  if (marks.includes("kumis")) {
    // a proper Indonesian kumis: two plump drooping halves
    const c = look.hairStyle === "bald" ? look.hair : shade(look.hair, 0.9);
    s.detail(path("M9.6 -35.8C7.6 -36.6 5 -36.2 4.4 -33.2C6.4 -34.6 8.2 -34.4 9.6 -34.2Z", 6), c);
    s.detail(path("M9.6 -35.8C11.6 -36.6 14.2 -36.2 14.8 -33.2C12.8 -34.6 11 -34.4 9.6 -34.2Z", 6), c);
  }
  if (role === "guest" && look.glasses) {
    for (const [cx, r] of [[3.4, 4.8], [13.4, 5.6]] as const) {
      const ring = circle(cx, -41, r);
      s.line([...ring, ring[0] as Pt], 0.85);
      s.detail(path(`M${cx - r * 0.5} ${-41 - r * 0.6}L${cx - r * 0.1} ${-41 - r * 0.7}L${cx - r * 0.6} ${-41 + r * 0.1}Z`), WHITE, 0.5);
    }
    s.line([{ x: 8.2, y: -41.6 }, { x: 7.8, y: -41.6 }], 0.9);
  }
}

/** What the front hand holds. (hx, hy) is the hand centre. */
/** `ground` is the ground line in the same frame as (hx, hy). */
function prop(s: Sheet, kind: Prop, hx: number, hy: number, look: Look, ground = 0): void {
  switch (kind) {
    case "phone":
      s.part(path(`M${hx - 1.2} ${hy - 7.4}H${hx + 2.6}Q${hx + 3.6} ${hy - 7.4} ${hx + 3.6} ${hy - 6.4}V${hy - 1}Q${hx + 3.6} ${hy} ${hx + 2.6} ${hy}H${hx - 1.2}Q${hx - 2.2} ${hy} ${hx - 2.2} ${hy - 1}V${hy - 6.4}Q${hx - 2.2} ${hy - 7.4} ${hx - 1.2} ${hy - 7.4}Z`, 4), 0x3a3550, 0);
      s.detail(path(`M${hx - 1.3} ${hy - 6.6}H${hx + 2.7}V${hy - 1.6}H${hx - 1.3}Z`), 0x8fdcff);
      s.detail(path(`M${hx - 1.3} ${hy - 6.6}H${hx + 0.4}L${hx - 1.3} ${hy - 4.4}Z`), WHITE, 0.6);
      break;
    case "icecream":
      // cone tip in the fist, scoop and cherry well above it
      s.part(path(`M${hx - 2.4} ${hy - 6.6}H${hx + 2.4}L${hx + 0.4} ${hy - 0.6}Q${hx} ${hy} ${hx - 0.4} ${hy - 0.6}Z`, 4), 0xe0a95a, 0.15);
      s.line([{ x: hx - 1.4, y: hy - 4.6 }, { x: hx + 1.2, y: hy - 2.6 }], 0.4, 0xb9823e);
      s.part(circle(hx, hy - 8.4, 3), 0xff9ec7, 0.22);
      s.part(circle(hx + 0.6, hy - 11.6, 1.1), 0xe8524a, 0);
      break;
    case "fan":
      s.part(path(`M${hx} ${hy}L${hx - 2} ${hy - 8}Q${hx + 3.6} ${hy - 11} ${hx + 8} ${hy - 6.4}Z`, 8), 0xe8524a, 0.15);
      for (const t of [0.3, 0.55, 0.8]) s.line([{ x: hx, y: hy }, { x: hx - 2 + 10 * t, y: hy - 8 - 3 * Math.sin(t * Math.PI) + 1.6 * t }], 0.45, 0xffd98a);
      break;
    case "camera":
      s.line([{ x: 2.6, y: -29.4 }, { x: hx - 1.6, y: hy - 3 }], 0.7, 0x3d3545);
      s.part(path(`M${hx - 2.6} ${hy - 5.4}H${hx + 4.4}Q${hx + 5.2} ${hy - 5.4} ${hx + 5.2} ${hy - 4.6}V${hy - 0.8}Q${hx + 5.2} ${hy} ${hx + 4.4} ${hy}H${hx - 2.6}Q${hx - 3.4} ${hy} ${hx - 3.4} ${hy - 0.8}V${hy - 4.6}Q${hx - 3.4} ${hy - 5.4} ${hx - 2.6} ${hy - 5.4}Z`, 4), 0x3d3d4d, 0.15);
      s.detail(circle(hx + 1.6, hy - 2.7, 1.7), 0x9ab0c8);
      s.detail(circle(hx + 1.6, hy - 2.7, 1), 0x2f4f7a);
      s.detail(circle(hx + 1.2, hy - 3.1, 0.4), WHITE);
      break;
    case "drink": {
      // es teh in a tied plastic bag with a straw — the Indonesian takeaway
      const bag = path(`M${hx - 2.4} ${hy + 0.6}L${hx + 2.4} ${hy + 0.6}C${hx + 3.6} ${hy + 4} ${hx + 3.6} ${hy + 7.6} ${hx} ${hy + 7.8}C${hx - 3.6} ${hy + 7.6} ${hx - 3.6} ${hy + 4} ${hx - 2.4} ${hy + 0.6}Z`);
      s.line([{ x: hx + 0.6, y: hy + 2 }, { x: hx + 2.8, y: hy - 4.4 }], 0.8, 0xff6f8f);
      s.part(bag, 0xe8963a, 0.2);
      s.detail(clip(path(`M${hx - 4} ${hy}H${hx + 4}V${hy + 2.6}H${hx - 4}Z`), bag), 0xf6e6c8, 0.8);
      s.detail(path(`M${hx - 1.8} ${hy + 3}Q${hx - 2.2} ${hy + 5} ${hx - 1} ${hy + 6.6}L${hx - 0.6} ${hy + 6.2}Q${hx - 1.4} ${hy + 5} ${hx - 1.2} ${hy + 3}Z`), WHITE, 0.6);
      break;
    }
    case "cane":
      s.part(capsule(hx + 0.6, hy - 1.4, hx + 3.2, ground, 0.95, 0.85), 0x8a5a36, 0);
      s.part(capsule(hx + 0.6, hy - 1.4, hx - 1.8, hy - 2.4, 0.95, 0.95), 0x8a5a36, 0);
      break;
    case "bag": {
      const c = look.backpack ?? 0xc97a4a;
      s.line([{ x: hx - 1.8, y: hy + 2 }, { x: hx - 1, y: hy - 0.6 }, { x: hx + 1, y: hy - 0.6 }, { x: hx + 1.8, y: hy + 2 }], 0.8, shade(c, 0.7));
      s.part(path(`M${hx - 3.2} ${hy + 1.6}H${hx + 3.2}L${hx + 3.8} ${hy + 6.6}Q${hx + 3.8} ${hy + 7.6} ${hx + 2.8} ${hy + 7.6}H${hx - 2.8}Q${hx - 3.8} ${hy + 7.6} ${hx - 3.8} ${hy + 6.6}Z`, 4), c, 0.2);
      s.detail(circle(hx, hy + 3.6, 0.6), 0xf2c25a);
      break;
    }
  }
}

/** Props held up in front of the chest bend the front arm. */
const BENT: ReadonlySet<Prop> = new Set(["phone", "icecream", "fan", "camera"]);

// ----------------------------------------------------------------- figure

/** Ops for one figure, in figure units (origin = ground under the feet). */
export function figureOps(look: Look, role: Role, pose: Pose): Op[] {
  // heavy uniform outline, solid inner lines
  const s = new Sheet(2.4, 1);
  const sit = pose === "sit";
  const ride = pose === "ride" || pose === "rideBack";
  const back = pose === "rideBack";
  const step = pose === "walk1" ? 1 : pose === "walk0" ? -1 : 0;
  const style = look.hairStyle;
  const skin = look.skin;
  const shirt = role === "chef" ? 0xfdfbf6 : role === "waiter" ? 0x8a4a2a : look.shirt;
  const pants = role === "chef" ? 0x3d4150 : role === "waiter" ? 0x2f2a36 : look.bottom;
  const shoes = role === "guest" || role === "farmer" ? look.shoes : 0x3d3545;
  const hairC = look.hair;
  const sleeve = look.longSleeves || ride || role === "chef" ? shirt : skin;
  const skirt = role === "guest" && look.skirt && !sit && !ride;
  const held = !ride && !back ? look.prop : undefined;
  const bent = held !== undefined && BENT.has(held);

  // ---- body type: every point goes through one of these
  const B = BUILDS[look.build ?? "average"];
  const [hx, hy] = HEAD_SHAPES[look.head ?? "round"];
  const lean = back ? 0 : B.lean;
  const by = (y: number): number => bodyY(B, y);
  const neck = { x: NECK.x * B.bw, y: by(NECK.y) };
  const bodyXf = (p: Pt): Pt => ({ x: p.x * B.bw, y: by(p.y) });
  const headXf = (p: Pt): Pt => ({ x: neck.x + lean * 1.8 + (p.x - NECK.x) * B.hs * hx, y: neck.y + lean * 1.2 + (p.y - NECK.y) * B.hs * hy });
  /** Limbs keep their thickness and move with the shoulder or hip at x0. */
  const limbXf = (x0: number) => (p: Pt): Pt => ({ x: p.x + x0 * (B.bw - 1), y: by(p.y) });
  /** Shoes and hands keep their shape: moved to where (x0, y0) lands, never stretched. */
  const rigidXf = (x0: number, y0: number) => (p: Pt): Pt => ({ x: p.x + x0 * (B.bw - 1), y: by(y0) + (p.y - y0) });
  if (pose === "back0" || pose === "back1") return backFigure(s, look, role, pose === "back1" ? 1 : -1, { bodyXf, headXf, limbXf, rigidXf });

  // ---- behind everything: backpack, long hair, ponytail, twin tails
  s.group();
  s.xf = bodyXf;
  if (look.backpack !== null && role === "guest" && !ride && held !== "bag") s.part(path("M-10 -30C-16 -30 -18.4 -27 -18.4 -22.6L-18 -15C-17.8 -12.4 -16 -11.4 -13.4 -11.4L-10 -12Z"), look.backpack, 0.25);
  s.xf = headXf;
  if (style === "long" && !back) s.part(path("M-20.5 -50C-23 -38 -21.5 -27 -16 -21.5C-11 -19 -5 -20.5 -3 -25L-4 -50Z"), hairC, 0.25);
  if (style === "bob" && !back) s.part(path(BOB_BACK), hairC, 0.25);
  if (style === "ponytail" && !back) {
    s.part(path("M-16 -55C-24 -55 -27 -46 -25.5 -39C-24.5 -34 -21.5 -30 -18.5 -28.5C-19.5 -33 -18.8 -38 -17 -42C-15.5 -46 -14.5 -50 -16 -55Z"), hairC, 0.25);
    s.part(ellipse(-17.6, -53.6, 2.2, 1.8, 0.4), look.clip ?? 0xe8524a, 0.15);
  }
  if (style === "twintails" && !back) {
    s.part(path(TAIL_L), hairC, 0.25);
    s.part(path(TAIL_R), hairC, 0.25);
    s.part(circle(-17, -54.6, 2.3), look.clip ?? 0xff6f9e, 0.15);
  }

  // ---- legs and shoes
  if (sit || ride) {
    s.group();
    s.xf = limbXf(9);
    const shinEnd = ride ? 4 : -2;
    s.part(capsule(9, -12, ride ? 10.5 : 9.6, shinEnd, 3.2, 2.8), look.shorts ? shade(skin, 0.94) : shade(pants, 0.92), 0);
    s.xf = rigidXf(9, shinEnd);
    s.part(path(`M${ride ? 7 : 6.2} ${shinEnd - 2.6}C${ride ? 11 : 10} ${shinEnd - 4.2} ${ride ? 16 : 15} ${shinEnd - 3} ${ride ? 16 : 15} ${shinEnd + 0.4}C${ride ? 16 : 15} ${shinEnd + 2.2} ${ride ? 13 : 12} ${shinEnd + 2.6} ${ride ? 9.5 : 8.6} ${shinEnd + 2.4}C${ride ? 7 : 6} ${shinEnd + 2.2} ${ride ? 6 : 5.2} ${shinEnd} ${ride ? 7 : 6.2} ${shinEnd - 2.6}Z`), shoes, 0.25);
    s.group();
    s.xf = bodyXf;
    s.part(capsule(-4, -12, 9.5, -12.5, 4.4, 3.6), pants, 0.22);
  } else if (!back) {
    const leg = (x: number, lift: number, color: number) => {
      s.group();
      s.xf = limbXf(x);
      const fx = x + (x < 0 ? -1 : 1) * step * 2.2;
      if (look.shorts) {
        s.part(capsule(x, -13, fx, -4.5 - lift, 2.7, 2.4), color === pants ? skin : shade(skin, 0.9), 0);
        s.part(capsule(x, -13.4, x + (fx - x) * 0.35, -9.4 - lift * 0.35, 3.6, 3.4), color, 0);
      } else {
        s.part(capsule(x, -13, fx, -4.5 - lift, 3.8, 3.4), color, 0);
      }
      s.xf = rigidXf(x, -lift);
      s.part(path(`M${fx - 3.6} ${-3.2 - lift}C${fx - 3.6} ${-6.4 - lift} ${fx + 3} ${-6.8 - lift} ${fx + 5.4} ${-4 - lift}C${fx + 6.6} ${-2.4 - lift} ${fx + 5.6} ${-0.2 - lift} ${fx + 2.8} ${-0.2 - lift}L${fx - 2} ${-0.2 - lift}C${fx - 3.4} ${-0.2 - lift} ${fx - 3.6} ${-1.4 - lift} ${fx - 3.6} ${-3.2 - lift}Z`), color === pants ? shoes : shade(shoes, 0.9), 0.25);
      s.detail(ellipse(fx + 2.4, -4.6 - lift, 1.6, 0.6, 0.3), WHITE, 0.35);
    };
    leg(-5, step > 0 ? 2.4 : 0, shade(pants, 0.86));
    leg(4.6, step < 0 ? 2.4 : 0, pants);
  }

  const sw = sit || ride ? 0 : step * 1.8;

  // ---- torso, skirt, clothes details
  s.group();
  s.xf = bodyXf;
  const torso = path(TORSO);
  s.part(torso, shirt, 0.24);
  // neck shadow under the chin
  if (!back) s.detail(clip(ellipse(3, -30.5, 9, 3.6), torso), shade(shirt, 0.78));
  if (role === "chef") {
    for (const y of [-25, -20.5, -16]) {
      s.detail(circle(-1.5, y, 1.1), 0xd5d9e0);
      s.detail(circle(4.5, y, 1.1), 0xd5d9e0);
    }
    s.detail(path("M-2 -29.6Q3 -27.4 8 -29.8L7.4 -27.6Q3 -25.8 -1.4 -27.6Z", 6), 0xe8524a);
    s.detail(ellipse(6.4, -26.6, 2, 1.8), 0xc93f3a);
  } else if (role === "waiter") {
    for (const [x, y] of [[-4, -25], [3, -25], [-0.5, -20.5], [6.5, -20.5], [-5, -16]] as const) {
      s.detail(ellipse(x, y, 1.6, 1.6), 0xf2c25a);
      s.detail(circle(x, y, 0.5), 0x8a4a2a);
    }
    s.detail(clip(path("M-10 -19H11V-9H-10Z"), torso), 0x34303c);
    s.detail(path("M0.5 -30.6L3 -27.2L5.5 -30.6Z", 4), 0xfdf6ea);
  } else if (!back) {
    if (look.pattern === "stripes") {
      for (let y = -27; y < -11; y += 4) s.detail(clip(path(`M-12 ${y}H12V${y + 1.7}H-12Z`), torso), shade(shirt, 0.78));
    } else if (look.pattern === "batik") {
      for (const [x, y] of [[-4, -24.5], [3.5, -24.5], [-0.5, -18.5], [6.5, -18.5], [-6, -16]] as const) {
        const c = shade(shirt, 0.66);
        s.detail(ellipse(x - 1.3, y, 1.2, 0.75), c);
        s.detail(ellipse(x + 1.3, y, 1.2, 0.75), c);
        s.detail(ellipse(x, y - 1.3, 0.75, 1.2), c);
        s.detail(ellipse(x, y + 1.3, 0.75, 1.2), c);
        s.detail(circle(x, y, 0.55), 0xfdf6ea, 0.9);
      }
    }
    if (look.apron !== undefined) {
      s.detail(clip(path("M-6.5 -24.5H10.6V-9H-6.5Z"), torso), look.apron);
      s.detail(clip(path("M-6.5 -12.4H10.6V-10.8H-6.5Z"), torso), 0xd9a441);
      s.detail(path("M-0.5 -20.5H5V-16.6Q2.3 -15.6 -0.5 -16.6Z", 4), shade(look.apron, 0.9));
    }
    if (look.tie !== undefined) s.detail(path("M2.6 -30.2H5.6L5.1 -28.4L6.6 -18.8L4.2 -16.4L1.9 -19L3.1 -28.4Z", 4), look.tie);
    if (ride || look.band) {
      s.detail(clip(path("M-12 -19H12V-17H-12Z"), torso), 0xfdf6ea, 0.9);
      s.line([{ x: 5, y: -28.5 }, { x: 5.6, y: -12 }], 0.9, shade(shirt, 0.7));
    }
    if (look.backpack !== null && role === "guest" && !ride && held !== "bag") s.line([{ x: -4, y: -30 }, { x: -3.2, y: -17 }], 1.8, shade(look.backpack, 0.8));
    if (!skirt && !sit && !ride) s.detail(clip(path("M-12 -13H12V-11H-12Z"), torso), shade(pants, 0.72));
  }
  if (skirt) {
    s.group();
    const sk = look.skirtColor ?? (look.bottom === 0x3d3d4d ? SKIRTS[0] : at(SKIRTS, look.shirt));
    s.part(path("M-8.6 -16H9.4C11.4 -12 12.6 -9 12.6 -7.6C7 -5.6 -6 -5.6 -11.6 -7.6C-11.6 -9 -10.6 -12 -8.6 -16Z"), sk, 0.24);
    s.detail(path("M-11 -8.4C-5.5 -6.6 6.5 -6.6 12 -8.4L12.2 -7.6C6.6 -5.8 -5.8 -5.8 -11.2 -7.6Z", 6), shade(sk, 1.3));
  }
  if (style === "hijab" && role === "guest" && !back) {
    s.group();
    s.part(path("M-11.5 -33C-12.8 -28.5 -11.4 -22.5 -6.8 -20.2C-1.6 -18.2 5.2 -18.4 9.8 -20.8C13 -22.6 14 -27.4 12.8 -31.5Z"), look.hijab, 0.22);
    s.line([{ x: -6, y: -27 }, { x: -1.6, y: -21.6 }], 0.7, shade(look.hijab, 0.72));
    s.line([{ x: 4, y: -26.4 }, { x: 6.4, y: -21.2 }], 0.7, shade(look.hijab, 0.72));
  }

  // ---- far arm: hangs down the left side, in front of the torso edge
  s.group();
  s.xf = limbXf(-9.4);
  if (back) {
    s.part(capsule(-7, -27, -10, -18, 3, 2.6), shade(shirt, 0.9), 0);
  } else if (ride) {
    s.part(capsule(3, -27, 18.5, -24.5, 3, 2.5), shade(sleeve, 0.88), 0);
    s.part(circle(19.5, -24.5, 3), shade(skin, 0.9), 0);
  } else if (sit) {
    s.part(capsule(-8, -27.6, 7, -20.4, 3, 2.6), shade(sleeve, 0.88), 0);
    s.part(circle(8, -20, 3), shade(skin, 0.9), 0);
  } else {
    s.part(capsule(-9.6, -28.4, -11.6 + sw, -16.6, 3.1, 2.8), shade(sleeve, 0.9), 0);
    if (!look.longSleeves && role === "guest") s.part(capsule(-9.6, -28.4, -10.6 + sw * 0.4, -23.8, 3.8, 3.5), shade(shirt, 0.9), 0);
    s.xf = rigidXf(-9.4, -14.6);
    s.part(circle(-11.8 + sw, -14.6, 3.2), shade(skin, 0.92), 0);
  }

  // ---- near arm (and whatever the hand holds)
  s.group();
  s.xf = limbXf(10.6);
  if (back) {
    s.part(capsule(7, -27, 10, -18, 3, 2.6), shirt, 0);
  } else if (ride) {
    s.part(capsule(4.5, -26.5, 20, -21.5, 3.2, 2.7), sleeve, 0.2);
    s.part(circle(21.2, -21.5, 3.2), skin, 0.2);
  } else if (sit) {
    s.part(capsule(10, -27.6, 14.4, -20.6, 3.2, 2.8), sleeve, 0.2);
    if (held) prop(s, held, 15, -20.2, look);
    s.part(circle(15, -20.2, 3.2), skin, 0.2);
  } else if (bent && held) {
    // forearm raised out to the side so the prop clears the big chin
    s.part(capsule(10.6, -28.4, 14.8, -18.2, 3.1, 2.8), sleeve, 0.2);
    s.part(capsule(14.8, -18.2, 16, -21, 2.8, 2.6), sleeve, 0.2);
    s.xf = rigidXf(10.6, -21);
    prop(s, held, 16, -21, look);
    s.part(circle(16, -21, 3), skin, 0.2);
  } else {
    s.part(capsule(10.6, -28.4, 12.6 - sw, -16.6, 3.1, 2.8), sleeve, 0.2);
    if (!look.longSleeves && role === "guest") s.part(capsule(10.6, -28.4, 11.6 - sw * 0.4, -23.8, 3.8, 3.5), shirt, 0.2);
    s.xf = rigidXf(10.6, -14.6);
    // the hand frame keeps authored size, so the ground sits at by(-14.6) + 14.6 below it
    if (held) prop(s, held, 12.8 - sw, -14.6, look, -14.6 - by(-14.6));
    s.part(circle(12.8 - sw, -14.6, 3.2), skin, 0.2);
  }

  // ---- head (and the hijab hood over it)
  s.group();
  s.xf = headXf;
  if (back) {
    s.part(path(HEAD), skin, 0);
  } else if (style === "hijab" && role === "guest") {
    s.part(path("M1.6 -65.6C14 -65.6 22 -57 22 -46C22 -36 18 -29.6 11 -27.4C4 -25.8 -3.6 -26.4 -9.4 -29.2C-16 -32.6 -19.6 -39 -19.6 -46.4C-19.6 -57.4 -11 -65.6 1.6 -65.6Z"), look.hijab, 0.22);
    s.detail(path("M7.4 -57.8C16 -57.8 20.8 -50.4 20.8 -42.4C20.8 -34.4 16.2 -28.6 8.6 -28.6C0.8 -28.6 -5.8 -34.4 -5.8 -42.4C-5.8 -50.4 -0.6 -57.8 7.4 -57.8Z"), shade(look.hijab, 0.78));
    s.detail(path("M7.6 -56.6C15.4 -56.6 19.8 -49.8 19.8 -42.4C19.8 -35 15.6 -29.6 8.6 -29.6C1.6 -29.6 -4.6 -35 -4.6 -42.4C-4.6 -49.8 0 -56.6 7.6 -56.6Z"), skin);
    s.detail(ellipse(-9, -56, 5, 2.4, -0.6), WHITE, 0.35);
    if (look.clip !== undefined) s.detail(circle(-12.6, -33.6, 1.4), look.clip);
  } else {
    s.part(path(HEAD), skin, 0);
  }
  if (!back) face(s, look, role);

  // ---- hair and headwear
  if (back) {
    s.group();
    const c = style === "helmet" ? look.cap : hairC;
    s.part(path("M1 -67.5C13 -67.5 21.5 -59 21.5 -47.5C21.5 -38.5 17 -31.5 9 -29.2C3 -27.8 -3 -28 -8 -30.4C-15.5 -33.8 -20 -40 -20 -47.5C-20 -59 -11 -67.5 1 -67.5Z"), c, 0.26);
    if (style === "helmet") {
      s.detail(path("M-1.5 -67.2H3.5V-36.5Q1 -35 -1.5 -36.5Z", 4), 0xfdf6ea, 0.95);
      s.detail(ellipse(-8, -60, 6, 2.6, -0.5), WHITE, 0.45);
    }
    if (style === "noni") noniHat(s, look.cap);
  } else if (role === "chef") {
    s.group().part(path(NAPE), hairC, 0.2);
    s.part(path(FRINGE), hairC, 0.18);
    s.group();
    for (const [x, y, r] of [[-7, -71, 7.5], [9, -71, 7.2], [1, -76.5, 8.6]] as const) s.part(circle(x, y, r), 0xffffff, 0.2);
    s.part(path("M-13.5 -58.5C-13.5 -64 -11 -66.5 -6 -66.5H8.5C13.5 -66.5 16 -64 16 -58.5C6 -60.6 -3.5 -60.6 -13.5 -58.5Z"), 0xffffff, 0.15);
    s.line([{ x: -11.5, y: -62.5 }, { x: 14, y: -62.5 }], 1, 0xe2e5ea);
  } else if (style === "hijab") {
    // the hood is the hair: nothing more on top
  } else if (style === "curly") {
    s.group();
    for (const [x, y, r] of [[-12, -52, 8], [-4, -62, 9], [8, -62.5, 8.5], [16, -54, 6.4], [-15, -41, 6.4], [-11, -32.5, 5.2]] as const) s.part(circle(x, y, r), hairC, 0.22);
    s.detail(ellipse(-3, -66, 4, 1.8, -0.3), WHITE, 0.35);
    s.detail(ellipse(8.4, -66.4, 2.6, 1.2, 0.2), WHITE, 0.3);
  } else if (style === "helmet") {
    s.group();
    s.part(path("M-20.5 -44C-21.5 -60 -10.5 -69.5 1.5 -69.5C13.5 -69.5 22.8 -61.5 22.4 -49.5C22.4 -48.6 22.3 -48 22.2 -47.4C11 -50.2 -2 -50.4 -10.5 -47.6L-11 -38C-14.5 -37 -19 -38.8 -20.5 -44Z"), look.cap, 0.24);
    s.detail(path("M-1.5 -69.2H3.5V-50.4H-1.5Z", 4), 0xfdf6ea, 0.95);
    s.detail(ellipse(-9, -61, 6, 2.6, -0.5), WHITE, 0.45);
    s.group();
    s.part(path("M7.6 -50.6C13.6 -51.8 19.6 -51.4 23.2 -49.2C23.6 -47.6 22.8 -46.6 21.6 -46.8C17.2 -48.2 12.4 -48.4 8 -47.8Z"), 0x4a5a80, 0.2);
    s.detail(path("M10 -50.2C14 -50.8 18 -50.6 21 -49.4L20.6 -48.8C17.6 -49.8 14 -50 10.2 -49.6Z", 6), WHITE, 0.45);
    s.line([{ x: -10.5, y: -40 }, { x: -6, y: -31 }, { x: 0, y: -29.4 }], 0.9, 0x3a3348);
  } else if (style === "bald") {
    s.group().part(path(BALD), hairC, 0.2);
    s.detail(ellipse(3, -58.6, 6.4, 2.6, -0.2), WHITE, 0.45);
    s.detail(circle(9.6, -60.4, 1), WHITE, 0.5);
  } else if (style === "buzz") {
    s.group().part(path(BUZZ), hairC, 0.18);
    s.detail(path("M-12 -60.5Q-4 -65 4 -63.4L3.6 -61.6Q-4 -62.8 -11 -59Z", 6), WHITE, 0.3);
  } else {
    const fringe = style === "spiky" ? SPIKY : style === "bob" ? BOB : style === "sidepart" ? SIDEPART : FRINGE;
    s.group().part(path(NAPE), hairC, 0.22);
    if (style === "bun") s.part(circle(-9, -66, 6.8), hairC, 0.24);
    s.part(path(fringe), hairC, 0.2);
    if (style === "bob") s.part(path(BOB_LOCK), hairC, 0.2);
    const strand = shade(hairC, 0.6);
    if (style === "sidepart") {
      s.line([{ x: -6, y: -66.6 }, { x: -4.4, y: -60 }], 0.8, strand);
      s.line([{ x: 3, y: -57.6 }, { x: 9.6, y: -61.4 }], 0.7, strand);
    } else if (style === "bob") {
      s.line([{ x: 1, y: -51 }, { x: 1.4, y: -60 }], 0.8, strand);
      s.line([{ x: 9, y: -50.6 }, { x: 9.2, y: -58 }], 0.8, strand);
    } else if (style === "spiky") {
      s.line([{ x: -3.6, y: -50 }, { x: -2.6, y: -60 }], 0.8, strand);
      s.line([{ x: 6, y: -51 }, { x: 7, y: -61 }], 0.8, strand);
    } else {
      // strand partings
      s.line([{ x: -3.6, y: -50 }, { x: -2.4, y: -59 }], 0.8, strand);
      s.line([{ x: 4, y: -50 }, { x: 4.6, y: -58.5 }], 0.8, strand);
      s.line([{ x: 10.6, y: -50.4 }, { x: 10.8, y: -56.6 }], 0.8, strand);
    }
    // an anime "angel ring" shine
    s.detail(path("M-12 -60.5Q-4 -65 4 -63.4L3.6 -61.6Q-4 -62.8 -11 -59Z", 6), WHITE, 0.42);
    s.detail(path("M7.5 -62.8Q12.5 -62 15.5 -58.8L14.2 -58Q11.6 -60.6 7.2 -61.2Z", 6), WHITE, 0.42);
    if (look.clip !== undefined && (style === "bob" || style === "long" || style === "short" || style === "sidepart" || style === "bun")) {
      // flower hair clip
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        s.detail(circle(15.4 + Math.cos(a) * 1.3, -56.6 + Math.sin(a) * 1.3, 1), look.clip);
      }
      s.detail(circle(15.4, -56.6, 0.7), 0xffe07a);
    }
    if (style === "peci") {
      s.group();
      s.part(path("M-12.5 -61.5L-12 -68.6C-11.9 -70.2 -10.6 -71.4 -9 -71.4H13C14.6 -71.4 15.9 -70.2 16 -68.6L16.5 -61.5C7.5 -64 -3.5 -64 -12.5 -61.5Z"), 0x26242e, 0.2);
      s.line([{ x: -10.8, y: -68.8 }, { x: 14.6, y: -68.8 }], 0.9, 0x4a4656);
    }
    if (style === "cap") {
      s.group();
      s.part(path("M-18.5 -52.5C-18.5 -63.5 -9.5 -70 1.5 -70C12.5 -70 21 -63.5 21 -52.6C8.5 -56 -6 -56 -18.5 -52.5Z"), look.cap, 0.24);
      s.part(path("M13 -54.6C19 -56.4 26 -55.6 29.4 -52.6C28.4 -50.6 24 -50 19 -50.4C16.6 -50.6 14.6 -51.4 13 -52Z"), shade(look.cap, 0.88), 0.15);
      s.detail(circle(1, -70, 1.6), 0xfdf6ea);
      s.detail(ellipse(4.6, -61.4, 3.2, 2.6), 0xfdf6ea, 0.85);
    }
    if (style === "caping") {
      s.group();
      s.part(ellipse(1.5, -57, 27, 6.4), 0xd9b26a, 0.2);
      s.part(path("M-13 -58Q-6 -66 0 -78.5Q1.5 -80.5 3 -78.5Q9 -66 16 -58Z", 8), 0xe8c47c, 0.24);
      for (const x of [-8, -2, 4, 10]) s.line([{ x: x * 0.9 + 1.5, y: -59 }, { x: 1.5 + x * 0.25, y: -74 }], 0.7, 0xc49a52);
      s.line([{ x: -10, y: -59.6 }, { x: 13, y: -59.6 }], 1.4, 0xe8524a);
    }
    if (style === "noni") noniHat(s, look.cap);
  }
  if (!back && (EAR_OUT.has(style) || role === "chef")) ear(s, skin);
  if (!back) brows(s, look);

  const ops = s.ops();
  if (sit) return ops.map((o) => ({ ...o, pts: move(o.pts, 0, -SIT_HIP - by(SEAT)) }));
  return ops;
}

function noniHat(s: Sheet, color: number): void {
  s.group();
  s.part(ellipse(1, -57.5, 24.5, 6), color, 0.2);
  s.part(path("M-11 -58C-11 -66 -5.5 -70.5 1 -70.5C7.5 -70.5 13 -66 13 -58C5 -59.6 -3 -59.6 -11 -58Z"), color, 0.24);
  s.line([{ x: -10.6, y: -60.2 }, { x: 12.6, y: -60.2 }], 2, 0xe8524a);
}

/** The ground shadow under a standing or sitting figure, as wide as its body. */
export function shadowOp(look?: Look): Op {
  const bw = BUILDS[look?.build ?? "average"].bw;
  return { pts: ellipse(1, 0, 15 * Math.max(0.9, bw), 4.2), color: 0x2a1f2a, alpha: 0.22 };
}

// ------------------------------------------------------------ back view

/** Body-type transforms shared by the front and back views. */
interface Xfs {
  readonly bodyXf: (p: Pt) => Pt;
  readonly headXf: (p: Pt) => Pt;
  readonly limbXf: (x0: number) => (p: Pt) => Pt;
  readonly rigidXf: (x0: number, y0: number) => (p: Pt) => Pt;
}

/** Back hair that stops at a wavy nape line, so the neck shows. */
const BACK_SHORT = "M1 -67.5C13 -67.5 21.5 -59 21.5 -47.5C21.5 -41 19.6 -36.6 16.6 -34.4C11 -33 6 -35.4 1 -35.4C-4 -35.4 -9 -33 -14.6 -34.4C-17.8 -36.6 -20 -41 -20 -47.5C-20 -59 -11 -67.5 1 -67.5Z";
/** Back hair down to the jaw (bob, hijab-less long styles). */
const BACK_FULL = "M1 -67.5C13 -67.5 22.4 -59 22.4 -47.5C22.4 -38 21.6 -32 19 -29.6C12 -28 -10 -28 -17 -29.6C-19.6 -32 -20.6 -38 -20.6 -47.5C-20.6 -59 -11 -67.5 1 -67.5Z";
const BACK_BALD = "M-19.2 -43C-18.6 -38.6 -16.2 -35.4 -12 -34C-4 -32.8 6 -32.8 14 -34C18.2 -35.4 20.6 -38.6 21 -43C16 -40 9 -38.8 1 -38.8C-7 -38.8 -14 -40 -19.2 -43Z";
const BACK_SPIKY = ((): string => {
  const pts: string[] = [];
  const n = 15;
  for (let k = 0; k <= n; k++) {
    const a = (Math.PI * (22 + (136 * k) / n)) / 180;
    const r = k % 2 === 1 ? 1.2 : 1;
    pts.push(`${(1 + Math.cos(a) * 21.4 * r).toFixed(2)} ${(-47 - Math.sin(a) * 20.4 * r).toFixed(2)}`);
  }
  return `M21 -45L${pts.join("L")}L-20.5 -48.5C-20 -40 -17 -36 -14.6 -34.4C-9 -33 -4 -35.4 1 -35.4C6 -35.4 11 -33 16.6 -34.4C19.6 -36.6 21.4 -41 21 -45Z`;
})();
const TAIL_R_BACK = "M17.6 -56C25.6 -58 31 -50 30.6 -40.6C30.4 -34 27.4 -28 23 -25.6C24.2 -31 24 -37.6 21.6 -43C20.4 -46 19 -49 17.6 -56Z";

/**
 * The figure walking away from the camera: back of the head, the back of the
 * clothes, both arms at the sides, heels. Unmirrored it heads up-right.
 */
function backFigure(s: Sheet, look: Look, role: Role, step: number, X: Xfs): Op[] {
  const style = look.hairStyle;
  const skin = look.skin;
  const hairC = look.hair;
  const shirt = role === "chef" ? 0xfdfbf6 : role === "waiter" ? 0x8a4a2a : look.shirt;
  const pants = role === "chef" ? 0x3d4150 : role === "waiter" ? 0x2f2a36 : look.bottom;
  const shoes = role === "guest" || role === "farmer" ? look.shoes : 0x3d3545;
  const sleeve = look.longSleeves || role === "chef" ? shirt : skin;
  const skirt = role === "guest" && look.skirt;
  const held = look.prop;
  const bent = held !== undefined && BENT.has(held);
  const sw = step * 1.4;

  // ---- legs: one heel lifts as they step away
  const leg = (x: number, lift: number, color: number) => {
    s.group();
    s.xf = X.limbXf(x);
    if (look.shorts) {
      s.part(capsule(x, -13, x, -4.5 - lift, 2.7, 2.4), color === pants ? skin : shade(skin, 0.9), 0);
      s.part(capsule(x, -13.4, x, -9.4 - lift * 0.35, 3.6, 3.4), color, 0);
    } else {
      s.part(capsule(x, -13, x, -4.5 - lift, 3.8, 3.4), color, 0);
    }
    s.xf = X.rigidXf(x, -lift);
    const y = -lift;
    s.part(path(`M${x - 3.4} ${y - 2.8}C${x - 3.4} ${y - 6.2} ${x + 3.4} ${y - 6.2} ${x + 3.4} ${y - 2.8}C${x + 3.4} ${y - 0.9} ${x + 2.4} ${y - 0.2} ${x} ${y - 0.2}C${x - 2.4} ${y - 0.2} ${x - 3.4} ${y - 0.9} ${x - 3.4} ${y - 2.8}Z`), color === pants ? shoes : shade(shoes, 0.9), 0.25);
    if (lift > 0) s.detail(ellipse(x, y - 1.4, 2.4, 1), shade(shoes, 0.6));
  };
  leg(-4.6, step < 0 ? 2.4 : 0, pants);
  leg(5, step > 0 ? 2.4 : 0, shade(pants, 0.9));

  // ---- back of the shirt
  s.group();
  s.xf = X.bodyXf;
  const torso = path(TORSO);
  s.part(torso, shirt, 0.24);
  if (role === "waiter") s.detail(clip(path("M-12 -31H14V-9H-12Z"), torso), 0x34303c);
  else if (look.pattern === "stripes") {
    for (let y = -27; y < -11; y += 4) s.detail(clip(path(`M-12 ${y}H14V${y + 1.7}H-12Z`), torso), shade(shirt, 0.78));
  } else if (look.pattern === "batik") {
    for (const [x, y] of [[-5, -25], [3, -25], [9.5, -21], [-1, -18.5], [6, -15.5], [-7, -15.5]] as const) {
      const c = shade(shirt, 0.66);
      s.detail(ellipse(x - 1.3, y, 1.2, 0.75), c);
      s.detail(ellipse(x + 1.3, y, 1.2, 0.75), c);
      s.detail(ellipse(x, y - 1.3, 0.75, 1.2), c);
      s.detail(ellipse(x, y + 1.3, 0.75, 1.2), c);
      s.detail(circle(x, y, 0.55), 0xfdf6ea, 0.9);
    }
  }
  // a little centre seam and shoulder blades
  s.line([{ x: 1, y: -30.4 }, { x: 1, y: -13 }], 0.6, shade(shirt, 0.74));
  if (look.band) s.detail(clip(path("M-12 -19H14V-17H-12Z"), torso), 0xfdf6ea, 0.9);
  if (look.apron !== undefined) {
    // apron strings tied in a bow at the back
    s.detail(clip(path("M-12 -14H14V-12.4H-12Z"), torso), look.apron);
    s.part(ellipse(-1.2, -13.4, 2.2, 1.3, 0.3), look.apron, 0);
    s.part(ellipse(3.2, -13.4, 2.2, 1.3, -0.3), look.apron, 0);
  }
  if (!skirt) s.detail(clip(path("M-12 -13H14V-11H-12Z"), torso), shade(pants, 0.72));
  if (skirt) {
    s.group();
    const sk = look.skirtColor ?? (look.bottom === 0x3d3d4d ? SKIRTS[0] : at(SKIRTS, look.shirt));
    s.part(path("M-8.6 -16H10.4C12.4 -12 13.6 -9 13.6 -7.6C8 -5.6 -6 -5.6 -11.6 -7.6C-11.6 -9 -10.6 -12 -8.6 -16Z"), sk, 0.24);
  }

  // ---- backpack on the back
  if (look.backpack !== null && role === "guest" && held !== "bag") {
    s.group();
    s.part(path("M-6.6 -29.4H8.6Q11 -29.4 11 -27V-16Q11 -13.4 8.6 -13.4H-6.6Q-9 -13.4 -9 -16V-27Q-9 -29.4 -6.6 -29.4Z", 4), look.backpack, 0.25);
    s.detail(path("M-5 -21H7Q8 -21 8 -20V-16.6Q8 -15.6 7 -15.6H-5Q-6 -15.6 -6 -16.6V-20Q-6 -21 -5 -21Z", 4), shade(look.backpack, 0.82));
    s.line([{ x: -3, y: -21 }, { x: 5, y: -21 }], 0.6, shade(look.backpack, 0.6));
  }

  // ---- arms at both sides; the near hand carries hanging props
  s.group();
  s.xf = X.limbXf(-9.4);
  s.part(capsule(-9.6, -28.4, -11.6 - sw, -16.6, 3.1, 2.8), sleeve, 0.2);
  if (!look.longSleeves && role === "guest") s.part(capsule(-9.6, -28.4, -10.6 - sw * 0.4, -23.8, 3.8, 3.5), shirt, 0.2);
  s.xf = X.rigidXf(-9.4, -14.6);
  s.part(circle(-11.8 - sw, -14.6, 3.2), skin, 0.2);
  s.group();
  s.xf = X.limbXf(11.4);
  if (bent) {
    // holding something up in front: only the upper arm shows from behind
    s.part(capsule(11.4, -28.4, 13.4, -20.6, 3.1, 2.9), sleeve, 0.2);
  } else {
    s.part(capsule(11.4, -28.4, 13.4 + sw, -16.6, 3.1, 2.8), sleeve, 0.2);
    if (!look.longSleeves && role === "guest") s.part(capsule(11.4, -28.4, 12.4 + sw * 0.4, -23.8, 3.8, 3.5), shirt, 0.2);
    s.xf = X.rigidXf(11.4, -14.6);
    if (held) prop(s, held, 13.6 + sw, -14.6, look, -14.6 - X.rigidXf(0, -14.6)({ x: 0, y: -14.6 }).y);
    s.part(circle(13.6 + sw, -14.6, 3.2), skin, 0.2);
  }

  // ---- hijab drape over the back
  if (style === "hijab" && role === "guest") {
    s.group();
    s.xf = X.bodyXf;
    s.part(path("M-12.6 -33C-14 -27 -12.4 -19.6 -8 -17.6C-2 -15.8 4.4 -15.8 10 -17.6C14.4 -19.6 16 -27 14.6 -33Z"), look.hijab, 0.22);
    s.line([{ x: -5, y: -27 }, { x: -3.6, y: -19 }], 0.7, shade(look.hijab, 0.72));
    s.line([{ x: 6.4, y: -27 }, { x: 5.4, y: -19 }], 0.7, shade(look.hijab, 0.72));
  }

  // ---- head from behind
  s.group();
  s.xf = X.headXf;
  // behind the head: long tails
  if (style === "twintails") {
    s.part(path(TAIL_L), hairC, 0.25);
    s.part(path(TAIL_R_BACK), hairC, 0.25);
  }
  const ears = EAR_OUT.has(style) || role === "chef";
  if (ears) {
    s.part(ellipse(-18.6, -40.6, 2.6, 4, 0.2), skin, 0.25);
    s.part(ellipse(20.6, -40.6, 2.6, 4, -0.2), skin, 0.25);
  }
  s.group();
  if (style === "hijab" && role === "guest") {
    s.part(path("M1 -67C14 -67 22.4 -58 22.4 -46.5C22.4 -38 19 -32 13 -29C6 -27 -4 -27 -11 -29C-17 -32 -20.4 -38 -20.4 -46.5C-20.4 -58 -12 -67 1 -67Z"), look.hijab, 0.22);
    s.detail(ellipse(-7, -57, 5, 2.4, -0.5), WHITE, 0.3);
    const fold = shade(look.hijab, 0.74);
    s.line([{ x: -10, y: -42 }, { x: -6.4, y: -30.6 }], 0.8, fold);
    s.line([{ x: 12, y: -42 }, { x: 8.6, y: -30.6 }], 0.8, fold);
    s.line([{ x: 1, y: -38 }, { x: 1, y: -28.6 }], 0.7, fold);
    return s.ops();
  }
  s.part(path(HEAD), skin, 0);
  s.group();
  if (style === "bald") {
    s.part(path(BACK_BALD), hairC, 0.2);
    s.detail(ellipse(-3, -58, 6.4, 2.8, -0.2), WHITE, 0.45);
  } else if (style === "curly") {
    for (const [x, y, r] of [[-12, -50, 8], [-3, -60, 9], [9, -60, 8.6], [16, -48, 7], [1, -46, 9], [-12, -38, 6.4], [14, -36, 6.4], [1, -36, 7]] as const) s.part(circle(x, y, r), hairC, 0.22);
  } else {
    const full = style === "long" || style === "bob" || style === "helmet" || style === "noni";
    s.part(path(style === "spiky" ? BACK_SPIKY : full ? BACK_FULL : BACK_SHORT), style === "helmet" ? look.cap : hairC, 0.24);
    if (style === "long") {
      s.part(path("M-19 -50C-20.6 -40 -19.6 -30 -15.4 -25C-6 -22.6 8 -22.6 17.4 -25C21.6 -30 22.6 -40 21 -50Z"), hairC, 0.24);
      for (const x of [-9, 1, 11]) s.line([{ x, y: -44 }, { x: x * 0.9, y: -25.6 }], 0.7, shade(hairC, 0.62));
    }
    if (style === "buzz") s.detail(path(BACK_SHORT), shade(hairC, 1.25), 0.25);
    if (style !== "helmet") {
      const strand = shade(hairC, 0.62);
      s.line([{ x: -6, y: -62 }, { x: -8, y: -40 }], 0.8, strand);
      s.line([{ x: 7, y: -62 }, { x: 9.6, y: -40 }], 0.8, strand);
      s.detail(path("M-12 -60.5Q-2 -66 9 -62.4L8.6 -60.6Q-2 -63.8 -11 -59Z", 6), WHITE, 0.38);
    }
    if (style === "ponytail") {
      s.group();
      s.part(path("M-2.6 -52C-6.2 -45 -6 -33 -3.4 -24C-1.8 -20.6 3.8 -20.6 5.2 -24C7.8 -33 8 -45 4.4 -52Z"), hairC, 0.25);
      s.line([{ x: 1, y: -49 }, { x: 0.6, y: -26 }], 0.7, shade(hairC, 0.62));
      s.part(ellipse(1, -51.6, 2.8, 2), look.clip ?? 0xe8524a, 0.15);
    }
    if (style === "twintails") {
      s.part(circle(-17, -54.6, 2.3), look.clip ?? 0xff6f9e, 0.15);
      s.part(circle(19, -54.6, 2.3), look.clip ?? 0xff6f9e, 0.15);
    }
    if (style === "bun") s.part(circle(1, -66.6, 7), hairC, 0.24);
    if (style === "helmet") {
      s.detail(path("M-1.5 -67.2H3.5V-31Q1 -29.6 -1.5 -31Z", 4), 0xfdf6ea, 0.95);
      s.detail(ellipse(-8, -60, 6, 2.6, -0.5), WHITE, 0.45);
    }
  }
  if (role === "chef") {
    s.group();
    for (const [x, y, r] of [[-7, -71, 7.5], [9, -71, 7.2], [1, -76.5, 8.6]] as const) s.part(circle(x, y, r), 0xffffff, 0.2);
    s.part(path("M-13.5 -58.5C-13.5 -64 -11 -66.5 -6 -66.5H8.5C13.5 -66.5 16 -64 16 -58.5C6 -60.6 -3.5 -60.6 -13.5 -58.5Z"), 0xffffff, 0.15);
  } else if (style === "cap") {
    s.group();
    s.part(path("M-19.4 -52.5C-19.4 -63.5 -9.5 -70 1 -70C11.5 -70 21.6 -63.5 21.6 -52.5C9 -55.6 -7 -55.6 -19.4 -52.5Z"), look.cap, 0.24);
    s.detail(path("M-3 -54.2Q1 -58.6 5 -54.2Z", 6), shade(look.cap, 0.6));
    s.detail(circle(1, -70, 1.6), 0xfdf6ea);
  } else if (style === "peci") {
    s.group();
    s.part(path("M-12.5 -61.5L-12 -68.6C-11.9 -70.2 -10.6 -71.4 -9 -71.4H13C14.6 -71.4 15.9 -70.2 16 -68.6L16.5 -61.5C7.5 -64 -3.5 -64 -12.5 -61.5Z"), 0x26242e, 0.2);
  } else if (style === "caping") {
    s.group();
    s.part(ellipse(1, -57, 27, 6.4), 0xd9b26a, 0.2);
    s.part(path("M-13.5 -58Q-6.5 -66 -0.5 -78.5Q1 -80.5 2.5 -78.5Q8.5 -66 15.5 -58Z", 8), 0xe8c47c, 0.24);
    s.line([{ x: -10.5, y: -59.6 }, { x: 12.5, y: -59.6 }], 1.4, 0xe8524a);
  } else if (style === "noni") {
    noniHat(s, look.cap);
  }
  return s.ops();
}

export type { Poly };
