import { describe, expect, it } from "vitest";
import { HORN_CHANCE, PASS_DURATION_S, isMotorized, panFor, vehicleFamily } from "../../src/audio/traffic";

describe("vehicleFamily", () => {
  it("maps every vehicle key the city uses to a family", () => {
    expect(vehicleFamily("car")).toBe("car");
    expect(vehicleFamily("taxi")).toBe("car");
    expect(vehicleFamily("angkot_1")).toBe("car");
    expect(vehicleFamily("ojek_2")).toBe("motor");
    expect(vehicleFamily("motor_0_x")).toBe("motor");
    expect(vehicleFamily("bajaj")).toBe("bajaj");
    expect(vehicleFamily("bus_tj")).toBe("bus");
    expect(vehicleFamily("truck")).toBe("truck");
    expect(vehicleFamily("becak")).toBe("becak");
    expect(vehicleFamily("andong")).toBe("andong");
    expect(vehicleFamily("sepeda_3")).toBe("bike");
  });

  it("only engines are motorized", () => {
    expect(isMotorized("motor")).toBe(true);
    expect(isMotorized("bus")).toBe(true);
    expect(isMotorized("becak")).toBe(false);
    expect(isMotorized("andong")).toBe(false);
    expect(isMotorized("bike")).toBe(false);
  });

  it("every family has a duration and a horn chance in range", () => {
    for (const f of Object.keys(PASS_DURATION_S) as (keyof typeof PASS_DURATION_S)[]) {
      expect(PASS_DURATION_S[f]).toBeGreaterThan(0.5);
      expect(HORN_CHANCE[f]).toBeGreaterThanOrEqual(0);
      expect(HORN_CHANCE[f]).toBeLessThan(0.5);
    }
  });
});

describe("panFor", () => {
  it("is centred at the view centre and clamped at the edges", () => {
    expect(panFor(500, 500, 400)).toBe(0);
    expect(panFor(100, 500, 400)).toBeLessThan(0);
    expect(panFor(900, 500, 400)).toBeGreaterThan(0);
    expect(panFor(-1e6, 500, 400)).toBeGreaterThanOrEqual(-0.85);
    expect(panFor(1e6, 500, 400)).toBeLessThanOrEqual(0.85);
    expect(panFor(123, 0, 0)).toBe(0);
  });
});
