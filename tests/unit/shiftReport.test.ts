/**
 * Unit tests for shift report and shift stars (shiftReport.ts, §4).
 */
import { describe, expect, it } from "vitest";
import { calculateShiftStars, shiftStarsRepPoints, createShiftReport, SHIFT_STARS } from "@game/tycoon/shiftReport";

describe("SHIFT_STARS constants", () => {
  it("has correct threshold values from GDD", () => {
    expect(SHIFT_STARS.walkoutThreshold).toBe(0.08);
    expect(SHIFT_STARS.satisfactionThreshold).toBe(75);
    expect(SHIFT_STARS.repPointsPerStarPerGuest).toBe(0.5);
  });
});

describe("calculateShiftStars", () => {
  it("returns 0 stars for a day with no guests", () => {
    expect(calculateShiftStars(0, 0, 0)).toBe(0);
    expect(calculateShiftStars(0, 0, 100)).toBe(0);
  });

  it("returns 1 star as minimum for days with guests", () => {
    // High walkout rate, low satisfaction
    expect(calculateShiftStars(10, 5, 50)).toBe(1);
    // Even with terrible performance, still get 1 star
    expect(calculateShiftStars(1, 10, 20)).toBe(1);
  });

  it("awards bonus star for low walkout rate (≤8%)", () => {
    // 6 walkouts / 126 total = 0.048 (4.8%) - meets threshold
    expect(calculateShiftStars(120, 6, 50)).toBe(2); // 1 base + 1 walkout bonus
  });

  it("awards bonus star for good satisfaction (≥75)", () => {
    // 10% walkout rate (too high), but good satisfaction
    expect(calculateShiftStars(90, 10, 75)).toBe(2); // 1 base + 1 satisfaction bonus
    expect(calculateShiftStars(90, 10, 80)).toBe(2); // 1 base + 1 satisfaction bonus
  });

  it("awards 3 stars for excellent performance", () => {
    // GDD example (§4 line 891): 120 served, 6 walkouts, 81 satisfaction
    // Walkout rate: 6/126 = 0.048 (4.8%, passes ≤8%)
    // Satisfaction: 81 (passes ≥75)
    // Result: 1 + 1 + 1 = 3★
    expect(calculateShiftStars(120, 6, 81)).toBe(3);
  });

  it("handles edge case: exactly 8% walkout rate", () => {
    // 10 walkouts / 125 total = 0.08 (exactly 8%)
    expect(calculateShiftStars(115, 10, 50)).toBe(2); // Should pass (≤ not <)
  });

  it("handles edge case: exactly 75 satisfaction", () => {
    expect(calculateShiftStars(100, 0, 75)).toBe(3); // Should pass (≥ not >)
  });

  it("handles edge case: 8.1% walkout rate (just above threshold)", () => {
    // 9 walkouts / 100 total = 0.09 (9%, fails)
    expect(calculateShiftStars(91, 9, 80)).toBe(2); // 1 base + 1 satisfaction only
  });

  it("handles edge case: 74 satisfaction (just below threshold)", () => {
    // Good walkout rate but satisfaction just below
    expect(calculateShiftStars(100, 5, 74)).toBe(2); // 1 base + 1 walkout only
  });

  it("calculates walkout rate correctly with various ratios", () => {
    // 0% walkouts (perfect)
    expect(calculateShiftStars(100, 0, 80)).toBe(3);

    // 5% walkouts (good)
    expect(calculateShiftStars(95, 5, 80)).toBe(3);

    // 10% walkouts (too high)
    expect(calculateShiftStars(90, 10, 80)).toBe(2);

    // 20% walkouts (bad)
    expect(calculateShiftStars(80, 20, 80)).toBe(2);

    // 50% walkouts (terrible)
    expect(calculateShiftStars(50, 50, 80)).toBe(2);
  });

  it("handles edge case: more walkouts than served", () => {
    // 10 served, 20 walkouts = 66.7% walkout rate
    expect(calculateShiftStars(10, 20, 80)).toBe(2); // 1 base + 1 satisfaction
  });

  it("handles edge case: only walkouts, no served", () => {
    // 0 served, 10 walkouts = 100% walkout rate
    expect(calculateShiftStars(0, 10, 50)).toBe(1); // Only base star
  });
});

describe("shiftStarsRepPoints", () => {
  it("calculates reputation points correctly", () => {
    // Formula: shiftStars × dayServed × 0.5

    // GDD example (§4 line 894-896): 3 stars × 120 served × 0.5 = 180 points
    expect(shiftStarsRepPoints(3, 120)).toBe(180);

    // 2 stars, 100 served: 2 × 100 × 0.5 = 100
    expect(shiftStarsRepPoints(2, 100)).toBe(100);

    // 1 star, 50 served: 1 × 50 × 0.5 = 25
    expect(shiftStarsRepPoints(1, 50)).toBe(25);

    // 0 stars (no guests): 0 × 0 × 0.5 = 0
    expect(shiftStarsRepPoints(0, 0)).toBe(0);
  });

  it("rounds to whole numbers", () => {
    // 3 stars × 101 served × 0.5 = 151.5 → 152
    expect(shiftStarsRepPoints(3, 101)).toBe(152);

    // 1 star × 1 served × 0.5 = 0.5 → 1
    expect(shiftStarsRepPoints(1, 1)).toBe(1);
  });

  it("scales with number of guests served", () => {
    const stars = 2;
    const small = shiftStarsRepPoints(stars, 10);   // 10
    const medium = shiftStarsRepPoints(stars, 100); // 100
    const large = shiftStarsRepPoints(stars, 1000); // 1000

    expect(medium).toBe(small * 10);
    expect(large).toBe(small * 100);
  });
});

describe("createShiftReport", () => {
  it("creates a complete shift report", () => {
    // GDD example: 120 served, 6 walkouts, 81 satisfaction
    const report = createShiftReport(120, 6, 81, 45);

    expect(report.served).toBe(120);
    expect(report.walkouts).toBe(6);
    expect(report.avgSatisfaction).toBe(81);
    expect(report.avgWaitSec).toBe(45);
    expect(report.stars).toBe(3);
    expect(report.repPoints).toBe(180);
    expect(report.walkoutRate).toBeCloseTo(0.048, 3); // 6/126
  });

  it("creates report for a no-guest day", () => {
    const report = createShiftReport(0, 0, 0, 0);

    expect(report.served).toBe(0);
    expect(report.walkouts).toBe(0);
    expect(report.stars).toBe(0);
    expect(report.repPoints).toBe(0);
    expect(report.walkoutRate).toBe(0);
  });

  it("creates report for a poor performance day", () => {
    // 50 served, 20 walkouts (28.6% rate), 60 satisfaction
    const report = createShiftReport(50, 20, 60, 90);

    expect(report.stars).toBe(1); // Only base star
    expect(report.repPoints).toBe(25); // 1 × 50 × 0.5
    expect(report.walkoutRate).toBeCloseTo(0.286, 2); // 20/70
  });

  it("creates report for a good performance day", () => {
    // 100 served, 5 walkouts (4.8% rate), 80 satisfaction
    const report = createShiftReport(100, 5, 80, 30);

    expect(report.stars).toBe(3); // All bonus stars
    expect(report.repPoints).toBe(150); // 3 × 100 × 0.5
    expect(report.walkoutRate).toBeCloseTo(0.048, 3); // 5/105
  });
});

describe("Shift stars integration", () => {
  it("matches GDD example exactly", () => {
    // §4 line 891-896: 120 served, 6 walk-outs, satisfaction 81
    const stars = calculateShiftStars(120, 6, 81);
    const repPoints = shiftStarsRepPoints(stars, 120);

    expect(stars).toBe(3);
    expect(repPoints).toBe(180);

    // "about 40% on top of an early day's profit points"
    // A 450,000 profit day = 450 points
    // 180 rep points / 450 profit points = 40%
    const profitPoints = 450;
    const bonus = repPoints / profitPoints;
    expect(bonus).toBeCloseTo(0.4, 2);
  });

  it("demonstrates the value of good service", () => {
    // Bad service: 100 served, 20 walkouts, 60 satisfaction
    const badStars = calculateShiftStars(100, 20, 60);
    const badRep = shiftStarsRepPoints(badStars, 100);

    // Good service: 100 served, 5 walkouts, 85 satisfaction
    const goodStars = calculateShiftStars(100, 5, 85);
    const goodRep = shiftStarsRepPoints(goodStars, 100);

    expect(badStars).toBe(1);
    expect(goodStars).toBe(3);

    // Good service earns 3× the reputation
    expect(goodRep).toBe(badRep * 3);
  });

  it("validates thresholds are meaningful", () => {
    // Just below both thresholds: 1 star
    const result1 = calculateShiftStars(100, 9, 74); // 9% walkout, 74 satisfaction
    expect(result1).toBe(1);

    // Just above both thresholds: 3 stars
    const result2 = calculateShiftStars(100, 8, 75); // 7.4% walkout, 75 satisfaction
    expect(result2).toBe(3);
  });
});
