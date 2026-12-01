import Phaser from "phaser";

/**
 * Preloads every static asset in /public/assets.
 * All sprites are SVG (vector) — Phaser rasterizes them on load.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  preload(): void {
    // Characters
    this.load.svg("char.cook", "/assets/characters/cook.svg", { width: 120, height: 180 });
    this.load.svg("char.anak_sekolah", "/assets/characters/anak_sekolah.svg", {
      width: 100,
      height: 160,
    });
    this.load.svg("char.tukang_ojek", "/assets/characters/tukang_ojek.svg", {
      width: 100,
      height: 160,
    });
    this.load.svg("char.pegawai", "/assets/characters/pegawai.svg", {
      width: 100,
      height: 160,
    });

    // Dishes
    this.load.svg("dish.nasi_goreng", "/assets/dishes/nasi_goreng.svg", {
      width: 128,
      height: 128,
    });
    this.load.svg("dish.mie_goreng", "/assets/dishes/mie_goreng.svg", {
      width: 128,
      height: 128,
    });
    this.load.svg("dish.es_teh", "/assets/dishes/es_teh.svg", { width: 128, height: 128 });
    this.load.svg("dish.kopi_tubruk", "/assets/dishes/kopi_tubruk.svg", {
      width: 128,
      height: 128,
    });

    // Ingredients
    this.load.svg("ing.rice", "/assets/ingredients/rice.svg", { width: 72, height: 72 });
    this.load.svg("ing.egg", "/assets/ingredients/egg.svg", { width: 72, height: 72 });
    this.load.svg("ing.noodle", "/assets/ingredients/noodle.svg", { width: 72, height: 72 });
    this.load.svg("ing.tea", "/assets/ingredients/tea.svg", { width: 72, height: 72 });
    this.load.svg("ing.coffee", "/assets/ingredients/coffee.svg", { width: 72, height: 72 });
    this.load.svg("ing.ice", "/assets/ingredients/ice.svg", { width: 72, height: 72 });
    this.load.svg("ing.water_hot", "/assets/ingredients/water_hot.svg", {
      width: 72,
      height: 72,
    });

    // Stall + backdrop
    this.load.svg("stall.backdrop", "/assets/stall/backdrop.svg", { width: 720, height: 800 });
    this.load.svg("stall.stall", "/assets/stall/stall.svg", { width: 560, height: 420 });

    // UI batik motifs
    this.load.svg("ui.batik_kawung", "/assets/ui/batik_kawung.svg", { width: 120, height: 120 });
    this.load.svg("ui.batik_parang", "/assets/ui/batik_parang.svg", { width: 120, height: 120 });
    this.load.svg("ui.batik_mega_mendung", "/assets/ui/batik_mega_mendung.svg", {
      width: 120,
      height: 120,
    });
    this.load.svg("ui.batik_truntum", "/assets/ui/batik_truntum.svg", {
      width: 120,
      height: 120,
    });
    this.load.svg("ui.batik_sekar_jagad", "/assets/ui/batik_sekar_jagad.svg", {
      width: 120,
      height: 120,
    });

    // Progress bar for the load
    const { width, height } = this.scale;
    const barBg = this.add.rectangle(width / 2, height / 2, 300, 4, 0x4a4a52);
    const bar = this.add
      .rectangle(width / 2 - 150, height / 2, 0, 4, 0xe8a54a)
      .setOrigin(0, 0.5);

    this.load.on("progress", (p: number) => {
      bar.width = 300 * p;
    });
    this.load.on("complete", () => {
      barBg.destroy();
      bar.destroy();
    });
  }

  create(): void {
    this.time.delayedCall(200, () => {
      this.scene.start("MainMenuScene");
    });
  }
}
