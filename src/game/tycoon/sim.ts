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
import { EAT_SEC, guestBill, type BranchParams } from "./economy";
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

export type GuestState = "entering" | "waiting" | "eating" | "leaving";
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
  | { readonly type: "paid"; readonly amount: number; readonly x: number; readonly y: number; readonly vip?: boolean }
  | { readonly type: "ordered"; readonly guestId: number; readonly dish: DishId }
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
}

export interface Order {
  readonly orderId: number;
  readonly guestId: number;
  readonly dish: DishId;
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

  queuedOrders(): number {
    return this.orders.length;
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
    const interval = 60 / (p.arrivalsPerMin * (this.rushState?.mult ?? 1));
    if (this.arrivalTimer < interval) return;
    this.arrivalTimer -= interval;
    if (!this.spawnGuest()) this.spawnWalker();
  }

  /** Spawn one guest heading for a free seat. Returns false when there is no seat or menu. */
  private spawnGuest(fromLeft: boolean = this.rand() < 0.5): boolean {
    const seat = this.pickSeat();
    if (!seat || this.cfg.dishes.length === 0) return false;
    const startX = this.streetX(seat.pos.x, fromLeft);
    const path = entryPath(seat, startX);
    const dish = this.pickDish();
    if (!dish) return false;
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
      dish,
    });
    return true;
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

  /** Weighted dish choice: the local specialty counts double. */
  private pickDish(): DishId | undefined {
    const dishes = this.cfg.dishes;
    let total = 0;
    for (const d of dishes) total += dishWeight(this.cfg.branch, d);
    let r = this.rand() * total;
    for (const d of dishes) {
      r -= dishWeight(this.cfg.branch, d);
      if (r < 0) return d;
    }
    return dishes[dishes.length - 1];
  }

  // ------------------------------------------------------------- rush events

  private updateRush(dt: number, events: SimEvent[]): void {
    const traits = this.cfg.branch ? LOCAL[this.cfg.branch] : undefined;
    const open = this.cfg.params.open && this.cfg.params.arrivalsPerMin > 0;
    const active = this.rushState;
    if (active && (!open || !traits)) {
      this.endRush(events);
      this.rushIn = undefined;
      return;
    }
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

  private endRush(events: SimEvent[]): void {
    if (this.rushState) events.push({ type: "rush-end", id: this.rushState.id });
    this.rushState = undefined;
    this.rushDef = undefined;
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
          a.guestState = "waiting";
          a.moving = false;
          this.orders.push({ orderId: this.nextId++, guestId: a.id, dish: a.dish });
          events.push({ type: "ordered", guestId: a.id, dish: a.dish });
        }
        break;
      case "eating":
        a.timer = (a.timer ?? 0) - dt;
        if (a.timer <= 0) {
          const seat = this.seatOf(a);
          const price = a.dish ? (this.cfg.dishPrices[a.dish] ?? 0) * localPriceMult(this.cfg.branch, a.dish) : 0;
          if (price > 0) {
            const amount = guestBill(price, this.cfg.params, seat?.vip ?? false);
            events.push({ type: "paid", amount, x: a.x, y: a.y, vip: seat?.vip ?? false });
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

  private updateChef(a: Agent, dt: number): void {
    if (a.cooking) {
      a.cooking.left -= dt * this.cfg.params.cookSpeed;
      if (a.cooking.left <= 0) {
        this.ready.push(a.cooking.order);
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
        if (!guest || !seat) {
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
