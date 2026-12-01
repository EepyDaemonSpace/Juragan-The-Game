/**
 * Jeda overlay. Spec: blueprint/04_UI_WIREFRAMES.md §5
 *
 * Launched on top of StallScene (which is paused, not stopped). Returning
 * resumes the shift exactly where the player left it.
 */

import Phaser from "phaser";
import { PALETTE } from "@/palette";
import { useGameStore } from "@state/store";

export class PauseScene extends Phaser.Scene {
  constructor() {
    super({ key: "PauseScene" });
  }

  create(): void {
    const { width, height } = this.scale;

    // Scrim
    this.add.rectangle(0, 0, width, height, PALETTE.INDIGO_DALAM, 0.85).setOrigin(0, 0);

    // Card
    const cardY = height / 2;
    const card = this.add
      .rectangle(width / 2, cardY, width - 80, 520, PALETTE.BIRU_WAYANG, 0.95)
      .setStrokeStyle(1, PALETTE.LAMPU_MINYAK, 0.5);
    void card;

    this.add
      .text(width / 2, cardY - 220, "— Jeda —", {
        fontFamily: "Fraunces, serif",
        fontStyle: "italic",
        fontSize: "28px",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, cardY - 170, "warung tidak tutup, hanya menunggu.", {
        fontFamily: "Fraunces, serif",
        fontStyle: "italic",
        fontSize: "14px",
        color: hex(PALETTE.LAMPU_MINYAK),
      })
      .setOrigin(0.5)
      .setAlpha(0.8);

    this.makeButton(width / 2, cardY - 90, "Lanjut Masak", () => {
      this.scene.stop();
      this.scene.resume("StallScene");
    });

    this.makeButton(width / 2, cardY - 20, "Toko Peralatan", () => {
      useGameStore.getState().endShift();
      this.scene.stop("StallScene");
      this.scene.stop();
      this.scene.start("UpgradeScene");
    });

    this.makeButton(width / 2, cardY + 50, "Tutup Warung", () => {
      useGameStore.getState().endShift();
      this.scene.stop("StallScene");
      this.scene.stop();
      this.scene.start("SummaryScene");
    });

    this.makeButton(width / 2, cardY + 160, "Menu Utama", () => {
      useGameStore.getState().endShift();
      this.scene.stop("StallScene");
      this.scene.stop();
      this.scene.start("MainMenuScene");
    }, true);
  }

  private makeButton(
    x: number,
    y: number,
    label: string,
    onPress: () => void,
    subtle = false,
  ): void {
    const container = this.add.container(x, y);
    const bg = this.add
      .rectangle(0, 0, 360, 56, subtle ? PALETTE.ASAP : PALETTE.LAMPU_MINYAK)
      .setStrokeStyle(2, subtle ? PALETTE.LAMPU_MINYAK : PALETTE.KUNINGAN, subtle ? 0.4 : 1);
    const text = this.add
      .text(0, 0, label, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "18px",
        fontStyle: "700",
        color: hex(subtle ? PALETTE.KERTAS_TUA : PALETTE.INDIGO_DALAM),
      })
      .setOrigin(0.5);

    container.add([bg, text]);
    container.setSize(360, 56);
    container.setInteractive({ useHandCursor: true });
    container.on("pointerdown", () => {
      this.tweens.add({ targets: container, scale: 0.97, duration: 80, yoyo: true });
      onPress();
    });
  }
}

function hex(n: number): string {
  return "#" + n.toString(16).padStart(6, "0");
}
