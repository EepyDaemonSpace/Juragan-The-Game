import { describe, expect, it, vi } from "vitest";

// Phaser is only used for types and drawing at bake time; the specs themselves are plain data.
vi.mock("phaser", () => ({ default: {} }));

describe("remade art keeps the original footprints", () => {
  it("every remade building has the same footprint as the drawing it replaces", async () => {
    const kit = await import("../../src/render/kit");
    const fp = kit.FOOTPRINT as Map<string, { w: number; d: number }>;
    // capture the first drawings' footprints before the remade module overwrites them
    await import("../../src/render/jakarta");
    await import("../../src/render/landmarks");
    await import("../../src/render/vehicles");
    await import("../../src/render/life");
    const before = new Map([...fp].map(([k, v]) => [k, { ...v }]));
    const { COAST_ART } = await import("../../src/render/coastArt");
    const { GAMBIR_ART } = await import("../../src/render/gambirArt");
    const changed = [...COAST_ART, ...GAMBIR_ART].map((a) => a.key).filter((k) => {
      const old = before.get(k);
      const now = fp.get(k);
      return old !== undefined && now !== undefined && (old.w !== now.w || old.d !== now.d);
    });
    expect(changed).toEqual([]);
  });
});
