export type SleepResponseState = "answered" | "skipped" | "not_known";
export type SleepLatencyBand = "under_15" | "15_to_30" | "30_to_60" | "over_60" | "not_known";

export interface SleepDiaryEntryValue {
  nightDate: string;
  responseState: SleepResponseState;
  bedtimeMinutes: number | null;
  wakeMinutes: number | null;
  latencyMinutes: number | null;
}

export interface SleepDiarySummary {
  plannedNights: number;
  recordedNights: number;
  missingNights: number;
  latencyMedianMinutes: number | null;
  latencyRangeMinutes: [number, number] | null;
  bedtimeMedianMinutes: number | null;
  wakeMedianMinutes: number | null;
}

const prohibitedDisplayPhrases = [
  /medication (caused|worsened|improved)/i,
  /sleep disorder/i,
  /clinically significant/i,
  /should (change|stop|start|increase|reduce)/i,
  /melatonin/i,
  /diagnos/i,
];

export function summariseSleepDiary(entries: SleepDiaryEntryValue[], plannedNights: 7 | 14): SleepDiarySummary {
  const answered = entries.filter((entry) => entry.responseState === "answered");
  const latency = answered.map((entry) => entry.latencyMinutes).filter(isNumber);
  const bedtime = answered.map((entry) => entry.bedtimeMinutes).filter(isNumber);
  const wake = answered.map((entry) => entry.wakeMinutes).filter(isNumber);
  return {
    plannedNights,
    recordedNights: answered.length,
    missingNights: Math.max(0, plannedNights - answered.length),
    latencyMedianMinutes: median(latency),
    latencyRangeMinutes: range(latency),
    bedtimeMedianMinutes: circularClockMedian(bedtime),
    wakeMedianMinutes: circularClockMedian(wake),
  };
}

export function assertDescriptiveSleepWording(value: string): void {
  const match = prohibitedDisplayPhrases.find((pattern) => pattern.test(value));
  if (match) throw new Error("Sleep wording must remain descriptive and non-diagnostic.");
}

export function sleepInstrumentEligibility(familyKey: "promis_sleep_disturbance" | "promis_sleep_impairment" | "cshq", respondent: "parent" | "child", ageYears: number): boolean {
  if (!Number.isFinite(ageYears) || ageYears < 0 || ageYears > 17) return false;
  if (familyKey === "cshq") return respondent === "parent" && ageYears >= 4 && ageYears <= 10;
  return respondent === "parent" ? ageYears >= 5 : ageYears >= 8;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round(((sorted[middle - 1] + sorted[middle]) / 2) * 10) / 10;
}
function range(values: number[]): [number, number] | null { return values.length ? [Math.min(...values), Math.max(...values)] : null; }
function isNumber(value: number | null): value is number { return typeof value === "number" && Number.isFinite(value); }
function circularClockMedian(values: number[]): number | null {
  if (!values.length) return null;
  const shifted = values.map((value) => value < 12 * 60 ? value + 24 * 60 : value);
  const result = median(shifted);
  return result === null ? null : result % (24 * 60);
}
