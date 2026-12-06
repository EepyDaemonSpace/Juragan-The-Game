import { describe, expect, it } from "vitest";
import { ART_IDS, art } from "../../src/ui/art";
import { ICON_HUES, ICON_NAMES, icon, type IconName } from "../../src/ui/icons";
import { BRANCHES, DISHES, FACILITIES, STAFF } from "../../src/game/tycoon/data";
import { SHOP_ITEMS } from "../../src/game/tycoon/shop";

/** Markup that would draw nothing or draw garbage. */
const BROKEN = /undefined|NaN|Infinity|\$\{/;

describe("item icon coverage", () => {
  it("every facility, dish, location, staff role and shop item has its own coloured icon", () => {
    const ids = [
      ...FACILITIES.map((f) => f.id),
      ...DISHES.map((d) => d.id),
      ...BRANCHES.map((b) => b.id),
      ...Object.keys(STAFF),
      ...SHOP_ITEMS.map((i) => i.id),
    ];
    const names: readonly string[] = ICON_NAMES;
    expect(ids.filter((id) => !names.includes(id))).toEqual([]);
    expect(ids.filter((id) => !ICON_HUES[id as IconName])).toEqual([]);
  });
});

describe("svg markup", () => {
  it("both owner portraits are decorative 32×32 svgs with clean values", () => {
    expect(ART_IDS).toEqual(["pria", "wanita"]);
    for (const id of ART_IDS) {
      const svg = art(id);
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain('viewBox="0 0 32 32"');
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).not.toMatch(BROKEN);
    }
  });

  it("every icon is a decorative 24×24 svg in currentColor", () => {
    for (const n of ICON_NAMES) {
      const svg = icon(n);
      expect(svg).toContain('viewBox="0 0 24 24"');
      expect(svg).toContain('stroke="currentColor"');
      expect(svg).not.toMatch(BROKEN);
    }
  });
});
