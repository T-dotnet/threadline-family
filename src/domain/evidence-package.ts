import { z } from "zod";

const collectedState = z.enum(["answered", "nil", "not_applicable", "not_collected"]);

export const evidenceItemSchema = z.object({
  sourceItemId: z.string().min(1),
  sourceVersion: z.string().min(1),
  type: z.enum(["observation", "instrument_response", "document", "goal", "care_event"]),
  observedAt: z.string().datetime().optional(),
  recordedAt: z.string().datetime(),
  reporter: z.object({
    role: z.string().min(1),
    sourceId: z.string().min(1).optional(),
  }),
  collectedState,
  verification: z.enum(["reported", "verified", "not_verified"]),
  payload: z.record(z.string(), z.unknown()),
  instrument: z
    .object({
      key: z.string().min(1),
      version: z.string().min(1),
    })
    .optional(),
  supersedesSourceItemId: z.string().min(1).optional(),
});

const legacyEvidencePackageSchema = z.object({
  schemaVersion: z.literal("0.1"),
  packageId: z.string().uuid(),
  sourceSystem: z.string().min(1),
  sourceRecordId: z.string().min(1),
  sourceVersion: z.string().min(1),
  exportedAt: z.string().datetime(),
  subject: z.object({
    externalId: z.string().min(1),
    namespace: z.string().min(1),
  }),
  consent: z.object({
    reference: z.string().min(1),
    scope: z.array(z.string().min(1)).min(1),
  }),
  manifest: z.object({
    algorithm: z.literal("sha256"),
    checksum: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  items: z.array(evidenceItemSchema),
});

const evidenceCategory = z.enum([
  "developmental_clinical_background", "presenting_concern", "perspective", "historical_measurement",
  "strength", "support_strategy", "family_priority", "candidate_goal", "historical_observation",
  "document_metadata", "outstanding_information", "clinician_finding",
]);

export const evidencePackageItemV1Schema = z.object({
  sourceItemId: z.string().min(1),
  sourceVersion: z.string().min(1),
  category: evidenceCategory,
  status: z.enum(["draft", "final", "superseded"]),
  observedAt: z.string().datetime().optional(),
  recordedAt: z.string().datetime(),
  informant: z.object({ role: z.enum(["parent", "teacher", "child", "clinician", "document"]), sourceId: z.string().min(1).optional(), displayLabel: z.string().min(1) }),
  provenance: z.enum(["manual_entry", "questionnaire_import", "teacher_submission", "observation_note", "document_upload", "seed"]),
  collectedState: collectedState,
  verification: z.enum(["reported", "verified", "not_verified"]),
  payload: z.record(z.string(), z.unknown()),
  instrument: z.object({ key: z.string().min(1), version: z.string().min(1), displayName: z.string().min(1), definitionHash: z.string().regex(/^[a-f0-9]{64}$/), scoringMethodologyKey: z.string().min(1), scoringMethodologyVersion: z.string().min(1) }).optional(),
  responses: z.array(z.object({ itemKey: z.string().min(1), state: collectedState, rawValue: z.union([z.string(), z.number(), z.boolean(), z.null()]) })).optional(),
  sourceDocument: z.object({ sourceDocumentId: z.string().min(1), filename: z.string().min(1), mediaType: z.string().min(1), checksum: z.string().regex(/^[a-f0-9]{64}$/), recordedAt: z.string().datetime() }).optional(),
  supersedesSourceItemId: z.string().min(1).optional(),
});

const navigatorEvidencePackageSchema = z.object({
  schemaVersion: z.literal("1.0"),
  packageId: z.string().uuid(),
  packageKind: z.literal("sealed_evidence_package"),
  sourceSystem: z.string().min(1),
  sourceRecordId: z.string().min(1),
  sourceVersion: z.string().min(1),
  exportedAt: z.string().datetime(),
  subject: z.object({ externalId: z.string().min(1), namespace: z.string().min(1) }),
  sharingAuthorisation: z.object({ reference: z.string().min(1), grantedAt: z.string().datetime(), grantedByRole: z.enum(["parent", "clinician"]), scope: z.array(z.string().min(1)).min(1) }),
  seal: z.object({ version: z.number().int().positive(), manifestHash: z.string().regex(/^[a-f0-9]{64}$/), sealedAt: z.string().datetime(), guidelineVersion: z.string().min(1).optional() }),
  manifest: z.object({ algorithm: z.literal("sha256"), checksum: z.string().regex(/^[a-f0-9]{64}$/) }),
  items: z.array(evidencePackageItemV1Schema).min(1),
});

export const evidencePackageSchema = z.union([legacyEvidencePackageSchema, navigatorEvidencePackageSchema]);

export type EvidencePackage = z.infer<typeof evidencePackageSchema>;

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

export async function sha256Hex(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function parseVerifiedEvidencePackage(input: unknown): Promise<EvidencePackage> {
  const parsed = evidencePackageSchema.parse(input);
  const actual = await sha256Hex(parsed.items);
  if (actual !== parsed.manifest.checksum) throw new Error("Evidence Package checksum does not match its items.");
  if (parsed.schemaVersion === "1.0" && !parsed.sharingAuthorisation.scope.includes("monitor.evidence.import")) throw new Error("Evidence sharing authorisation does not include Monitor import.");
  return parsed;
}

export function evidencePackageCoverage(input: EvidencePackage) {
  if (input.schemaVersion === "0.1") return { categories: [...new Set(input.items.map((item) => item.type))], outstanding: 0 };
  return {
    categories: [...new Set(input.items.map((item) => item.category))],
    outstanding: input.items.filter((item) => item.category === "outstanding_information").length,
  };
}
