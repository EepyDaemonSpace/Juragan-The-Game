/**
 * Thumbnails of baked game textures for the DOM HUD (the Design panel shows
 * the real decor sprites). The Phaser scene registers a provider once its
 * textures exist; until then previews are simply empty.
 */

type Provider = (key: string) => string | null;

let provider: Provider | null = null;
const cache = new Map<string, string>();

export function setPreviewProvider(fn: Provider): void {
  provider = fn;
  cache.clear();
}

/** A data URL for an asset's texture, or "" when none is available yet. */
export function previewSrc(key: string): string {
  const hit = cache.get(key);
  if (hit) return hit;
  let url: string | null = null;
  try {
    url = provider?.(key) ?? null;
  } catch (err) {
    console.debug("[previews] could not render", key, err);
  }
  if (url) cache.set(key, url);
  return url ?? "";
}
