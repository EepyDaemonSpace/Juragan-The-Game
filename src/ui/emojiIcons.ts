/**
 * One icon style for every panel: emoji that appear in panel text (labels, warnings,
 * weather, price tiers) are swapped for the game's own line icons (icons.ts).
 *
 * The swap is done on the DOM, so every panel, dialog and toast is covered however its text
 * was set. The emoji stays in the page as visually hidden text inside the icon, so
 * `textContent` is unchanged (the HUD compares it before rewriting a node) and copy keeps working.
 */

import { icon, type IconName } from "./icons";

/** Emoji (without the variation selector) to the icon that replaces it. Others are left as they are. */
const MAP: Readonly<Record<string, IconName>> = {
  "\u26A0": "warn",
  "\u24D8": "info",
  "\u2705": "check",
  "\u2B50": "star",
  "\u2600": "sun",
  "\u2601": "cloud",
  "\u26C8": "storm",
  "\u{1F326}": "rain",
  "\u{1F327}": "rain",
  "\u{1F30A}": "wave",
  "\u{1F525}": "flame",
  "\u{1F512}": "lock",
  "\u{1F6AB}": "ban",
  "\u{1F9FA}": "box",
  "\u{1F4E6}": "box",
  "\u{1F465}": "guests",
  "\u{1F6B6}": "guests",
  "\u{1F37D}": "dining",
  "\u{1F371}": "menu",
  "\u{1F4CB}": "clipboard",
  "\u{1F4E3}": "megaphone",
  "\u{1F4CA}": "chart",
  "\u{1F642}": "smile",
  "\u{1F60A}": "smile",
  "\u{1F929}": "grin",
  "\u{1F620}": "angry",
  "\u{1F6AA}": "door",
  "\u{1FA91}": "seat",
  "\u{1F373}": "kitchen",
  "\u{1F4B8}": "coin",
  "\u{1F198}": "sos",
  "\u{1F3E6}": "bank",
  "\u{1F4F1}": "phone",
};

const EMOJI = /(?:[\u2600-\u27BF\u2B50\u24D8]|[\uD83C-\uD83E][\uDC00-\uDFFF])\uFE0F?/g;

const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "SVG"]);

/** Replaces the mapped emoji in one text node; returns true when it changed anything. */
function convert(node: Text): boolean {
  const text = node.data;
  const parent = node.parentElement;
  if (!parent || SKIP.has(parent.tagName.toUpperCase()) || parent.closest(".emo")) return false;
  let last = 0;
  let frag: DocumentFragment | null = null;
  for (const m of text.matchAll(EMOJI)) {
    const name = MAP[m[0].replace(/\uFE0F$/, "")];
    if (!name) continue;
    frag ??= document.createDocumentFragment();
    const at = m.index ?? 0;
    if (at > last) frag.append(text.slice(last, at));
    const span = document.createElement("span");
    span.className = "emo";
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = `${icon(name)}<span class="emo__t">${m[0]}</span>`;
    frag.append(span);
    last = at + m[0].length;
  }
  if (!frag) return false;
  if (last < text.length) frag.append(text.slice(last));
  node.replaceWith(frag);
  return true;
}

function walk(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    convert(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const texts: Text[] = [];
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) texts.push(n as Text);
  for (const t of texts) convert(t);
}

/** Keeps `root` and everything later added to it free of emoji that have an icon. */
export function installEmojiIcons(root: HTMLElement): void {
  walk(root);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "characterData") walk(r.target);
      else for (const n of r.addedNodes) walk(n);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
