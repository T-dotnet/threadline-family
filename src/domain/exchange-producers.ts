import { z } from "zod";
import { evidencePackageItemV1Schema, parseVerifiedEvidencePackage, sha256Hex } from "./evidence-package";
import { measurementExchangeSchema, measurementResponseSchema, parseVerifiedMeasurementImport } from "./measurement-import";

const sharingAuthorisationSchema = z.object({
  reference: z.string().min(1),
  grantedAt: z.string().datetime(),
  grantedByRole: z.enum(["parent", "clinician"]),
  scope: z.array(z.string().min(1)).min(1),
});

export const transferControlSchema = z.object({
  schemaVersion: z.literal("1.0"),
  controlId: z.string().uuid(),
  sourceSystem: z.string().min(1),
  sourceRecordId: z.string().min(1),
  sourceVersion: z.string().min(1),
  targetContract: z.enum(["evidence-package", "measurement-exchange"]),
  action: z.enum(["correct", "withdraw"]),
  targetTransferId: z.string().uuid(),
  replacementTransferId: z.string().uuid().optional(),
  reason: z.string().min(1),
  effectiveAt: z.string().datetime(),
  subject: z.object({ externalId: z.string().min(1), namespace: z.string().min(1) }),
  sharingAuthorisation: sharingAuthorisationSchema,
}).superRefine((value, context) => {
  if (value.action === "correct" && !value.replacementTransferId) {
    context.addIssue({ code: "custom", path: ["replacementTransferId"], message: "A correction must identify its replacement transfer." });
  }
  if (value.action === "withdraw" && value.replacementTransferId) {
    context.addIssue({ code: "custom", path: ["replacementTransferId"], message: "A withdrawal cannot silently nominate a replacement." });
  }
});

export type TransferControl = z.infer<typeof transferControlSchema>;
export type EvidencePackageItemV1 = z.infer<typeof evidencePackageItemV1Schema>;
export type MeasurementExchangeResponse = z.infer<typeof measurementResponseSchema>;

export async function produceEvidencePackageV1(input: {
  packageId?: string;
  sourceSystem: string;
  sourceRecordId: string;
  sourceVersion: string;
  exportedAt: string;
  subject: { externalId: string; namespace: string };
  sharingAuthorisation: z.infer<typeof sharingAuthorisationSchema>;
  sealedAt: string;
  sealVersion: number;
  guidelineVersion?: string;
  items: EvidencePackageItemV1[];
}) {
  const checksum = await sha256Hex(input.items);
  const manifestHash = await sha256Hex({
    schemaVersion: "1.0",
    sourceSystem: input.sourceSystem,
    sourceRecordId: input.sourceRecordId,
    sourceVersion: input.sourceVersion,
    subject: input.subject,
    sharingAuthorisation: input.sharingAuthorisation,
    itemChecksum: checksum,
  });
  const candidate = {
    schemaVersion: "1.0" as const,
    packageId: input.packageId ?? crypto.randomUUID(),
    packageKind: "sealed_evidence_package" as const,
    sourceSystem: input.sourceSystem,
    sourceRecordId: input.sourceRecordId,
    sourceVersion: input.sourceVersion,
    exportedAt: input.exportedAt,
    subject: input.subject,
    sharingAuthorisation: input.sharingAuthorisation,
    seal: { version: input.sealVersion, manifestHash, sealedAt: input.sealedAt, ...(input.guidelineVersion ? { guidelineVersion: input.guidelineVersion } : {}) },
    manifest: { algorithm: "sha256" as const, checksum },
    items: input.items,
  };
  return parseVerifiedEvidencePackage(candidate);
}

export async function produceMeasurementExchangeV1(input: {
  exchangeId?: string;
  sourceSystem: string;
  sourceRecordId: string;
  sourceVersion: string;
  exportedAt: string;
  submittedAt: string;
  measuredAt: string;
  subject: { externalId: string; namespace: string };
  sharingAuthorisation: z.infer<typeof sharingAuthorisationSchema>;
  instrument: { key: string; version: string; displayName: string; definitionHash: string };
  informant: { role: "parent" | "teacher" | "clinician" | "child"; sourceId: string; displayLabel: string };
  scoring: {
    methodologyKey: string;
    methodologyVersion: string;
    calculatedAt: string;
    values: Record<string, number>;
    answeredCounts: Record<string, number>;
    missingAsZero: false;
    calculationProvenance: Record<string, unknown>;
  };
  responses: MeasurementExchangeResponse[];
}) {
  const candidate = {
    schemaVersion: "1.0" as const,
    exchangeId: input.exchangeId ?? crypto.randomUUID(),
    sourceSystem: input.sourceSystem,
    sourceRecordId: input.sourceRecordId,
    sourceVersion: input.sourceVersion,
    exportedAt: input.exportedAt,
    submittedAt: input.submittedAt,
    measuredAt: input.measuredAt,
    subject: input.subject,
    sharingAuthorisation: input.sharingAuthorisation,
    instrument: input.instrument,
    informant: input.informant,
    scoring: input.scoring,
    manifest: { algorithm: "sha256" as const, checksum: await sha256Hex(input.responses) },
    responses: input.responses,
  };
  measurementExchangeSchema.parse(candidate);
  return parseVerifiedMeasurementImport(candidate);
}

export function produceTransferControl(input: Omit<TransferControl, "schemaVersion" | "controlId"> & { controlId?: string }): TransferControl {
  return transferControlSchema.parse({ ...input, schemaVersion: "1.0", controlId: input.controlId ?? crypto.randomUUID() });
}
