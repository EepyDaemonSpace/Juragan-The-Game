/**
 * Howler-backed audio bus mixer with graceful missing-file handling.
 * Three buses: music, ambient, sfx. Spec: blueprint/05_AUDIO.md
 *
 * Audio files are expected in /assets/audio/. If a file is missing, the
 * mixer logs a debug note and continues silently — gameplay never breaks
 * due to missing sound.
 */

import { Howl, Howler } from "howler";

export type Bus = "music" | "ambient" | "sfx";

const busVolume: Record<Bus, number> = {
  music: 0.6,
  ambient: 0.5,
  sfx: 0.8,
};

const activeSounds: Partial<Record<Bus, Howl>> = {};

Howler.autoUnlock = true;

export function setBusVolume(bus: Bus, v: number): void {
  busVolume[bus] = Math.min(Math.max(v, 0), 1);
  const sound = activeSounds[bus];
  if (sound) sound.volume(busVolume[bus]);
}

export function getBusVolume(bus: Bus): number {
  return busVolume[bus];
}

export interface PlayOptions {
  readonly loop?: boolean;
  readonly fadeInMs?: number;
}

export function playOnBus(bus: Bus, src: string, opts: PlayOptions = {}): void {
  stopBus(bus);
  const sound = new Howl({
    src: [src],
    loop: opts.loop ?? false,
    volume: opts.fadeInMs ? 0 : busVolume[bus],
    html5: false,
    onloaderror: (_id, err) => {
      console.debug(`[audio] load error on ${src}:`, err);
    },
    onplayerror: (_id, err) => {
      console.debug(`[audio] play error on ${src}:`, err);
    },
  });
  sound.play();
  if (opts.fadeInMs) sound.fade(0, busVolume[bus], opts.fadeInMs);
  activeSounds[bus] = sound;
}

export function stopBus(bus: Bus, fadeOutMs = 0): void {
  const sound = activeSounds[bus];
  if (!sound) return;
  if (fadeOutMs > 0) {
    sound.fade(sound.volume(), 0, fadeOutMs);
    setTimeout(() => sound.stop(), fadeOutMs);
  } else {
    sound.stop();
  }
  delete activeSounds[bus];
}

/** Fire a one-shot SFX. Missing-file safe. */
export function sfx(src: string, volumeScale = 1): void {
  const sound = new Howl({
    src: [src],
    volume: busVolume.sfx * volumeScale,
    onloaderror: () => {
      /* silent miss */
    },
  });
  sound.play();
}

/**
 * Canonical SFX keys — scenes call these, mixer resolves to the file path.
 * Keeps scene code decoupled from asset layout.
 */
export const SFX = {
  tap: "/assets/audio/sfx/tap.ogg",
  sizzle: "/assets/audio/sfx/sizzle.ogg",
  coin: "/assets/audio/sfx/coin.ogg",
  serveGood: "/assets/audio/sfx/serve_good.ogg",
  serveBad: "/assets/audio/sfx/serve_bad.ogg",
  customerArrives: "/assets/audio/sfx/customer_arrives.ogg",
  regularArrives: "/assets/audio/sfx/regular_arrives.ogg",
} as const;

export const MUSIC = {
  ambientKampung: "/assets/audio/ambient/kampung_night.ogg",
} as const;
