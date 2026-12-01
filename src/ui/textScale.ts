/**
 * Player text size. The HUD is sized in rem, and the root font size is
 * multiplied by --ui-scale (see tycoon.css "Scale"), so one setting grows
 * every label, button and panel together. Remembered per device.
 */

export const TEXT_SCALES = [1, 1.15, 1.3] as const;
export type TextScale = (typeof TEXT_SCALES)[number];

const STORAGE_KEY = "wm.textScale";

/** Reads a stored value; anything unknown or malformed falls back to normal size. */
export function parseTextScale(raw: string | null | undefined): TextScale {
  const v = Number(raw);
  return TEXT_SCALES.find((s) => s === v) ?? 1;
}

export function getTextScale(): TextScale {
  try {
    return parseTextScale(globalThis.localStorage?.getItem(STORAGE_KEY));
  } catch (err) {
    console.debug("[textScale] localStorage read failed", err);
    return 1;
  }
}

/** Applies the scale to the page (no-op outside a browser). */
export function applyTextScale(scale: TextScale): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--ui-scale", String(scale));
  // lets the stylesheet re-flow tight spots (the phone dock) when text is bigger
  root.toggleAttribute("data-text-large", scale > 1);
}

export function setTextScale(scale: TextScale): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, String(scale));
  } catch (err) {
    console.debug("[textScale] localStorage write failed", err);
  }
  applyTextScale(scale);
}
