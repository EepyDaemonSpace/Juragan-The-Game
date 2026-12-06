/**
 * Chibi people: guests, chefs, waiters, farmers and vehicle riders. The
 * figure itself (shapes, sticker outline, cel shading, faces, hair, body
 * types) lives in chibiFigure.ts so the UI stickers and stall portraits share
 * it; this module casts the characters and bakes them.
 *
 * Figures face right; the scene mirrors them to face left. Frames follow the
 * 16-frame sheet layout (`personFrame`). Riders reuse the figure in a riding pose (`drawRider`),
 * drawn into the vehicle textures.
 */

import type Phaser from "phaser";
import type { AssetSpec } from "./assets";
import { BOTTOMS, HAIR, HIJABS, IRIS, type Build, type Eyes, type Hair, type Look, type Mark, type Pattern, type Pose, type Role, SHIRTS, SHOES, SKIN, at, figureOps, hipOf, shadowOp } from "./chibiFigure";
import { drawOps, transform } from "./vec";

export type PersonRole = Role;

/** Farmers and tea pickers (caping hats) have their own small set of looks. */
export const FARMER_LOOKS = 4;

/**
 * Frame index in a 16-frame character sheet (see peopleSheets.ts): one
 * isometric direction per column, poses idle / walk-left-foot /
 * walk-right-foot / sit down each column, frame = column × 4 + row.
 *   0–3   front ¾ facing down-left     4–7   front ¾ facing down-right
 *   8–11  back ¾ facing up-left       12–15  back ¾ facing up-right
 */
export type PersonFrame = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;
export type PersonPose = "idle" | "walkL" | "walkR" | "sit";

const POSE_ROW: Readonly<Record<PersonPose, number>> = { idle: 0, walkL: 1, walkR: 2, sit: 3 };
/** The right-facing columns: front ¾ down-right and back ¾ up-right. */
const FRONT_COL = 1;
const BACK_COL = 3;

/**
 * The frame for a pose, front or (`away`) back view. Scenes draw everyone
 * facing right and mirror with flipX, so only the right-facing columns are used.
 */
export const personFrame = (pose: PersonPose, away: boolean): PersonFrame =>
  ((away ? BACK_COL : FRONT_COL) * 4 + POSE_ROW[pose]) as PersonFrame;

/** The walk frame for a step phase, from behind when heading up the screen. */
export const walkFrame = (phase: number, away: boolean): PersonFrame => personFrame(phase % 2 === 0 ? "walkL" : "walkR", away);

const HAIRS: readonly Hair[] = ["short", "hijab", "long", "peci", "ponytail", "hijab", "curly", "short", "bun", "cap", "long", "short", "hijab", "ponytail", "peci", "cap"];
const PATTERNS: readonly Pattern[] = ["plain", "stripes", "plain", "batik", "plain", "stripes", "batik", "plain"];

/**
 * A plain look from the palettes: no body type, face style or prop. Riders,
 * the UI owner/staff stickers and the stall portraits start from this.
 */
export function baseLook(i: number): Look {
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
    backpack: i % 6 === 4 ? at([0x3f8fe8, 0xe8524a, 0x45b46a], i) : null,
    cap: at([0xe8524a, 0x3f8fe8, 0xf4c445, 0x3d3d4d], i),
    hijab: at(HIJABS, i * 3 + 2),
    smile: at(["smile", "open", "smile", "cat"] as const, i),
    iris: at(IRIS, i),
    shoes: at(SHOES, i * 3 + 2),
    longSleeves: i % 4 === 3,
    lashes: feminine,
  };
}

const GREY = 0xe4e0e6;
const WHITE_SHIRT = 0xfdfbf6;
const RED_UNIFORM = 0xd9484f;
const H = (i: number): number => at(HAIR, i);
const K = (i: number): number => at(SKIN, i);
/** Cast entries start from a blank slate, not from the palette rotation. */
const NONE: Partial<Look> = { glasses: false, backpack: null, skirt: false, pattern: "plain", longSleeves: false, lashes: false };

/**
 * The street cast: 30 diverse guests with unique personalities, body types, styles and expressions.
 * Each character is carefully designed to read as distinct at distance.
 */
const CAST: readonly Partial<Look>[] = [
  // 0 office worker — young man with smartphone
  { build: "average", hairStyle: "sidepart", hair: H(0), skin: K(1), shirt: 0x9ec9ff, longSleeves: true, tie: 0x34405a, bottom: 0x3d3d4d, shoes: 0x3d3545, eyes: "sharp", brows: "soft", smile: "smirk", prop: "phone" },
  // 1 school girl — SMA student in white hijab
  { build: "teen", hairStyle: "hijab", hijab: 0xfdf6ea, shirt: WHITE_SHIRT, skirt: true, skirtColor: 0x6b7590, skin: K(1), eyes: "wide", brows: "soft", smile: "open", backpack: 0x3f8fe8, lashes: true, shoes: 0x3d3545 },
  // 2 school boy — SD kid with bandaid, energetic
  { build: "kid", hairStyle: "spiky", hair: H(0), skin: K(2), shirt: WHITE_SHIRT, bottom: RED_UNIFORM, shorts: true, eyes: "wide", brows: "raised", smile: "grin", marks: ["bandaid"], backpack: 0xe8524a, shoes: 0x3d3545 },
  // 3 grandmother — nenek in traditional batik kebaya, holding fan
  { build: "elder", hairStyle: "bun", hair: GREY, skin: K(2), shirt: 0xc0623a, pattern: "batik", longSleeves: true, skirt: true, skirtColor: 0x6a4a3a, eyes: "smiley", brows: "soft", smile: "smile", marks: ["wrinkles"], prop: "fan", glasses: true, shoes: 0x6a5040 },
  // 4 grandfather — kakek with thick mustache and walking cane
  { build: "elder", hairStyle: "bald", hair: GREY, skin: K(3), shirt: 0x6a8f5a, pattern: "batik", longSleeves: true, bottom: 0x6a5040, eyes: "sleepy", brows: "thick", smile: "smile", marks: ["kumis", "wrinkles"], prop: "cane", shoes: 0x3d3545, head: "wide" },
  // 5 chubby uncle — friendly neighborhood om with drink
  { build: "chubby", hairStyle: "buzz", hair: H(0), skin: K(3), shirt: 0xffa155, pattern: "stripes", bottom: 0x4a5a85, eyes: "smiley", brows: "thick", smile: "open", marks: ["kumis"], prop: "drink", head: "wide", shoes: 0x6a5040 },
  // 6 tall young man — lanky guy with curly hair
  { build: "tall", hairStyle: "curly", hair: H(1), skin: K(4), shirt: 0x6fd6a0, bottom: 0x3d3d4d, eyes: "sparkle", brows: "soft", smile: "grin", head: "long", shoes: 0x6a5040 },
  // 7 young woman — trendy girl with bob cut and handbag
  { build: "slim", hairStyle: "bob", hair: H(3), skin: K(0), shirt: 0xff9ec7, skirt: true, skirtColor: 0x3f6fa8, eyes: "sparkle", lashes: true, smile: "cat", clip: 0xffd166, prop: "bag", backpack: 0xf0a845, brows: "soft", shoes: 0x6a5040 },
  // 8 twin-tail teen — playful girl with ice cream
  { build: "teen", hairStyle: "twintails", hair: H(4), skin: K(1), shirt: 0xb79cff, skirt: true, skirtColor: 0xffd166, eyes: "wide", lashes: true, smile: "tongue", clip: 0xff6f9e, prop: "icecream", brows: "raised", shoes: 0xff8577 },
  // 9 stocky builder — construction worker in cap
  { build: "stocky", hairStyle: "cap", cap: 0x3f8fe8, hair: H(0), skin: K(3), shirt: 0xf0dcb8, bottom: 0x4a5a85, eyes: "bean", brows: "thick", smile: "smile", marks: ["stubble"], shoes: 0x6a5040 },
  // 10 ibu in hijab — mother with shopping bag
  { build: "average", hairStyle: "hijab", hijab: 0x4fb38a, shirt: 0xf4cd78, pattern: "batik", longSleeves: true, skirt: true, skirtColor: 0x3f8a6a, skin: K(2), eyes: "sparkle", lashes: true, smile: "open", prop: "bag", backpack: 0xc97a4a, clip: 0xf2c25a, brows: "soft", shoes: 0x6a5040 },
  // 11 cool teen — boy in dark hoodie
  { build: "teen", hairStyle: "short", hair: H(3), skin: K(1), shirt: 0x4a4658, longSleeves: true, bottom: 0x7a90bd, eyes: "sharp", brows: "stern", smile: "smirk", backpack: 0x45b46a, shoes: 0xfdf6ea },
  // 12 school girl ponytail — SD girl with freckles
  { build: "kid", hairStyle: "ponytail", hair: H(1), skin: K(1), shirt: WHITE_SHIRT, skirt: true, skirtColor: RED_UNIFORM, eyes: "wide", lashes: true, smile: "open", marks: ["freckles"], clip: 0xff6f9e, backpack: 0xff9ec7, shoes: 0x3d3545 },
  // 13 tourist — foreigner in batik with camera
  { build: "tall", hairStyle: "cap", cap: 0xf4c445, hair: 0xe8c27a, skin: K(0), shirt: 0x4cc9c9, pattern: "batik", bottom: 0xa08060, shorts: true, glasses: true, eyes: "bean", brows: "raised", smile: "open", marks: ["freckles"], prop: "camera", backpack: 0x6a5040 },
  // 14 young woman — long hair, sipping drink
  { build: "slim", hairStyle: "long", hair: H(0), skin: K(2), shirt: 0xfdf6ea, bottom: 0x4a5a85, eyes: "sleepy", lashes: true, smile: "cat", clip: 0xff8577, marks: ["mole"], prop: "drink", brows: "soft", shoes: 0x6a5040 },
  // 15 religious youth — young man in peci and baju koko
  { build: "average", hairStyle: "peci", hair: H(0), skin: K(2), shirt: WHITE_SHIRT, longSleeves: true, bottom: 0x3d3d4d, eyes: "sparkle", brows: "soft", smile: "smile", marks: ["beard"], head: "long", shoes: 0x3d3545 },
  // 16 curly girl — cheerful with big grin
  { build: "average", hairStyle: "curly", hair: H(2), skin: K(4), shirt: 0xffd166, skirt: true, skirtColor: 0xe2575e, eyes: "wide", lashes: true, smile: "grin", marks: ["freckles"], head: "wide", brows: "raised", shoes: 0x6a5040 },
  // 17 chubby bude — cheerful auntie with shopping bag
  { build: "chubby", hairStyle: "bun", hair: H(0), skin: K(2), shirt: 0xe2575e, pattern: "batik", longSleeves: true, skirt: true, skirtColor: 0x9a5a8c, eyes: "smiley", lashes: true, smile: "open", prop: "bag", backpack: 0x9a5a8c, head: "wide", brows: "soft", shoes: 0x6a5040 },
  // 18 student boy — SMA with glasses
  { build: "teen", hairStyle: "sidepart", hair: H(0), skin: K(1), shirt: WHITE_SHIRT, bottom: 0x6b7590, glasses: true, eyes: "bean", brows: "raised", smile: "o", backpack: 0x3d3d4d, shoes: 0x3d3545 },
  // 19 elderly hijab — grandma in purple batik
  { build: "elder", hairStyle: "hijab", hijab: 0xbea2ff, shirt: 0x9a5a7a, pattern: "batik", longSleeves: true, skirt: true, skirtColor: 0x5a4a6a, skin: K(3), glasses: true, eyes: "smiley", smile: "smile", marks: ["wrinkles"], prop: "bag", backpack: 0x6a5040, brows: "soft" },
  // 20 sporty jogger — athletic woman in activewear
  { build: "slim", hairStyle: "ponytail", hair: H(0), skin: K(2), shirt: 0x6f84e6, bottom: 0x3d3d4d, shorts: true, eyes: "sharp", lashes: true, brows: "soft", smile: "grin", clip: 0xffd166, shoes: 0xff8577 },
  // 21 hipster — bearded man with top knot
  { build: "average", hairStyle: "bun", hair: H(1), skin: K(1), shirt: 0xf0dcb8, longSleeves: true, bottom: 0x3d3d4d, glasses: true, eyes: "sleepy", brows: "thick", smile: "smirk", marks: ["beard"], prop: "drink", shoes: 0x6a5040 },
  // 22 office lady — tired businesswoman with phone
  { build: "average", hairStyle: "bob", hair: H(1), skin: K(0), shirt: 0xfdf6ea, longSleeves: true, skirt: true, skirtColor: 0x3d3d4d, glasses: true, tired: true, eyes: "sparkle", lashes: true, smile: "o", prop: "phone", head: "long", brows: "soft", shoes: 0x3d3545 },
  // 23 little boy — kid in red cap with ice cream
  { build: "kid", hairStyle: "cap", cap: 0xe8524a, hair: H(0), skin: K(4), shirt: 0x9edb63, pattern: "stripes", bottom: 0x4a5a85, shorts: true, eyes: "bean", brows: "raised", smile: "tongue", prop: "icecream", shoes: 0xff8577 },
  // 24 delivery rider — food courier with branded jacket
  { build: "average", hairStyle: "cap", cap: 0x45b46a, hair: H(0), skin: K(2), shirt: 0x45b46a, bottom: 0x3d3d4d, eyes: "sharp", brows: "soft", smile: "smile", backpack: 0x45b46a, prop: "phone", shoes: 0x3d3545 },
  // 25 businesswoman — professional in formal attire
  { build: "average", hairStyle: "long", hair: H(0), skin: K(1), shirt: 0xfdf6ea, longSleeves: true, skirt: true, skirtColor: 0x4a5a85, eyes: "sparkle", lashes: true, brows: "soft", smile: "smile", prop: "phone", shoes: 0x3d3545 },
  // 26 street musician — bohemian artist type
  { build: "slim", hairStyle: "curly", hair: H(1), skin: K(2), shirt: 0x7a90bd, bottom: 0x6a5040, eyes: "sleepy", brows: "soft", smile: "smile", marks: ["beard"], head: "long", shoes: 0x6a5040 },
  // 27 security guard — uniformed staff
  { build: "stocky", hairStyle: "buzz", hair: H(0), skin: K(3), shirt: 0x34405a, bottom: 0x3d3d4d, eyes: "sharp", brows: "thick", smile: "smile", cap: 0x34405a, shoes: 0x3d3545 },
  // 28 young mother — woman with gentle demeanor
  { build: "average", hairStyle: "ponytail", hair: H(0), skin: K(1), shirt: 0xff9ec7, skirt: true, skirtColor: 0x4a5a85, eyes: "sleepy", lashes: true, brows: "soft", smile: "smile", clip: 0xffd166, shoes: 0x6a5040 },
  // 29 college student — casual intellectual look with messenger bag
  { build: "slim", hairStyle: "short", hair: H(1), skin: K(1), shirt: 0x7a90bd, pattern: "plain", bottom: 0x3d3d4d, glasses: true, eyes: "sleepy", brows: "soft", smile: "smile", backpack: 0x6a5040, shoes: 0x6a5040 },
];

export const GUEST_LOOKS = CAST.length;

export function guestLook(i: number): Look {
  const n = CAST.length;
  return { ...baseLook(i), ...NONE, ...(CAST[((i % n) + n) % n] ?? {}) };
}

export function personKey(role: PersonRole, look: number, frame: PersonFrame): string {
  const n = role === "guest" ? GUEST_LOOKS : role === "farmer" ? FARMER_LOOKS : 1;
  const variant = ((look % n) + n) % n;
  return `person_${role}_${variant}_${frame}`;
}

// ------------------------------------------------------------------ riders

export type RiderHeadwear = "helmet" | "noni" | "cap";

export interface RiderLook {
  readonly jacket: number;
  readonly headwear: RiderHeadwear;
  readonly hat: number;
  /** Picks skin, hair, eyes and trousers from the guest palettes. */
  readonly seed: number;
}

const RIDER_EYES: readonly Eyes[] = ["sparkle", "bean", "sharp", "smiley"];

/**
 * A chibi rider sitting on a vehicle, in screen space: (x, y) is the seat
 * point, `scale` shrinks the figure to the vehicle's drawn size, `dir` is +1
 * to face screen-right and -1 to face left, and `back` shows the rider from
 * behind (vehicle heading away from the camera).
 */
export function drawRider(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number, dir: 1 | -1, back: boolean, rider: RiderLook): void {
  const look: Look = {
    ...baseLook(rider.seed),
    build: "rider",
    hairStyle: rider.headwear,
    shirt: rider.jacket,
    cap: rider.hat,
    pattern: "plain",
    skirt: false,
    glasses: false,
    backpack: null,
    longSleeves: true,
    smile: "smile",
    bottom: at(BOTTOMS, rider.seed),
    eyes: at(RIDER_EYES, rider.seed),
    brows: rider.seed % 2 === 0 ? "thick" : "soft",
  };
  const pose: Pose = back ? "rideBack" : "ride";
  const hip = hipOf(look);
  drawOps(g, transform(figureOps(look, "guest", pose), (p) => ({ x: x + p.x * scale * dir, y: y + (p.y + hip) * scale })));
}

// ------------------------------------------------------------------ assets

/** Roomy enough for the widest build (chubby + caping hat) and the tallest (spikes, chef hat). */
const SPEC = { w: 72, h: 104, ax: 36, ay: 98 };
/**
 * Authored bake resolution: × the 0.85 size factor gives ~2.5 texture px per
 * drawn px, so people stay crisp at the closest camera zoom (2.2×).
 */
const PEOPLE_RES = 3;
/**
 * The coded fallback bakes only the right-facing columns `personFrame` uses.
 * There is no drawn back-view idle or sit, so those reuse the nearest pose.
 * A loaded sheet registers all 16 frames first and takes precedence.
 */
const POSES: Readonly<Partial<Record<PersonFrame, Pose>>> = {
  [personFrame("idle", false)]: "stand",
  [personFrame("walkL", false)]: "walk0",
  [personFrame("walkR", false)]: "walk1",
  [personFrame("sit", false)]: "sit",
  [personFrame("idle", true)]: "back0",
  [personFrame("walkL", true)]: "back0",
  [personFrame("walkR", true)]: "back1",
  [personFrame("sit", true)]: "sit",
};
const BAKED_FRAMES = Object.keys(POSES).map(Number) as PersonFrame[];

export function peopleAssets(): AssetSpec[] {
  const out: AssetSpec[] = [];
  const add = (key: string, role: Role, look: Look) => {
    for (const f of BAKED_FRAMES) {
      const ops = [shadowOp(look), ...figureOps(look, role, POSES[f] ?? "stand")];
      out.push({
        key: `${key}_${f}`,
        ...SPEC,
        res: PEOPLE_RES,
        // People draw their own ink outline.
        outline: false,
        draw: (pen) => drawOps(pen.g, transform(ops, (p) => ({ x: pen.ox + p.x, y: pen.oy + p.y }))),
      });
    }
  };
  for (let i = 0; i < GUEST_LOOKS; i++) add(`person_guest_${i}`, "guest", guestLook(i));
  add("person_chef_0", "chef", { ...baseLook(0), hairStyle: "short", hair: 0x3b2a3c, build: "stocky", brows: "thick", head: "wide" });
  add("person_waiter_0", "waiter", { ...baseLook(7), hairStyle: "sidepart", hair: 0x3b2a3c, build: "slim", brows: "soft" });
  const farmerShirts = [0x7aa866, 0x9a7a58, 0x6f84e6, 0xe0aa66];
  const farmerBuilds: readonly Build[] = ["average", "stocky", "elder", "slim"];
  const farmerEyes: readonly Eyes[] = ["bean", "smiley", "sleepy", "sparkle"];
  const farmerMarks: readonly (readonly Mark[])[] = [["stubble"], ["kumis"], ["wrinkles", "kumis"], []];
  for (let i = 0; i < FARMER_LOOKS; i++) {
    const look: Look = {
      ...baseLook(i * 3 + 1),
      hairStyle: "caping",
      hair: i === 2 ? GREY : H(0),
      skin: K(i + 1),
      shirt: farmerShirts[i] ?? 0x7aa866,
      pattern: "plain",
      skirt: false,
      glasses: false,
      backpack: null,
      lashes: false,
      longSleeves: true,
      shoes: 0x6a5040,
      build: at(farmerBuilds, i),
      eyes: at(farmerEyes, i),
      marks: at(farmerMarks, i),
      brows: "soft",
    };
    add(`person_farmer_${i}`, "farmer", look);
  }
  return out;
}
