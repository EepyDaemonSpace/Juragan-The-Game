/**
 * Isometric restaurant tycoon scene.
 *
 * Visual model: top-down iso diorama of a small warung-tycoon restaurant —
 * floor tiles, back walls, kitchen counter with 4 stations along the back,
 * dining tables in front, entrance opening at the bottom, grass + pavement
 * surround. The reference art is a commercial sprite-based game; this scene
 * approximates the SHAPE with procedural geometry and the existing dish SVGs.
 *
 * Gameplay model: unchanged from the idle-restaurant loop. Tap a kitchen
 * station to run one cycle, buy Upgrade / Manajer per station, stations with
 * a manager auto-cycle forever. Money flies into the top-right counter.
 */

import Phaser from "phaser";
import { PALETTE } from "@/palette";
import { useGameStore } from "@state/store";
import type { DishId } from "@data/dishes";
import {
  STATIONS,
  upgradeCost,
  cycleTimeMs,
  type StationDef,
} from "@game/idle-stations";
import { ARCHETYPES, type ArchetypeId } from "@data/customers";

const SHIFT_LENGTH_MS = 300_000;

// Iso projection parameters (per tile).
const TILE_W = 104;
const TILE_H = 52;

// Restaurant floor grid.
const GRID_W = 6;
const GRID_H = 6;
const WALL_HEIGHT = 84;

// Tile coords for kitchen-counter stations (row 0 — back wall).
const STATION_TILES: readonly [number, number][] = [
  [1, 0],
  [2, 0],
  [3, 0],
  [4, 0],
];
// Dining tables (gx, gy).
const TABLE_TILES: readonly [number, number][] = [
  [1, 3],
  [4, 3],
  [2, 5],
];
// Entrance opening (bottom-right corner).
const ENTRANCE_TILE: [number, number] = [5, 5];

interface StationView {
  readonly def: StationDef;
  readonly dishSprite: Phaser.GameObjects.Image;
  readonly counterBase: Phaser.GameObjects.Graphics;
  readonly progressRing: Phaser.GameObjects.Graphics;
  readonly levelBadge: Phaser.GameObjects.Text;
  readonly tapHint: Phaser.GameObjects.Text;
  readonly upgradeBtn: Phaser.GameObjects.Container;
  readonly upgradeLabel: Phaser.GameObjects.Text;
  readonly upgradeBg: Phaser.GameObjects.Rectangle;
  readonly managerBtn: Phaser.GameObjects.Container;
  readonly managerLabel: Phaser.GameObjects.Text;
  readonly managerBg: Phaser.GameObjects.Rectangle;
  readonly screenX: number;
  readonly screenY: number;
  cycleStartedAt: number;
  isRunning: boolean;
}

interface AmbientCustomer {
  sprite: Phaser.GameObjects.Image;
  stage: "arriving" | "sitting" | "leaving";
  tableTile: [number, number];
  arrivedAt: number;
}

export class StallScene extends Phaser.Scene {
  private clockText!: Phaser.GameObjects.Text;
  private rupiahText!: Phaser.GameObjects.Text;
  private bintangText!: Phaser.GameObjects.Text;
  private rateText!: Phaser.GameObjects.Text;
  private shiftStartedAt = 0;

  private originX = 0;
  private originY = 0;

  private stations = new Map<DishId, StationView>();
  private ambientCustomers: AmbientCustomer[] = [];
  private lastCustomerSpawnAt = 0;
  private rateUpdateTimer = 0;

  constructor() {
    super({ key: "StallScene" });
  }

  create(): void {
    const { width } = this.scale;
    this.shiftStartedAt = this.time.now;
    useGameStore.getState().startShift();

    this.drawEnvironment();

    // Place the iso origin so the diorama is centered horizontally and sits
    // in the upper half of the viewport, leaving the bottom for controls.
    this.originX = width / 2;
    this.originY = 260;

    this.drawFloor();
    this.drawWalls();
    this.drawFurniture();
    this.drawStations();

    this.drawTopBar();
    this.drawControlStrip();

    // Seed one ambient customer so the restaurant doesn't look dead.
    this.lastCustomerSpawnAt = this.time.now - 5000;

    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => this.tickClock(),
    });
    this.time.delayedCall(SHIFT_LENGTH_MS, () => this.endShift());
  }

  override update(_t: number, deltaMs: number): void {
    const now = this.time.now;

    // Tick running stations
    for (const view of this.stations.values()) {
      if (view.isRunning) this.tickCycle(view, now);
    }

    // Ambient customer spawner
    if (now - this.lastCustomerSpawnAt > 4500 && this.ambientCustomers.length < TABLE_TILES.length) {
      this.spawnAmbientCustomer(now);
      this.lastCustomerSpawnAt = now;
    }
    this.tickAmbientCustomers(now);

    this.rateUpdateTimer += deltaMs;
    if (this.rateUpdateTimer > 500) {
      this.rateUpdateTimer = 0;
      const rate = useGameStore.getState().ratePerMinute();
      this.rateText.setText(`Rp ${Math.floor(rate).toLocaleString("id-ID")}/menit`);
    }
  }

  // ─── environment (grass, street, exterior) ───────────────────────────────

  private drawEnvironment(): void {
    const { width, height } = this.scale;

    // Grass background (full viewport)
    this.add.rectangle(0, 0, width, height, PALETTE.RUMPUT_HIJAU).setOrigin(0, 0);

    // Street pattern — two horizontal bands top and bottom
    const streetY1 = 88 + 30;
    const streetY2 = height - 220;
    this.add.rectangle(0, streetY1, width, 68, PALETTE.ASPAL).setOrigin(0, 0);
    this.add.rectangle(0, streetY2, width, 68, PALETTE.ASPAL).setOrigin(0, 0);

    // Dashed road center lines
    const dashedCfg = [streetY1 + 34, streetY2 + 34];
    for (const y of dashedCfg) {
      for (let x = 10; x < width; x += 54) {
        this.add.rectangle(x, y, 24, 4, PALETTE.KERTAS_TUA, 0.85).setOrigin(0, 0.5);
      }
    }

    // Sidewalk between road and restaurant plot
    this.add.rectangle(0, streetY1 + 68, width, 14, PALETTE.TROTOAR).setOrigin(0, 0);
    this.add.rectangle(0, streetY2 - 14, width, 14, PALETTE.TROTOAR).setOrigin(0, 0);

    // A few parked cars to echo the reference (chunky rect primitives)
    this.drawParkedCar(90, streetY1 + 24, PALETTE.BARA);
    this.drawParkedCar(200, streetY1 + 24, PALETTE.KUNINGAN);
    this.drawParkedCar(310, streetY1 + 24, PALETTE.HUJAN);
    this.drawParkedCar(width - 180, streetY2 + 28, PALETTE.BARA);
    this.drawParkedCar(width - 80, streetY2 + 28, PALETTE.MELATI);

    // Trees / shrub blobs on the grass
    this.drawShrub(30, 1000);
    this.drawShrub(width - 40, 1000);
    this.drawShrub(40, 900);
    this.drawShrub(width - 50, 880);
  }

  private drawParkedCar(cx: number, cy: number, color: number): void {
    const body = this.add
      .rectangle(cx, cy, 70, 32, color)
      .setOrigin(0, 0)
      .setStrokeStyle(2, PALETTE.INDIGO_DALAM);
    const cabin = this.add
      .rectangle(cx + 12, cy - 10, 46, 14, color)
      .setOrigin(0, 0)
      .setStrokeStyle(2, PALETTE.INDIGO_DALAM);
    const window1 = this.add
      .rectangle(cx + 15, cy - 7, 18, 8, PALETTE.HUJAN, 0.9)
      .setOrigin(0, 0);
    const window2 = this.add
      .rectangle(cx + 37, cy - 7, 18, 8, PALETTE.HUJAN, 0.9)
      .setOrigin(0, 0);
    const wheel1 = this.add.circle(cx + 14, cy + 32, 6, PALETTE.INDIGO_DALAM);
    const wheel2 = this.add.circle(cx + 58, cy + 32, 6, PALETTE.INDIGO_DALAM);
    void [body, cabin, window1, window2, wheel1, wheel2];
  }

  private drawShrub(cx: number, cy: number): void {
    const trunk = this.add
      .rectangle(cx, cy, 8, 24, PALETTE.GENTENG_MERAH_DARK)
      .setOrigin(0.5, 0);
    const foliage = this.add
      .circle(cx, cy - 4, 26, PALETTE.RUMPUT_HIJAU_DARK)
      .setStrokeStyle(2, PALETTE.INDIGO_DALAM);
    const highlight = this.add.circle(cx - 6, cy - 10, 12, PALETTE.RUMPUT_HIJAU);
    void [trunk, foliage, highlight];
  }

  // ─── iso floor + walls + furniture ───────────────────────────────────────

  private isoToScreen(gx: number, gy: number): [number, number] {
    return [
      this.originX + (gx - gy) * (TILE_W / 2),
      this.originY + (gx + gy) * (TILE_H / 2),
    ];
  }

  private drawFloor(): void {
    const g = this.add.graphics();
    for (let gx = 0; gx < GRID_W; gx++) {
      for (let gy = 0; gy < GRID_H; gy++) {
        if (gx === ENTRANCE_TILE[0] && gy === ENTRANCE_TILE[1]) continue;
        const [sx, sy] = this.isoToScreen(gx, gy);
        const color = (gx + gy) % 2 === 0 ? PALETTE.LANTAI_A : PALETTE.LANTAI_B;
        g.fillStyle(color, 1);
        g.lineStyle(1, PALETTE.INDIGO_DALAM, 0.35);
        g.beginPath();
        g.moveTo(sx, sy - TILE_H / 2);
        g.lineTo(sx + TILE_W / 2, sy);
        g.lineTo(sx, sy + TILE_H / 2);
        g.lineTo(sx - TILE_W / 2, sy);
        g.closePath();
        g.fillPath();
        g.strokePath();
      }
    }

    // Entrance tile — a pavement patch + door mat
    const [ex, ey] = this.isoToScreen(ENTRANCE_TILE[0], ENTRANCE_TILE[1]);
    g.fillStyle(PALETTE.TROTOAR, 1);
    g.lineStyle(1, PALETTE.INDIGO_DALAM, 0.5);
    g.beginPath();
    g.moveTo(ex, ey - TILE_H / 2);
    g.lineTo(ex + TILE_W / 2, ey);
    g.lineTo(ex, ey + TILE_H / 2);
    g.lineTo(ex - TILE_W / 2, ey);
    g.closePath();
    g.fillPath();
    g.strokePath();
    // Welcome mat
    g.fillStyle(PALETTE.BARA, 0.85);
    g.beginPath();
    g.moveTo(ex, ey - TILE_H / 4);
    g.lineTo(ex + TILE_W / 4, ey);
    g.lineTo(ex, ey + TILE_H / 4);
    g.lineTo(ex - TILE_W / 4, ey);
    g.closePath();
    g.fillPath();
  }

  private drawWalls(): void {
    const g = this.add.graphics();

    // Back wall (along row 0, between col 0..GRID_W)
    for (let gx = 0; gx < GRID_W; gx++) {
      const [sx, sy] = this.isoToScreen(gx, -0.5);
      const [sx2] = this.isoToScreen(gx + 1, -0.5);
      // Wall face top
      g.fillStyle(PALETTE.DINDING_LUAR, 1);
      g.lineStyle(2, PALETTE.INDIGO_DALAM, 0.75);
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx2, sy + (gx === GRID_W - 1 ? 0 : 0));
      g.lineTo(sx2, sy - WALL_HEIGHT);
      g.lineTo(sx, sy - WALL_HEIGHT);
      g.closePath();
      g.fillPath();
      g.strokePath();
    }

    // Left wall (along col 0, between row 0..GRID_H)
    for (let gy = 0; gy < GRID_H; gy++) {
      const [sx, sy] = this.isoToScreen(-0.5, gy);
      const [sx2, sy2] = this.isoToScreen(-0.5, gy + 1);
      g.fillStyle(PALETTE.DINDING_LUAR, 0.92);
      g.lineStyle(2, PALETTE.INDIGO_DALAM, 0.65);
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx2, sy2);
      g.lineTo(sx2, sy2 - WALL_HEIGHT);
      g.lineTo(sx, sy - WALL_HEIGHT);
      g.closePath();
      g.fillPath();
      g.strokePath();
    }

    // Top corner join highlight
    const [cornerX, cornerY] = this.isoToScreen(-0.5, -0.5);
    g.fillStyle(PALETTE.KUNINGAN, 0.4);
    g.fillRect(cornerX - 1, cornerY - WALL_HEIGHT, 2, WALL_HEIGHT);

    // Back-wall accent band (warm color strip) to echo the reference's
    // multicolored wall panels.
    const [bandX1, bandY1] = this.isoToScreen(0, -0.5);
    const [bandX2] = this.isoToScreen(GRID_W, -0.5);
    g.fillStyle(PALETTE.GENTENG_MERAH, 0.9);
    g.fillRect(bandX1, bandY1 - WALL_HEIGHT + 10, bandX2 - bandX1, 10);

    // Hanging sign on the back wall — "Warung Mimpi" plaque
    const signText = this.add
      .text(this.originX, bandY1 - WALL_HEIGHT + 32, "Warung Mimpi", {
        fontFamily: "Fraunces, 'Playfair Display', Georgia, serif",
        fontStyle: "italic",
        fontSize: "18px",
        color: hex(PALETTE.LAMPU_MINYAK),
      })
      .setOrigin(0.5);
    void signText;
  }

  private drawFurniture(): void {
    // Kitchen counter spanning stations — a long GENTENG_MERAH strip on the back row.
    const g = this.add.graphics();
    for (let col = 0; col < GRID_W; col++) {
      const [sx, sy] = this.isoToScreen(col, 0);
      // Counter top (small raised diamond slice)
      g.fillStyle(PALETTE.KAYU_HANGAT, 1);
      g.lineStyle(1.5, PALETTE.INDIGO_DALAM, 0.75);
      g.beginPath();
      g.moveTo(sx, sy - TILE_H / 2 - 10);
      g.lineTo(sx + TILE_W / 2, sy - 10);
      g.lineTo(sx, sy + TILE_H / 2 - 10);
      g.lineTo(sx - TILE_W / 2, sy - 10);
      g.closePath();
      g.fillPath();
      g.strokePath();
      // Counter front face
      g.fillStyle(PALETTE.KAYU_GELAP, 1);
      g.beginPath();
      g.moveTo(sx - TILE_W / 2, sy - 10);
      g.lineTo(sx, sy + TILE_H / 2 - 10);
      g.lineTo(sx, sy + TILE_H / 2);
      g.lineTo(sx - TILE_W / 2, sy);
      g.closePath();
      g.fillPath();
      g.strokePath();
      g.beginPath();
      g.moveTo(sx, sy + TILE_H / 2 - 10);
      g.lineTo(sx + TILE_W / 2, sy - 10);
      g.lineTo(sx + TILE_W / 2, sy);
      g.lineTo(sx, sy + TILE_H / 2);
      g.closePath();
      g.fillPath();
      g.strokePath();
    }

    // Dining tables — a chunky iso box per table with 2 chairs
    for (const [gx, gy] of TABLE_TILES) {
      this.drawIsoBlock(gx, gy, {
        topColor: PALETTE.LANTAI_A,
        sideColor: PALETTE.KAYU_HANGAT,
        shadowColor: PALETTE.KAYU_GELAP,
        heightPx: 16,
        inset: 10,
      });

      // Chairs on either side (left + right of the table tile, offset)
      const [tx, ty] = this.isoToScreen(gx, gy);
      this.drawChair(tx - TILE_W * 0.4, ty + 4);
      this.drawChair(tx + TILE_W * 0.4, ty + 4);

      // Plate + small cup on the table top
      const plate = this.add
        .ellipse(tx, ty - 6, 26, 12, PALETTE.MELATI)
        .setStrokeStyle(1.5, PALETTE.INDIGO_DALAM);
      void plate;
      const cup = this.add
        .rectangle(tx + 10, ty - 10, 7, 9, PALETTE.GENTENG_MERAH)
        .setStrokeStyle(1, PALETTE.INDIGO_DALAM);
      void cup;
    }
  }

  private drawIsoBlock(
    gx: number,
    gy: number,
    opts: {
      topColor: number;
      sideColor: number;
      shadowColor: number;
      heightPx: number;
      inset: number;
    },
  ): void {
    const g = this.add.graphics();
    const [sx, sy] = this.isoToScreen(gx, gy);
    const inset = opts.inset;
    const h = opts.heightPx;
    // Top diamond
    g.fillStyle(opts.topColor, 1);
    g.lineStyle(1.5, PALETTE.INDIGO_DALAM, 0.75);
    g.beginPath();
    g.moveTo(sx, sy - TILE_H / 2 + inset - h);
    g.lineTo(sx + TILE_W / 2 - inset, sy - h);
    g.lineTo(sx, sy + TILE_H / 2 - inset - h);
    g.lineTo(sx - TILE_W / 2 + inset, sy - h);
    g.closePath();
    g.fillPath();
    g.strokePath();
    // Left face
    g.fillStyle(opts.sideColor, 1);
    g.beginPath();
    g.moveTo(sx - TILE_W / 2 + inset, sy - h);
    g.lineTo(sx, sy + TILE_H / 2 - inset - h);
    g.lineTo(sx, sy + TILE_H / 2 - inset);
    g.lineTo(sx - TILE_W / 2 + inset, sy);
    g.closePath();
    g.fillPath();
    g.strokePath();
    // Right face
    g.fillStyle(opts.shadowColor, 1);
    g.beginPath();
    g.moveTo(sx, sy + TILE_H / 2 - inset - h);
    g.lineTo(sx + TILE_W / 2 - inset, sy - h);
    g.lineTo(sx + TILE_W / 2 - inset, sy);
    g.lineTo(sx, sy + TILE_H / 2 - inset);
    g.closePath();
    g.fillPath();
    g.strokePath();
  }

  private drawChair(cx: number, cy: number): void {
    const seat = this.add
      .rectangle(cx, cy, 16, 10, PALETTE.GENTENG_MERAH)
      .setStrokeStyle(1.5, PALETTE.INDIGO_DALAM);
    const back = this.add
      .rectangle(cx, cy - 8, 16, 6, PALETTE.GENTENG_MERAH_DARK)
      .setStrokeStyle(1.5, PALETTE.INDIGO_DALAM);
    void [seat, back];
  }

  // ─── stations (kitchen counter interactives) ─────────────────────────────

  private drawStations(): void {
    STATIONS.forEach((def, i) => {
      const tile = STATION_TILES[i];
      if (!tile) return;
      const [gx, gy] = tile;
      const [sx, sy] = this.isoToScreen(gx, gy);
      const dishY = sy - 24;

      // Dish icon sits on the counter top
      const dishSprite = this.add
        .image(sx, dishY, `dish.${def.dishId}`)
        .setDisplaySize(64, 64)
        .setInteractive({ useHandCursor: true });
      dishSprite.on("pointerdown", () => this.onStationTap(def.dishId));

      // Hover ring
      const progressRing = this.add.graphics();

      // Level badge over the counter
      const levelBadge = this.add
        .text(sx + 24, dishY - 24, "L0", {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "12px",
          fontStyle: "700",
          color: hex(PALETTE.KERTAS_TUA),
          backgroundColor: hex(PALETTE.INDIGO_DALAM),
          padding: { left: 4, right: 4, top: 1, bottom: 1 },
        })
        .setOrigin(0.5);

      const tapHint = this.add
        .text(sx, dishY + 32, "tap", {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "10px",
          color: hex(PALETTE.BARA),
        })
        .setOrigin(0.5)
        .setAlpha(0.9);

      // Mini upgrade + manager buttons (below counter, compact)
      const btnY = sy + 32;
      const upgradeBtn = this.add.container(sx - 22, btnY);
      const upgradeBg = this.add
        .rectangle(0, 0, 40, 18, PALETTE.LAMPU_MINYAK)
        .setStrokeStyle(1.5, PALETTE.INDIGO_DALAM);
      const upgradeLabel = this.add
        .text(0, 0, "+1", {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "10px",
          fontStyle: "700",
          color: hex(PALETTE.INDIGO_DALAM),
        })
        .setOrigin(0.5);
      upgradeBtn.add([upgradeBg, upgradeLabel]);
      upgradeBtn.setSize(40, 18);
      upgradeBtn.setInteractive({ useHandCursor: true });
      upgradeBtn.on("pointerdown", () => this.onUpgradeTap(def.dishId));

      const managerBtn = this.add.container(sx + 22, btnY);
      const managerBg = this.add
        .rectangle(0, 0, 40, 18, PALETTE.GENTENG_MERAH)
        .setStrokeStyle(1.5, PALETTE.INDIGO_DALAM);
      const managerLabel = this.add
        .text(0, 0, "M", {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "10px",
          fontStyle: "700",
          color: hex(PALETTE.KERTAS_TUA),
        })
        .setOrigin(0.5);
      managerBtn.add([managerBg, managerLabel]);
      managerBtn.setSize(40, 18);
      managerBtn.setInteractive({ useHandCursor: true });
      managerBtn.on("pointerdown", () => this.onManagerTap(def.dishId));

      const view: StationView = {
        def,
        dishSprite,
        counterBase: this.add.graphics(),
        progressRing,
        levelBadge,
        tapHint,
        upgradeBtn,
        upgradeLabel,
        upgradeBg,
        managerBtn,
        managerLabel,
        managerBg,
        screenX: sx,
        screenY: dishY,
        cycleStartedAt: 0,
        isRunning: false,
      };
      this.stations.set(def.dishId, view);
      this.refreshStationView(view);
    });
  }

  private refreshStationView(view: StationView): void {
    const state = useGameStore.getState();
    const level = state.stationLevels[view.def.dishId] ?? 0;
    const hasManager = state.stationManagers[view.def.dishId] ?? false;
    const locked = level === 0;

    const nextCost = upgradeCost(view.def, level);
    const canUpgrade = state.rupiah >= nextCost;

    view.levelBadge.setText(locked ? "buka" : `L${level}`);
    view.upgradeLabel.setText(locked ? "buka" : "+1");
    view.upgradeBg.setFillStyle(canUpgrade ? PALETTE.LAMPU_MINYAK : PALETTE.ASAP);
    view.upgradeLabel.setColor(hex(canUpgrade ? PALETTE.INDIGO_DALAM : PALETTE.KERTAS_TUA));

    if (hasManager) {
      view.managerLabel.setText("✓");
      view.managerBg.setFillStyle(PALETTE.ASAP);
      view.managerBtn.disableInteractive();
    } else {
      const canAfford = state.rupiah >= view.def.managerCost;
      view.managerLabel.setText("M");
      view.managerBg.setFillStyle(canAfford ? PALETTE.GENTENG_MERAH : PALETTE.ASAP);
    }

    view.dishSprite.setAlpha(locked ? 0.3 : 1);
    view.tapHint.setVisible(!locked && !hasManager && !view.isRunning);

    if (hasManager && !view.isRunning && level > 0) {
      this.startCycle(view);
    }
  }

  private startCycle(view: StationView): void {
    view.isRunning = true;
    view.cycleStartedAt = this.time.now;
    view.tapHint.setVisible(false);
  }

  private tickCycle(view: StationView, now: number): void {
    const state = useGameStore.getState();
    const level = state.stationLevels[view.def.dishId] ?? 0;
    if (level <= 0) {
      view.isRunning = false;
      view.progressRing.clear();
      return;
    }
    const ct = cycleTimeMs(view.def, level);
    const elapsed = now - view.cycleStartedAt;
    const frac = Math.min(1, elapsed / ct);

    // Progress ring around the dish
    view.progressRing.clear();
    view.progressRing.lineStyle(3, PALETTE.LAMPU_MINYAK, 1);
    const start = -Math.PI / 2;
    const end = start + frac * Math.PI * 2;
    view.progressRing.beginPath();
    view.progressRing.arc(view.screenX, view.screenY, 36, start, end, false);
    view.progressRing.strokePath();

    if (frac >= 1) this.completeCycle(view);
  }

  private completeCycle(view: StationView): void {
    const earned = useGameStore.getState().completeCycle({ dishId: view.def.dishId });
    this.rupiahText.setText(this.formatMoney());
    this.flashRevenue(view, earned);

    const hasManager = useGameStore.getState().stationManagers[view.def.dishId] ?? false;
    if (hasManager) {
      view.cycleStartedAt = this.time.now;
    } else {
      view.isRunning = false;
      view.progressRing.clear();
      if ((useGameStore.getState().stationLevels[view.def.dishId] ?? 0) > 0) {
        view.tapHint.setVisible(true);
      }
    }
    this.refreshAll();
  }

  // ─── taps ────────────────────────────────────────────────────────────────

  private onStationTap(dishId: DishId): void {
    const view = this.stations.get(dishId);
    if (!view) return;
    const level = useGameStore.getState().stationLevels[dishId] ?? 0;
    if (level <= 0) {
      this.tweens.add({
        targets: view.upgradeBtn,
        scale: { from: 1, to: 1.3 },
        duration: 140,
        yoyo: true,
      });
      return;
    }
    if (view.isRunning) return;
    this.startCycle(view);
    this.tweens.add({
      targets: view.dishSprite,
      scale: { from: 1, to: 1.12 },
      duration: 120,
      yoyo: true,
    });
  }

  private onUpgradeTap(dishId: DishId): void {
    const ok = useGameStore.getState().upgradeStation(dishId);
    if (!ok) {
      this.flashVignette("rupiah kurang");
      return;
    }
    this.rupiahText.setText(this.formatMoney());
    this.refreshAll();
  }

  private onManagerTap(dishId: DishId): void {
    const ok = useGameStore.getState().buyManager(dishId);
    if (!ok) {
      this.flashVignette("rupiah kurang");
      return;
    }
    this.rupiahText.setText(this.formatMoney());
    this.refreshAll();
    this.flashVignette("+ manajer");
  }

  private refreshAll(): void {
    for (const v of this.stations.values()) this.refreshStationView(v);
  }

  // ─── top HUD + control strip ─────────────────────────────────────────────

  private drawTopBar(): void {
    const { width } = this.scale;
    this.add
      .rectangle(0, 0, width, 88, PALETTE.INDIGO_DALAM, 0.95)
      .setOrigin(0, 0)
      .setStrokeStyle(1, PALETTE.LAMPU_MINYAK, 0.3);

    this.clockText = this.add
      .text(22, 18, "18:00", {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "20px",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0, 0);

    this.rateText = this.add
      .text(22, 50, "Rp 0/menit", {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "12px",
        color: hex(PALETTE.LAMPU_MINYAK),
      })
      .setOrigin(0, 0)
      .setAlpha(0.9);

    this.rupiahText = this.add
      .text(width - 22, 18, this.formatMoney(), {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "22px",
        fontStyle: "700",
        color: hex(PALETTE.LAMPU_MINYAK),
      })
      .setOrigin(1, 0);

    this.bintangText = this.add
      .text(width - 22, 52, `${useGameStore.getState().bintang} ★`, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "14px",
        color: hex(PALETTE.KUNINGAN),
      })
      .setOrigin(1, 0);

    const menuBtn = this.add
      .text(width / 2, 36, "≡", {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "28px",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    menuBtn.on("pointerdown", () => {
      this.scene.pause();
      this.scene.launch("PauseScene");
    });
  }

  private drawControlStrip(): void {
    const { width, height } = this.scale;
    const barY = height - 140;

    // Panel
    this.add
      .rectangle(0, barY, width, 140, PALETTE.INDIGO_DALAM, 0.9)
      .setOrigin(0, 0)
      .setStrokeStyle(1, PALETTE.LAMPU_MINYAK, 0.3);

    // "Toko Peralatan" full-width button for global upgrades
    const shopBtn = this.add.container(width / 2, barY + 44);
    const shopBg = this.add
      .rectangle(0, 0, 360, 48, PALETTE.LAMPU_MINYAK)
      .setStrokeStyle(2, PALETTE.KUNINGAN);
    const shopLabel = this.add
      .text(0, 0, "Toko Peralatan", {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "17px",
        fontStyle: "700",
        color: hex(PALETTE.INDIGO_DALAM),
      })
      .setOrigin(0.5);
    shopBtn.add([shopBg, shopLabel]);
    shopBtn.setSize(360, 48);
    shopBtn.setInteractive({ useHandCursor: true });
    shopBtn.on("pointerdown", () => {
      useGameStore.getState().endShift();
      this.scene.start("UpgradeScene");
    });

    // Tutup Warung
    const endBtn = this.add.container(width / 2, barY + 100);
    const endBg = this.add
      .rectangle(0, 0, 220, 36, PALETTE.ASAP)
      .setStrokeStyle(1, PALETTE.LAMPU_MINYAK, 0.6);
    const endLabel = this.add
      .text(0, 0, "Tutup Warung Malam Ini", {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "12px",
        color: hex(PALETTE.KERTAS_TUA),
      })
      .setOrigin(0.5);
    endBtn.add([endBg, endLabel]);
    endBtn.setSize(220, 36);
    endBtn.setInteractive({ useHandCursor: true });
    endBtn.on("pointerdown", () => this.endShift());
  }

  // ─── ambient customers (cosmetic, no revenue) ────────────────────────────

  private spawnAmbientCustomer(now: number): void {
    const occupiedTiles = new Set(this.ambientCustomers.map((c) => c.tableTile.join(",")));
    const freeTables = TABLE_TILES.filter((t) => !occupiedTiles.has(t.join(",")));
    if (freeTables.length === 0) return;
    const target = freeTables[Math.floor(Math.random() * freeTables.length)]!;

    const archIds: ArchetypeId[] = ["anak_sekolah", "tukang_ojek", "pegawai_lembur"];
    const archId = archIds[Math.floor(Math.random() * archIds.length)]!;
    const spriteKey = archId === "pegawai_lembur" ? "char.pegawai" : `char.${archId}`;
    void ARCHETYPES[archId];

    const [entryX, entryY] = this.isoToScreen(ENTRANCE_TILE[0], ENTRANCE_TILE[1]);
    const [targetX, targetY] = this.isoToScreen(target[0], target[1]);

    const sprite = this.add
      .image(entryX + 40, entryY + 20, spriteKey)
      .setDisplaySize(48, 72)
      .setDepth(1000);

    this.tweens.add({
      targets: sprite,
      x: targetX - 18,
      y: targetY - 14,
      duration: 1400,
      ease: "Sine.easeOut",
    });

    const customer: AmbientCustomer = {
      sprite,
      stage: "arriving",
      tableTile: target,
      arrivedAt: now + 1400,
    };
    this.ambientCustomers.push(customer);
  }

  private tickAmbientCustomers(now: number): void {
    for (let i = this.ambientCustomers.length - 1; i >= 0; i--) {
      const c = this.ambientCustomers[i]!;
      if (c.stage === "arriving" && now >= c.arrivedAt) {
        c.stage = "sitting";
        c.arrivedAt = now; // reuse as sit-started
      } else if (c.stage === "sitting" && now - c.arrivedAt > 6000) {
        c.stage = "leaving";
        const [ex, ey] = this.isoToScreen(ENTRANCE_TILE[0], ENTRANCE_TILE[1]);
        this.tweens.add({
          targets: c.sprite,
          x: ex + 60,
          y: ey + 40,
          alpha: 0,
          duration: 1200,
          ease: "Sine.easeIn",
          onComplete: () => {
            c.sprite.destroy();
          },
        });
        c.arrivedAt = now;
      } else if (c.stage === "leaving" && now - c.arrivedAt > 1300) {
        this.ambientCustomers.splice(i, 1);
      }
    }
  }

  // ─── fx ──────────────────────────────────────────────────────────────────

  private flashRevenue(view: StationView, amount: number): void {
    const { width } = this.scale;
    const x = view.screenX;
    const y = view.screenY - 30;

    const t = this.add
      .text(x, y, `+Rp ${fmt(amount)}`, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "16px",
        fontStyle: "700",
        color: hex(PALETTE.LAMPU_MINYAK),
      })
      .setOrigin(0.5);
    this.tweens.add({
      targets: t,
      y: y - 36,
      alpha: 0,
      duration: 800,
      onComplete: () => t.destroy(),
    });

    const coin = this.add
      .circle(x, y, 9, PALETTE.KUNINGAN)
      .setStrokeStyle(1.5, PALETTE.INDIGO_DALAM);
    this.tweens.add({
      targets: coin,
      x: width - 40,
      y: 30,
      duration: 600,
      ease: "Cubic.easeIn",
      onComplete: () => coin.destroy(),
    });

    this.bintangText.setText(`${useGameStore.getState().bintang} ★`);
  }

  private flashVignette(text: string): void {
    const { width, height } = this.scale;
    const t = this.add
      .text(width / 2, height - 170, text, {
        fontFamily: "Fraunces, serif",
        fontStyle: "italic",
        fontSize: "16px",
        color: hex(PALETTE.KUNINGAN),
      })
      .setOrigin(0.5);
    this.tweens.add({
      targets: t,
      y: t.y - 24,
      alpha: 0,
      duration: 1200,
      onComplete: () => t.destroy(),
    });
  }

  // ─── helpers ─────────────────────────────────────────────────────────────

  private tickClock(): void {
    const elapsed = this.time.now - this.shiftStartedAt;
    const frac = Math.min(1, elapsed / SHIFT_LENGTH_MS);
    const inGameMinutes = Math.floor(frac * 10 * 60);
    const startMinutes = 18 * 60;
    const total = (startMinutes + inGameMinutes) % (24 * 60);
    const h = Math.floor(total / 60);
    const m = total % 60;
    this.clockText.setText(
      `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`,
    );
  }

  private formatMoney(): string {
    return "Rp " + Math.floor(useGameStore.getState().rupiah).toLocaleString("id-ID");
  }

  private endShift(): void {
    useGameStore.getState().endShift();
    this.scene.start("SummaryScene");
  }
}

function hex(n: number): string {
  return "#" + n.toString(16).padStart(6, "0");
}

function fmt(n: number): string {
  return Math.floor(n).toLocaleString("id-ID");
}
