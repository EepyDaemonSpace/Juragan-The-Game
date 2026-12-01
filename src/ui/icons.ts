/**
 * HUD chrome icons: Juragan's own duotone set (drawn for this game, not a
 * stock pack). 24×24 grid, 1.8 rounded outline in `currentColor`, plus a
 * soft "duo" fill that CSS can recolour (active dock tabs fill gold).
 * Motifs come from the warung world: a striped awning for the shop, a chef's
 * hat for staff, a noodle bowl for the menu, a mission flag for goals.
 *
 * Preview every icon on one sheet: /dev/icons.html (dev server only).
 */

export type IconName =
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
  | "rate"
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
  | "flask"
  | "arrive"
  | "seat"
  | "bell"
  | "design"
  | "copy"
  | "trash";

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

const GLYPHS: Readonly<Record<IconName, Glyph>> = {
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
  rate: {
    // rising bars: income per minute
    duo: '<rect x="3.5" y="13" width="4" height="7.5" rx="1"/><rect x="10" y="9" width="4" height="11.5" rx="1"/><rect x="16.5" y="4.5" width="4" height="16" rx="1"/>',
    line: '<rect x="3.5" y="13" width="4" height="7.5" rx="1"/><rect x="10" y="9" width="4" height="11.5" rx="1"/><rect x="16.5" y="4.5" width="4" height="16" rx="1"/>',
  },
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
  rate: ["#4cc27f", "#1d8049"],
  guests: ["#5aa7e8", "#24538a"],
  pin: ["#ef6a55", "#9c2f1f"],
  arrive: ["#5aa7e8", "#24538a"],
  seat: ["#d39a62", "#7d5130"],
  flame: ["#f08a3c", "#a3521a"],
  bell: ["#f5b82e", "#8a5a00"],
  star: ["#f5b82e", "#8a5a00"],
};

/** Every icon name, for previews and tests. */
export const ICON_NAMES = Object.keys(GLYPHS) as IconName[];

/** Inline SVG markup for an icon; decorative (aria-hidden) — label the control that holds it. */
export function icon(name: IconName, cls = "i"): string {
  const g = GLYPHS[name];
  const hue = ICON_HUES[name];
  const duo = g.duo ? `<g class="duo" fill="currentColor" fill-opacity="0.2" stroke="none">${g.duo}</g>` : "";
  const colour = hue ? ` style="--hue:${hue[0]};--hue-ink:${hue[1]}"` : "";
  return `<svg class="${cls}${hue ? " hued" : ""}"${colour} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${duo}${g.line}</svg>`;
}
