export interface BloodPressureScreeningReference {
  referenceId: "aap-2017-simplified-screening";
  referenceVersion: "2017";
  ageYears: number;
  sex: "male" | "female";
  systolicThreshold: number;
  diastolicThreshold: number;
  atOrAboveScreeningThreshold: boolean;
  interpretation: "descriptive_screening_comparison_only";
  limitation: string;
}

type HeartRateSex = "male" | "female";
type HeartRateAgeGroup = "1" | "2-3" | "4-5" | "6-8" | "9-11" | "12-15" | "16-19";
type HeartRatePercentile = "p1" | "p2_5" | "p5" | "p10" | "p25" | "p50" | "p75" | "p90" | "p95" | "p97_5" | "p99";

export interface HeartRateReference {
  referenceId: "nhanes-rpr-2011";
  referenceVersion: "NHSR-41-2011";
  ageYears: number;
  completedAgeYears: number;
  sex: HeartRateSex;
  ageGroup: HeartRateAgeGroup;
  lowerPercentile: HeartRatePercentile | null;
  upperPercentile: HeartRatePercentile | null;
  comparison: string;
  interpretation: "descriptive_reference_comparison_only";
  limitation: string;
}

const bp: Record<number, { male: [number, number]; female: [number, number] }> = {
  1: { male: [98, 52], female: [98, 54] }, 2: { male: [100, 55], female: [101, 58] },
  3: { male: [101, 58], female: [102, 60] }, 4: { male: [102, 60], female: [103, 62] },
  5: { male: [103, 63], female: [104, 64] }, 6: { male: [105, 66], female: [105, 67] },
  7: { male: [106, 68], female: [106, 68] }, 8: { male: [107, 69], female: [107, 69] },
  9: { male: [107, 70], female: [108, 71] }, 10: { male: [108, 72], female: [109, 72] },
  11: { male: [110, 74], female: [111, 74] }, 12: { male: [113, 75], female: [114, 75] },
};

const percentiles: HeartRatePercentile[] = ["p1", "p2_5", "p5", "p10", "p25", "p50", "p75", "p90", "p95", "p97_5", "p99"];
const labels: Record<HeartRatePercentile, string> = { p1: "1st", p2_5: "2.5th", p5: "5th", p10: "10th", p25: "25th", p50: "50th", p75: "75th", p90: "90th", p95: "95th", p97_5: "97.5th", p99: "99th" };
type HeartRateRow = Record<HeartRatePercentile, number | null>;
const nhanes: Record<HeartRateSex, Record<HeartRateAgeGroup, HeartRateRow>> = {
  male: {
    "1": { p1:null,p2_5:91,p5:95,p10:100,p25:107,p50:114,p75:122,p90:131,p95:137,p97_5:146,p99:156 },
    "2-3": { p1:75,p2_5:82,p5:85,p10:89,p25:96,p50:104,p75:112,p90:119,p95:124,p97_5:131,p99:139 },
    "4-5": { p1:69,p2_5:71,p5:74,p10:78,p25:84,p50:92,p75:100,p90:108,p95:112,p97_5:116,p99:120 },
    "6-8": { p1:59,p2_5:63,p5:66,p10:70,p25:76,p50:83,p75:92,p90:100,p95:105,p97_5:109,p99:114 },
    "9-11": { p1:56,p2_5:59,p5:61,p10:66,p25:70,p50:78,p75:86,p90:94,p95:97,p97_5:102,p99:110 },
    "12-15": { p1:52,p2_5:54,p5:57,p10:60,p25:66,p50:74,p75:83,p90:91,p95:97,p97_5:102,p99:108 },
    "16-19": { p1:46,p2_5:50,p5:52,p10:56,p25:61,p50:69,p75:78,p90:87,p95:92,p97_5:95,p99:104 },
  },
  female: {
    "1": { p1:82,p2_5:92,p5:95,p10:101,p25:110,p50:117,p75:125,p90:135,p95:139,p97_5:143,p99:158 },
    "2-3": { p1:78,p2_5:83,p5:88,p10:91,p25:98,p50:107,p75:114,p90:120,p95:125,p97_5:130,p99:137 },
    "4-5": { p1:70,p2_5:73,p5:76,p10:81,p25:87,p50:95,p75:104,p90:110,p95:117,p97_5:122,p99:132 },
    "6-8": { p1:61,p2_5:66,p5:69,p10:73,p25:79,p50:87,p75:94,p90:101,p95:106,p97_5:109,p99:117 },
    "9-11": { p1:58,p2_5:63,p5:66,p10:69,p25:76,p50:83,p75:91,p90:98,p95:103,p97_5:107,p99:113 },
    "12-15": { p1:54,p2_5:57,p5:60,p10:63,p25:70,p50:79,p75:87,p90:94,p95:99,p97_5:103,p99:110 },
    "16-19": { p1:50,p2_5:54,p5:58,p10:62,p25:69,p50:77,p75:85,p90:94,p95:99,p97_5:103,p99:108 },
  },
};

export function compareBloodPressure(input: { ageYears: number; sex: "male" | "female"; systolic: number; diastolic: number }): BloodPressureScreeningReference {
  validateVital(input.ageYears, input.systolic, input.diastolic);
  const age = Math.max(1, Math.min(17, Math.floor(input.ageYears)));
  const threshold = age >= 13 ? [120, 80] as const : bp[age][input.sex];
  return {
    referenceId: "aap-2017-simplified-screening", referenceVersion: "2017", ageYears: input.ageYears, sex: input.sex,
    systolicThreshold: threshold[0], diastolicThreshold: threshold[1],
    atOrAboveScreeningThreshold: input.systolic >= threshold[0] || input.diastolic >= threshold[1],
    interpretation: "descriptive_screening_comparison_only",
    limitation: "Simplified screening values identify a reading that may require clinician evaluation. They are not centiles and cannot diagnose hypertension.",
  };
}

export function compareHeartRate(input: { ageYears: number; sex: HeartRateSex | null; beatsPerMinute: number }): HeartRateReference | null {
  if (!input.sex) return null;
  if (!Number.isFinite(input.ageYears) || input.ageYears < 1 || input.ageYears >= 20 || !Number.isFinite(input.beatsPerMinute) || input.beatsPerMinute <= 0) throw new Error("A valid age from 1 to 19 years and heart rate are required.");
  const completedAgeYears = Math.floor(input.ageYears);
  const ageGroup = ageGroupFor(completedAgeYears);
  const row = nhanes[input.sex][ageGroup];
  const available = percentiles.filter((key) => row[key] !== null);
  const lowerPercentile = [...available].reverse().find((key) => input.beatsPerMinute >= (row[key] as number)) ?? null;
  const lowerIndex = lowerPercentile ? available.indexOf(lowerPercentile) : -1;
  const upperPercentile = lowerIndex >= 0 && lowerIndex < available.length - 1 ? available[lowerIndex + 1] : lowerIndex < 0 ? available[0] : null;
  const comparison = lowerPercentile === null
    ? `below the ${labels[upperPercentile!]}`
    : upperPercentile === null
      ? `at or above the ${labels[lowerPercentile]}`
      : `at or above the ${labels[lowerPercentile]}, below the ${labels[upperPercentile]}`;
  return {
    referenceId: "nhanes-rpr-2011", referenceVersion: "NHSR-41-2011", ageYears: input.ageYears, completedAgeYears, sex: input.sex, ageGroup,
    lowerPercentile, upperPercentile, comparison,
    interpretation: "descriptive_reference_comparison_only",
    limitation: "NHANES resting pulse-rate percentiles are grouped, sex-specific and unsmoothed. The reference sample excluded people with conditions or medicines known to affect pulse rate. This comparison is not a diagnostic threshold.",
  };
}

export function bloodPressureAgeRow(ageYears: number): number | null {
  if (!Number.isFinite(ageYears) || ageYears < 1 || ageYears >= 18) return null;
  return Math.floor(ageYears);
}

export function nearestBloodPressureHeightColumn(heightCentile: number | null): number | null {
  if (heightCentile === null || !Number.isFinite(heightCentile) || heightCentile < 0 || heightCentile > 100) return null;
  const columns = [5, 10, 25, 50, 75, 90, 95];
  return columns.reduce((nearest, candidate) => Math.abs(candidate - heightCentile) < Math.abs(nearest - heightCentile) ? candidate : nearest);
}

export function bloodPressureReferenceBand(value: number, p50: number, p90: number, p95: number): "below 50th" | "50th to below 90th" | "90th to below 95th" | "at or above 95th" {
  if (![value, p50, p90, p95].every(Number.isFinite) || !(p50 <= p90 && p90 <= p95)) throw new Error("Ordered reference values are required.");
  if (value < p50) return "below 50th";
  if (value < p90) return "50th to below 90th";
  if (value < p95) return "90th to below 95th";
  return "at or above 95th";
}

function ageGroupFor(age: number): HeartRateAgeGroup {
  if (age === 1) return "1";
  if (age <= 3) return "2-3";
  if (age <= 5) return "4-5";
  if (age <= 8) return "6-8";
  if (age <= 11) return "9-11";
  if (age <= 15) return "12-15";
  return "16-19";
}

function validateVital(ageYears: number, systolic: number, diastolic: number) {
  if (!Number.isFinite(ageYears) || ageYears < 1 || ageYears > 17) throw new Error("AAP screening references support ages 1 to 17 years.");
  if (!Number.isFinite(systolic) || !Number.isFinite(diastolic) || systolic <= 0 || diastolic <= 0 || systolic <= diastolic) throw new Error("A valid systolic and diastolic pair is required.");
}
