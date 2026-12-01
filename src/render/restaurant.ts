/**
 * Draws one branch's plot: owned/for-sale lots, cutaway rooms (floor, walls,
 * furniture) and construction sites for rooms not built yet.
 *
 * Everything is rebuilt whenever the branch's facilities or land change.
 */

import type Phaser from "phaser";
import { BRANCH_BY_ID, CITY_BY_ID, FACILITY_BY_ID, LOTS, type BranchId, type LotNumber } from "@game/tycoon/data";
import { S, fmt } from "@i18n/tycoon";
import { level, lotCost, type BranchState } from "@game/tycoon/economy";
import { formatMoney } from "@game/tycoon/format";
import {
  DINING_DOOR_X,
  LOT_RECTS,
  PARKING_SLOTS,
  ROOMS,
  VIP_DOOR_X,
  roomExists,
  stovesFor,
  tablesFor,
  type FloorStyle,
  type Pt,
  type Rect,
  type RoomDef,
} from "@game/tycoon/layout";
import {
  DECOR_BY_ID,
  finishFor,
  floorFor,
  furnitureFor,
  wallFor,
  type DesignRoom,
  type FloorStyleDef,
  type WallStyleDef,
} from "@game/tycoon/designCatalog";
import { vehicleKey } from "./vehicles";
import { placeAsset } from "./registry";
import { Pen, depthAt, shade, toScreen } from "./iso";

const DESIGN_ROOMS: ReadonlySet<string> = new Set<DesignRoom>(["kitchen", "dining", "vip", "terrace"]);

/** Small deterministic hash for pattern details (speckles, tufts) that must not flicker between redraws. */
function hash(x: number, y: number, k: number): number {
  const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

const BACK_WALL_H = 36;
const FRONT_WALL_H = 9;
const WALL_T = 0.14;

const FLOORS: Record<FloorStyle, readonly [number, number]> = {
  kitchen: [0xe3e8ec, 0xc9d1d8],
  checker: [0xf6f0e3, 0xcdb791],
  bath: [0xdff3f8, 0xb9e0ea],
  concrete: [0xc7ccd1, 0xbcc2c8],
  carpet: [0xb23a48, 0xa3323f],
  asphalt: [0x6b717b, 0x6b717b],
  deck: [0xc98b4e, 0xb87a40],
  wood: [0xdcae78, 0xd09f69],
  darkwood: [0x9a6a48, 0x8d5f3f],
  garden: [0x8fdc58, 0x84d150],
};

/** Widest a label may be on the sale/site sign board (inner width 148 px, a margin each side). */
const SIGN_TEXT_W = 134;

const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
  fontSize: "15px",
  fontStyle: "bold",
  color: "#2d2a3e",
  align: "center",
};

export class RestaurantView {
  private objs: Phaser.GameObjects.GameObject[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  destroy(): void {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  /** Draw the plot. `owned` false means the player is only visiting: show a vacant site. */
  /** `signName` is the player's warung name, shown on the roadside sign. */
  draw(b: BranchState, branchId: BranchId, owned = true, signName = "Juragan"): void {
    this.destroy();
    if (!owned) {
      this.drawVacant(branchId);
      return;
    }
    const ground = this.graphics(-900_000);
    const gpen = new Pen(ground);

    for (const lot of LOTS) {
      const r = LOT_RECTS[lot.number];
      if (b.lots >= lot.number) {
        gpen.quad(r.x0, r.y0, r.x1, r.y1, 0x93dd5c);
      } else {
        this.drawForSale(gpen, lot.number, r, b, branchId);
      }
    }

    // walkways from the sidewalk to the doors
    this.paving(gpen, DINING_DOOR_X - 1, 13, DINING_DOOR_X + 1, 20);
    if (b.lots >= 2) this.paving(gpen, VIP_DOOR_X - 1, 13, VIP_DOOR_X + 1, 20);
    this.paving(gpen, 12.2, 13.2, 13.8, 20);
    this.paving(gpen, 1, 13.2, 25, 14);

    for (const room of ROOMS) {
      if (b.lots < room.lot) continue;
      if (roomExists(b, room)) this.drawRoom(room, b);
      else this.drawSite(room);
    }
    this.placedDecor(b);

    // restaurant sign by the road
    const SX = 3.2;
    const SY = 19.4;
    const s = gpen.p(SX, SY);
    this.add(placeAsset(this.scene, "sign_pylon", s.x, s.y).setDepth(depthAt(SX, SY)));
    // both lines sit inside the inner neon frame (116 px wide, y −138…−80) and shrink to fit it
    this.fit(this.label(s.x, s.y - 118, signName, 17, "#ffe9f3", depthAt(SX, SY, 1), '"Fraunces", Georgia, serif'), 100);
    const loc = BRANCH_BY_ID[branchId];
    this.fit(this.label(s.x, s.y - 95, `${loc.name} · ${CITY_BY_ID[loc.city].name}`.toUpperCase(), 10, "#6fe3ff", depthAt(SX, SY, 1)), 100);
  }

  /**
   * A location without your branch: one big grassy site with a dashed fence,
   * a few wild trees and a sign with the price to open a branch here.
   */
  private drawVacant(branchId: BranchId): void {
    const ground = this.graphics(-900_000);
    const pen = new Pen(ground);
    pen.quad(0, 0, 36, 20, 0x86cf55);
    for (const [x, y, rx, ry, c] of [[8, 6, 6, 3, 0x93dd5c], [24, 12, 8, 4, 0x7cc84c], [30, 4, 5, 2.5, 0x93dd5c], [12, 15, 7, 3, 0x7cc84c]] as const) {
      pen.ellipse(x, y, rx * 64, ry * 32, c, 0.55);
    }
    const dash = (ax: number, ay: number, bx: number, by: number) => {
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5);
      for (let i = 0; i < n; i += 2) {
        const t0 = i / n;
        const t1 = Math.min(1, (i + 1) / n);
        pen.line(pen.p(ax + (bx - ax) * t0, ay + (by - ay) * t0), pen.p(ax + (bx - ax) * t1, ay + (by - ay) * t1), 0xffffff, 3, 0.85);
      }
    };
    dash(0.4, 0.4, 35.6, 0.4);
    dash(35.6, 0.4, 35.6, 19.6);
    dash(35.6, 19.6, 0.4, 19.6);
    dash(0.4, 19.6, 0.4, 0.4);
    for (const [x, y] of [[4, 3], [31, 16], [27, 3.5], [6, 17], [17, 2.5]] as const) this.prop("tree_round", x, y);
    for (const [x, y] of [[10, 9], [22, 7], [14, 13], [29, 10]] as const) this.prop("bush", x, y);

    const loc = BRANCH_BY_ID[branchId];
    const cx = 18;
    const cy = 11;
    const s = pen.p(cx, cy);
    this.prop("sale_sign", cx, cy);
    const ui = S().ui;
    this.fit(this.label(s.x, s.y - 88, ui.vacantSign, 14, "#d9484f", depthAt(cx, cy, 1)));
    this.fit(this.label(s.x, s.y - 60, formatMoney(loc.openCost), 17, "#2d2a3e", depthAt(cx, cy, 1)));
    this.tag(s.x, s.y + 24, `${loc.icon}  ${loc.name}, ${CITY_BY_ID[loc.city].name}`, depthAt(cx, cy, 1));
    this.label(s.x, s.y + 56, ui.tapToOpen, 13, "#ffffff", depthAt(cx, cy, 1));
  }

  // ---------------------------------------------------------------- helpers

  private add<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.objs.push(o);
    return o;
  }

  private graphics(depth: number): Phaser.GameObjects.Graphics {
    return this.add(this.scene.add.graphics().setDepth(depth));
  }

  private prop(key: string, gx: number, gy: number, bias = 0): Phaser.GameObjects.Image {
    const p = toScreen(gx, gy);
    return this.add(placeAsset(this.scene, key, p.x, p.y).setDepth(depthAt(gx, gy, bias)));
  }

  private label(
    x: number,
    y: number,
    text: string,
    size: number,
    color: string,
    depth: number,
    family?: string,
  ): Phaser.GameObjects.Text {
    const t = this.scene.add
      .text(x, y, text, { ...TEXT_STYLE, fontSize: `${size}px`, color, ...(family ? { fontFamily: family, fontStyle: "italic bold" } : {}) })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(depth);
    return this.add(t);
  }

  /** Shrink a sign label so it stays inside the sign board. */
  private fit(t: Phaser.GameObjects.Text, maxW = SIGN_TEXT_W): Phaser.GameObjects.Text {
    if (t.width > maxW) t.setScale(maxW / t.width);
    return t;
  }

  /** Rounded white name tag, readable at the zoomed-out default view. */
  private tag(x: number, y: number, text: string, depth: number): void {
    const t = this.scene.add
      .text(x, y, text, {
        ...TEXT_STYLE,
        fontSize: "22px",
        backgroundColor: "#ffffff",
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(depth);
    this.add(t);
  }

  private paving(pen: Pen, x0: number, y0: number, x1: number, y1: number): void {
    pen.quad(x0, y0, x1, y1, 0xd5d9de);
    for (let y = y0; y < y1; y += 0.5) pen.quad(x0, y, x1, y + 0.04, 0xc3c8ce);
  }

  private drawForSale(pen: Pen, lot: LotNumber, r: Rect, b: BranchState, branchId: BranchId): void {
    pen.quad(r.x0, r.y0, r.x1, r.y1, 0x7cc85a);
    // dashed fence outline
    const dash = (a: Pt, c: Pt) => {
      const n = Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 0.5);
      for (let i = 0; i < n; i += 2) {
        const t0 = i / n;
        const t1 = Math.min(1, (i + 1) / n);
        pen.line(
          pen.p(a.x + (c.x - a.x) * t0, a.y + (c.y - a.y) * t0),
          pen.p(a.x + (c.x - a.x) * t1, a.y + (c.y - a.y) * t1),
          0xffffff,
          3,
          0.85,
        );
      }
    };
    const m = 0.3;
    dash({ x: r.x0 + m, y: r.y0 + m }, { x: r.x1 - m, y: r.y0 + m });
    dash({ x: r.x1 - m, y: r.y0 + m }, { x: r.x1 - m, y: r.y1 - m });
    dash({ x: r.x1 - m, y: r.y1 - m }, { x: r.x0 + m, y: r.y1 - m });
    dash({ x: r.x0 + m, y: r.y1 - m }, { x: r.x0 + m, y: r.y0 + m });

    const cx = (r.x0 + r.x1) / 2;
    const cy = (r.y0 + r.y1) / 2;
    const s = pen.p(cx, cy);
    this.prop("sale_sign", cx, cy);
    const next = lot === b.lots + 1;
    const ui = S().ui;
    this.fit(this.label(s.x, s.y - 88, next ? ui.saleSign : ui.lockedSign, 15, next ? "#d9484f" : "#7b8591", depthAt(cx, cy, 1)));
    this.fit(
      this.label(
        s.x,
        s.y - 60,
        next ? formatMoney(lotCost(lot, branchId)) : fmt(ui.buyLotFirst, { n: lot - 1 }),
        next ? 17 : 13,
        "#2d2a3e",
        depthAt(cx, cy, 1),
      ),
    );
    this.tag(s.x, s.y + 22, S().lot[lot], depthAt(cx, cy, 1));
  }

  private drawSite(room: RoomDef): void {
    const g = this.graphics(-800_000);
    const pen = new Pen(g);
    const r = room.rect;
    pen.quad(r.x0, r.y0, r.x1, r.y1, 0xd8c7a0, 0, 0.55);
    pen.outline([pen.p(r.x0, r.y0), pen.p(r.x1, r.y0), pen.p(r.x1, r.y1), pen.p(r.x0, r.y1)], 0xffffff, 2, 0.9);
    this.prop("cone", r.x0 + 0.4, r.y1 - 0.4);
    this.prop("cone", r.x1 - 0.4, r.y0 + 0.4);
    this.prop("cone", r.x1 - 0.4, r.y1 - 0.4);
    const c = pen.p((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
    const def = FACILITY_BY_ID[room.facility];
    this.tag(c.x, c.y, `${def.icon}  ${fmt(S().ui.buildRoom, { name: S().facility[room.facility].name })}`, -799_000);
  }

  private drawRoom(room: RoomDef, b: BranchState): void {
    const g = this.graphics(-800_000);
    const pen = new Pen(g);
    const r = room.rect;
    const [c1, c2] = FLOORS[room.floor];
    const designed = DESIGN_ROOMS.has(room.id);

    // floor: the player's choice in rooms they can design, the original elsewhere
    if (designed) {
      this.paintFloor(pen, r, floorFor(b.look, room.id as DesignRoom));
    } else if (room.floor === "deck" || room.floor === "wood" || room.floor === "darkwood") {
      pen.quad(r.x0, r.y0, r.x1, r.y1, c1);
      for (let x = r.x0; x < r.x1; x += 0.5) pen.quad(x, r.y0, x + 0.04, r.y1, c2);
    } else if (room.floor === "asphalt" || room.floor === "garden") {
      pen.quad(r.x0, r.y0, r.x1, r.y1, c1);
    } else {
      for (let x = r.x0; x < r.x1; x++) {
        for (let y = r.y0; y < r.y1; y++) {
          pen.quad(x, y, Math.min(x + 1, r.x1), Math.min(y + 1, r.y1), (x + y) % 2 === 0 ? c1 : c2);
        }
      }
    }
    if (!designed && room.floor === "carpet") {
      pen.outline([pen.p(r.x0 + 0.4, r.y0 + 0.4), pen.p(r.x1 - 0.4, r.y0 + 0.4), pen.p(r.x1 - 0.4, r.y1 - 0.4), pen.p(r.x0 + 0.4, r.y1 - 0.4)], 0xf0c04a, 3);
    }

    if (room.indoor) this.drawWalls(room, wallFor(designed ? b.look : undefined, room.id as DesignRoom));
    else if (room.id === "terrace") this.drawRailing(room);

    this.furnish(room, b, pen);
  }

  /** One of the catalog's floor patterns over a room. */
  private paintFloor(pen: Pen, r: Rect, f: FloorStyleDef): void {
    const [c1, c2, c3 = c2] = f.colors;
    const cells = (fn: (x: number, y: number, x1: number, y1: number) => void, size = 1): void => {
      for (let x = r.x0; x < r.x1 - 1e-6; x += size) {
        for (let y = r.y0; y < r.y1 - 1e-6; y += size) fn(x, y, Math.min(x + size, r.x1), Math.min(y + size, r.y1));
      }
    };
    const diamond = (x: number, y: number, s: number, color: number): void => {
      pen.poly([pen.p(x, y - s), pen.p(x + s, y), pen.p(x, y + s), pen.p(x - s, y)], color);
    };
    switch (f.pattern) {
      case "check":
      case "carpet":
        cells((x, y, x1, y1) => pen.quad(x, y, x1, y1, (Math.round(x) + Math.round(y)) % 2 === 0 ? c1 : c2));
        if (f.pattern === "carpet") {
          pen.outline([pen.p(r.x0 + 0.4, r.y0 + 0.4), pen.p(r.x1 - 0.4, r.y0 + 0.4), pen.p(r.x1 - 0.4, r.y1 - 0.4), pen.p(r.x0 + 0.4, r.y1 - 0.4)], c3, 3);
        }
        break;
      case "plank":
        pen.quad(r.x0, r.y0, r.x1, r.y1, c1);
        for (let x = r.x0; x < r.x1; x += 0.5) pen.quad(x, r.y0, x + 0.04, r.y1, c2);
        // staggered board ends
        for (let x = r.x0; x < r.x1 - 0.1; x += 0.5) {
          for (let y = r.y0 + (Math.round(x * 2) % 2 === 0 ? 1 : 2); y < r.y1; y += 3) pen.quad(x, y, x + 0.5, y + 0.03, c2);
        }
        break;
      case "speckle":
        pen.quad(r.x0, r.y0, r.x1, r.y1, c1);
        cells((x, y) => {
          for (let k = 0; k < 5; k++) {
            const px = x + hash(x, y, k) * 0.9;
            const py = y + hash(y, x, k + 7) * 0.9;
            pen.quad(px, py, px + 0.09, py + 0.09, k % 2 === 0 ? c2 : c3);
          }
        });
        break;
      case "tegel":
        cells((x, y, x1, y1) => {
          pen.quad(x, y, x1, y1, c1);
          pen.quad(x, y, x1, y + 0.03, shade(c1, 0.85));
          pen.quad(x, y, x + 0.03, y1, shade(c1, 0.85));
          if (x1 - x > 0.9 && y1 - y > 0.9) {
            diamond(x + 0.5, y + 0.5, 0.36, c2);
            diamond(x + 0.5, y + 0.5, 0.16, c3);
          }
        });
        break;
      case "bamboo":
        pen.quad(r.x0, r.y0, r.x1, r.y1, c1);
        for (let y = r.y0; y < r.y1; y += 0.25) pen.quad(r.x0, y, r.x1, y + 0.07, c2);
        for (let x = r.x0 + 0.5; x < r.x1; x += 1.5) pen.quad(x, r.y0, x + 0.05, r.y1, shade(c2, 0.9));
        break;
      case "batik":
        cells((x, y, x1, y1) => {
          pen.quad(x, y, x1, y1, c1);
          if (x1 - x > 0.9 && y1 - y > 0.9) {
            diamond(x + 0.5, y + 0.5, 0.42, c2);
            diamond(x + 0.5, y + 0.5, 0.26, c1);
            for (const [dx, dy] of [
              [0.5, 0.18],
              [0.82, 0.5],
              [0.5, 0.82],
              [0.18, 0.5],
            ] as const)
              pen.quad(x + dx - 0.05, y + dy - 0.05, x + dx + 0.05, y + dy + 0.05, c3);
          }
        });
        break;
      case "marble":
        cells((x, y, x1, y1) => {
          pen.quad(x, y, x1, y1, (Math.round(x / 2) + Math.round(y / 2)) % 2 === 0 ? c1 : c2);
          pen.quad(x, y, x1, y + 0.03, c3);
          pen.quad(x, y, x + 0.03, y1, c3);
          pen.line(pen.p(x + 0.2 + hash(x, y, 1) * 0.6, y), pen.p(x + 0.3 + hash(x, y, 2) * 1.4, y1), c3, 1, 0.55);
        }, 2);
        break;
      case "brick":
        pen.quad(r.x0, r.y0, r.x1, r.y1, shade(c2, 0.85));
        for (let y = r.y0, row = 0; y < r.y1 - 1e-6; y += 0.5, row++) {
          for (let x = r.x0 - (row % 2) * 0.5; x < r.x1; x += 1) {
            pen.quad(Math.max(r.x0, x) + 0.04, y + 0.04, Math.min(r.x1, x + 1) - 0.04, Math.min(r.y1, y + 0.5) - 0.04, hash(x, y, 3) > 0.5 ? c1 : c2);
          }
        }
        break;
      case "stone":
        pen.quad(r.x0, r.y0, r.x1, r.y1, shade(c2, 0.8));
        cells((x, y, x1, y1) => pen.quad(x + 0.06, y + 0.06, x1 - 0.06, y1 - 0.06, hash(x, y, 5) > 0.5 ? c1 : c2));
        break;
      case "grass":
        pen.quad(r.x0, r.y0, r.x1, r.y1, c1);
        cells((x, y) => {
          for (let k = 0; k < 3; k++) {
            const px = x + hash(x, y, k) * 0.9;
            const py = y + hash(y, x, k + 3) * 0.9;
            pen.quad(px, py, px + 0.12, py + 0.05, c2);
          }
        });
        break;
    }
  }

  private drawWalls(room: RoomDef, wall: WallStyleDef): void {
    const r = room.rect;
    const inGap = (gaps: RoomDef["frontGaps"], a: number, c: number) =>
      gaps.some(([g0, g1]) => a < g1 && c > g0);
    const seg = 0.5;

    // back wall along gy = y0 (tall, inner face visible)
    for (let a = r.x0; a < r.x1 - 1e-6; a += seg) {
      const c = Math.min(r.x1, a + seg);
      if (inGap(room.backGaps, a, c)) continue;
      this.wallBox(a, r.y0, c, r.y0 + WALL_T, BACK_WALL_H, wall, wall.inner, depthAt(a + seg / 2, r.y0 + 0.07, -40));
    }
    // back wall along gx = x0
    for (let a = r.y0; a < r.y1 - 1e-6; a += seg) {
      const c = Math.min(r.y1, a + seg);
      this.wallBox(r.x0, a, r.x0 + WALL_T, c, BACK_WALL_H, wall, wall.inner, depthAt(r.x0 + 0.07, a + seg / 2, -40));
    }
    // front wall along gy = y1 (low, outer face visible)
    for (let a = r.x0; a < r.x1 - 1e-6; a += seg) {
      const c = Math.min(r.x1, a + seg);
      if (inGap(room.frontGaps, a, c)) continue;
      this.wallBox(a, r.y1 - WALL_T, c, r.y1, FRONT_WALL_H, wall, wall.outer, depthAt(a + seg / 2, r.y1, 10));
    }
    // front wall along gx = x1
    for (let a = r.y0; a < r.y1 - 1e-6; a += seg) {
      const c = Math.min(r.y1, a + seg);
      this.wallBox(r.x1 - WALL_T, a, r.x1, c, FRONT_WALL_H, wall, wall.outer, depthAt(r.x1, a + seg / 2, 10));
    }
  }

  private wallBox(x0: number, y0: number, x1: number, y1: number, h: number, wall: WallStyleDef, face: number, depth: number): void {
    const g = this.graphics(depth);
    const pen = new Pen(g);
    pen.box(x0, y0, x1, y1, 0, h, { top: wall.cap, left: face, right: shade(face, 0.88) });
    if (h > 20) {
      // wainscot stripe
      if (y1 - y0 < x1 - x0) pen.leftPanel(y1, x0, x1, 0, 10, wall.wainscot);
      else pen.rightPanel(x1, y0, y1, 0, 10, shade(wall.wainscot, 0.9));
    }
  }

  private drawRailing(room: RoomDef): void {
    const r = room.rect;
    for (let x = r.x0; x < r.x1 - 1e-6; x += 0.5) {
      if (x >= 18.5 && x < 20.5) continue;
      const g = this.graphics(depthAt(x + 0.25, r.y1, 5));
      new Pen(g).box(x, r.y1 - 0.06, x + 0.5, r.y1, 0, 7, { top: 0xffffff });
    }
  }

  // ------------------------------------------------------------- furniture

  private furnish(room: RoomDef, b: BranchState, pen: Pen): void {
    switch (room.id) {
      case "kitchen": {
        const tools = level(b, "tools");
        for (const s of stovesFor(b)) this.prop(finishFor(b.look).asset, s.x, s.y);
        this.prop("counter", 6, 4.6);
        this.prop("fridge", 11.4, 3.5);
        if (tools >= 1) this.prop("sink", 1.7, 3.4);
        if (tools >= 3) this.prop("counter", 3.4, 3.95);
        if (tools >= 5) this.prop("oven", 10.1, 3.95);
        if (tools >= 7) this.prop("oven", 8.9, 3.95);
        if (tools >= 9) this.prop("fridge", 1.7, 4.4);
        // extractor hood strip on the back wall
        for (const s of stovesFor(b)) {
          const hood = this.graphics(depthAt(s.x, 1.2, -30));
          new Pen(hood).box(s.x - 0.45, 1.14, s.x + 0.45, 1.5, 44, 8, { top: 0xaeb7c1 });
        }
        break;
      }
      case "dining": {
        tablesFor(b, "dining").forEach((t) => this.tableSet(t, furnitureFor(b.look, "dining")));
        this.decor(b, pen);
        break;
      }
      case "vip": {
        tablesFor(b, "vip").forEach((t) => this.tableSet(t, furnitureFor(b.look, "vip")));
        this.prop("plant", 14.6, 5.6);
        this.prop("plant", 24.4, 5.6);
        this.prop("plant", 24.4, 12.4);
        break;
      }
      case "terrace": {
        tablesFor(b, "terrace").forEach((t) => this.tableSet(t, furnitureFor(b.look, "terrace")));
        this.prop("plant", 14.4, 15.4);
        this.prop("plant", 24.6, 15.4);
        break;
      }
      case "restroom": {
        const lvl = level(b, "restroom");
        const stalls = Math.min(4, lvl + 1);
        for (let i = 0; i < stalls; i++) this.prop("toilet_stall", 14.6 + i * 1.05, 1.6);
        this.prop("sink", 15.3, 4.4);
        if (lvl >= 2) this.prop("sink", 17.9, 4.4);
        break;
      }
      case "storage": {
        const lvl = level(b, "storage");
        this.prop("shelf", 20, 1.5);
        this.prop("crate", 23.4, 3.8);
        if (lvl >= 2) this.prop("shelf", 22.6, 1.5);
        if (lvl >= 2) this.prop("crate", 24.2, 4.2);
        if (lvl >= 3) this.prop("freezer", 20.4, 4.2);
        break;
      }
      case "parking": {
        for (const s of PARKING_SLOTS) {
          pen.outline([pen.p(s.x - 1.3, s.y - 2.15), pen.p(s.x + 1.3, s.y - 2.15), pen.p(s.x + 1.3, s.y + 2.15), pen.p(s.x - 1.3, s.y + 2.15)], 0xf4f6f8, 2, 0.9);
        }
        const cars = [0, 2, 3, 4][level(b, "parking")] ?? 0;
        PARKING_SLOTS.slice(0, cars).forEach((s, i) => this.prop(vehicleKey("car", "y", i * 2 + 1), s.x, s.y));
        this.prop("parking_booth", 0.6, 15.3);
        break;
      }
      case "staffroom": {
        const lvl = level(b, "staffroom");
        this.prop("sofa", 29, 1.9);
        this.prop("coffee_table", 29, 3.2);
        this.prop("lockers", 33.6, 1.5);
        if (lvl >= 2) this.prop("sofa", 32.6, 4.9);
        if (lvl >= 3) this.prop("plant", 27.6, 5.4);
        break;
      }
      case "office": {
        const lvl = level(b, "office");
        pen.quad(29.4, 7.4, 33.6, 10, 0x3f6fb0);
        pen.quad(29.6, 7.6, 33.4, 9.8, 0x4f8fe8);
        this.prop("bookshelf", 28.4, 6.45);
        this.prop("desk", 31.5, 8.3);
        this.prop("plant", 34.4, 6.6);
        if (lvl >= 2) this.prop("bookshelf", 30.4, 6.45);
        if (lvl >= 3) this.prop("sofa", 32.4, 10.3);
        break;
      }
      case "garden": {
        this.paving(pen, 30, 11, 31, 19.2);
        this.prop("billboard", 31.2, 15.5);
        const s = pen.p(31.2, 15.5);
        const d = depthAt(31.2, 15.5, 1);
        this.label(s.x, s.y - 152, "WARUNG MIMPI", 22, "#2d2a3e", d, '"Fraunces", Georgia, serif');
        this.label(s.x, s.y - 97, `${"★".repeat(level(b, "billboard"))} ${S().ui.billboardTagline}`, 11, "#ffffff", d);
        for (const [x, y] of [[28, 13], [34, 13.2], [28.2, 18.4], [34.2, 18.4], [28, 15.8]] as const) this.prop("bush", x, y);
        this.prop("tree_round", 34, 16);
        break;
      }
      default:
        break;
    }
  }

  private tableSet(t: Pt, set: { readonly table: string; readonly chair: string }): void {
    this.prop(`${set.chair}_l`, t.x - 0.85, t.y, -5);
    this.prop(set.table, t.x, t.y);
    this.prop(`${set.chair}_r`, t.x + 0.85, t.y, -5);
  }

  /** The decor the player placed (design/GAME_DESIGN.md). */
  private placedDecor(b: BranchState): void {
    for (const d of b.look?.decor ?? []) {
      const def = DECOR_BY_ID[d.id];
      if (def) this.prop(def.asset, d.x, d.y);
    }
  }

  private decor(b: BranchState, pen: Pen): void {
    const lvl = level(b, "interior");
    if (lvl >= 1) this.prop("plant", 1.6, 12.4);
    if (lvl >= 2) this.painting(3, 5);
    if (lvl >= 3) this.prop("plant", 11.4, 12.4);
    if (lvl >= 4) {
      pen.quad(5.1, 7, 6.9, 12.8, 0xb23a48);
      pen.quad(5.25, 7.15, 6.75, 12.65, 0xc94755);
    }
    if (lvl >= 5) this.painting(9.4, 5);
    if (lvl >= 6) this.prop("plant", 1.6, 5.6);
    if (lvl >= 7) this.prop("plant", 11.4, 5.6);
    if (lvl >= 8) this.painting(1, 8.5, true);
  }

  /** Framed wayang-kulit silhouette on a gold ground. */
  private painting(gx: number, gy: number, onLeftWall = false): void {
    const g = this.graphics(onLeftWall ? depthAt(1.1, gy + 0.5, -30) : depthAt(gx + 0.5, 5.2, -30));
    const pen = new Pen(g);
    const frame = 0x6b3f2a;
    const ground = 0xf2c46b;
    const ink = 0x3a2418;
    const panel = (a: number, b: number, z0: number, z1: number, c: number) =>
      onLeftWall ? pen.rightPanel(1.15, gy + a, gy + b, z0, z1, c) : pen.leftPanel(5.15, gx + a, gx + b, z0, z1, c);
    panel(-0.7, 0.7, 13, 33, frame);
    panel(-0.62, 0.62, 15, 31, ground);
    // figure: headdress, head, torso, long arm with a stick, legs
    panel(-0.1, 0.12, 27, 30, ink);
    panel(-0.06, 0.1, 24, 27, ink);
    panel(-0.14, 0.14, 19, 24, ink);
    panel(0.14, 0.42, 21.5, 22.5, ink);
    panel(0.38, 0.42, 16, 26, ink);
    panel(-0.12, -0.02, 15.5, 19, ink);
    panel(0.03, 0.13, 15.5, 19, ink);
    panel(-0.5, -0.3, 15.5, 16.5, 0xd9484f);
  }
}
