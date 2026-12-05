import { describe, expect, it } from "vitest";
import { compatibleRawDifference, compareScoresWithStandardError, measurementErrorFromReliability, scoreCompletePromisResponses } from "../src/domain/scientific-integrity";
import { calculateGrowthReference } from "../src/domain/growth";

describe("Goal D2.1 scientific integrity", () => {
  it.each([
    ["stature_for_age","female",120.5,140,0.2645,60.43,"lms-linear-interpolation"],
    ["weight_for_age","male",150.5,40,-0.3999,34.46,"lms-linear-interpolation"],
    ["stature_for_age","male",204.5,170,-0.7275,23.35,"lms-linear-interpolation"],
    ["stature_for_age","female",121,140,0.2306,59.12,"lms-linear-interpolation"],
    ["weight_for_age","male",24,12.6707633,0,50,"lms-linear-interpolation"],
    ["stature_for_age","female",239.9,163,-0.0522,47.92,"lms-linear-interpolation"],
    ["bmi_for_age","male",150.5,18,-0.0583,47.68,"lms-linear-interpolation"],
    ["bmi_for_age","male",150.5,32,2.3618,99.09,"cdc-extended-bmi-half-normal"],
    ["bmi_for_age","female",96.5,40,5.5676,100,"cdc-extended-bmi-half-normal"],
  ] as const)("reproduces final growth vector %s %s at %s months", (indicator, sex, ageMonths, value, z, percentile, method) => {
    const result = calculateGrowthReference(indicator, sex, ageMonths, value);
    expect(result.z).toBeCloseTo(z, 4);
    expect(result.percentile).toBeCloseTo(percentile, 2);
    expect(result.method).toBe(method);
  });

  it("rejects the upper CDC boundary and does not select the whole-month example", () => {
    expect(() => calculateGrowthReference("stature_for_age", "female", 240, 160)).toThrow(/under 240 months/);
  });

  it("supports local, form-specific, complete-response PROMIS lookup only", () => {
    const lookup = { 12: { tScore: 55.4, standardError: 3.1 } };
    expect(scoreCompletePromisResponses([3,3,3,3], lookup)).toEqual({ status: "scored_table", raw: 12, tScore: 55.4, standardError: 3.1, externalTransmission: false });
    expect(scoreCompletePromisResponses([3,null,3,3], lookup)).toEqual({ status: "not_scored_incomplete", prorated: false, externalTransmission: false });
    expect(() => scoreCompletePromisResponses([3,6,3,3], lookup)).toThrow(/1 to 5/);
  });

  it("reproduces the numerical measurement-error examples without clinical labels", () => {
    const reliability = measurementErrorFromReliability(10, 0.85, "test_retest");
    expect(reliability).toMatchObject({ sem: expect.closeTo(3.873, 3), sDiff: expect.closeTo(5.4772, 4), critical95: expect.closeTo(10.7354, 4) });
    expect(measurementErrorFromReliability(10, 0.85, "cronbach_alpha")).toEqual({ rci: null, reason: "test-retest reliability required" });
    expect(compareScoresWithStandardError(55,3,61,3.5)).toMatchObject({ difference: 6, seDiff: expect.closeTo(4.6098, 4), ratio: expect.closeTo(1.3016, 4), label: null });
  });

  it("reports raw differences only for compatible series", () => {
    const common = { first: 4, second: 6, firstInstrument: "swan", secondInstrument: "swan", firstVersion: "1", secondVersion: "1", firstScoring: "domain-v1", secondScoring: "domain-v1" };
    expect(compatibleRawDifference({ ...common, firstInformant: "parent", secondInformant: "parent" })).toEqual({ comparison: 2, reason: null });
    expect(compatibleRawDifference({ ...common, firstInformant: "parent", secondInformant: "teacher" })).toEqual({ comparison: null, reason: "incompatible series (D-104)" });
  });
});
