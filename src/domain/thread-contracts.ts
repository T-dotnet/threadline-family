import { z } from "zod";
import { canonicalJson, sha256Hex } from "./evidence-package";

export const threadSystemSchema = z.enum(["snap5", "navigator", "monitor"]);
export const threadSourceSystemSchema = z.enum(["snap5", "navigator"]);
export const threadReceiverSystemSchema = z.enum(["navigator", "monitor"]);

const authoritySchema = z.object({
  role: z.enum(["parent", "guardian", "clinician"]),
  authorityBasis: z.string().min(1),
});

export const connectionGrantSchema = z.object({
  grantVersion: z.number().int().positive(),
  selectionMode: z.enum(["all_eligible", "selected"]),
  categories: z.array(z.string().min(1)).min(1),
  selectedItemKeys: z.array(z.string().min(1)).optional(),
  instrumentScope: z.array(z.string().min(1)),
  includeDocuments: z.boolean(),
  syncMode: z.enum(["automatic", "approve_each"]),
  approvedBy: authoritySchema,
  approvedAt: z.string().datetime(),
  recentAuthAt: z.string().datetime(),
  changeKind: z.enum(["initial", "expansion", "narrowing", "mode_change"]),
  onwardSharing: z.object({
    allowedReceivers: z.array(z.literal("monitor")),
    includeInEvidenceReport: z.boolean(),
  }).optional(),
  initiatedBy: z.object({
    role: z.enum(["parent", "guardian", "clinician"]),
    system: threadSystemSchema,
    connectionRequestId: z.string().uuid().optional(),
  }).optional(),
}).superRefine((grant, context) => {
  if (grant.selectionMode === "selected" && !grant.selectedItemKeys?.length) {
    context.addIssue({ code: "custom", path: ["selectedItemKeys"], message: "Selected sharing requires at least one item." });
  }
  if (grant.changeKind === "initial" && grant.grantVersion !== 1) {
    context.addIssue({ code: "custom", path: ["grantVersion"], message: "The initial grant must be version 1." });
  }
});

export const connectionInvitationSchema = z.object({
  schemaVersion: z.literal("1.0"),
  invitationId: z.string().uuid(),
  sourceSystem: threadSourceSystemSchema,
  sourceNamespace: z.string().min(1),
  sourceSubjectRef: z.string().min(1),
  receiverSystem: threadReceiverSystemSchema,
  proposedGrant: connectionGrantSchema,
  subjectProfile: z.object({
    firstName: z.string().optional(),
    dateOfBirth: z.string().date().optional(),
    birthYear: z.number().int().optional(),
    schoolYear: z.string().optional(),
    subjectType: z.enum(["child", "adolescent"]).optional(),
  }),
  createdBy: z.object({ role: z.enum(["parent", "guardian", "clinician"]) }),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  status: z.enum(["awaiting_family_authorisation", "issued", "claimed", "established", "expired", "revoked", "superseded"]),
  supersedes: z.string().uuid().optional(),
  connectionRequestId: z.string().uuid().optional(),
}).superRefine((invitation, context) => {
  const duration = new Date(invitation.expiresAt).getTime() - new Date(invitation.createdAt).getTime();
  if (duration !== 7 * 24 * 60 * 60 * 1000) {
    context.addIssue({ code: "custom", path: ["expiresAt"], message: "Invitations must expire exactly seven days after creation." });
  }
  if (invitation.createdBy.role === "clinician" && invitation.status !== "awaiting_family_authorisation") {
    context.addIssue({ code: "custom", path: ["status"], message: "A clinician-created invitation must await family authorisation." });
  }
});

export const connectionRequestSchema = z.object({
  schemaVersion: z.literal("1.0"),
  requestId: z.string().uuid(),
  receiverSystem: z.enum(["monitor", "navigator"]),
  receiverRecordRef: z.string().min(1),
  sourceSystem: z.enum(["snap5", "navigator"]),
  requestedBy: z.object({ role: z.enum(["clinician", "guardian", "parent"]) }),
  suggestedCategories: z.array(z.string().min(1)),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  status: z.enum(["issued", "fulfilled", "expired", "revoked"]),
});

export const originKeySchema = z.object({
  originSystem: z.enum(["snap5", "navigator"]),
  originNamespace: z.string().min(1),
  originRecordId: z.string().min(1),
  originVersion: z.number().int().positive(),
  originContentSha256: z.string().regex(/^[a-f0-9]{64}$/),
  originSubjectRef: z.string().min(1).optional(),
  relayChain: z.array(z.object({
    system: z.enum(["snap5", "navigator"]),
    connectionId: z.string().uuid(),
    itemKey: z.string().min(1),
    receivedAt: z.string().datetime(),
  })).default([]),
});

export const exportPermissionSnapshotSchema = z.object({
  instrumentKey: z.string().min(1),
  registerVersion: z.string().min(1),
  itemWording: z.boolean(),
  responses: z.boolean(),
  scores: z.boolean(),
  scoreDetail: z.boolean().default(false),
  originalReports: z.boolean().default(false),
  limitations: z.array(z.string()).default([]),
});

export const threadDocumentSchema = z.object({
  documentId: z.string().uuid(),
  originalFilename: z.string().min(1).max(255),
  mimeType: z.enum(["application/pdf", "application/json", "text/plain"]),
  byteLength: z.number().int().positive().max(5 * 1024 * 1024),
  contentSha256: z.string().regex(/^[a-f0-9]{64}$/),
  contentUrl: z.string().url(),
  classification: z.enum(["synthetic", "real"]),
  scanStatus: z.enum(["not_scanned", "clean", "rejected"]),
});

export const threadItemSchema = z.object({
  schemaVersion: z.literal("1.1"),
  contract: z.enum(["evidence-package/1.1", "measurement-exchange/1.1"]),
  connectionId: z.string().uuid(),
  grantVersion: z.number().int().positive(),
  itemKey: z.string().min(1),
  itemVersion: z.number().int().positive(),
  supersedesVersion: z.number().int().positive().optional(),
  category: z.string().min(1),
  instrumentKey: z.string().min(1).optional(),
  instrumentVersion: z.string().min(1).optional(),
  confidentiality: z.enum(["shareable", "restricted"]),
  releaseStatus: z.enum(["released", "draft", "withdrawn"]),
  releasedAt: z.string().datetime(),
  origin: originKeySchema,
  exportPermissionsApplied: z.array(exportPermissionSnapshotSchema),
  onwardAuthorisation: z.object({
    originConnectionId: z.string().uuid(),
    originGrantVersion: z.number().int().positive(),
    allowedReceiver: z.literal("monitor"),
    checkedAt: z.string().datetime(),
  }).optional(),
  document: threadDocumentSchema.optional(),
  payload: z.record(z.string(), z.unknown()),
});

export const threadChangeEventSchema = z.object({
  seq: z.number().int().positive(),
  eventId: z.string().uuid(),
  connectionId: z.string().uuid(),
  type: z.enum(["item.available", "item.corrected", "item.withdrawn", "grant.changed", "connection.suspended", "connection.resumed", "connection.disconnected", "subject.identity_changed"]),
  itemKey: z.string().optional(),
  itemVersion: z.number().int().positive().optional(),
  supersedesVersion: z.number().int().positive().optional(),
  contract: z.enum(["evidence-package/1.1", "measurement-exchange/1.1"]).optional(),
  originKey: originKeySchema.optional(),
  contentSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  occurredAt: z.string().datetime(),
});

export const sourceStatusAssertionSchema = z.object({
  connectionId: z.string().uuid(),
  itemKey: z.string().min(1),
  itemVersion: z.number().int().positive(),
  grantVersion: z.number().int().positive(),
  stillShareable: z.boolean(),
  assertedAt: z.string().datetime(),
  assertionId: z.string().uuid().optional(),
});

export type ConnectionGrant = z.infer<typeof connectionGrantSchema>;
export type ConnectionInvitation = z.infer<typeof connectionInvitationSchema>;
export type ThreadItem = z.infer<typeof threadItemSchema>;
export type ThreadChangeEvent = z.infer<typeof threadChangeEventSchema>;
export type SourceStatusAssertion = z.infer<typeof sourceStatusAssertionSchema>;

export function invitationTokenHash(token: string) {
  return sha256Hex(token);
}

export async function contractContentHash(value: unknown) {
  return sha256Hex(canonicalJson(value));
}

export function assertRecentAuthentication(at: string, now = new Date(), maximumAgeMinutes = 15) {
  const age = now.getTime() - new Date(at).getTime();
  if (!Number.isFinite(age) || age < 0 || age > maximumAgeMinutes * 60_000) {
    throw new Error("Recent authentication is required.");
  }
}

export function assertFreshStatusAssertion(assertion: SourceStatusAssertion, expected: { connectionId: string; itemKey: string; itemVersion: number; grantVersion: number }, now = new Date()) {
  sourceStatusAssertionSchema.parse(assertion);
  if (now.getTime() - new Date(assertion.assertedAt).getTime() > 60_000) throw new Error("The source status assertion is stale.");
  if (assertion.connectionId !== expected.connectionId || assertion.itemKey !== expected.itemKey || assertion.itemVersion !== expected.itemVersion) throw new Error("The source status assertion does not identify this item.");
  if (assertion.grantVersion !== expected.grantVersion) throw new Error("The sharing grant changed before commit.");
  if (!assertion.stillShareable) throw new Error("The item is no longer authorised for sharing.");
}

export function isGrantExpansion(previous: ConnectionGrant, next: ConnectionGrant) {
  if (next.selectionMode === "all_eligible" && previous.selectionMode === "selected") return true;
  if (next.syncMode === "automatic" && previous.syncMode === "approve_each") return true;
  if (next.includeDocuments && !previous.includeDocuments) return true;
  if (next.categories.some((value) => !previous.categories.includes(value))) return true;
  if (next.instrumentScope.some((value) => !previous.instrumentScope.includes(value))) return true;
  if ((next.selectedItemKeys ?? []).some((value) => !(previous.selectedItemKeys ?? []).includes(value))) return true;
  if (next.onwardSharing && !previous.onwardSharing) return true;
  if (next.onwardSharing?.includeInEvidenceReport && !previous.onwardSharing?.includeInEvidenceReport) return true;
  return false;
}

export function assertItemEligible(item: ThreadItem, grant: ConnectionGrant) {
  threadItemSchema.parse(item);
  if (item.connectionId.length === 0 || item.grantVersion !== grant.grantVersion) throw new Error("The current grant does not cover this item.");
  if (item.releaseStatus !== "released") throw new Error("Only released information can be transferred.");
  if (item.confidentiality !== "shareable") throw new Error("Restricted information cannot be transferred.");
  if (!grant.categories.includes(item.category)) throw new Error("The item category is outside the sharing grant.");
  if (grant.selectionMode === "selected" && !grant.selectedItemKeys?.includes(item.itemKey)) throw new Error("The item has not been selected for sharing.");
  if (item.instrumentKey && !grant.instrumentScope.includes(item.instrumentKey)) throw new Error("The instrument is outside the sharing grant.");
  if (item.document && !grant.includeDocuments) throw new Error("Document transfer is not authorised.");
  for (const permission of item.exportPermissionsApplied) {
    if (permission.instrumentKey === item.instrumentKey && !permission.responses && "responses" in item.payload) throw new Error("Response export is not permitted.");
    if (permission.instrumentKey === item.instrumentKey && !permission.scores && "scores" in item.payload) throw new Error("Score export is not permitted.");
    if (permission.instrumentKey === item.instrumentKey && !permission.itemWording && "itemWording" in item.payload) throw new Error("Item wording export is not permitted.");
  }
}

export function assertSyntheticDocument(document: z.infer<typeof threadDocumentSchema>) {
  threadDocumentSchema.parse(document);
  if (document.classification !== "synthetic") throw new Error("Real document transfer is not approved.");
  if (document.scanStatus !== "clean") throw new Error("The document has not passed the malware scanning adapter.");
}

export function identityDifference(source: ConnectionInvitation["subjectProfile"], receiver: { firstName?: string; dateOfBirth?: string; birthYear?: number; age?: number; schoolYear?: string; subjectType?: "child" | "adolescent" }) {
  const sourceYear = source.dateOfBirth ? Number(source.dateOfBirth.slice(0, 4)) : source.birthYear;
  const receiverYear = receiver.dateOfBirth ? Number(receiver.dateOfBirth.slice(0, 4)) : receiver.birthYear;
  if (source.dateOfBirth && receiver.dateOfBirth && source.dateOfBirth !== receiver.dateOfBirth) return "material" as const;
  if (sourceYear && receiverYear && sourceYear !== receiverYear) return "material" as const;
  if (source.subjectType && receiver.subjectType && source.subjectType !== receiver.subjectType) return "material" as const;
  if (sourceYear && receiver.age !== undefined && Math.abs(new Date().getUTCFullYear() - sourceYear - receiver.age) > 1) return "material" as const;
  if ((source.firstName && receiver.firstName && source.firstName.toLocaleLowerCase() !== receiver.firstName.toLocaleLowerCase()) || source.schoolYear !== receiver.schoolYear) return "minor" as const;
  return "none" as const;
}
