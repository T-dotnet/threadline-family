import { describe, expect, it } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState, MeasurementResult, MeasurementSession, ReceivedThreadItem } from "../src/domain/model";
import type { StoryDevelopment } from "../src/domain/story";
import { storyContributorDetails, storyContributorSummary } from "../src/domain/story-contributors";

const patientId = "contributor-test-child";
function state(): DemoState { return structuredClone(initialDemoState); }
function result(id: string, raterKey?: string, overrides: Partial<MeasurementResult> = {}): MeasurementResult {
  return { id, patientId, sessionId: `session-${id}`, instrumentKey: "synthetic", instrumentVersion: "1", informant: "parent", observedOn: "2026-12-01", scoringKey: "synthetic", scoringVersion: "1", values: { first: 1, second: 2 }, answeredCounts: {}, calculationProvenance: {}, sourceKind: "collected", raterKey, raterLabel: "Parent", ...overrides };
}
function session(id: string, overrides: Partial<MeasurementSession> = {}): MeasurementSession {
  return { id, patientId, requestId: null, instrumentKey: "synthetic", instrumentVersion: "1", definitionHash: "synthetic", informant: "parent", status: "submitted", context: { purpose: "Interface fixture", source: "Synthetic" }, startedAt: "2026-12-01", savedAt: "2026-12-01", submittedAt: "2026-12-01", contributorId: null, invitationId: null, contributorLabel: "Parent", assistance: {}, responses: [], ...overrides };
}
function development(id: string, date = "2026-12-01"): StoryDevelopment {
  return { id, date, kind: "measurement", title: "Synthetic contribution", detail: "", source: "Synthetic" };
}
function measurementDevelopments(results: MeasurementResult[]): StoryDevelopment[] {
  return results.map((item) => development(`measurement-${item.id}`, item.observedOn));
}
function shared(id: string, namespace: string | null, informant: Record<string, unknown>, originSystem: "snap5" | "navigator" = "snap5"): ReceivedThreadItem {
  return { id, patientId, connectionId: "synthetic-connection", itemKey: id, itemVersion: 1, contract: "measurement-exchange/1.1", category: "measurement", instrumentKey: "synthetic", instrumentVersion: "1", originSystem, originRecordId: id, originVersion: 1, currentStatus: "current", clinicalStatus: "family_provided_history", baselineStatus: "not_baseline", derivativeReviewRequired: false, provenanceRoutes: [], itemSnapshot: { origin: namespace ? { originNamespace: namespace } : {}, payload: { informant } }, receivedAt: "2026-12-01" };
}

describe("Story contributor identities", () => {
  it("counts people once across results and keeps people with the same role and label separate", () => {
    const data = state();
    data.measurementResults = [result("first", "parent-a"), result("repeat", "parent-a"), result("other", "parent-b")];
    expect(storyContributorSummary(data, patientId, measurementDevelopments(data.measurementResults))).toEqual({ count: 2, hasUnattributed: false });
    const details = storyContributorDetails(data, patientId, [...measurementDevelopments(data.measurementResults), development("unattributed-note")]);
    expect(details.contributors.map((person) => person.contributionCount)).toEqual([2, 1]);
    expect(details.unattributedCount).toBe(1);
  });

  it("resolves recorded rater aliases to the same stable session contributor", () => {
    const data = state();
    data.measurementResults = [result("first", "form-alias-a"), result("second", "form-alias-b"), result("without-session", "form-alias-a")];
    data.measurementSessions = [session("session-first", { contributorId: "account-a" }), session("session-second", { contributorId: "account-a" })];
    expect(storyContributorSummary(data, patientId, measurementDevelopments(data.measurementResults))).toEqual({ count: 1, hasUnattributed: false });
  });

  it("prefers the account identity and preserves explicit external-to-account links", () => {
    const data = state();
    data.measurementResults = [result("first"), result("second"), result("external-only")];
    data.measurementSessions = [
      session("session-first", { contributorId: "account-a", externalInformantId: "external-a" }),
      session("session-second", { contributorId: "account-a", externalInformantId: "external-b" }),
      session("session-external-only", { externalInformantId: "external-b" }),
    ];
    expect(storyContributorSummary(data, patientId, measurementDevelopments(data.measurementResults))).toEqual({ count: 1, hasUnattributed: false });
  });

  it("does not conflate conflicting known people through an ambiguous rater alias", () => {
    const data = state();
    data.measurementResults = [result("first", "reused-alias"), result("second", "reused-alias"), result("unknown", "reused-alias")];
    data.measurementSessions = [session("session-first", { contributorId: "account-a" }), session("session-second", { contributorId: "account-b" })];
    expect(storyContributorSummary(data, patientId, measurementDevelopments(data.measurementResults))).toEqual({ count: 2, hasUnattributed: true });
  });

  it("does not identify people from roles, unknown markers, labels or invitation fallbacks", () => {
    const data = state();
    const invitationId = "c2c34189-e1c8-4bcd-a0c2-56fae6b085bb";
    const keys = [undefined, "", "  ", "parent", "caregiver", "teacher", "family", "system", "parent:unidentified", "teacher:unknown", "invitation-1", invitationId, `invite:${invitationId}`];
    data.measurementResults = keys.map((raterKey, index) => result(`unknown-${index}`, raterKey));
    data.measurementSessions = data.measurementResults.map((item) => session(item.sessionId, { invitationId }));
    expect(storyContributorSummary(data, patientId, measurementDevelopments(data.measurementResults))).toEqual({ count: 0, hasUnattributed: true });
  });

  it("scopes counts to the supplied chapter developments and patient", () => {
    const data = state();
    data.measurementResults = [result("current", "parent-a"), result("earlier", "parent-b", { observedOn: "2026-10-01" }), result("another-child", "parent-c", { patientId: "different-child" })];
    data.measurementSessions = [session("session-current", { patientId: "different-child", contributorId: "wrong-account" })];
    const current = measurementDevelopments(data.measurementResults.filter((item) => item.patientId === patientId && item.observedOn >= "2026-11-28"));
    expect(storyContributorSummary(data, patientId, current)).toEqual({ count: 1, hasUnattributed: false });
    expect(storyContributorSummary(data, patientId, [development("measurement-another-child")])).toEqual({ count: 0, hasUnattributed: true });
    expect(storyContributorSummary(data, patientId, [])).toEqual({ count: 0, hasUnattributed: false });
  });

  it("leaves source-only records unattributed instead of using recorder audit events", () => {
    const data = state();
    data.everydayObservations = [{ id: "parent-note", patientId, informant: "parent", category: "everyday", observationDate: "2026-12-01", observation: "Synthetic note", version: 1, supersedesId: null, correctionReason: "", sourceKind: "family_entry", sourceRecordKey: "parent-note", submittedAt: "2026-12-01" }];
    data.auditEvents = [{ id: "audit", patientId, actorId: "account-a", action: "everyday_observation_recorded", occurredAt: "2026-12-01", detail: { record_id: "parent-note" } }];
    expect(storyContributorSummary(data, patientId, [development("observation-parent-note"), development("review-clinician-entry")])).toEqual({ count: 0, hasUnattributed: true });
  });

  it("recognises the child's own records as one person without inferring a parent identity", () => {
    const data = state();
    data.measurementResults = [result("self", undefined, { informant: "child" })];
    data.childStructuredContributions = [{ id: "self-note", patientId, profileId: "profile", observedOn: "2026-12-01", category: "own_view", responseKind: "text", responseValue: { text: "Synthetic" }, ageAtContribution: 10, createdAt: "2026-12-01" }];
    data.everydayObservations = [{ id: "own-observation", patientId, informant: "child", category: "everyday", observationDate: "2026-12-01", observation: "Synthetic", version: 1, supersedesId: null, correctionReason: "", sourceKind: "facilitated", sourceRecordKey: "self", submittedAt: "2026-12-01" }];
    expect(storyContributorSummary(data, patientId, [development("measurement-self"), development("child-self-note"), development("observation-own-observation")])).toEqual({ count: 1, hasUnattributed: false });
    expect(storyContributorSummary(data, patientId, [development("child-self-note"), development("observation-parent-note")])).toEqual({ count: 1, hasUnattributed: true });
  });

  it("keeps shared original identities in their source namespaces", () => {
    const data = state();
    const informant = { role: "teacher", sourceId: "person-a", displayLabel: "Teacher" };
    data.receivedThreadItems = [shared("first", "school-a", informant), shared("repeat", "school-a", informant), shared("other-school", "school-b", informant), shared("other-system", "school-a", informant, "navigator")];
    expect(storyContributorSummary(data, patientId, data.receivedThreadItems.map((item) => development(`shared-${item.id}`)))).toEqual({ count: 3, hasUnattributed: false });
  });

  it("does not treat shared labels, missing namespaces or document IDs as original people", () => {
    const data = state();
    data.receivedThreadItems = [shared("label", "school-a", { role: "teacher", displayLabel: "Teacher A" }), shared("no-namespace", null, { role: "teacher", sourceId: "person-a" }), shared("document", "school-a", { role: "document", sourceId: "document-a" })];
    expect(storyContributorSummary(data, patientId, data.receivedThreadItems.map((item) => development(`shared-${item.id}`)))).toEqual({ count: 0, hasUnattributed: true });
  });
});
