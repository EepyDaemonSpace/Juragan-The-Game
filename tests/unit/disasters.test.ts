import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  DisasterType,
  checkHealthInspection,
  checkStaffBurnout,
  checkMarketCompetition,
  checkAllDisasters,
  getDisasterEffect,
  isDisasterActive,
  disasterTypeLabel,
  disasterDescription,
} from "@game/tycoon/disasters";
import { emptyBranch } from "@game/tycoon/economy";
import type { BranchState } from "@game/tycoon/economy";
import type { DisasterEvent } from "@game/tycoon/disasters";
import type { BranchId } from "@game/tycoon/data";

describe("Disaster System", () => {
  let testBranch: BranchState;
  const testBranchId = "jakarta_1" as BranchId;

  beforeEach(() => {
    testBranch = { ...emptyBranch() };
  });

  describe("checkHealthInspection", () => {
    it("should trigger when both restroom and kitchen are below threshold", () => {
      testBranch = {
        ...testBranch,
        facilities: { restroom: 1, kitchen: 1 }, // both < 2
      };

      const disaster = checkHealthInspection(testBranch, testBranchId);
      expect(disaster).not.toBeNull();
      expect(disaster?.type).toBe(DisasterType.HEALTH_INSPECTION);
      expect(disaster?.branchId).toBe(testBranchId);
    });

    it("should not trigger when facilities are above threshold", () => {
      testBranch = {
        ...testBranch,
        facilities: { restroom: 3, kitchen: 3 }, // both >= 2
      };

      const disaster = checkHealthInspection(testBranch, testBranchId);
      expect(disaster).toBeNull();
    });

    it("should not trigger if only one facility is above threshold", () => {
      testBranch = {
        ...testBranch,
        facilities: { restroom: 1, kitchen: 3 }, // kitchen ok, restroom not
      };

      const disaster = checkHealthInspection(testBranch, testBranchId);
      expect(disaster).toBeNull();
    });

    it("should set correct end time", () => {
      testBranch = { ...testBranch, facilities: { restroom: 0, kitchen: 0 } };
      const now = Date.now();
      const disaster = checkHealthInspection(testBranch, testBranchId);

      const expectedEndTime = now + 3 * 24 * 60 * 60 * 1000; // 3 days
      expect(disaster?.endsAt).toBeGreaterThanOrEqual(expectedEndTime - 100); // allow 100ms drift
      expect(disaster?.endsAt).toBeLessThanOrEqual(expectedEndTime + 100);
    });
  });

  describe("checkStaffBurnout", () => {
    it("should not trigger with low staff count", () => {
      vi.spyOn(Math, "random").mockReturnValue(0.95); // very high random
      testBranch = { ...testBranch, chefs: 1, waiters: 1 };

      const disaster = checkStaffBurnout(testBranch, testBranchId);
      expect(disaster).toBeNull();
    });
  });

  describe("checkMarketCompetition", () => {
    it("should not trigger when earnings below city average", () => {
      const weeklyEarnings = 900_000;
      const cityAverage = 1_000_000;

      const disaster = checkMarketCompetition(testBranch, testBranchId, weeklyEarnings, cityAverage);
      expect(disaster).toBeNull();
    });

    it("should not trigger even if earnings high but random fails", () => {
      vi.spyOn(Math, "random").mockReturnValue(0.95);
      const weeklyEarnings = 2_000_000;
      const cityAverage = 1_000_000;

      const disaster = checkMarketCompetition(testBranch, testBranchId, weeklyEarnings, cityAverage);
      expect(disaster).toBeNull();
    });
  });

  describe("checkAllDisasters", () => {
    it("should return empty array when no disasters trigger", () => {
      testBranch = {
        ...testBranch,
        facilities: { restroom: 3, kitchen: 3 },
        chefs: 1,
        waiters: 1,
      };
      vi.spyOn(Math, "random").mockReturnValue(0.95);

      const disasters = checkAllDisasters(testBranch, testBranchId, 500_000, 1_000_000);
      expect(disasters).toHaveLength(0);
    });

    it("should return multiple disasters if multiple trigger", () => {
      testBranch = {
        ...testBranch,
        facilities: { restroom: 1, kitchen: 1 },
        chefs: 10,
        waiters: 10,
      };
      vi.spyOn(Math, "random").mockReturnValue(0.3);

      const disasters = checkAllDisasters(testBranch, testBranchId, 1_200_000, 1_000_000);
      expect(disasters.length).toBeGreaterThan(0);
    });
  });

  describe("getDisasterEffect", () => {
    let healthDisaster: DisasterEvent;
    let burnoutDisaster: DisasterEvent;
    let competitionDisaster: DisasterEvent;

    beforeEach(() => {
      const now = Date.now();
      healthDisaster = {
        type: DisasterType.HEALTH_INSPECTION,
        branchId: testBranchId,
        triggeredAt: now,
        endsAt: now + 1000,
      };
      burnoutDisaster = {
        type: DisasterType.STAFF_BURNOUT,
        branchId: testBranchId,
        triggeredAt: now,
        endsAt: now + 1000,
      };
      competitionDisaster = {
        type: DisasterType.MARKET_COMPETITION,
        branchId: testBranchId,
        triggeredAt: now,
        endsAt: now + 1000,
      };
    });

    it("should apply health inspection effects", () => {
      const effect = getDisasterEffect(healthDisaster);
      expect(effect.satisfactionMultiplier).toBeLessThan(1); // satisfaction drops
      expect(effect.cookSpeedMultiplier).toBe(1); // cooking unaffected
      expect(effect.arrivalsMultiplier).toBe(0.5); // arrivals drop 50%
    });

    it("should apply staff burnout effects", () => {
      const effect = getDisasterEffect(burnoutDisaster);
      expect(effect.satisfactionMultiplier).toBe(1); // satisfaction unaffected
      expect(effect.cookSpeedMultiplier).toBeLessThan(1); // cooking slows
      expect(effect.arrivalsMultiplier).toBe(1); // arrivals unaffected
    });

    it("should apply market competition effects", () => {
      const effect = getDisasterEffect(competitionDisaster);
      expect(effect.satisfactionMultiplier).toBe(1); // satisfaction unaffected
      expect(effect.cookSpeedMultiplier).toBe(1); // cooking unaffected
      expect(effect.arrivalsMultiplier).toBeLessThan(1); // arrivals drop
    });
  });

  describe("isDisasterActive", () => {
    it("should return true if disaster is within time window", () => {
      const now = Date.now();
      const disaster: DisasterEvent = {
        type: DisasterType.HEALTH_INSPECTION,
        branchId: testBranchId,
        triggeredAt: now - 1000,
        endsAt: now + 1000,
      };

      expect(isDisasterActive(disaster, now)).toBe(true);
    });

    it("should return false if disaster is expired", () => {
      const now = Date.now();
      const disaster: DisasterEvent = {
        type: DisasterType.HEALTH_INSPECTION,
        branchId: testBranchId,
        triggeredAt: now - 2000,
        endsAt: now - 1000,
      };

      expect(isDisasterActive(disaster, now)).toBe(false);
    });

    it("should return false if disaster is resolved", () => {
      const now = Date.now();
      const disaster: DisasterEvent = {
        type: DisasterType.HEALTH_INSPECTION,
        branchId: testBranchId,
        triggeredAt: now - 1000,
        endsAt: now + 1000,
      };

      // Disaster is active but we pass a future timestamp
      expect(isDisasterActive(disaster, now + 2000)).toBe(false);
    });
  });

  describe("disasterTypeLabel", () => {
    it("should return correct localization key", () => {
      expect(disasterTypeLabel(DisasterType.HEALTH_INSPECTION)).toBe("disaster.healthInspection");
      expect(disasterTypeLabel(DisasterType.STAFF_BURNOUT)).toBe("disaster.staffBurnout");
      expect(disasterTypeLabel(DisasterType.MARKET_COMPETITION)).toBe("disaster.marketCompetition");
    });
  });

  describe("disasterDescription", () => {
    it("should return descriptive text for each disaster", () => {
      const health = disasterDescription(DisasterType.HEALTH_INSPECTION);
      expect(health).toContain("Satisfaction");
      expect(health).toContain("Rp"); // currency marker

      const burnout = disasterDescription(DisasterType.STAFF_BURNOUT);
      expect(burnout).toContain("Cooking");
      expect(burnout).toContain("20");

      const competition = disasterDescription(DisasterType.MARKET_COMPETITION);
      expect(competition).toContain("Rival");
      expect(competition).toContain("Arrivals");
    });
  });
});
