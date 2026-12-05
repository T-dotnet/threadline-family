import { describe, expect, it } from "vitest";
import {
  assertFreshStatusAssertion,
  assertItemEligible,
  assertRecentAuthentication,
  assertSyntheticDocument,
  connectionGrantSchema,
  connectionInvitationSchema,
  identityDifference,
  isGrantExpansion,
  type ConnectionGrant,
  type SourceStatusAssertion,
  type ThreadChangeEvent,
  type ThreadItem,
} from "../src/domain/thread-contracts";
import { ThreadReceiver, type ReceiverConnection } from "../src/domain/thread-sync";

const connectionId = "11111111-1111-4111-8111-111111111111";
const secondConnectionId = "22222222-2222-4222-8222-222222222222";
const now = new Date("2026-11-27T06:00:00.000Z");

function grant(overrides: Partial<ConnectionGrant> = {}): ConnectionGrant {
  return connectionGrantSchema.parse({
    grantVersion: 1,
    selectionMode: "all_eligible",
    categories: ["measurement", "document", "perspective"],
    instrumentScope: ["swan", "snap5-synthetic-test"],
    includeDocuments: true,
    syncMode: "automatic",
    approvedBy: { role: "guardian", authorityBasis: "synthetic guardian relationship" },
    approvedAt: now.toISOString(),
    recentAuthAt: now.toISOString(),
    changeKind: "initial",
    ...overrides,
  });
}

function connection(overrides: Partial<ReceiverConnection> = {}): ReceiverConnection {
  return {
    connectionId,
    sourceSystem: "snap5",
    receiverSystem: "monitor",
    localRecordId: "patient-priya",
    sourceNamespace: "threadline.snap5.synthetic",
    sourceSubjectRef: "subject-priya-synthetic",
    status: "active",
    grant: grant(),
    feedCursor: 0,
    lastSuccessfulSyncAt: null,
    disconnectedAt: null,
    ...overrides,
  };
}

function event(overrides: Partial<ThreadChangeEvent> = {}): ThreadChangeEvent {
  return {
    seq: 1,
    eventId: crypto.randomUUID(),
    connectionId,
    type: "item.available",
    itemKey: "screening-priya",
    itemVersion: 1,
    contract: "measurement-exchange/1.1",
    contentSha256: "a".repeat(64),
    occurredAt: now.toISOString(),
    ...overrides,
  };
}

function item(overrides: Partial<ThreadItem> = {}): ThreadItem {
  return {
    schemaVersion: "1.1",
    contract: "measurement-exchange/1.1",
    connectionId,
    grantVersion: 1,
    itemKey: "screening-priya",
    itemVersion: 1,
    category: "measurement",
    instrumentKey: "swan",
    instrumentVersion: "phenx-px121502",
    confidentiality: "shareable",
    releaseStatus: "released",
    releasedAt: now.toISOString(),
    origin: {
      originSystem: "snap5",
      originNamespace: "threadline.snap5.synthetic",
      originRecordId: "screening-priya",
      originVersion: 1,
      originContentSha256: "a".repeat(64),
      originSubjectRef: "subject-priya-synthetic",
      relayChain: [],
    },
    exportPermissionsApplied: [{ instrumentKey: "swan", registerVersion: "synthetic-1", itemWording: false, responses: true, scores: true, scoreDetail: true, originalReports: false, limitations: ["Synthetic development content only."] }],
    payload: { responses: [{ itemKey: "synthetic-1", value: 1 }], scores: { inattention: 0.5 } },
    ...overrides,
  };
}

function assertion(overrides: Partial<SourceStatusAssertion> = {}): SourceStatusAssertion {
  return {
    connectionId,
    itemKey: "screening-priya",
    itemVersion: 1,
    grantVersion: 1,
    stillShareable: true,
    assertedAt: now.toISOString(),
    assertionId: crypto.randomUUID(),
    ...overrides,
  };
}

async function process(receiver: ThreadReceiver, eventId: string, value = item(), status = assertion(), clinicianConnected = false) {
  return receiver.process(eventId, async () => value, async () => status, { now, clinicianConnected, expectedSourceSubjectRef: "subject-priya-synthetic" });
}

describe("Goal D3 invitation and grant controls", () => {
  it("D3-AT-06 enforces seven-day invitations and clinician family authorisation", () => {
    const base = {
      schemaVersion: "1.0" as const,
      invitationId: crypto.randomUUID(),
      sourceSystem: "snap5" as const,
      sourceNamespace: "threadline.snap5.synthetic",
      sourceSubjectRef: "subject-priya-synthetic",
      receiverSystem: "monitor" as const,
      proposedGrant: grant(),
      subjectProfile: { firstName: "Priya", dateOfBirth: "2017-04-18", subjectType: "child" as const },
      createdBy: { role: "guardian" as const },
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 7 * 86400000).toISOString(),
      status: "issued" as const,
    };
    expect(connectionInvitationSchema.parse(base).status).toBe("issued");
    expect(() => connectionInvitationSchema.parse({ ...base, expiresAt: new Date(now.getTime() + 8 * 86400000).toISOString() })).toThrow(/seven days/i);
    expect(() => connectionInvitationSchema.parse({ ...base, createdBy: { role: "clinician" }, status: "issued" })).toThrow(/family authorisation/i);
  });

  it("D3-AT-13 recognises every scope expansion and does not misclassify narrowing", () => {
    const original = grant({ includeDocuments: false, selectionMode: "selected", selectedItemKeys: ["one"], syncMode: "approve_each", categories: ["measurement"] });
    expect(isGrantExpansion(original, grant({ grantVersion: 2, changeKind: "expansion", includeDocuments: true }))).toBe(true);
    expect(isGrantExpansion(original, grant({ grantVersion: 2, changeKind: "expansion", selectionMode: "all_eligible" }))).toBe(true);
    expect(isGrantExpansion(original, grant({ grantVersion: 2, changeKind: "expansion", syncMode: "automatic" }))).toBe(true);
    expect(isGrantExpansion(grant(), grant({ grantVersion: 2, changeKind: "narrowing", categories: ["measurement"], includeDocuments: false, syncMode: "approve_each" }))).toBe(false);
  });

  it("D3-AT-31 distinguishes material identity mismatches from minor differences", () => {
    expect(identityDifference({ firstName: "Priya", dateOfBirth: "2017-04-18", subjectType: "child" }, { firstName: "Priya", dateOfBirth: "2017-05-18", subjectType: "child" })).toBe("material");
    expect(identityDifference({ firstName: "Priya", dateOfBirth: "2017-04-18", subjectType: "child" }, { firstName: "Priyaa", dateOfBirth: "2017-04-18", subjectType: "child" })).toBe("minor");
    expect(identityDifference({ firstName: "Priya", dateOfBirth: "2017-04-18", subjectType: "child" }, { firstName: "Priya", dateOfBirth: "2017-04-18", subjectType: "child" })).toBe("none");
  });

  it("D3-AT-53 and D3-AT-54 fail closed on stale, changed or unavailable permission", () => {
    assertFreshStatusAssertion(assertion(), { connectionId, itemKey: "screening-priya", itemVersion: 1, grantVersion: 1 }, now);
    expect(() => assertFreshStatusAssertion(assertion({ stillShareable: false }), { connectionId, itemKey: "screening-priya", itemVersion: 1, grantVersion: 1 }, now)).toThrow(/no longer/i);
    expect(() => assertFreshStatusAssertion(assertion({ grantVersion: 2 }), { connectionId, itemKey: "screening-priya", itemVersion: 1, grantVersion: 1 }, now)).toThrow(/grant changed/i);
    expect(() => assertFreshStatusAssertion(assertion({ assertedAt: new Date(now.getTime() - 61_000).toISOString() }), { connectionId, itemKey: "screening-priya", itemVersion: 1, grantVersion: 1 }, now)).toThrow(/stale/i);
  });

  it("requires authentication within 15 minutes for establishment and expansion", () => {
    expect(() => assertRecentAuthentication(new Date(now.getTime() - 15 * 60_000).toISOString(), now)).not.toThrow();
    expect(() => assertRecentAuthentication(new Date(now.getTime() - 15 * 60_000 - 1).toISOString(), now)).toThrow(/recent authentication/i);
  });
});

describe("Goal D3 receiver integrity", () => {
  it("D3-AT-03 and D3-AT-04 preserve family history and stage clinician-connected imports", async () => {
    const family = new ThreadReceiver(); family.establish(connection()); const a = event(); family.enqueue(a, now); await process(family, a.eventId);
    expect([...family.received.values()][0]).toMatchObject({ clinicalStatus: "family_provided_history", baselineStatus: "not_baseline" });
    const clinician = new ThreadReceiver(); clinician.establish(connection()); const b = event(); clinician.enqueue(b, now); await process(clinician, b.eventId, item(), assertion(), true);
    expect([...clinician.received.values()][0]).toMatchObject({ clinicalStatus: "awaiting_clinician_review", baselineStatus: "not_baseline" });
  });

  it("D3-AT-11, D3-AT-23 and D3-AT-35 reject unreleased, restricted and unlicensed fields", () => {
    expect(() => assertItemEligible(item({ releaseStatus: "draft" }), grant())).toThrow(/released/i);
    expect(() => assertItemEligible(item({ confidentiality: "restricted" }), grant())).toThrow(/restricted/i);
    expect(() => assertItemEligible(item({ exportPermissionsApplied: [{ instrumentKey: "swan", registerVersion: "1", itemWording: false, responses: false, scores: true, scoreDetail: false, originalReports: false, limitations: [] }] }), grant())).toThrow(/response export/i);
  });

  it("D3-AT-19 and D3-AT-20 deduplicate by origin while retaining both routes", async () => {
    const receiver = new ThreadReceiver();
    receiver.establish(connection());
    receiver.establish(connection({ connectionId: secondConnectionId, sourceSystem: "navigator", sourceNamespace: "threadline.navigator.synthetic", sourceSubjectRef: "navigator-priya" }));
    const direct = event(); receiver.enqueue(direct, now); await process(receiver, direct.eventId);
    const relayed = event({ connectionId: secondConnectionId, seq: 1 }); receiver.enqueue(relayed, now);
    const relayedItem = item({ connectionId: secondConnectionId, onwardAuthorisation: { originConnectionId: connectionId, originGrantVersion: 1, allowedReceiver: "monitor", checkedAt: now.toISOString() } });
    const relayedAssertion = assertion({ connectionId: secondConnectionId });
    await receiver.process(relayed.eventId, async () => relayedItem, async () => relayedAssertion, { now, clinicianConnected: false });
    expect(receiver.received.size).toBe(1);
    expect([...receiver.received.values()][0].routes).toHaveLength(2);
    expect(receiver.activity.some(({ event: name }) => name === "duplicate_prevented")).toBe(true);
  });

  it("D3-AT-21, D3-AT-24, D3-AT-59 and D3-AT-60 enforce synthetic document boundaries", () => {
    const valid = { documentId: crypto.randomUUID(), originalFilename: "synthetic-report.pdf", mimeType: "application/pdf" as const, byteLength: 1024, contentSha256: "b".repeat(64), contentUrl: "https://partner.synthetic/content/1", classification: "synthetic" as const, scanStatus: "clean" as const };
    expect(() => assertSyntheticDocument(valid)).not.toThrow();
    expect(() => assertSyntheticDocument({ ...valid, classification: "real" })).toThrow(/real document/i);
    expect(() => assertSyntheticDocument({ ...valid, scanStatus: "rejected" })).toThrow(/malware/i);
    expect(() => assertSyntheticDocument({ ...valid, byteLength: 5 * 1024 * 1024 + 1 })).toThrow();
  });

  it("D3-AT-25 retains corrected history and flags confirmed derivatives", async () => {
    const receiver = new ThreadReceiver(); receiver.establish(connection());
    const first = event(); receiver.enqueue(first, now); await process(receiver, first.eventId);
    const originKey = [...receiver.received.keys()][0]; receiver.confirmCompatibleSeries(originKey, true); receiver.confirmBaseline(originKey, "historical_reference");
    const correction = event({ seq: 2, type: "item.corrected", itemVersion: 2, supersedesVersion: 1 }); receiver.enqueue(correction, now);
    await process(receiver, correction.eventId, item({ itemVersion: 2, supersedesVersion: 1, origin: { ...item().origin, originVersion: 2, originContentSha256: "c".repeat(64) } }), assertion({ itemVersion: 2 }));
    const versions = [...receiver.received.values()];
    expect(versions.find(({ originVersion }) => originVersion === 1)).toMatchObject({ status: "superseded", derivativeReviewRequired: true });
    expect(versions.find(({ originVersion }) => originVersion === 2)).toMatchObject({ status: "current", baselineStatus: "not_baseline" });
  });

  it("D3-AT-27 through D3-AT-30 stop sharing after disconnect or authority loss", () => {
    const receiver = new ThreadReceiver(); receiver.establish(connection()); const pending = event(); receiver.enqueue(pending, now);
    receiver.suspendAuthority(connectionId);
    expect(receiver.connections.get(connectionId)?.status).toBe("suspended_authority");
    expect(receiver.inbox.get(pending.eventId)?.status).toBe("cancelled");
    const receiver2 = new ThreadReceiver(); receiver2.establish(connection()); receiver2.disconnect(connectionId, "receiver_user", now);
    expect(() => receiver2.enqueue(event(), now)).toThrow(/not active/i);
  });

  it("D3-AT-34 refuses link conflicts and cross-route identity conflicts", async () => {
    const receiver = new ThreadReceiver(); receiver.establish(connection());
    expect(() => receiver.establish(connection({ connectionId: secondConnectionId, localRecordId: "another-patient" }))).toThrow(/different Monitor record/i);
    const incoming = event(); receiver.enqueue(incoming, now);
    const result = await receiver.process(incoming.eventId, async () => item({ origin: { ...item().origin, originSubjectRef: "wrong-child" } }), async () => assertion(), { now, clinicianConnected: false, expectedSourceSubjectRef: "subject-priya-synthetic" });
    expect(result.status).toBe("retry_wait");
    expect(result.lastError).toMatch(/identity conflict/i);
  });

  it("D3-AT-36, D3-AT-44 and D3-AT-45 separate compatibility confirmation from baseline selection", async () => {
    const receiver = new ThreadReceiver(); receiver.establish(connection()); const incoming = event(); receiver.enqueue(incoming, now); await process(receiver, incoming.eventId, item(), assertion(), true);
    const key = [...receiver.received.keys()][0];
    expect(() => receiver.confirmCompatibleSeries(key, false)).toThrow(/incompatible/i);
    receiver.confirmCompatibleSeries(key, true);
    expect(receiver.received.get(key)?.baselineStatus).toBe("not_baseline");
    receiver.confirmBaseline(key, "treatment_baseline");
    expect(receiver.received.get(key)?.baselineStatus).toBe("treatment_baseline");
  });

  it("D3-AT-51 and D3-AT-52 require onward authorisation but preserve independent direct routes", async () => {
    const receiver = new ThreadReceiver(); receiver.establish(connection({ sourceSystem: "navigator", sourceNamespace: "threadline.navigator.synthetic", sourceSubjectRef: "navigator-priya" }));
    const incoming = event(); receiver.enqueue(incoming, now);
    const result = await process(receiver, incoming.eventId, item({ origin: { ...item().origin, relayChain: [{ system: "navigator", connectionId, itemKey: "screening-priya", receivedAt: now.toISOString() }] } }));
    expect(result.status).toBe("retry_wait");
    expect(result.lastError).toMatch(/onward authorisation/i);
  });

  it("D3-AT-15 through D3-AT-17 and D3-AT-58 retain retries and require a reason to abandon dead letters", async () => {
    const receiver = new ThreadReceiver(); receiver.establish(connection()); const incoming = event(); receiver.enqueue(incoming, now);
    for (let attempt = 0; attempt < 3; attempt += 1) await process(receiver, incoming.eventId, item(), assertion({ stillShareable: false }));
    expect(receiver.inbox.get(incoming.eventId)?.status).toBe("dead_letter");
    expect(receiver.connections.get(connectionId)?.status).toBe("suspended_failure");
    expect(() => receiver.abandonDeadLetter(incoming.eventId, "")).toThrow(/reason/i);
    receiver.abandonDeadLetter(incoming.eventId, "Synthetic acceptance case closed.");
    expect(receiver.inbox.get(incoming.eventId)?.status).toBe("cancelled");
  });

  it("D3-AT-56 reports 24-hour delays and seven-day suspension thresholds", () => {
    const receiver = new ThreadReceiver(); receiver.establish(connection({ lastSuccessfulSyncAt: "2026-11-19T05:59:59.000Z" }));
    expect(receiver.syncHealth(connectionId, now)).toBe("suspended_failure");
    receiver.connections.get(connectionId)!.lastSuccessfulSyncAt = "2026-11-26T05:59:59.000Z";
    expect(receiver.syncHealth(connectionId, now)).toBe("delayed");
    receiver.connections.get(connectionId)!.lastSuccessfulSyncAt = "2026-11-27T05:59:59.000Z";
    expect(receiver.syncHealth(connectionId, now)).toBe("current");
  });

  it("D3-AT-57 records a sequence gap for reconciliation", () => {
    const receiver = new ThreadReceiver(); receiver.establish(connection()); receiver.enqueue(event({ seq: 3 }), now);
    expect(receiver.activity.some(({ event: name }) => name === "sync.sequence_gap")).toBe(true);
  });
});
