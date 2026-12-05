import { describe, expect, it } from "vitest";
import { defaultCheckInBudgets, formatExpectedTime, planCheckIn } from "../src/domain/check-in-burden";
import { bloodPressureAgeRow, bloodPressureReferenceBand, compareBloodPressure, compareHeartRate, nearestBloodPressureHeightColumn } from "../src/domain/clinical-references";
import { assertDescriptiveSleepWording, sleepInstrumentEligibility, summariseSleepDiary } from "../src/domain/sleep";

describe("Goal D2 check-in burden", () => {
  it("rotates optional measures without splitting an instrument", () => {
    const plan = planCheckIn([
      { key: "swan", label: "SWAN", expectedSeconds: 300, required: true, duePriority: 1, administration: "instrument" },
      { key: "sleep", label: "Sleep", expectedSeconds: 60, required: true, duePriority: 2, administration: "observation" },
      { key: "wfirs", label: "WFIRS-P", expectedSeconds: 420, required: false, duePriority: 3, administration: "instrument" },
    ], defaultCheckInBudgets.parent);
    expect(plan.selected.map((item) => item.key)).toEqual(["swan", "sleep"]);
    expect(plan.deferred.map((item) => item.key)).toEqual(["wfirs"]);
    expect(plan.exceedsCeiling).toBe(false);
    expect(formatExpectedTime(plan.expectedSeconds)).toBe("About 6 minutes");
  });

  it("keeps clinically required tasks and identifies a clinician exception", () => {
    const plan = planCheckIn([
      { key: "required-long", label: "Required long assessment", expectedSeconds: 700, required: true, duePriority: 1, administration: "instrument" },
    ], defaultCheckInBudgets.parent);
    expect(plan.selected).toHaveLength(1);
    expect(plan.clinicianExceptionRequired).toBe(true);
  });
});

describe("Goal D2 sleep integrity", () => {
  it("summarises only recorded diary nights and never imputes missing nights", () => {
    const summary = summariseSleepDiary([
      { nightDate: "2026-11-01", responseState: "answered", bedtimeMinutes: 1260, wakeMinutes: 420, latencyMinutes: 20 },
      { nightDate: "2026-11-02", responseState: "skipped", bedtimeMinutes: null, wakeMinutes: null, latencyMinutes: null },
      { nightDate: "2026-11-03", responseState: "answered", bedtimeMinutes: 1290, wakeMinutes: 435, latencyMinutes: 40 },
    ], 7);
    expect(summary).toMatchObject({ recordedNights: 2, missingNights: 5, latencyMedianMinutes: 30, latencyRangeMinutes: [20, 40] });
  });

  it("guards diagnostic and causal display wording", () => {
    expect(() => assertDescriptiveSleepWording("Sleep latency was 30 to 60 minutes on 12 October.")).not.toThrow();
    expect(() => assertDescriptiveSleepWording("Medication worsened sleep.")).toThrow(/descriptive/);
  });

  it("uses instrument-specific age eligibility", () => {
    expect(sleepInstrumentEligibility("promis_sleep_disturbance", "child", 7)).toBe(false);
    expect(sleepInstrumentEligibility("promis_sleep_disturbance", "child", 8)).toBe(true);
    expect(sleepInstrumentEligibility("promis_sleep_disturbance", "parent", 17)).toBe(true);
    expect(sleepInstrumentEligibility("cshq", "parent", 11)).toBe(false);
  });
});

describe("Goal D2 physical reference comparisons", () => {
  it("applies the AAP simplified screening reference without claiming a centile", () => {
    const result = compareBloodPressure({ ageYears: 9, sex: "female", systolic: 108, diastolic: 70 });
    expect(result).toMatchObject({ systolicThreshold: 108, diastolicThreshold: 71, atOrAboveScreeningThreshold: true, interpretation: "descriptive_screening_comparison_only" });
    expect(result.limitation).toContain("not centiles");
  });

  it("implements AAP table lookup structure without reproducing restricted tables", () => {
    expect(bloodPressureAgeRow(10 + 4 / 12)).toBe(10);
    expect(nearestBloodPressureHeightColumn(62)).toBe(50);
    expect(nearestBloodPressureHeightColumn(96)).toBe(95);
    expect(bloodPressureAgeRow(18)).toBeNull();
    expect(nearestBloodPressureHeightColumn(null)).toBeNull();
    expect(bloodPressureReferenceBand(90, 80, 90, 100)).toBe("90th to below 95th");
  });

  it.each([
    ["male",10,86,"9-11","at or above the 75th, below the 90th"],
    ["female",7,100,"6-8","at or above the 75th, below the 90th"],
    ["male",13,110,"12-15","at or above the 99th"],
    ["female",16,56,"16-19","at or above the 2.5th, below the 5th"],
    ["male",5,112,"4-5","at or above the 95th, below the 97.5th"],
  ] as const)("uses verified NHANES brackets for %s age %s", (sex, ageYears, beatsPerMinute, ageGroup, comparison) => {
    const result = compareHeartRate({ ageYears, sex, beatsPerMinute });
    expect(result).toMatchObject({ ageGroup, comparison });
    expect(result?.limitation).toContain("excluded people with conditions or medicines");
  });

  it("withholds a heart-rate comparison when reference sex is not recorded", () => {
    expect(compareHeartRate({ ageYears: 10, sex: null, beatsPerMinute: 80 })).toBeNull();
  });
});
