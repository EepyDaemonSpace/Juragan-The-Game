import { describe, expect, test } from "vitest";
import {
  recordServe,
  pickRegularOrder,
  regularCount,
  REGULAR_THRESHOLD,
  type RegularsMap,
} from "../../src/game/regulars";

describe("regulars tracker", () => {
  test("3 successful serves flips archetype to regular", () => {
    let map: RegularsMap = {};
    let becameRegular = false;
    for (let i = 0; i < REGULAR_THRESHOLD; i++) {
      const r = recordServe(map, "anak_sekolah", "nasi_goreng");
      map = r.map;
      becameRegular = r.becameRegular;
    }
    expect(becameRegular).toBe(true);
    expect(map.anak_sekolah?.isRegular).toBe(true);
  });

  test("favoriteDish is sticky from first serve", () => {
    let map: RegularsMap = {};
    map = recordServe(map, "tukang_ojek", "nasi_goreng").map;
    map = recordServe(map, "tukang_ojek", "mie_goreng").map;
    expect(map.tukang_ojek?.favoriteDish).toBe("nasi_goreng");
  });

  test("papan bonus accelerates regular conversion", () => {
    let map: RegularsMap = {};
    const r1 = recordServe(map, "anak_sekolah", "nasi_goreng", 1);
    map = r1.map;
    const r2 = recordServe(map, "anak_sekolah", "nasi_goreng", 1);
    expect(r2.map.anak_sekolah?.serves).toBeGreaterThanOrEqual(REGULAR_THRESHOLD);
    expect(r2.map.anak_sekolah?.isRegular).toBe(true);
  });

  test("regularCount counts regulars only", () => {
    let map: RegularsMap = {};
    map = recordServe(map, "anak_sekolah", "nasi_goreng").map;
    expect(regularCount(map)).toBe(0);
    for (let i = 0; i < REGULAR_THRESHOLD; i++) {
      map = recordServe(map, "anak_sekolah", "nasi_goreng").map;
    }
    expect(regularCount(map)).toBe(1);
  });

  test("pickRegularOrder returns null for non-regular", () => {
    const map: RegularsMap = {};
    expect(pickRegularOrder(map, "anak_sekolah")).toBeNull();
  });

  test("pickRegularOrder returns favorite with rng below the threshold", () => {
    let map: RegularsMap = {};
    for (let i = 0; i < REGULAR_THRESHOLD; i++) {
      map = recordServe(map, "anak_sekolah", "nasi_goreng").map;
    }
    const alwaysPick = () => 0;
    expect(pickRegularOrder(map, "anak_sekolah", alwaysPick)).toBe("nasi_goreng");
  });

  test("pickRegularOrder returns null above the chance threshold", () => {
    let map: RegularsMap = {};
    for (let i = 0; i < REGULAR_THRESHOLD; i++) {
      map = recordServe(map, "anak_sekolah", "nasi_goreng").map;
    }
    const neverPick = () => 0.99;
    expect(pickRegularOrder(map, "anak_sekolah", neverPick)).toBeNull();
  });
});
