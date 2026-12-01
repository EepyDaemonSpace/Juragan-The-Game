import { describe, expect, it } from "vitest";
import { TEXT_SCALES, getTextScale, parseTextScale, setTextScale } from "../../src/ui/textScale";

describe("parseTextScale", () => {
  it("accepts only the offered sizes", () => {
    for (const s of TEXT_SCALES) expect(parseTextScale(String(s))).toBe(s);
  });

  it("falls back to normal for missing or bad values", () => {
    expect(parseTextScale(null)).toBe(1);
    expect(parseTextScale(undefined)).toBe(1);
    expect(parseTextScale("")).toBe(1);
    expect(parseTextScale("2")).toBe(1);
    expect(parseTextScale("huge")).toBe(1);
  });

  it("set/get is safe without a browser", () => {
    expect(() => setTextScale(1.3)).not.toThrow();
    expect(TEXT_SCALES).toContain(getTextScale());
  });
});
