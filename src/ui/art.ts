/**
 * Card and map illustrations: Juragan's own "sticker" set, drawn for this
 * game to replace system emoji (which look different on every OS).
 *
 * Visual system (keep it when adding art):
 *   - 32×32 grid, content inside 3..29, flat fills, no gradients.
 *   - One warm ink outline (#3a2a33, 1.5, round joins) on every shape.
 *   - Fills come from the game palette below (genteng red, brass gold, warm
 *     wood, cream, leaf green, sky blue), never pure black or pure white
 *     except highlights and eyes.
 *   - Thin parts (skewers, straws, poles) use an outlined stroke: a wide ink
 *     stroke under a narrower colour stroke.
 *
 * Preview every piece on one sheet: /dev/icons.html (dev server only).
 */

import type { BranchId, DishId, FacilityId, StaffRole } from "@game/tycoon/data";
import type { ShopItemId } from "@game/tycoon/shop";
import type { Look, Role } from "../render/chibiFigure";
import { figureOps } from "../render/chibiFigure";
import { baseLook as guestLook } from "../render/people";
import { clip, svgOps, transform } from "../render/vec";
import { starPath } from "./icons";

export type ArtId = FacilityId | DishId | BranchId | StaffRole | ShopItemId | "gift" | "coins" | "pria" | "wanita" | "plot" | "flag" | "coin";

const INK = "#3a2a33";
// palette roles
const RED = "#e0533f";
const RED_D = "#b8432f";
const GOLD = "#f5b82e";
const GOLD_D = "#d6951a";
const WOOD = "#b47a45";
const WOOD_D = "#7d5130";
const CREAM = "#fff6e6";
const CREAM_D = "#f1e2c6";
const LEAF = "#7cc85a";
const LEAF_D = "#4f9a46";
const SKY = "#5aa7e8";
const SKY_D = "#3d7ec4";
const IRON = "#4a4552";
const STEEL = "#d9d4cc";
const BROWN = "#6e3b1f";
const TEAL = "#4fb3a9";
const TEAL_D = "#3a958c";

/** A thick line with an ink outline (draw order: ink under, colour over). */
function bar(d: string, color: string, w = 2): string {
  return `<path d="${d}" stroke="${INK}" stroke-width="${w + 2.8}"/><path d="${d}" stroke="${color}" stroke-width="${w}"/>`;
}

// ---- character stickers: busts of the same chibi figure the game bakes
// (render/chibiFigure.ts), so owners and staff look exactly like in the world.

/** Figure-unit crop box shown in the 32×32 sticker: [x0, y0, size]. */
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
const plate = (cy = 21, rx = 13, ry = 6): string => `<ellipse cx="16" cy="${cy}" rx="${rx}" ry="${ry}" fill="${CREAM}"/>`;
const bowl = (fill = "#ffffff", band = SKY): string =>
  `<path d="M4 15h24a12 10 0 0 1-24 0Z" fill="${fill}"/><path d="M5.6 19.6h20.8" stroke="${band}" stroke-width="1.6"/><path d="M12 25.6h8"/>`;

const ART: Readonly<Record<ArtId, string>> = {
  // ------------------------------------------------------------ facilities
  kitchen: `<rect x="4" y="19.5" width="24" height="8.5" rx="2" fill="${STEEL}"/><ellipse cx="16" cy="19.5" rx="7.5" ry="2" fill="${IRON}"/><path d="M16 4c3.6 3.2 6.6 6.6 6.6 10.4A6.6 6.6 0 0 1 9.4 14.4c0-2.4 1.4-4 2.6-5.4.3 1.8 1.1 2.8 2.2 3.2C14.2 9.6 14.6 6.8 16 4Z" fill="${RED}"/><path d="M16 10.6c1.8 1.6 3 3.2 3 4.9a3 3 0 0 1-6 0c0-1.5 1.3-2.8 3-4.9Z" fill="${GOLD}" stroke="none"/><circle cx="9" cy="24" r="1.4" fill="${IRON}"/><circle cx="23" cy="24" r="1.4" fill="${IRON}"/>`,
  dining: `<circle cx="16" cy="16" r="9" fill="${CREAM}"/><circle cx="16" cy="16" r="6" stroke="${CREAM_D}" stroke-width="1.4"/><circle cx="16" cy="16" r="9"/><path d="M3.5 5v5.5a1.5 1.5 0 0 0 3 0V5"/><path d="M5 5v5.5"/>${bar("M5 12v14", WOOD, 1.4)}${bar("M27.5 5c-2 2.4-2 7.6 0 10v11", STEEL, 1.6)}`,
  tools: `<circle cx="13" cy="17" r="9.5" fill="${IRON}"/><circle cx="13" cy="17" r="7.2" fill="#5c5666" stroke="none"/>${bar("M21 23.5 28 29", WOOD_D, 2.4)}<path d="M8 16c0-3 3-4.5 5-3.5 2.5-1.5 6 0 5.5 3.5.8 2.6-1.5 5-4.5 4.5-3.5.5-6.6-1.5-6-4.5Z" fill="#ffffff"/><circle cx="13" cy="15.8" r="2.6" fill="${GOLD}"/>`,
  interior: `<path d="M16 18C10 17 7 12 8 6.5c4 1 7.5 5 8 11.5Z" fill="${LEAF}"/><path d="M16 18c6-1 9-6 8-11.5-4 1-7.5 5-8 11.5Z" fill="${LEAF_D}"/><path d="M16 18c-2.2-4.4-1.6-9.4 0-13.6 1.6 4.2 2.2 9.2 0 13.6Z" fill="${LEAF}"/><path d="M10 20.5h12l-1.6 7.5h-8.8Z" fill="${RED}"/><rect x="9" y="17.5" width="14" height="3.2" rx="1" fill="${RED_D}"/>`,
  restroom: `<rect x="9" y="4" width="14" height="8.5" rx="1.6" fill="${CREAM}"/><path d="M12 25l-1 3.5h10l-1-3.5Z" fill="${CREAM_D}"/><path d="M6.5 14h19c0 6-4.2 10.5-9.5 10.5S6.5 20 6.5 14Z" fill="${CREAM}"/><ellipse cx="16" cy="14" rx="9.5" ry="2.2" fill="#e3f1fd"/><path d="M13 8h6" stroke="${SKY_D}" stroke-width="1.6"/>`,
  storage: `<path d="M5 12.5 16 17.5v10.5L5 23Z" fill="${WOOD}"/><path d="M16 17.5 27 12.5V23l-11 5Z" fill="${WOOD_D}"/><path d="M5 12.5 16 7.5l11 5-11 5Z" fill="#cf9258"/>${bar("M10.5 10 21.5 15", CREAM_D, 1.6)}<path d="M5 17.8l11 5" stroke-width="1.2"/><path d="M16 22.8l11-5" stroke-width="1.2"/>`,
  vip: `<path d="M8.5 6h15l5 7.2L16 28 3.5 13.2Z" fill="#7fd3f0"/><path d="M8.5 6 12 13.2H3.5Z" fill="#c4eefb" stroke="none"/><path d="M3.5 13.2h25" stroke-width="1.2"/><path d="m8.5 6 3.5 7.2L16 6l4 7.2L23.5 6" stroke-width="1.2"/><path d="M12 13.2 16 28l4-14.8" stroke-width="1.2"/><path d="M8.5 6h15l5 7.2L16 28 3.5 13.2Z"/>`,
  parking: `<path d="M4 23v-4.5l3-1 3.2-5h11.3l4 5 2.5 1V23Z" fill="${SKY}"/><path d="M11.6 13.8h4.2v3.7H9.4Z" fill="#d8eefc"/><path d="M17.4 13.8h3.4l2.8 3.7h-6.2Z" fill="#d8eefc"/><circle cx="9.6" cy="23" r="3.2" fill="${IRON}"/><circle cx="22.4" cy="23" r="3.2" fill="${IRON}"/><circle cx="9.6" cy="23" r="1" fill="${STEEL}" stroke="none"/><circle cx="22.4" cy="23" r="1" fill="${STEEL}" stroke="none"/><rect x="24.6" y="18.4" width="2.4" height="1.6" rx=".6" fill="${GOLD}" stroke="none"/>`,
  terrace: `${bar("M16 12.5V27", WOOD_D, 1.4)}<path d="M4 13a12 8.2 0 0 1 24 0Z" fill="${RED}"/><path d="M16 4.8c-2 2.2-3.6 5-4 8.2h8c-.4-3.2-2-6-4-8.2Z" fill="${CREAM}" stroke="none"/><path d="M4 13a12 8.2 0 0 1 24 0Z"/><rect x="7.5" y="20.5" width="17" height="2.8" rx="1.2" fill="${WOOD}"/><path d="M10 23.3v4.2M22 23.3v4.2"/>`,
  staffroom: `<rect x="6" y="8.5" width="20" height="10" rx="3.4" fill="${TEAL}"/><rect x="4.5" y="15.5" width="23" height="7.5" rx="2.6" fill="${TEAL_D}"/><rect x="2.8" y="12.5" width="5" height="11.5" rx="2.5" fill="${TEAL}"/><rect x="24.2" y="12.5" width="5" height="11.5" rx="2.5" fill="${TEAL}"/><path d="M16 16v7"/><path d="M7 24v3.5M25 24v3.5"/>`,
  office: `<path d="M12 10V7.6A1.6 1.6 0 0 1 13.6 6h4.8A1.6 1.6 0 0 1 20 7.6V10"/><rect x="4" y="10" width="24" height="16.5" rx="2.6" fill="${WOOD}"/><path d="M4 16.2h24" stroke-width="1.3"/><rect x="13.8" y="14.4" width="4.4" height="3.8" rx="0.9" fill="${GOLD}"/>`,
  billboard: `<path d="M10 19v9M22 19v9"/><path d="M7 28h18"/><rect x="4" y="5" width="24" height="14" rx="2" fill="${GOLD}"/><rect x="7" y="8" width="18" height="8" rx="1.2" fill="${CREAM}"/><circle cx="11.5" cy="12" r="2.1" fill="${RED}"/><path d="M16 10.6h6M16 13.4h4" stroke-width="1.4"/>`,

  // ----------------------------------------------------------------- staff
  chef: bust({ ...guestLook(0), hairStyle: "short", hair: 0x3b2a3c, smile: "smile" }, "chef", [-34.7, -90.1, 74]),
  waiter: bust({ ...guestLook(7), hairStyle: "short", hair: 0x4a2f24, smile: "smile" }, "waiter"),

  // ---------------------------------------------------------------- dishes
  es_teh: `<path d="M9 7h14l-2 20a1.5 1.5 0 0 1-1.5 1.3h-7A1.5 1.5 0 0 1 11 27Z" fill="#eef7fc"/><path d="M10.4 12.5h11.2L20.2 27a.8.8 0 0 1-.8.7h-6.8a.8.8 0 0 1-.8-.7Z" fill="#d1842f" stroke="none"/><rect x="12.4" y="14" width="3.6" height="3.6" rx="0.9" fill="#ffffff" fill-opacity="0.75" stroke="none" transform="rotate(-12 14.2 15.8)"/><rect x="16.4" y="17.6" width="3.2" height="3.2" rx="0.9" fill="#ffffff" fill-opacity="0.65" stroke="none" transform="rotate(10 18 19.2)"/>${bar("M18.5 14 22.5 3", RED, 1.8)}<path d="M9 7h14l-2 20a1.5 1.5 0 0 1-1.5 1.3h-7A1.5 1.5 0 0 1 11 27Z"/>`,
  nasi_goreng: `${plate()}<path d="M7 20.4c0-5 4-8 9-8s9 3 9 8c-3 1.5-6 2-9 2s-6-.5-9-2Z" fill="#e0a148"/><circle cx="11" cy="18" r=".8" fill="#f6cf86" stroke="none"/><circle cx="20.5" cy="18.4" r=".8" fill="#f6cf86" stroke="none"/><circle cx="16" cy="19.4" r=".8" fill="#f6cf86" stroke="none"/><path d="M11 13.6c0-2.5 2.5-3.5 4.5-2.5 2-1.2 5 0 4.5 2.5.6 2-1.4 3.5-4 3.2-2.8.3-5.5-1.2-5-3.2Z" fill="#ffffff"/><circle cx="15.6" cy="13.4" r="1.9" fill="${GOLD}"/><circle cx="24.6" cy="22" r="2" fill="${LEAF}"/>`,
  kopi_susu: `<ellipse cx="15" cy="27" rx="11" ry="2.6" fill="${CREAM_D}"/><path d="M22 14h2a3 3 0 0 1 0 6h-2.4"/><path d="M7 12h15v8a6 6 0 0 1-6 6h-3a6 6 0 0 1-6-6Z" fill="#ffffff"/><ellipse cx="14.5" cy="12" rx="7.5" ry="2" fill="#c08a5a"/><path d="M7.3 17.2h14.4" stroke="${RED}" stroke-width="1.6"/><path d="M12 8.2c0-1.5 1.5-2 1.5-3.5M17 8.2c0-1.5 1.5-2 1.5-3.5" stroke-opacity="0.55" stroke-width="1.3"/>`,
  mie_goreng: `${plate()}<path d="M6.5 20c0-4.5 4-7.5 9.5-7.5S25.5 15.5 25.5 20c-3 1.6-6.4 2.2-9.5 2.2s-6.5-.6-9.5-2.2Z" fill="#e8b04f"/><path d="M9 18.2c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0" stroke="#b97a2a" stroke-width="1.2"/><path d="M10.2 15.6c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0" stroke="#b97a2a" stroke-width="1.2"/><circle cx="12" cy="13.8" r="1.3" fill="${LEAF_D}"/><circle cx="20.4" cy="14.8" r="1.3" fill="${RED}"/>`,
  bakso: `<ellipse cx="16" cy="15" rx="12" ry="3.2" fill="#e7c38f"/><circle cx="11.6" cy="13.6" r="3" fill="#9a6a45"/><circle cx="18.6" cy="13" r="3.2" fill="#9a6a45"/><circle cx="15" cy="11.4" r="2.8" fill="#a8774f"/><circle cx="22.4" cy="14.4" r="1" fill="${LEAF_D}" stroke="none"/>${bowl()}`,
  gado_gado: `${plate()}<path d="M6 19.6c0-3 3-5 6-4 1-3 5-4 8-2 3-1 6 1 6 4 0 2-4 3-10 3S6 21.6 6 19.6Z" fill="${LEAF}"/><rect x="9" y="11.4" width="4.4" height="4.4" rx="1" fill="#f3d27a"/><path d="M17.6 13.6a3.6 3.6 0 0 1 7.2 0Z" fill="#ffffff"/><circle cx="21.2" cy="12.6" r="1.2" fill="${GOLD}" stroke="none"/><path d="M9 17.6c2-1.5 4 .5 7-.5s5 .5 6.5-.5c-.5 2-3 3-6.5 3S9 19.6 9 17.6Z" fill="#b9773a"/><circle cx="24.4" cy="21" r="3.2" fill="#fbeec8"/>`,
  soto_ayam: `<ellipse cx="16" cy="15" rx="12" ry="3.2" fill="#f2c443"/><path d="M9.5 14.4l3-.6M14 15.8l3.6-.4M19 13.8l3 .5" stroke="#fff2d6" stroke-width="1.6"/><path d="M14 14.2a3 3 0 0 1 6 0Z" fill="#ffffff"/><circle cx="17" cy="13.4" r=".9" fill="${GOLD_D}" stroke="none"/><path d="M22.5 9.5a4 4 0 0 1 4 4h-4Z" fill="${LEAF}"/>${bowl("#ffffff", RED)}`,
  sate_ayam: `${plate(24, 13, 5)}<path d="M22.5 24.6c1.5-1 3.5-.8 4.2.4-1 1.2-3.2 1.4-4.2-.4Z" fill="#b9773a"/>${bar("M4.5 20.5 27.5 10", WOOD, 1.2)}${bar("M4.5 26 27.5 15.5", WOOD, 1.2)}${[
    [11.2, 17.4],
    [15.8, 15.3],
    [20.4, 13.2],
    [11.2, 22.9],
    [15.8, 20.8],
    [20.4, 18.7],
  ]
    .map(([x, y]) => `<rect x="${(x ?? 0) - 2.2}" y="${(y ?? 0) - 2.2}" width="4.4" height="4.4" rx="1.3" fill="#b3622f" transform="rotate(-24 ${x} ${y})"/>`)
    .join("")}`,
  martabak: `<path d="M5 16v5l11 5v-5Z" fill="#d99a3c"/><path d="M16 21v5l11-5v-5Z" fill="#c98a30"/><path d="M5 16 16 11l11 5-11 5Z" fill="#f3c66b"/><path d="M5 18.6l11 5M16 23.6l11-5" stroke="#6b3f22" stroke-width="1.5"/><path d="M10.6 15.6l1.6-.6M14.8 13.8l1.6.6M19.2 15.8l-1.4.8M15.4 17.6l1.4.4" stroke="#6b3f22" stroke-width="1.3"/>`,
  rendang: `<ellipse cx="16" cy="21" rx="13" ry="6.2" fill="${LEAF_D}"/><ellipse cx="16" cy="21" rx="10.6" ry="4.6" fill="${LEAF}" stroke="none"/>${[
    [11, 19.6],
    [16.6, 18.2],
    [21.4, 20.4],
    [15, 22.2],
  ]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${BROWN}"/><circle cx="${(x ?? 0) - 0.9}" cy="${(y ?? 0) - 0.9}" r="0.9" fill="#a0582c" stroke="none"/>`)
    .join("")}<path d="M21.5 12.4c2.2 0 3.8 1 4.4 2.6-1.6-.5-3.2 0-4.4.6Z" fill="${RED}"/>`,

  // ------------------------------------------------------------------ shop
  starter: `<path d="M8 14H6.4v8H8M24 14h1.6v8H24"/><path d="M13 7V5.6a3 3 0 0 1 6 0V7"/><path d="M8 12a8 6 0 0 1 16 0v13a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3Z" fill="${RED}"/><rect x="11" y="17.5" width="10" height="7.5" rx="2" fill="${RED_D}"/><rect x="14.6" y="16" width="2.8" height="3" rx=".7" fill="${GOLD}"/>`,
  night_shift: `<path d="M23.5 20.5A10.2 10.2 0 1 1 11.5 6a8.2 8.2 0 0 0 12 14.5Z" fill="${GOLD}"/><path d="${starPath(24, 8, 3.6, 1.6)}" fill="#fff3b0"/><path d="${starPath(27, 15.5, 2.2, 1)}" fill="#fff3b0"/>`,
  tip_magnet: `<path d="M7 7h6v9a3 3 0 0 0 6 0V7h6v9a9 9 0 0 1-18 0Z" fill="${RED}"/><rect x="7" y="7" width="6" height="4" fill="${STEEL}"/><rect x="19" y="7" width="6" height="4" fill="${STEEL}"/><circle cx="16" cy="5" r="2.6" fill="${GOLD}"/><path d="M5 3.6 3.4 2.4M27 3.6l1.6-1.2" stroke-width="1.3"/>`,
  money_bag: `<path d="M10.5 11.5C6.5 14.5 4.5 18.5 4.5 22c0 4.4 4.4 6.2 11.5 6.2S27.5 26.4 27.5 22c0-3.5-2-7.5-6-10.5Z" fill="#c9a06a"/><path d="M12 11.5c-1-2-2-4-1-5.6 2 1 3.4 1 5 0 1.6 1 3 1 5 0 1 1.6 0 3.6-1 5.6Z" fill="#c9a06a"/>${bar("M11 11.6h10", RED, 1.6)}<circle cx="16" cy="20.6" r="4.6" fill="${GOLD}"/><path d="M16 18v5.2" stroke="${GOLD_D}" stroke-width="1.6"/>`,

  // ----------------------------------------------------------------- daily
  gift: `<rect x="6" y="15.6" width="20" height="12.4" rx="1.4" fill="${RED}"/><rect x="4" y="11" width="24" height="5" rx="1.2" fill="${RED_D}"/><rect x="14" y="11" width="4" height="17" fill="${GOLD}"/><path d="M16 11c-2-4-7-5-7-2 0 2 3 2 7 2 4 0 7 0 7-2 0-3-5-2-7 2Z" fill="${GOLD}"/>`,
  coins: `${[22, 18, 14]
    .map(
      (y) =>
        `<path d="M7 ${y}v3a7 2.6 0 0 0 14 0v-3" fill="${GOLD_D}"/><ellipse cx="14" cy="${y}" rx="7" ry="2.6" fill="${GOLD}"/>`,
    )
    .join("")}<circle cx="23" cy="21" r="5.2" fill="${GOLD}"/><circle cx="23" cy="21" r="3.2" stroke="${GOLD_D}" stroke-width="1.3"/>`,

  // the money coin in the top bar
  coin: `<circle cx="16" cy="16" r="12.5" fill="${GOLD}" stroke-width="2"/><circle cx="16" cy="16" r="8.4" stroke="${GOLD_D}" stroke-width="2"/><path d="M10.4 11.6a7 7 0 0 1 4.6-3" stroke="#fff7d6" stroke-width="2.2"/>`,

  // -------------------------------------------------------- land and goals
  plot: `<path d="M4 17v3l12 6v-3Z" fill="#a9784e"/><path d="M16 23v3l12-6v-3Z" fill="${WOOD_D}"/><path d="M16 11 28 17 16 23 4 17Z" fill="${LEAF}"/>${bar("M16 17V7.6", WOOD_D, 1.4)}<rect x="11.4" y="4" width="9.2" height="5.6" rx="1" fill="${CREAM}"/><path d="M13.6 6.8h4.8" stroke="${RED}" stroke-width="1.6"/>`,
  flag: `<path d="M5 28h9"/>${bar("M8.6 27.6V4.4", WOOD_D, 1.4)}<path d="M9.6 5h15.2l-3.4 5 3.4 5H9.6Z" fill="${RED}"/><path d="${starPath(16, 10, 2.8, 1.2)}" fill="${GOLD}" stroke-width="1"/>`,

  // ---------------------------------------------------------------- owners
  pria: bust(owner({ skin: 0xf8cba6, hair: 0x3b2a3c, hairStyle: "peci", shirt: 0xc0623a, pattern: "batik", iris: 0x8a5232, lashes: false }), "guest"),
  wanita: bust(owner({ skin: 0xf8cba6, hairStyle: "hijab", hijab: 0xef7f9b, shirt: 0xfdf6ea, iris: 0x8a5232, lashes: true, smile: "open" }), "guest"),

  // ------------------------------------------------------------ landmarks
  kemang: `<path d="M7 25C6 15 12 7 25 7c0 13-8 19-18 18Z" fill="${LEAF}"/><path d="M7 25 19 13"/><path d="M12 20l-.4-4M15.4 16.6l4 .4" stroke-width="1.2"/>`,
  monas: `<path d="M6 27.5h20l-2-4H8Z" fill="${CREAM_D}"/><path d="M10 23.5h12l-2-4h-8Z" fill="${CREAM}"/><path d="M14.5 19.5 15 8.5h2l.5 11Z" fill="${CREAM}"/><path d="M16 3c1.6 1.5 2.6 3 2.6 4.5a2.6 2.6 0 0 1-5.2 0c0-1.5 1-3 2.6-4.5Z" fill="${GOLD}"/>`,
  // the old Stadhuis (Museum Fatahillah): long white front, red roof, central cupola
  kotatua: `<path d="M13.6 9.4V6.6h4.8v2.8" fill="${CREAM}"/><path d="M13.6 6.6a2.4 2.2 0 0 1 4.8 0Z" fill="${RED}"/><path d="M16 4.4V3"/><rect x="3" y="13.4" width="26" height="14.1" fill="${CREAM_D}"/><path d="M2 13.4 16 9l14 4.4Z" fill="${RED}"/>${[5.4, 9.8, 19, 23.4]
    .map((x) => `<rect x="${x}" y="15.8" width="2.8" height="3.6" rx=".5" fill="${SKY_D}"/><rect x="${x}" y="21.6" width="2.8" height="3.6" rx=".5" fill="${SKY_D}"/>`)
    .join("")}<path d="M14 27.5v-6a2 2 0 0 1 4 0v6" fill="${WOOD_D}"/>`,
  ancol: `<path d="M10.5 28.5 16 13l5.5 15.5"/><path d="M8 28.5h16"/><circle cx="16" cy="13" r="9"/><path d="M7 13h18M16 4v18M9.6 6.6l12.8 12.8M22.4 6.6 9.6 19.4" stroke-width="1.1"/>${[
    [16, 4, RED],
    [25, 13, GOLD],
    [16, 22, SKY],
    [7, 13, LEAF],
  ]
    .map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="${c}"/>`)
    .join("")}<circle cx="16" cy="13" r="1.4" fill="${INK}" stroke="none"/>`,
  dago: `<rect x="14.4" y="21.5" width="3.2" height="6" rx=".6" fill="${WOOD_D}"/><path d="M16 3 24 13.5h-3.6L26 22H6l5.6-8.5H8Z" fill="${LEAF_D}"/><path d="M16 6.4 12 11.6h2.2" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1.2"/>`,
  braga: `<path d="M16 5C9 5 4 9.5 4 15.5S9 27 15 27c2 0 2.5-1.5 1.8-3-.8-1.7.2-3.5 2.2-3.5H22c3.5 0 6-2.3 6-5.5C28 9 22.5 5 16 5Z" fill="${CREAM_D}"/>${[
    [10, 12, RED],
    [15.4, 9, GOLD],
    [21.4, 10.4, SKY],
    [9.4, 18.4, LEAF],
  ]
    .map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2.1" fill="${c}"/>`)
    .join("")}`,
  lembang: `<path d="M16 11.4c-1-4 1-7 5-8 0 4-2 7-5 8Z" fill="${LEAF_D}"/><path d="M5.5 14h21c0 6.6-4.7 11.4-10.5 11.4S5.5 20.6 5.5 14Z" fill="${CREAM}"/><ellipse cx="16" cy="14" rx="10.5" ry="2.4" fill="#a9d36e"/><path d="M7 19h18" stroke="${LEAF}" stroke-width="1.6"/><path d="M12.6 25.6h6.8"/>`,
  // a becak: hooded passenger seat in front, the pedalling rider's frame behind
  malioboro: `${bar("M15 21.6h5.6l4.6 3", IRON, 1.2)}${bar("M20.6 21.6 22 15.2", IRON, 1.2)}${bar("M20 15.2h4.4", WOOD_D, 1.4)}<path d="M3.6 22V16.6A3.6 3.6 0 0 1 7.2 13H15v9Z" fill="${RED}"/><path d="M15 13V6.2C9.2 6.2 5 8.8 4.2 13Z" fill="${GOLD}"/><path d="M3.6 22H15" stroke-width="1.5"/><circle cx="8.4" cy="24.6" r="3.4" fill="${IRON}"/><circle cx="25.4" cy="24.6" r="3.4" fill="${IRON}"/><circle cx="8.4" cy="24.6" r="1" fill="${STEEL}" stroke="none"/><circle cx="25.4" cy="24.6" r="1" fill="${STEEL}" stroke="none"/>`,
  kraton: `<path d="M5 24 4 10.5l6 5 6-8.5 6 8.5 6-5L27 24Z" fill="${GOLD}"/><rect x="5" y="22.5" width="22" height="4.5" rx="1" fill="${GOLD_D}"/>${[10, 16, 22].map((x) => `<circle cx="${x}" cy="${x === 16 ? 17.6 : 19}" r="1.5" fill="${RED}"/>`).join("")}`,
  prambanan: `<path d="M5 27.5h22v-3.2H5Z" fill="#a99c8a"/><path d="M7 24.3h18l-2-5H9Z" fill="#c4b8a4"/><path d="M10 19.3h12l-1.5-5h-9Z" fill="#a99c8a"/><path d="M12.4 14.3h7.2L18 9.4h-4Z" fill="#c4b8a4"/><path d="M14 9.4h4l-2-6.4Z" fill="#a99c8a"/><rect x="14.5" y="20.6" width="3" height="3.7" rx=".6" fill="#6f6658"/>`,
  tunjungan: `<rect x="4" y="14" width="7" height="14" fill="${SKY}"/><rect x="11" y="7.5" width="8" height="20.5" fill="#8fc2ee"/><rect x="19" y="17" width="8.5" height="11" fill="${SKY_D}"/>${[
    [6, 17],
    [6, 21],
    [13.4, 11],
    [13.4, 15],
    [13.4, 19],
    [21.4, 20],
    [21.4, 23.4],
  ]
    .map(([x, y]) => `<rect x="${x}" y="${y}" width="2.4" height="2" rx=".4" fill="#fff3b0" stroke="none"/>`)
    .join("")}`,
  perak: `${bar("M16 8.6V27", "#4f7fc2", 2)}${bar("M11 12.4h10", "#4f7fc2", 2)}${bar("M5.4 19.4c0 5 4.8 8 10.6 8s10.6-3 10.6-8", "#4f7fc2", 2)}<circle cx="16" cy="6" r="2.6" fill="${CREAM}"/>`,
  kenjeran: `<path d="M3 26.4c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0 4 1.5 6 0" stroke="${SKY}" stroke-width="1.6"/><path d="M3 13.6c3 0 5-5 6.6-6.2 3 7 9.4 7 12.8 0C24 8.6 26 13.6 29 13.6" stroke-width="1.2"/><rect x="8" y="6.4" width="3.2" height="15.6" rx=".8" fill="${RED}"/><rect x="20.8" y="6.4" width="3.2" height="15.6" rx=".8" fill="${RED}"/>${bar("M3 20.6h26", STEEL, 1.8)}`,
  seminyak: `<path d="M3 27.5c4-3 9-4.6 13-4.6s9 1.6 13 4.6Z" fill="#f5dfa6"/>${bar("M16 14.4 14 26", WOOD_D, 1.3)}<path d="M5 14.4a11 8.4 0 0 1 22 0Z" fill="${TEAL}"/><path d="M16 6c-2 2.2-3.4 5-3.8 8.4h7.6C19.4 11 18 8.2 16 6Z" fill="${CREAM}" stroke="none"/><path d="M5 14.4a11 8.4 0 0 1 22 0Z"/><circle cx="25" cy="6" r="2.4" fill="${GOLD}"/>`,
  // Tegallalang rice terraces: curved steps around a green hill
  ubud: `<circle cx="24.4" cy="7" r="3" fill="${GOLD}"/><path d="M3 27.5C5 17.6 10 11.6 16 11.6s11 6 13 15.9Z" fill="${LEAF}"/><path d="M5.4 22.4c3.2-1.6 6.8-2.4 10.6-2.4s7.4.8 10.6 2.4" stroke="${LEAF_D}" stroke-width="1.4"/><path d="M8.4 17.4c2.4-1.1 5-1.6 7.6-1.6s5.2.5 7.6 1.6" stroke="${LEAF_D}" stroke-width="1.4"/><path d="M3.8 25.4c3.8-1.6 7.8-2.4 12.2-2.4s8.4.8 12.2 2.4" stroke="#a5d86a" stroke-width="1.2"/><path d="M3 27.5C5 17.6 10 11.6 16 11.6s11 6 13 15.9Z"/><path d="M3 27.5h26"/>`,
  uluwatu: `<path d="M16 8.4V5.4M9.4 10.8 7.8 8.8M22.6 10.8l1.6-2" stroke="${GOLD_D}" stroke-width="1.6"/><path d="M8 20a8 8 0 0 1 16 0Z" fill="#f39a3c"/><path d="M3 20h26v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" fill="${SKY}"/><path d="M6.5 23.4h5M15 25.4h7" stroke="#ffffff" stroke-width="1.4"/><path d="M3 28V14.6c3 0 4.2 2 5 5.2L9 28Z" fill="#a9784e"/>`,

  // Cosmetic shop items (Phase 1)
  decor_neon: `<rect x="6" y="8" width="20" height="16" rx="2" fill="#1a1a2e"/><path d="M10 12h12M10 16h12M10 20h12" stroke="#00f5ff" stroke-width="2" stroke-linecap="round"/><circle cx="24" cy="10" r="2" fill="#ff00ff"/><circle cx="8" cy="22" r="2" fill="#00ff00"/>`,
  decor_retro: `<circle cx="16" cy="16" r="10" fill="#ff6b35"/><circle cx="16" cy="16" r="7" fill="#f7931e"/><circle cx="16" cy="16" r="4" fill="#ffc845"/><rect x="14.5" y="8" width="3" height="4" fill="#8b4513"/><rect x="10" y="20" width="3" height="6" rx="1.5" fill="#8b4513"/><rect x="19" y="20" width="3" height="6" rx="1.5" fill="#8b4513"/>`,
  decor_minimalist: `<rect x="8" y="8" width="16" height="16" rx="1" fill="none" stroke="#333" stroke-width="1.5"/><rect x="10" y="10" width="5" height="5" fill="#e0e0e0"/><rect x="17" y="10" width="5" height="5" fill="#bdbdbd"/><rect x="10" y="17" width="5" height="5" fill="#9e9e9e"/><rect x="17" y="17" width="5" height="5" fill="#757575"/>`,
  outfit_batik: `<path d="M16 6v20M10 10l12 12M22 10L10 22" stroke="#8b4513" stroke-width="1.2"/><circle cx="10" cy="10" r="1.5" fill="#d4a574"/><circle cx="16" cy="16" r="1.5" fill="#d4a574"/><circle cx="22" cy="22" r="1.5" fill="#d4a574"/><circle cx="22" cy="10" r="1.5" fill="#d4a574"/><circle cx="10" cy="22" r="1.5" fill="#d4a574"/><path d="M8 8h16v16H8z" fill="none" stroke="#6d4c41" stroke-width="1.5"/>`,
  sign_animated: `<rect x="6" y="10" width="20" height="10" rx="2" fill="#ff5722"/><path d="M10 13h3v5h-3zM15 13h1.5v5H15zM18 13h3l-1.5 2.5L21 18h-3l1.5-2.5z" fill="#fff"/><path d="M8 20l2-2h12l2 2" stroke="#ff5722" stroke-width="2"/><circle cx="26" cy="8" r="1.5" fill="#ffd700"><animate attributeName="opacity" values="1;0.3;1" dur="1s" repeatCount="indefinite"/></circle>`,
};

/** Every illustration id, for previews and coverage tests. */
export const ART_IDS = Object.keys(ART) as ArtId[];

export function hasArt(id: string): id is ArtId {
  return Object.prototype.hasOwnProperty.call(ART, id);
}

/** Inline SVG for an illustration; decorative (aria-hidden) — the card's title names it. */
export function art(id: ArtId, cls = "art"): string {
  return `<svg class="${cls}" viewBox="0 0 32 32" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ART[id]}</svg>`;
}
