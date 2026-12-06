import { describe, expect, it } from "vitest";
import { peopleAssets, personFrame, walkFrame } from "../../src/render/people";

describe("person frames", () => {
  it("uses the right-facing sheet columns (front 4-7, back 12-15)", () => {
    expect([personFrame("idle", false), personFrame("walkL", false), personFrame("walkR", false), personFrame("sit", false)]).toEqual([4, 5, 6, 7]);
    expect([personFrame("idle", true), personFrame("walkL", true), personFrame("walkR", true), personFrame("sit", true)]).toEqual([12, 13, 14, 15]);
  });

  it("alternates walk frames by step phase", () => {
    expect([walkFrame(0, false), walkFrame(1, false), walkFrame(2, false)]).toEqual([5, 6, 5]);
    expect([walkFrame(0, true), walkFrame(1, true)]).toEqual([13, 14]);
  });

  it("bakes a fallback texture for every frame the scenes ask for", () => {
    const keys = new Set(peopleAssets().map((a) => a.key));
    const poses = ["idle", "walkL", "walkR", "sit"] as const;
    for (const away of [false, true]) for (const p of poses) expect(keys.has(`person_chef_0_${personFrame(p, away)}`)).toBe(true);
    for (let i = 0; i < 24; i++) expect(keys.has(`person_guest_${i}_${personFrame("idle", false)}`)).toBe(true);
  });
});
