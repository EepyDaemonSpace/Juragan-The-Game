/**
 * The day/night sky over the restaurant (design/gdd/gameplay-loop.md §4.3): a colour and
 * strength for any clock minute. The scene draws it as a multiply layer over the world,
 * under coin pops and tip bubbles; the DOM HUD is never tinted.
 */

/**
 * Day/night tint keyframes by clock minute (§4.3 colours), blended between. The overlay
 * multiplies, which is gentler than §4.3's plain-overlay alphas, so night runs deeper.
 */
const SKY: readonly { m: number; rgb: readonly [number, number, number]; a: number }[] = [
  { m: 0, rgb: [15, 24, 56], a: 0.62 },
  { m: 300, rgb: [15, 24, 56], a: 0.6 },
  { m: 390, rgb: [255, 231, 194], a: 0.14 },
  { m: 540, rgb: [255, 231, 194], a: 0.05 },
  { m: 600, rgb: [255, 255, 255], a: 0 },
  { m: 930, rgb: [255, 255, 255], a: 0 },
  { m: 1020, rgb: [255, 179, 107], a: 0.24 },
  { m: 1110, rgb: [26, 42, 92], a: 0.45 },
  { m: 1170, rgb: [26, 42, 92], a: 0.52 },
  { m: 1320, rgb: [15, 24, 56], a: 0.6 },
  { m: 1440, rgb: [15, 24, 56], a: 0.62 },
];

export function skyAt(worldMinutes: number): { color: number; alpha: number } {
  const m = ((worldMinutes % 1440) + 1440) % 1440;
  // m is 0 … 1439 and the last keyframe is 1440, so a later keyframe always exists
  const i = Math.max(1, SKY.findIndex((k) => k.m > m));
  const a = SKY[i - 1];
  const b = SKY[i];
  if (!a || !b) return { color: 0xffffff, alpha: 0 };
  const f = b.m === a.m ? 0 : (m - a.m) / (b.m - a.m);
  const mix = (x: number, y: number): number => Math.round(x + (y - x) * f);
  // a clear midday fades from the colour of the hour around it, not from white
  const rgb = a.a === 0 ? b.rgb : b.a === 0 ? a.rgb : ([mix(a.rgb[0], b.rgb[0]), mix(a.rgb[1], b.rgb[1]), mix(a.rgb[2], b.rgb[2])] as const);
  return { color: (rgb[0] << 16) | (rgb[1] << 8) | rgb[2], alpha: a.a + (b.a - a.a) * f };
}
