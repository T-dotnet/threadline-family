import { describe, expect, it } from "vitest";
import { calculateGrowthReference, growthValueAtPercentile, inverseNormal, normalCdf, preciseAgeMonths } from "../src/domain/growth";

describe("CDC growth reference calculations", () => {
  it("calculates precise age in months from dates", () => {
    expect(preciseAgeMonths("2017-04-18", "2026-11-26")).toBeCloseTo(115.27, 1);
  });

  it("uses the CDC 2000 LMS parameters at and below the BMI 95th percentile", () => {
    const median = calculateGrowthReference("bmi_for_age", "female", 114.5, 16.57626713);
    expect(median.z).toBeCloseTo(0, 3);
    expect(median.percentile).toBeCloseTo(50, 1);
    const example = calculateGrowthReference("bmi_for_age", "female", 114.5, 21.2);
    expect(example.method).toBe("lms-linear-interpolation");
    expect(example.percentile).toBeGreaterThan(90);
    expect(example.percentile).toBeLessThan(95);
  });

  it("uses the CDC 2022 half-normal extension above the BMI 95th percentile", () => {
    const result = calculateGrowthReference("bmi_for_age", "male", 50.5, 22.6);
    expect(result.method).toBe("cdc-extended-bmi-half-normal");
    expect(result.percentile).toBeCloseTo(99.77, 1);
    expect(result.referenceId).toBe("cdc-2022-extended-bmi");
  });

  it("retains a finite calculation at the extreme high-BMI boundary", () => {
    const result = calculateGrowthReference("bmi_for_age", "male", 50.5, 100);
    expect(result.percentile).toBe(100);
    expect(Number.isFinite(result.z)).toBe(true);
    expect(result.method).toBe("cdc-extended-bmi-half-normal");
  });

  it("round-trips normal probabilities used by the reference calculation", () => {
    for (const z of [-2, -1, 0, 1, 2]) expect(inverseNormal(normalCdf(z))).toBeCloseTo(z, 3);
  });

  it("generates real CDC percentile curve values from the pinned LMS data", () => {
    const median = growthValueAtPercentile("stature_for_age", "female", 114.5, 50);
    const low = growthValueAtPercentile("stature_for_age", "female", 114.5, 3);
    const high = growthValueAtPercentile("stature_for_age", "female", 114.5, 97);
    expect(median).toBeCloseTo(135.4, 0);
    expect(low).toBeLessThan(median);
    expect(high).toBeGreaterThan(median);
  });
});
