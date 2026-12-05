import { describe, expect, it } from "vitest";
import { physicalMonitoringChecks } from "../src/domain/monitoring";

describe("physical monitoring completeness", () => {
  it("derives the 3 and 6 month weight checks from medication initiation", () => {
    const checks = physicalMonitoringChecks({ today: "2026-07-02", medicationEvents: [{ id:"m",patientId:"p",eventType:"started",medicationName:"Synthetic medicine",formulation:"",doseValue:null,doseUnit:"",schedule:"",adherence:null,reason:"",occurredOn:"2026-01-01",sourceKind:"synthetic",sourceRecordKey:"m" }], measurements: [] });
    expect(checks.map((item) => [item.label, item.dueOn, item.status])).toEqual([["Weight at 3 months","2026-04-01","due"],["Weight at 6 months","2026-07-01","due"]]);
  });

  it("does not let an unrelated measurement reset another monitoring schedule", () => {
    const base = { id: "p1", patientId: "p", observedOn: "2026-01-31", heightCm: 140, weightKg: null, systolicBp: null, diastolicBp: null, heartRate: null, bmi: null, ageMonths: 120, heightZ: null, heightPercentile: null, weightZ: null, weightPercentile: null, bmiZ: null, bmiPercentile: null, calculationProvenance: {}, growthReference: {}, context: "", sourceKind: "synthetic", sourceRecordKey: "p1" };
    const checks = physicalMonitoringChecks({ today: "2026-07-31", medicationEvents: [], measurements: [base, { ...base, id: "p2", observedOn: "2026-06-30", heightCm: null, heartRate: 80 }] });
    expect(checks.find((item) => item.key === "height")?.dueOn).toBe("2026-07-31");
    expect(checks.find((item) => item.key === "height")?.status).toBe("due");
    expect(checks.find((item) => item.key === "heart_rate")?.dueOn).toBe("2026-12-30");
  });

  it("clamps month-end dates instead of overflowing into the following month", () => {
    const measurement = { id: "p1", patientId: "p", observedOn: "2026-08-31", heightCm: 140, weightKg: null, systolicBp: null, diastolicBp: null, heartRate: null, bmi: null, ageMonths: 120, heightZ: null, heightPercentile: null, weightZ: null, weightPercentile: null, bmiZ: null, bmiPercentile: null, calculationProvenance: {}, growthReference: {}, context: "", sourceKind: "synthetic", sourceRecordKey: "p1" };
    const checks = physicalMonitoringChecks({ today: "2027-02-28", medicationEvents: [], measurements: [measurement] });
    expect(checks.find((item) => item.key === "height")?.dueOn).toBe("2027-02-28");
  });
});
