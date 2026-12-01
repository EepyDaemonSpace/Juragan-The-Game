/**
 * Tycoon main scene: an isometric city block with the player's restaurant.
 * Renders the active branch, runs its guest/staff simulation, and forwards
 * taps on rooms and land to the HUD.
 */

import Phaser from "phaser";
import { BRANCHES, DISH_BY_ID, LOTS, type DishId } from "@game/tycoon/data";
import { branchParams, dishPrice, emptyBranch, unlockedDishes, type BranchState } from "@game/tycoon/economy";
import { formatMoney } from "@game/tycoon/format";
import { LOT_RECTS, ROOMS, pointInRect, seatsFor, stovesFor } from "@game/tycoon/layout";
import { RestaurantSim, type Agent, type SimConfig } from "@game/tycoon/sim";
import { incomeBonus, type GameState } from "@game/tycoon/state";
import { useTycoon } from "@state/tycoon-store";
import { emit } from "../ui/bus";
import { personKey, type PersonFrame } from "../render/people";
import { bakeAssets, placeAsset, pruneTextures, resOf } from "../render/registry";
import { sizeOf } from "../render/scale";
import { onLangChange } from "@i18n/tycoon";
import { WORLD_M as WORLD, carKey, drawCity, type Lane } from "../render/city";
import { depthAt, fromScreen, toScreen } from "../render/iso";
import { RestaurantView } from "../render/restaurant";
import { AmbientLife } from "./ambient";
import { TIP_LIFE_SEC, TIP_MULT, rollTip } from "@game/tycoon/progression";
import { tipMult } from "@game/tycoon/shop";
import { playSfx, setLocation } from "../audio/soundscape";

interface AgentView {
  img: Phaser.GameObjects.Image;
  icon?: Phaser.GameObjects.Text;
}

interface Car {
  img: Phaser.GameObjects.Image;
  axis: "x" | "y";
  lane: number;
  dir: 1 | -1;
  pos: number;
  speed: number;
  from: number;
  to: number;
}

const ICON_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif',
  fontSize: "18px",
};

/** Zoomed far enough out to take in a whole location at real scale (Monas is 132 m tall). */
/** Tip bubbles are drawn at this scale so they stay easy to tap at the default zoom. */
const TIP_SCALE = 1.6;
const MIN_ZOOM = 0.05;

export class RestaurantScene extends Phaser.Scene {
  private view!: RestaurantView;
  private cityObjs: Phaser.GameObjects.GameObject[] = [];
  private sim!: RestaurantSim;
  private agentViews = new Map<number, AgentView>();
  private cars: Car[] = [];
  private ambient: AmbientLife | null = null;
  private branchKey = "";
  private layoutKey = "";
  private bgTimer = 0;
  private dragStart: { x: number; y: number; sx: number; sy: number } | null = null;
  private dragging = false;
  private pinchDist = 0;
  private unsub: (() => void) | null = null;

  constructor() {
    super({ key: "RestaurantScene" });
  }

  create(): void {
    bakeAssets(this);
    this.view = new RestaurantView(this);
    this.cameras.main.setBackgroundColor(0x7cc85a);

    const tl = toScreen(WORLD.x0, WORLD.y1);
    const tr = toScreen(WORLD.x1, WORLD.y0);
    const top = toScreen(WORLD.x0, WORLD.y0);
    const bottom = toScreen(WORLD.x1, WORLD.y1);
    // headroom above the far corner for the tallest landmarks (Monas is ~5,200 px tall)
    this.cameras.main.setBounds(tl.x, top.y - 6000, tr.x - tl.x, bottom.y - top.y + 6000);

    this.syncWithStore(useTycoon.getState().game, true);
    this.unsub = useTycoon.subscribe((s) => this.syncWithStore(s.game, false));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsub?.());

    this.fitCamera();
    this.scale.on(Phaser.Scale.Events.RESIZE, () => this.clampZoom());
    this.setupInput();
    const offLang = onLangChange(() => {
      const g = useTycoon.getState().game;
      this.view.draw(this.activeBranch(g), g.activeBranch, Boolean(g.branches[g.activeBranch]));
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offLang);
  }

  // ------------------------------------------------------------ store sync

  private activeBranch(g: GameState): BranchState {
    return g.branches[g.activeBranch] ?? emptyBranch();
  }

  private simConfig(g: GameState): SimConfig {
    const b = this.activeBranch(g);
    const dishes = unlockedDishes(g.menu);
    const dishPrices: Partial<Record<DishId, number>> = {};
    for (const id of dishes) dishPrices[id] = dishPrice(DISH_BY_ID[id], g.menu[id] ?? 0);
    return {
      seats: seatsFor(b),
      stoves: stovesFor(b),
      params: branchParams(b, g.menu, g.activeBranch, incomeBonus(g)),
      dishes,
      dishPrices,
      branch: g.activeBranch,
    };
  }

  private syncWithStore(g: GameState, force: boolean): void {
    const b = this.activeBranch(g);
    const branchKey = g.activeBranch;
    const layoutKey = JSON.stringify([b.lots, b.facilities, b.chefs, b.waiters, g.menu]);
    if (!force && branchKey === this.branchKey && layoutKey === this.layoutKey) return;

    const branchChanged = force || branchKey !== this.branchKey;
    this.branchKey = branchKey;
    this.layoutKey = layoutKey;

    if (branchChanged) {
      for (const o of this.cityObjs) o.destroy();
      const seed = BRANCHES.findIndex((d) => d.id === branchKey) * 7919 + 17;
      const world = drawCity(this, branchKey, seed);
      if (import.meta.env.DEV && world.missed.length > 0) console.warn(`[city] ${branchKey}: landmarks blocked`, world.missed);
      this.cityObjs = world.objs;
      this.cameras.main.setBackgroundColor(world.background);
      this.respawnTraffic(world.traffic, world.lanes);
      this.ambient?.destroy();
      this.ambient = new AmbientLife(this, world.life);
      pruneTextures(this);
      for (const v of this.agentViews.values()) this.destroyAgentView(v);
      this.agentViews.clear();
      this.sim = new RestaurantSim(this.simConfig(g));
      // The old sim's rush (if any) died with it; clear the HUD banner.
      emit("rush", { rush: null });
      this.clearTips();
      setLocation(branchKey);
    } else {
      this.sim.setConfig(this.simConfig(g));
      playSfx("build");
    }
    this.view.draw(b, branchKey, Boolean(g.branches[branchKey]));
  }

  // ---------------------------------------------------------------- camera

  private fitCamera(): void {
    const cam = this.cameras.main;
    // Frame the starter plot with a bit of the street around it.
    const narrow = this.scale.width < 760;
    const center = narrow ? toScreen(7, 10) : toScreen(9, 11);
    const zoom = narrow
      ? Math.min(this.scale.width / 820, this.scale.height / 900)
      : Math.min(this.scale.width / 1250, this.scale.height / 760);
    cam.setZoom(Phaser.Math.Clamp(zoom, 0.2, 1.6));
    cam.centerOn(center.x, center.y);
  }

  private clampZoom(): void {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(cam.zoom, MIN_ZOOM, 2.2));
  }

  private zoomAt(factor: number, px: number, py: number): void {
    const cam = this.cameras.main;
    const before = cam.getWorldPoint(px, py);
    cam.setZoom(Phaser.Math.Clamp(cam.zoom * factor, MIN_ZOOM, 2.2));
    const after = cam.getWorldPoint(px, py);
    cam.scrollX += before.x - after.x;
    cam.scrollY += before.y - after.y;
  }

  private setupInput(): void {
    this.input.addPointer(1);
    const cam = this.cameras.main;

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      this.dragStart = { x: p.x, y: p.y, sx: cam.scrollX, sy: cam.scrollY };
      this.dragging = false;
    });

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      const p1 = this.input.pointer1;
      const p2 = this.input.pointer2;
      if (p1.isDown && p2.isDown) {
        const d = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
        if (this.pinchDist > 0) this.zoomAt(d / this.pinchDist, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        this.pinchDist = d;
        this.dragging = true;
        this.dragStart = null;
        return;
      }
      this.pinchDist = 0;
      if (!p.isDown || !this.dragStart) return;
      const dx = p.x - this.dragStart.x;
      const dy = p.y - this.dragStart.y;
      if (!this.dragging && Math.hypot(dx, dy) > 8) this.dragging = true;
      if (this.dragging) {
        cam.scrollX = this.dragStart.sx - dx / cam.zoom;
        cam.scrollY = this.dragStart.sy - dy / cam.zoom;
      }
    });

    this.input.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => {
      if (!this.dragging && this.dragStart) this.handleTap(p.worldX, p.worldY);
      this.dragStart = null;
      this.dragging = false;
      this.pinchDist = 0;
    });

    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (p: Phaser.Input.Pointer, _objs: unknown, _dx: number, dy: number) => {
        this.zoomAt(dy > 0 ? 0.9 : 1.1, p.x, p.y);
      },
    );
  }

  private handleTap(wx: number, wy: number): void {
    const gpt = fromScreen(wx, wy);
    const g = useTycoon.getState().game;
    if (!g.branches[g.activeBranch]) {
      // Visiting: tapping the vacant site opens the map on this location.
      if (pointInRect(gpt, { x0: 0, y0: 0, x1: 36, y1: 20 })) emit("open", { tab: "branches" });
      return;
    }
    const b = this.activeBranch(g);
    for (const room of ROOMS) {
      if (b.lots >= room.lot && pointInRect(gpt, room.rect)) {
        emit("open", { tab: "build", focus: room.facility });
        return;
      }
    }
    for (const lot of LOTS) {
      if (lot.number > b.lots && pointInRect(gpt, LOT_RECTS[lot.number])) {
        emit("open", { tab: "land" });
        return;
      }
    }
  }

  // ----------------------------------------------------------------- loop

  override update(_time: number, deltaMs: number): void {
    const dt = deltaMs / 1000;
    const events = this.sim.update(dt);
    let paid = 0;
    let guests = 0;
    for (const e of events) {
      if (e.type === "paid") {
        paid += e.amount;
        guests += 1;
        this.coinPop(e.x, e.y, e.amount);
        playSfx("coin");
        this.maybeTip(e.x, e.y, e.amount, e.vip ?? false);
      } else if (e.type === "ordered") {
        playSfx("order");
      } else if (e.type === "rush-start") {
        playSfx("rush");
        emit("rush", { rush: { id: e.id, endsIn: e.endsIn } });
      } else if (e.type === "rush-end") {
        emit("rush", { rush: null });
      }
    }
    if (paid > 0 || guests > 0) {
      useTycoon.getState().earn(paid, guests);
      emit("earned", { amount: paid });
    }

    this.bgTimer += dt;
    if (this.bgTimer >= 1) {
      useTycoon.getState().tickBackground(this.bgTimer);
      this.bgTimer = 0;
    }

    this.renderAgents(this.time.now);
    this.updateTraffic(dt);
    this.ambient?.update(Math.min(dt, 0.1), this.time.now);
  }

  // --------------------------------------------------------------- agents

  private destroyAgentView(v: AgentView): void {
    v.img.destroy();
    v.icon?.destroy();
  }

  private frameFor(a: Agent, now: number): PersonFrame {
    if (a.kind === "guest" && (a.guestState === "waiting" || a.guestState === "eating")) return 2;
    if (!a.moving) return 0;
    return (Math.floor(now / 170 + a.id) % 2) as PersonFrame;
  }

  private renderAgents(now: number): void {
    for (const [id, v] of this.agentViews) {
      if (!this.sim.agents.has(id)) {
        this.destroyAgentView(v);
        this.agentViews.delete(id);
      }
    }

    for (const a of this.sim.agents.values()) {
      const role = a.kind === "chef" ? "chef" : a.kind === "waiter" ? "waiter" : "guest";
      const frame = this.frameFor(a, now);
      const key = personKey(role, a.look, frame);
      let v = this.agentViews.get(a.id);
      if (!v) {
        v = { img: placeAsset(this, key, 0, 0) };
        this.agentViews.set(a.id, v);
      }
      if (v.img.texture.key !== key) v.img.setTexture(key);

      const s = toScreen(a.x, a.y);
      const sitting = frame === 2;
      const bob = a.moving ? Math.abs(Math.sin(now / 110 + a.id)) * -1.5 : 0;
      const cookBob = a.cooking ? Math.sin(now / 90) * 1.2 : 0;
      v.img.setPosition(s.x, s.y - (sitting ? 7 : 0) + bob + cookBob);
      v.img.setFlipX(a.facing < 0);
      v.img.setDepth(depthAt(a.x, a.y, 2));
      v.img.setScale(sizeOf(key) / resOf(key));
      v.img.setAlpha(this.alphaFor(a));

      const icon = this.iconFor(a);
      if (icon) {
        if (!v.icon) {
          v.icon = this.add.text(0, 0, icon, ICON_STYLE).setOrigin(0.5, 1).setResolution(2);
        }
        if (v.icon.text !== icon) v.icon.setText(icon);
        const lift = a.kind === "waiter" ? 26 : sitting ? 54 : 70;
        const pulse = a.kind === "guest" && a.guestState === "waiting" ? Math.sin(now / 220) * 2 : 0;
        v.icon.setPosition(s.x + (a.kind === "waiter" ? 10 * a.facing : 0), s.y - lift + pulse);
        v.icon.setDepth(depthAt(a.x, a.y, 3));
        v.icon.setScale(a.kind === "guest" && a.guestState === "eating" ? 0.7 : 0.9);
      } else if (v.icon) {
        v.icon.destroy();
        delete v.icon;
      }
    }
  }

  /** Guests fade in where they appear and fade out at the end of their walk. */
  private alphaFor(a: Agent): number {
    let alpha = Math.min(1, a.age / 0.6);
    const last = a.path[0];
    if (a.kind === "guest" && a.guestState === "leaving" && a.path.length === 1 && last) {
      alpha *= Math.min(1, Math.hypot(last.x - a.x, last.y - a.y) / 1.5);
    }
    return alpha;
  }

  private iconFor(a: Agent): string | null {
    if (a.kind === "guest" && a.dish) {
      if (a.guestState === "waiting") return `💭${DISH_BY_ID[a.dish].icon}`;
      if (a.guestState === "eating") return DISH_BY_ID[a.dish].icon;
    }
    if (a.kind === "waiter" && a.carrying) return DISH_BY_ID[a.carrying].icon;
    if (a.kind === "chef" && a.cooking) return "♨️";
    return null;
  }

  // ------------------------------------------------------------------ tips

  private tips: { node: Phaser.GameObjects.Container; born: number }[] = [];
  private lastTipAt = -Infinity;

  /** Sometimes a happy guest leaves a tip bubble to tap (docs/engagement-gdd.md §1). */
  private maybeTip(gx: number, gy: number, bill: number, vip: boolean): void {
    const g = useTycoon.getState().game;
    if (!g.branches[g.activeBranch]) return;
    const since = (this.time.now - this.lastTipAt) / 1000;
    this.tips = this.tips.filter((t) => t.node.active);
    // the Tip Magnet (shop) makes tips come more often
    if (!rollTip(Math.random() / tipMult(g), vip, since, this.tips.length)) return;
    this.lastTipAt = this.time.now;
    const amount = Math.round(bill * TIP_MULT);
    const s = toScreen(gx, gy);
    const bubble = this.add.graphics();
    bubble.fillStyle(0x3a2a33, 0.25).fillEllipse(0, 34, 34, 10);
    bubble.fillStyle(0xffffff, 1).fillCircle(0, 0, 21);
    bubble.lineStyle(3, 0xf5b82e, 1).strokeCircle(0, 0, 21);
    bubble.fillStyle(0xffffff, 1).fillTriangle(-6, 18, 6, 18, 0, 28);
    const icon = this.add.text(0, -1, "💰", { fontSize: "20px" }).setOrigin(0.5).setResolution(2);
    const heart = this.add.text(14, -16, "❤", { fontSize: "12px", color: "#e5484d" }).setOrigin(0.5).setResolution(2);
    // above labels and clouds, and big enough to tap at the default zoom
    const node = this.add.container(s.x, s.y - 95, [bubble, icon, heart]).setDepth(9_500_000).setSize(48, 56);
    node.setInteractive({ useHandCursor: true });
    node.setScale(0);
    this.tweens.add({ targets: node, scale: TIP_SCALE, duration: 260, ease: "Back.easeOut" });
    this.tweens.add({ targets: node, y: node.y - 6, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    node.on("pointerup", (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: { stopPropagation: () => void }) => {
      if (this.dragging) return;
      ev.stopPropagation();
      this.collectTip(node, amount);
    });
    this.tips.push({ node, born: this.time.now });
    this.time.delayedCall(TIP_LIFE_SEC * 1000, () => {
      if (!node.active) return;
      this.tweens.add({ targets: node, alpha: 0, scale: 0.6, duration: 400, onComplete: () => node.destroy() });
    });
  }

  private collectTip(node: Phaser.GameObjects.Container, amount: number): void {
    node.disableInteractive();
    this.tweens.killTweensOf(node);
    useTycoon.getState().earn(amount, 0);
    emit("tip", { amount });
    playSfx("coin");
    // a little burst of coins
    for (let i = 0; i < 7; i++) {
      const c = placeAsset(this, "coin", node.x, node.y).setDepth(9_500_100);
      const a = (i / 7) * Math.PI * 2;
      this.tweens.add({ targets: c, x: node.x + Math.cos(a) * 46, y: node.y + Math.sin(a) * 30 - 20, alpha: 0, duration: 650, ease: "Cubic.easeOut", onComplete: () => c.destroy() });
    }
    this.coinPop(fromScreen(node.x, node.y + 95).x, fromScreen(node.x, node.y + 95).y, amount);
    this.tweens.add({ targets: node, scale: TIP_SCALE * 1.4, alpha: 0, duration: 220, onComplete: () => node.destroy() });
  }

  private clearTips(): void {
    for (const t of this.tips) t.node.destroy();
    this.tips = [];
  }

  private coinPop(gx: number, gy: number, amount: number): void {
    const s = toScreen(gx, gy);
    const coin = placeAsset(this, "coin", s.x - 26, s.y - 70).setDepth(5_000_000);
    const txt = this.add
      .text(s.x - 12, s.y - 70, `+${formatMoney(amount)}`, {
        fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
        fontSize: "15px",
        fontStyle: "bold",
        color: "#ffe066",
        stroke: "#5a3d00",
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5)
      .setResolution(2)
      .setDepth(5_000_001);
    this.tweens.add({
      targets: [coin, txt],
      y: "-=40",
      alpha: { from: 1, to: 0 },
      duration: 1300,
      ease: "Cubic.easeOut",
      onComplete: () => {
        coin.destroy();
        txt.destroy();
      },
    });
  }

  // -------------------------------------------------------------- traffic

  private respawnTraffic(kinds: readonly string[], lanes: readonly Lane[]): void {
    for (const c of this.cars) c.img.destroy();
    this.cars = [];
    let i = 0;
    for (const lane of lanes) {
      // lanes are in metres: about one vehicle per 60 m of lane
      const n = Math.max(1, Math.round((lane.to - lane.from) / 60));
      for (let k = 0; k < n; k++, i++) {
        const kind = lane.kind ?? kinds[i % kinds.length] ?? "car";
        const img = placeAsset(this, carKey(kind, lane.axis, i, lane.dir), 0, 0);
        const slow = kind === "becak" || kind === "andong" ? 0.45 : 1;
        const pos = lane.from + ((k + (lane.dir > 0 ? 0 : 0.5)) / n) * (lane.to - lane.from);
        this.cars.push({ img, axis: lane.axis, lane: lane.at, dir: lane.dir, pos, speed: (9 + (i % 3) * 1.8) * slow, from: lane.from, to: lane.to });
      }
    }
  }

  private updateTraffic(dt: number): void {
    for (const c of this.cars) {
      c.pos += c.dir * c.speed * dt;
      if (c.pos > c.to) c.pos = c.from;
      if (c.pos < c.from) c.pos = c.to;
      const gx = c.axis === "x" ? c.pos : c.lane;
      const gy = c.axis === "x" ? c.lane : c.pos;
      const s = toScreen(gx, gy);
      c.img.setPosition(s.x, s.y).setDepth(depthAt(gx, gy, 1));
    }
  }
}
