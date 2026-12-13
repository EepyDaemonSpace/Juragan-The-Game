/**
 * Tycoon main scene: an isometric city block with the player's restaurant.
 * Renders the active branch, runs its guest/staff simulation, and forwards
 * taps on rooms and land to the HUD.
 */

import Phaser from "phaser";
import { BRANCHES, DISH_BY_ID, FACILITY_BY_ID, LOTS, RUSH_TIMING, localPriceMult, type DishId, type FacilityId } from "@game/tycoon/data";
import { activePakets, availableDishes, branchParams, dishPrice, emptyBranch, tierPrice, tierSatisfaction, type BranchState, type EventMods } from "@game/tycoon/economy";
import { formatMoney } from "@game/tycoon/format";
import { LOT_RECTS, ROOMS, fullTables, pointInRect, seatsFor, stovesFor, type Rect } from "@game/tycoon/layout";
import { limiter, type Limiter } from "@game/tycoon/explain";
import { RestaurantSim, type Agent, type SimConfig, type SimEvent } from "@game/tycoon/sim";
import { setResumeSimSource, takeResumeSim } from "@state/resume";
import { cashCost, recordTake } from "@game/tycoon/ledger";
import { branchMods, branchNetPerMin, type GameState } from "@game/tycoon/state";
import { crewAvgSpeed } from "@game/tycoon/staff";
import { SYSTEM_TICK_SEC } from "@game/tycoon/systems";
import { useTycoon } from "@state/tycoon-store";
import { emit, on, type PopSpot } from "../ui/bus";
import { recordDishSale, recordOrderByHour } from "@game/tycoon/statistics";
import { personFrame, personKey, walkFrame, type PersonFrame } from "../render/people";
import { preloadCharacterSheets, sliceCharacterSheets } from "../render/peopleSheets";
import { bakeAssets, placeAsset, pruneTextures, resOf } from "../render/registry";
import { sizeOf } from "../render/scale";
import { S, fmt, onLangChange } from "@i18n/tycoon";
import { WORLD_M as WORLD, carKey, drawCity, type Lane } from "../render/city";
import { depthAt, fromScreen, toScreen } from "../render/iso";
import { RestaurantView } from "../render/restaurant";
import { AmbientLife, type LifeSound } from "./ambient";
import { TIP_LIFE_SEC, TIP_MULT, dishStars, rollTip, tipRoom } from "@game/tycoon/progression";
import { branchRating } from "@game/tycoon/rating";
import { CLOCK, gameTime, isNightPhase, phaseAt, planRush, rushDefById, type RushPlan } from "@game/tycoon/calendar";
import {
  challengeResult,
  challengeTraffic,
  countChallenge,
  endChallenge,
  offerFor,
  offerRushChallenge,
  startChallenge,
  tickChallenge,
  type RushChallenge,
} from "@game/tycoon/rushChallenge";
import { tipMult } from "@game/tycoon/shop";
import { playSfx, setLocation, setRushMode, setStreetLevels, vehiclePass, type SfxName } from "../audio/soundscape";
import { isMotorized, panFor, vehicleFamily } from "../audio/traffic";
import { DesignOverlay } from "../render/designOverlay";
import { skyAt } from "../render/sky";

/** A waiting guest's face as their patience runs down (shapes, not only colour). */
function patienceFace(a: Agent): string {
  const used = (a.waited ?? 0) / (a.patience ?? Infinity);
  return used < 0.5 ? "💭" : used < 0.8 ? "😐" : "😠";
}

interface AgentView {
  img: Phaser.GameObjects.Image;
  icon?: Phaser.GameObjects.Text;
  /** Last frame's state, to turn agent changes into sounds. */
  cooking: boolean;
  carrying: boolean;
}

interface Car {
  img: Phaser.GameObjects.Image;
  kind: string;
  axis: "x" | "y";
  lane: number;
  dir: 1 | -1;
  pos: number;
  speed: number;
  from: number;
  to: number;
  /** Already voiced since it last came into view. */
  heard: boolean;
  /** Screen x last frame, for its direction of travel. */
  sx: number;
}

/** What a chef sounds like cooking each dish. */
const COOK_SFX: Readonly<Record<DishId, SfxName>> = {
  es_teh: "pour",
  kopi_susu: "pour",
  nasi_goreng: "sizzle",
  mie_goreng: "sizzle",
  martabak: "sizzle",
  sate_ayam: "grill",
  bakso: "simmer",
  soto_ayam: "simmer",
  rendang: "simmer",
  gado_gado: "chop",
};

/** Ambient animal kinds and their calls. */
const ANIMAL_SFX: Readonly<Record<string, SfxName>> = {
  kucing: "meow",
  ayam: "cluck",
  kuda: "neigh",
  merpati: "coo",
  monyet: "monkey",
  rusa: "deer",
};

const ICON_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif',
  fontSize: "18px",
};

/** Zoomed far enough out to take in a whole location at real scale (Monas is 132 m tall). */
/** Tip bubbles are drawn at this scale so they stay easy to tap at the default zoom. */
const TIP_SCALE = 1.6;
const MIN_ZOOM = 0.05;


/** Facilities without a room of their own pop over the room they improve (§3.7 U9). */
const POP_ROOM: Partial<Record<FacilityId, FacilityId>> = { tools: "kitchen", interior: "dining" };

export class RestaurantScene extends Phaser.Scene {
  private view!: RestaurantView;
  private cityObjs: Phaser.GameObjects.GameObject[] = [];
  private sim!: RestaurantSim;
  private agentViews = new Map<number, AgentView>();
  private cars: Car[] = [];
  private ambient: AmbientLife | null = null;
  private branchKey = "";
  private layoutKey = "";
  /** What limits the branch on screen (§3.7 U5), refreshed with the layout. */
  private limitKind: Limiter["kind"] | null = null;
  private limitGlow!: Phaser.GameObjects.Graphics;
  private readonly calmMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  private buildKey = "";
  private bgTimer = 0;
  // starts full so the first frame ticks systems (today's missions appear at once)
  private systemsTimer = SYSTEM_TICK_SEC;
  /** Chef time and busy (cooking) chef time since the last systems tick: the kitchen load (§10.3.1). */
  private chefSec = 0;
  private busyChefSec = 0;
  /** A rush is running in this sim (guests served now count for rush missions). */
  private rushOn = false;
  /** The rush on screen as a challenge (gameplay-loop.md §10.2.1); null outside rushes. */
  private challenge: RushChallenge | null = null;
  /** The calendar's rush roll for this branch's current phase (gameplay-loop.md §4.6). */
  private rolledKey = "";
  /** Every branch-phase already rolled, so switching branches back and forth can't re-roll. */
  private rolled = new Set<string>();
  private rushPlan: RushPlan | null = null;
  private sky?: Phaser.GameObjects.Rectangle;
  private streetTimer = 0;
  private dragStart: { x: number; y: number; sx: number; sy: number } | null = null;
  private dragging = false;
  private pinchDist = 0;
  private unsub: (() => void) | null = null;
  private designOverlay!: DesignOverlay;

  constructor() {
    super({ key: "RestaurantScene" });
  }

  preload(): void {
    preloadCharacterSheets(this);
  }

  create(): void {
    sliceCharacterSheets(this);
    bakeAssets(this);
    this.view = new RestaurantView(this);
    // above the floor, under every table and stove (render/restaurant.ts draws floors at -800k)
    this.limitGlow = this.add.graphics().setDepth(-795_000);
    this.cameras.main.setBackgroundColor(0x7cc85a);

    const tl = toScreen(WORLD.x0, WORLD.y1);
    const tr = toScreen(WORLD.x1, WORLD.y0);
    const top = toScreen(WORLD.x0, WORLD.y0);
    const bottom = toScreen(WORLD.x1, WORLD.y1);
    // headroom above the far corner for the tallest landmarks (Monas is ~5,200 px tall)
    this.cameras.main.setBounds(tl.x, top.y - 6000, tr.x - tl.x, bottom.y - top.y + 6000);

    this.designOverlay = new DesignOverlay(this);
    this.designOverlay.start();

    this.syncWithStore(useTycoon.getState().game, true);
    this.unsub = useTycoon.subscribe((s) => this.syncWithStore(s.game, false));
    // a reload picks the restaurant up where it was (state/resume.ts)
    setResumeSimSource(() => {
      const g = useTycoon.getState().game;
      if (!g.branches[g.activeBranch]) return null;
      return {
        branch: g.activeBranch,
        snapshot: this.sim.snapshot(),
        rolledKey: this.rolledKey,
        ...(this.challenge ? { challenge: this.challenge } : {}),
        ...(this.rushPlan ? { rushPlan: this.rushPlan } : {}),
      };
    });
    const offPick = on("challenge-pick", ({ tier }) => this.pickTier(tier));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offPick);
    const offSync = on("rush-sync", () => this.announceRush());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offSync);
    const offPop = on("effect-pop", ({ text, at }) => this.effectPop(text, at));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offPop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      setResumeSimSource(null);
      this.unsub?.();
      this.designOverlay?.stop();
    });

    // the day/night sky: a multiply layer kept over the camera's view (gameplay-loop.md §4.3)
    this.sky = this.add.rectangle(0, 0, 10, 10, 0xffffff, 0).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.MULTIPLY).setDepth(4_000_000);

    this.fitCamera();
    this.scale.on(Phaser.Scale.Events.RESIZE, () => this.clampZoom());
    this.setupInput();
    const offLang = onLangChange(() => {
      const g = useTycoon.getState().game;
      this.view.draw(this.activeBranch(g), g.activeBranch, Boolean(g.branches[g.activeBranch]), g.profile?.name);
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offLang);
  }

  // ------------------------------------------------------------ store sync

  private activeBranch(g: GameState): BranchState {
    return g.branches[g.activeBranch] ?? emptyBranch();
  }

  private simConfig(g: GameState): SimConfig {
    const b = this.activeBranch(g);
    // only dishes in stock are offered (§9 honest menu); a sold-out one returns when stock arrives
    const dishes = availableDishes(b, g.menu);
    const dishPrices: Partial<Record<DishId, number>> = {};
    const stars: Partial<Record<DishId, number>> = {};
    const mood: Partial<Record<DishId, number>> = {};
    for (const id of dishes) {
      // the branch's price tier for the dish (§5.4)
      dishPrices[id] = dishPrice(DISH_BY_ID[id], g.menu[id] ?? 0) * tierPrice(b, id);
      stars[id] = dishStars(g.menu[id] ?? 0);
      mood[id] = tierSatisfaction(b, id, stars[id] ?? 0);
    }
    const mods = this.liveMods(g);
    return {
      seats: seatsFor(b, mods.terraceUsable !== false),
      stoves: stovesFor(b),
      params: branchParams(b, g.menu, g.activeBranch, 1, mods, isNightPhase(g.worldMinutes)),
      dishes,
      dishPrices,
      dishStars: stars,
      dishPriceMood: mood,
      pakets: activePakets(b, g.menu, true),
      branch: g.activeBranch,
      scheduledRushes: true,
      takeStock: (dish) => useTycoon.getState().takeStock(dish),
    };
  }

  /** Events and the time of day: the live sim's arrivals follow the phase (§4.6); analytic rates don't. */
  private liveMods(g: GameState): EventMods {
    const ev = branchMods(g, g.activeBranch, Date.now());
    const phase = phaseAt(g.worldMinutes);
    return { ...ev, arrivals: ev.arrivals * CLOCK.traffic[phase], phase };
  }

  private syncWithStore(g: GameState, force: boolean): void {
    const b = this.activeBranch(g);
    const branchKey = g.activeBranch;
    const events = g.activeDisasters.filter((e) => e.branchId === branchKey).map((e) => `${e.type}@${e.endsAt}`);
    // the rating changes arrivals, so the sim takes new params when it moves by a tenth of a star
    const rating = Math.round(branchRating(b.reviews) * 10);
    const layoutKey = JSON.stringify([b.lots, b.facilities, b.chefs, b.waiters, Math.round(crewAvgSpeed(b, "chef") * 100), Math.round(crewAvgSpeed(b, "waiter") * 100), b.priceTiers, b.paused, g.menu, g.profile?.name, events, rating, phaseAt(g.worldMinutes), availableDishes(b, g.menu)]);
    if (!force && branchKey === this.branchKey && layoutKey === this.layoutKey) return;

    const branchChanged = force || branchKey !== this.branchKey;
    const buildKey = JSON.stringify([b.lots, b.facilities]);
    const built = buildKey !== this.buildKey;
    this.branchKey = branchKey;
    this.layoutKey = layoutKey;
    this.buildKey = buildKey;
    this.limitKind = limiter(g, branchKey)?.kind ?? null;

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
      this.ambient.onSound = (e): void => this.hearLife(e);
      pruneTextures(this);
      for (const v of this.agentViews.values()) this.destroyAgentView(v);
      this.agentViews.clear();
      this.dropChallenge();
      this.rolledKey = "";
      this.rushPlan = null;
      this.sim = new RestaurantSim(this.simConfig(g));
      // The old sim's rush (if any) died with it; clear the HUD banner.
      emit("rush", { rush: null });
      setRushMode(false);
      this.rushOn = false;
      this.clearTips();
      setLocation(branchKey);
      this.resumeSim(g);
    } else {
      this.sim.setConfig(this.simConfig(g));
      // Hiring and menu changes have their own sounds in the HUD; this is for rooms and land.
      if (built) playSfx("build");
    }
    this.view.draw(b, branchKey, Boolean(g.branches[branchKey]), g.profile?.name);
    this.designOverlay?.refresh();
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
        emit("open", { tab: "build", focus: `lot${lot.number}` });
        return;
      }
    }
  }

  // ----------------------------------------------------------------- loop

  override update(_time: number, deltaMs: number): void {
    const events = this.sim.update(deltaMs / 1000);
    // one time policy: clocks and income use the time the sim actually advanced (gameplay-loop.md §0.1 A)
    const dt = this.sim.advancedSec;

    this.systemsTimer += dt;
    for (const a of this.sim.agents.values()) {
      if (a.kind !== "chef") continue;
      this.chefSec += dt;
      if (a.cooking) this.busyChefSec += dt;
    }
    if (this.systemsTimer >= SYSTEM_TICK_SEC) {
      this.systemsTimer = 0;
      const branch = useTycoon.getState().game.activeBranch;
      const load = this.chefSec > 0 ? this.busyChefSec / this.chefSec : 0;
      this.chefSec = 0;
      this.busyChefSec = 0;
      useTycoon.getState().tickSystems({ branch, load });
    }

    if (this.challenge) this.setChallenge(tickChallenge(this.challenge, dt));
    this.applySimEvents(events);
    this.scheduleRush();

    this.bgTimer += dt;
    if (this.bgTimer >= 1) {
      useTycoon.getState().tickBackground(this.bgTimer);
      useTycoon.getState().tickPlayTime(this.bgTimer);
      useTycoon.getState().tickClock(this.bgTimer);
      this.bgTimer = 0;
    }

    this.renderAgents(this.time.now, dt);
    this.drawLimitGlow();
    this.drawSky();
    this.updateTraffic(dt);
    this.ambient?.update(Math.min(dt, 0.1), this.time.now);
  }

  /**
   * The limit, shown in the restaurant (§3.7 U5): a soft red glow under full tables when
   * seats are the limit, and under stoves in use when the kitchen is. Steady under reduced motion.
   */
  private drawLimitGlow(): void {
    const glow = this.limitGlow;
    glow.clear();
    if (this.limitKind !== "seating" && this.limitKind !== "kitchen") return;
    const b = this.activeBranch(useTycoon.getState().game);
    const agents = [...this.sim.agents.values()];
    let spots: { x: number; y: number }[];
    if (this.limitKind === "seating") {
      const taken = new Set(agents.flatMap((a) => (a.kind === "guest" && a.seatId && a.guestState !== "leaving" ? [a.seatId] : [])));
      spots = fullTables(seatsFor(b), taken);
    } else {
      const stoves = stovesFor(b);
      spots = agents.flatMap((a) => {
        const at = a.kind === "chef" && a.cooking && a.stoveIndex !== undefined ? stoves[a.stoveIndex] : undefined;
        return at ? [at] : [];
      });
    }
    const pulse = this.calmMotion ? 0.5 : 0.5 + 0.5 * Math.sin(this.time.now / 320);
    glow.fillStyle(0xe5484d, 0.3 + 0.15 * pulse);
    glow.lineStyle(3, 0xe5484d, 0.6 + 0.3 * pulse);
    for (const p of spots) {
      const s = toScreen(p.x, p.y);
      glow.fillEllipse(s.x, s.y, 110, 55);
      glow.strokeEllipse(s.x, s.y, 110, 55);
    }
  }

  // ---------------------------------------------------------------- sound

  /** Pan and loudness for a sound at a grid point: panned to its screen x, quieter when zoomed out. */
  private sfxAt(gx: number, gy: number): { pan: number; gain: number } {
    const s = toScreen(gx, gy);
    const view = this.cameras.main.worldView;
    return { pan: panFor(s.x, view.centerX, view.width / 2), gain: this.nearness() };
  }

  /** 1 at a close zoom, fading towards 0.25 as the camera pulls back over the whole city. */
  private nearness(): number {
    return Phaser.Math.Clamp(0.25 + this.cameras.main.zoom * 0.75, 0.25, 1);
  }

  /** A vehicle at screen point (x, y) moving `dx` px this frame came into view. */
  private hearVehicle(key: string, x: number, y: number, dx: number): void {
    const view = this.cameras.main.worldView;
    // nearer the middle of the view is louder than the edges
    const off = Math.min(1, Math.hypot((x - view.centerX) / view.width, (y - view.centerY) / view.height) * 2);
    vehiclePass(key, {
      pan: panFor(x, view.centerX, view.width / 2),
      dir: dx < 0 ? -1 : 1,
      level: this.nearness() * (1 - 0.45 * off),
    });
  }

  private hearLife(e: LifeSound): void {
    if (e.type === "vehicle") {
      this.hearVehicle(e.key, e.x, e.y, e.dx);
      return;
    }
    const view = this.cameras.main.worldView;
    const opts = { pan: panFor(e.x, view.centerX, view.width / 2), gain: this.nearness() };
    if (e.type === "animal") {
      const name = ANIMAL_SFX[e.kind];
      if (name) playSfx(name, opts);
    } else if (e.type === "flock") {
      playSfx("flock", opts);
    } else {
      playSfx("shutter", { ...opts, gain: opts.gain * 0.6 });
    }
  }

  /**
   * After a reload: put back the guests, orders and rush that were on screen, then play
   * the seconds the reload took (state/resume.ts). Only once, for the branch it was taken in.
   */
  private resumeSim(g: GameState): void {
    const kept = takeResumeSim(g.activeBranch);
    if (!kept || !g.branches[g.activeBranch]) return;
    try {
      if (!this.sim.restore(kept.sim.snapshot)) return;
    } catch (err) {
      console.warn("[resume] restaurant snapshot unusable, starting fresh", err);
      this.sim = new RestaurantSim(this.simConfig(g));
      return;
    }
    const rush = this.sim.rush;
    if (rush) {
      setRushMode(true);
      this.rushOn = true;
      emit("rush", { rush: { id: rush.id, endsIn: rush.endsIn, total: rush.total } });
      if (kept.sim.challenge && kept.sim.challenge.branch === g.activeBranch) this.setChallenge(kept.sim.challenge);
    }
    this.rolledKey = kept.sim.rolledKey ?? "";
    if (this.rolledKey) this.rolled.add(this.rolledKey);
    this.rushPlan = kept.sim.rushPlan ?? null;
    this.applySimEvents(this.sim.fastForward(kept.elapsedSec));
  }

  /** Tints the world for the time of day; covers exactly what the camera sees, at any zoom. */
  private drawSky(): void {
    if (!this.sky) return;
    const view = this.cameras.main.worldView;
    const { color, alpha } = skyAt(useTycoon.getState().game.worldMinutes);
    this.sky.setPosition(view.x, view.y).setSize(view.width, view.height).setFillStyle(color, alpha).setVisible(alpha > 0.001);
  }

  // ------------------------------------------------------- rush challenge

  /**
   * The calendar's rushes (§4.6): once per phase the branch rolls for one, scheduled inside
   * the phase; it starts when the clock reaches it. Nothing is rolled while visiting.
   */
  private scheduleRush(): void {
    const g = useTycoon.getState().game;
    if (!g.branches[g.activeBranch]) return;
    const t = gameTime(g.worldMinutes);
    const key = `${g.activeBranch}|${t.day}|${t.phase}`;
    if (key !== this.rolledKey) {
      this.rolledKey = key;
      this.rushPlan = null;
      if (this.rolled.size > 64) this.rolled.clear();
      if (!this.rolled.has(key) && t.phase !== "tutup") this.rushPlan = planRush(g.activeBranch, g.worldMinutes, Math.random, RUSH_TIMING);
      this.rolled.add(key);
    }
    const plan = this.rushPlan;
    if (!plan || g.worldMinutes < plan.at || this.sim.rush) return;
    this.rushPlan = null;
    const def = rushDefById(plan.id);
    const e = def ? this.sim.startRush(def, plan.durationSec, plan.arrivalMult) : null;
    if (e) this.applySimEvents([e]);
  }

  /**
   * Re-sends the rush and the challenge on screen. On a reload the HUD can be built after the
   * scene has already restored them, so it asks for them once it is ready (bus.ts `rush-sync`).
   */
  private announceRush(): void {
    const rush = this.sim.rush;
    emit("rush", { rush: rush ? { id: rush.id, endsIn: rush.endsIn, total: rush.total } : null });
    emit("challenge", { challenge: this.challenge });
  }

  /** A rush began in an owned, open branch: offer it as a challenge. */
  private offerChallenge(): void {
    const g = useTycoon.getState().game;
    const b = g.branches[g.activeBranch];
    const rush = this.sim.rush;
    if (!b || !rush || !this.sim.config.params.open) return;
    this.setChallenge(
      offerRushChallenge({
        rushId: rush.id,
        branch: g.activeBranch,
        state: b,
        menu: g.menu,
        bonus: 1,
        mods: branchMods(g, g.activeBranch, Date.now()),
        rushMult: rush.arrivalMult,
        rushSec: rush.endsIn,
        // the branch's own net contribution, never chain gross (§7.7)
        incomePerMin: Math.max(0, branchNetPerMin(g, g.activeBranch, Date.now())),
      }),
    );
  }

  /** The HUD's tier button: pay the stake, then play at that tier. */
  private pickTier(tier: Parameters<typeof startChallenge>[1]): void {
    const c = this.challenge;
    if (!c || c.status !== "offered") return;
    const stake = offerFor(c, tier)?.stake ?? 0;
    if (!useTycoon.getState().payStake(stake)) return;
    this.setChallenge(startChallenge(c, tier));
  }

  /** Every change goes through here: the sim's crowd follows the tier, a resolved challenge pays out. */
  private setChallenge(next: RushChallenge | null): void {
    const prev = this.challenge;
    if (next === prev) return;
    this.challenge = next;
    this.sim.setRushTraffic(challengeTraffic(next));
    if (next && (next.status === "won" || next.status === "lost")) {
      const result = challengeResult(next);
      useTycoon.getState().settleChallenge(next.branch, result);
      playSfx(next.status === "won" ? "goal" : "deny");
      emit("challenge", { challenge: next, result });
      this.challenge = null;
      this.sim.setRushTraffic(1);
      return;
    }
    // the card's countdown ticks every frame; the HUD only needs whole seconds and real changes
    const changed =
      !prev ||
      !next ||
      prev.status !== next.status ||
      prev.tier !== next.tier ||
      prev.served !== next.served ||
      prev.walkouts !== next.walkouts ||
      Math.ceil(prev.decideLeft) !== Math.ceil(next.decideLeft);
    if (changed) emit("challenge", { challenge: next });
  }

  /** Leaving the branch mid-challenge: no result, and a paid stake comes back. */
  private dropChallenge(): void {
    const c = this.challenge;
    if (!c) return;
    const stake = c.status === "active" && !c.observe ? (offerFor(c)?.stake ?? 0) : 0;
    if (stake > 0) useTycoon.getState().settleChallenge(c.branch, { money: 0, stakeBack: stake, failReviews: 0 });
    this.challenge = null;
    emit("challenge", { challenge: null });
  }

  /** Sim events into money, missions, reviews, sounds and pops (each frame, and restored time). */
  private applySimEvents(events: readonly SimEvent[]): void {
    let paid = 0;
    let cogs = 0;
    let guests = 0;
    let vipGuests = 0;
    let satisfactionSum = 0;
    let waitTimeSum = 0;
    const reviews: number[] = [];
    for (const e of events) {
      if (e.type === "paid") {
        paid += e.amount;
        guests += 1;
        satisfactionSum += e.satisfaction;
        waitTimeSum += e.waitSec;
        if (e.vip) vipGuests += 1;
        reviews.push(e.review);
        if (this.challenge) this.setChallenge(countChallenge(this.challenge, 1, 0));
        this.coinPop(e.x, e.y, e.amount);
        playSfx(e.vip ? "cashier" : "coin", this.sfxAt(e.x, e.y));
        this.maybeTip(e.x, e.y, e.amount, e.vip ?? false);
        // a sale counts when the guest pays, never at the order (JUR-019): walk-outs aren't sales
        if (e.dish) {
          const state = useTycoon.getState().game;
          const b = state.branches[state.activeBranch] ?? emptyBranch();
          const tracked = Boolean(b.stock);
          // a dish from stock was costed when it was ordered; only its level's extra is paid now (§9)
          cogs += cashCost(e.dish, state.menu[e.dish] ?? 0, tracked);
          if (e.addonDrink) cogs += cashCost(e.addonDrink, state.menu[e.addonDrink] ?? 0, tracked);
          let mainGross = e.amount;
          let drinkGross = 0;
          if (e.addonDrink) {
            const mainP = dishPrice(DISH_BY_ID[e.dish], state.menu[e.dish] ?? 0) * tierPrice(b, e.dish) * localPriceMult(state.activeBranch, e.dish);
            const drinkP = dishPrice(DISH_BY_ID[e.addonDrink], state.menu[e.addonDrink] ?? 0) * tierPrice(b, e.addonDrink) * localPriceMult(state.activeBranch, e.addonDrink);
            const totalP = mainP + drinkP;
            if (totalP > 0) {
              mainGross = e.amount * (mainP / totalP);
              drinkGross = e.amount - mainGross;
            }
          }
          const dishesSold: Partial<Record<DishId, { n: number; gross: number }>> = { [e.dish]: { n: 1, gross: mainGross } };
          let soldState = recordDishSale(state, e.dish);
          if (e.addonDrink) {
            dishesSold[e.addonDrink] = { n: 1, gross: drinkGross };
            soldState = recordDishSale(soldState, e.addonDrink);
          }
          const sold = recordTake(soldState, state.activeBranch, { dishes: dishesSold });
          useTycoon.setState({ game: recordOrderByHour(sold, gameTime(state.worldMinutes).hour) });
          useTycoon.getState().recordPlay({ sell: 1, dish: e.dish });
          if (e.addonDrink) useTycoon.getState().recordPlay({ sell: 1, dish: e.addonDrink });
        }
      } else if (e.type === "ordered") {
        const guest = this.sim.agents.get(e.guestId);
        playSfx("order", guest ? this.sfxAt(guest.x, guest.y) : {});
      } else if (e.type === "walkout") {
        reviews.push(1);
        useTycoon.getState().recordWalkouts(1);
        if (this.challenge) this.setChallenge(countChallenge(this.challenge, 0, 1));
        this.walkoutPop(e.x, e.y);
        playSfx("deny", this.sfxAt(e.x, e.y));
      } else if (e.type === "turned-away") {
        this.walkoutPop(e.x, e.y, S().ui.turnedAwayPop);
      } else if (e.type === "sold-out") {
        useTycoon.getState().recordMissed();
        this.walkoutPop(e.x, e.y, fmt(S().ui.soldOutPop, { dish: DISH_BY_ID[e.dish].name }));
        playSfx("deny", this.sfxAt(e.x, e.y));
      } else if (e.type === "rush-start") {
        playSfx("rush");
        setRushMode(true);
        this.rushOn = true;
        emit("rush", { rush: { id: e.id, endsIn: e.endsIn } });
        this.offerChallenge();
      } else if (e.type === "rush-end") {
        if (this.challenge) this.setChallenge(endChallenge(this.challenge));
        playSfx("rushEnd");
        setRushMode(false);
        this.rushOn = false;
        emit("rush", { rush: null });
      }
    }
    if (reviews.length > 0) useTycoon.getState().recordReviews(reviews);
    if (paid > 0 || guests > 0) {
      useTycoon.getState().earn(paid, guests, { vip: vipGuests, rush: this.rushOn ? guests : 0 }, cogs, { satisfactionSum, waitTimeSum });
      emit("earned", { amount: paid });
    }
  }

  // --------------------------------------------------------------- agents

  private destroyAgentView(v: AgentView): void {
    v.img.destroy();
    v.icon?.destroy();
  }

  private frameFor(a: Agent, now: number): PersonFrame {
    if (a.kind === "guest" && (a.guestState === "waiting" || a.guestState === "eating")) return personFrame("sit", false);
    // standing still keeps the last walking direction; cooks face the room
    if (!a.moving) return personFrame("idle", a.away === true && !a.cooking);
    return walkFrame(Math.floor(now / 170 + a.id), a.away === true);
  }

  private renderAgents(now: number, dt: number): void {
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
        v = { img: placeAsset(this, key, 0, 0), cooking: Boolean(a.cooking), carrying: Boolean(a.carrying) };
        this.agentViews.set(a.id, v);
        // a guest just walked in (not one restored with a fresh sim)
        if (a.kind === "guest" && a.age < 1) playSfx("arrive", this.sfxAt(a.x, a.y));
      }
      this.agentSounds(a, v, dt);
      if (v.img.texture.key !== key) v.img.setTexture(key);

      const s = toScreen(a.x, a.y);
      const sitting = frame === personFrame("sit", false);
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

  /** Kitchen and floor sounds from agent state changes: cooking, food up, serving, eating. */
  private agentSounds(a: Agent, v: AgentView, dt: number): void {
    const cooking = Boolean(a.cooking);
    const carrying = Boolean(a.carrying);
    if (a.kind === "chef") {
      if (cooking && !v.cooking && a.cooking) playSfx(COOK_SFX[a.cooking.order.dish], this.sfxAt(a.x, a.y));
      else if (!cooking && v.cooking) playSfx("ready", this.sfxAt(a.x, a.y));
    } else if (a.kind === "waiter") {
      if (!carrying && v.carrying) playSfx("serve", this.sfxAt(a.x, a.y));
    } else if (a.kind === "guest" && a.guestState === "eating" && Math.random() < dt / 5) {
      playSfx("eat", this.sfxAt(a.x, a.y));
    }
    v.cooking = cooking;
    v.carrying = carrying;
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
      if (a.guestState === "waiting") return `${patienceFace(a)}${DISH_BY_ID[a.dish].icon}`;
      if (a.guestState === "queued" && !a.moving) return patienceFace(a) === "💭" ? "⏳" : patienceFace(a);
      if (a.guestState === "leaving" && a.walkedOut) return "💢";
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
    // tips stay a small share of the day's sales (§7.7)
    const take = g.ledger.branches[g.activeBranch];
    if (!tipRoom(take?.gross ?? 0, take?.tips ?? 0)) return;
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
    playSfx("tipPop", this.sfxAt(gx, gy));
    this.time.delayedCall(TIP_LIFE_SEC * 1000, () => {
      if (!node.active) return;
      this.tweens.add({ targets: node, alpha: 0, scale: 0.6, duration: 400, onComplete: () => node.destroy() });
    });
  }

  private collectTip(node: Phaser.GameObjects.Container, amount: number): void {
    node.disableInteractive();
    this.tweens.killTweensOf(node);
    useTycoon.getState().earnTip(amount);
    emit("tip", { amount });
    playSfx("tip");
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

  /** A guest gave up waiting: a short red cue over where they sat. */
  /**
   * A purchase's effect floats up over the room it changed (§3.7 U9): "+7 tamu/hari ✨".
   * Rooms without their own floor (tools, interior) pop over the room they improve; under
   * reduced motion it holds still and fades.
   */
  private effectPop(text: string, at: PopSpot): void {
    const roomOf = (f: FacilityId): Rect | undefined => ROOMS.find((r) => r.facility === (POP_ROOM[f] ?? f))?.rect;
    const rect =
      at.kind === "facility"
        ? (roomOf(at.id) ?? LOT_RECTS[FACILITY_BY_ID[at.id].lot])
        : at.kind === "staff"
          ? roomOf(at.role === "chef" ? "kitchen" : "dining")
          : at.kind === "lot"
            ? LOT_RECTS[at.n]
            : roomOf("kitchen");
    if (!rect) return;
    const s = toScreen((rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2);
    // a rounded green pill with a gold rim and a pointer down to the room, over a soft shadow
    const label = this.add
      .text(0, 0, text, {
        fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
        fontSize: "24px",
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5, 0.5)
      .setResolution(2)
      .setShadow(0, 1, "rgba(0,0,0,0.25)", 2);
    const w = label.width + 36;
    const h = 46;
    const pill = this.add.graphics();
    pill.fillStyle(0x26232f, 0.18).fillEllipse(0, h / 2 + 22, w * 0.7, 10);
    pill.fillStyle(0x1d7a45, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    pill.fillStyle(0x2f9a57, 1).fillRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h / 2 - 2, { tl: h / 2 - 3, tr: h / 2 - 3, bl: 4, br: 4 });
    pill.fillStyle(0x1d7a45, 1).fillTriangle(-10, h / 2 - 1, 10, h / 2 - 1, 0, h / 2 + 13);
    pill.lineStyle(3, 0xf5b82e, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const node = this.add.container(s.x, s.y - 70, [pill, label]).setDepth(5_000_002);
    const done = (): void => {
      node.destroy();
    };
    if (this.calmMotion) {
      this.tweens.add({ targets: node, alpha: { from: 1, to: 0 }, delay: 2000, duration: 500, onComplete: done });
      return;
    }
    // springs in, drifts up a little, then fades; a few gold sparks burst from it
    node.setScale(0.3);
    this.tweens.add({ targets: node, scale: 1, duration: 420, ease: "Back.easeOut" });
    this.tweens.add({ targets: node, y: node.y - 26, duration: 2200, ease: "Sine.easeOut" });
    this.tweens.add({ targets: node, alpha: 0, delay: 1700, duration: 500, ease: "Quad.easeIn", onComplete: done });
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k - 2.5) * 0.45;
      const spark = this.add
        .text(node.x, node.y, "✦", { fontFamily: "system-ui, sans-serif", fontSize: `${16 + (k % 3) * 4}px`, color: "#f5b82e" })
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(5_000_003);
      this.tweens.add({
        targets: spark,
        x: node.x + Math.cos(a) * (w / 2 + 18),
        y: node.y + Math.sin(a) * 60,
        alpha: { from: 1, to: 0 },
        scale: { from: 0.6, to: 1.2 },
        delay: 120,
        duration: 700,
        ease: "Cubic.easeOut",
        onComplete: () => spark.destroy(),
      });
    }
  }

  private walkoutPop(gx: number, gy: number, text: string = S().ui.walkoutPop): void {
    const s = toScreen(gx, gy);
    const txt = this.add
      .text(s.x, s.y - 70, text, {
        fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
        fontSize: "15px",
        fontStyle: "bold",
        color: "#ffffff",
        backgroundColor: "#c2412d",
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5, 0.5)
      .setResolution(2)
      .setDepth(5_000_001);
    this.tweens.add({ targets: txt, y: "-=36", alpha: { from: 1, to: 0 }, delay: 500, duration: 1300, ease: "Cubic.easeOut", onComplete: () => txt.destroy() });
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
        // start as "heard" so the cars already on screen at load don't all sound at once
        this.cars.push({ img, kind, axis: lane.axis, lane: lane.at, dir: lane.dir, pos, speed: (9 + (i % 3) * 1.8) * slow, from: lane.from, to: lane.to, heard: true, sx: 0 });
      }
    }
  }

  private updateTraffic(dt: number): void {
    const view = this.cameras.main.worldView;
    let motor = 0;
    for (const c of this.cars) {
      c.pos += c.dir * c.speed * dt;
      if (c.pos > c.to) c.pos = c.from;
      if (c.pos < c.from) c.pos = c.to;
      const gx = c.axis === "x" ? c.pos : c.lane;
      const gy = c.axis === "x" ? c.lane : c.pos;
      const s = toScreen(gx, gy);
      c.img.setPosition(s.x, s.y).setDepth(depthAt(gx, gy, 1));
      const inView = view.contains(s.x, s.y);
      if (inView) {
        if (isMotorized(vehicleFamily(c.kind))) motor += 1;
        if (!c.heard) this.hearVehicle(c.kind, s.x, s.y, s.x - c.sx);
      }
      c.heard = inView;
      c.sx = s.x;
    }
    // continuous hum and fountain levels follow what is on screen
    this.streetTimer -= dt;
    if (this.streetTimer <= 0) {
      this.streetTimer = 0.5;
      const near = this.nearness();
      setStreetLevels(motor * near, (this.ambient?.fountainsInView ?? 0) * near);
    }
  }
}
