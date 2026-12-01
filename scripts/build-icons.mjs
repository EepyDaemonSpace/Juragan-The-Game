#!/usr/bin/env node
/**
 * Rasterize the SVG icon source into the PNGs the PWA manifest expects.
 * Usage: node scripts/build-icons.mjs
 */

import sharp from "sharp";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const srcSvg = resolve(root, "public/assets/icons/source.svg");
const outDir = resolve(root, "public");

const targets = [
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "icon-maskable.png", size: 512, padding: 0.1 },
];

async function main() {
  const svg = await readFile(srcSvg);
  await mkdir(outDir, { recursive: true });

  for (const target of targets) {
    const base = sharp(svg, { density: 384 }).resize(target.size, target.size, {
      fit: "contain",
      background: { r: 26, g: 29, b: 58, alpha: 1 }, // Indigo Dalam
    });

    const buf = await base.png().toBuffer();
    await writeFile(resolve(outDir, target.name), buf);
    console.log(`  wrote ${target.name} (${target.size}x${target.size})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
