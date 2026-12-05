import { z } from "zod";
import { sha256Hex } from "./evidence-package";

export const informantSchema = z.enum(["parent", "teacher", "clinician", "child"]);
export const responseStateSchema = z.enum(["answered", "nil", "not_applicable", "not_collected"]);

const optionSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  value: z.union([z.string(), z.number(), z.boolean()]),
});

const itemSchema = z.object({
  key: z.string().min(1),
  domainKey: z.string().min(1).optional(),
  prompt: z.string().min(1),
  responseType: z.enum(["single_choice", "multiple_choice", "number", "boolean", "text", "structured"]),
  required: z.boolean(),
  options: z.array(optionSchema).optional(),
  validation: z.object({ min: z.number().optional(), max: z.number().optional(), maxLength: z.number().int().positive().optional() }).optional(),
  fields: z.array(z.object({ key: z.string().min(1), label: z.string().min(1), type: z.enum(["number", "text", "boolean"]), required: z.boolean(), unit: z.string().optional() })).optional(),
}).superRefine((item, context) => {
  if (["single_choice", "multiple_choice"].includes(item.responseType) && !item.options?.length) context.addIssue({ code: "custom", message: "Choice items require options." });
  if (item.responseType === "structured" && !item.fields?.length) context.addIssue({ code: "custom", message: "Structured items require fields." });
});

export const instrumentDefinitionSchema = z.object({
  schemaVersion: z.literal("1.0"),
  key: z.string().min(1),
  version: z.string().min(1),
  status: z.enum(["test", "interim", "approved"]),
  displayName: z.string().min(1),
  description: z.string().min(1),
  sourceCitation: z.string().min(1),
  rightsStatus: z.enum(["private_demo_authorised", "approved"]),
  eligibleInformants: z.array(informantSchema).min(1),
  instructions: z.array(z.string().min(1)),
  completionText: z.array(z.string().min(1)).optional(),
  domains: z.array(z.object({ key: z.string().min(1), label: z.string().min(1) })),
  items: z.array(itemSchema).min(1),
  scoring: z.object({
    key: z.string().min(1), version: z.string().min(1), method: z.enum(["domain_mean", "configured_aggregates", "rcads25_raw_tscore", "none"]),
    decimals: z.number().int().min(0).max(6), minimumAnsweredPerDomain: z.number().int().positive().optional(),
    outputs: z.array(z.object({
      key: z.string().min(1), label: z.string().min(1), operation: z.enum(["mean", "sum", "count_gte", "value"]),
      itemKeys: z.array(z.string().min(1)).min(1), minimumAnswered: z.number().int().min(0).optional(), threshold: z.number().optional(),
    })).optional(),
    rcads25: z.object({
      depressionItemKeys: z.array(z.string().min(1)).length(10),
      anxietyItemKeys: z.array(z.string().min(1)).length(15),
      missingPolicy: z.object({
        method: z.literal("mean_prorate_round"),
        depressionMaximumMissing: z.literal(2),
        anxietyMaximumMissing: z.literal(3),
      }),
      standardisation: z.object({
        referenceId: z.string().min(1),
        version: z.string().min(1),
        tables: z.array(z.object({
          gradeBand: z.enum(["3-4", "5-6", "7-8", "9-10", "11-12"]),
          normGender: z.enum(["boys", "girls"]),
          depression: z.array(z.number().int()).length(31),
          anxiety: z.array(z.number().int()).length(46),
          total: z.array(z.number().int()).length(76),
        })).length(10),
      }),
    }).optional(),
  }),
}).superRefine((definition, context) => {
  const domains = new Set(definition.domains.map(({ key }) => key));
  const keys = new Set<string>();
  for (const item of definition.items) {
    if (keys.has(item.key)) context.addIssue({ code: "custom", message: `Duplicate item key: ${item.key}` });
    keys.add(item.key);
    if (item.domainKey && !domains.has(item.domainKey)) context.addIssue({ code: "custom", message: `Unknown domain: ${item.domainKey}` });
  }
  if (definition.scoring.method === "configured_aggregates" && !definition.scoring.outputs?.length) context.addIssue({ code: "custom", message: "Configured aggregate scoring requires outputs." });
  if (definition.scoring.method === "rcads25_raw_tscore" && !definition.scoring.rcads25) context.addIssue({ code: "custom", message: "RCADS-25 scoring requires its governed scoring configuration." });
  for (const output of definition.scoring.outputs ?? []) {
    for (const key of output.itemKeys) if (!keys.has(key)) context.addIssue({ code: "custom", message: `Unknown scoring item: ${key}` });
    if (output.operation === "count_gte" && output.threshold === undefined) context.addIssue({ code: "custom", message: `${output.key} requires a threshold.` });
  }
  const rcads = definition.scoring.rcads25;
  if (rcads) {
    const configured = [...rcads.depressionItemKeys, ...rcads.anxietyItemKeys];
    if (new Set(configured).size !== 25) context.addIssue({ code: "custom", message: "RCADS-25 scoring must map 25 distinct items." });
    for (const key of configured) if (!keys.has(key)) context.addIssue({ code: "custom", message: `Unknown RCADS-25 scoring item: ${key}` });
    const tableKeys = rcads.standardisation.tables.map(({ gradeBand, normGender }) => `${gradeBand}:${normGender}`);
    if (new Set(tableKeys).size !== 10) context.addIssue({ code: "custom", message: "RCADS-25 scoring requires one unique norm table for each grade-band and norm-gender combination." });
  }
});

export type InstrumentDefinition = z.infer<typeof instrumentDefinitionSchema>;
export type Informant = z.infer<typeof informantSchema>;
export type ResponseState = z.infer<typeof responseStateSchema>;

export type ResponseValue = string | number | boolean | Array<string | number | boolean> | Record<string, string | number | boolean | null> | null;

export interface MeasurementResponse {
  itemKey: string;
  state: ResponseState;
  rawValue: ResponseValue;
}

export interface ScoreResult {
  scoringKey: string;
  scoringVersion: string;
  values: Record<string, number>;
  answeredCounts: Record<string, number>;
  provenance: {
    method: string;
    definitionKey: string;
    definitionVersion: string;
    definitionHash: string;
    responseItemKeys: string[];
    standardisationReferenceId?: string;
    standardisationVersion?: string;
    gradeBand?: string;
    normGender?: string;
    missingResponses?: Record<string, number>;
    missingAsZero?: false;
  };
}

export interface MeasurementScoringContext {
  gradeBand?: "3-4" | "5-6" | "7-8" | "9-10" | "11-12";
  normGender?: "boys" | "girls";
}

export async function definitionHash(definition: InstrumentDefinition): Promise<string> {
  return sha256Hex(instrumentDefinitionSchema.parse(definition));
}

export function validateResponse(definition: InstrumentDefinition, response: MeasurementResponse): string | null {
  const item = definition.items.find(({ key }) => key === response.itemKey);
  if (!item) return "Response refers to an item outside the frozen definition.";
  if (response.state !== "answered") return response.rawValue === null ? null : "Missing responses cannot contain a value.";
  if (response.rawValue === null) return "Answered responses require a value.";
  if (item.responseType === "single_choice") return item.options?.some(({ value }) => value === response.rawValue) ? null : "Choose one of the available responses.";
  if (item.responseType === "multiple_choice") {
    if (!Array.isArray(response.rawValue)) return "Choose one or more available responses.";
    const permitted = new Set(item.options?.map(({ value }) => value));
    return response.rawValue.every((value) => permitted.has(value)) ? null : "Choose only available responses.";
  }
  if (item.responseType === "number") {
    if (typeof response.rawValue !== "number") return "Enter a number.";
    if (item.validation?.min !== undefined && response.rawValue < item.validation.min) return `Enter ${item.validation.min} or more.`;
    if (item.validation?.max !== undefined && response.rawValue > item.validation.max) return `Enter ${item.validation.max} or less.`;
  }
  if (item.responseType === "boolean" && typeof response.rawValue !== "boolean") return "Choose yes or no.";
  if (item.responseType === "text") {
    if (typeof response.rawValue !== "string") return "Enter text.";
    if (item.validation?.maxLength && response.rawValue.length > item.validation.maxLength) return `Use ${item.validation.maxLength} characters or fewer.`;
  }
  if (item.responseType === "structured") {
    if (Array.isArray(response.rawValue) || typeof response.rawValue !== "object") return "Complete the structured fields.";
    for (const field of item.fields ?? []) {
      const value = response.rawValue[field.key];
      if (field.required && (value === null || value === undefined || value === "")) return `${field.label} is required.`;
      if (value !== null && value !== undefined && value !== "" && typeof value !== field.type) return `${field.label} has an invalid value.`;
    }
  }
  return null;
}

export function validateForSubmission(definition: InstrumentDefinition, responses: MeasurementResponse[]): string[] {
  const byItem = new Map(responses.map((response) => [response.itemKey, response]));
  const errors: string[] = [];
  for (const item of definition.items) {
    const response = byItem.get(item.key);
    if (!response) { errors.push(`${item.key}: record an answer or an explicit missing-response state.`); continue; }
    const error = validateResponse(definition, response);
    if (error) errors.push(`${item.key}: ${error}`);
    if (definition.scoring.method === "rcads25_raw_tscore" && response.state === "not_applicable") errors.push(`${item.key}: RCADS-25 items do not have a not-applicable scoring state.`);
    if (item.required && response.state !== "answered" && definition.scoring.method !== "rcads25_raw_tscore") errors.push(`${item.key}: this approved definition requires an answer for scoring.`);
  }
  return errors;
}

export function scoreResponses(definition: InstrumentDefinition, definitionHashValue: string, responses: MeasurementResponse[], context: MeasurementScoringContext = {}): ScoreResult {
  const errors = validateForSubmission(definition, responses);
  if (errors.length) throw new Error(errors[0]);
  const byItem = new Map(responses.map((response) => [response.itemKey, response]));
  const values: Record<string, number> = {};
  const answeredCounts: Record<string, number> = {};
  if (definition.scoring.method === "domain_mean") {
    for (const domain of definition.domains) {
      const domainItems = definition.items.filter((item) => item.domainKey === domain.key);
      const numeric = numericResponses(domainItems.map((item) => item.key), byItem);
      const minimum = definition.scoring.minimumAnsweredPerDomain ?? domainItems.length;
      if (numeric.length < minimum) throw new Error(`${domain.label} does not contain enough answered items to score.`);
      values[domain.key] = rounded(mean(numeric), definition.scoring.decimals);
      answeredCounts[domain.key] = numeric.length;
    }
  } else if (definition.scoring.method === "configured_aggregates") {
    for (const output of definition.scoring.outputs ?? []) {
      const numeric = numericResponses(output.itemKeys, byItem);
      const minimum = output.minimumAnswered ?? 1;
      if (numeric.length < minimum) throw new Error(`${output.label} does not contain enough answered items to score.`);
      answeredCounts[output.key] = numeric.length;
      if (!numeric.length) continue;
      const raw = output.operation === "mean" ? mean(numeric)
        : output.operation === "sum" ? numeric.reduce((total, value) => total + value, 0)
        : output.operation === "count_gte" ? numeric.filter((value) => value >= (output.threshold ?? 0)).length
        : numeric[0];
      values[output.key] = rounded(raw, definition.scoring.decimals);
    }
  } else if (definition.scoring.method === "rcads25_raw_tscore") {
    const configuration = definition.scoring.rcads25;
    if (!configuration) throw new Error("RCADS-25 scoring configuration is unavailable.");
    if (!context.gradeBand || !context.normGender) throw new Error("RCADS-25 standardised scoring requires a confirmed grade band and norm reference group.");
    const depression = rcads25Scale(configuration.depressionItemKeys, byItem, 2);
    const anxiety = rcads25Scale(configuration.anxietyItemKeys, byItem, 3);
    const totalRaw = depression.raw + anxiety.raw;
    const table = configuration.standardisation.tables.find(({ gradeBand, normGender }) => gradeBand === context.gradeBand && normGender === context.normGender);
    if (!table) throw new Error("The confirmed RCADS-25 norm reference is unavailable.");
    values.depression_raw = depression.raw;
    values.anxiety_raw = anxiety.raw;
    values.total_raw = totalRaw;
    values.depression_t = table.depression[depression.raw];
    values.anxiety_t = table.anxiety[anxiety.raw];
    values.total_t = table.total[totalRaw];
    answeredCounts.depression_raw = depression.answered;
    answeredCounts.anxiety_raw = anxiety.answered;
    answeredCounts.total_raw = depression.answered + anxiety.answered;
    return {
      scoringKey: definition.scoring.key,
      scoringVersion: definition.scoring.version,
      values,
      answeredCounts,
      provenance: {
        method: definition.scoring.method,
        definitionKey: definition.key,
        definitionVersion: definition.version,
        definitionHash: definitionHashValue,
        responseItemKeys: definition.items.map(({ key }) => key),
        standardisationReferenceId: configuration.standardisation.referenceId,
        standardisationVersion: configuration.standardisation.version,
        gradeBand: context.gradeBand,
        normGender: context.normGender,
        missingResponses: { depression: depression.missing, anxiety: anxiety.missing, total: depression.missing + anxiety.missing },
        missingAsZero: false,
      },
    };
  } else {
    throw new Error("This definition has no active scoring methodology.");
  }
  return {
    scoringKey: definition.scoring.key, scoringVersion: definition.scoring.version, values, answeredCounts,
    provenance: { method: definition.scoring.method, definitionKey: definition.key, definitionVersion: definition.version, definitionHash: definitionHashValue, responseItemKeys: definition.items.map(({ key }) => key) },
  };
}

function rcads25Scale(itemKeys: string[], byItem: Map<string, MeasurementResponse>, maximumMissing: number): { raw: number; answered: number; missing: number } {
  const numeric = numericResponses(itemKeys, byItem);
  const missing = itemKeys.length - numeric.length;
  if (missing > maximumMissing) throw new Error("This RCADS-25 scale has too many missing responses to score.");
  const sum = numeric.reduce((total, value) => total + value, 0);
  return { raw: Math.round((sum / numeric.length) * itemKeys.length), answered: numeric.length, missing };
}

function numericResponses(itemKeys: string[], byItem: Map<string, MeasurementResponse>): number[] {
  return itemKeys.map((key) => byItem.get(key))
    .filter((response): response is MeasurementResponse => response?.state === "answered" && typeof response.rawValue === "number" && Number.isFinite(response.rawValue))
    .map((response) => response.rawValue as number);
}

function mean(values: number[]): number { return values.reduce((total, value) => total + value, 0) / values.length; }
function rounded(value: number, decimals: number): number { const factor = 10 ** decimals; return Math.round(value * factor) / factor; }

