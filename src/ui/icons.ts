/**
 * HUD chrome icons: Juragan's own duotone set (drawn for this game, not a
 * stock pack). 24×24 grid, 1.8 rounded outline in `currentColor`, plus a
 * soft "duo" fill that CSS can recolour (active dock tabs fill gold).
 * Motifs come from the warung world: a striped awning for the shop, a chef's
 * hat for staff, a noodle bowl for the menu, a mission flag for goals.
 *
 * Every item the panels list (rooms, staff, dishes, plots, branches, shop
 * items) has its own glyph in the same style, named by the item's id, and its
 * own colour in ICON_HUES.
 *
 * Preview every icon on one sheet: /dev/icons.html (dev server only).
 */

import type { BranchId, DishId, FacilityId, LotNumber, StaffRole } from "@game/tycoon/data";
import type { ShopItemId } from "@game/tycoon/shop";

type ChromeIcon =
  | "build"
  | "staff"
  | "menu"
  | "land"
  | "map"
  | "goals"
  | "gift"
  | "shop"
  | "settings"
  | "close"
  | "guests"
  | "pin"
  | "lock"
  | "eye"
  | "flame"
  | "user"
  | "check"
  | "cloud"
  | "sound"
  | "soundOff"
  | "music"
  | "musicOff"
  | "star"
  | "moon"
  | "sun"
  | "flask"
  | "arrive"
  | "seat"
  | "bell"
  | "design"
  | "copy"
  | "trash"
  | "trophy"
  | "chart"
  | "coin"
  | "clock"
  | "warn"
  | "info"
  | "box"
  | "bank"
  | "phone"
  | "clipboard"
  | "megaphone"
  | "sos"
  | "ban"
  | "door"
  | "rain"
  | "storm"
  | "wave"
  | "smile"
  | "grin"
  | "angry"
  | "pria"
  | "wanita";

/** Panel items: each one's icon is named by its id. */
export type ItemIcon = FacilityId | StaffRole | DishId | `lot${LotNumber}` | BranchId | ShopItemId | "coins";

export type IconName = ChromeIcon | ItemIcon;

interface Glyph {
  /** Filled shapes under the outline (tinted by CSS). */
  readonly duo?: string;
  /** Outline strokes. */
  readonly line: string;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

/** A gear with `teeth` teeth around (cx, cy), as one closed path. */
function gearPath(cx: number, cy: number, outer: number, inner: number, teeth: number): string {
  const pts: string[] = [];
  const step = (Math.PI * 2) / teeth;
  const half = step * 0.2;
  for (let i = 0; i < teeth; i++) {
    const a = i * step - Math.PI / 2;
    for (const [ang, rad] of [
      [a - half * 1.7, inner],
      [a - half, outer],
      [a + half, outer],
      [a + half * 1.7, inner],
    ] as const) {
      pts.push(`${r2(cx + Math.cos(ang) * rad)} ${r2(cy + Math.sin(ang) * rad)}`);
    }
  }
  return `M${pts.join("L")}Z`;
}

/** A `points`-pointed star around (cx, cy), as one closed path. */
export function starPath(cx: number, cy: number, outer: number, inner: number, points = 5): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const rad = i % 2 === 0 ? outer : inner;
    pts.push(`${r2(cx + Math.cos(a) * rad)} ${r2(cy + Math.sin(a) * rad)}`);
  }
  return `M${pts.join("L")}Z`;
}

const GEAR = gearPath(12, 12, 9.6, 7.4, 8);
const STAR = starPath(12, 12.6, 9.6, 4.4);
const SPEAKER = "M4 9.5h3.2L12 5v14l-4.8-4.5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z";
const NOTES = '<circle cx="7" cy="17.5" r="2.6"/><circle cx="17" cy="15.5" r="2.6"/>';
const PERSON = '<circle cx="12" cy="7.8" r="3.8"/><path d="M4.5 20.5a7.5 7 0 0 1 15 0Z"/>';

/** A plot of land (as on the Land tab) with a stake sign carrying its lot number. */
function lotGlyph(n: LotNumber): Glyph {
  const plot = '<path d="m12 12.5 9 4.5-9 4.5-9-4.5Z"/>';
  const sign = '<rect x="6.5" y="2.5" width="11" height="7.5" rx="1.4"/>';
  const digit = `<text x="12" y="8.6" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="6.2" font-weight="800" fill="currentColor" stroke="none">${n}</text>`;
  return { duo: plot + sign, line: `${plot}<path d="M12 17V10"/>${sign}${digit}` };
}

const GLYPHS: Readonly<Record<IconName, Glyph>> = {
  // --- status and message icons (used where text carried an emoji) ---
  warn: { duo: '<path d="M12 3.5 22 20.5H2Z"/>', line: '<path d="M12 3.5 22 20.5H2Z"/><path d="M12 10v4.5"/><path d="M12 17.6v.1"/>' },
  info: { duo: '<circle cx="12" cy="12" r="9"/>', line: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.6v.1"/>' },
  box: { duo: '<path d="m3.5 7.5 8.5-4 8.5 4v9l-8.5 4-8.5-4Z"/>', line: '<path d="m3.5 7.5 8.5-4 8.5 4v9l-8.5 4-8.5-4Z"/><path d="m3.5 7.5 8.5 4 8.5-4"/><path d="M12 11.5v9"/>' },
  bank: { duo: '<path d="M3 9.5 12 4l9 5.5Z"/>', line: '<path d="M3 9.5 12 4l9 5.5Z"/><path d="M5.5 12v5.5M10 12v5.5M14 12v5.5M18.5 12v5.5"/><path d="M3 20.5h18"/>' },
  phone: { duo: '<rect x="7" y="2.8" width="10" height="18.4" rx="2.2"/>', line: '<rect x="7" y="2.8" width="10" height="18.4" rx="2.2"/><path d="M10.8 18.2h2.4"/>' },
  clipboard: { duo: '<rect x="5" y="4.5" width="14" height="17" rx="2"/>', line: '<rect x="5" y="4.5" width="14" height="17" rx="2"/><path d="M9 4.5V3.2h6v1.3"/><path d="M8.5 10.5h7M8.5 14h7M8.5 17.5h4"/>' },
  megaphone: { duo: '<path d="M3.5 10v4h3l8 4.5v-13L6.5 10Z"/>', line: '<path d="M3.5 10v4h3l8 4.5v-13L6.5 10Z"/><path d="M18.5 9.5a4 4 0 0 1 0 5"/><path d="m6.5 14 1.2 5"/>' },
  sos: { duo: '<circle cx="12" cy="12" r="9"/>', line: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.6"/><path d="m5.6 5.6 3.9 3.9M18.4 5.6l-3.9 3.9M5.6 18.4l3.9-3.9M18.4 18.4l-3.9-3.9"/>' },
  ban: { duo: '<circle cx="12" cy="12" r="9"/>', line: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6 18.4 18.4"/>' },
  door: { duo: '<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21Z"/>', line: '<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21"/><path d="M3.5 21h17"/><path d="M14.2 12v.1"/>' },
  rain: { duo: '<path d="M7 15.5a4.2 4.2 0 0 1-.4-8.4A5.6 5.6 0 0 1 17.4 8a3.8 3.8 0 0 1-.4 7.5Z"/>', line: '<path d="M7 15.5a4.2 4.2 0 0 1-.4-8.4A5.6 5.6 0 0 1 17.4 8a3.8 3.8 0 0 1-.4 7.5Z"/><path d="m8.5 18.5-1 2M12.5 18.5l-1 2M16.5 18.5l-1 2"/>' },
  storm: { duo: '<path d="M7 15.5a4.2 4.2 0 0 1-.4-8.4A5.6 5.6 0 0 1 17.4 8a3.8 3.8 0 0 1-.4 7.5Z"/>', line: '<path d="M7 15.5a4.2 4.2 0 0 1-.4-8.4A5.6 5.6 0 0 1 17.4 8a3.8 3.8 0 0 1-.4 7.5Z"/><path d="m12.8 14.5-2.6 4h3.6l-2.4 3.5"/>' },
  wave: { line: '<path d="M2.5 8c2-2 3.5-2 5.5 0s3.5 2 5.5 0 3.5-2 5.5 0"/><path d="M2.5 13c2-2 3.5-2 5.5 0s3.5 2 5.5 0 3.5-2 5.5 0"/><path d="M2.5 18c2-2 3.5-2 5.5 0s3.5 2 5.5 0 3.5-2 5.5 0"/>' },
  smile: { duo: '<circle cx="12" cy="12" r="9"/>', line: '<circle cx="12" cy="12" r="9"/><path d="M9 10v.1M15 10v.1"/><path d="M8.5 14.3a4.2 4.2 0 0 0 7 0"/>' },
  grin: { duo: '<circle cx="12" cy="12" r="9"/>', line: '<circle cx="12" cy="12" r="9"/><path d="M9 9.6v.1M15 9.6v.1"/><path d="M8 13.5h8a4 4 0 0 1-8 0Z"/>' },
  angry: { duo: '<circle cx="12" cy="12" r="9"/>', line: '<circle cx="12" cy="12" r="9"/><path d="m7.5 8.3 3 1.6M16.5 8.3l-3 1.6"/><path d="M8.5 16.5a4.2 4.2 0 0 1 7 0"/>' },
  pria: {
    // male: head + shoulders silhouette
    duo: '<circle cx="12" cy="7" r="3.5"/><path d="M4 12.5a8 8 0 0 1 16 0v9h-16Z"/>',
    line: '<circle cx="12" cy="7" r="3.5"/><path d="M4 12.5a8 8 0 0 1 16 0v9H4Z"/><path d="M8 20v2M16 20v2"/><path d="M12 20v2"/>',
  },
  wanita: {
    // female: head + dress silhouette
    duo: '<circle cx="12" cy="7" r="3.5"/><path d="M5 12.5a7 7 0 0 1 14 0l-2 3v8.5h-10V15.5Z"/>',
    line: '<circle cx="12" cy="7" r="3.5"/><path d="M5 12.5a7 7 0 0 1 14 0l-2 3v8.5h-10V15.5Z"/><path d="M9 15.5 7 22M15 15.5l2 6.5"/>',
  },
  // --- dock ---
  build: {
    // claw hammer: a block head across the top of a diagonal handle
    duo: '<rect x="10.6" y="4.8" width="12" height="5.4" rx="1.3" transform="rotate(45 16.6 7.5)"/>',
    line: '<rect x="10.6" y="4.8" width="12" height="5.4" rx="1.3" transform="rotate(45 16.6 7.5)"/><path d="M14.4 9.7 4.2 19.9"/>',
  },
  staff: {
    // chef's toque
    duo: '<path d="M7 13.6a3.6 3.6 0 0 1-.4-7.2 5.4 5.4 0 0 1 10.8 0 3.6 3.6 0 0 1-.4 7.2Z"/>',
    line: '<path d="M7 13.6a3.6 3.6 0 0 1-.4-7.2 5.4 5.4 0 0 1 10.8 0 3.6 3.6 0 0 1-.4 7.2"/><path d="M7 13.6V19a1.4 1.4 0 0 0 1.4 1.4h7.2A1.4 1.4 0 0 0 17 19v-5.4"/><path d="M7 16.6h10"/>',
  },
  menu: {
    // noodle bowl with chopsticks and steam
    duo: '<path d="M3 11.5h18a9 7.8 0 0 1-18 0Z"/>',
    line: '<path d="M3 11.5h18a9 7.8 0 0 1-18 0Z"/><path d="M9 20.8h6"/><path d="m13.5 9.5 7-7"/><path d="m16.2 10 5.3-5.3"/><path d="M7.5 8.5c0-1.4 1.2-1.6 1.2-3"/><path d="M10.8 8.5c0-1.4 1.2-1.6 1.2-3"/>',
  },
  land: {
    // an isometric plot with a stake flag
    duo: '<path d="m12 9 9 4.8-9 4.8-9-4.8Z"/>',
    line: '<path d="m12 9 9 4.8-9 4.8-9-4.8Z"/><path d="M3 13.8v2.2l9 4.8 9-4.8v-2.2"/><path d="M12 13.8V3l5 2-5 2"/>',
  },
  map: {
    duo: '<path d="m9 4 6 2.6v14L9 18Z"/>',
    line: '<path d="M3 6.6 9 4l6 2.6L21 4v13.4l-6 2.6-6-2.6-6 2.6Z"/><path d="M9 4v14"/><path d="M15 6.6v14"/>',
  },
  goals: {
    // mission flag
    duo: '<path d="M5.5 4h12.5l-2.8 4.4 2.8 4.4H5.5Z"/>',
    line: '<path d="M5.5 21.5V3"/><path d="M5.5 4h12.5l-2.8 4.4 2.8 4.4H5.5"/>',
  },
  gift: {
    duo: '<rect x="4.5" y="12.5" width="15" height="8.5" rx="1.2"/>',
    line: '<rect x="3" y="8.5" width="18" height="4" rx="1.2"/><path d="M4.5 12.5V20a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-7.5"/><path d="M12 8.5V21"/><path d="M12 8.5C10.6 5.4 6.8 4.4 6.8 6.8c0 1.4 2.4 1.7 5.2 1.7 2.8 0 5.2-.3 5.2-1.7 0-2.4-3.8-1.4-5.2 1.7"/>',
  },
  shop: {
    // a warung front: striped awning over the counter
    duo: '<path d="M3 9 4.6 3.5h14.8L21 9Z"/>',
    line: '<path d="M3 9 4.6 3.5h14.8L21 9"/><path d="M3 9a2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0"/><path d="M9.6 3.5 9 9"/><path d="M14.4 3.5 15 9"/><path d="M4.6 12v8.5h14.8V12"/><path d="M10 20.5V16h4v4.5"/>',
  },
  // --- chrome ---
  settings: {
    duo: `<path fill-rule="evenodd" d="${GEAR}M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6Z"/>`,
    line: `<path d="${GEAR}"/><circle cx="12" cy="12" r="3"/>`,
  },
  close: { line: '<path d="M6.5 6.5 17.5 17.5"/><path d="M17.5 6.5 6.5 17.5"/>' },
  guests: { duo: PERSON, line: PERSON },
  user: { duo: PERSON, line: PERSON },
  pin: {
    duo: '<path d="M12 21.5s7-6.2 7-11.6a7 7 0 0 0-14 0c0 5.4 7 11.6 7 11.6Z"/>',
    line: '<path d="M12 21.5s7-6.2 7-11.6a7 7 0 0 0-14 0c0 5.4 7 11.6 7 11.6Z"/><circle cx="12" cy="9.8" r="2.6"/>',
  },
  lock: {
    duo: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.2"/>',
    line: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.2"/><path d="M7.5 10.5V7.8a4.5 4.5 0 0 1 9 0v2.7"/><path d="M12 14.6v2.4"/>',
  },
  eye: {
    duo: '<circle cx="12" cy="12" r="3.2"/>',
    line: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3.2"/>',
  },
  flame: {
    duo: '<path d="M12 21.5a6.5 6.5 0 0 1-6.5-6.5c0-3.6 2.6-5.4 3.4-8.4C11 8.2 11.6 9.6 11.6 11c1.4-1.6 1.8-5.2.8-8.5 4.4 2.4 6.1 7.4 6.1 12.5a6.5 6.5 0 0 1-6.5 6.5Z"/>',
    line: '<path d="M12 21.5a6.5 6.5 0 0 1-6.5-6.5c0-3.6 2.6-5.4 3.4-8.4C11 8.2 11.6 9.6 11.6 11c1.4-1.6 1.8-5.2.8-8.5 4.4 2.4 6.1 7.4 6.1 12.5a6.5 6.5 0 0 1-6.5 6.5Z"/><path d="M12 21.5c-1.7 0-3-1.3-3-3 0-1.8 1.6-2.4 2.2-4 1.6 1 3.8 2.2 3.8 4a3 3 0 0 1-3 3Z"/>',
  },
  check: {
    duo: '<circle cx="12" cy="12" r="9.5"/>',
    line: '<circle cx="12" cy="12" r="9.5"/><path d="m7.8 12.2 2.8 2.8 5.6-5.8"/>',
  },
  cloud: {
    duo: '<path d="M7 19a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.2 4.9 4.9 0 0 1 17.5 19Z"/>',
    line: '<path d="M7 19a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.2 4.9 4.9 0 0 1 17.5 19Z"/>',
  },
  sound: { duo: `<path d="${SPEAKER}"/>`, line: `<path d="${SPEAKER}"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.2 6.3a8 8 0 0 1 0 11.4"/>` },
  soundOff: { duo: `<path d="${SPEAKER}"/>`, line: `<path d="${SPEAKER}"/><path d="m16 9.5 5 5"/><path d="m21 9.5-5 5"/>` },
  music: { duo: NOTES, line: `${NOTES}<path d="M9.6 17.5V5.2l10-2v12.3"/><path d="m9.6 8.8 10-2"/>` },
  musicOff: { duo: NOTES, line: `${NOTES}<path d="M9.6 17.5V5.2l10-2v12.3"/><path d="m3 3 18 18"/>` },
  star: { duo: `<path d="${STAR}"/>`, line: `<path d="${STAR}"/>` },
  moon: {
    duo: '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1Z"/>',
    line: '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1Z"/><path d="m17 3.5.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5Z"/>',
  },
  sun: {
    duo: '<circle cx="12" cy="12" r="4.5"/>',
    line: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  },
  flask: {
    duo: '<path d="M6.3 15h11.4l2.4 4.6a1 1 0 0 1-.9 1.4H4.8a1 1 0 0 1-.9-1.4Z"/>',
    line: '<path d="M9.5 3v6.2L3.9 19.6a1 1 0 0 0 .9 1.4h14.4a1 1 0 0 0 .9-1.4L14.5 9.2V3"/><path d="M8 3h8"/><path d="M6.3 15h11.4"/>',
  },
  // --- staff flow chart ---
  arrive: {
    // a door with an arrow walking in
    duo: '<path d="M13.5 3.5h5.5a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-5.5Z"/>',
    line: '<path d="M13.5 3.5h5.5a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-5.5"/><path d="M3.5 12h10"/><path d="m10 8.5 3.5 3.5-3.5 3.5"/>',
  },
  seat: {
    // a warung bench stool
    duo: '<rect x="4" y="9" width="16" height="4" rx="1.4"/>',
    line: '<rect x="4" y="9" width="16" height="4" rx="1.4"/><path d="M6.5 13v8"/><path d="M17.5 13v8"/><path d="M6.5 17.5h11"/>',
  },
  bell: {
    // the counter bell
    duo: '<path d="M4.5 16.5a7.5 7.5 0 0 1 15 0Z"/>',
    line: '<path d="M4.5 16.5a7.5 7.5 0 0 1 15 0Z"/><path d="M2.5 19.5h19"/><path d="M12 9V6.5"/><path d="M10 6.5h4"/>',
  },
  design: {
    // a paint roller: make the warung your own
    duo: '<rect x="3" y="3" width="15" height="6" rx="2"/>',
    line: '<rect x="3" y="3" width="15" height="6" rx="2"/><path d="M18 6h2a1.5 1.5 0 0 1 1.5 1.5v2.5a1.5 1.5 0 0 1-1.5 1.5h-8a1.5 1.5 0 0 0-1.5 1.5V15"/><rect x="9" y="15" width="3" height="6.5" rx="1"/>',
  },
  copy: {
    // two overlapping pages
    duo: '<rect x="8" y="4" width="10" height="14" rx="1.5"/>',
    line: '<rect x="5" y="7" width="10" height="14" rx="1.5"/><rect x="8" y="4" width="10" height="14" rx="1.5"/><path d="M12 10h4"/><path d="M12 13h4"/><path d="M12 16h4"/>',
  },
  trash: {
    // trash can
    duo: '<path d="M7 6h10a1 1 0 0 1 1 1v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1Z"/>',
    line: '<path d="M7 6h10a1 1 0 0 1 1 1v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1Z"/><path d="M10 3V2"/><path d="M14 3V2"/><path d="M7 3h10"/><path d="M10 9v8"/><path d="M14 9v8"/>',
  },
  // --- stats and analytics ---
  trophy: {
    // trophy cup
    duo: '<path d="M7 8.5V4h10v4.5a5 5 0 0 1-10 0Z"/>',
    line: '<path d="M7 8.5V4h10v4.5a5 5 0 0 1-10 0Z"/><path d="M12 13.5V17"/><rect x="8.5" y="17" width="7" height="3.5" rx="1"/><path d="M7 4H4.5a1 1 0 0 0-1 1v1.5a2.5 2.5 0 0 0 2.5 2.5"/><path d="M17 4h2.5a1 1 0 0 1 1 1v1.5a2.5 2.5 0 0 1-2.5 2.5"/>',
  },
  chart: {
    // bar chart
    duo: '<rect x="3" y="12" width="4.5" height="8.5" rx="1"/><rect x="9.75" y="8" width="4.5" height="12.5" rx="1"/><rect x="16.5" y="3.5" width="4.5" height="17" rx="1"/>',
    line: '<rect x="3" y="12" width="4.5" height="8.5" rx="1"/><rect x="9.75" y="8" width="4.5" height="12.5" rx="1"/><rect x="16.5" y="3.5" width="4.5" height="17" rx="1"/>',
  },
  coin: {
    // coin with Rp symbol
    duo: '<circle cx="12" cy="12" r="9.5"/>',
    line: '<circle cx="12" cy="12" r="9.5"/><path d="M10.5 8h3a2 2 0 0 1 0 4h-1.5v4"/><path d="M10.5 12h2.5a2 2 0 0 1 0 4"/><path d="M12 7v1"/><path d="M12 16v1"/>',
  },
  clock: {
    duo: '<circle cx="12" cy="12.5" r="8.5"/>',
    line: '<circle cx="12" cy="12.5" r="8.5"/><path d="M12 8v4.5l3 2"/><path d="M9.5 2.5h5"/>',
  },
  // --- facilities (Build panel) ---
  kitchen: {
    // gas stove with a flame
    duo: '<rect x="3" y="14" width="18" height="7" rx="1.5"/><path d="M12 11.5c-1.9 0-3-1.3-3-2.8 0-1.8 1.5-2.6 2-4.7 1.2 1 1.7 2 1.7 3 .5-.5.8-1.2.9-1.9 1 1 1.4 2.3 1.4 3.6 0 1.6-1.2 2.8-3 2.8Z"/>',
    line: '<rect x="3" y="14" width="18" height="7" rx="1.5"/><path d="M6.5 14v-1.5h11V14"/><circle cx="7.5" cy="17.5" r=".9"/><circle cx="16.5" cy="17.5" r=".9"/><path d="M12 11.5c-1.9 0-3-1.3-3-2.8 0-1.8 1.5-2.6 2-4.7 1.2 1 1.7 2 1.7 3 .5-.5.8-1.2.9-1.9 1 1 1.4 2.3 1.4 3.6 0 1.6-1.2 2.8-3 2.8Z"/>',
  },
  dining: {
    // plate between a fork and a knife
    duo: '<circle cx="12" cy="12" r="5.4"/>',
    line: '<circle cx="12" cy="12" r="5.4"/><circle cx="12" cy="12" r="2.6"/><path d="M2.8 3.5v4a1.5 1.5 0 0 0 3 0v-4"/><path d="M4.3 3.5v17"/><path d="M21.2 20.5v-17c-1.6 1.2-2.4 3.6-2.4 6.5 0 1.4.9 2.4 2.4 2.4"/>',
  },
  tools: {
    // frying pan with an egg
    duo: '<circle cx="10" cy="13.5" r="7"/>',
    line: '<circle cx="10" cy="13.5" r="7"/><path d="m15 8.5 6-6"/><circle cx="10" cy="13.5" r="2.4"/>',
  },
  interior: {
    // potted plant
    duo: '<path d="M7 14h10l-1.4 7H8.4Z"/><path d="M12 10c-3.5 0-5.5-2-5.5-5 3.5 0 5.5 2 5.5 5Z"/><path d="M12 8.5c0-3 2-5 5.5-5 0 3-2 5-5.5 5Z"/>',
    line: '<path d="M7 14h10l-1.4 7H8.4Z"/><path d="M5.8 14h12.4"/><path d="M12 14V7"/><path d="M12 10c-3.5 0-5.5-2-5.5-5 3.5 0 5.5 2 5.5 5Z"/><path d="M12 8.5c0-3 2-5 5.5-5 0 3-2 5-5.5 5Z"/>',
  },
  restroom: {
    // toilet: tank, bowl, foot
    duo: '<path d="M4.5 10h15a7.5 5.4 0 0 1-15 0Z"/>',
    line: '<rect x="6" y="3" width="12" height="5" rx="1.2"/><path d="M12 8v2"/><path d="M4.5 10h15a7.5 5.4 0 0 1-15 0Z"/><path d="M9 15.2 8.4 21h7.2l-.6-5.8"/>',
  },
  storage: {
    // taped crate
    duo: '<path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9Z"/>',
    line: '<path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9Z"/><path d="M3.5 7.5 12 12l8.5-4.5"/><path d="M12 12v9"/><path d="m7.8 5.2 8.5 4.5"/>',
  },
  vip: {
    // cut diamond
    duo: '<path d="M3 9 7 4h10l4 5-9 11Z"/>',
    line: '<path d="M3 9 7 4h10l4 5-9 11Z"/><path d="M3 9h18"/><path d="M10 4 8 9l4 11 4-11-2-5"/>',
  },
  parking: {
    // a parked car
    duo: '<path d="m3 12.5 2-4.2a2 2 0 0 1 1.8-1.1h10.4a2 2 0 0 1 1.8 1.1l2 4.2V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/>',
    line: '<path d="m3 12.5 2-4.2a2 2 0 0 1 1.8-1.1h10.4a2 2 0 0 1 1.8 1.1l2 4.2V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M3 12.5h18"/><circle cx="7.5" cy="18" r="2"/><circle cx="16.5" cy="18" r="2"/>',
  },
  terrace: {
    // garden table under an umbrella
    duo: '<path d="M3 9.5a9 6.5 0 0 1 18 0Z"/>',
    line: '<path d="M3 9.5a9 6.5 0 0 1 18 0Z"/><path d="M12 3v.01"/><path d="M12 9.5V21"/><path d="M6.5 15.5h11"/><path d="M8 15.5 7 21"/><path d="m16 15.5 1 5.5"/>',
  },
  staffroom: {
    // a sofa to rest on
    duo: '<rect x="5" y="6" width="14" height="8" rx="2"/>',
    line: '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 12.5a2 2 0 0 1 4 0V14h10v-1.5a2 2 0 0 1 4 0V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M5.5 19v1.5"/><path d="M18.5 19v1.5"/>',
  },
  office: {
    // briefcase
    duo: '<rect x="3" y="7.5" width="18" height="12.5" rx="2"/>',
    line: '<rect x="3" y="7.5" width="18" height="12.5" rx="2"/><path d="M9 7.5v-2A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5v2"/><path d="M3 12.5h18"/><rect x="10.5" y="11" width="3" height="3" rx=".6"/>',
  },
  billboard: {
    // a sign board on two posts
    duo: '<rect x="3" y="4" width="18" height="10" rx="1.5"/>',
    line: '<rect x="3" y="4" width="18" height="10" rx="1.5"/><path d="M7 14v7"/><path d="M17 14v7"/><path d="M6.5 7.5h6"/><path d="M6.5 10.5h4"/><circle cx="16.5" cy="9" r="1.8"/>',
  },
  awning: {
    // sloped canopy awning shading the terrace
    duo: '<path d="M3 10 5 5h14l2 5Z"/>',
    line: '<path d="M3 10 5 5h14l2 5"/><path d="M3 10a2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0"/><path d="M5.5 12v8"/><path d="M18.5 12v8"/>',
  },
  drainage: {
    // storm drain grate with rainwater channels
    duo: '<rect x="3.5" y="13" width="17" height="6" rx="1.5"/>',
    line: '<rect x="3.5" y="13" width="17" height="6" rx="1.5"/><path d="M7.5 13v6"/><path d="M12 13v6"/><path d="M16.5 13v6"/><path d="M7.5 4.5 6 9"/><path d="M12 4.5 10.5 9"/><path d="M16.5 4.5 15 9"/>',
  },
  backup_power: {
    // standby generator with lightning bolt
    duo: '<rect x="4" y="7" width="16" height="12" rx="2"/>',
    line: '<rect x="4" y="7" width="16" height="12" rx="2"/><path d="M8 7V4.5h8V7"/><path d="M13 10 10.5 13.5h3L11 17"/>',
  },
  cold_storage: {
    // insulated chiller box with snowflake
    duo: '<rect x="4" y="4" width="16" height="16" rx="2"/>',
    line: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 7v10"/><path d="M7 12h10"/><path d="m8.8 8.8 6.4 6.4"/><path d="m15.2 8.8-6.4 6.4"/>',
  },
  // --- staff ---
  chef: {
    // a cook in a toque
    duo: '<path d="M8 9.6a2.8 2.8 0 0 1-.4-5.5 4.4 4.4 0 0 1 8.8 0A2.8 2.8 0 0 1 16 9.6Z"/><path d="M4.5 21.5a7.5 5.5 0 0 1 15 0Z"/>',
    line: '<path d="M8 9.6a2.8 2.8 0 0 1-.4-5.5 4.4 4.4 0 0 1 8.8 0A2.8 2.8 0 0 1 16 9.6"/><path d="M8 9.6v1.4h8V9.6"/><circle cx="12" cy="13.6" r="2.6"/><path d="M4.5 21.5a7.5 5.5 0 0 1 15 0Z"/>',
  },
  waiter: {
    // a waiter with a bow tie, carrying a covered dish
    duo: '<circle cx="9" cy="7.5" r="3.4"/><path d="M2.5 21a6.5 6.5 0 0 1 13 0Z"/>',
    line: '<circle cx="9" cy="7.5" r="3.4"/><path d="M2.5 21a6.5 6.5 0 0 1 13 0Z"/><path d="m7.2 16.2 1.8 1 1.8-1v2.2l-1.8-1-1.8 1Z"/><path d="M14.5 15c1.6-.6 2.5-2 2.6-3.6"/><path d="M14.5 11.4h7"/><path d="M15.5 11.4a2.5 2.4 0 0 1 5 0"/>',
  },
  cleaner: {
    // broom in a corner
    duo: '<path d="M16 3v14.5"/><path d="M6.5 17.5a9 4.5 0 0 0 11 0Z"/>',
    line: '<path d="M16 3v14.5"/><path d="M6.5 17.5a9 4.5 0 0 0 11 0Z"/><path d="M6.5 17.5h11"/><path d="m6.5 20.5 3-3"/><path d="m17.5 20.5-3-3"/>',
  },
  manager: {
    // briefcase with a tie
    duo: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M10 7V4a1.5 1.5 0 0 1 2 0v3"/>',
    line: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M10 7V4a1.5 1.5 0 0 1 2 0v3"/><path d="M8 13h8"/><path d="M6.5 20v1.5"/><path d="M17.5 20v1.5"/>',
  },
  storekeeper: {
    // crate with inventory tag
    duo: '<path d="M5 6.5h14l-1.5 10a2 2 0 0 1-2 1.5H8.5a2 2 0 0 1-2-1.5Z"/>',
    line: '<path d="M5 6.5h14l-1.5 10a2 2 0 0 1-2 1.5H8.5a2 2 0 0 1-2-1.5Z"/><path d="M3.5 8.5 12 13l8.5-4.5"/><path d="M5 6.5h14"/><path d="M12 13v8"/>',
  },
  supervisor: {
    // clipboard with a checkmark
    duo: '<rect x="5" y="5" width="14" height="16" rx="2" transform="rotate(-5 5 5)"/><path d="M8.5 13l2 2 5-5"/>',
    line: '<rect x="5" y="5" width="14" height="16" rx="2" transform="rotate(-5 5 5)"/><path d="M5 5h14v16H5Z"/><path d="M8.5 13l2 2 5-5"/><path d="M3.5 10h18v4H3.5Z"/>',
  },
  marketing: {
    // megaphone with sound waves
    duo: '<path d="M9 7a5 5 0 0 1 5 5v5l-2-2H7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2Z"/><path d="M14 10c1.5-1.5 3.5-1.5 5 0"/><path d="M16 10c1.5-1.5 3.5-1.5 5 0"/>',
    line: '<path d="M9 7a5 5 0 0 1 5 5v5l-2-2H7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2Z"/><path d="M14 10c1.5-1.5 3.5-1.5 5 0"/><path d="M16 10c1.5-1.5 3.5-1.5 5 0"/><path d="M7 9v8h4v-2H9a1 1 0 0 0-1 1v2"/>',
  },
  // --- dishes (Menu panel) ---
  es_teh: {
    // iced tea: tall glass, ice cubes, straw
    duo: '<path d="M6.6 10.5h10.8l-1.2 9.9a1.2 1.2 0 0 1-1.2 1.1H9a1.2 1.2 0 0 1-1.2-1.1Z"/>',
    line: '<path d="M6 6.5h12l-1.6 13.9a1.2 1.2 0 0 1-1.2 1.1H8.8a1.2 1.2 0 0 1-1.2-1.1Z"/><path d="M6.6 10.5h10.8"/><path d="m13 13.5 3.4-11 2.6.8"/><rect x="8.4" y="12.6" width="3" height="3" rx=".6"/><rect x="10.6" y="16.2" width="3" height="3" rx=".6"/>',
  },
  nasi_goreng: {
    // fried rice: a mound on a plate with a fried egg on top
    duo: '<path d="M5 15.5a7 6.5 0 0 1 14 0Z"/>',
    line: '<path d="M2.5 15.5h19a9.5 4.5 0 0 1-19 0Z"/><path d="M5 15.5a7 6.5 0 0 1 14 0"/><path d="M8.6 10.2c-.4-1.6.8-2.8 2.2-2.6.9-1.3 3.3-1.2 3.9.3 1.5 0 2.2 1.4 1.4 2.4"/><circle cx="12.2" cy="9.6" r="1.4"/><path d="M8.5 13.2h.01"/><path d="M15.5 13.2h.01"/>',
  },
  kopi_susu: {
    // milk coffee: a cup on a saucer, steaming
    duo: '<path d="M5 12.5h11v2a5.5 5.5 0 0 1-11 0Z"/>',
    line: '<path d="M5 10h11v4.5a5.5 5.5 0 0 1-11 0Z"/><path d="M5 12.5h11"/><path d="M16 11.2h1.6a2.4 2.4 0 0 1 0 4.8h-2.1"/><path d="M3 21.5h15"/><path d="M8.5 7c0-1.2 1-1.4 1-2.6"/><path d="M12.5 7c0-1.2 1-1.4 1-2.6"/>',
  },
  mie_goreng: {
    // fried noodles: a wavy heap on a plate, a fork stuck in
    duo: '<path d="M4.5 15.5c1-4 4-6.5 7.5-6.5s6.5 2.5 7.5 6.5Z"/>',
    line: '<path d="M2.5 15.5h19a9.5 4.5 0 0 1-19 0Z"/><path d="M4.5 15.5c1-4 4-6.5 7.5-6.5s6.5 2.5 7.5 6.5"/><path d="M7.5 13.5c1-1 2-1 3 0s2 1 3 0 2-1 3 0"/><path d="m14.5 9.5 3.5-7"/><path d="m16.8 2 2.6 1.3"/>',
  },
  bakso: {
    // meatball soup: a bowl with meatballs and steam
    duo: '<path d="M3 12.5h18a9 8 0 0 1-18 0Z"/>',
    line: '<path d="M3 12.5h18a9 8 0 0 1-18 0Z"/><path d="M9 20.6h6"/><circle cx="9" cy="10.4" r="2.1"/><circle cx="13.8" cy="10.2" r="2.3"/><path d="M17.5 8.5c0-1.2 1-1.4 1-2.6"/>',
  },
  gado_gado: {
    // vegetable salad: a leaf and half an egg, with peanut sauce
    duo: '<path d="M2.5 14h19a9.5 5.5 0 0 1-19 0Z"/>',
    line: '<path d="M2.5 14h19a9.5 5.5 0 0 1-19 0Z"/><path d="M5.5 14c0-3.5 2.5-6 6-6 0 3.5-2.5 6-6 6Z"/><path d="M12.5 14a3.2 3.2 0 0 1 6.4 0"/><circle cx="15.7" cy="13" r=".9"/><path d="M8 17.4c1.3.8 2.7.8 4 0s2.7-.8 4 0"/>',
  },
  soto_ayam: {
    // chicken soup: a deep bowl with a spoon
    duo: '<path d="M4.6 12h14.8l-.6 5.5A4 4 0 0 1 14.8 21H9.2a4 4 0 0 1-4-3.5Z"/>',
    line: '<path d="M4 9h16l-1.2 8.5A4 4 0 0 1 14.8 21H9.2a4 4 0 0 1-4-3.5Z"/><path d="M4.6 12h14.8"/><path d="m13.6 11 4.3-6.6"/><ellipse cx="19.1" cy="3.2" rx="1.6" ry="1.1" transform="rotate(-57 19.1 3.2)"/>',
  },
  sate_ayam: {
    // satay: two skewers of grilled chunks
    duo: '<circle cx="7" cy="13" r="2"/><circle cx="10" cy="10" r="2"/><circle cx="13" cy="7" r="2"/><circle cx="11" cy="17" r="2"/><circle cx="14" cy="14" r="2"/><circle cx="17" cy="11" r="2"/>',
    line: '<path d="m2.5 17.5 3-3"/><path d="m14.5 5.5 3-3"/><circle cx="7" cy="13" r="2"/><circle cx="10" cy="10" r="2"/><circle cx="13" cy="7" r="2"/><path d="m6.5 21.5 3-3"/><path d="m18.5 9.5 3-3"/><circle cx="11" cy="17" r="2"/><circle cx="14" cy="14" r="2"/><circle cx="17" cy="11" r="2"/>',
  },
  martabak: {
    // sweet martabak: a folded pancake, its filling showing
    duo: '<path d="M3 17a9 9 0 0 1 18 0Z"/>',
    line: '<path d="M3 17a9 9 0 0 1 18 0Z"/><path d="M6.5 17a5.5 5.5 0 0 1 11 0"/><path d="M2 20.5h20"/><path d="M9.6 13.2h.01"/><path d="M12 11.6h.01"/><path d="M14.4 13.2h.01"/>',
  },
  rendang: {
    // rendang: chunks of beef in a wok
    duo: '<path d="M3 13h18a9 6 0 0 1-18 0Z"/>',
    line: '<path d="M3 13h18a9 6 0 0 1-18 0Z"/><path d="M3 13H1.5"/><path d="M21 13h1.5"/><rect x="6" y="8.6" width="4.4" height="4.4" rx="1.2"/><rect x="11.4" y="7.4" width="5" height="5.6" rx="1.4"/><path d="M18.5 9c0-1.2 1-1.4 1-2.6"/>',
  },
  // --- land (Land panel): numbered plots ---
  lot1: lotGlyph(1),
  lot2: lotGlyph(2),
  lot3: lotGlyph(3),
  lot4: lotGlyph(4),
  // --- branch landmarks (Map) ---
  kemang: {
    // a leaf: the green, easy-going neighbourhood
    duo: '<path d="M5 19C4 11 9 5 19.5 5c0 10.5-6 15.5-14.5 14Z"/>',
    line: '<path d="M5 19C4 11 9 5 19.5 5c0 10.5-6 15.5-14.5 14Z"/><path d="M5 19 14 10"/><path d="M9.5 14.5 9 11.4"/><path d="m12 12 3.2.4"/>',
  },
  monas: {
    // the National Monument with its golden flame
    duo: '<path d="M6 21l1.5-3h9L18 21Z"/><path d="M12 2.5c1.2 1.1 2 2.2 2 3.3a2 2 0 0 1-4 0c0-1.1.8-2.2 2-3.3Z"/>',
    line: '<path d="M4 21h16"/><path d="M6 21l1.5-3h9L18 21"/><path d="M9 18l1-2.5h4l1 2.5"/><path d="M11 15.5 11.4 8h1.2l.4 7.5"/><path d="M12 2.5c1.2 1.1 2 2.2 2 3.3a2 2 0 0 1-4 0c0-1.1.8-2.2 2-3.3Z"/>',
  },
  kotatua: {
    // the old town hall: long front, roof, cupola
    duo: '<rect x="3.5" y="10" width="17" height="10.5"/>',
    line: '<path d="M2.5 10 12 6.5l9.5 3.5Z"/><rect x="3.5" y="10" width="17" height="10.5"/><path d="M10.5 6.9V4.6h3v2.3"/><path d="M10.5 20.5v-4a1.5 1.5 0 0 1 3 0v4"/><path d="M6.5 13.5V15"/><path d="M17.5 13.5V15"/><path d="M2.5 20.5h19"/>',
  },
  ancol: {
    // the ferris wheel by the sea
    duo: '<circle cx="12" cy="10" r="7"/>',
    line: '<circle cx="12" cy="10" r="7"/><path d="M12 3v14"/><path d="M5 10h14"/><circle cx="12" cy="10" r="1.6"/><path d="m8 21 4-11 4 11"/><path d="M6 21h12"/>',
  },
  dago: {
    // a pine tree in the cool hills
    duo: '<path d="M12 2.5 18 10h-2.6l3.6 6H5l3.6-6H6Z"/>',
    line: '<path d="M12 2.5 18 10h-2.6l3.6 6H5l3.6-6H6Z"/><path d="M12 16v5"/><path d="M9 21h6"/>',
  },
  braga: {
    // an artist's palette: the arts street
    duo: '<path d="M12 3.5c-5 0-8.5 3.6-8.5 8.2 0 4.8 3.6 8.8 8 8.8 1.6 0 2-1.2 1.4-2.4-.6-1.3.2-2.6 1.6-2.6H17c2.2 0 3.5-1.6 3.5-4 0-4.4-3.8-8-8.5-8Z"/>',
    line: '<path d="M12 3.5c-5 0-8.5 3.6-8.5 8.2 0 4.8 3.6 8.8 8 8.8 1.6 0 2-1.2 1.4-2.4-.6-1.3.2-2.6 1.6-2.6H17c2.2 0 3.5-1.6 3.5-4 0-4.4-3.8-8-8.5-8Z"/><circle cx="7.8" cy="11" r="1.2"/><circle cx="10.8" cy="7.4" r="1.2"/><circle cx="15.4" cy="8" r="1.2"/>',
  },
  lembang: {
    // a strawberry from the farms up the mountain
    duo: '<path d="M12 21c-4.5 0-7.5-4.6-7.5-8.4 0-2.6 2-4.1 4.2-4.1 1.4 0 2.4.5 3.3.5s1.9-.5 3.3-.5c2.2 0 4.2 1.5 4.2 4.1 0 3.8-3 8.4-7.5 8.4Z"/>',
    line: '<path d="M12 21c-4.5 0-7.5-4.6-7.5-8.4 0-2.6 2-4.1 4.2-4.1 1.4 0 2.4.5 3.3.5s1.9-.5 3.3-.5c2.2 0 4.2 1.5 4.2 4.1 0 3.8-3 8.4-7.5 8.4Z"/><path d="M8 7.2 12 9l4-1.8"/><path d="M12 9V3.5"/><path d="M9 13h.01"/><path d="M15 13h.01"/><path d="M12 16.5h.01"/>',
  },
  malioboro: {
    // a becak: hooded passenger seat in front, the rider behind
    duo: '<path d="M3 15v-4.5A3.5 3.5 0 0 1 6.5 7H11v8Z"/>',
    line: '<path d="M3 15v-4.5A3.5 3.5 0 0 1 6.5 7H11v8Z"/><path d="M11 7V4C7 4 4.4 5.4 3.5 7"/><path d="M11 15h4.5l3.5 3"/><path d="m15.5 15 1-5h2.5"/><circle cx="6" cy="18" r="3"/><circle cx="19" cy="18" r="3"/>',
  },
  kraton: {
    // the sultan's crown
    duo: '<path d="M4.5 18 3 7l5 4.5L12 5l4 6.5L21 7l-1.5 11Z"/>',
    line: '<path d="M4.5 18 3 7l5 4.5L12 5l4 6.5L21 7l-1.5 11Z"/><path d="M4.5 21h15"/><circle cx="12" cy="14.5" r="1.2"/>',
  },
  prambanan: {
    // the stepped temple spire
    duo: '<path d="M5 15.5h14l1 5H4Z"/><path d="M7.5 11h9l1.2 4.5H6.3Z"/>',
    line: '<path d="M12 2.5 14 7h-4Z"/><path d="M9.5 7h5l1 4h-7Z"/><path d="M7.5 11h9l1.2 4.5H6.3Z"/><path d="M5 15.5h14l1 5H4Z"/><path d="M10.8 20.5V18h2.4v2.5"/>',
  },
  tunjungan: {
    // city towers with lit windows
    duo: '<rect x="9" y="4" width="6.5" height="17"/>',
    line: '<rect x="3" y="10" width="6" height="11"/><rect x="9" y="4" width="6.5" height="17"/><rect x="15.5" y="12.5" width="5.5" height="8.5"/><path d="M12.2 4V2"/><path d="M11.4 7.5h.01"/><path d="M11.4 11h.01"/><path d="M11.4 14.5h.01"/><path d="M5.8 13.5h.01"/><path d="M18.2 15.5h.01"/><path d="M2 21h20"/>',
  },
  perak: {
    // the harbour anchor
    duo: '<circle cx="12" cy="5" r="2"/>',
    line: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14"/><path d="M8 10h8"/><path d="M4.5 14.5c0 3.6 3.4 6.5 7.5 6.5s7.5-2.9 7.5-6.5"/><path d="m3 16 1.5-1.5L6 16"/><path d="m18 16 1.5-1.5L21 16"/>',
  },
  kenjeran: {
    // the suspension bridge over the strait
    duo: '<rect x="2.5" y="13.5" width="19" height="2.5" rx=".8"/>',
    line: '<rect x="2.5" y="13.5" width="19" height="2.5" rx=".8"/><path d="M7 18V5"/><path d="M17 18V5"/><path d="M2.5 12c2.4 0 3.6-3 4.5-7 1.4 4 3 6 5 6s3.6-2 5-6c.9 4 2.1 7 4.5 7"/><path d="M3 20.5c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0"/>',
  },
  seminyak: {
    // a palm tree on the beach
    duo: '<path d="M13.5 9C12 6.4 9 5.2 5.5 6.2 8.6 6.6 11 7.4 13.5 9Z"/><path d="M13.5 9c.4-3 2.6-5.2 6-5.6-2 1.8-3.6 3.6-6 5.6Z"/><path d="M13.5 9c2.8-.8 5.6.2 7.5 2.8-2.6-.6-5-1.2-7.5-2.8Z"/>',
    line: '<path d="M10 21.5c.4-5 1.4-9 3.5-12.5"/><path d="M13.5 9C12 6.4 9 5.2 5.5 6.2 8.6 6.6 11 7.4 13.5 9Z"/><path d="M13.5 9c.4-3 2.6-5.2 6-5.6-2 1.8-3.6 3.6-6 5.6Z"/><path d="M13.5 9c2.8-.8 5.6.2 7.5 2.8-2.6-.6-5-1.2-7.5-2.8Z"/><path d="M3 21.5h18"/>',
  },
  ubud: {
    // rice terraces on a green hill
    duo: '<path d="M2.5 20.5C4 13.5 7.6 9 12 9s8 4.5 9.5 11.5Z"/>',
    line: '<path d="M2.5 20.5C4 13.5 7.6 9 12 9s8 4.5 9.5 11.5Z"/><path d="M5 17c2-.9 4.4-1.4 7-1.4s5 .5 7 1.4"/><path d="M7.4 13.4c1.4-.6 3-.9 4.6-.9s3.2.3 4.6.9"/><circle cx="18.5" cy="4.5" r="2"/>',
  },
  uluwatu: {
    // sunset over the sea
    duo: '<path d="M7 14a5 5 0 0 1 10 0Z"/>',
    line: '<path d="M7 14a5 5 0 0 1 10 0"/><path d="M12 6.5V5"/><path d="m6.6 8.6-1-1"/><path d="m17.4 8.6 1-1"/><path d="M2.5 14h19"/><path d="M5 17.5h5"/><path d="M13 17.5h6"/><path d="M7.5 20.5h9"/>',
  },
  // --- shop items ---
  starter: {
    // a backpack of starter supplies
    duo: '<path d="M6 9a6 6 0 0 1 12 0v10.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5Z"/>',
    line: '<path d="M6 9a6 6 0 0 1 12 0v10.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5Z"/><path d="M10 3.2h4"/><path d="M6 11h12"/><rect x="8.5" y="13.5" width="7" height="4.5" rx="1"/>',
  },
  night_shift: {
    duo: '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1Z"/>',
    line: '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1Z"/><path d="m17 3.5.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5Z"/>',
  },
  tip_magnet: {
    // horseshoe magnet
    duo: '<path d="M5 3.5v8a7 7 0 0 0 14 0v-8h-4.5v8a2.5 2.5 0 0 1-5 0v-8Z"/>',
    line: '<path d="M5 3.5v8a7 7 0 0 0 14 0v-8h-4.5v8a2.5 2.5 0 0 1-5 0v-8Z"/><path d="M5 7.5h4.5"/><path d="M14.5 7.5H19"/>',
  },
  money_bag: {
    // a sack of money
    duo: '<path d="M8.5 8C5 10.5 3.5 13.6 3.5 16.4c0 3.4 3.4 5.1 8.5 5.1s8.5-1.7 8.5-5.1c0-2.8-1.5-5.9-5-8.4Z"/>',
    line: '<path d="M8.5 8C5 10.5 3.5 13.6 3.5 16.4c0 3.4 3.4 5.1 8.5 5.1s8.5-1.7 8.5-5.1c0-2.8-1.5-5.9-5-8.4"/><path d="M9 8c-.6-1.4-1.2-2.8-.6-4 1.4.8 2.4.8 3.6 0 1.2.8 2.2.8 3.6 0 .6 1.2 0 2.6-.6 4"/><path d="M8.5 8h7"/><path d="M14 12.8c-.4-.7-1.1-1-2-1-1.2 0-2 .6-2 1.4 0 1.9 4 1 4 2.9 0 .8-.8 1.4-2 1.4-.9 0-1.6-.3-2-1"/><path d="M12 10.8v1"/><path d="M12 17.5v1"/>',
  },
  decor_neon: {
    // a glowing neon sign
    duo: '<rect x="3" y="6" width="18" height="12" rx="2"/>',
    line: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M6.5 14.5 9 9.5l2.5 5 2.5-5 2.5 5"/><path d="M8 6 9.5 3"/><path d="M16 6l-1.5-3"/><path d="M19.5 20.5h.01"/><path d="M4.5 20.5h.01"/>',
  },
  decor_retro: {
    // an old radio
    duo: '<rect x="3" y="8" width="18" height="12" rx="2"/>',
    line: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="m8 8 9-5"/><circle cx="9" cy="14" r="3"/><path d="M15 12h3"/><path d="M15 15h3"/>',
  },
  decor_minimalist: {
    // a framed print on a plain wall
    duo: '<rect x="7.5" y="7" width="9" height="10" rx=".6"/>',
    line: '<rect x="4" y="3.5" width="16" height="17" rx="1.2"/><rect x="7.5" y="7" width="9" height="10" rx=".6"/><path d="m7.5 14.5 3-3 2.5 2.5 1.5-1.5 2 2"/>',
  },
  outfit_batik: {
    // a batik shirt
    duo: '<path d="M8.5 3.5 4 6 2.5 10.5l3.2 1.4L7 10v10.5h10V10l1.3 1.9 3.2-1.4L20 6l-4.5-2.5a3.5 3 0 0 1-7 0Z"/>',
    line: '<path d="M8.5 3.5 4 6 2.5 10.5l3.2 1.4L7 10v10.5h10V10l1.3 1.9 3.2-1.4L20 6l-4.5-2.5a3.5 3 0 0 1-7 0Z"/><path d="m12 11.5 1.6 1.6-1.6 1.6-1.6-1.6Z"/><path d="M9.5 17.5h.01"/><path d="M14.5 17.5h.01"/>',
  },
  sign_animated: {
    // a hanging shop sign that sparkles
    duo: '<rect x="3" y="9" width="14" height="9" rx="1.5"/>',
    line: '<rect x="3" y="9" width="14" height="9" rx="1.5"/><path d="m6 9 2-4h4l2 4"/><path d="M6 12.2h8"/><path d="M6 15h5"/><path d="m19.5 2.5.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9Z"/><path d="m20 14 .6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6Z"/>',
  },
  // --- daily gift ---
  coins: {
    // a stack of coins with one standing beside it
    duo: '<ellipse cx="9" cy="7" rx="5.5" ry="2"/><circle cx="17" cy="16" r="4.5"/>',
    line: '<ellipse cx="9" cy="7" rx="5.5" ry="2"/><path d="M3.5 7v3.5c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2V7"/><path d="M3.5 10.5V14c0 1.1 2.5 2 5.5 2 .7 0 1.4 0 2-.1"/><path d="M3.5 14v3.5c0 1.1 2.5 2 5.5 2 .7 0 1.4 0 2-.1"/><circle cx="17" cy="16" r="4.5"/><circle cx="17" cy="16" r="2"/>',
  },
};

/**
 * Each game area has its own colour, so the dock reads at a glance even when
 * nothing is selected: [fill, outline]. The outline is a darker shade of the
 * fill (≥ 3:1 on white). Neutral controls (settings, close, toggles inside
 * buttons) have no hue and stay in the text colour.
 */
export const ICON_HUES: Readonly<Partial<Record<IconName, readonly [fill: string, ink: string]>>> = {
  build: ["#f08a3c", "#a3521a"],
  staff: ["#45b3a8", "#1f6b64"],
  menu: ["#f5b82e", "#8a5a00"],
  land: ["#6cc05a", "#2f6a2a"],
  map: ["#5aa7e8", "#24538a"],
  goals: ["#ef6a55", "#9c2f1f"],
  gift: ["#ec7aa6", "#962a59"],
  shop: ["#a184e0", "#5a3a9a"],
  design: ["#7f8cf0", "#3b46a8"],
  guests: ["#5aa7e8", "#24538a"],
  pin: ["#ef6a55", "#9c2f1f"],
  arrive: ["#5aa7e8", "#24538a"],
  seat: ["#d39a62", "#7d5130"],
  flame: ["#f08a3c", "#a3521a"],
  bell: ["#f5b82e", "#8a5a00"],
  star: ["#f5b82e", "#8a5a00"],
  trophy: ["#f59e0b", "#b45309"], // gold for trophy
  chart: ["#8b5cf6", "#6d28d9"], // purple for analytics
  coin: ["#f5b82e", "#8a5a00"], // same as star/bell (gold)
  clock: ["#7f8cf0", "#3b46a8"],
  sun: ["#f5b82e", "#8a5a00"],
  ...itemHues(),
};

/** Panel items take colours from the same palette as the dock, so every list reads as one set. */
function itemHues(): Record<ItemIcon, readonly [string, string]> {
  const ORANGE = ["#f08a3c", "#a3521a"] as const;
  const TEAL = ["#45b3a8", "#1f6b64"] as const;
  const GOLD = ["#f5b82e", "#8a5a00"] as const;
  const GREEN = ["#6cc05a", "#2f6a2a"] as const;
  const BLUE = ["#5aa7e8", "#24538a"] as const;
  const RED = ["#ef6a55", "#9c2f1f"] as const;
  const PINK = ["#ec7aa6", "#962a59"] as const;
  const PURPLE = ["#a184e0", "#5a3a9a"] as const;
  const INDIGO = ["#7f8cf0", "#3b46a8"] as const;
  const BROWN = ["#d39a62", "#7d5130"] as const;
  return {
    kitchen: RED, dining: GOLD, tools: INDIGO, interior: GREEN, restroom: TEAL, storage: BROWN,
    vip: PURPLE, parking: BLUE, terrace: ORANGE, staffroom: PINK, office: BROWN, billboard: RED,
    awning: ORANGE, drainage: BLUE, backup_power: GOLD, cold_storage: TEAL,
    chef: TEAL, waiter: BLUE, cleaner: GREEN, manager: PURPLE, storekeeper: BROWN, supervisor: INDIGO, marketing: ORANGE,
    es_teh: ORANGE, nasi_goreng: GOLD, kopi_susu: BROWN, mie_goreng: RED, bakso: BLUE,
    gado_gado: GREEN, soto_ayam: TEAL, sate_ayam: ORANGE, martabak: PINK, rendang: RED,
    lot1: GREEN, lot2: TEAL, lot3: GOLD, lot4: BROWN,
    kemang: GREEN, monas: GOLD, kotatua: RED, ancol: BLUE, dago: GREEN, braga: PINK, lembang: RED,
    malioboro: ORANGE, kraton: GOLD, prambanan: BROWN, tunjungan: BLUE, perak: INDIGO, kenjeran: RED,
    seminyak: TEAL, ubud: GREEN, uluwatu: ORANGE,
    starter: ORANGE, night_shift: INDIGO, tip_magnet: RED, money_bag: GOLD, decor_neon: PINK,
    decor_retro: BROWN, decor_minimalist: TEAL, outfit_batik: PURPLE, sign_animated: GOLD,
    coins: GOLD,
  };
}

/** Every icon name, for previews and tests. */
export const ICON_NAMES = Object.keys(GLYPHS) as IconName[];

/** An icon on a round badge tinted with its colour, the way the dock shows its tabs. */
export function iconBadge(name: IconName, cls: string): string {
  const hue = ICON_HUES[name];
  return `<span class="${cls} hud-badge"${hue ? ` style="--tab-hue:${hue[0]}"` : ""}>${icon(name)}</span>`;
}

/** Inline SVG markup for an icon; decorative (aria-hidden) — label the control that holds it. */
export function icon(name: IconName, cls = "i"): string {
  const g = GLYPHS[name];
  const hue = ICON_HUES[name];
  const duo = g.duo ? `<g class="duo" fill="currentColor" fill-opacity="0.2" stroke="none">${g.duo}</g>` : "";
  const colour = hue ? ` style="--hue:${hue[0]};--hue-ink:${hue[1]}"` : "";
  return `<svg class="${cls}${hue ? " hued" : ""}"${colour} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${duo}${g.line}</svg>`;
}
