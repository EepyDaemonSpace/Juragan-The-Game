/**
 * Chibi people: guests, chefs, waiters, farmers and vehicle riders. The
 * figure itself (shapes, sticker outline, cel shading, faces, hair, body
 * types) lives in chibiFigure.ts so the UI stickers and stall portraits share
 * it; this module casts the characters and bakes them.
 *
 * Figures face right; the scene mirrors them to face left. Frames: 0/1
 * walking, 2 sitting. Riders reuse the figure in a riding pose (`drawRider`),
 * drawn into the vehicle textures.
 */

import type Phaser from "phaser";
import type { AssetSpec } from "./assets";
import { BOTTOMS, HAIR, HIJABS, IRIS, type Build, type Eyes, type Hair, type Look, type Mark, type Pattern, type Pose, type Role, SHIRTS, SHOES, SKIN, at, figureOps, hipOf, shadowOp } from "./chibiFigure";
import { drawOps, transform } from "./vec";

export type PersonRole = Role;

/** Farmers and tea pickers (caping hats) have their own small set of looks. */
export const FARMER_LOOKS = 4;
/** 0/1 walking toward the camera, 2 sitting, 3/4 walking away (seen from behind). */
export type PersonFrame = 0 | 1 | 2 | 3 | 4;

/** The walk frame for a step phase (0 or 1), from behind when heading up the screen. */
export const walkFrame = (phase: number, away: boolean): PersonFrame => ((away ? 3 : 0) + (phase % 2)) as PersonFrame;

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
 * The street cast: every guest is a person, not a recolour. Body type, head
 * shape, eyes, brows, mouth, marks and what they carry differ as much as the
 * clothes do, so a crowd reads as kids, students, office workers, aunties,
 * grandparents and tourists at a glance.
 */
const CAST: readonly Partial<Look>[] = [
  // 0 office worker on his phone
  { build: "average", hairStyle: "sidepart", hair: H(0), skin: K(1), shirt: 0x9ec9ff, longSleeves: true, tie: 0x34405a, bottom: 0x3d3d4d, shoes: 0x3d3545, eyes: "sharp", brows: "soft", smile: "smirk", prop: "phone" },
  // 1 SMA girl in a white school hijab
  { build: "teen", hairStyle: "hijab", hijab: 0xfdf6ea, shirt: WHITE_SHIRT, skirt: true, skirtColor: 0x6b7590, skin: K(1), eyes: "wide", brows: "soft", smile: "open", backpack: 0x3f8fe8, lashes: true, shoes: 0x3d3545 },
  // 2 SD boy, plaster on the cheek
  { build: "kid", hairStyle: "spiky", hair: H(0), skin: K(2), shirt: WHITE_SHIRT, bottom: RED_UNIFORM, shorts: true, eyes: "wide", brows: "raised", smile: "grin", marks: ["bandaid"], backpack: 0xe8524a, shoes: 0x3d3545 },
  // 3 nenek in kebaya with a fan
  { build: "elder", hairStyle: "bun", hair: GREY, skin: K(2), shirt: 0xc0623a, pattern: "batik", longSleeves: true, skirt: true, skirtColor: 0x6a4a3a, eyes: "smiley", brows: "soft", smile: "smile", marks: ["wrinkles"], prop: "fan", glasses: true, shoes: 0x6a5040 },
  // 4 kakek with kumis and a walking stick
  { build: "elder", hairStyle: "bald", hair: GREY, skin: K(3), shirt: 0x6a8f5a, pattern: "batik", longSleeves: true, bottom: 0x6a5040, eyes: "sleepy", brows: "thick", smile: "smile", marks: ["kumis", "wrinkles"], prop: "cane", shoes: 0x3d3545, head: "wide" },
  // 5 chubby om with es teh
  { build: "chubby", hairStyle: "buzz", hair: H(0), skin: K(3), shirt: 0xffa155, pattern: "stripes", bottom: 0x4a5a85, eyes: "smiley", brows: "thick", smile: "open", marks: ["kumis"], prop: "drink", head: "wide" },
  // 6 tall lanky guy
  { build: "tall", hairStyle: "curly", hair: H(1), skin: K(4), shirt: 0x6fd6a0, bottom: 0x3d3d4d, eyes: "sparkle", brows: "soft", smile: "grin", head: "long" },
  // 7 young woman with a bob and a handbag
  { build: "slim", hairStyle: "bob", hair: H(3), skin: K(0), shirt: 0xff9ec7, skirt: true, skirtColor: 0x3f6fa8, eyes: "sparkle", lashes: true, smile: "cat", clip: 0xffd166, prop: "bag", backpack: 0xf0a845, brows: "soft" },
  // 8 twin-tail teen with an ice cream
  { build: "teen", hairStyle: "twintails", hair: H(4), skin: K(1), shirt: 0xb79cff, skirt: true, skirtColor: 0xffd166, eyes: "wide", lashes: true, smile: "tongue", clip: 0xff6f9e, prop: "icecream", brows: "raised" },
  // 9 stocky builder in a cap
  { build: "stocky", hairStyle: "cap", cap: 0x3f8fe8, hair: H(0), skin: K(3), shirt: 0xf0dcb8, bottom: 0x4a5a85, eyes: "bean", brows: "thick", smile: "smile", marks: ["stubble"], shoes: 0x6a5040 },
  // 10 ibu in a green hijab, off to the market
  { build: "average", hairStyle: "hijab", hijab: 0x4fb38a, shirt: 0xf4cd78, pattern: "batik", longSleeves: true, skirt: true, skirtColor: 0x3f8a6a, skin: K(2), eyes: "sparkle", lashes: true, smile: "open", prop: "bag", backpack: 0xc97a4a, clip: 0xf2c25a, brows: "soft" },
  // 11 cool teen in a dark hoodie
  { build: "teen", hairStyle: "short", hair: H(3), skin: K(1), shirt: 0x4a4658, longSleeves: true, bottom: 0x7a90bd, eyes: "sharp", brows: "stern", smile: "smirk", backpack: 0x45b46a, shoes: 0xfdf6ea },
  // 12 SD girl with a ponytail and freckles
  { build: "kid", hairStyle: "ponytail", hair: H(1), skin: K(1), shirt: WHITE_SHIRT, skirt: true, skirtColor: RED_UNIFORM, eyes: "wide", lashes: true, smile: "open", marks: ["freckles"], clip: 0xff6f9e, backpack: 0xff9ec7, shoes: 0x3d3545 },
  // 13 tourist in batik with a camera
  { build: "tall", hairStyle: "cap", cap: 0xf4c445, hair: 0xe8c27a, skin: K(0), shirt: 0x4cc9c9, pattern: "batik", bottom: 0xa08060, shorts: true, glasses: true, eyes: "bean", brows: "raised", smile: "open", marks: ["freckles"], prop: "camera", backpack: 0x6a5040 },
  // 14 long-haired woman sipping es teh
  { build: "slim", hairStyle: "long", hair: H(0), skin: K(2), shirt: 0xfdf6ea, bottom: 0x4a5a85, eyes: "sleepy", lashes: true, smile: "cat", clip: 0xff8577, marks: ["mole"], prop: "drink", brows: "soft" },
  // 15 young man in peci and baju koko
  { build: "average", hairStyle: "peci", hair: H(0), skin: K(2), shirt: WHITE_SHIRT, longSleeves: true, bottom: 0x3d3d4d, eyes: "sparkle", brows: "soft", smile: "smile", marks: ["beard"], head: "long" },
  // 16 curly-haired girl, all grin
  { build: "average", hairStyle: "curly", hair: H(2), skin: K(4), shirt: 0xffd166, skirt: true, skirtColor: 0xe2575e, eyes: "wide", lashes: true, smile: "grin", marks: ["freckles"], head: "wide", brows: "raised" },
  // 17 cheerful bude
  { build: "chubby", hairStyle: "bun", hair: H(0), skin: K(2), shirt: 0xe2575e, pattern: "batik", longSleeves: true, skirt: true, skirtColor: 0x9a5a8c, eyes: "smiley", lashes: true, smile: "open", prop: "bag", backpack: 0x9a5a8c, head: "wide", brows: "soft" },
  // 18 SMA boy with glasses
  { build: "teen", hairStyle: "sidepart", hair: H(0), skin: K(1), shirt: WHITE_SHIRT, bottom: 0x6b7590, glasses: true, eyes: "bean", brows: "raised", smile: "o", backpack: 0x3d3d4d, shoes: 0x3d3545 },
  // 19 grandma in a lilac hijab
  { build: "elder", hairStyle: "hijab", hijab: 0xbea2ff, shirt: 0x9a5a7a, pattern: "batik", longSleeves: true, skirt: true, skirtColor: 0x5a4a6a, skin: K(3), glasses: true, eyes: "smiley", smile: "smile", marks: ["wrinkles"], prop: "bag", backpack: 0x6a5040, brows: "soft" },
  // 20 sporty jogger
  { build: "slim", hairStyle: "ponytail", hair: H(0), skin: K(2), shirt: 0x6f84e6, bottom: 0x3d3d4d, shorts: true, eyes: "sharp", lashes: true, brows: "soft", smile: "grin", clip: 0xffd166, shoes: 0xff8577 },
  // 21 bearded hipster with a man bun
  { build: "average", hairStyle: "bun", hair: H(1), skin: K(1), shirt: 0xf0dcb8, longSleeves: true, bottom: 0x3d3d4d, glasses: true, eyes: "sleepy", brows: "thick", smile: "smirk", marks: ["beard"], prop: "drink" },
  // 22 overtime office lady
  { build: "average", hairStyle: "bob", hair: H(1), skin: K(0), shirt: 0xfdf6ea, longSleeves: true, skirt: true, skirtColor: 0x3d3d4d, glasses: true, tired: true, eyes: "sparkle", lashes: true, smile: "o", prop: "phone", head: "long", brows: "soft" },
  // 23 little boy in a red cap with an ice cream
  { build: "kid", hairStyle: "cap", cap: 0xe8524a, hair: H(0), skin: K(4), shirt: 0x9edb63, pattern: "stripes", bottom: 0x4a5a85, shorts: true, eyes: "bean", brows: "raised", smile: "tongue", prop: "icecream" },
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
const POSES: Readonly<Record<PersonFrame, Pose>> = { 0: "walk0", 1: "walk1", 2: "sit", 3: "back0", 4: "back1" };

export function peopleAssets(): AssetSpec[] {
  const out: AssetSpec[] = [];
  const add = (key: string, role: Role, look: Look) => {
    for (const f of [0, 1, 2, 3, 4] as const) {
      const ops = [shadowOp(look), ...figureOps(look, role, POSES[f])];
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
