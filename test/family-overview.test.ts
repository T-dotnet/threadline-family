import { describe, expect, it } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { familyChildOverview } from "../src/domain/family-overview";
import type { DemoState, MeasurementRequest, MeasurementSession, ReviewReport } from "../src/domain/model";

const patientId = "patient-priya";
const contributorId = "family-asha";
const request = (id: string, changes: Partial<MeasurementRequest> = {}): MeasurementRequest => ({
  ...initialDemoState.measurementRequests[0], id, patientId, dueDate: "2026-12-10", ...changes,
});
const report = (id: string, changes: Partial<ReviewReport> = {}): ReviewReport => ({
  id, patientId, audience: "family", status: "approved", sharingStatus: "shared", revokedAt: null,
  sharedAt: "2026-12-01T00:00:00Z", createdAt: "2026-12-01T00:00:00Z", content: { familyNarrative: `Shared words ${id}` }, ...changes,
} as ReviewReport);
const draft = (id: string, requestId: string, changes: Partial<MeasurementSession> = {}): MeasurementSession => ({
  id, patientId, requestId, contributorId, status: "in_progress", instrumentKey: "swan", instrumentVersion: "phenx-px121502",
  savedAt: "2026-12-04T00:00:00Z", responses: [{ itemKey: "first", state: "answered", rawValue: 0, savedAt: "2026-12-04T00:00:00Z" }], ...changes,
} as MeasurementSession);

describe("Family child overview boundaries", () => {
  it("selects the current shared summary and excludes restricted reports and other children", () => {
    const state = structuredClone(initialDemoState);
    state.reviewReports = [report("old"), report("current", { supersedesId: "old", sharedAt: "2026-12-02T00:00:00Z" }),
      report("draft", { status: "draft" }), report("withheld", { sharingStatus: "withheld" }),
      report("revoked", { revokedAt: "2026-12-04T00:00:00Z" }), report("private", { audience: "clinician" }),
      report("other-child", { patientId: "other" })];
    state.actions = [
      { id: "family-open", patientId, title: "Family task", detail: "", dueLabel: "", audience: "family", status: "open" },
      { id: "private", patientId, title: "Private task", detail: "", dueLabel: "", audience: "clinician", status: "open" },
      { id: "done", patientId, title: "Completed task", detail: "", dueLabel: "", audience: "family", status: "complete" },
      { id: "other-child", patientId: "other", title: "Other child task", detail: "", dueLabel: "", audience: "family", status: "open" },
    ];
    const overview = familyChildOverview(state, patientId, contributorId);
    expect(overview.summary?.id).toBe("current");
    expect(overview.summaryText).toBe("Shared words current");
    expect(overview.actions.map((action) => action.id)).toEqual(["family-open"]);
  });

  it("counts only parent assignments and prioritises the current contributor's saved draft", () => {
    const state = structuredClone(initialDemoState);
    state.measurementRequests = [request("earliest", { dueDate: "2026-12-05" }), request("own-draft"),
      request("done", { status: "completed" }), request("teacher", { respondent: "teacher" }),
      request("other-child", { patientId: "other" }), request("cancelled", { status: "cancelled" })];
    state.measurementSessions = [draft("another-parent", "earliest", { contributorId: "other-family" }), draft("own", "own-draft")];
    const questionnaires = familyChildOverview(state, patientId, contributorId).questionnaires;
    expect(questionnaires).toMatchObject({ completed: 1, total: 3, percent: 33, nextRequest: { id: "own-draft" }, nextProgress: { started: true, total: null, percent: null } });
    expect(questionnaires.open.map((item) => item.id)).toEqual(["own-draft", "earliest"]);
    expect(questionnaires.nextProgress).not.toHaveProperty("draft");
    const otherContributor = familyChildOverview(state, patientId, "unrelated-family").questionnaires;
    expect(otherContributor.nextRequest?.id).toBe("earliest");
    expect(otherContributor.nextProgress?.started).toBe(false);
  });

  it("uses the recorded next review and leaves missing summary and questionnaire totals empty", () => {
    const state: DemoState = structuredClone(initialDemoState);
    state.reviewReports = [];
    state.measurementRequests = [];
    state.patients[0].nextReviewDate = null;
    state.reviewInstances = [{ patientId, scheduledOn: "2026-12-07", status: "planned" }] as DemoState["reviewInstances"];
    const empty = familyChildOverview(state, patientId, contributorId);
    expect(empty.summary).toBeUndefined();
    expect(empty.summaryText).toBeUndefined();
    expect(empty.questionnaires).toMatchObject({ open: [], completed: 0, total: 0, nextProgress: null });
    expect(empty.nextReviewDate).toBeNull();
    state.patients[0].nextReviewDate = "2026-12-14";
    expect(familyChildOverview(state, patientId, contributorId).nextReviewDate).toBe("2026-12-14");
  });
});
