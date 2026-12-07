import { describe, expect, it } from "vitest";
import { COACH_IDS, parseSeen } from "../../src/ui/coach";

describe("first-time coach marks (GDD §3.7 U8a)", () => {
  it("reads the tips already seen, keeping only known panels", () => {
    expect([...parseSeen('["build","menu","nope"]')]).toEqual(["build", "menu"]);
  });

  it("shows every tip again when the stored value is missing or broken", () => {
    expect(parseSeen(null).size).toBe(0);
    expect(parseSeen("{oops").size).toBe(0);
    expect(parseSeen('{"build":true}').size).toBe(0);
  });

  it("has one tip per panel, each once", () => {
    expect(new Set(COACH_IDS).size).toBe(COACH_IDS.length);
  });
});
