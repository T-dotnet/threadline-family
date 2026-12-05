import weightCsv from "../../references/datasets/cdc/wtage.csv?raw";
import statureCsv from "../../references/datasets/cdc/statage.csv?raw";
import extendedBmiCsv from "../../references/datasets/cdc/bmi-age-2022.csv?raw";

export type GrowthReferenceSex = "male" | "female";
export type GrowthIndicator = "weight_for_age" | "stature_for_age" | "bmi_for_age";

export interface GrowthCalculation {
  indicator: GrowthIndicator;
  value: number;
  ageMonths: number;
  z: number;
  percentile: number;
  referenceId: "cdc-2000" | "cdc-2022-extended-bmi";
  referenceVersion: string;
  referenceChecksum: string;
  method: "lms-linear-interpolation" | "cdc-extended-bmi-half-normal";
  parameters: { lowerAgeMonths: number; upperAgeMonths: number; l: number; m: number; s: number; sigma?: number; p95?: number };
}

type ReferenceRow = { sex: 1 | 2; ageMonths: number; l: number; m: number; s: number; sigma?: number; p95?: number };

const checksums = {
  weight: "3406c9d125bcb69c062a9e84eb8c0209bfe9346542bdc1d308643750dcc241b7",
  stature: "45130d2a9d7c50c54a47e7ba626b66c61d4554bc2d901198cedd9419a53f7251",
  bmi: "7f416a213157a5209bb6cbfd1b19292510248f3f31fe43c9ff63f6d8e39f7890",
} as const;

const references = {
  weight_for_age: parseCsv(weightCsv),
  stature_for_age: parseCsv(statureCsv),
  bmi_for_age: parseCsv(extendedBmiCsv),
};

export function preciseAgeMonths(dateOfBirth: string, observedOn: string): number {
  const birth = new Date(`${dateOfBirth}T00:00:00Z`);
  const observed = new Date(`${observedOn}T00:00:00Z`);
  const days = (observed.getTime() - birth.getTime()) / 86_400_000;
  if (!Number.isFinite(days) || days < 0) throw new Error("Measurement date must be on or after date of birth.");
  return Math.round((days / 30.4375) * 1000) / 1000;
}

export function calculateGrowthReference(indicator: GrowthIndicator, sex: GrowthReferenceSex, ageMonths: number, value: number): GrowthCalculation {
  if (!Number.isFinite(value) || value <= 0) throw new Error("Growth reference values must be positive numbers.");
  if (ageMonths < 24 || ageMonths >= 240) throw new Error("CDC growth references support ages 24 to under 240 months.");
  const rows = references[indicator].filter((row) => row.sex === (sex === "male" ? 1 : 2));
  const { lower, upper, fraction } = bracket(rows, ageMonths);
  const l = interpolate(lower.l, upper.l, fraction);
  const m = interpolate(lower.m, upper.m, fraction);
  const s = interpolate(lower.s, upper.s, fraction);
  let z = lmsZ(value, l, m, s);
  let percentile = normalCdf(z) * 100;
  let referenceId: GrowthCalculation["referenceId"] = "cdc-2000";
  let method: GrowthCalculation["method"] = "lms-linear-interpolation";
  const parameters: GrowthCalculation["parameters"] = { lowerAgeMonths: lower.ageMonths, upperAgeMonths: upper.ageMonths, l, m, s };

  if (indicator === "bmi_for_age") {
    const sigma = interpolate(required(lower.sigma), required(upper.sigma), fraction);
    const p95 = interpolate(required(lower.p95), required(upper.p95), fraction);
    parameters.sigma = sigma;
    parameters.p95 = p95;
    referenceId = "cdc-2022-extended-bmi";
    if (value > p95) {
      percentile = 90 + 10 * normalCdf((value - p95) / sigma);
      z = inverseNormal(Math.min(1 - 1e-12, Math.max(1e-12, percentile / 100)));
      method = "cdc-extended-bmi-half-normal";
    }
  }

  return {
    indicator, value, ageMonths: round(ageMonths, 3), z: round(z, 4), percentile: round(percentile, 2), referenceId,
    referenceVersion: referenceId === "cdc-2000" ? "CDC 2000 LMS" : "CDC 2000 LMS with December 2022 extended BMI",
    referenceChecksum: indicator === "weight_for_age" ? checksums.weight : indicator === "stature_for_age" ? checksums.stature : checksums.bmi,
    method, parameters,
  };
}

export function calculatePhysicalGrowth(input: { dateOfBirth: string; observedOn: string; sex: GrowthReferenceSex; heightCm?: number | null; weightKg?: number | null }) {
  const ageMonths = preciseAgeMonths(input.dateOfBirth, input.observedOn);
  const height = input.heightCm ? calculateGrowthReference("stature_for_age", input.sex, ageMonths, input.heightCm) : null;
  const weight = input.weightKg ? calculateGrowthReference("weight_for_age", input.sex, ageMonths, input.weightKg) : null;
  const bmiValue = input.heightCm && input.weightKg ? input.weightKg / ((input.heightCm / 100) ** 2) : null;
  const bmi = bmiValue ? calculateGrowthReference("bmi_for_age", input.sex, ageMonths, bmiValue) : null;
  return { ageMonths, height, weight, bmi };
}

export function growthValueAtPercentile(indicator: Exclude<GrowthIndicator, "bmi_for_age">, sex: GrowthReferenceSex, ageMonths: number, percentile: number): number {
  if (percentile <= 0 || percentile >= 100) throw new Error("Percentile must be between zero and one hundred.");
  const rows = references[indicator].filter((row) => row.sex === (sex === "male" ? 1 : 2));
  const { lower, upper, fraction } = bracket(rows, ageMonths);
  const l = interpolate(lower.l, upper.l, fraction);
  const m = interpolate(lower.m, upper.m, fraction);
  const s = interpolate(lower.s, upper.s, fraction);
  const z = inverseNormal(percentile / 100);
  const value = Math.abs(l) < 1e-12 ? m * Math.exp(s * z) : m * ((1 + l * s * z) ** (1 / l));
  return round(value, 3);
}

function parseCsv(source: string): ReferenceRow[] {
  const [headerLine, ...lines] = source.trim().split(/\r?\n/);
  const headers = headerLine.split(",").map((value) => value.trim().toLowerCase());
  const index = (name: string) => headers.indexOf(name.toLowerCase());
  return lines.map((line) => {
    const values = line.split(",");
    const number = (name: string) => Number(values[index(name)]);
    const optional = (name: string) => index(name) >= 0 && values[index(name)] !== "" ? number(name) : undefined;
    return { sex: number("sex") as 1 | 2, ageMonths: number("agemos"), l: number("l"), m: number("m"), s: number("s"), sigma: optional("sigma"), p95: optional("p95") };
  }).filter((row) => Number.isFinite(row.ageMonths));
}

function bracket(rows: ReferenceRow[], ageMonths: number) {
  const upperIndex = rows.findIndex((row) => row.ageMonths >= ageMonths);
  const upper = upperIndex < 0 ? rows[rows.length - 1] : rows[upperIndex];
  const lower = upperIndex <= 0 ? upper : rows[upperIndex - 1];
  const span = upper.ageMonths - lower.ageMonths;
  return { lower, upper, fraction: span === 0 ? 0 : (ageMonths - lower.ageMonths) / span };
}

function interpolate(lower: number, upper: number, fraction: number) { return lower + (upper - lower) * fraction; }
function required(value: number | undefined): number { if (value === undefined) throw new Error("Required CDC reference parameter is unavailable."); return value; }
function lmsZ(value: number, l: number, m: number, s: number) { return Math.abs(l) < 1e-12 ? Math.log(value / m) / s : (((value / m) ** l) - 1) / (l * s); }
function round(value: number, decimals: number) { const factor = 10 ** decimals; return Math.round(value * factor) / factor; }

export function normalCdf(value: number): number {
  if (Math.abs(value) > 4) {
    const tail = normalUpperTail(Math.abs(value));
    return value < 0 ? tail : 1 - tail;
  }
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * x);
  const erf = sign * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x));
  return 0.5 * (1 + erf);
}

export function inverseNormal(probability: number): number {
  if (probability <= 0 || probability >= 1) throw new Error("Probability must be between zero and one.");
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924];
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857];
  const c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878];
  const d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742];
  const low = 0.02425;
  let estimate: number;
  if (probability < low) { const q = Math.sqrt(-2 * Math.log(probability)); estimate = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else if (probability > 1 - low) { const q = Math.sqrt(-2 * Math.log(1 - probability)); estimate = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else { const q = probability - 0.5; const r = q * q; estimate = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  const density = Math.exp(-(estimate ** 2) / 2) / Math.sqrt(2 * Math.PI);
  return estimate - (normalCdf(estimate) - probability) / density;
}

function normalUpperTail(value: number): number {
  const squared = value * value;
  let term = 1 / value;
  let sum = term;
  let previousMagnitude = Math.abs(term);
  for (let index = 1; index < 100; index += 1) {
    term *= -(2 * index - 1) / squared;
    const magnitude = Math.abs(term);
    if (magnitude >= previousMagnitude) break;
    sum += term;
    previousMagnitude = magnitude;
  }
  return Math.exp(-squared / 2) * sum / Math.sqrt(2 * Math.PI);
}
