/**
 * Restaurant plot layout in grid (tile) coordinates.
 *
 * Grid axes: gx grows toward screen bottom-right, gy toward bottom-left.
 * The plot spans gx [0,36) × gy [0,20). The street with the sidewalk where
 * guests arrive runs along gy ≈ 20.5 (front, bottom-left of the screen).
 */

import type { FacilityId, LotNumber } from "./data";
import { level, type BranchState } from "./economy";
import { DECOR_BY_ID, roomPlace, type BranchLook, type DecorDef, type DecorRoom, type TableRoom } from "./designCatalog";

export interface Pt {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export type RoomId =
  | "kitchen"
  | "dining"
  | "restroom"
  | "storage"
  | "vip"
  | "parking"
  | "terrace"
  | "staffroom"
  | "office"
  | "garden";

export type FloorStyle =
  | "kitchen"
  | "checker"
  | "bath"
  | "concrete"
  | "carpet"
  | "asphalt"
  | "deck"
  | "wood"
  | "darkwood"
  | "garden";

export interface RoomDef {
  readonly id: RoomId;
  readonly name: string;
  /** Facility whose level ≥ 1 makes the room exist. */
  readonly facility: FacilityId;
  readonly lot: LotNumber;
  readonly rect: Rect;
  readonly indoor: boolean;
  readonly floor: FloorStyle;
  /** Gaps in the front wall (gy = y1), as [gx0, gx1) ranges. */
  readonly frontGaps: readonly (readonly [number, number])[];
  /** Gaps in the back wall (gy = y0). */
  readonly backGaps: readonly (readonly [number, number])[];
}

export const SIDEWALK_Y = 20.55;

export const LOT_RECTS: Readonly<Record<LotNumber, Rect>> = {
  1: { x0: 0, y0: 0, x1: 13, y1: 14 },
  2: { x0: 13, y0: 0, x1: 26, y1: 14 },
  3: { x0: 0, y0: 14, x1: 26, y1: 20 },
  4: { x0: 26, y0: 0, x1: 36, y1: 20 },
};

export const DINING_DOOR_X = 6;
export const VIP_DOOR_X = 19.5;

export const ROOMS: readonly RoomDef[] = [
  { id: "kitchen", name: "Kitchen", facility: "kitchen", lot: 1, rect: { x0: 1, y0: 1, x1: 12, y1: 5 }, indoor: true, floor: "kitchen", frontGaps: [[5, 7]], backGaps: [] },
  { id: "dining", name: "Dining Hall", facility: "dining", lot: 1, rect: { x0: 1, y0: 5, x1: 12, y1: 13 }, indoor: true, floor: "checker", frontGaps: [[5, 7]], backGaps: [[5, 7]] },
  { id: "restroom", name: "Restrooms", facility: "restroom", lot: 2, rect: { x0: 14, y0: 1, x1: 19, y1: 5 }, indoor: true, floor: "bath", frontGaps: [[16, 17]], backGaps: [] },
  { id: "storage", name: "Cold Storage", facility: "storage", lot: 2, rect: { x0: 19, y0: 1, x1: 25, y1: 5 }, indoor: true, floor: "concrete", frontGaps: [[21, 22]], backGaps: [] },
  { id: "vip", name: "VIP Hall", facility: "vip", lot: 2, rect: { x0: 14, y0: 5, x1: 25, y1: 13 }, indoor: true, floor: "carpet", frontGaps: [[18.5, 20.5]], backGaps: [[16, 17], [21, 22]] },
  { id: "parking", name: "Parking Lot", facility: "parking", lot: 3, rect: { x0: 1, y0: 15, x1: 12, y1: 19.5 }, indoor: false, floor: "asphalt", frontGaps: [], backGaps: [] },
  { id: "terrace", name: "Garden Terrace", facility: "terrace", lot: 3, rect: { x0: 14, y0: 15, x1: 25, y1: 19.2 }, indoor: false, floor: "deck", frontGaps: [], backGaps: [] },
  { id: "staffroom", name: "Staff Room", facility: "staffroom", lot: 4, rect: { x0: 27, y0: 1, x1: 35, y1: 6 }, indoor: true, floor: "wood", frontGaps: [[30, 31]], backGaps: [] },
  { id: "office", name: "Manager Office", facility: "office", lot: 4, rect: { x0: 27, y0: 6, x1: 35, y1: 11 }, indoor: true, floor: "darkwood", frontGaps: [[30, 31]], backGaps: [[30, 31]] },
  { id: "garden", name: "Billboard Garden", facility: "billboard", lot: 4, rect: { x0: 27, y0: 12, x1: 35, y1: 19.2 }, indoor: false, floor: "garden", frontGaps: [], backGaps: [] },
];

export const ROOM_BY_ID: Readonly<Record<RoomId, RoomDef>> = Object.fromEntries(
  ROOMS.map((r) => [r.id, r]),
) as Record<RoomId, RoomDef>;

/** Table centers, in the order they appear as the facility levels up. */
export const TABLE_SLOTS: Readonly<Record<"dining" | "vip" | "terrace", readonly Pt[]>> = {
  dining: [
    { x: 3, y: 7 },
    { x: 8.6, y: 7 },
    { x: 3, y: 9.3 },
    { x: 8.6, y: 9.3 },
    { x: 10.8, y: 7 },
    { x: 10.8, y: 9.3 },
    { x: 3, y: 11.5 },
    { x: 8.6, y: 11.5 },
  ],
  vip: [
    { x: 16.2, y: 7.2 },
    { x: 22, y: 7.2 },
    { x: 16.2, y: 9.8 },
    { x: 22, y: 9.8 },
    { x: 16.2, y: 12 },
    { x: 22, y: 12 },
  ],
  // Two tables either side of the VIP walkway (gx 18.7..20.3) on each row; none overlap.
  terrace: [
    { x: 15, y: 16.2 },
    { x: 21.5, y: 16.2 },
    { x: 15, y: 18.3 },
    { x: 21.5, y: 18.3 },
    { x: 17.5, y: 16.2 },
    { x: 24, y: 18.3 },
  ],
};

/** Stove positions along the kitchen back wall, in unlock order. */
export const STOVE_SLOTS: readonly Pt[] = [
  { x: 2.2, y: 1.6 },
  { x: 3.6, y: 1.6 },
  { x: 8.4, y: 1.6 },
  { x: 9.8, y: 1.6 },
  { x: 5, y: 1.6 },
  { x: 11.1, y: 1.6 },
];

/** Where cooked food is handed to waiters. */
export const PASS_POINT: Pt = { x: 6, y: 5.6 };

/**
 * Parking bay centres. The lot is 11 × 4.5 m, so it holds four real bays
 * (2.7 m wide, cars parked nose-in along gy).
 */
export const PARKING_SLOTS: readonly Pt[] = [
  { x: 2.4, y: 17.25 },
  { x: 5.1, y: 17.25 },
  { x: 7.8, y: 17.25 },
  { x: 10.5, y: 17.25 },
];

export type SeatRoom = "dining" | "vip" | "terrace";

export interface Seat {
  readonly id: string;
  readonly room: SeatRoom;
  readonly table: Pt;
  readonly pos: Pt;
  readonly vip: boolean;
}

function facilityForSeatRoom(room: SeatRoom): FacilityId {
  return room;
}

export function roomExists(b: BranchState, room: RoomDef): boolean {
  return b.lots >= room.lot && level(b, room.facility) >= 1;
}

export function tablesFor(b: BranchState, room: SeatRoom): Pt[] {
  const def = ROOM_BY_ID[room];
  if (b.lots < def.lot) return [];
  const n = level(b, facilityForSeatRoom(room));
  return resolveTables(room, n, b.look?.tables?.[room]);
}

export function seatsFor(b: BranchState, terraceUsable = true): Seat[] {
  const seats: Seat[] = [];
  const rooms: readonly SeatRoom[] = terraceUsable ? ["dining", "vip", "terrace"] : ["dining", "vip"];
  for (const room of rooms) {
    tablesFor(b, room).forEach((t, i) => {
      for (const side of [-1, 1] as const) {
        seats.push({
          id: `${room}:${i}:${side}`,
          room,
          table: t,
          pos: { x: t.x + side * 0.85, y: t.y },
          vip: room === "vip",
        });
      }
    });
  }
  return seats;
}

/** Tables whose every seat is taken: the restaurant glows them when seats are the limit (§3.7 U5). */
export function fullTables(seats: readonly Seat[], taken: ReadonlySet<string>): Pt[] {
  const tables = new Map<string, { at: Pt; free: boolean }>();
  for (const seat of seats) {
    const key = `${seat.table.x},${seat.table.y}`;
    const t = tables.get(key) ?? { at: seat.table, free: false };
    if (!taken.has(seat.id)) t.free = true;
    tables.set(key, t);
  }
  return [...tables.values()].filter((t) => !t.free).map((t) => t.at);
}

export function stovesFor(b: BranchState): Pt[] {
  return resolveStoves(Math.min(STOVE_SLOTS.length, level(b, "kitchen")), b.look?.stoves).map((x) => ({ x, y: STOVE_ROW_Y }));
}

export function waiterIdleSpot(i: number): Pt {
  return { x: 4.9 + (i % 4) * 0.75, y: 6 + Math.floor(i / 4) * 0.7 };
}

/** Path from the sidewalk at `fromX` to a seat. */
export function entryPath(seat: Seat, fromX: number): Pt[] {
  const start = { x: fromX, y: SIDEWALK_Y };
  if (seat.room === "terrace") {
    return [start, { x: seat.pos.x, y: SIDEWALK_Y }, { x: seat.pos.x, y: 19.6 }, seat.pos];
  }
  const doorX = seat.room === "dining" ? DINING_DOOR_X : VIP_DOOR_X;
  return [
    start,
    { x: doorX, y: SIDEWALK_Y },
    { x: doorX, y: 13.6 },
    { x: doorX, y: seat.pos.y + 0.55 },
    { x: seat.pos.x, y: seat.pos.y + 0.55 },
    seat.pos,
  ];
}

/** Path a waiter walks from the pass to stand beside a seat. */
export function servePath(seat: Seat): Pt[] {
  const beside = { x: seat.pos.x, y: seat.pos.y + 0.6 };
  if (seat.room === "dining") {
    return [PASS_POINT, { x: DINING_DOOR_X, y: beside.y }, beside];
  }
  const outside = [
    PASS_POINT,
    { x: DINING_DOOR_X, y: 12.6 },
    { x: DINING_DOOR_X, y: 13.7 },
  ];
  if (seat.room === "vip") {
    return [
      ...outside,
      { x: VIP_DOOR_X, y: 13.7 },
      { x: VIP_DOOR_X, y: beside.y },
      beside,
    ];
  }
  return [...outside, { x: 13, y: 13.7 }, { x: 13, y: beside.y }, beside];
}

export function pointInRect(p: Pt, r: Rect): boolean {
  return p.x >= r.x0 && p.x < r.x1 && p.y >= r.y0 && p.y < r.y1;
}

// ---------------------------------------------------------------------------
// Player layout (design/GAME_DESIGN.md §2): tables slide along their row,
// stoves along the kitchen wall, decor goes anywhere off the walking routes.
// Every rule is a pure check that says *why* a spot is refused.
// ---------------------------------------------------------------------------

/** Why a spot is refused. */
export type SpotIssue = "row" | "wall" | "walkway" | "overlap" | "room" | "place";

/** Player moves snap to this grid (metres). */
export const SNAP = 0.5;

export function snap(v: number): number {
  return Math.round(v / SNAP) * SNAP;
}

/** The rows tables sit on; guests walk the aisle just in front of each row. */
export const TABLE_ROWS: Readonly<Record<TableRoom, readonly number[]>> = {
  dining: [7, 9.3, 11.5],
  vip: [7.2, 9.8, 12],
  terrace: [16.2, 18.3],
};

/** Half the width of a table with its two chairs, and half its depth. */
export const TABLE_HALF_W = 1.1;
export const TABLE_HALF_D = 0.45;
/** Tables keep their centre this far from the side walls. */
const TABLE_WALL_GAP = 1;

/** The column guests and waiters walk through, per room (the VIP path also crosses the terrace). */
export const WALK_BANDS: Readonly<Record<TableRoom, readonly [number, number]>> = {
  dining: [DINING_DOOR_X - 0.8, DINING_DOOR_X + 0.8],
  vip: [VIP_DOOR_X - 0.8, VIP_DOOR_X + 0.8],
  terrace: [VIP_DOOR_X - 0.8, VIP_DOOR_X + 0.8],
};

/** Where waiters wait and collect food in the dining room. */
export const WAITER_ZONE: Rect = { x0: 4.6, y0: 5, x1: 7.45, y1: 7.8 };

function overlaps(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

export function tableRect(t: Pt, grow = 0): Rect {
  return { x0: t.x - TABLE_HALF_W - grow, y0: t.y - TABLE_HALF_D - grow, x1: t.x + TABLE_HALF_W + grow, y1: t.y + TABLE_HALF_D + grow };
}

/** Is `t` a valid spot for table `index` in `room`, given the other tables? Null when fine. */
export function tableIssue(room: TableRoom, tables: readonly Pt[], index: number, t: Pt): SpotIssue | null {
  if (!TABLE_ROWS[room].some((y) => Math.abs(y - t.y) < 1e-6)) return "row";
  const r = ROOM_BY_ID[room].rect;
  if (t.x < r.x0 + TABLE_WALL_GAP - 1e-6 || t.x > r.x1 - TABLE_WALL_GAP + 1e-6) return "wall";
  const rect = tableRect(t);
  const [b0, b1] = WALK_BANDS[room];
  if (rect.x0 < b1 && b0 < rect.x1) return "walkway";
  if (room === "dining" && overlaps(rect, WAITER_ZONE)) return "walkway";
  for (let i = 0; i < tables.length; i++) {
    const o = tables[i];
    if (i === index || !o) continue;
    if (Math.abs(o.y - t.y) < 1e-6 && Math.abs(o.x - t.x) < TABLE_HALF_W * 2 - 1e-6) return "overlap";
  }
  return null;
}

/**
 * The tables a room actually uses: the player's positions where still valid,
 * then the first free default slot, then the first free spot on any row.
 */
export function resolveTables(room: TableRoom, n: number, custom: readonly Pt[] = []): Pt[] {
  const out: Pt[] = [];
  const fits = (p: Pt): boolean => tableIssue(room, out, -1, p) === null;
  for (let i = 0; i < n; i++) {
    const want = custom[i];
    if (want && fits(want)) {
      out.push(want);
      continue;
    }
    const slot = TABLE_SLOTS[room].find((p) => !out.some((o) => o.x === p.x && o.y === p.y) && fits(p));
    if (slot) {
      out.push(slot);
      continue;
    }
    const r = ROOM_BY_ID[room].rect;
    let free: Pt | undefined;
    for (const y of TABLE_ROWS[room]) {
      for (let x = r.x0 + TABLE_WALL_GAP; x <= r.x1 - TABLE_WALL_GAP && !free; x += SNAP) {
        if (fits({ x, y })) free = { x, y };
      }
      if (free) break;
    }
    out.push(free ?? TABLE_SLOTS[room][i] ?? { x: r.x0 + 2, y: TABLE_ROWS[room][0] ?? r.y0 + 2 });
  }
  return out;
}

/** Stoves stand against the kitchen back wall. */
export const STOVE_ROW_Y = 1.6;
const STOVE_MIN_GAP = 1.2;
const STOVE_WALL_GAP = 0.6;

export function stoveIssue(stoves: readonly number[], index: number, x: number): SpotIssue | null {
  const r = ROOM_BY_ID.kitchen.rect;
  if (x < r.x0 + STOVE_WALL_GAP - 1e-6 || x > r.x1 - STOVE_WALL_GAP + 1e-6) return "wall";
  for (let i = 0; i < stoves.length; i++) {
    const o = stoves[i];
    if (i === index || o === undefined) continue;
    if (Math.abs(o - x) < STOVE_MIN_GAP - 1e-6) return "overlap";
  }
  return null;
}

export function resolveStoves(n: number, custom: readonly number[] = []): number[] {
  const out: number[] = [];
  const fits = (x: number): boolean => stoveIssue(out, -1, x) === null;
  for (let i = 0; i < n; i++) {
    const want = custom[i];
    if (want !== undefined && fits(want)) {
      out.push(want);
      continue;
    }
    const slot = STOVE_SLOTS.map((p) => p.x).find((x) => !out.includes(x) && fits(x));
    if (slot !== undefined) {
      out.push(slot);
      continue;
    }
    const r = ROOM_BY_ID.kitchen.rect;
    let free: number | undefined;
    for (let x = r.x0 + STOVE_WALL_GAP; x <= r.x1 - STOVE_WALL_GAP && free === undefined; x += SNAP) if (fits(x)) free = x;
    out.push(free ?? STOVE_SLOTS[i]?.x ?? r.x0 + 1);
  }
  return out;
}

/** Rooms that take decor, and the room's own props that decor must not sit on. */
export const DECOR_ROOMS: readonly DecorRoom[] = ["dining", "vip", "terrace", "garden"];

interface Blocker {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** Props the room always has (drawn by the renderer at these spots). */
export const FIXED_PROPS: Readonly<Record<DecorRoom, readonly (Blocker & { readonly key: string })[]>> = {
  dining: [],
  vip: [
    { key: "plant", x: 14.6, y: 5.6, r: 0.4 },
    { key: "plant", x: 24.4, y: 5.6, r: 0.4 },
    { key: "plant", x: 24.4, y: 12.4, r: 0.4 },
  ],
  terrace: [
    { key: "plant", x: 14.4, y: 15.4, r: 0.4 },
    { key: "plant", x: 24.6, y: 15.4, r: 0.4 },
  ],
  garden: [
    { key: "billboard", x: 31.2, y: 15.5, r: 1.1 },
    { key: "bush", x: 28, y: 13, r: 0.45 },
    { key: "bush", x: 34, y: 13.2, r: 0.45 },
    { key: "bush", x: 28.2, y: 18.4, r: 0.45 },
    { key: "bush", x: 34.2, y: 18.4, r: 0.45 },
    { key: "bush", x: 28, y: 15.8, r: 0.45 },
    { key: "tree_round", x: 34, y: 16, r: 0.7 },
  ],
};

/** Interior-upgrade plants in the dining room appear with these levels. */
export const INTERIOR_PLANTS: readonly (Blocker & { readonly level: number })[] = [
  { level: 1, x: 1.6, y: 12.4, r: 0.4 },
  { level: 3, x: 11.4, y: 12.4, r: 0.4 },
  { level: 6, x: 1.6, y: 5.6, r: 0.4 },
  { level: 7, x: 11.4, y: 5.6, r: 0.4 },
];

/** The decor room a point is in (built rooms only). */
export function decorRoomAt(b: BranchState, p: Pt): DecorRoom | null {
  for (const id of DECOR_ROOMS) {
    const room = ROOM_BY_ID[id];
    if (roomExists(b, room) && pointInRect(p, room.rect)) return id;
  }
  return null;
}

/** Rectangles people walk through in a room: the door column, the waiters' area and each seat's aisle. */
function walkways(b: BranchState, room: DecorRoom): Rect[] {
  const r = ROOM_BY_ID[room].rect;
  if (room === "garden") return [{ x0: 30, y0: r.y0, x1: 31, y1: r.y1 }];
  const [b0, b1] = WALK_BANDS[room];
  const out: Rect[] = [{ x0: b0, y0: r.y0, x1: b1, y1: r.y1 }];
  if (room === "dining") out.push(WAITER_ZONE);
  const doorX = room === "dining" ? DINING_DOOR_X : room === "vip" ? VIP_DOOR_X : 13;
  for (const s of seatsFor(b).filter((x) => x.room === room)) {
    // guests and waiters walk the aisle just in front of the seat, from the door (or the terrace edge)
    out.push({ x0: Math.min(doorX, s.pos.x) - 0.3, y0: s.pos.y + 0.3, x1: Math.max(doorX, s.pos.x) + 0.3, y1: s.pos.y + 0.9 });
    // terrace guests walk straight in from the sidewalk
    if (room === "terrace") out.push({ x0: s.pos.x - 0.35, y0: s.pos.y, x1: s.pos.x + 0.35, y1: r.y1 });
  }
  return out;
}

/**
 * Can decor item `item` stand at `p`? `skip` is the index of a placed item
 * being moved (ignored for overlap). Null when fine.
 */
export function decorIssue(b: BranchState, item: DecorDef, p: Pt, skip = -1): SpotIssue | null {
  const room = decorRoomAt(b, p);
  if (!room) return "room";
  if (item.place !== "any" && item.place !== roomPlace(room)) return "place";
  const r = ROOM_BY_ID[room].rect;
  const rad = item.radius;
  if (p.x - rad < r.x0 + 0.15 || p.x + rad > r.x1 - 0.15 || p.y - rad < r.y0 + 0.15 || p.y + rad > r.y1 - 0.15) return "wall";
  const me: Rect = { x0: p.x - rad, y0: p.y - rad, x1: p.x + rad, y1: p.y + rad };
  // furniture first: "something is already there" is the clearer reason when both apply
  if (room !== "garden" && tablesFor(b, room).some((t) => overlaps(me, tableRect(t)))) return "overlap";
  if (walkways(b, room).some((w) => overlaps(me, w))) return "walkway";
  const blockers: Blocker[] = [...FIXED_PROPS[room]];
  if (room === "dining") blockers.push(...INTERIOR_PLANTS.filter((pl) => level(b, "interior") >= pl.level));
  (b.look?.decor ?? []).forEach((d, i) => {
    const def = DECOR_BY_ID[d.id];
    if (i !== skip && def) blockers.push({ x: d.x, y: d.y, r: def.radius });
  });
  if (blockers.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + rad - 1e-6)) return "overlap";
  return null;
}

/** Placed decor that still fits (an upgrade can add a table where an item stood). */
export function validDecor(b: BranchState, look: BranchLook | undefined = b.look): BranchLook["decor"] {
  const kept: NonNullable<BranchLook["decor"]>[number][] = [];
  for (const d of look?.decor ?? []) {
    const def = DECOR_BY_ID[d.id];
    if (!def) continue;
    const probe: BranchState = { ...b, look: { ...look, decor: kept } };
    if (decorIssue(probe, def, d) === null) kept.push(d);
  }
  return kept;
}
