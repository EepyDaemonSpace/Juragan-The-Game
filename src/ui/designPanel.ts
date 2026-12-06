/**
 * The Design panel (design/GAME_DESIGN.md): pick a room, then its floor, wall
 * paint, furniture set, stove finish, layout or decor. Opening it starts a
 * renovation (the scene pauses service); taps on the restaurant are handled by
 * the scene with the tool chosen here.
 */

import {
  DECOR_BY_ID,
  DECOR_ITEMS,
  FLOOR_STYLES,
  FURNITURE_SETS,
  STOVE_FINISHES,
  WALL_STYLES,
  ambienceBonus,
  decorCharm,
  finishFor,
  floorFor,
  furnitureFor,
  roomPlace,
  wallFor,
  type BranchLook,
  type DecorRoom,
  type DesignRoom,
  type FloorStyleDef,
  type StyleKind,
  type TableRoom,
} from "@game/tycoon/designCatalog";
import { DECOR_REFUND, styleOwned } from "@game/tycoon/design";
import { ROOM_BY_ID, roomExists } from "@game/tycoon/layout";
import { formatMoney } from "@game/tycoon/format";
import { repLevel } from "@game/tycoon/progression";
import type { GameState } from "@game/tycoon/state";
import { S, fmt, lang } from "@i18n/tycoon";
import { useTycoon } from "@state/tycoon-store";
import { playSfx } from "../audio/soundscape";
import { emit, on, type DesignPick, type DesignTool } from "./bus";
import { icon } from "./icons";
import { previewSrc } from "./previews";
import { importSignature } from "@game/tycoon/signatureSharing";

type PanelRoom = DesignRoom | "garden";
type Section = "floor" | "wall" | "furniture" | "finish" | "layout" | "decor" | "signature";

const ROOMS: readonly PanelRoom[] = ["dining", "kitchen", "vip", "terrace", "garden"];
const SECTIONS: Readonly<Record<PanelRoom, readonly Section[]>> = {
  kitchen: ["floor", "wall", "finish", "layout"],
  dining: ["decor", "floor", "wall", "furniture", "layout", "signature"],
  vip: ["decor", "floor", "wall", "furniture", "layout", "signature"],
  terrace: ["decor", "floor", "furniture", "layout", "signature"],
  garden: ["decor", "signature"],
};

const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

/** A CSS background that hints at a floor pattern. */
function floorSwatch(f: FloorStyleDef): string {
  const [a, b, c = b] = f.colors.map((v) => hex(v ?? 0));
  switch (f.pattern) {
    case "check":
    case "carpet":
      return `conic-gradient(${a} 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0) 0 0 / 50% 50%`;
    case "plank":
    case "bamboo":
      return `repeating-linear-gradient(90deg, ${a} 0 8px, ${b} 8px 10px)`;
    case "speckle":
    case "grass":
      return `radial-gradient(${b} 1.5px, transparent 2px) 0 0 / 7px 7px, radial-gradient(${c} 1.5px, transparent 2px) 3px 4px / 9px 9px, ${a}`;
    case "tegel":
    case "batik":
      return `radial-gradient(circle, ${c} 0 12%, ${b} 13% 30%, transparent 31%) 0 0 / 50% 50%, ${a}`;
    case "marble":
      return `linear-gradient(120deg, transparent 45%, ${c} 46% 48%, transparent 49%), conic-gradient(${a} 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0) 0 0 / 100% 100%`;
    case "brick":
    case "stone":
      return `linear-gradient(${b} 2px, transparent 2px) 0 0 / 100% 10px, linear-gradient(90deg, ${b} 2px, transparent 2px) 0 0 / 14px 100%, ${a}`;
  }
}

interface Tile {
  readonly node: HTMLButtonElement;
  readonly refresh: (g: GameState) => void;
}

export interface DesignHost {
  /** Collapse the panel to a slim bar so the restaurant can be seen and tapped. */
  setPeek(on: boolean): void;
}

export class DesignPanel {
  private body: HTMLElement | null = null;
  private room: PanelRoom = "dining";
  private section: Section = "decor";
  private tool: DesignTool = { kind: "arrange" };
  private pick: DesignPick | null = null;
  private tiles: Tile[] = [];
  private offPick: (() => void) | null = null;

  constructor(private readonly host: DesignHost) {}

  get active(): boolean {
    return this.body !== null;
  }

  /** Render into the panel body and start renovating. */
  mount(body: HTMLElement): void {
    this.body = body;
    this.pick = null;
    this.offPick?.();
    this.offPick = on("design-pick", ({ pick }) => {
      this.pick = pick;
      this.renderContext();
      this.host.setPeek(pick !== null || this.tool.kind === "place");
    });
    emit("design-mode", { on: true });
    const g = useTycoon.getState().game;
    if (!this.roomBuilt(g, this.room)) this.room = ROOMS.find((r) => this.roomBuilt(g, r)) ?? "dining";
    if (!SECTIONS[this.room].includes(this.section)) this.section = SECTIONS[this.room][0] ?? "floor";
    this.setTool({ kind: "arrange" });
    this.render();
  }

  /** Stop renovating (the scene restarts service). */
  unmount(): void {
    if (!this.body) return;
    this.body = null;
    this.tiles = [];
    this.offPick?.();
    this.offPick = null;
    this.host.setPeek(false);
    emit("design-mode", { on: false });
  }

  refresh(g: GameState): void {
    if (!this.body) return;
    for (const t of this.tiles) t.refresh(g);
    const b = g.branches[g.activeBranch];
    const charm = decorCharm(b?.look);
    const pct = (ambienceBonus(charm) * 100).toLocaleString(lang() === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 1 });
    const amb = this.body.querySelector("[data-dz-ambience]");
    const text = `${fmt(S().design.charm, { n: charm })} · ${fmt(S().design.ambienceBonus, { pct })}`;
    if (amb && amb.textContent !== text) amb.textContent = text;
  }

  /** Handle a click inside the panel; true when it was a design action. */
  onClick(target: HTMLElement): boolean {
    const action = target.dataset.action ?? "";
    if (!action.startsWith("design-")) return false;
    const store = useTycoon.getState();
    const id = target.dataset.id ?? "";
    switch (action) {
      case "design-room":
        playSfx("click");
        this.room = id as PanelRoom;
        if (!SECTIONS[this.room].includes(this.section)) this.section = SECTIONS[this.room][0] ?? "floor";
        this.setTool({ kind: "arrange" });
        this.render();
        break;
      case "design-section":
        playSfx("click");
        this.section = id as Section;
        this.setTool({ kind: "arrange" });
        this.render();
        break;
      case "design-style": {
        const kind = target.dataset.kind as StyleKind;
        const room = this.room as DesignRoom;
        const g = store.game;
        if (!styleOwned(g, kind, id)) {
          if (!store.buyStyle(kind, id)) break;
          playSfx("cashier");
        } else {
          playSfx("click");
        }
        store.applyStyle(room, kind, id);
        break;
      }
      case "design-decor": {
        const same = this.tool.kind === "place" && this.tool.decor === id;
        playSfx("click");
        this.setTool(same ? { kind: "arrange" } : { kind: "place", decor: id as keyof typeof DECOR_BY_ID });
        break;
      }
      case "design-reset":
        if (store.resetLayout(this.room as DesignRoom)) playSfx("build");
        break;
      case "design-remove":
        if (this.pick?.kind === "decor" && store.removeDecor(this.pick.index)) {
          playSfx("tip");
          emit("design-clear", {});
        }
        break;
      case "design-cancel":
        playSfx("close");
        if (this.pick) emit("design-clear", {});
        else this.setTool({ kind: "arrange" });
        break;
      case "design-save-signature": {
        const input = this.body?.querySelector("#dz-sig-name") as HTMLInputElement;
        const name = input?.value.trim();
        if (name && store.saveSignature(name)) {
          playSfx("build");
          input.value = "";
        }
        break;
      }
      case "design-apply-signature": {
        const code = target.dataset.code ?? "";
        if (code && store.applySignature(code)) playSfx("build");
        break;
      }
      case "design-delete-signature": {
        const code = target.dataset.code ?? "";
        if (code && store.deleteSignature(code)) playSfx("tip");
        break;
      }
      case "design-copy-code": {
        const code = target.dataset.code ?? "";
        if (code) {
          navigator.clipboard.writeText(code);
          playSfx("click");
        }
        break;
      }
      case "design-import-signature": {
        const input = this.body?.querySelector("#dz-sig-import") as HTMLInputElement;
        const code = input?.value.trim();
        if (code) {
          const result = importSignature(code);
          if (result.ok) {
            store.applySignature(code);
            playSfx("tip");
            input.value = "";
          } else {
            playSfx("deny");
          }
        }
        break;
      }
      default:
        return false;
    }
    return true;
  }

  // ---------------------------------------------------------------- render

  private roomBuilt(g: GameState, room: PanelRoom): boolean {
    const b = g.branches[g.activeBranch];
    return Boolean(b) && roomExists(b ?? { lots: 0, facilities: {}, chefs: 0, waiters: 0 }, ROOM_BY_ID[room]);
  }

  private setTool(tool: DesignTool): void {
    this.tool = tool;
    emit("design-tool", { tool });
    this.host.setPeek(tool.kind === "place" || this.pick !== null);
    this.renderContext();
    for (const t of this.tiles) t.refresh(useTycoon.getState().game);
  }

  private render(): void {
    const body = this.body;
    if (!body) return;
    const s = S().design;
    const g = useTycoon.getState().game;
    this.tiles = [];
    body.innerHTML = `
      <div class="dz-context" data-dz-context></div>
      <p class="dz-ambience">${icon("star")}<span>${escapeHtml(s.ambience)}</span><b data-dz-ambience></b></p>
      <div class="dz-rooms" role="group">${ROOMS.map((r) => {
        const built = this.roomBuilt(g, r);
        return `<button type="button" class="dz-chip ${r === this.room ? "is-on" : ""}" data-action="design-room" data-id="${r}" ${built ? "" : "disabled"} aria-pressed="${r === this.room}">${escapeHtml(s.room[r])}</button>`;
      }).join("")}</div>
      <div class="dz-sections" role="tablist">${SECTIONS[this.room]
        .map(
          (sec) =>
            `<button type="button" role="tab" class="dz-tab ${sec === this.section ? "is-on" : ""}" data-action="design-section" data-id="${sec}" aria-selected="${sec === this.section}">${escapeHtml(s.tab[sec])}</button>`,
        )
        .join("")}</div>
      <div class="dz-catalog" data-dz-catalog></div>`;
    const catalog = body.querySelector("[data-dz-catalog]") as HTMLElement;
    if (!this.roomBuilt(g, this.room)) {
      catalog.innerHTML = `<p class="hud-note">${escapeHtml(s.noTables)}</p>`;
    } else if (this.section === "layout") {
      this.renderLayout(catalog);
    } else if (this.section === "decor") {
      this.renderDecor(catalog);
    } else if (this.section === "signature") {
      this.renderSignature(catalog);
    } else {
      this.renderStyles(catalog);
    }
    this.renderContext();
    this.refresh(g);
  }

  private renderStyles(catalog: HTMLElement): void {
    const s = S().design;
    const room = this.room as DesignRoom;
    const kind = this.section as StyleKind;
    const grid = document.createElement("div");
    grid.className = "dz-grid";
    const add = (id: string, name: string, swatch: string, price: number, rep: number, inUse: (g: GameState) => boolean): void => {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "dz-tile";
      node.dataset.action = "design-style";
      node.dataset.kind = kind;
      node.dataset.id = id;
      node.innerHTML = `<span class="dz-swatch" style="background:${swatch}"></span><b>${escapeHtml(name)}</b><small data-dz-price></small>`;
      const priceEl = node.querySelector("[data-dz-price]") as HTMLElement;
      grid.append(node);
      this.tiles.push({
        node,
        refresh: (g) => {
          const owned = styleOwned(g, kind, id);
          const using = inUse(g);
          const locked = !owned && repLevel(g.lifetimeEarned) < rep;
          const poor = !owned && !locked && g.money < price;
          node.classList.toggle("is-on", using);
          node.classList.toggle("is-locked", locked);
          node.classList.toggle("is-poor", poor);
          node.disabled = locked || poor;
          node.setAttribute("aria-pressed", String(using));
          const label = using ? s.inUse : owned ? s.use : locked ? fmt(s.needRep, { n: rep }) : `${s.buy} · ${formatMoney(price)}`;
          if (priceEl.textContent !== label) priceEl.textContent = label;
        },
      });
    };
    const look = (): ReturnType<typeof useTycoon.getState>["game"]["branches"][keyof ReturnType<typeof useTycoon.getState>["game"]["branches"]] =>
      useTycoon.getState().game.branches[useTycoon.getState().game.activeBranch];
    if (kind === "floor") {
      for (const f of FLOOR_STYLES.filter((x) => x.place === roomPlace(room))) {
        add(f.id, s.floor[f.id], floorSwatch(f), f.price, f.rep, () => floorFor(look()?.look, room).id === f.id);
      }
    } else if (kind === "wall") {
      for (const w of WALL_STYLES) {
        add(w.id, s.wall[w.id], `linear-gradient(${hex(w.cap)} 0 16%, ${hex(w.inner)} 16% 68%, ${hex(w.wainscot)} 68%)`, w.price, w.rep, () => wallFor(look()?.look, room).id === w.id);
      }
    } else if (kind === "furniture") {
      for (const f of FURNITURE_SETS) {
        add(
          f.id,
          s.furniture[f.id],
          `radial-gradient(circle at 50% 46%, ${hex(f.top)} 0 30%, ${hex(f.leg)} 31% 36%, ${hex(f.seat)} 37% 100%)`,
          f.price,
          f.rep,
          () => furnitureFor(look()?.look, room as TableRoom).id === f.id,
        );
      }
    } else {
      for (const f of STOVE_FINISHES) {
        add(f.id, s.finish[f.id], `linear-gradient(#3c4148 0 22%, ${hex(f.body)} 22%)`, f.price, f.rep, () => finishFor(look()?.look).id === f.id);
      }
    }
    catalog.append(grid);
  }

  private renderDecor(catalog: HTMLElement): void {
    const s = S().design;
    const room = this.room as DecorRoom;
    const grid = document.createElement("div");
    grid.className = "dz-grid dz-grid--decor";
    for (const d of DECOR_ITEMS.filter((x) => x.place === "any" || x.place === roomPlace(room))) {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "dz-tile dz-tile--decor";
      node.dataset.action = "design-decor";
      node.dataset.id = d.id;
      const src = previewSrc(d.asset);
      node.innerHTML = `<span class="dz-thumb">${src ? `<img src="${src}" alt="" />` : ""}</span><b>${escapeHtml(s.decor[d.id])}</b><small class="dz-charm">+${d.charm} ${icon("star")}</small><small data-dz-price></small>`;
      const priceEl = node.querySelector("[data-dz-price]") as HTMLElement;
      grid.append(node);
      this.tiles.push({
        node,
        refresh: (g) => {
          const picked = this.tool.kind === "place" && this.tool.decor === d.id;
          const locked = repLevel(g.lifetimeEarned) < d.rep;
          const poor = !locked && g.money < d.price;
          node.classList.toggle("is-on", picked);
          node.classList.toggle("is-locked", locked);
          node.classList.toggle("is-poor", poor);
          node.disabled = locked || (poor && !picked);
          node.setAttribute("aria-pressed", String(picked));
          const label = locked ? fmt(s.needRep, { n: d.rep }) : formatMoney(d.price);
          if (priceEl.textContent !== label) priceEl.textContent = label;
        },
      });
    }
    catalog.append(grid);
    const hint = document.createElement("p");
    hint.className = "hud-note";
    hint.textContent = s.tapDecor;
    catalog.append(hint);
  }

  private renderLayout(catalog: HTMLElement): void {
    const s = S().design;
    catalog.innerHTML = `<p class="hud-note">${escapeHtml(this.room === "kitchen" ? s.tapStove : s.tapTable)}</p>
      <button type="button" class="btn btn--ghost dz-reset" data-action="design-reset">${escapeHtml(s.reset)}</button>`;
  }

  private renderSignature(catalog: HTMLElement): void {
    const s = S().design;
    const g = useTycoon.getState().game;
    const signatures = g.signatures ?? [];

    // Current branch's look for saving
    const b = g.branches[g.activeBranch];
    const currentLook = b?.look;

    // Save new signature form
    const saveForm = document.createElement("div");
    saveForm.className = "dz-save-form";
    saveForm.innerHTML = `
      <h4>${escapeHtml(s.saveSignature ?? "Save Look")}</h4>
      <div class="dz-name-input">
        <input type="text" id="dz-sig-name" maxlength="24" placeholder="${escapeHtml(s.signatureNamePlaceholder ?? "My Kemang Warm")}" />
        <button type="button" class="btn" data-action="design-save-signature" ${!currentLook ? "disabled" : ""}>${escapeHtml(s.save ?? "Save")}</button>
      </div>
    `;
    catalog.append(saveForm);

    // Import signature form
    const importForm = document.createElement("div");
    importForm.className = "dz-save-form";
    importForm.innerHTML = `
      <h4>${escapeHtml(s.importSignature ?? "Import Look")}</h4>
      <div class="dz-name-input">
        <input type="text" id="dz-sig-import" maxlength="128" placeholder="${escapeHtml(s.signatureCodePlaceholder ?? "Paste code here")}" />
        <button type="button" class="btn" data-action="design-import-signature">${escapeHtml(s.import ?? "Import")}</button>
      </div>
    `;
    catalog.append(importForm);

    // List of saved signatures
    const list = document.createElement("div");
    list.className = "dz-sig-list";

    if (signatures.length === 0) {
      list.innerHTML = `<p class="hud-note">${escapeHtml(s.noSignatures ?? "No saved looks yet. Create one above!")}</p>`;
    } else {
      for (const sig of signatures) {
        const card = document.createElement("div");
        card.className = "dz-sig-card";
        const preview = this.renderSignaturePreview(sig.look);
        card.innerHTML = `
          <div class="dz-sig-preview">${preview}</div>
          <div class="dz-sig-info">
            <b>${escapeHtml(sig.name)}</b>
            <small>Code: <code>${sig.code}</code></small>
            <small>${new Date(sig.createdAt).toLocaleDateString(lang() === "id" ? "id-ID" : "en-US")}</small>
          </div>
          <div class="dz-sig-actions">
            <button type="button" class="btn btn--ghost" data-action="design-copy-code" data-code="${sig.code}" title="${escapeHtml(s.copyCode ?? "Copy code")}">${icon("copy")}</button>
            <button type="button" class="btn btn--ghost" data-action="design-apply-signature" data-code="${sig.code}">${escapeHtml(s.apply ?? "Apply")}</button>
            <button type="button" class="btn btn--ghost" data-action="design-delete-signature" data-code="${sig.code}">${icon("trash")}</button>
          </div>
        `;
        list.append(card);
      }
    }
    catalog.append(list);
  }

  private renderSignaturePreview(look: BranchLook): string {
    // Mini preview showing floor, wall, furniture colors
    const diningFloor = floorFor(look, "dining");
    const diningWall = wallFor(look, "dining");
    const diningFurniture = furnitureFor(look, "dining");
    const kitchenFinish = finishFor(look);

    const floorBg = this.floorSwatchForPreview(diningFloor);
    const wallBg = `linear-gradient(${diningWall.cap.toString(16).padStart(6, "0")} 0 16%, ${diningWall.inner.toString(16).padStart(6, "0")} 16% 68%, ${diningWall.wainscot.toString(16).padStart(6, "0")} 68%)`;
    const furnitureBg = `radial-gradient(circle at 50% 46%, ${diningFurniture.top.toString(16).padStart(6, "0")} 0 30%, ${diningFurniture.leg.toString(16).padStart(6, "0")} 31% 36%, ${diningFurniture.seat.toString(16).padStart(6, "0")} 37% 100%)`;
    const finishBg = `linear-gradient(#3c4148 0 22%, ${kitchenFinish.body.toString(16).padStart(6, "0")} 22%)`;

    return `
      <div class="dz-preview-row" title="${S().design.tab.floor}">
        <span class="dz-preview-swatch" style="background:${floorBg}"></span>
      </div>
      <div class="dz-preview-row" title="${S().design.tab.wall}">
        <span class="dz-preview-swatch" style="background:${wallBg}"></span>
      </div>
      <div class="dz-preview-row" title="${S().design.tab.furniture}">
        <span class="dz-preview-swatch" style="background:${furnitureBg}"></span>
      </div>
      <div class="dz-preview-row" title="${S().design.tab.finish}">
        <span class="dz-preview-swatch" style="background:${finishBg}"></span>
      </div>
    `;
  }

  private floorSwatchForPreview(f: FloorStyleDef): string {
    const [a = "#d8d2c4", b = a, c = b] = f.colors.map((v) => `#${(v ?? 0).toString(16).padStart(6, "0")}`);
    switch (f.pattern) {
      case "check":
      case "carpet":
        return `conic-gradient(${a} 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0) 0 0 / 50% 50%`;
      case "plank":
      case "bamboo":
        return `repeating-linear-gradient(90deg, ${a} 0 8px, ${b} 8px 10px)`;
      case "speckle":
      case "grass":
        return `radial-gradient(${b} 1.5px, transparent 2px) 0 0 / 7px 7px, radial-gradient(${c} 1.5px, transparent 2px) 3px 4px / 9px 9px, ${a}`;
      case "tegel":
      case "batik":
        return `radial-gradient(circle, ${c} 0 12%, ${b} 13% 30%, transparent 31%) 0 0 / 50% 50%, ${a}`;
      case "marble":
        return `linear-gradient(120deg, transparent 45%, ${c} 46% 48%, transparent 49%), conic-gradient(${a} 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0) 0 0 / 100% 100%`;
      case "brick":
      case "stone":
        return `linear-gradient(${b} 2px, transparent 2px) 0 0 / 100% 10px, linear-gradient(90deg, ${b} 2px, transparent 2px) 0 0 / 14px 100%, ${a}`;
      default:
        return a;
    }
  }

  /** The bar that says what a tap on the restaurant will do now. */
  private renderContext(): void {
    const box = this.body?.querySelector("[data-dz-context]");
    if (!box) return;
    const s = S().design;
    let text = s.renovating;
    const buttons: string[] = [];
    if (this.pick) {
      const g = useTycoon.getState().game;
      const placed = this.pick.kind === "decor" ? g.branches[g.activeBranch]?.look?.decor?.[this.pick.index] : undefined;
      const what = placed ? s.decor[placed.id] : this.pick.kind === "stove" ? s.stoveName : s.tableName;
      const how = this.pick.kind === "stove" ? s.tapStove : this.pick.kind === "table" ? s.tapTable : fmt(s.tapPlace, { name: what });
      text = `${fmt(s.picked, { name: what })} — ${how}`;
      if (placed) {
        const refund = Math.round((DECOR_BY_ID[placed.id]?.price ?? 0) * DECOR_REFUND);
        buttons.push(`<button type="button" class="btn btn--ghost" data-action="design-remove">${escapeHtml(s.takeBack)} +${escapeHtml(formatMoney(refund))}</button>`);
      }
      buttons.push(`<button type="button" class="btn btn--ghost" data-action="design-cancel" aria-label="${escapeHtml(S().ui.closePanel)}">${icon("close")}</button>`);
    } else if (this.tool.kind === "place") {
      text = fmt(s.tapPlace, { name: s.decor[this.tool.decor] });
      buttons.push(`<button type="button" class="btn btn--ghost" data-action="design-cancel" aria-label="${escapeHtml(S().ui.closePanel)}">${icon("close")}</button>`);
    }
    buttons.push(`<button type="button" class="btn" data-action="close">${escapeHtml(s.done)}</button>`);
    box.innerHTML = `<p>${icon("build")}<span>${escapeHtml(text)}</span></p><div class="dz-context__actions">${buttons.join("")}</div>`;
  }
}
