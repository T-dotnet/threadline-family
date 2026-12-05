import type { MedicationEvent, PhysicalHealthMeasurement } from "./model";

export interface MonitoringCheck {
  key: "height" | "weight" | "blood_pressure" | "heart_rate";
  label: string;
  dueOn: string;
  status: "complete" | "due" | "upcoming";
  basis: string;
}

export function physicalMonitoringChecks(input: { medicationEvents: MedicationEvent[]; measurements: PhysicalHealthMeasurement[]; today?: string }): MonitoringCheck[] {
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const starts = input.medicationEvents.filter((event) => event.eventType === "started").sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
  const changes = input.medicationEvents.filter((event) => event.eventType === "dose_changed");
  const checks: MonitoringCheck[] = [];
  const latestHeight = latestWith(input.measurements, (item) => item.heightCm !== null);
  const latestWeight = latestWith(input.measurements, (item) => item.weightKg !== null);
  const latestBloodPressure = latestWith(input.measurements, (item) => item.systolicBp !== null && item.diastolicBp !== null);
  const latestHeartRate = latestWith(input.measurements, (item) => item.heartRate !== null);
  if (latestHeight) checks.push(check("height", "Height", addMonths(latestHeight.observedOn, 6), today, false, "AADPA 5.7.6 · six months from the latest height"));
  if (latestWeight) checks.push(check("weight", "Weight", addMonths(latestWeight.observedOn, 6), today, false, "AADPA 5.7.6 · six months from the latest weight"));
  if (latestBloodPressure) checks.push(check("blood_pressure", "Blood pressure", addMonths(latestBloodPressure.observedOn, 6), today, false, "AADPA 5.7.7 · six months from the latest blood pressure"));
  if (latestHeartRate) checks.push(check("heart_rate", "Heart rate", addMonths(latestHeartRate.observedOn, 6), today, false, "AADPA 5.7.7 · six months from the latest heart rate"));
  const start = starts.at(-1);
  if (start) for (const months of [3, 6]) {
    const dueOn = addMonths(start.occurredOn, months);
    checks.push(check("weight", `Weight at ${months} months`, dueOn, today, input.measurements.some((item) => item.observedOn >= addDays(dueOn, -21) && item.observedOn <= addDays(dueOn, 21) && item.weightKg !== null), "AADPA 5.7.6"));
  }
  for (const event of changes) for (const [key, label] of [["blood_pressure", "Blood pressure after dose change"], ["heart_rate", "Heart rate after dose change"]] as const) {
    const hasBefore = input.measurements.some((item) => item.observedOn <= event.occurredOn && (key === "heart_rate" ? item.heartRate !== null : item.systolicBp !== null && item.diastolicBp !== null));
    const hasAfter = input.measurements.some((item) => item.observedOn >= event.occurredOn && (key === "heart_rate" ? item.heartRate !== null : item.systolicBp !== null && item.diastolicBp !== null));
    checks.push(check(key, label, event.occurredOn, today, hasBefore && hasAfter, "AADPA 5.7.7 · before and after a dose change"));
  }
  return checks.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

function check(key: MonitoringCheck["key"], label: string, dueOn: string, today: string, complete: boolean, basis: string): MonitoringCheck {
  return { key, label, dueOn, basis, status: complete ? "complete" : dueOn <= today ? "due" : "upcoming" };
}
function latestWith(items: PhysicalHealthMeasurement[], predicate: (item: PhysicalHealthMeasurement) => boolean) { return [...items].filter(predicate).sort((a, b) => b.observedOn.localeCompare(a.observedOn))[0]; }
function addMonths(date: string, months: number) {
  const [year, month, day] = date.split("-").map(Number);
  const targetMonth = month - 1 + months;
  const targetYear = year + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, normalizedMonth, Math.min(day, lastDay))).toISOString().slice(0, 10);
}
function addDays(date: string, days: number) { const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); }
