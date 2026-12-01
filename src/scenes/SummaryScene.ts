import Phaser from "phaser";
import { PALETTE } from "@/palette";
import { useGameStore } from "@state/store";

const FLAVOR_LINES = [
  "Kucing kampung ikut makan malam ini.",
  "Hujan mampir sebentar, lalu pergi.",
  "Seorang mahasiswa lupa bukunya di bangku.",
  "Angin malam membawa aroma melati.",
  "Satu lampu padam, satu dinyalakan.",
  "Suara jangkrik lebih ramai dari biasanya.",
  "Bulan sembunyi di balik awan tipis.",
];

export class SummaryScene extends Phaser.Scene {
  constructor() {
    super({ key: "SummaryScene" });
  }

  create(): void {
    const { width, height } = this.scale;
    const state = useGameStore.getState();

    this.add.rectangle(0, 0, width, height, PALETTE.INDIGO_DALAM, 0.98).setOrigin(0, 0);

    const night = state.nightsPlayed;

    this.add
      .text(width / 2, height * 0.15, `— Malam ke-${night} —`, {
        fontFamily: "Fraunces, 'Playfair Display', serif",
        fontStyle: "italic",
        fontSize: "32px",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0.5);

    const flavor = FLAVOR_LINES[Math.floor(Math.random() * FLAVOR_LINES.length)] ?? FLAVOR_LINES[0]!;
    this.add
      .text(width / 2, height * 0.22, flavor, {
        fontFamily: "Fraunces, serif",
        fontStyle: "italic",
        fontSize: "18px",
        color: hex(PALETTE.LAMPU_MINYAK),
        wordWrap: { width: width - 80 },
        align: "center",
      })
      .setOrigin(0.5);

    const regulars = Object.values(state.regulars).filter((r) => r?.isRegular).length;
    const stationLevels = Object.values(state.stationLevels).reduce((a, b) => a + (b ?? 0), 0);

    const stats: Array<[string, string]> = [
      ["Pendapatan malam ini", `Rp ${fmt(state.lastNightEarnings)}`],
      ["Porsi dilayani", `${state.lastNightCustomers}`],
      ["Total level stasiun", `${stationLevels}`],
      ["Pelanggan tetap", `${regulars}`],
      ["Bintang", `${state.bintang} ★`],
      ["Total rupiah", `Rp ${fmt(state.rupiah)}`],
    ];

    let y = height * 0.33;
    for (const [label, value] of stats) {
      this.add
        .text(width * 0.12, y, label, {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "15px",
          color: hex(PALETTE.KERTAS_TUA),
        })
        .setOrigin(0, 0)
        .setAlpha(0.8);

      this.add
        .text(width * 0.88, y, value, {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "15px",
          fontStyle: "700",
          color: hex(PALETTE.LAMPU_MINYAK),
        })
        .setOrigin(1, 0);

      y += 38;
    }

    // Pasar malam banner — every 7 nights, show "besok"
    const nightsUntilEvent = 7 - ((state.nightsPlayed) % 7);
    if (nightsUntilEvent === 1) {
      this.add
        .rectangle(width / 2, y + 14, width - 80, 44, PALETTE.BARA, 0.85)
        .setStrokeStyle(1, PALETTE.KUNINGAN);
      this.add
        .text(width / 2, y + 14, "★  Pasar Malam besok  ★", {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "16px",
          fontStyle: "700",
          color: hex(PALETTE.KERTAS_TUA),
        })
        .setOrigin(0.5);
      y += 60;
    }

    this.makeButton(width / 2, height * 0.78, "Buka Lagi", () => {
      this.scene.start("StallScene");
    });

    this.makeButton(width / 2, height * 0.85, "Toko Peralatan", () => {
      this.scene.start("UpgradeScene");
    }, true);

    this.makeButton(width / 2, height * 0.92, "Menu Utama", () => {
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
      .rectangle(0, 0, 360, 48, subtle ? PALETTE.BIRU_WAYANG : PALETTE.LAMPU_MINYAK)
      .setStrokeStyle(2, subtle ? PALETTE.LAMPU_MINYAK : PALETTE.KUNINGAN, subtle ? 0.6 : 1);
    const text = this.add
      .text(0, 0, label, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "17px",
        fontStyle: "700",
        color: hex(subtle ? PALETTE.KERTAS_TUA : PALETTE.INDIGO_DALAM),
      })
      .setOrigin(0.5);
    container.add([bg, text]);
    container.setSize(360, 48);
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

function fmt(n: number): string {
  return Math.floor(n).toLocaleString("id-ID");
}
