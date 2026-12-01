import { describe, expect, it } from "vitest";
import { ART_IDS, art, hasArt } from "../../src/ui/art";
import { ICON_NAMES, icon } from "../../src/ui/icons";
import { BRANCHES, DISHES, FACILITIES, STAFF } from "../../src/game/tycoon/data";
import { SHOP_ITEMS } from "../../src/game/tycoon/shop";

/** Markup that would draw nothing or draw garbage. */
const BROKEN = /undefined|NaN|Infinity|\$\{/;

describe("illustration coverage", () => {
  it("every facility, dish, location, staff role and shop item has art", () => {
    const ids = [
      ...FACILITIES.map((f) => f.id),
      ...DISHES.map((d) => d.id),
      ...BRANCHES.map((b) => b.id),
      ...Object.keys(STAFF),
      ...SHOP_ITEMS.map((i) => i.id),
    ];
    const missing = ids.filter((id) => !hasArt(id));
    expect(missing).toEqual([]);
  });

  it("the HUD-only pieces exist", () => {
    for (const id of ["gift", "coins", "pria", "wanita", "plot", "flag", "coin"]) expect(hasArt(id)).toBe(true);
  });

  it("does not treat inherited keys as art", () => {
    expect(hasArt("toString")).toBe(false);
  });
});

describe("svg markup", () => {
  it("every illustration is a decorative 32×32 svg with clean values", () => {
    for (const id of ART_IDS) {
      const svg = art(id);
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain('viewBox="0 0 32 32"');
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).not.toMatch(BROKEN);
    }
  });

  it("every chrome icon is a decorative 24×24 svg in currentColor", () => {
    for (const n of ICON_NAMES) {
      const svg = icon(n);
      expect(svg).toContain('viewBox="0 0 24 24"');
      expect(svg).toContain('stroke="currentColor"');
      expect(svg).not.toMatch(BROKEN);
    }
  });
});
