/**
 * Restaurant customization catalog: the looks a player can buy and apply to a
 * branch (floors, wall paint, furniture sets, stove finish) and the decor they
 * can place. Design contract: design/GAME_DESIGN.md.
 *
 * Leaf module (no runtime imports) so economy, layout and the renderer can all
 * read it without import cycles.
 */

/** Rooms whose look can be changed. */
export type DesignRoom = "kitchen" | "dining" | "vip" | "terrace";
/** Rooms with tables (furniture sets apply here). */
export type TableRoom = "dining" | "vip" | "terrace";
/** Rooms that take decor. */
export type DecorRoom = "dining" | "vip" | "terrace" | "garden";

export type FloorPattern = "check" | "plank" | "speckle" | "tegel" | "bamboo" | "marble" | "carpet" | "brick" | "stone" | "grass" | "batik";

export type FloorId =
  | "checker"
  | "kitchen_tile"
  | "carpet_red"
  | "deck"
  | "teraso"
  | "tegel"
  | "kayu"
  | "bambu"
  | "batik"
  | "marmer"
  | "bata"
  | "batu"
  | "rumput";

export type WallId = "krem" | "mint" | "langit" | "terakota" | "sage" | "mawar" | "arang";
export type FurnitureId = "warung" | "velvet" | "payung" | "rotan" | "bistro" | "jati" | "neon";
export type FinishId = "steel" | "tembaga" | "hitam" | "retro";
export type DecorId =
  | "pot_bunga"
  | "plant"
  | "kipas"
  | "lamp"
  | "lampion"
  | "bush"
  | "bangku"
  | "bookshelf"
  | "sofa"
  | "tree_round"
  | "gerobak"
  | "akuarium"
  | "gunungan";

/** Where a style or decor item may go. */
export type Place = "indoor" | "outdoor" | "any";

interface Priced {
  /** One-time price (styles) or price per item (decor), in rupiah. 0 = free starter. */
  readonly price: number;
  /** Reputation level needed to buy it. */
  readonly rep: number;
}

export interface FloorStyleDef extends Priced {
  readonly id: FloorId;
  readonly place: Exclude<Place, "any">;
  readonly pattern: FloorPattern;
  /** Base, accent (and optional detail) colours. */
  readonly colors: readonly [number, number, number?];
}

export interface WallStyleDef extends Priced {
  readonly id: WallId;
  readonly inner: number;
  readonly outer: number;
  readonly cap: number;
  readonly wainscot: number;
}

export interface FurnitureSetDef extends Priced {
  readonly id: FurnitureId;
  /** Existing baked assets for the starter sets; generated ones use ftable_/fchair_ keys. */
  readonly table: string;
  readonly chair: string;
  readonly top: number;
  readonly leg: number;
  readonly seat: number;
  readonly back: number;
}

export interface FinishDef extends Priced {
  readonly id: FinishId;
  readonly body: number;
  readonly asset: string;
}

export interface DecorDef extends Priced {
  readonly id: DecorId;
  readonly asset: string;
  readonly place: Place;
  /** Ambience points. */
  readonly charm: number;
  /** Footprint radius in metres. */
  readonly radius: number;
}

// ------------------------------------------------------------------ styles

export const FLOOR_STYLES: readonly FloorStyleDef[] = [
  // starters (each room's original look)
  { id: "checker", place: "indoor", pattern: "check", colors: [0xf6f0e3, 0xcdb791], price: 0, rep: 1 },
  { id: "kitchen_tile", place: "indoor", pattern: "check", colors: [0xe3e8ec, 0xc9d1d8], price: 0, rep: 1 },
  { id: "carpet_red", place: "indoor", pattern: "carpet", colors: [0xb23a48, 0xa3323f, 0xf0c04a], price: 0, rep: 1 },
  { id: "deck", place: "outdoor", pattern: "plank", colors: [0xc98b4e, 0xb87a40], price: 0, rep: 1 },
  // indoor
  { id: "teraso", place: "indoor", pattern: "speckle", colors: [0xe9e2d4, 0x9c8f7a, 0xc96f4a], price: 40_000, rep: 1 },
  { id: "kayu", place: "indoor", pattern: "plank", colors: [0xdcae78, 0xc6955f], price: 90_000, rep: 1 },
  { id: "tegel", place: "indoor", pattern: "tegel", colors: [0xf1e6cf, 0x5f8f6e, 0xc4573f], price: 120_000, rep: 2 },
  { id: "bambu", place: "indoor", pattern: "bamboo", colors: [0xe4cf8c, 0xc9b06a], price: 180_000, rep: 3 },
  { id: "batik", place: "indoor", pattern: "batik", colors: [0x6b4a33, 0xb98a4f, 0xf1dcae], price: 600_000, rep: 4 },
  { id: "marmer", place: "indoor", pattern: "marble", colors: [0xf4f1ec, 0xd8d2c8, 0xb9b0a3], price: 1_500_000, rep: 5 },
  // outdoor
  { id: "rumput", place: "outdoor", pattern: "grass", colors: [0x8fdc58, 0x7cc84a], price: 40_000, rep: 1 },
  { id: "bata", place: "outdoor", pattern: "brick", colors: [0xc9694a, 0xa9543a], price: 60_000, rep: 1 },
  { id: "batu", place: "outdoor", pattern: "stone", colors: [0xb7b2a8, 0x9a958b], price: 150_000, rep: 2 },
];

export const WALL_STYLES: readonly WallStyleDef[] = [
  { id: "krem", inner: 0xf6e7c8, outer: 0xe2c79c, cap: 0xf0a95b, wainscot: 0xd9b98a, price: 0, rep: 1 },
  { id: "mint", inner: 0xd8f0e3, outer: 0xb6dcc6, cap: 0x5fb38a, wainscot: 0x9ccfb3, price: 30_000, rep: 1 },
  { id: "langit", inner: 0xdcebfa, outer: 0xb9d3ee, cap: 0x4f8fe8, wainscot: 0xa3c3e6, price: 30_000, rep: 1 },
  { id: "terakota", inner: 0xf3d3c0, outer: 0xd99f80, cap: 0xb65432, wainscot: 0xc9805e, price: 30_000, rep: 1 },
  { id: "sage", inner: 0xe3e8d3, outer: 0xc4cda9, cap: 0x7f9460, wainscot: 0xaab68c, price: 40_000, rep: 2 },
  { id: "mawar", inner: 0xf8dfe4, outer: 0xebbcc6, cap: 0xd96a86, wainscot: 0xdea3b1, price: 40_000, rep: 2 },
  { id: "arang", inner: 0x5a5866, outer: 0x46444f, cap: 0xf0c04a, wainscot: 0x3a3842, price: 80_000, rep: 3 },
];

export const FURNITURE_SETS: readonly FurnitureSetDef[] = [
  // starters reuse the original baked art
  { id: "warung", table: "table_dining", chair: "booth", top: 0x5cc6b8, leg: 0x7b8591, seat: 0xd9484f, back: 24, price: 0, rep: 1 },
  { id: "velvet", table: "table_vip", chair: "vipchair", top: 0x6b3f2a, leg: 0xf0c04a, seat: 0x7b4bb7, back: 28, price: 0, rep: 1 },
  { id: "payung", table: "table_terrace", chair: "chair", top: 0xc98b4e, leg: 0x6d5038, seat: 0xb07a45, back: 18, price: 0, rep: 1 },
  // buyable sets: same shapes, new materials
  { id: "rotan", table: "ftable_rotan", chair: "fchair_rotan", top: 0xf3e2c0, leg: 0xb07a45, seat: 0xc9955a, back: 20, price: 80_000, rep: 1 },
  { id: "bistro", table: "ftable_bistro", chair: "fchair_bistro", top: 0xf6f6f2, leg: 0x2d2a3e, seat: 0x3fc1c9, back: 22, price: 150_000, rep: 2 },
  { id: "jati", table: "ftable_jati", chair: "fchair_jati", top: 0x6b3f2a, leg: 0x4a2a1a, seat: 0xe9d8b4, back: 26, price: 250_000, rep: 3 },
  { id: "neon", table: "ftable_neon", chair: "fchair_neon", top: 0x2d2a3e, leg: 0x9b6ae0, seat: 0xf07fb0, back: 22, price: 400_000, rep: 4 },
];

export const STOVE_FINISHES: readonly FinishDef[] = [
  { id: "steel", body: 0xc4ccd5, asset: "stove", price: 0, rep: 1 },
  { id: "hitam", body: 0x4a4d55, asset: "stove_hitam", price: 90_000, rep: 1 },
  { id: "tembaga", body: 0xd08a4f, asset: "stove_tembaga", price: 120_000, rep: 2 },
  { id: "retro", body: 0x9fd8c4, asset: "stove_retro", price: 150_000, rep: 2 },
];

// ------------------------------------------------------------------- decor

export const DECOR_ITEMS: readonly DecorDef[] = [
  { id: "pot_bunga", asset: "pot_bunga", place: "any", charm: 1, radius: 0.3, price: 15_000, rep: 1 },
  { id: "plant", asset: "plant", place: "any", charm: 1, radius: 0.35, price: 25_000, rep: 1 },
  { id: "bush", asset: "bush", place: "outdoor", charm: 1, radius: 0.45, price: 30_000, rep: 1 },
  { id: "kipas", asset: "kipas", place: "indoor", charm: 1, radius: 0.3, price: 45_000, rep: 1 },
  { id: "bangku", asset: "bangku", place: "outdoor", charm: 1, radius: 0.5, price: 50_000, rep: 1 },
  { id: "lamp", asset: "lamp", place: "indoor", charm: 2, radius: 0.3, price: 60_000, rep: 1 },
  { id: "lampion", asset: "lampion", place: "any", charm: 2, radius: 0.3, price: 80_000, rep: 2 },
  { id: "bookshelf", asset: "bookshelf", place: "indoor", charm: 2, radius: 0.55, price: 150_000, rep: 3 },
  { id: "sofa", asset: "sofa", place: "indoor", charm: 2, radius: 0.6, price: 220_000, rep: 3 },
  { id: "tree_round", asset: "tree_round", place: "outdoor", charm: 2, radius: 0.7, price: 300_000, rep: 3 },
  { id: "gerobak", asset: "gerobak", place: "any", charm: 3, radius: 0.7, price: 600_000, rep: 4 },
  { id: "akuarium", asset: "akuarium", place: "indoor", charm: 3, radius: 0.55, price: 1_200_000, rep: 5 },
  { id: "gunungan", asset: "gunungan", place: "indoor", charm: 3, radius: 0.45, price: 2_500_000, rep: 6 },
];

export const FLOOR_BY_ID = Object.fromEntries(FLOOR_STYLES.map((f) => [f.id, f])) as Readonly<Record<FloorId, FloorStyleDef>>;
export const WALL_BY_ID = Object.fromEntries(WALL_STYLES.map((w) => [w.id, w])) as Readonly<Record<WallId, WallStyleDef>>;
export const FURNITURE_BY_ID = Object.fromEntries(FURNITURE_SETS.map((f) => [f.id, f])) as Readonly<Record<FurnitureId, FurnitureSetDef>>;
export const FINISH_BY_ID = Object.fromEntries(STOVE_FINISHES.map((f) => [f.id, f])) as Readonly<Record<FinishId, FinishDef>>;
export const DECOR_BY_ID = Object.fromEntries(DECOR_ITEMS.map((d) => [d.id, d])) as Readonly<Record<DecorId, DecorDef>>;

// ------------------------------------------------------------- branch look

export interface DecorPlacement {
  readonly id: DecorId;
  readonly x: number;
  readonly y: number;
}

export interface GridPt {
  readonly x: number;
  readonly y: number;
}

/**
 * A branch's own look and layout. Every field is optional: anything missing
 * falls back to the room's original look and the default layout.
 */
export interface BranchLook {
  readonly floors?: Readonly<Partial<Record<DesignRoom, FloorId>>>;
  readonly walls?: Readonly<Partial<Record<DesignRoom, WallId>>>;
  readonly furniture?: Readonly<Partial<Record<TableRoom, FurnitureId>>>;
  readonly finish?: FinishId;
  /** Table centres per room, in table order (missing entries use defaults). */
  readonly tables?: Readonly<Partial<Record<TableRoom, readonly GridPt[]>>>;
  /** Stove x positions along the kitchen back wall, in stove order. */
  readonly stoves?: readonly number[];
  readonly decor?: readonly DecorPlacement[];
}

export const DEFAULT_FLOOR: Readonly<Record<DesignRoom, FloorId>> = {
  kitchen: "kitchen_tile",
  dining: "checker",
  vip: "carpet_red",
  terrace: "deck",
};

export const DEFAULT_FURNITURE: Readonly<Record<TableRoom, FurnitureId>> = {
  dining: "warung",
  vip: "velvet",
  terrace: "payung",
};

/** Rooms that are indoors (walls can be painted, indoor floors and decor apply). */
export const INDOOR_ROOMS: readonly DesignRoom[] = ["kitchen", "dining", "vip"];

export function roomPlace(room: DesignRoom | DecorRoom): Exclude<Place, "any"> {
  return room === "terrace" || room === "garden" ? "outdoor" : "indoor";
}

export function floorFor(look: BranchLook | undefined, room: DesignRoom): FloorStyleDef {
  return FLOOR_BY_ID[look?.floors?.[room] ?? DEFAULT_FLOOR[room]];
}

export function wallFor(look: BranchLook | undefined, room: DesignRoom): WallStyleDef {
  return WALL_BY_ID[look?.walls?.[room] ?? "krem"];
}

export function furnitureFor(look: BranchLook | undefined, room: TableRoom): FurnitureSetDef {
  return FURNITURE_BY_ID[look?.furniture?.[room] ?? DEFAULT_FURNITURE[room]];
}

export function finishFor(look: BranchLook | undefined): FinishDef {
  return FINISH_BY_ID[look?.finish ?? "steel"];
}

// ---------------------------------------------------------------- ambience

/** Cap of the decor price bonus. */
export const AMBIENCE_CAP = 0.15;
/** Charm at which the bonus reaches half its cap. */
export const AMBIENCE_HALF = 20;

export function decorCharm(look: BranchLook | undefined): number {
  return (look?.decor ?? []).reduce((sum, d) => sum + (DECOR_BY_ID[d.id]?.charm ?? 0), 0);
}

/** Price bonus from decor, with diminishing returns: 15% × charm / (charm + 20). */
export function ambienceBonus(charm: number): number {
  if (charm <= 0) return 0;
  return (AMBIENCE_CAP * charm) / (charm + AMBIENCE_HALF);
}

export function ambienceMult(look: BranchLook | undefined): number {
  return 1 + ambienceBonus(decorCharm(look));
}

// ---------------------------------------------------------- style catalog

export type StyleKind = "floor" | "wall" | "furniture" | "finish";

/** A style's key in GameState.styles, e.g. "floor:tegel". */
export function styleKey(kind: StyleKind, id: string): string {
  return `${kind}:${id}`;
}

export function styleDef(kind: StyleKind, id: string): (Priced & { readonly id: string }) | undefined {
  const table: Readonly<Record<string, Priced & { readonly id: string }>> =
    kind === "floor" ? FLOOR_BY_ID : kind === "wall" ? WALL_BY_ID : kind === "furniture" ? FURNITURE_BY_ID : FINISH_BY_ID;
  return Object.prototype.hasOwnProperty.call(table, id) ? table[id] : undefined;
}

/** A saved "signature look" the player can apply to any branch and share via code. */
export interface Signature {
  readonly name: string;
  /** 6-char base64url code for sharing. */
  readonly code: string;
  /** The look to apply. */
  readonly look: BranchLook;
  readonly createdAt: number;
}

/** Encode a BranchLook into a 6-char base64url code. */
export function encodeSignature(look: BranchLook): string {
  const json = JSON.stringify(look);
  let hash = 0;
  for (let i = 0; i < json.length; i++) {
    hash = ((hash << 5) - hash + json.charCodeAt(i)) | 0;
  }
  // Use hash + timestamp for uniqueness, then base64url encode first 6 chars
  const combined = `${hash.toString(36)}${Date.now().toString(36)}`;
  return combined.slice(0, 6).padEnd(6, "0");
}
