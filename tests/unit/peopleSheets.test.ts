import { describe, expect, it } from "vitest";
import { sheetFrameRect } from "../../src/render/peopleSheets";

describe("sheetFrameRect", () => {
  it("reads a 4x4 sheet column by column", () => {
    // column 0 = first direction: idle, walkL, walkR, sit stacked downward
    expect(sheetFrameRect(0, 1024, 1024)).toEqual({ x: 0, y: 0, w: 256, h: 256 });
    expect(sheetFrameRect(3, 1024, 1024)).toEqual({ x: 0, y: 768, w: 256, h: 256 });
    // frame 4 starts the second column
    expect(sheetFrameRect(4, 1024, 1024)).toEqual({ x: 256, y: 0, w: 256, h: 256 });
    expect(sheetFrameRect(15, 1024, 1024)).toEqual({ x: 768, y: 768, w: 256, h: 256 });
  });

  it("floors cell size so no frame samples past the sheet edge", () => {
    const r = sheetFrameRect(15, 1020, 1023);
    expect(r).toEqual({ x: 765, y: 765, w: 255, h: 255 });
    expect(r.x + r.w).toBeLessThanOrEqual(1020);
    expect(r.y + r.h).toBeLessThanOrEqual(1023);
  });

  it("rejects frames outside 0-15", () => {
    expect(() => sheetFrameRect(16, 1024, 1024)).toThrow(RangeError);
    expect(() => sheetFrameRect(-1, 1024, 1024)).toThrow(RangeError);
    expect(() => sheetFrameRect(1.5, 1024, 1024)).toThrow(RangeError);
  });
});
