import { describe, expect, test } from "vitest";
import {
  passiveTipMultiplier,
  idleCapHours,
} from "../../src/game/upgrade-effects";

describe("passiveTipMultiplier", () => {
  test("no upgrades → 1.0", () => {
    expect(passiveTipMultiplier({})).toBe(1);
  });

  test("radio on adds 3%", () => {
    expect(passiveTipMultiplier({ radio: 1 })).toBeCloseTo(1.03);
  });

  test("pelayan adds 8% per level", () => {
    expect(passiveTipMultiplier({ pelayan: 2 })).toBeCloseTo(1.16);
  });

  test("dekorasi adds 5% per level", () => {
    expect(passiveTipMultiplier({ dekorasi: 3 })).toBeCloseTo(1.15);
  });

  test("all upgrades stack", () => {
    expect(
      passiveTipMultiplier({ radio: 1, pelayan: 3, dekorasi: 3 }),
    ).toBeCloseTo(1 + 0.03 + 0.24 + 0.15);
  });
});

describe("idleCapHours", () => {
  test("baseline 8h", () => {
    expect(idleCapHours({})).toBe(8);
  });

  test("radio adds 4h", () => {
    expect(idleCapHours({ radio: 1 })).toBe(12);
  });

  test("papan nama adds 2h per level, capped at 3 levels", () => {
    expect(idleCapHours({ papan_nama: 3 })).toBe(14);
    expect(idleCapHours({ papan_nama: 10 })).toBe(14);
  });

  test("capped at 16h", () => {
    expect(idleCapHours({ radio: 1, papan_nama: 20 })).toBe(16);
  });
});
