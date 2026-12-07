import Phaser from "phaser";
import { inject } from "@vercel/analytics";
import { RestaurantScene } from "@scenes/RestaurantScene";
import { initializeAuth } from "@sb/auth";
import { hydrateLocal, startAutosave, syncCloud, useTycoon } from "@state/tycoon-store";
import { Hud } from "./ui/hud";
import { TestProvider, UnavailableProvider, setPaymentProvider } from "@game/tycoon/payments";
import "./styles/tycoon.css";

// Vercel Web Analytics: cookieless page views. Production builds only, so local play sends nothing.
if (import.meta.env.PROD) inject({ mode: "production", framework: "vite" });

async function start(): Promise<void> {
  // this device's save first, so a slow or unreachable cloud never holds the game on the splash (A2-001)
  await hydrateLocal();
  startAutosave();

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: "game-root",
    backgroundColor: "#7cc85a",
    scale: {
      mode: Phaser.Scale.RESIZE,
      // A hidden/collapsed host can report 0×0, which WebGL can't render to.
      width: Math.max(320, window.innerWidth),
      height: Math.max(320, window.innerHeight),
      min: { width: 320, height: 320 },
    },
    render: {
      pixelArt: false,
      antialias: true,
      roundPixels: false,
    },
    scene: [RestaurantScene],
    disableContextMenu: true,
    fps: {
      target: 60,
      forceSetTimeOut: false,
    },
    dom: {
      createContainer: false,
    },
  };

  const game = new Phaser.Game(config);
  void syncCloud(initializeAuth);

  game.events.once(Phaser.Core.Events.READY, () => {
    const overlay = document.getElementById("ui-overlay");
    if (overlay) {
      const hud = new Hud(overlay);
      // Real money only moves through a server-verified provider; until one is set up,
      // dev builds simulate purchases (clearly labelled) and production shows the shop as unavailable.
      setPaymentProvider(import.meta.env.DEV ? new TestProvider((item) => hud.confirmTestPurchase(item)) : new UnavailableProvider());
    }
    const splash = document.getElementById("boot-splash");
    if (splash) splash.setAttribute("aria-hidden", "true");
  });

  if (import.meta.env.DEV) {
    // Dev-only handles for debugging and headless checks.
    const w = window as unknown as { __game?: Phaser.Game; __tycoon?: typeof useTycoon };
    w.__game = game;
    w.__tycoon = useTycoon;
  }
}

void start().catch((err: unknown) => {
  console.error("[juragan] fatal boot error", err);
  const splash = document.getElementById("boot-splash");
  if (splash) {
    splash.innerHTML = `<div class="boot-splash__inner">
      <p class="boot-splash__title">Warung gagal buka.</p>
      <p class="boot-splash__hint">Coba muat ulang halaman.</p>
    </div>`;
  }
});
