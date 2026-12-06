/**
 * Ambient life for a location: townsfolk walking the sidewalks and gang lanes,
 * people wandering parks, beaches and fields or chatting at street stalls,
 * animals pottering about, clouds drifting with shadows on the ground, birds
 * flying over, smoke rising from food carts and boats bobbing on the water.
 *
 * Purely visual — none of this affects the economy simulation.
 */

import type Phaser from "phaser";
import type { LifeSpec, LifeSpot, Mover } from "../render/city";
import { WORLD_M as WORLD } from "../render/city";
import { depthAt, toScreen } from "../render/iso";
import { personFrame, personKey, walkFrame, type PersonFrame } from "../render/people";
import { ensureTexture, placeAsset } from "../render/registry";

interface Pt {
  x: number;
  y: number;
}

interface Npc {
  img: Phaser.GameObjects.Image;
  kind: "person" | "animal";
  base: string;
  look: number;
  who: "guest" | "farmer";
  x: number;
  y: number;
  target: Pt | null;
  path: Pt[] | null;
  pathIdx: number;
  pathDir: 1 | -1;
  speed: number;
  wait: number;
  spot: { x: number; y: number; r: number } | null;
  sitting: boolean;
  phase: number;
  /** Stands snapping photos: a flash now and then. */
  photo?: boolean;
  /** Walking up the screen, away from the camera (shown from behind). */
  away?: boolean;
}

/** One traveller on a Mover route. */
interface Rider {
  img: Phaser.GameObjects.Image;
  spec: Mover;
  key: string;
  look: number;
  /** Distance along the route, metres. */
  s: number;
  dir: 1 | -1;
  phase: number;
  /** On screen last frame (vehicles sound once as they come into view). */
  seen: boolean;
  /** Screen x last frame. */
  sx: number;
}

/** Something in the street life that makes a sound, at a screen point. */
export type LifeSound =
  | { readonly type: "vehicle"; readonly key: string; readonly x: number; readonly y: number; readonly dx: number }
  | { readonly type: "animal"; readonly kind: string; readonly x: number; readonly y: number }
  | { readonly type: "flock"; readonly x: number; readonly y: number }
  | { readonly type: "photo"; readonly x: number; readonly y: number };

interface Drop {
  obj: Phaser.GameObjects.Arc;
  x: number;
  y: number;
  vx: number;
  vy: number;
  floor: number;
  /** Gravity, px/s². */
  g: number;
}

/** Route geometry, cached once per mover spec. */
interface Route {
  pts: Pt[];
  cum: number[];
  total: number;
}

/** Townsfolk on the pavements; the world is a few hundred metres across. */
const WALKERS = 90;

export class AmbientLife {
  private readonly npcs: Npc[] = [];
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly clouds: { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse; speed: number }[] = [];
  private birds: { imgs: Phaser.GameObjects.Image[]; x: number; y: number; vx: number; t: number }[] = [];
  private birdTimer = 4;
  private smokeTimer = 0;
  private fxTimer = 0;
  private sparkleTimer = 0;
  private readonly riders: Rider[] = [];
  private readonly routes = new Map<Mover, Route>();
  private drops: Drop[] = [];
  private readonly rand = Math.random;
  private animalTimer = 3;
  /** Listener for street-life sounds (set by the scene). */
  onSound: ((e: LifeSound) => void) | null = null;
  /** Fountains on screen as of the last update. */
  fountainsInView = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly spec: LifeSpec,
  ) {
    for (let i = 0; i < Math.min(WALKERS, spec.paths.length * 6); i++) this.spawnWalker();
    for (const s of spec.spots) for (let i = 0; i < s.count; i++) this.spawnAtSpot(s);
    for (const a of spec.animals) {
      for (let i = 0; i < a.count; i++) {
        const p = this.inSpot(a);
        this.npcs.push(this.make("animal", a.kind, 0, "guest", p, { spot: a, speed: a.kind === "kucing" ? 1.1 : 0.7 }));
      }
    }
    this.spawnClouds();
    for (const m of spec.movers) this.spawnMover(m);
    for (const gl of spec.fx.glows) {
      const p = toScreen(gl.x, gl.y, gl.z);
      for (const [k, a] of [[1, 0.3], [0.5, 0.55]] as const) {
        const c = this.scene.add.circle(p.x, p.y, gl.size * k, gl.color, a).setDepth(8_900_000).setBlendMode(1);
        this.objs.push(c);
        this.scene.tweens.add({ targets: c, scale: 1.18, alpha: a * 0.55, duration: 900 + this.rand() * 500, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      }
    }
    for (const img of spec.bob) {
      this.scene.tweens.add({ targets: img, y: img.y - 2.5, duration: 1400 + this.rand() * 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut", delay: this.rand() * 1000 });
    }
  }

  destroy(): void {
    for (const n of this.npcs) n.img.destroy();
    for (const c of this.clouds) {
      c.img.destroy();
      c.shadow.destroy();
    }
    for (const b of this.birds) for (const i of b.imgs) i.destroy();
    for (const o of this.objs) o.destroy();
    for (const r of this.riders) r.img.destroy();
    for (const d of this.drops) d.obj.destroy();
    this.riders.length = 0;
    this.drops = [];
    this.npcs.length = 0;
    this.birds = [];
  }

  // -------------------------------------------------------------- spawning

  private make(kind: "person" | "animal", base: string, look: number, who: "guest" | "farmer", p: Pt, o: Partial<Npc> = {}): Npc {
    const img = placeAsset(this.scene, kind === "person" ? personKey(who, look, personFrame("idle", false)) : `${base}_0`, 0, 0);
    return {
      img,
      kind,
      base,
      look,
      who,
      x: p.x,
      y: p.y,
      target: null,
      path: null,
      pathIdx: 0,
      pathDir: 1,
      speed: 1.2,
      wait: this.rand() * 3,
      spot: null,
      sitting: false,
      phase: this.rand() * 1000,
      ...o,
    };
  }

  private spawnWalker(): void {
    const total = this.spec.paths.reduce((a, p) => a + p.weight, 0);
    let r = this.rand() * total;
    const path = this.spec.paths.find((p) => (r -= p.weight) <= 0) ?? this.spec.paths[0];
    if (!path || path.pts.length < 2) return;
    const idx = Math.floor(this.rand() * (path.pts.length - 1));
    const a = path.pts[idx] as Pt;
    const b = path.pts[idx + 1] as Pt;
    const t = this.rand();
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const dir: 1 | -1 = this.rand() < 0.5 ? 1 : -1;
    this.npcs.push(
      this.make("person", "", Math.floor(this.rand() * 1000), "guest", p, {
        path: path.pts.slice(),
        pathIdx: dir === 1 ? idx + 1 : idx,
        pathDir: dir,
        speed: 1.3 + this.rand() * 0.6,
        wait: 0,
      }),
    );
  }

  private inSpot(s: { x: number; y: number; r: number }): Pt {
    const a = this.rand() * Math.PI * 2;
    const d = Math.sqrt(this.rand()) * s.r;
    return { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d };
  }

  private spawnAtSpot(s: LifeSpot): void {
    const n = this.make("person", "", Math.floor(this.rand() * 1000), s.who, this.inSpot(s), {
      spot: s,
      speed: s.mode === "wander" ? 0.8 + this.rand() * 0.4 : 0,
      sitting: s.mode === "sit",
      photo: s.mode === "photo",
    });
    this.npcs.push(n);
  }

  private route(m: Mover): Route {
    let r = this.routes.get(m);
    if (!r) {
      const cum = [0];
      for (let i = 1; i < m.pts.length; i++) {
        const a = m.pts[i - 1] as Pt;
        const b = m.pts[i] as Pt;
        cum.push((cum[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.y - a.y));
      }
      r = { pts: m.pts, cum, total: cum[cum.length - 1] ?? 0 };
      this.routes.set(m, r);
    }
    return r;
  }

  private spawnMover(m: Mover): void {
    const r = this.route(m);
    if (r.total <= 0) return;
    for (let i = 0; i < m.count; i++) {
      const key = m.keys[(i + Math.floor(this.rand() * m.keys.length)) % m.keys.length] ?? "";
      const look = Math.floor(this.rand() * 1000);
      const first = m.kind === "vehicle" ? `${key}_x` : m.kind === "person" ? personKey("guest", look, personFrame("idle", false)) : key;
      const img = placeAsset(this.scene, first, 0, 0);
      this.riders.push({
        img,
        spec: m,
        key,
        look,
        s: ((i + this.rand() * 0.4) / m.count) * r.total,
        dir: m.loop || this.rand() < 0.5 ? 1 : -1,
        phase: this.rand() * 1000,
        seen: true,
        sx: 0,
      });
    }
  }

  private stepRider(rd: Rider, dt: number, now: number, cam: Phaser.Geom.Rectangle): void {
    const m = rd.spec;
    const r = this.route(m);
    rd.s += rd.dir * m.speed * dt;
    if (m.loop) rd.s = ((rd.s % r.total) + r.total) % r.total;
    else if (rd.s > r.total || rd.s < 0) {
      rd.dir = rd.dir === 1 ? -1 : 1;
      rd.s = Math.max(0, Math.min(r.total, rd.s));
    }
    let i = 1;
    while (i < r.cum.length - 1 && (r.cum[i] ?? 0) < rd.s) i++;
    const a = r.pts[i - 1] as Pt;
    const b = r.pts[i] as Pt;
    const c0 = r.cum[i - 1] ?? 0;
    const len = (r.cum[i] ?? 0) - c0 || 1;
    const t = (rd.s - c0) / len;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const p = toScreen(x, y);
    const sag = m.sag ? Math.sin(t * Math.PI) * m.sag : 0;
    const lift = m.z ?? 0;
    const visible = cam.contains(p.x, p.y - lift) || cam.contains(p.x, p.y - lift - 300);
    rd.img.setVisible(visible);
    if (m.kind === "vehicle" && visible && !rd.seen) this.onSound?.({ type: "vehicle", key: rd.key, x: p.x, y: p.y - lift, dx: p.x - rd.sx });
    rd.seen = visible;
    rd.sx = p.x;
    if (!visible) return;
    const dx = (b.x - a.x) * rd.dir;
    const dy = (b.y - a.y) * rd.dir;
    if (m.kind === "vehicle") {
      const axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      const neg = (axis === "x" ? dx : dy) < 0;
      const key = `${rd.key}_${axis}${neg ? "_r" : ""}`;
      if (rd.img.texture.key !== key) {
        ensureTexture(this.scene, key);
        rd.img.setTexture(key);
      }
    } else {
      if (m.kind === "person") {
        // screen y grows with gx + gy: heading up the screen means walking away
        const key = personKey("guest", rd.look, walkFrame(Math.floor((now + rd.phase) / 120), dx + dy < 0));
        if (rd.img.texture.key !== key) rd.img.setTexture(key);
      }
      const sdx = dx - dy;
      if (Math.abs(sdx) > 0.001) rd.img.setFlipX(sdx < 0);
    }
    const bounce = m.kind === "person" ? -Math.abs(Math.sin((now + rd.phase) / 95)) * 2 : m.sway ? -Math.abs(Math.sin((now + rd.phase) / 260)) * 4 : 0;
    rd.img.setPosition(p.x, p.y + sag + bounce - lift);
    if (m.sway) rd.img.setRotation(Math.sin((now + rd.phase) / 260) * 0.08);
    rd.img.setDepth(depthAt(x, y, m.bias ?? 3));
  }

  private stepFx(dt: number, cam: Phaser.Geom.Rectangle): void {
    const fx = this.spec.fx;
    // fountain spray: droplets thrown up and out, falling back into the basin
    this.fxTimer -= dt;
    if (this.fxTimer <= 0) {
      this.fxTimer = 0.05;
      let inView = 0;
      for (const f of fx.fountains) {
        const g = toScreen(f.x, f.y);
        if (!cam.contains(g.x, g.y - f.z)) continue;
        inView += 1;
        if (this.drops.length > 260) continue;
        for (let k = 0; k < 4; k++) {
          const a = this.rand() * Math.PI * 2;
          const out = f.r * (5 + this.rand() * 9);
          const obj = this.scene.add
            .circle(g.x, g.y - f.z, f.r * (0.7 + this.rand() * 0.8), this.rand() < 0.3 ? 0xffffff : 0xbfeaff, 0.85)
            .setDepth(depthAt(f.x + f.r * 2, f.y + f.r * 2, 40));
          this.drops.push({ obj, x: g.x, y: g.y - f.z, vx: Math.cos(a) * out, vy: -f.r * (55 + this.rand() * 30), floor: g.y + Math.sin(a) * f.r * 7 - f.r, g: f.r * 95 });
        }
      }
      this.fountainsInView = inView;
    }
    this.drops = this.drops.filter((d) => {
      d.vy += d.g * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.obj.setPosition(d.x, d.y);
      if (d.y >= d.floor && d.vy > 0) {
        d.obj.destroy();
        return false;
      }
      return true;
    });
    // glints on open water
    this.sparkleTimer -= dt;
    if (this.sparkleTimer <= 0 && fx.sparkles.length > 0) {
      this.sparkleTimer = 0.07;
      const r = fx.sparkles[Math.floor(this.rand() * fx.sparkles.length)];
      if (r) {
        const x = r.x0 + this.rand() * (r.x1 - r.x0);
        const y = r.y0 + this.rand() * (r.y1 - r.y0);
        const p = toScreen(x, y);
        if (cam.contains(p.x, p.y)) {
          const w = 14 + this.rand() * 18;
          const h1 = this.scene.add.rectangle(p.x, p.y, w * 2.4, 3, 0xffffff, 1).setDepth(depthAt(x, y, -5)).setAlpha(0);
          const v1 = this.scene.add.rectangle(p.x, p.y, 3, w, 0xffffff, 1).setDepth(depthAt(x, y, -5)).setAlpha(0);
          this.scene.tweens.add({
            targets: [h1, v1],
            alpha: 0.9,
            duration: 350,
            yoyo: true,
            ease: "Sine.easeInOut",
            onComplete: () => {
              h1.destroy();
              v1.destroy();
            },
          });
        }
      }
    }
  }

  private spawnClouds(): void {
    const keys = ["awan_a", "awan_b", "awan_c"];
    const tl = toScreen(WORLD.x0, WORLD.y1);
    const br = toScreen(WORLD.x1, WORLD.y0);
    const top = toScreen(WORLD.x0, WORLD.y0);
    const bottom = toScreen(WORLD.x1, WORLD.y1);
    // A few light, translucent clouds high above, so they never hide the restaurant.
    for (let i = 0; i < 10; i++) {
      const x = tl.x + this.rand() * (br.x - tl.x);
      const y = top.y + this.rand() * (bottom.y - top.y);
      const img = placeAsset(this.scene, keys[i % keys.length] ?? "awan_a", x, y - 2400).setDepth(9_000_000).setAlpha(0.62);
      img.setScale(img.scaleX * (1 + this.rand() * 0.4));
      const shadow = this.scene.add.ellipse(x, y, 900 + this.rand() * 400, 320 + this.rand() * 140, 0x1a3a1a, 0.05).setDepth(-700_000).setScale(0.6);
      this.clouds.push({ img, shadow, speed: 30 + this.rand() * 30 });
    }
  }

  private spawnBirds(): void {
    const cam = this.scene.cameras.main.worldView;
    const fromLeft = this.rand() < 0.5;
    const key = this.spec.birds;
    const n = 3 + Math.floor(this.rand() * 4);
    const imgs: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < n; i++) {
      const img = placeAsset(this.scene, `${key}_0`, 0, 0).setDepth(9_100_000);
      if (!fromLeft) img.setFlipX(true);
      imgs.push(img);
    }
    this.birds.push({
      imgs,
      x: fromLeft ? cam.x - 80 : cam.right + 80,
      y: cam.y + cam.height * (0.08 + this.rand() * 0.22),
      vx: (fromLeft ? 1 : -1) * (110 + this.rand() * 50),
      t: 0,
    });
    this.onSound?.({ type: "flock", x: fromLeft ? cam.x : cam.right, y: cam.centerY });
  }

  // ---------------------------------------------------------------- update

  update(dt: number, now: number): void {
    for (const n of this.npcs) this.step(n, dt, now);
    const view = this.scene.cameras.main.worldView;
    for (const r of this.riders) this.stepRider(r, dt, now, view);
    this.stepFx(dt, view);
    this.stepAnimalCalls(dt, view);

    // clouds drift, shadows follow on the ground
    const left = toScreen(WORLD.x0, WORLD.y1).x - 300;
    const right = toScreen(WORLD.x1, WORLD.y0).x + 300;
    // clouds are solid and fluffy from far out, but thin to a veil up close so they never hide the street
    const z = this.scene.cameras.main.zoom;
    const cloudAlpha = Math.max(0.12, Math.min(0.85, 0.85 - ((z - 0.06) / 0.1) * 0.73));
    for (const c of this.clouds) {
      c.img.setAlpha(cloudAlpha);
      c.shadow.setAlpha(cloudAlpha * 0.6);
      c.img.x += c.speed * dt;
      c.shadow.x += c.speed * dt;
      if (c.img.x > right) {
        c.img.x = left;
        c.shadow.x = left;
      }
    }

    // flocks of birds
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 9 + this.rand() * 10;
      this.spawnBirds();
    }
    const cam = this.scene.cameras.main.worldView;
    this.birds = this.birds.filter((b) => {
      b.t += dt;
      b.x += b.vx * dt;
      b.imgs.forEach((img, i) => {
        const row = Math.ceil(i / 2) * (i % 2 === 0 ? 1 : -1);
        img.setPosition(b.x - Math.sign(b.vx) * Math.abs(row) * 26, b.y + row * 16 + Math.sin(b.t * 3 + i) * 4);
        img.setTexture(`${this.spec.birds}_${Math.floor(now / 160 + i) % 2}`);
      });
      const gone = b.vx > 0 ? b.x > cam.right + 200 : b.x < cam.x - 200;
      if (gone) for (const img of b.imgs) img.destroy();
      return !gone;
    });

    // smoke from food carts that are on screen
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.5;
      for (const s of this.spec.smoke) {
        const p = toScreen(s.x, s.y);
        if (!cam.contains(p.x, p.y - 40)) continue;
        const puff = this.scene.add.circle(p.x + (this.rand() - 0.5) * 8, p.y - 70, 4, 0xffffff, 0.55).setDepth(depthAt(s.x, s.y, 5));
        this.scene.tweens.add({ targets: puff, y: puff.y - 40, scale: 2.4, alpha: 0, duration: 2200, ease: "Sine.easeOut", onComplete: () => puff.destroy() });
      }
    }
  }

  /** Now and then an animal on screen calls out (a cat meows, a hen clucks). */
  private stepAnimalCalls(dt: number, cam: Phaser.Geom.Rectangle): void {
    this.animalTimer -= dt;
    if (this.animalTimer > 0 || !this.onSound) return;
    this.animalTimer = 4 + this.rand() * 6;
    const seen = this.npcs.filter((n) => n.kind === "animal" && cam.contains(n.img.x, n.img.y));
    const n = seen[Math.floor(this.rand() * seen.length)];
    if (n) this.onSound({ type: "animal", kind: n.base, x: n.img.x, y: n.img.y });
  }

  private step(n: Npc, dt: number, now: number): void {
    let moving = false;
    if (n.path) {
      const target = n.path[n.pathIdx];
      if (!target) {
        n.pathDir = n.pathDir === 1 ? -1 : 1;
        n.pathIdx = Math.max(0, Math.min(n.path.length - 1, n.pathIdx + n.pathDir));
      } else if (this.moveToward(n, target, dt)) {
        n.pathIdx += n.pathDir;
        if (n.pathIdx < 0 || n.pathIdx >= n.path.length) {
          n.pathDir = n.pathDir === 1 ? -1 : 1;
          n.pathIdx += n.pathDir * 2;
        }
      } else moving = true;
    } else if (n.spot && n.speed > 0) {
      if (n.wait > 0) n.wait -= dt;
      else if (!n.target) n.target = this.inSpot(n.spot);
      else if (this.moveToward(n, n.target, dt)) {
        n.target = null;
        n.wait = 1 + this.rand() * (n.kind === "animal" ? 2 : 4);
      } else moving = true;
    } else if (n.wait <= 0) {
      // standing still: look around now and then; photographers snap a picture
      if (n.photo && this.rand() < 0.7) this.flash(n);
      else n.img.setFlipX(!n.img.flipX);
      n.wait = n.photo ? 1.5 + this.rand() * 4 : 2 + this.rand() * 5;
    } else n.wait -= dt;

    // standing still keeps the way they were walking (back turned if heading away)
    const frame: PersonFrame = n.sitting ? personFrame("sit", false) : moving ? walkFrame(Math.floor((now + n.phase) / 170), n.away === true) : personFrame("idle", n.away === true);
    // animals: 0/1 side view, 2/3 rear view walking away; both mirrored for the other two directions
    const key = n.kind === "person" ? personKey(n.who, n.look, frame) : `${n.base}_${(n.away ? 2 : 0) + (moving ? Math.floor((now + n.phase) / 140) % 2 : 0)}`;
    if (n.img.texture.key !== key) n.img.setTexture(key);
    const s = toScreen(n.x, n.y);
    const bob = moving && n.kind === "person" ? -Math.abs(Math.sin((now + n.phase) / 110)) * 1.4 : 0;
    n.img.setPosition(s.x, s.y + bob - (n.sitting ? 4 : 0));
    n.img.setDepth(depthAt(n.x, n.y, 2));
  }

  /** A camera flash at a photographer's raised hands. */
  private flash(n: Npc): void {
    const cam = this.scene.cameras.main.worldView;
    const x = n.img.x + (n.img.flipX ? -6 : 6);
    const y = n.img.y - 30;
    if (!cam.contains(x, y)) return;
    this.onSound?.({ type: "photo", x, y });
    const d = n.img.depth + 1;
    const parts = [
      this.scene.add.circle(x, y, 5, 0xffffff, 0.95).setDepth(d).setBlendMode(1),
      this.scene.add.rectangle(x, y, 22, 2, 0xffffff, 0.9).setDepth(d),
      this.scene.add.rectangle(x, y, 2, 16, 0xffffff, 0.9).setDepth(d),
    ];
    this.scene.tweens.add({ targets: parts, alpha: 0, scale: 1.8, duration: 260, ease: "Quad.easeOut", onComplete: () => parts.forEach((o) => o.destroy()) });
  }

  /** Move toward a point; returns true on arrival. Sets facing from screen motion. */
  private moveToward(n: Npc, t: Pt, dt: number): boolean {
    const dx = t.x - n.x;
    const dy = t.y - n.y;
    const d = Math.hypot(dx, dy);
    const stepLen = n.speed * dt;
    const sdx = dx - dy;
    if (Math.abs(sdx) > 0.01) n.img.setFlipX(sdx < 0);
    const sdy = dx + dy;
    if (Math.abs(sdy) > 0.01) n.away = sdy < 0;
    if (d <= stepLen || d < 0.01) {
      n.x = t.x;
      n.y = t.y;
      return true;
    }
    n.x += (dx / d) * stepLen;
    n.y += (dy / d) * stepLen;
    return false;
  }
}
