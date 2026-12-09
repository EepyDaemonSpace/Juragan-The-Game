/**
 * Agent simulation for the branch on screen: guests walk in, sit, order;
 * chefs cook at stoves; waiters carry food; guests eat, pay, and leave.
 *
 * Pure TypeScript — the scene reads `agents` each frame and renders them.
 * Randomness is injected so tests can be deterministic.
 */

import {
  DISH_BY_ID,
  LOCAL,
  RUSH_TIMING,
  dishWeight,
  localPriceMult,
  type BranchId,
  type DishId,
  type RushDef,
  type RushId,
} from "./data";
import { EAT_SEC, MENU, guestBill, isFavoritePaket, type BranchParams, type MenuPaket } from "./economy";
import { GUEST_TYPES, type GuestTypeId } from "./guests";
import { DINING_DOOR_X } from "./layout";
import { GUESTS, guestSatisfaction, reviewStars } from "./rating";
import { rushDefById } from "./calendar";
import {
  PASS_POINT,
  SIDEWALK_Y,
  entryPath,
  servePath,
  waiterIdleSpot,
  type Pt,
  type Seat,
} from "./layout";

export type AgentKind = "guest" | "chef" | "waiter" | "walker";

/** "queued": waiting at the door for a seat during a rush (gameplay-loop.md §10.2.1). */
export type GuestState = "queued" | "entering" | "waiting" | "eating" | "leaving";
export type WaiterState = "idle" | "fetching" | "delivering" | "returning";

export interface Agent {
  readonly id: number;
  readonly kind: AgentKind;
  /** Stable look seed for colour variants. */
  readonly look: number;
  x: number;
  y: number;
  path: Pt[];
  speed: number;
  moving: boolean;
  /** -1 facing left on screen, 1 facing right. */
  facing: -1 | 1;
  /** Heading up the screen, away from the camera (drawn from behind). */
  away?: boolean;
  /** Seconds since spawn (for fade-in). */
  age: number;
  // guest
  guestState?: GuestState;
  seatId?: string;
  dish?: DishId;
  timer?: number;
  /** Seconds seated without food, and how long this guest will wait (rating.ts GUESTS). */
  waited?: number;
  patience?: number;
  /** The guest's type (§5.1) and how patient it is next to the phase's average guest. */
  guestType?: GuestTypeId;
  patienceMult?: number;
  /** Paired drink added via a MenuPaket (§8.4). */
  paketDrink?: DishId;
  /** Left without being served. */
  walkedOut?: boolean;
  // chef
  stoveIndex?: number;
  cooking?: { order: Order; left: number; total: number } | undefined;
  // waiter
  waiterState?: WaiterState;
  waiterIndex?: number;
  /** Dish the waiter is walking to the pass to collect. */
  pickup?: DishId | undefined;
  carrying?: DishId | undefined;
  targetGuest?: number | undefined;
}

export type SimEvent =
  /** A guest paid: the one completed-customer event, which drives sales, dish stats and reviews (§0.1 D). */
  /** A guest paid. `satisfaction` (0–100) and `waitSec` feed the shift report's averages (§4). */
  | { readonly type: "paid"; readonly amount: number; readonly x: number; readonly y: number; readonly vip?: boolean; readonly review: number; readonly satisfaction: number; readonly waitSec: number; readonly dish?: DishId; readonly addonDrink?: DishId }
  /** A seated guest gave up waiting: no payment, a 1★ review (gameplay-loop.md §5.5). */
  | { readonly type: "walkout"; readonly x: number; readonly y: number; readonly vip: boolean }
  /** A guest waiting at the door for a seat gave up: no payment, no review (§5.5 "turned away"). */
  | { readonly type: "turned-away"; readonly x: number; readonly y: number }
  | { readonly type: "ordered"; readonly guestId: number; readonly dish: DishId }
  /** A seated guest found their dish and every other one sold out and left: no payment, no review (§9 *Habis*). */
  | { readonly type: "sold-out"; readonly x: number; readonly y: number; readonly dish: DishId }
  | { readonly type: "rush-start"; readonly id: RushId; readonly endsIn: number }
  | { readonly type: "rush-end"; readonly id: RushId };

/** A crowd-rush event in progress. */
export interface RushState {
  readonly id: RushId;
  /** Seconds left. */
  readonly endsIn: number;
  /** Full length in seconds. */
  readonly total: number;
  /** Arrival-rate multiplier rolled for this rush. */
  readonly arrivalMult: number;
}

export interface SimConfig {
  readonly seats: readonly Seat[];
  readonly stoves: readonly Pt[];
  readonly params: BranchParams;
  readonly dishes: readonly DishId[];
  /** Menu price of each dish at its current recipe level (before multipliers). */
  readonly dishPrices: Readonly<Partial<Record<DishId, number>>>;
  /** Location being simulated; enables its local specialty and rush events. */
  readonly branch?: BranchId;
  /** Stars of each dish (progression.ts dishStars); they lift reviews. Missing = 0. */
  readonly dishStars?: Readonly<Partial<Record<DishId, number>>>;
  /** What each dish's price tier adds to a guest's satisfaction (§5.4); 0 when missing. */
  readonly dishPriceMood?: Readonly<Partial<Record<DishId, number>>>;
  /** The game calendar starts rushes (`startRush`); the sim's own 150–240 s timer is off. */
  readonly scheduledRushes?: boolean;
  /**
   * Takes one serving of `dish` from the branch's stock when a guest orders (§9, §0.1 D
   * `orderPlaced`); false when it's sold out. Missing = stock isn't tracked.
   */
  readonly takeStock?: (dish: DishId) => boolean;
  /** Active menu combos pairing mains and drinks (§8.4). */
  readonly pakets?: readonly MenuPaket[];
}

export interface Order {
  readonly orderId: number;
  readonly guestId: number;
  readonly dish: DishId;
}

/** The live restaurant as plain data, to carry it across a page reload (state/resume.ts). */
export interface SimSnapshot {
  readonly agents: readonly Agent[];
  readonly nextId: number;
  readonly arrivalTimer: number;
  readonly walkerTimer: number;
  readonly orders: readonly Order[];
  readonly ready: readonly Order[];
  readonly rushIn?: number;
  readonly rush?: { readonly id: RushId; readonly left: number; readonly total: number; readonly mult: number };
  readonly burstIn: number;
}

/** Fixed simulation rate (`SIM_HZ`, §12.6): 60 so walking stays smooth without render interpolation. */
const SIM_STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 12;
const MAX_BACKLOG_SEC = 2;

const GUEST_SPEED = 2.2;
const WAITER_SPEED = 3.2;
const WALKER_SPEED = 1.8;
const STREET_LEFT_X = -14;
const STREET_RIGHT_X = 50;
/** Guests appear this many tiles (plus spread) along the sidewalk from their door. */
const GUEST_STREET_MIN = 6;
const GUEST_STREET_SPREAD = 8;

export class RestaurantSim {
  readonly agents = new Map<number, Agent>();
  private cfg: SimConfig;
  private nextId = 1;
  private arrivalTimer = 0;
  private walkerTimer = 0;
  private readonly occupied = new Map<string, number>();
  private orders: Order[] = [];
  private ready: Order[] = [];
  private readonly rand: () => number;
  /** Seconds until the next rush starts; undefined until scheduled (only ticks while open). */
  private rushIn: number | undefined;
  private rushDef: RushDef | undefined;
  private rushState: { id: RushId; left: number; total: number; mult: number } | undefined;
  private burstIn = 0;
  /** Extra rush arrivals from the accepted challenge tier (rushChallenge.ts). */
  private rushTraffic = 1;

  constructor(cfg: SimConfig, rand: () => number = Math.random) {
    this.cfg = cfg;
    this.rand = rand;
    this.primeFirstArrival();
    this.syncStaff();
  }

  /** The first guest shows up ~1.5s after opening instead of a full interval later. */
  private primeFirstArrival(): void {
    const p = this.cfg.params;
    if (p.open && p.arrivalsPerMin > 0) this.arrivalTimer = Math.max(0, 60 / p.arrivalsPerMin - 1.5);
  }

  get config(): SimConfig {
    return this.cfg;
  }

  /** Apply a new layout/params. Existing guests and staff keep going. */
  setConfig(cfg: SimConfig): void {
    const wasOpen = this.cfg.params.open;
    this.cfg = cfg;
    if (!wasOpen) this.primeFirstArrival();
    this.syncStaff();
  }

  /** The rush in progress, if any (for the HUD). */
  get rush(): RushState | null {
    const r = this.rushState;
    return r ? { id: r.id, endsIn: Math.max(0, r.left), total: r.total, arrivalMult: r.mult } : null;
  }

  freeSeats(): Seat[] {
    return this.cfg.seats.filter((s) => !this.occupied.has(s.id));
  }

  /** A harder challenge tier brings a bigger rush crowd; back to 1 when the rush ends. */
  setRushTraffic(mult: number): void {
    this.rushTraffic = mult;
  }

  queuedOrders(): number {
    return this.orders.length;
  }

  /** Guests, staff, orders and rush as plain data (walkers are scenery and are left out). */
  snapshot(): SimSnapshot {
    const snap: SimSnapshot = {
      agents: [...this.agents.values()].filter((a) => a.kind !== "walker"),
      nextId: this.nextId,
      arrivalTimer: this.arrivalTimer,
      walkerTimer: this.walkerTimer,
      orders: this.orders,
      ready: this.ready,
      ...(this.rushIn !== undefined ? { rushIn: this.rushIn } : {}),
      ...(this.rushState ? { rush: this.rushState } : {}),
      burstIn: this.burstIn,
    };
    return JSON.parse(JSON.stringify(snap)) as SimSnapshot;
  }

  /**
   * Puts back a snapshot of this branch. Returns false, changing nothing, when a seated
   * guest's seat isn't in the current layout (the snapshot belongs to another layout).
   */
  restore(s: SimSnapshot): boolean {
    const seats = new Set(this.cfg.seats.map((x) => x.id));
    // checked through `unknown`: Array.isArray on a readonly array narrows it to any[]
    const raw: { readonly agents: unknown } = s;
    if (!Array.isArray(raw.agents) || !Number.isFinite(s.nextId)) return false;
    const seated = (a: Agent): boolean => a.kind === "guest" && a.guestState !== "leaving" && a.guestState !== "queued";
    if (s.agents.some((a) => seated(a) && (!a.seatId || !seats.has(a.seatId)))) return false;
    this.agents.clear();
    this.occupied.clear();
    for (const a of s.agents) {
      this.agents.set(a.id, { ...a, path: a.path.map((p: Pt) => ({ x: p.x, y: p.y })) });
      if (seated(a) && a.seatId) this.occupied.set(a.seatId, a.id);
    }
    this.nextId = s.nextId;
    this.arrivalTimer = s.arrivalTimer;
    this.walkerTimer = s.walkerTimer;
    this.orders = [...s.orders];
    this.ready = [...s.ready];
    this.rushIn = s.rushIn;
    this.burstIn = s.burstIn;
    const def = s.rush ? ((this.cfg.branch ? LOCAL[this.cfg.branch]?.rushes.find((d) => d.id === s.rush?.id) : undefined) ?? rushDefById(s.rush.id)) : undefined;
    this.rushDef = def;
    this.rushState = def && s.rush ? { ...s.rush } : undefined;
    this.syncStaff();
    return true;
  }

  /** Plays `sec` of simulated time at once (missed time on restore); returns its events. */
  fastForward(sec: number): SimEvent[] {
    const events: SimEvent[] = [];
    for (let t = SIM_STEP; t <= sec; t += SIM_STEP) this.tick(SIM_STEP, events);
    return events;
  }

  /** Simulated seconds the last `update` actually advanced (gameplay-loop.md §0.1 A). */
  advancedSec = 0;
  private backlog = 0;

  /**
   * Advance by `dtSec` in fixed steps of 1/SIM_HZ. A slow frame catches up over the next
   * frames instead of losing time; only a backlog beyond MAX_BACKLOG_SEC (a long-hidden
   * tab) is dropped. Callers read `advancedSec` so income and clocks use the same time.
   */
  update(dtSec: number): SimEvent[] {
    const events: SimEvent[] = [];
    this.backlog = Math.min(this.backlog + Math.max(0, dtSec), MAX_BACKLOG_SEC);
    let steps = 0;
    while (this.backlog >= SIM_STEP && steps < MAX_STEPS_PER_FRAME) {
      this.tick(SIM_STEP, events);
      this.backlog -= SIM_STEP;
      steps++;
    }
    this.advancedSec = steps * SIM_STEP;
    return events;
  }

  private tick(dt: number, events: SimEvent[]): void {
    this.updateRush(dt, events);
    this.admitQueue();
    this.spawnGuests(dt);
    this.spawnBurst(dt);
    this.spawnWalkers(dt);

    for (const a of this.agents.values()) {
      a.age += dt;
      this.step(a, dt);
      switch (a.kind) {
        case "guest":
          this.updateGuest(a, dt, events);
          break;
        case "chef":
          this.updateChef(a, dt);
          break;
        case "waiter":
          this.updateWaiter(a);
          break;
        case "walker":
          if (!a.moving) this.agents.delete(a.id);
          break;
      }
    }
  }

  // ---------------------------------------------------------------- spawning

  private spawnGuests(dt: number): void {
    const p = this.cfg.params;
    if (!p.open || p.arrivalsPerMin <= 0) return;
    this.arrivalTimer += dt;
    const interval = 60 / (p.arrivalsPerMin * (this.rushState ? this.rushState.mult * this.rushTraffic : 1));
    if (this.arrivalTimer < interval) return;
    this.arrivalTimer -= interval;
    if (!this.spawnGuest()) this.spawnWalker();
  }

  /** Spawn one guest heading for a free seat. Returns false when there is no seat or menu. */
  private spawnGuest(fromLeft: boolean = this.rand() < 0.5): boolean {
    const seat = this.pickSeat();
    if (!seat && this.rushState && this.cfg.dishes.length > 0) return this.queueAtDoor(fromLeft);
    if (!seat || this.cfg.dishes.length === 0) return false;
    const startX = this.streetX(seat.pos.x, fromLeft);
    const path = entryPath(seat, startX);
    const guest = this.pickGuest();
    if (!guest) return false;
    const id = this.nextId++;
    this.occupied.set(seat.id, id);
    this.agents.set(id, {
      id,
      kind: "guest",
      look: Math.floor(this.rand() * 1000),
      x: startX,
      y: SIDEWALK_Y,
      path: path.slice(1),
      speed: GUEST_SPEED * (0.85 + this.rand() * 0.3),
      moving: true,
      facing: fromLeft ? 1 : -1,
      age: 0,
      guestState: "entering",
      seatId: seat.id,
      ...guest,
    });
    return true;
  }

  /**
   * A rush guest with no free seat waits at the door instead of walking past, so a full
   * warung visibly turns people away (§10.2.1). False when the queue is full.
   */
  private queueAtDoor(fromLeft: boolean): boolean {
    let queued = 0;
    for (const a of this.agents.values()) if (a.guestState === "queued") queued++;
    if (queued >= GUESTS.queueMax) return false;
    const guest = this.pickGuest();
    if (!guest) return false;
    const spot = { x: DINING_DOOR_X + 1.2 + queued * 0.9, y: SIDEWALK_Y };
    const startX = this.streetX(spot.x, fromLeft);
    const id = this.nextId++;
    this.agents.set(id, {
      id,
      kind: "guest",
      look: Math.floor(this.rand() * 1000),
      x: startX,
      y: SIDEWALK_Y,
      path: [spot],
      speed: GUEST_SPEED * (0.85 + this.rand() * 0.3),
      moving: true,
      facing: fromLeft ? 1 : -1,
      age: 0,
      guestState: "queued",
      ...guest,
      waited: 0,
      patience: GUESTS.doorPatienceSec,
    });
    return true;
  }

  /** Free seats go to the door queue first, longest-waiting first. */
  private admitQueue(): void {
    const queue = [...this.agents.values()].filter((a) => a.guestState === "queued").sort((a, b) => (b.waited ?? 0) - (a.waited ?? 0));
    for (const a of queue) {
      const seat = this.pickSeat();
      if (!seat) return;
      this.occupied.set(seat.id, a.id);
      a.seatId = seat.id;
      a.guestState = "entering";
      a.waited = 0;
      a.path = entryPath(seat, a.x).slice(1);
    }
  }

  /** A random free seat; during a rush, VIP seats are favoured with the rush's `vipBoost`. */
  private pickSeat(): Seat | undefined {
    const free = this.freeSeats();
    const boost = this.rushDef?.vipBoost ?? 0;
    if (boost > 0 && this.rushState) {
      const vip = free.filter((x) => x.vip);
      if (vip.length > 0 && this.rand() < boost) return vip[Math.floor(this.rand() * vip.length)];
    }
    return free[Math.floor(this.rand() * free.length)];
  }

  /**
   * A guest of the phase's mix (§5.1) and the dish their type chooses (§5.3); patience
   * scales with the type's §5.1 seat patience against the mix's average. Without a mix
   * (an older config) the dish comes from the overall weights.
   */
  private pickGuest(): { dish: DishId; guestType?: GuestTypeId; patienceMult?: number } | undefined {
    const p = this.cfg.params;
    const mix = Object.entries(p.guestMix) as [GuestTypeId, number][];
    if (mix.length === 0) {
      const dish = this.pickDish();
      return dish ? { dish } : undefined;
    }
    let r = this.rand();
    const type = mix.find(([, share]) => (r -= share) < 0)?.[0] ?? mix[mix.length - 1]?.[0];
    if (!type) return undefined;
    const weights = p.typeWeights[type] ?? p.dishWeights;
    const dish = this.pickFrom(weights);
    if (!dish) return undefined;
    const avg = mix.reduce((s, [t, share]) => s + share * GUEST_TYPES[t].seatPatienceSec, 0);
    return { dish, guestType: type, patienceMult: avg > 0 ? GUEST_TYPES[type].seatPatienceSec / avg : 1 };
  }

  /** A dish on the menu by the given weights. */
  private pickFrom(weights: Readonly<Partial<Record<DishId, number>>>): DishId | undefined {
    const dishes = this.cfg.dishes;
    let total = 0;
    for (const d of dishes) total += weights[d] ?? 0;
    if (total <= 0) return this.pickDish();
    let r = this.rand() * total;
    for (const d of dishes) {
      r -= weights[d] ?? 0;
      if (r < 0) return d;
    }
    return dishes[dishes.length - 1];
  }

  /** Weighted dish choice, by the same weights as the estimates (`BranchParams.dishWeights`). */
  private pickDish(): DishId | undefined {
    const dishes = this.cfg.dishes;
    const weight = (d: DishId): number => this.cfg.params.dishWeights[d] ?? dishWeight(this.cfg.branch, d);
    let total = 0;
    for (const d of dishes) total += weight(d);
    let r = this.rand() * total;
    for (const d of dishes) {
      r -= weight(d);
      if (r < 0) return d;
    }
    return dishes[dishes.length - 1];
  }

  // ------------------------------------------------------------- rush events

  private updateRush(dt: number, events: SimEvent[]): void {
    const traits = this.cfg.branch ? LOCAL[this.cfg.branch] : undefined;
    const open = this.cfg.params.open && this.cfg.params.arrivalsPerMin > 0;
    const active = this.rushState;
    if (active && (!open || (!traits && !this.cfg.scheduledRushes))) {
      this.endRush(events);
      this.rushIn = undefined;
      return;
    }
    if (active && this.cfg.scheduledRushes) {
      active.left -= dt;
      if (active.left <= 0) this.endRush(events);
      return;
    }
    if (this.cfg.scheduledRushes) return;
    if (!open || !traits || traits.rushes.length === 0) {
      this.rushIn = undefined;
      return;
    }
    if (active) {
      active.left -= dt;
      if (active.left <= 0) {
        this.endRush(events);
        this.rushIn = this.rollGap();
      }
      return;
    }
    this.rushIn ??= this.rollGap();
    this.rushIn -= dt;
    if (this.rushIn > 0) return;
    const def = traits.rushes[Math.floor(this.rand() * traits.rushes.length)];
    if (!def) return;
    const total = this.roll(RUSH_TIMING.durationSec);
    this.rushDef = def;
    this.rushState = { id: def.id, left: total, total, mult: this.roll(def.arrivalMult) };
    this.burstIn = 1;
    events.push({ type: "rush-start", id: def.id, endsIn: total });
  }

  /** Starts a rush the calendar scheduled (§4.6); returns its event for the caller to handle. */
  startRush(def: RushDef, durationSec: number, arrivalMult: number): SimEvent | null {
    if (this.rushState || !this.cfg.params.open) return null;
    this.rushDef = def;
    this.rushState = { id: def.id, left: durationSec, total: durationSec, mult: arrivalMult };
    this.burstIn = 1;
    return { type: "rush-start", id: def.id, endsIn: durationSec };
  }

  /** Ends the rush now (the warung closes for the night); returns its event, if one was running. */
  stopRush(): SimEvent[] {
    const events: SimEvent[] = [];
    this.endRush(events);
    return events;
  }

  private endRush(events: SimEvent[]): void {
    if (this.rushState) events.push({ type: "rush-end", id: this.rushState.id });
    this.rushState = undefined;
    this.rushDef = undefined;
    this.rushTraffic = 1;
  }

  private rollGap(): number {
    return this.roll(RUSH_TIMING.gapSec);
  }

  private roll(range: readonly [number, number] | readonly number[]): number {
    const lo = range[0] ?? 0;
    const hi = range[1] ?? lo;
    return lo + this.rand() * (hi - lo);
  }

  /** Tour-group rushes: a whole group walks in together every few seconds. */
  private spawnBurst(dt: number): void {
    const burst = this.rushDef?.burst;
    if (!burst || !this.rushState) return;
    this.burstIn -= dt;
    if (this.burstIn > 0) return;
    this.burstIn = burst.everySec;
    const size = Math.floor(this.roll([burst.size[0], burst.size[1] + 1]));
    const fromLeft = this.rand() < 0.5;
    for (let i = 0; i < Math.min(size, burst.size[1]); i++) if (!this.spawnGuest(fromLeft)) break;
  }

  /** A sidewalk point a short walk from the restaurant, where guests appear/vanish. */
  private streetX(nearX: number, left: boolean): number {
    const d = GUEST_STREET_MIN + this.rand() * GUEST_STREET_SPREAD;
    return left ? nearX - d : nearX + d;
  }

  private spawnWalkers(dt: number): void {
    this.walkerTimer += dt;
    if (this.walkerTimer < 3.5) return;
    this.walkerTimer = 0;
    this.spawnWalker();
  }

  private spawnWalker(): void {
    let walkers = 0;
    for (const a of this.agents.values()) if (a.kind === "walker") walkers++;
    if (walkers >= 8) return;
    const fromLeft = this.rand() < 0.5;
    const y = this.rand() < 0.5 ? SIDEWALK_Y : 24.5;
    const id = this.nextId++;
    this.agents.set(id, {
      id,
      kind: "walker",
      look: Math.floor(this.rand() * 1000),
      x: fromLeft ? STREET_LEFT_X : STREET_RIGHT_X,
      y,
      path: [{ x: fromLeft ? STREET_RIGHT_X : STREET_LEFT_X, y }],
      speed: WALKER_SPEED * (0.8 + this.rand() * 0.4),
      moving: true,
      facing: fromLeft ? 1 : -1,
      age: 0,
    });
  }

  private syncStaff(): void {
    const chefs = [...this.agents.values()].filter((a) => a.kind === "chef");
    const want = Math.min(this.cfg.params.activeChefs, this.cfg.stoves.length);
    for (let i = chefs.length; i < want; i++) {
      const stove = this.cfg.stoves[i];
      if (!stove) break;
      const id = this.nextId++;
      this.agents.set(id, {
        id,
        kind: "chef",
        look: i,
        x: stove.x,
        y: stove.y + 0.95,
        path: [],
        speed: 1,
        moving: false,
        facing: 1,
        age: 1,
        stoveIndex: i,
      });
    }

    const waiters = [...this.agents.values()].filter((a) => a.kind === "waiter");
    for (let i = waiters.length; i < this.cfg.params.waiters; i++) {
      const spot = waiterIdleSpot(i);
      const id = this.nextId++;
      this.agents.set(id, {
        id,
        kind: "waiter",
        look: i,
        x: spot.x,
        y: spot.y,
        path: [],
        speed: WAITER_SPEED,
        moving: false,
        facing: 1,
        age: 1,
        waiterState: "idle",
        waiterIndex: i,
      });
    }
  }

  // ---------------------------------------------------------------- behaviour

  private step(a: Agent, dt: number): void {
    let budget = a.speed * dt;
    a.moving = a.path.length > 0;
    while (budget > 0 && a.path.length > 0) {
      const target = a.path[0];
      if (!target) break;
      const dx = target.x - a.x;
      const dy = target.y - a.y;
      const dist = Math.hypot(dx, dy);
      // Screen x ∝ (gx - gy): use it to pick facing.
      const screenDx = dx - dy;
      if (Math.abs(screenDx) > 0.01) a.facing = screenDx > 0 ? 1 : -1;
      // Screen y ∝ (gx + gy): moving up the screen walks away from the camera.
      const screenDy = dx + dy;
      if (Math.abs(screenDy) > 0.01) a.away = screenDy < 0;
      if (dist <= budget) {
        a.x = target.x;
        a.y = target.y;
        budget -= dist;
        a.path.shift();
      } else {
        a.x += (dx / dist) * budget;
        a.y += (dy / dist) * budget;
        budget = 0;
      }
    }
  }

  private updateGuest(a: Agent, dt: number, events: SimEvent[]): void {
    switch (a.guestState) {
      case "entering":
        if (a.path.length === 0 && a.dish) {
          const dish = this.orderable(a.dish);
          if (!dish) {
            this.leaveSoldOut(a, a.dish, events);
            break;
          }
          a.dish = dish;
          // Paket combo add-on (§8.4): paired drink ordered with 60% chance when available
          const paket = this.cfg.pakets?.find((pk) => pk.main === dish && this.cfg.dishes.includes(pk.drink));
          if (paket && this.rand() < MENU.paketAddonChance && (!this.cfg.takeStock || this.cfg.takeStock(paket.drink))) {
            a.paketDrink = paket.drink;
          } else {
            delete a.paketDrink;
          }
          a.guestState = "waiting";
          a.moving = false;
          a.waited = 0;
          const base = this.seatOf(a)?.vip ? GUESTS.vipPatienceSec : GUESTS.patienceSec;
          a.patience = base * (a.patienceMult ?? 1) * this.cfg.params.patienceMult * (1 + GUESTS.patienceSpread * (this.rand() * 2 - 1));
          this.orders.push({ orderId: this.nextId++, guestId: a.id, dish: a.dish });
          events.push({ type: "ordered", guestId: a.id, dish: a.dish });
        }
        break;
      case "waiting":
        a.waited = (a.waited ?? 0) + dt;
        if (a.waited > (a.patience ?? Infinity)) this.walkOut(a, events);
        break;
      case "queued":
        a.waited = (a.waited ?? 0) + dt;
        if (a.waited > (a.patience ?? Infinity)) {
          a.guestState = "leaving";
          a.walkedOut = true;
          a.path = [{ x: this.streetX(a.x, this.rand() < 0.5), y: SIDEWALK_Y }];
          events.push({ type: "turned-away", x: a.x, y: a.y });
        }
        break;
      case "eating":
        a.timer = (a.timer ?? 0) - dt;
        if (a.timer <= 0) {
          const seat = this.seatOf(a);
          const basePrice = a.dish ? (this.cfg.dishPrices[a.dish] ?? 0) * localPriceMult(this.cfg.branch, a.dish) : 0;
          const drinkPrice = a.paketDrink ? (this.cfg.dishPrices[a.paketDrink] ?? 0) * localPriceMult(this.cfg.branch, a.paketDrink) : 0;
          const price = a.paketDrink ? (basePrice + drinkPrice) * (1 - MENU.paketDiscount) : basePrice;
          if (price > 0) {
            const amount = guestBill(price, this.cfg.params, seat?.vip ?? false);
            const stars = a.dish ? (this.cfg.dishStars?.[a.dish] ?? 0) : 0;
            const favBonus = a.dish && a.paketDrink && isFavoritePaket(a.dish, a.paketDrink) ? MENU.paketSatisfaction : 0;
            const mood = (a.dish ? (this.cfg.dishPriceMood?.[a.dish] ?? 0) : 0) + this.cfg.params.satisfactionBonus + favBonus;
            const waitSec = a.waited ?? 0;
            const satisfaction = guestSatisfaction(waitSec, a.patience ?? GUESTS.patienceSec, stars, mood);
            const review = reviewStars(satisfaction);
            events.push({
              type: "paid",
              amount,
              x: a.x,
              y: a.y,
              vip: seat?.vip ?? false,
              review,
              satisfaction,
              waitSec,
              ...(a.dish ? { dish: a.dish } : {}),
              ...(a.paketDrink ? { addonDrink: a.paketDrink } : {}),
            });
          }
          if (a.seatId) this.occupied.delete(a.seatId);
          a.guestState = "leaving";
          const exit = seat ? entryPath(seat, this.streetX(seat.pos.x, this.rand() < 0.5)).reverse() : [];
          a.path = exit.slice(1);
        }
        break;
      case "leaving":
        if (a.path.length === 0) this.agents.delete(a.id);
        break;
      default:
        break;
    }
  }

  /**
   * The guest gives up (§5.5 abandonment cleanup, JUR-018): their queued or ready order is
   * dropped, their seat freed, and they walk out. A dish still on the stove is wasted when done.
   */
  /** The guest's dish if stock allows, else the most popular other dish still in stock (§9: guests pick another dish or leave). */
  private orderable(wanted: DishId): DishId | undefined {
    const take = this.cfg.takeStock;
    if (!take || take(wanted)) return wanted;
    const weight = (d: DishId): number => this.cfg.params.dishWeights[d] ?? dishWeight(this.cfg.branch, d);
    const others = this.cfg.dishes.filter((d) => d !== wanted).sort((x, y) => weight(y) - weight(x));
    return others.find((d) => take(d));
  }

  private leaveSoldOut(a: Agent, dish: DishId, events: SimEvent[]): void {
    const seat = this.seatOf(a);
    if (a.seatId) this.occupied.delete(a.seatId);
    a.guestState = "leaving";
    a.walkedOut = true;
    const exit = seat ? entryPath(seat, this.streetX(seat.pos.x, this.rand() < 0.5)).reverse() : [];
    a.path = exit.slice(1);
    events.push({ type: "sold-out", x: a.x, y: a.y, dish });
  }

  private walkOut(a: Agent, events: SimEvent[]): void {
    this.orders = this.orders.filter((o) => o.guestId !== a.id);
    this.ready = this.ready.filter((o) => o.guestId !== a.id);
    const seat = this.seatOf(a);
    if (a.seatId) this.occupied.delete(a.seatId);
    a.guestState = "leaving";
    a.walkedOut = true;
    const exit = seat ? entryPath(seat, this.streetX(seat.pos.x, this.rand() < 0.5)).reverse() : [];
    a.path = exit.slice(1);
    events.push({ type: "walkout", x: a.x, y: a.y, vip: seat?.vip ?? false });
  }

  private updateChef(a: Agent, dt: number): void {
    if (a.cooking) {
      a.cooking.left -= dt * this.cfg.params.cookSpeed;
      if (a.cooking.left <= 0) {
        // food for a guest who already left is thrown away, never served to anyone
        if (this.agents.get(a.cooking.order.guestId)?.guestState === "waiting") this.ready.push(a.cooking.order);
        a.cooking = undefined;
      }
      return;
    }
    const order = this.orders.shift();
    if (!order) return;
    const total = DISH_BY_ID[order.dish].cookSec;
    a.cooking = { order, left: total, total };
  }

  private updateWaiter(a: Agent): void {
    if (a.path.length > 0) return;
    a.speed = WAITER_SPEED * this.cfg.params.staffSpeed;
    switch (a.waiterState) {
      case "idle": {
        const order = this.ready.shift();
        if (!order) return;
        a.targetGuest = order.guestId;
        a.pickup = order.dish;
        a.waiterState = "fetching";
        a.path = [PASS_POINT];
        return;
      }
      case "fetching": {
        a.carrying = a.pickup;
        a.pickup = undefined;
        const guest = a.targetGuest !== undefined ? this.agents.get(a.targetGuest) : undefined;
        const seat = guest ? this.seatOf(guest) : undefined;
        if (!guest || !seat || guest.guestState !== "waiting") {
          this.sendHome(a);
          return;
        }
        a.waiterState = "delivering";
        a.path = servePath(seat).slice(1);
        return;
      }
      case "delivering": {
        const guest = a.targetGuest !== undefined ? this.agents.get(a.targetGuest) : undefined;
        if (guest && guest.guestState === "waiting") {
          guest.guestState = "eating";
          guest.timer = EAT_SEC;
        }
        const seat = guest ? this.seatOf(guest) : undefined;
        a.carrying = undefined;
        a.waiterState = "returning";
        const back = seat ? servePath(seat).reverse().slice(1) : [PASS_POINT];
        a.path = [...back, waiterIdleSpot(a.waiterIndex ?? 0)];
        return;
      }
      case "returning":
        a.waiterState = "idle";
        a.targetGuest = undefined;
        return;
      default:
        return;
    }
  }

  private sendHome(a: Agent): void {
    a.carrying = undefined;
    a.targetGuest = undefined;
    a.waiterState = "returning";
    a.path = [waiterIdleSpot(a.waiterIndex ?? 0)];
  }

  private seatOf(a: Agent): Seat | undefined {
    return this.cfg.seats.find((s) => s.id === a.seatId);
  }
}
