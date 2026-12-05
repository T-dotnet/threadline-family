import { z } from "zod";
import { sha256Hex } from "./evidence-package";

const reviewFactSchema = z.object({
  key: z.string().min(1),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  recordedAt: z.string().datetime(),
  sourceReference: z.string().min(1),
  verification: z.enum(["reported", "clinician_recorded", "not_verified"]),
});

export const structuredReviewReturnSchema = z.object({
  schemaVersion: z.literal("1.0"),
  returnId: z.string().uuid(),
  sourceSystem: z.string().min(1),
  sourceRecordId: z.string().min(1),
  sourceVersion: z.string().min(1),
  submittedAt: z.string().datetime(),
  subject: z.object({ externalId: z.string().min(1), namespace: z.string().min(1) }),
  clinician: z.object({ externalId: z.string().min(1), namespace: z.string().min(1), displayName: z.string().min(1) }),
  authorisation: z.object({ reference: z.string().min(1), scope: z.array(z.string().min(1)).min(1), grantedAt: z.string().datetime() }),
  review: z.object({
    reviewType: z.string().min(1),
    occurredAt: z.string().datetime(),
    facts: z.array(reviewFactSchema),
    clinicianSummary: z.string().max(4000).optional(),
    agreedActions: z.array(z.object({ action: z.string().min(1), ownerRole: z.string().min(1), dueOn: z.string().date().nullable(), sourceReference: z.string().min(1) })),
    nextReviewOn: z.string().date().nullable(),
  }),
  correction: z.object({ supersedesReturnId: z.string().uuid(), reason: z.string().min(1) }).optional(),
  manifest: z.object({ algorithm: z.literal("sha256"), checksum: z.string().regex(/^[a-f0-9]{64}$/) }),
});

export type StructuredReviewReturn = z.infer<typeof structuredReviewReturnSchema>;

export async function produceStructuredReviewReturn(input: Omit<StructuredReviewReturn, "schemaVersion" | "returnId" | "manifest"> & { returnId?: string }) {
  const payload = {
    schemaVersion: "1.0" as const,
    returnId: input.returnId ?? crypto.randomUUID(),
    sourceSystem: input.sourceSystem,
    sourceRecordId: input.sourceRecordId,
    sourceVersion: input.sourceVersion,
    submittedAt: input.submittedAt,
    subject: input.subject,
    clinician: input.clinician,
    authorisation: input.authorisation,
    review: input.review,
    ...(input.correction ? { correction: input.correction } : {}),
  };
  return structuredReviewReturnSchema.parse({ ...payload, manifest: { algorithm: "sha256", checksum: await sha256Hex(payload) } });
}

export async function parseVerifiedStructuredReviewReturn(input: unknown) {
  const parsed = structuredReviewReturnSchema.parse(input);
  if (!parsed.authorisation.scope.includes("monitor.structured-review.import")) throw new Error("Structured review authorisation does not include Monitor import.");
  const { manifest: _manifest, ...payload } = parsed;
  if (await sha256Hex(payload) !== parsed.manifest.checksum) throw new Error("Structured review checksum does not match its payload.");
  return parsed;
}

export class StructuredReviewLedger {
  private readonly records = new Map<string, StructuredReviewReturn>();
  private readonly sourceVersions = new Map<string, string>();

  import(review: StructuredReviewReturn) {
    const sourceKey = `${review.sourceSystem}:${review.sourceRecordId}:${review.sourceVersion}`;
    const existingId = this.sourceVersions.get(sourceKey);
    if (existingId) return { outcome: "duplicate" as const, returnId: existingId };
    if (review.correction && !this.records.has(review.correction.supersedesReturnId)) throw new Error("Correction target is not present in the receiving ledger.");
    this.records.set(review.returnId, review);
    this.sourceVersions.set(sourceKey, review.returnId);
    return { outcome: review.correction ? "corrected" as const : "imported" as const, returnId: review.returnId };
  }
}
