import type { InstrumentDefinition } from "./instrument";

export const RCADS25_DEPRESSION_ITEM_NUMBERS = [1, 4, 8, 10, 13, 15, 16, 19, 21, 24] as const;
export const RCADS25_ANXIETY_ITEM_NUMBERS = [2, 3, 5, 6, 7, 9, 11, 12, 14, 17, 18, 20, 22, 23, 25] as const;

export type Rcads25Form = "youth" | "caregiver";

export interface Rcads25NormTable {
  gradeBand: "3-4" | "5-6" | "7-8" | "9-10" | "11-12";
  normGender: "boys" | "girls";
  depression: number[];
  anxiety: number[];
  total: number[];
}

export interface Rcads25RestrictedSource {
  form: Rcads25Form;
  sourceCitation: string;
  sourceSha256: string;
  instructions: string[];
  prompts: string[];
  responseLabels: string[];
  normReferenceId: string;
  normVersion: string;
  normSourceSha256: string;
  normTables: Rcads25NormTable[];
}

export function buildRcads25Definition(source: Rcads25RestrictedSource): InstrumentDefinition {
  if (source.prompts.length !== 25) throw new Error("RCADS-25 requires exactly 25 authorised prompts.");
  if (source.responseLabels.length !== 4) throw new Error("RCADS-25 requires four authorised response labels.");
  const prefix = source.form === "youth" ? "rcads25_y" : "rcads25_cg";
  const depressionNumbers = new Set<number>(RCADS25_DEPRESSION_ITEM_NUMBERS);
  const depressionKeys = RCADS25_DEPRESSION_ITEM_NUMBERS.map((number) => `${prefix}_${String(number).padStart(2, "0")}`);
  const anxietyKeys = RCADS25_ANXIETY_ITEM_NUMBERS.map((number) => `${prefix}_${String(number).padStart(2, "0")}`);
  return {
    schemaVersion: "1.0",
    key: source.form === "youth" ? "rcads-25-youth" : "rcads-25-caregiver",
    version: "ucla-digital-en-us-2024-07",
    status: "interim",
    displayName: source.form === "youth" ? "RCADS-25 Youth" : "RCADS-25 Caregiver",
    description: source.form === "youth" ? "Youth-reported anxiety and depression symptoms." : "Caregiver-reported anxiety and depression symptoms.",
    sourceCitation: source.sourceCitation,
    rightsStatus: "private_demo_authorised",
    eligibleInformants: [source.form === "youth" ? "child" : "parent"],
    instructions: source.instructions,
    domains: [{ key: "depression", label: "Depression" }, { key: "anxiety", label: "Anxiety" }],
    items: source.prompts.map((prompt, index) => {
      const number = index + 1;
      return {
        key: `${prefix}_${String(number).padStart(2, "0")}`,
        domainKey: depressionNumbers.has(number) ? "depression" : "anxiety",
        prompt,
        responseType: "single_choice" as const,
        required: true,
        options: source.responseLabels.map((label, value) => ({ key: String(value), label, value })),
      };
    }),
    scoring: {
      key: source.form === "youth" ? "rcads25_youth_ucla_us" : "rcads25_caregiver_ucla_us",
      version: "3.1-us-norms-2023-12",
      method: "rcads25_raw_tscore",
      decimals: 0,
      rcads25: {
        depressionItemKeys: depressionKeys,
        anxietyItemKeys: anxietyKeys,
        missingPolicy: { method: "mean_prorate_round", depressionMaximumMissing: 2, anxietyMaximumMissing: 3 },
        standardisation: {
          referenceId: source.normReferenceId,
          version: source.normVersion,
          tables: source.normTables,
        },
      },
    },
  };
}
