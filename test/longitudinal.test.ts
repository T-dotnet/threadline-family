import { describe, expect, it } from "vitest";
import { bloodPressureSeries, calculateBmi, compatibleBaselinePoint, livingThread, medicationContextOn, measurementSeries, tolerabilitySeries, trajectoryPointPositions, trajectoryScale, verifiedGrowthCentiles } from "../src/domain/longitudinal";
import { initialDemoState } from "../src/data/fixtures";

describe("longitudinal measurement integrity", () => {
  it("separates informants, versions, and scoring methods", () => {
    const base = { id: "r1", sessionId: "s1", patientId: "p", instrumentKey: "swan", instrumentVersion: "v1", informant: "parent" as const, observedOn: "2026-01-01", scoringKey: "mean", scoringVersion: "1", values: { attention: 1 }, answeredCounts: { attention: 1 }, calculationProvenance: {}, sourceKind: "collected" as const };
    const series = measurementSeries([base, { ...base, id: "r2", informant: "teacher", observedOn: "2026-02-01" }, { ...base, id: "r3", instrumentVersion: "v2" }]);
    expect(series).toHaveLength(3);
    expect(series.every((item) => item.points.length === 1)).toBe(true);
  });

  it("does not plot missing or non-numeric values", () => {
    const result = { id: "r", sessionId: "s", patientId: "p", instrumentKey: "x", instrumentVersion: "1", informant: "parent" as const, observedOn: "2026-01-01", scoringKey: "none", scoringVersion: "1", values: {}, answeredCounts: {}, calculationProvenance: {}, sourceKind: "collected" as const };
    expect(measurementSeries([result])).toEqual([]);
  });

  it("does not join two teachers into one rater series", () => {
    const base = { id: "r1", sessionId: "s1", patientId: "p", instrumentKey: "swan", instrumentVersion: "v1", informant: "teacher" as const, observedOn: "2026-01-01", scoringKey: "mean", scoringVersion: "1", values: { inattention: -2 }, answeredCounts: { inattention: 9 }, calculationProvenance: {}, sourceKind: "collected" as const };
    const series = measurementSeries([{ ...base, raterKey: "teacher-a", raterLabel: "Teacher A" }, { ...base, id: "r2", sessionId: "s2", observedOn: "2026-02-01", raterKey: "teacher-b", raterLabel: "Teacher B" }]);
    expect(series).toHaveLength(2);
    expect(series.map((item) => item.label)).toEqual(expect.arrayContaining(["inattention · Teacher A", "inattention · Teacher B"]));
    expect(series.every((item) => item.points.length === 1)).toBe(true);
  });

  it("uses valid negative SWAN ranges and elapsed-time positioning", () => {
    const base = { id:"r1",sessionId:"s1",patientId:"p",instrumentKey:"swan",instrumentVersion:"v1",informant:"parent" as const,observedOn:"2026-01-01",scoringKey:"mean",scoringVersion:"1",values:{inattention:-2},answeredCounts:{inattention:9},calculationProvenance:{},sourceKind:"collected" as const };
    const series = measurementSeries([base,{...base,id:"r2",sessionId:"s2",observedOn:"2026-01-02",values:{inattention:0}},{...base,id:"r3",sessionId:"s3",observedOn:"2026-01-11",values:{inattention:2}}])[0];
    expect(trajectoryScale(series)).toEqual({ minimum:-3, maximum:3 });
    const points = trajectoryPointPositions(series);
    expect(points.map((point)=>Math.round(point.x))).toEqual([0,10,100]);
    expect(points[0].y).toBeGreaterThan(points[2].y);
  });

  it("labels RCADS-25 raw and T-score trajectories explicitly without combining informants", () => {
    const base = { id:"rcads-y-1",sessionId:"session-y-1",patientId:"p",instrumentKey:"rcads-25-youth",instrumentVersion:"ucla-v1",informant:"child" as const,observedOn:"2026-01-01",scoringKey:"rcads25_youth",scoringVersion:"1",values:{depression_raw:10,depression_t:55},answeredCounts:{depression_raw:10},calculationProvenance:{},sourceKind:"collected" as const };
    const caregiver = { ...base, id:"rcads-cg-1",sessionId:"session-cg-1",instrumentKey:"rcads-25-caregiver",informant:"parent" as const,values:{depression_raw:12,depression_t:59} };
    const series = measurementSeries([base, caregiver]);
    expect(series.map((item) => item.label)).toEqual(expect.arrayContaining(["Depression raw score · Youth", "Depression T-score · Youth", "Depression raw score · Caregiver", "Depression T-score · Caregiver"]));
    expect(series).toHaveLength(4);
    expect(trajectoryScale(series.find((item) => item.key.includes("depression_raw"))!)).toEqual({ minimum:0, maximum:30 });
    expect(trajectoryScale(series.find((item) => item.key.includes("depression_t"))!)).toEqual({ minimum:20, maximum:150 });
  });

  it("calculates BMI only when paired positive inputs exist", () => {
    expect(calculateBmi(150, 45)).toBe(20);
    expect(calculateBmi(150, null)).toBeNull();
    expect(calculateBmi(0, 45)).toBeNull();
  });

  it("withholds historical growth centiles without verified server provenance", () => {
    const measurement = { heightPercentile: 55, weightPercentile: 60, bmiPercentile: 52, growthReference: { status: "browser_calculated" }, calculationProvenance: { serverControlled: false } };
    expect(verifiedGrowthCentiles(measurement as never)).toBeNull();
    expect(verifiedGrowthCentiles({ ...measurement, growthReference: { status: "verified" }, calculationProvenance: { serverControlled: true } } as never)).toEqual({ height: 55, weight: 60, bmi: 52 });
  });

  it("builds factual blood pressure and tolerability histories without thresholds", () => {
    expect(bloodPressureSeries([
      { id: "bp2", observedOn: "2026-02-01", systolicBp: 110, diastolicBp: 70 },
      { id: "bp1", observedOn: "2026-01-01", systolicBp: 105, diastolicBp: 68 },
      { id: "missing", observedOn: "2026-03-01", systolicBp: null, diastolicBp: null },
    ] as never)).toEqual([
      { id: "bp1", date: "2026-01-01", systolic: 105, diastolic: 68 },
      { id: "bp2", date: "2026-02-01", systolic: 110, diastolic: 70 },
    ]);
    const groups = tolerabilitySeries([
      { id: "t1", symptom: "Sleep", severity: "mild", observedOn: "2026-01-01", informant: "parent", isBaseline: true, treatmentContext: "Before treatment" },
      { id: "t2", symptom: "Sleep", severity: "not_known", observedOn: "2026-02-01", informant: "parent", isBaseline: false, treatmentContext: "During treatment" },
    ] as never);
    expect(groups[0].points.map((point) => point.value)).toEqual([1, null]);
    expect(groups[0].points[0].baseline).toBe(true);
  });

  it("only compares the same instrument, scoring version, informant and individual rater with baseline", () => {
    const baseline = { id: "baseline", patientId: "p", instrumentKey: "swan", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", informant: "parent", raterKey: "parent-1", observedOn: "2026-01-01", values: { attention: -1 } };
    const current = { ...baseline, id: "current", values: { attention: 1 } };
    const state = { measurementBaselines: [{ patientId: "p", baselineType: "treatment_baseline", resultId: "baseline", confirmedAt: "2026-01-02" }], measurementResults: [baseline, current] } as never;
    expect(compatibleBaselinePoint(state, current as never, "attention")?.id).toBe("baseline");
    expect(compatibleBaselinePoint(state, { ...current, raterKey: "parent-2" } as never, "attention")).toBeNull();
  });

  it("selects the latest compatible confirmed baseline on or before the comparison point", () => {
    const shape = { patientId: "p", instrumentKey: "swan", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", informant: "parent", raterKey: "parent-1", values: { attention: -1 } };
    const oldBaseline = { ...shape, id: "old", observedOn: "2026-01-01" };
    const currentBaseline = { ...shape, id: "current-baseline", observedOn: "2026-03-01", values: { attention: 0 } };
    const comparison = { ...shape, id: "comparison", observedOn: "2026-04-01", values: { attention: 1 } };
    const state = { measurementBaselines: [
      { patientId: "p", baselineType: "treatment_baseline", resultId: "old", confirmedAt: "2026-01-02" },
      { patientId: "p", baselineType: "treatment_baseline", resultId: "current-baseline", confirmedAt: "2026-03-02" },
    ], measurementResults: [oldBaseline, currentBaseline, comparison] } as never;
    expect(compatibleBaselinePoint(state, comparison as never, "attention")?.id).toBe("current-baseline");
    expect(compatibleBaselinePoint(state, { ...comparison, observedOn: "2026-02-01" } as never, "attention")?.id).toBe("old");
    expect(compatibleBaselinePoint(state, { ...comparison, instrumentVersion: "v2" } as never, "attention")).toBeNull();
  });

  it("shows the latest recorded medication context at each measurement date", () => {
    const events = [
      { medicationName: "Synthetic A", eventType: "started", occurredOn: "2026-01-01", doseValue: 10, doseUnit: "mg", schedule: "morning" },
      { medicationName: "Synthetic A", eventType: "stopped", occurredOn: "2026-03-01", doseValue: null, doseUnit: "", schedule: "" },
    ] as never;
    expect(medicationContextOn(events, "2026-02-01")).toContain("Synthetic A 10 mg");
    expect(medicationContextOn(events, "2026-04-01")).toContain("No active medication");
  });

  it("sorts the Living Thread newest first and retains sources", () => {
    const state = { ...initialDemoState, everydayObservations: [{ id: "o1", patientId: "patient-priya", category: "school", observationDate: "2026-11-27", observation: "A synthetic observation", informant: "parent" as const, version: 1, supersedesId: null, correctionReason: "", sourceKind: "family_entry", sourceRecordKey: "source-1", submittedAt: "2026-11-27T00:00:00Z" }] };
    const thread = livingThread(state, "patient-priya");
    expect(thread[0].sourceRecordKey).toBe("source-1");
    expect(thread[0].source).toContain("Caregiver");
  });

  it("keeps a representative 5,000-point history separated and ordered", () => {
    const results = Array.from({ length: 5000 }, (_, index) => ({
      id: `result-${index}`, sessionId: `session-${index}`, patientId: "p", instrumentKey: "swan", instrumentVersion: "v1",
      informant: (index % 2 ? "teacher" : "parent") as "teacher" | "parent", observedOn: new Date(Date.UTC(2020, 0, 1 + (index % 2000))).toISOString().slice(0, 10),
      scoringKey: "mean", scoringVersion: "1", values: { attention: index % 4, activity: (index + 1) % 4 }, answeredCounts: { attention: 9, activity: 9 }, calculationProvenance: { missingAsZero: false }, sourceKind: "collected" as const,
    }));
    const series = measurementSeries(results);
    expect(series).toHaveLength(4);
    expect(series.reduce((count, item) => count + item.points.length, 0)).toBe(10000);
    expect(series.every((item) => item.points.every((point, index) => index === 0 || item.points[index - 1].date <= point.date))).toBe(true);
  });
});
