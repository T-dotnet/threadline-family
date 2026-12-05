import { z } from "zod";
import { sha256Hex } from "./evidence-package";

const responseState = z.enum(["answered", "nil", "not_applicable", "not_collected"]);

export const measurementResponseSchema = z.object({
  itemKey: z.string().min(1),
  state: responseState,
  rawValue: z.union([z.string(), z.number(), z.boolean(), z.null()]),
});

const legacyMeasurementImportSchema = z.object({
  schemaVersion: z.literal("0.1"),
  importId: z.string().uuid(),
  sourceSystem: z.string().min(1),
  sourceRecordId: z.string().min(1),
  sourceVersion: z.string().min(1),
  recordedAt: z.string().datetime(),
  subject: z.object({ externalId: z.string().min(1), namespace: z.string().min(1) }),
  instrument: z.object({
    key: z.string().min(1),
    version: z.string().min(1),
    displayName: z.string().min(1),
    scoringMethod: z.string().min(1),
  }),
  respondent: z.enum(["parent", "teacher", "clinician", "child"]),
  manifest: z.object({ algorithm: z.literal("sha256"), checksum: z.string().regex(/^[a-f0-9]{64}$/) }),
  responses: z.array(measurementResponseSchema),
});

export const measurementExchangeSchema = z.object({
  schemaVersion: z.literal("1.0"),
  exchangeId: z.string().uuid(),
  sourceSystem: z.string().min(1),
  sourceRecordId: z.string().min(1),
  sourceVersion: z.string().min(1),
  exportedAt: z.string().datetime(),
  submittedAt: z.string().datetime(),
  measuredAt: z.string().datetime(),
  subject: z.object({ externalId: z.string().min(1), namespace: z.string().min(1) }),
  sharingAuthorisation: z.object({
    reference: z.string().min(1),
    grantedAt: z.string().datetime(),
    grantedByRole: z.enum(["parent", "clinician"]),
    scope: z.array(z.string().min(1)).min(1),
  }),
  instrument: z.object({
    key: z.string().min(1),
    version: z.string().min(1),
    displayName: z.string().min(1),
    definitionHash: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  informant: z.object({
    role: z.enum(["parent", "teacher", "clinician", "child"]),
    sourceId: z.string().min(1),
    displayLabel: z.string().min(1),
  }),
  scoring: z.object({
    methodologyKey: z.string().min(1),
    methodologyVersion: z.string().min(1),
    calculatedAt: z.string().datetime(),
    values: z.record(z.string(), z.number()),
    answeredCounts: z.record(z.string(), z.number().int().nonnegative()),
    missingAsZero: z.literal(false),
    calculationProvenance: z.record(z.string(), z.unknown()),
  }),
  manifest: z.object({ algorithm: z.literal("sha256"), checksum: z.string().regex(/^[a-f0-9]{64}$/) }),
  responses: z.array(measurementResponseSchema).min(1),
});

export const measurementImportSchema = z.union([legacyMeasurementImportSchema, measurementExchangeSchema]);

export type MeasurementImport = z.infer<typeof measurementImportSchema>;

export async function parseVerifiedMeasurementImport(input: unknown): Promise<MeasurementImport> {
  const parsed = measurementImportSchema.parse(input);
  const actual = await sha256Hex(parsed.responses);
  if (actual !== parsed.manifest.checksum) throw new Error("Measurement import checksum does not match its responses.");
  if (parsed.schemaVersion === "1.0" && !parsed.sharingAuthorisation.scope.includes("monitor.measurement.import")) {
    throw new Error("Measurement sharing authorisation does not include Monitor import.");
  }
  return parsed;
}

export function previewMeasurementMatch(input: MeasurementImport, patientId: string) {
  const exact = input.subject.externalId === patientId;
  return {
    exact,
    method: "external_id_and_namespace" as const,
    sourceExternalId: input.subject.externalId,
    namespace: input.subject.namespace,
    reason: exact ? "Exact synthetic subject identifier match" : "Subject identifier does not match the selected patient",
  };
}
