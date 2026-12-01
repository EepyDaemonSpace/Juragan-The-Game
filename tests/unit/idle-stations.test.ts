import { describe, expect, test } from "vitest";
import {
  STATIONS,
  STATION_BY_ID,
  revenuePerCycle,
  upgradeCost,
  cycleTimeMs,
  stationRatePerMinute,
} from "../../src/game/idle-stations";

describe("STATIONS table", () => {
  test("every MVP dish has a station definition", () => {
    const ids = STATIONS.map((s) => s.dishId);
    expect(ids).toContain("nasi_goreng");
    expect(ids).toContain("mie_goreng");
    expect(ids).toContain("es_teh");
    expect(ids).toContain("kopi_tubruk");
  });

  test("STATION_BY_ID matches STATIONS", () => {
    for (const s of STATIONS) {
      expect(STATION_BY_ID[s.dishId]).toBe(s);
    }
  });
});

describe("revenuePerCycle", () => {
  const nasi = STATION_BY_ID.nasi_goreng;

  test("level 0 → 0", () => {
    expect(revenuePerCycle(nasi, 0)).toBe(0);
  });

  test("level 1 → base revenue", () => {
    expect(revenuePerCycle(nasi, 1)).toBe(nasi.baseRevenue);
  });

  test("level 10 unlocks 2× multiplier", () => {
    const linearLv10 = nasi.baseRevenue * (1 + 0.25 * 9);
    expect(revenuePerCycle(nasi, 10)).toBe(Math.floor(linearLv10 * 2));
  });

  test("level 20 unlocks 4× multiplier", () => {
    const linearLv20 = nasi.baseRevenue * (1 + 0.25 * 19);
    expect(revenuePerCycle(nasi, 20)).toBe(Math.floor(linearLv20 * 4));
  });
});

describe("upgradeCost", () => {
  test("scales 1.6× per level", () => {
    const nasi = STATION_BY_ID.nasi_goreng;
    expect(upgradeCost(nasi, 0)).toBe(nasi.baseUpgradeCost);
    expect(upgradeCost(nasi, 1)).toBe(Math.floor(nasi.baseUpgradeCost * 1.6));
  });
});

describe("cycleTimeMs", () => {
  test("baseline cycle time at low levels", () => {
    const nasi = STATION_BY_ID.nasi_goreng;
    expect(cycleTimeMs(nasi, 1)).toBe(nasi.cycleTimeMs);
    expect(cycleTimeMs(nasi, 24)).toBe(nasi.cycleTimeMs);
  });

  test("25-level milestone speeds cycle by 15%", () => {
    const nasi = STATION_BY_ID.nasi_goreng;
    expect(cycleTimeMs(nasi, 25)).toBe(Math.floor(nasi.cycleTimeMs * 0.85));
  });

  test("cycle time floor at 40%", () => {
    const nasi = STATION_BY_ID.nasi_goreng;
    expect(cycleTimeMs(nasi, 200)).toBeGreaterThanOrEqual(Math.floor(nasi.cycleTimeMs * 0.4));
  });
});

describe("stationRatePerMinute", () => {
  const nasi = STATION_BY_ID.nasi_goreng;

  test("zero without manager", () => {
    expect(stationRatePerMinute(nasi, 5, false)).toBe(0);
  });

  test("positive with manager and level >= 1", () => {
    expect(stationRatePerMinute(nasi, 5, true)).toBeGreaterThan(0);
  });
});
