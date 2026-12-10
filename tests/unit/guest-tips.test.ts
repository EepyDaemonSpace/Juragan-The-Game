/**
 * Guest type tips calculation tests (GDD §5.1, T2).
 */

import { describe, it, expect } from "vitest";
import { GUEST_TYPES } from "../../src/game/tycoon/guests";

describe("Tips by guest type (§5.1)", () => {
  it("VIP guests tip 25% (highest)", () => {
    expect(GUEST_TYPES.vip.tipChance).toBe(0.25);
  });

  it("office workers tip 6%", () => {
    expect(GUEST_TYPES.office.tipChance).toBe(0.06);
  });

  it("students tip 2% (lowest non-zero)", () => {
    expect(GUEST_TYPES.student.tipChance).toBe(0.02);
  });

  it("delivery orders never tip", () => {
    expect(GUEST_TYPES.delivery.tipChance).toBe(0);
  });

  it("family guests tip 8%", () => {
    expect(GUEST_TYPES.family.tipChance).toBe(0.08);
  });

  it("tourists tip 10%", () => {
    expect(GUEST_TYPES.tourist.tipChance).toBe(0.10);
  });

  it("foodie guests tip 12%", () => {
    expect(GUEST_TYPES.foodie.tipChance).toBe(0.12);
  });

  it("ojek guests tip 4%", () => {
    expect(GUEST_TYPES.ojek.tipChance).toBe(0.04);
  });

  it("begadang guests tip 4%", () => {
    expect(GUEST_TYPES.begadang.tipChance).toBe(0.04);
  });

  it("weighted average tip reflects guest mix", () => {
    // Sample calculation: if 50% office (6%) and 50% students (2%), avg = 4%
    const mix = { office: 0.5, student: 0.5 };
    const avgTip = Object.entries(mix).reduce((sum, [typeId, share]) => {
      const type = GUEST_TYPES[typeId as keyof typeof GUEST_TYPES];
      return sum + (type?.tipChance ?? 0) * share;
    }, 0);

    expect(avgTip).toBeCloseTo(0.04); // 4%
  });

  it("all guest types have party sizes defined", () => {
    for (const type of Object.values(GUEST_TYPES)) {
      expect(type.partySize).toBeDefined();
      expect(type.partySize.length).toBe(2);
      expect(type.partySize[0]).toBeGreaterThanOrEqual(1);
      expect(type.partySize[1]).toBeGreaterThanOrEqual(type.partySize[0]);
    }
  });
});
