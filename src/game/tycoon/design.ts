/**
 * Restaurant customization actions (design/GAME_DESIGN.md §2). Each returns a
 * new game state or a reason it can't be done, like the other actions in
 * state.ts, so the store and HUD treat them the same way.
 */

import type { BranchId } from "./data";
import {
  DECOR_BY_ID,
  roomPlace,
  styleDef,
  styleKey,
  type BranchLook,
  type DecorId,
  type DesignRoom,
  type FloorId,
  type FurnitureId,
  type GridPt,
  type StyleKind,
  type TableRoom,
} from "./designCatalog";
import type { BranchState } from "./economy";
import {
  FLOOR_BY_ID,
  FURNITURE_BY_ID,
  INDOOR_ROOMS,
  WALL_BY_ID,
  FINISH_BY_ID,
} from "./designCatalog";
import { decorIssue, resolveStoves, snap, stoveIssue, tableIssue, tablesFor, stovesFor, validDecor } from "./layout";
import { repLevel } from "./progression";
import { fail, type ActionResult, type GameState } from "./state";
import { encodeSignature, type Signature } from "./designCatalog";

/** Share of a decor item's price returned when it is removed. */
export const DECOR_REFUND = 0.5;

function branch(s: GameState, id: BranchId): BranchState | undefined {
  return s.branches[id];
}

function withLook(s: GameState, id: BranchId, b: BranchState, look: BranchLook, cost = 0): GameState {
  return { ...s, money: s.money - cost, branches: { ...s.branches, [id]: { ...b, look } } };
}

/** Free starter styles and bought ones can be applied. */
export function styleOwned(s: GameState, kind: StyleKind, id: string): boolean {
  const def = styleDef(kind, id);
  return Boolean(def) && (def?.price === 0 || s.styles.includes(styleKey(kind, id)));
}

/** Buy a look once; it can then be used in every branch. */
export function buyStyle(s: GameState, kind: StyleKind, id: string): ActionResult {
  const def = styleDef(kind, id);
  if (!def) return fail("noItem");
  if (styleOwned(s, kind, id)) return fail("claimed");
  if (repLevel(s.lifetimeEarned) < def.rep) return fail("repLow", { rep: def.rep });
  if (s.money < def.price) return fail("noMoney");
  return { ok: true, state: { ...s, money: s.money - def.price, styles: [...s.styles, styleKey(kind, id)] } };
}

/** Use an owned look on one room of a branch. */
export function applyStyle(s: GameState, branchId: BranchId, room: DesignRoom, kind: StyleKind, id: string): ActionResult {
  const b = branch(s, branchId);
  if (!b) return fail("noBranch");
  if (!styleDef(kind, id)) return fail("noItem");
  if (!styleOwned(s, kind, id)) return fail("styleLocked");
  const look = b.look ?? {};
  switch (kind) {
    case "floor": {
      const f = FLOOR_BY_ID[id as FloorId];
      if (f.place !== roomPlace(room)) return fail("badSpot", { spot: "place" });
      return { ok: true, state: withLook(s, branchId, b, { ...look, floors: { ...look.floors, [room]: f.id } }) };
    }
    case "wall": {
      if (!INDOOR_ROOMS.includes(room)) return fail("badSpot", { spot: "place" });
      return { ok: true, state: withLook(s, branchId, b, { ...look, walls: { ...look.walls, [room]: WALL_BY_ID[id as keyof typeof WALL_BY_ID].id } }) };
    }
    case "furniture": {
      if (room === "kitchen") return fail("badSpot", { spot: "place" });
      return { ok: true, state: withLook(s, branchId, b, { ...look, furniture: { ...look.furniture, [room]: FURNITURE_BY_ID[id as FurnitureId].id } }) };
    }
    case "finish":
      return { ok: true, state: withLook(s, branchId, b, { ...look, finish: FINISH_BY_ID[id as keyof typeof FINISH_BY_ID].id }) };
  }
}

/** Slide table `index` of a room to a new spot on one of its rows (snapped). */
export function moveTable(s: GameState, branchId: BranchId, room: TableRoom, index: number, to: GridPt): ActionResult {
  const b = branch(s, branchId);
  if (!b) return fail("noBranch");
  const tables = tablesFor(b, room);
  if (index < 0 || index >= tables.length) return fail("noItem");
  const target = { x: snap(to.x), y: to.y };
  const issue = tableIssue(room, tables, index, target);
  if (issue) return fail("badSpot", { spot: issue });
  const next = tables.map((t, i) => (i === index ? target : t));
  const look = b.look ?? {};
  const moved: BranchState = { ...b, look: { ...look, tables: { ...look.tables, [room]: next } } };
  // decor that now sits on the table or its aisle goes back to the store (refunded in full: the player moved it)
  const kept = validDecor(moved) ?? [];
  const refund = (look.decor ?? []).filter((d) => !kept.includes(d)).reduce((sum, d) => sum + (DECOR_BY_ID[d.id]?.price ?? 0), 0);
  return { ok: true, state: withLook(s, branchId, b, { ...moved.look, decor: kept }, -refund) };
}

/** Slide stove `index` along the kitchen back wall (snapped). */
export function moveStove(s: GameState, branchId: BranchId, index: number, x: number): ActionResult {
  const b = branch(s, branchId);
  if (!b) return fail("noBranch");
  const stoves = stovesFor(b).map((p) => p.x);
  if (index < 0 || index >= stoves.length) return fail("noItem");
  const target = snap(x);
  const issue = stoveIssue(stoves, index, target);
  if (issue) return fail("badSpot", { spot: issue });
  const next = stoves.map((v, i) => (i === index ? target : v));
  return { ok: true, state: withLook(s, branchId, b, { ...(b.look ?? {}), stoves: resolveStoves(next.length, next) }) };
}

/** Buy and place one decor item at a free spot (snapped). */
export function placeDecor(s: GameState, branchId: BranchId, id: DecorId, at: GridPt): ActionResult {
  const b = branch(s, branchId);
  if (!b) return fail("noBranch");
  const def = DECOR_BY_ID[id];
  if (!def) return fail("noItem");
  if (repLevel(s.lifetimeEarned) < def.rep) return fail("repLow", { rep: def.rep });
  if (s.money < def.price) return fail("noMoney");
  const p = { x: snap(at.x), y: snap(at.y) };
  const issue = decorIssue(b, def, p);
  if (issue) return fail("badSpot", { spot: issue });
  const look = b.look ?? {};
  return { ok: true, state: withLook(s, branchId, b, { ...look, decor: [...(look.decor ?? []), { id, x: p.x, y: p.y }] }, def.price) };
}

/** Move a placed decor item to another free spot (free of charge). */
export function moveDecor(s: GameState, branchId: BranchId, index: number, at: GridPt): ActionResult {
  const b = branch(s, branchId);
  if (!b) return fail("noBranch");
  const decor = b.look?.decor ?? [];
  const d = decor[index];
  const def = d && DECOR_BY_ID[d.id];
  if (!d || !def) return fail("noItem");
  const p = { x: snap(at.x), y: snap(at.y) };
  const issue = decorIssue(b, def, p, index);
  if (issue) return fail("badSpot", { spot: issue });
  return { ok: true, state: withLook(s, branchId, b, { ...b.look, decor: decor.map((x, i) => (i === index ? { ...x, x: p.x, y: p.y } : x)) }) };
}

/** Take a decor item back; half its price is refunded. */
export function removeDecor(s: GameState, branchId: BranchId, index: number): ActionResult {
  const b = branch(s, branchId);
  if (!b) return fail("noBranch");
  const decor = b.look?.decor ?? [];
  const d = decor[index];
  if (!d) return fail("noItem");
  const refund = Math.round((DECOR_BY_ID[d.id]?.price ?? 0) * DECOR_REFUND);
  return { ok: true, state: withLook(s, branchId, b, { ...b.look, decor: decor.filter((_, i) => i !== index) }, -refund) };
}

/** Put a room's tables (or the kitchen's stoves) back where they started. */
export function resetLayout(s: GameState, branchId: BranchId, room: DesignRoom): ActionResult {
  const b = branch(s, branchId);
  if (!b) return fail("noBranch");
  const look = b.look ?? {};
  if (room === "kitchen") {
    const { stoves: _drop, ...rest } = look;
    return { ok: true, state: withLook(s, branchId, b, rest) };
  }
  const tables = { ...look.tables };
  delete tables[room];
  const next: BranchState = { ...b, look: { ...look, tables } };
  return { ok: true, state: withLook(s, branchId, b, { ...next.look, decor: validDecor(next) ?? [] }) };
}

/** Save the current branch's look as a named signature. */
export function saveSignature(s: GameState, branchId: BranchId, name: string): ActionResult {
  const b = branch(s, branchId);
  if (!b) return fail("noBranch");
  if (!b.look) return fail("noItem");
  if (s.signatures?.some((sig) => sig.name === name)) return fail("claimed");
  const look = b.look;
  const sig: Signature = {
    name,
    code: encodeSignature(look),
    look,
    createdAt: Date.now(),
  };
  return { ok: true, state: { ...s, signatures: [...(s.signatures ?? []), sig] } };
}

/**
 * Apply a signature to the current branch: every owned style, every saved table and stove
 * position that fits, and the decor (bought as placed). Rooms or items the branch doesn't
 * have are skipped. Each step builds on the state the previous one returned (A2-006), and
 * every table and stove is restored by index, not just the first (A2-007).
 */
export function applySignature(s: GameState, branchId: BranchId, code: string): ActionResult {
  if (!branch(s, branchId)) return fail("noBranch");
  const sig = s.signatures?.find((x) => x.code === code);
  if (!sig) return fail("noItem");
  const look = sig.look;
  let state = s;
  const step = (res: ActionResult): void => {
    if (res.ok) state = res.state;
  };

  for (const [room, id] of Object.entries(look.floors ?? {})) step(applyStyle(state, branchId, room as DesignRoom, "floor", id));
  for (const [room, id] of Object.entries(look.walls ?? {})) step(applyStyle(state, branchId, room as DesignRoom, "wall", id));
  for (const [room, id] of Object.entries(look.furniture ?? {})) step(applyStyle(state, branchId, room as TableRoom, "furniture", id));
  if (look.finish) step(applyStyle(state, branchId, "kitchen", "finish", look.finish));

  // tables: the saved spot for each table this branch has, kept only if the whole set is valid
  for (const [room, saved] of Object.entries(look.tables ?? {}) as [TableRoom, GridPt[]][]) {
    const b = branch(state, branchId);
    if (!b) break;
    const current = tablesFor(b, room);
    const next = current.map((t, i) => {
      const p = saved[i];
      // saved spots are kept exactly (default slots sit off the snap grid); validity is checked below
      return p ? { x: p.x, y: p.y } : t;
    });
    if (next.some((t, i) => tableIssue(room, next, i, t))) continue;
    const bLook = b.look ?? {};
    const moved: BranchState = { ...b, look: { ...bLook, tables: { ...bLook.tables, [room]: next } } };
    state = withLook(state, branchId, b, { ...moved.look, decor: validDecor(moved) ?? [] });
  }

  // stoves: every saved position that fits the stoves this branch has
  if (look.stoves) {
    const b = branch(state, branchId);
    if (b) {
      const n = stovesFor(b).length;
      const next = resolveStoves(n, look.stoves.slice(0, n));
      if (!next.some((x, i) => stoveIssue(next, i, x))) state = withLook(state, branchId, b, { ...(b.look ?? {}), stoves: next });
    }
  }

  for (const d of look.decor ?? []) step(placeDecor(state, branchId, d.id, { x: d.x, y: d.y }));
  return { ok: true, state };
}

/** Delete a saved signature. */
export function deleteSignature(s: GameState, code: string): ActionResult {
  const idx = s.signatures?.findIndex((sig) => sig.code === code) ?? -1;
  if (idx < 0) return fail("noItem");
  return { ok: true, state: { ...s, signatures: s.signatures!.filter((_, i) => i !== idx) } };
}
