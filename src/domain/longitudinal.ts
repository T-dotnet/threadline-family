import type { DemoState, MeasurementResult, PhysicalHealthMeasurement, TolerabilityObservation } from "./model";
import { roleName } from "./presentation";

export interface MeasurementSeries {
  key: string;
  label: string;
  informant: string;
  points: { id: string; date: string; value: number; result: MeasurementResult }[];
}

export interface TrajectoryPointPosition { id: string; x: number; y: number; value: number; date: string }

export function measurementSeries(results: MeasurementResult[]): MeasurementSeries[] {
  const grouped = new Map<string, MeasurementSeries>();
  for (const result of results) {
    for (const [domain, raw] of Object.entries(result.values)) {
      if (typeof raw !== "number" || !Number.isFinite(raw)) continue;
      const raterKey = result.raterKey ?? `${result.informant}:unidentified`;
      const key = [result.instrumentKey, result.instrumentVersion, result.scoringKey, result.scoringVersion, domain, result.informant, raterKey].join("|");
      const current = grouped.get(key) ?? { key, label: `${measurementDomainLabel(result.instrumentKey, domain)} · ${result.raterLabel ?? informantLabel(result.instrumentKey, result.informant)}`, informant: result.informant, points: [] };
      current.points.push({ id: result.id, date: result.observedOn, value: raw, result });
      grouped.set(key, current);
    }
  }
  return [...grouped.values()].map((series) => ({ ...series, points: series.points.sort((a, b) => a.date.localeCompare(b.date)) }));
}

export function trajectoryScale(series: MeasurementSeries): { minimum: number; maximum: number } {
  const instrument = series.points[0]?.result.instrumentKey.toLowerCase() ?? "";
  if (instrument.includes("swan")) return { minimum: -3, maximum: 3 };
  if (instrument.includes("wfirs")) return { minimum: 0, maximum: 3 };
  if (instrument.includes("cgi")) return { minimum: 0, maximum: 7 };
  if (instrument.includes("rcads")) {
    const domain = series.key.split("|")[4] ?? "";
    if (domain.endsWith("_t")) return { minimum: 20, maximum: 150 };
    if (domain === "depression_raw") return { minimum: 0, maximum: 30 };
    if (domain === "anxiety_raw") return { minimum: 0, maximum: 45 };
    if (domain === "total_raw") return { minimum: 0, maximum: 75 };
  }
  const values = series.points.map((point) => point.value);
  const minimum = Math.min(...values, 0);
  const maximum = Math.max(...values, 0);
  return maximum === minimum ? { minimum, maximum: minimum + 1 } : { minimum, maximum };
}

export function measurementDomainLabel(instrumentKey: string, domain: string): string {
  if (instrumentKey.toLowerCase().includes("rcads")) {
    const labels: Record<string, string> = {
      depression_raw: "Depression raw score",
      anxiety_raw: "Anxiety raw score",
      total_raw: "Combined raw score",
      depression_t: "Depression T-score",
      anxiety_t: "Anxiety T-score",
      total_t: "Combined T-score",
    };
    return labels[domain] ?? domain.replaceAll("_", " ");
  }
  return domain.replaceAll("_", " ");
}

function informantLabel(instrumentKey: string, informant: string): string {
  if (instrumentKey.toLowerCase().includes("rcads")) return informant === "child" ? "Youth" : informant === "parent" ? "Caregiver" : informant;
  return roleName(informant);
}

export function trajectoryPointPositions(series: MeasurementSeries): TrajectoryPointPosition[] {
  const { minimum, maximum } = trajectoryScale(series);
  const times = series.points.map((point) => Date.parse(`${point.date}T00:00:00Z`));
  const first = Math.min(...times);
  const last = Math.max(...times);
  return series.points.map((point, index) => ({
    id: point.id,
    date: point.date,
    value: point.value,
    x: ((times[index] - first) / Math.max(1, last - first)) * 100,
    y: ((maximum - point.value) / (maximum - minimum)) * 100,
  }));
}

export function calculateBmi(heightCm: number | null, weightKg: number | null): number | null {
  if (heightCm === null || weightKg === null || heightCm <= 0 || weightKg <= 0) return null;
  return Math.round((weightKg / ((heightCm / 100) ** 2)) * 100) / 100;
}

export function verifiedGrowthCentiles(item: PhysicalHealthMeasurement): { height: number | null; weight: number | null; bmi: number | null } | null {
  const serverControlled = item.calculationProvenance.serverControlled === true || item.calculationProvenance.server_controlled === true;
  const status = String(item.growthReference.status ?? item.calculationProvenance.growthCalculationStatus ?? item.calculationProvenance.growth_calculation_status ?? "");
  if (!serverControlled || status !== "verified") return null;
  return { height: item.heightPercentile, weight: item.weightPercentile, bmi: item.bmiPercentile };
}

export function bloodPressureSeries(measurements: PhysicalHealthMeasurement[]) {
  return [...measurements]
    .filter((item) => item.systolicBp !== null && item.diastolicBp !== null)
    .sort((left, right) => left.observedOn.localeCompare(right.observedOn))
    .map((item) => ({ id: item.id, date: item.observedOn, systolic: item.systolicBp as number, diastolic: item.diastolicBp as number }));
}

const tolerabilitySeverityValue: Record<TolerabilityObservation["severity"], number | null> = { none: 0, mild: 1, moderate: 2, marked: 3, not_known: null };
export function tolerabilitySeries(observations: TolerabilityObservation[]) {
  const groups = new Map<string, { key: string; symptom: string; informant: string; points: { id: string; date: string; value: number | null; severity: TolerabilityObservation["severity"]; baseline: boolean; context: string }[] }>();
  for (const item of observations) {
    const key = `${item.symptom.trim().toLowerCase()}|${item.informant}`;
    const group = groups.get(key) ?? { key, symptom: item.symptom, informant: item.informant, points: [] };
    group.points.push({ id: item.id, date: item.observedOn, value: item.responseState && item.responseState !== "answered" ? null : tolerabilitySeverityValue[item.severity], severity: item.severity, baseline: item.isBaseline, context: item.treatmentContext });
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ ...group, points: group.points.sort((left, right) => left.date.localeCompare(right.date)) }));
}

export function compatibleBaselinePoint(state: DemoState, point: MeasurementResult, domain: string): MeasurementResult | null {
  const compatible = state.measurementBaselines
    .filter((item) => item.patientId === point.patientId && item.baselineType === "treatment_baseline" && item.resultId)
    .map((baseline) => ({ baseline, result: state.measurementResults.find((item) => item.id === baseline.resultId) }))
    .filter((candidate): candidate is { baseline: DemoState["measurementBaselines"][number]; result: MeasurementResult } => {
      const result = candidate.result;
      if (!result) return false;
      return result.observedOn <= point.observedOn
        && result.instrumentKey === point.instrumentKey
        && result.instrumentVersion === point.instrumentVersion
        && result.scoringKey === point.scoringKey
        && result.scoringVersion === point.scoringVersion
        && result.informant === point.informant
        && (result.raterKey ?? "") === (point.raterKey ?? "")
        && typeof result.values[domain] === "number";
    })
    .sort((left, right) => right.result.observedOn.localeCompare(left.result.observedOn) || right.baseline.confirmedAt.localeCompare(left.baseline.confirmedAt));
  return compatible[0]?.result ?? null;
}

export function medicationContextOn(events: DemoState["medicationEvents"], date: string): string {
  const relevant = [...events].filter((item) => item.occurredOn <= date).sort((left, right) => left.occurredOn.localeCompare(right.occurredOn));
  const latestByMedication = new Map<string, DemoState["medicationEvents"][number]>();
  for (const event of relevant) latestByMedication.set(event.medicationName.trim().toLowerCase(), event);
  const active = [...latestByMedication.values()].filter((event) => event.eventType !== "stopped");
  if (!active.length) return "No active medication recorded at this measurement date";
  return active.map((event) => `${event.medicationName}${event.doseValue === null ? "" : ` ${event.doseValue} ${event.doseUnit}`}${event.schedule ? `, ${event.schedule}` : ""}`).join("; ");
}

export type ThreadItem = { id: string; patientId: string; date: string; type: string; title: string; detail: string; source: string; sourceRecordKey: string };

export function displayDate(value: string): string {
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isFinite(parsed.getTime()) ? parsed.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "Date unavailable";
}

export function livingThread(state: DemoState, patientId: string): ThreadItem[] {
  const items: ThreadItem[] = [
    ...state.clinicalReviews.filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, patientId, date: item.reviewedOn, type: "clinical review", title: "Clinical review recorded", detail: item.summary || "Review completed", source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...state.timeline.filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, patientId, date: item.occurredOn, type: "record", title: item.title, detail: item.detail, source: item.source, sourceRecordKey: item.id })),
    ...state.medicationEvents.filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, patientId, date: item.occurredOn, type: "medication", title: `${item.medicationName}: ${item.eventType.replaceAll("_", " ")}`, detail: [item.doseValue === null ? "" : `${item.doseValue} ${item.doseUnit}`, item.schedule, item.reason].filter(Boolean).join(" · "), source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...state.interventionEvents.filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, patientId, date: item.occurredOn, type: "support", title: item.title, detail: item.detail, source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...state.tolerabilityObservations.filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, patientId, date: item.observedOn, type: "tolerability", title: item.symptom, detail: `${roleName(item.severity)} · ${roleName(item.informant)}`, source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...state.physicalHealthMeasurements.filter((item) => item.patientId === patientId && (item.recordStatus ?? "active") === "active").map((item) => ({ id: item.id, patientId, date: item.observedOn, type: "physical health", title: "Physical health recorded", detail: physicalSummary(item), source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...state.everydayObservations.filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, patientId, date: item.observationDate, type: "observation", title: item.category, detail: item.observation, source: `${roleName(item.sourceKind)} · ${roleName(item.informant)}`, sourceRecordKey: item.sourceRecordKey })),
    ...state.strengthReflections.filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, patientId, date: item.observedOn, type: "strength", title: item.category.replaceAll("_", " "), detail: item.reflection, source: `${roleName(item.sourceKind)} · ${roleName(item.informant)}`, sourceRecordKey: item.sourceRecordKey })),
    ...state.goalProgress.filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, patientId, date: item.observedOn, type: "goal", title: state.personalisedGoals.find((goal) => goal.id === item.goalId)?.title ?? "Goal update", detail: item.note || JSON.stringify(item.value), source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
  ];
  return items.sort((a, b) => sortableDate(b.date) - sortableDate(a.date));
}

function sortableDate(value: string): number {
  const parsed = Date.parse(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function physicalSummary(item: DemoState["physicalHealthMeasurements"][number]): string {
  return [item.heightCm === null ? "" : `${item.heightCm} cm`, item.weightKg === null ? "" : `${item.weightKg} kg`, item.systolicBp === null || item.diastolicBp === null ? "" : `${item.systolicBp}/${item.diastolicBp} mmHg`, item.heartRate === null ? "" : `${item.heartRate} bpm`, item.bmi === null ? "" : `BMI ${item.bmi}`].filter(Boolean).join(" · ");
}

export function changesSince(state: DemoState, patientId: string, since: string): ThreadItem[] {
  return livingThread(state, patientId).filter((item) => item.date >= since);
}
