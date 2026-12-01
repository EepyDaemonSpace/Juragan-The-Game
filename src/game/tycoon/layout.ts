/**
 * Restaurant plot layout in grid (tile) coordinates.
 *
 * Grid axes: gx grows toward screen bottom-right, gy toward bottom-left.
 * The plot spans gx [0,36) × gy [0,20). The street with the sidewalk where
 * guests arrive runs along gy ≈ 20.5 (front, bottom-left of the screen).
 */

import type { FacilityId, LotNumber } from "./data";
import { level, type BranchState } from "./economy";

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

export const PLOT: Rect = { x0: 0, y0: 0, x1: 36, y1: 20 };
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
  // Columns leave gx 18.5..20.5 clear for the VIP walkway.
  terrace: [
    { x: 15.6, y: 16.2 },
    { x: 22, y: 16.2 },
    { x: 15.6, y: 18.3 },
    { x: 22, y: 18.3 },
    { x: 17.6, y: 16.2 },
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
  return TABLE_SLOTS[room].slice(0, n);
}

export function seatsFor(b: BranchState): Seat[] {
  const seats: Seat[] = [];
  for (const room of ["dining", "vip", "terrace"] as const) {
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

export function stovesFor(b: BranchState): Pt[] {
  return STOVE_SLOTS.slice(0, Math.min(STOVE_SLOTS.length, level(b, "kitchen")));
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
