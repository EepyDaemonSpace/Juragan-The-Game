/**
 * Every baked asset (base set + Indonesian location kit), plus helpers to bake
 * them into textures and place them by their ground anchor.
 */

import type Phaser from "phaser";
import { BASE_ASSETS, type AssetSpec } from "./assets";
import { DESIGN_ASSETS } from "./designAssets";
import { Pen } from "./iso";
import { JAKARTA_ASSETS } from "./jakarta";
import { FLORA_ASSETS } from "./flora";
import { COAST_ART } from "./coastArt";
import { GAMBIR_ART } from "./gambirArt";
import { KIT_ASSETS } from "./kit";
import { LANDMARK_ASSETS } from "./landmarks";
import { LIFE_ASSETS } from "./life";
import { sizeOf } from "./scale";
import { peopleAssets } from "./people";
import { VARIANT_ASSETS } from "./variants";
import { VEHICLE_ASSETS } from "./vehicles";

/**
 * Later sets override earlier ones key by key: the remade art (COAST_ART, …)
 * replaces the first drawings of the same keys, with the same footprints.
 */
const ALL: readonly AssetSpec[] = [...peopleAssets(), ...BASE_ASSETS, ...DESIGN_ASSETS, ...KIT_ASSETS, ...VARIANT_ASSETS, ...VEHICLE_ASSETS, ...LIFE_ASSETS, ...LANDMARK_ASSETS, ...JAKARTA_ASSETS, ...FLORA_ASSETS, ...COAST_ART, ...GAMBIR_ART];
const LAST = new Map(ALL.map((a, i) => [a.key, i]));
export const ASSETS: readonly AssetSpec[] = ALL.filter((a, i) => LAST.get(a.key) === i);

export const ASSET_BY_KEY: ReadonlyMap<string, AssetSpec> = new Map(ASSETS.map((a) => [a.key, a]));

/** Textures are baked at this multiple of world size so zooming stays crisp. */
export const ASSET_RES = 2;

/** Same ink as the chibi people, so every asset shares one outline. */
export const INK = 0x3a2a33;
const INK_RGB = [(INK >> 16) & 0xff, (INK >> 8) & 0xff, INK & 0xff] as const;
const OUTLINE_PX = 1.4;
const OUTLINE_DIRS: readonly [number, number][] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7],
];
const TMP_KEY = "__bake_tmp";

/**
 * Wrap a drawn asset in the chibi ink outline. Instead of re-drawing every
 * shape eight times (slow for stacked roofs and extruded vehicles), this works
 * on the finished image: solid pixels become an ink mask, the mask is stamped
 * in eight directions, and the image goes back on top. Faint pixels (ground
 * shadows, glows) are left out of the mask so they don't grow dark halos.
 */
function outlined(src: HTMLCanvasElement, px: number): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sctx = src.getContext("2d");
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d");
  if (!sctx || !ctx) return src;
  const data = sctx.getImageData(0, 0, w, h);
  const px4 = data.data;
  for (let i = 0; i < px4.length; i += 4) {
    const solid = (px4[i + 3] ?? 0) >= 128;
    px4[i] = INK_RGB[0];
    px4[i + 1] = INK_RGB[1];
    px4[i + 2] = INK_RGB[2];
    px4[i + 3] = solid ? 255 : 0;
  }
  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  mask.getContext("2d")?.putImageData(data, 0, 0);
  for (const [dx, dy] of OUTLINE_DIRS) ctx.drawImage(mask, dx * px, dy * px);
  ctx.drawImage(src, 0, 0);
  return out;
}

/** Largest texture side and area we bake (safe on mobile GPUs, ~6.4 MB each). */
const MAX_SIDE = 4096;
const MAX_PIXELS = 1_600_000;
/**
 * Texture px per on-screen px at 1× zoom. Scenery is enlarged to real size
 * and mostly seen from a distance (the default view is ~0.6×), so it doesn't
 * need close-up sharpness; vehicles get a little more; people and furniture
 * (size factor ≤ 1.5) keep their authored resolution.
 */
const SCENERY_DENSITY = 0.5;
const VEHICLE_DENSITY = 1;
/**
 * Assets at or under this size factor (people, animals, birds, furniture —
 * the ones whose textures are swapped every frame) are baked up front;
 * everything else, vehicles included, on first use.
 */
const EAGER_MAX = 1.5;

/** Bake resolution (texture px per drawn px) actually used for each key. */
const bakedRes = new Map<string, number>();

/**
 * Texture px per drawn px: sharp enough for how close the asset is usually
 * seen, within the GPU's texture limits and a memory budget.
 */
function resFor(spec: AssetSpec, k: number): number {
  const authored = spec.res ?? ASSET_RES;
  const base = k <= EAGER_MAX ? authored * k : k * (spec.density ?? (k > 3 ? SCENERY_DENSITY : VEHICLE_DENSITY));
  const bySide = MAX_SIDE / Math.max(spec.w, spec.h);
  const byArea = Math.sqrt(MAX_PIXELS / (spec.w * spec.h));
  return Math.max(0.25, Math.min(base, bySide, byArea));
}

function bake(scene: Phaser.Scene, g: Phaser.GameObjects.Graphics, spec: AssetSpec): void {
  const k = sizeOf(spec.key);
  const res = resFor(spec, k);
  const w = Math.ceil(spec.w * res);
  const h = Math.ceil(spec.h * res);
  g.clear();
  g.setScale(1);
  g.scaleCanvas(res, res);
  spec.draw(new Pen(g, spec.ax, spec.ay, true, true));
  bakedRes.set(spec.key, res);
  if (spec.outline === false) {
    g.generateTexture(spec.key, w, h);
    return;
  }
  g.generateTexture(TMP_KEY, w, h);
  const src = scene.textures.get(TMP_KEY).getSourceImage() as HTMLCanvasElement;
  // The outline is enlarged with the asset; keep it from getting chunky on big scenery.
  scene.textures.addCanvas(spec.key, outlined(src, (OUTLINE_PX * res) / Math.sqrt(Math.max(1, k))));
  scene.textures.remove(TMP_KEY);
}

let bakeGfx: Phaser.GameObjects.Graphics | null = null;

/** Make sure an asset's texture exists (big scenery is baked on first use). */
export function ensureTexture(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) return;
  const spec = ASSET_BY_KEY.get(key);
  if (!spec) return;
  if (!bakeGfx || !bakeGfx.scene) bakeGfx = scene.make.graphics({ x: 0, y: 0 }, false);
  bake(scene, bakeGfx, spec);
}

/** Bake the small, frequently swapped assets up front (people, animals, vehicles, furniture). */
export function bakeAssets(scene: Phaser.Scene): void {
  for (const spec of ASSETS) if (sizeOf(spec.key) <= EAGER_MAX) ensureTexture(scene, spec.key);
}

/**
 * Free big scenery textures that nothing on screen uses any more (after a
 * location change), so visiting every location doesn't pile up GPU memory.
 */
export function pruneTextures(scene: Phaser.Scene): void {
  const used = new Set<string>();
  for (const o of scene.children.list) {
    const t = (o as Partial<Phaser.GameObjects.Image>).texture;
    if (t) used.add(t.key);
  }
  for (const key of [...bakedRes.keys()]) {
    if (sizeOf(key) <= EAGER_MAX) continue;
    // drop whichever of the original and its mirrored copy nothing shows
    const keep = used.has(key);
    const keepMirror = used.has(key + MIRROR);
    if (!keep && scene.textures.exists(key)) scene.textures.remove(key);
    if (!keepMirror && scene.textures.exists(key + MIRROR)) scene.textures.remove(key + MIRROR);
    if (!keep && !keepMirror) bakedRes.delete(key);
  }
}

/** Texture px per drawn px for a baked key (1 if not baked yet). */
export function resOf(key: string): number {
  return bakedRes.get(baseKey(key)) ?? 1;
}

const MIRROR = "~m";

function baseKey(key: string): string {
  return key.endsWith(MIRROR) ? key.slice(0, -MIRROR.length) : key;
}

/**
 * A left-right mirrored copy of an asset's texture. Sliced buildings use it
 * instead of flipX, because Phaser misplaces the cropped part of a flipped
 * image.
 */
export function mirroredTexture(scene: Phaser.Scene, key: string): string {
  const m = key + MIRROR;
  if (scene.textures.exists(m)) return m;
  ensureTexture(scene, key);
  const src = scene.textures.get(key).getSourceImage() as HTMLCanvasElement | HTMLImageElement;
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext("2d");
  if (!ctx) return key;
  ctx.translate(c.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  scene.textures.addCanvas(m, c);
  return m;
}

/** Add a baked asset at its real size, anchored at its ground point. */
export function placeAsset(scene: Phaser.Scene, key: string, x: number, y: number): Phaser.GameObjects.Image {
  ensureTexture(scene, key);
  const spec = ASSET_BY_KEY.get(key);
  const img = scene.add.image(x, y, key).setScale(sizeOf(key) / resOf(key));
  if (spec) img.setOrigin(spec.ax / spec.w, spec.ay / spec.h);
  return img;
}
