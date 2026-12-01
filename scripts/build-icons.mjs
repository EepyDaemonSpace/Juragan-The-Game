#!/usr/bin/env node
/**
 * Build every app icon from the Juragan logo (public/assets/brand/juragan-logo.png):
 * - icon-192.png / icon-512.png: the logo as-is, rounded corners kept transparent;
 * - icon-maskable.png: the art full-bleed on the logo's own warm yellow; the face
 *   and the shop sit inside the maskable safe circle, so crops never cut them;
 * - apple-touch-icon.png: opaque (iOS fills transparency with black), full-bleed;
 * - favicon-32.png / favicon-64.png: small sizes for the browser tab.
 *
 * Usage: node scripts/build-icons.mjs
 */

import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const logo = resolve(root, "public/assets/brand/juragan-logo.png");
const outDir = resolve(root, "public");
/** The logo's own background yellow. */
const BG = { r: 0xfd, g: 0xdc, b: 0x8d, alpha: 1 };
/** Logo pixels to trim to drop its dark rounded frame (of 500). */
const FRAME = 14;

const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

async function plain(size) {
  return sharp(logo).resize(size, size, { fit: "contain", background: transparent }).png().toBuffer();
}

/** The art without its frame, on the logo yellow, scaled to `scale` of a full-bleed square. */
async function fullBleed(size, scale) {
  const meta = await sharp(logo).metadata();
  const w = meta.width ?? 500;
  const inner = Math.round(size * scale);
  const art = await sharp(logo)
    .extract({ left: FRAME, top: FRAME, width: w - FRAME * 2, height: w - FRAME * 2 })
    .resize(inner, inner)
    .flatten({ background: BG })
    .png()
    .toBuffer();
  const off = Math.round((size - inner) / 2);
  return sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: art, left: off, top: off }])
    .png()
    .toBuffer();
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const targets = [
    ["icon-192.png", () => plain(192)],
    ["icon-512.png", () => plain(512)],
    ["icon-maskable.png", () => fullBleed(512, 1)],
    ["apple-touch-icon.png", () => fullBleed(180, 1)],
    ["favicon-32.png", () => plain(32)],
    ["favicon-64.png", () => plain(64)],
  ];
  for (const [name, make] of targets) {
    await writeFile(resolve(outDir, name), await make());
    console.log(`  wrote ${name}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
