/**
 * Owner portraits for the profile form: busts of the same chibi figure the game
 * bakes (render/chibiFigure.ts), so the warung's owner looks exactly like in
 * the world. Everything else in the HUD uses the duotone icons in icons.ts.
 *
 * Preview both on one sheet: /dev/icons.html (dev server only).
 */

import type { Look, Role } from "../render/chibiFigure";
import { figureOps } from "../render/chibiFigure";
import { baseLook as guestLook } from "../render/people";
import { clip, svgOps, transform } from "../render/vec";

export type ArtId = "pria" | "wanita";

const INK = "#3a2a33";

/** Figure-unit crop box shown in the 32×32 portrait: [x0, y0, size]. */
type Crop = readonly [number, number, number];
const BUST: Crop = [-32, -77.2, 67];

function bust(look: Look, role: Role, crop: Crop = BUST): string {
  const [x0, y0, size] = crop;
  const k = 32 / size;
  const box = [{ x: x0, y: y0 }, { x: x0 + size, y: y0 }, { x: x0 + size, y: y0 + size }, { x: x0, y: y0 + size }];
  const ops = figureOps(look, role, "stand")
    .map((o) => ({ ...o, pts: clip(o.pts, box) }))
    .filter((o) => o.pts.length > 2);
  return svgOps(transform(ops, (p) => ({ x: (p.x - x0) * k, y: (p.y - y0) * k })));
}

const owner = (over: Partial<Look>): Look => ({ ...guestLook(0), pattern: "plain", glasses: false, backpack: null, longSleeves: false, smile: "smile", ...over });

const ART: Readonly<Record<ArtId, string>> = {
  pria: bust(owner({ skin: 0xf8cba6, hair: 0x3b2a3c, hairStyle: "peci", shirt: 0xc0623a, pattern: "batik", iris: 0x8a5232, lashes: false }), "guest"),
  wanita: bust(owner({ skin: 0xf8cba6, hairStyle: "hijab", hijab: 0xef7f9b, shirt: 0xfdf6ea, iris: 0x8a5232, lashes: true, smile: "open" }), "guest"),
};

/** Every portrait id, for the preview sheet and tests. */
export const ART_IDS = Object.keys(ART) as ArtId[];

/** Inline SVG for a portrait; decorative (aria-hidden) — the option's label names it. */
export function art(id: ArtId, cls = "art"): string {
  return `<svg class="${cls}" viewBox="0 0 32 32" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ART[id]}</svg>`;
}
