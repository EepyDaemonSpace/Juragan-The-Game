/**
 * Design overlay manager: handles heatmaps, ghost previews, and visual feedback
 * during renovation mode in the RestaurantScene.
 */

import Phaser from "phaser";
import { useTycoon } from "@state/tycoon-store";
import { on } from "../ui/bus";
import { type DesignTool, type DesignPick } from "../ui/bus";
import {
  drawHeatmap,
  drawGhostPreview,
  createCharmSparkle,
  type HeatmapKind,
  type HeatmapConfig,
} from "./heatmap";
import { fromScreen } from "./iso";
import { tableIssue, stoveIssue, decorIssue, tablesFor, stovesFor, TABLE_ROWS } from "@game/tycoon/layout";
import { type TableRoom, type DecorId } from "@game/tycoon/designCatalog";
import { DECOR_BY_ID } from "@game/tycoon/designCatalog";
import { snap } from "@game/tycoon/layout";

export class DesignOverlay {
  private scene: Phaser.Scene;
  private heatmapGraphics: Phaser.GameObjects.Graphics | null = null;
  private ghostGraphics: Phaser.GameObjects.Graphics | null = null;
  private currentHeatmap: HeatmapKind = "off";
  private activeTool: DesignTool = { kind: "arrange" };
  private activePick: DesignPick | null = null;
  private unsubPick: (() => void) | null = null;
  private unsubTool: (() => void) | null = null;
  private unsubMode: (() => void) | null = null;
  private pointerMoveHandler: ((p: Phaser.Input.Pointer) => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /** Start renovation mode. */
  start(): void {
    this.unsubMode?.();
    this.unsubMode = on("design-mode", ({ on }) => {
      if (on) this.enable();
      else this.disable();
    });

    this.unsubTool?.();
    this.unsubTool = on("design-tool", ({ tool }) => {
      this.activeTool = tool;
      this.updateGhost();
    });

    this.unsubPick?.();
    this.unsubPick = on("design-pick", ({ pick }) => {
      this.activePick = pick;
      this.updateGhost();
    });

    // Listen for pointer move to update ghost position
    this.pointerMoveHandler = (p: Phaser.Input.Pointer) => {
      if (this.activeTool.kind === "place" || this.activePick) {
        this.updateGhost(p.worldX, p.worldY);
      }
    };
    this.scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.pointerMoveHandler);
  }

  /** Stop renovation mode. */
  stop(): void {
    this.unsubMode?.();
    this.unsubTool?.();
    this.unsubPick?.();
    if (this.pointerMoveHandler) {
      this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.pointerMoveHandler);
    }
    this.clearHeatmap();
    this.clearGhost();
  }

  /** Enable design overlay (renovation started). */
  private enable(): void {
    // Default to aisle heatmap when entering design mode
    this.setHeatmap("aisle");
  }

  /** Disable design overlay (renovation ended). */
  private disable(): void {
    this.setHeatmap("off");
    this.clearGhost();
  }

  /** Set active heatmap. */
  setHeatmap(kind: HeatmapKind): void {
    this.currentHeatmap = kind;
    this.redrawHeatmap();
  }

  /** Toggle heatmap kind (for UI button). */
  toggleHeatmap(kind: HeatmapKind): void {
    this.setHeatmap(this.currentHeatmap === kind ? "off" : kind);
  }

  /** Redraw current heatmap with latest branch state. */
  private redrawHeatmap(): void {
    this.clearHeatmap();
    if (this.currentHeatmap === "off") return;

    const g = useTycoon.getState().game;
    const branch = g.branches[g.activeBranch];
    if (!branch) return;

    const config: HeatmapConfig = {
      kind: this.currentHeatmap,
      branch,
    };
    this.heatmapGraphics = drawHeatmap(this.scene, config);
  }

  /** Clear heatmap graphics. */
  private clearHeatmap(): void {
    if (this.heatmapGraphics) {
      this.heatmapGraphics.destroy();
      this.heatmapGraphics = null;
    }
  }

  /** Update ghost preview at world coordinates. */
  private updateGhost(wx?: number, wy?: number): void {
    this.clearGhost();

    const g = useTycoon.getState().game;
    const branch = g.branches[g.activeBranch];
    if (!branch) return;

    // Determine target position
    let x = 0, y = 0;
    let valid = false;
    let kind: "table" | "stove" | "decor" = "table";
    let radius = 0.3;

    if (this.activePick) {
      // Moving an existing object
      if (this.activePick.kind === "table") {
        kind = "table";
        const tables = g.branches[g.activeBranch] ? tablesFor(g.branches[g.activeBranch]!, this.activePick.room) : [];
        const table = tables[this.activePick.index];
        if (table) { x = table.x; y = table.y; }
        if (wx !== undefined && wy !== undefined) {
          const gp = fromScreen(wx, wy);
          x = snap(gp.x);
          const roomRows = TABLE_ROWS[this.activePick.room as TableRoom];
          const foundRow = roomRows.find(row => Math.abs(row - gp.y) < 0.25);
          y = foundRow ?? gp.y;
          valid = tableIssue(this.activePick.room as TableRoom, tables, this.activePick.index, { x, y }) === null;
        }
      } else if (this.activePick.kind === "stove") {
        kind = "stove";
        const stoves = stovesFor(branch).map(p => p.x);
        const stove = stoves[this.activePick.index];
        if (stove !== undefined) { x = stove; y = 1.6; }
        if (wx !== undefined && wy !== undefined) {
          const gp = fromScreen(wx, wy);
          x = snap(gp.x);
          if (x !== undefined) {
            valid = stoveIssue(stoves, this.activePick.index, x) === null;
          }
        }
      } else if (this.activePick.kind === "decor") {
        kind = "decor";
        const decor = branch.look?.decor?.[this.activePick.index];
        if (decor) { x = decor.x; y = decor.y; radius = DECOR_BY_ID[decor.id]?.radius ?? 0.3; }
        if (wx !== undefined && wy !== undefined) {
          const gp = fromScreen(wx, wy);
          x = snap(gp.x);
          y = snap(gp.y);
          const def = decor && DECOR_BY_ID[decor.id];
          if (def) valid = decorIssue(branch, def, { x, y }, this.activePick.index) === null;
        }
      }
    } else if (this.activeTool.kind === "place") {
      // Placing new decor
      kind = "decor";
      if (wx !== undefined && wy !== undefined) {
        const gp = fromScreen(wx, wy);
        x = snap(gp.x);
        y = snap(gp.y);
        const def = DECOR_BY_ID[this.activeTool.decor as DecorId];
        radius = def?.radius ?? 0.3;
        if (def) valid = decorIssue(branch, def, { x, y }) === null;
      }
    } else {
      return; // No ghost needed
    }

    // Only draw if we have valid coordinates
    if (wx !== undefined || this.activePick) {
      this.ghostGraphics = drawGhostPreview(this.scene, kind, x, y, valid, radius);
    }
  }

  /** Clear ghost preview. */
  private clearGhost(): void {
    if (this.ghostGraphics) {
      this.ghostGraphics.destroy();
      this.ghostGraphics = null;
    }
  }

  /** Trigger charm sparkle at grid position. */
  sparkle(x: number, y: number): void {
    createCharmSparkle(this.scene, x, y);
  }

  /** Refresh heatmap (call when branch layout changes). */
  refresh(): void {
    this.redrawHeatmap();
  }
}