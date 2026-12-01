import Phaser from "phaser";
import { PALETTE } from "@/palette";
import { useGameStore } from "@state/store";

export class MainMenuScene extends Phaser.Scene {
  constructor() {
    super({ key: "MainMenuScene" });
  }

  create(): void {
    const { width, height } = this.scale;

    this.add.image(width / 2, height * 0.4, "stall.backdrop").setDisplaySize(width, height * 0.8);
    this.add.image(width / 2, height * 0.78, "stall.stall").setDisplaySize(width, 460);

    // Pulsing lamp glow
    const glow = this.add.circle(width / 2, height * 0.56, 90, PALETTE.LAMPU_MINYAK, 0.25);
    this.tweens.add({
      targets: glow,
      alpha: { from: 0.18, to: 0.32 },
      duration: 1800,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    // Title card panel
    this.add
      .rectangle(width / 2, height * 0.26, width - 80, 180, PALETTE.INDIGO_DALAM, 0.78)
      .setStrokeStyle(1, PALETTE.LAMPU_MINYAK, 0.4);

    this.add
      .text(width / 2, height * 0.21, "Warung Mimpi", {
        fontFamily: "Fraunces, 'Playfair Display', serif",
        fontSize: "60px",
        fontStyle: "italic",
        color: hex(PALETTE.LAMPU_MINYAK),
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height * 0.29, "sebuah warung yang buka selamanya", {
        fontFamily: "Fraunces, serif",
        fontSize: "18px",
        fontStyle: "italic",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0.5)
      .setAlpha(0.85);

    const state = useGameStore.getState();
    const hasSave = state.nightsPlayed > 0;
    const primaryLabel = hasSave ? "Lanjutkan" : "Mulai Malam";

    this.makeButton(width / 2, height * 0.42, primaryLabel, () => {
      this.scene.start("StallScene");
    });

    if (hasSave) {
      this.makeButton(width / 2, height * 0.5, "Toko Peralatan", () => {
        this.scene.start("UpgradeScene");
      });

      // Stats strip
      this.add
        .text(
          width / 2,
          height * 0.58,
          `malam ke-${state.nightsPlayed}   •   ${state.customersServedTotal} pelanggan   •   rekor ${state.bestStreak}`,
          {
            fontFamily: "Plus Jakarta Sans, sans-serif",
            fontSize: "13px",
            color: hex(PALETTE.KERTAS_TUA),
          },
        )
        .setOrigin(0.5)
        .setAlpha(0.7);
    }

    this.add
      .text(width - 20, height - 20, "v0.0.2", {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "12px",
        color: hex(PALETTE.ASAP),
      })
      .setOrigin(1, 1);

    // Welcome-back idle panel
    const idleEarnings = state.pendingIdleEarnings;
    if (idleEarnings > 0) {
      this.showIdlePanel(idleEarnings, state.pendingIdleHours);
    }
  }

  private makeButton(x: number, y: number, label: string, onPress: () => void): void {
    const container = this.add.container(x, y);
    const bg = this.add
      .rectangle(0, 0, 360, 60, PALETTE.LAMPU_MINYAK)
      .setStrokeStyle(2, PALETTE.KUNINGAN);
    const text = this.add
      .text(0, 0, label, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "20px",
        fontStyle: "700",
        color: hex(PALETTE.INDIGO_DALAM),
      })
      .setOrigin(0.5);
    container.add([bg, text]);
    container.setSize(360, 60);
    container.setInteractive({ useHandCursor: true });
    container.on("pointerdown", () => {
      this.tweens.add({ targets: container, scale: 0.97, duration: 80, yoyo: true });
      onPress();
    });
  }

  private showIdlePanel(amount: number, hours: number): void {
    const { width, height } = this.scale;

    const panel = this.add.container(width / 2, height * 0.08);
    const bg = this.add
      .rectangle(0, 0, 600, 120, PALETTE.BIRU_WAYANG, 0.95)
      .setStrokeStyle(1, PALETTE.LAMPU_MINYAK);

    const title = this.add
      .text(0, -32, "Selamat datang kembali.", {
        fontFamily: "Fraunces, serif",
        fontStyle: "italic",
        fontSize: "22px",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0.5);

    const line = this.add
      .text(0, 4, `+Rp ${formatRupiah(amount)}  (${hours.toFixed(1)} jam)`, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "20px",
        fontStyle: "700",
        color: hex(PALETTE.LAMPU_MINYAK),
      })
      .setOrigin(0.5);

    const cta = this.add
      .text(0, 38, "terima kasih", {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "13px",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0.5)
      .setAlpha(0.8);

    panel.add([bg, title, line, cta]);
    panel.setSize(600, 120);
    panel.setInteractive({ useHandCursor: true });
    panel.once("pointerdown", () => {
      useGameStore.getState().claimIdleEarnings();
      panel.destroy();
    });
  }
}

function hex(n: number): string {
  return "#" + n.toString(16).padStart(6, "0");
}

function formatRupiah(n: number): string {
  return Math.floor(n).toLocaleString("id-ID");
}
