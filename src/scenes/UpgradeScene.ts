import Phaser from "phaser";
import { PALETTE } from "@/palette";
import { useGameStore } from "@state/store";
import { UPGRADES, costForLevel, type Upgrade } from "@data/upgrades";

export class UpgradeScene extends Phaser.Scene {
  constructor() {
    super({ key: "UpgradeScene" });
  }

  create(): void {
    const { width, height } = this.scale;

    this.add.rectangle(0, 0, width, height, PALETTE.INDIGO_DALAM).setOrigin(0, 0);

    // Top bar
    this.add
      .text(24, 24, "← Toko Peralatan", {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "18px",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true })
      .on("pointerdown", () => this.scene.start("SummaryScene"));

    this.add
      .text(
        width - 24,
        24,
        `Rp ${Math.floor(useGameStore.getState().rupiah).toLocaleString("id-ID")}`,
        {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "18px",
          fontStyle: "700",
          color: hex(PALETTE.LAMPU_MINYAK),
        },
      )
      .setOrigin(1, 0);

    const hint = this.add
      .text(width / 2, 60, "setiap upgrade mempercepat loop. pilih yang paling sakit.", {
        fontFamily: "Fraunces, serif",
        fontStyle: "italic",
        fontSize: "14px",
        color: hex(PALETTE.LAMPU_MINYAK),
      })
      .setOrigin(0.5)
      .setAlpha(0.7);
    void hint;

    let y = 120;
    for (const upgrade of UPGRADES) {
      this.drawRow(upgrade, y);
      y += 108;
    }

    // Bottom actions
    this.makeButton(width / 2, height - 60, "Buka Warung", () => {
      this.scene.start("StallScene");
    });
  }

  private drawRow(upgrade: Upgrade, y: number): void {
    const { width } = this.scale;
    const currentLevel = useGameStore.getState().upgrades[upgrade.id] ?? 0;
    const atMax = currentLevel >= upgrade.maxLevel;
    const nextCost = atMax ? 0 : costForLevel(upgrade.baseCost, currentLevel + 1);
    const canAfford = atMax ? false : useGameStore.getState().rupiah >= nextCost;

    const card = this.add.container(width / 2, y);
    const bg = this.add
      .rectangle(0, 0, width - 48, 90, PALETTE.BIRU_WAYANG)
      .setStrokeStyle(1, atMax ? PALETTE.KUNINGAN : PALETTE.LAMPU_MINYAK, atMax ? 0.6 : 0.3);

    const title = this.add
      .text(-width / 2 + 36, -22, upgrade.displayName, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "20px",
        fontStyle: "700",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0, 0.5);

    // Level pips
    const pipY = 4;
    const pipStartX = -width / 2 + 36;
    for (let i = 0; i < upgrade.maxLevel; i++) {
      const pip = this.add
        .rectangle(pipStartX + i * 16, pipY, 12, 6, i < currentLevel ? PALETTE.LAMPU_MINYAK : PALETTE.ASAP)
        .setStrokeStyle(1, PALETTE.KUNINGAN, i < currentLevel ? 1 : 0.3);
      card.add(pip);
    }
    const levelText = this.add
      .text(pipStartX + upgrade.maxLevel * 16 + 8, pipY, `${currentLevel}/${upgrade.maxLevel}`, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "12px",
        color: hex(PALETTE.LAMPU_MINYAK),
      })
      .setOrigin(0, 0.5);

    const desc = this.add
      .text(-width / 2 + 36, 24, upgrade.effectDesc, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "12px",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0, 0.5)
      .setAlpha(0.7);

    const buyLabel = atMax ? "Maks" : `Rp ${nextCost.toLocaleString("id-ID")}`;
    const btn = this.add.container(width / 2 - 100, 0);
    const btnColor = atMax
      ? PALETTE.ASAP
      : canAfford
        ? PALETTE.LAMPU_MINYAK
        : PALETTE.ASAP;
    const btnBg = this.add
      .rectangle(0, 0, 160, 44, btnColor)
      .setStrokeStyle(1, PALETTE.KUNINGAN, atMax || !canAfford ? 0.5 : 1);
    const btnText = this.add
      .text(0, 0, buyLabel, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "14px",
        fontStyle: "700",
        color: hex(
          atMax
            ? PALETTE.KERTAS_TUA
            : canAfford
              ? PALETTE.INDIGO_DALAM
              : PALETTE.KERTAS_TUA,
        ),
      })
      .setOrigin(0.5)
      .setAlpha(atMax || !canAfford ? 0.7 : 1);

    btn.add([btnBg, btnText]);
    btn.setSize(160, 44);

    if (!atMax && canAfford) {
      btn.setInteractive({ useHandCursor: true });
      btn.on("pointerdown", () => {
        this.tweens.add({ targets: btn, scale: 0.95, duration: 80, yoyo: true });
        const ok = useGameStore.getState().buyUpgrade(upgrade.id, nextCost);
        if (ok) this.scene.restart();
      });
    }

    card.add([bg, title, levelText, desc, btn]);
  }

  private makeButton(x: number, y: number, label: string, onPress: () => void): void {
    const container = this.add.container(x, y);
    const bg = this.add
      .rectangle(0, 0, 320, 48, PALETTE.LAMPU_MINYAK)
      .setStrokeStyle(2, PALETTE.KUNINGAN);
    const text = this.add
      .text(0, 0, label, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "17px",
        fontStyle: "700",
        color: hex(PALETTE.INDIGO_DALAM),
      })
      .setOrigin(0.5);
    container.add([bg, text]);
    container.setSize(320, 48);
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
