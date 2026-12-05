import { describe, expect, it } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { MeasurementResult } from "../src/domain/model";
import { currentTreatmentSummary, familyVisibleActions, familyVisibleRequests, medicationUnit, sentenceLabel, storyDevelopments, storyMeasurementComparisons } from "../src/domain/story";

function result(overrides: Partial<MeasurementResult>): MeasurementResult {
  return {
    id: "result",
    sessionId: "session",
    patientId: "patient-priya",
    instrumentKey: "swan",
    instrumentVersion: "interim-1",
    informant: "parent",
    observedOn: "2026-01-01",
    scoringKey: "swan-domain-mean",
    scoringVersion: "1",
    values: { attention: -1.5 },
    answeredCounts: { attention: 9 },
    calculationProvenance: {},
    sourceKind: "collected",
    raterKey: "parent:one",
    raterLabel: "Parent",
    ...overrides,
  };
}

describe("Story First domain model", () => {
  it("compares only compatible results and retains negative SWAN values", () => {
    const state = {
      ...initialDemoState,
      measurementResults: [
        result({ id: "p1", observedOn: "2026-01-01", values: { attention: -2.25 } }),
        result({ id: "p2", observedOn: "2026-02-01", values: { attention: -1.75 } }),
        result({ id: "t1", observedOn: "2026-02-02", informant: "teacher", raterKey: "teacher:one", raterLabel: "Teacher", values: { attention: 0.5 } }),
        result({ id: "v2", observedOn: "2026-02-03", instrumentVersion: "interim-2", values: { attention: 1.25 } }),
      ],
    };
    const comparisons = storyMeasurementComparisons(state, "patient-priya");
    expect(comparisons).toHaveLength(3);
    const parent = comparisons.find((item) => item.key.includes("interim-1") && item.informant === "parent");
    expect(parent?.latest.value).toBe(-1.75);
    expect(parent?.previous?.value).toBe(-2.25);
    expect(comparisons.find((item) => item.informant === "teacher")?.previous).toBeNull();
    expect(comparisons.find((item) => item.key.includes("interim-2"))?.previous).toBeNull();
  });

  it("shows families only parent requests and family-audience actions", () => {
    expect(familyVisibleActions(initialDemoState.actions, "patient-priya").map((item) => item.id)).toEqual(["action-parent-swan"]);
    const requests = familyVisibleRequests(initialDemoState.measurementRequests, "patient-priya");
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((item) => item.respondent === "parent")).toBe(true);
  });

  it("summarises the latest active medication state without interpretation", () => {
    const state = {
      ...initialDemoState,
      medicationEvents: [
        { id: "m1", patientId: "patient-priya", eventType: "started" as const, medicationName: "Example", formulation: "tablet", doseValue: 5, doseUnit: "mg", schedule: "morning", adherence: null, reason: "synthetic", occurredOn: "2026-01-01", sourceKind: "clinician_recorded" as const, sourceRecordKey: "m1" },
        { id: "m2", patientId: "patient-priya", eventType: "dose_changed" as const, medicationName: "Example", formulation: "tablet", doseValue: 10, doseUnit: "mg", schedule: "morning", adherence: null, reason: "synthetic", occurredOn: "2026-02-01", sourceKind: "clinician_recorded" as const, sourceRecordKey: "m2" },
      ],
    };
    expect(currentTreatmentSummary(state, "patient-priya")).toBe("Example 10 mg morning");
  });

  it("presents measurement developments and normalises presentation labels", () => {
    const state = { ...initialDemoState, measurementResults: [result({ values: { hyperactivity_impulsivity: 1.25 }, observedOn: "2026-02-10" })] };
    const developments = storyDevelopments(state, "patient-priya", "clinician");
    expect(developments.some((item) => item.kind === "measurement" && item.title === "SWAN Hyperactivity impulsivity")).toBe(true);
    expect(sentenceLabel("parent")).toBe("Parent");
    expect(medicationUnit("Mg")).toBe("mg");
  });

  it("keeps entered-in-error physical records out of the active story", () => {
    const physical = {
      id: "physical-error", patientId: "patient-priya", observedOn: "2026-02-11", heightCm: 130, weightKg: 20,
      systolicBp: 100, diastolicBp: 60, heartRate: 80, bmi: 11.8, ageMonths: 108, heightZ: null,
      heightPercentile: null, weightZ: null, weightPercentile: null, bmiZ: null, bmiPercentile: null,
      calculationProvenance: {}, growthReference: {}, context: "Synthetic correction", sourceKind: "fixture",
      sourceRecordKey: "physical-error", recordStatus: "entered_in_error" as const, correctionReason: "Wrong unit",
      correctedAt: "2026-02-12T00:00:00.000Z",
    };
    const state = { ...initialDemoState, physicalHealthMeasurements: [physical] };
    expect(storyDevelopments(state, "patient-priya", "clinician").some((item) => item.id === "physical-physical-error")).toBe(false);
  });
});
