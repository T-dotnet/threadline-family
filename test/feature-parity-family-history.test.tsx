import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { FamilyQuestionnairesView } from "../src/app/FamilyQuestionnairesView";
import { initialDemoState } from "../src/data/fixtures";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

const patientId = "patient-priya";
const definition = {
  key: "family-history-fixture", version: "1", displayName: "Saved family questionnaire",
  eligibleInformants: ["parent"], instructions: [],
  domains: [{ key: "recorded_value", label: "Saved value" }],
  items: [{ key: "saved-answer", prompt: "Original answer from this saved submission", responseType: "number", required: true, domainKey: "recorded_value" }],
  scoring: { key: "fixture_recorded", version: "1", method: "configured_aggregates", decimals: 2, outputs: [] },
};

function request(id: string, status: string, options: object = {}) {
  return { id, patientId, instrumentKey: definition.key, instrumentVersion: definition.version, instrumentDefinitionId: "history-definition", displayName: `Questionnaire ${id}`, respondent: "parent", status, requestKind: "ad_hoc", planVersionId: null, dueDate: "2026-12-10", dueLabel: "Due 10 Dec", issuedAt: "2026-12-01T00:00:00Z", completedAt: status === "completed" ? "2026-12-02T10:30:00Z" : null, ...options };
}

beforeEach(() => {
  window.history.replaceState(null, "", "/#/home");
  const state: any = structuredClone(initialDemoState);
  const family = { ...state.users.find((item: any) => item.role === "family"), status: "active" };
  state.measurementRequests = [request("open-parent", "issued"), request("completed-parent", "completed"), request("cancelled-parent", "cancelled"), request("expired-parent", "expired"), request("completed-teacher", "completed", { respondent: "teacher" }), request("other-child", "completed", { patientId: "another-child" })];
  state.instrumentDefinitions = [{ id: "history-definition", key: definition.key, version: definition.version, displayName: definition.displayName, definition }];
  state.measurementSessions = [{ id: "saved-family-session", patientId, requestId: "completed-parent", instrumentKey: definition.key, instrumentVersion: definition.version, definitionHash: "fixture-source-hash", informant: "parent", status: "submitted", contributorId: family.id, contributorLabel: "Family", context: {}, assistance: {}, startedAt: "2026-12-02T10:00:00Z", savedAt: "2026-12-02T10:30:00Z", submittedAt: "2026-12-02T10:30:00Z", responses: [{ itemKey: "saved-answer", state: "answered", rawValue: 0 }] }];
  state.measurementResults = [{ id: "saved-family-result", patientId, sessionId: "saved-family-session", instrumentKey: definition.key, instrumentVersion: definition.version, informant: "parent", observedOn: "2026-12-02", scoringKey: "fixture_recorded", scoringVersion: "1", values: { recorded_value: 0 }, answeredCounts: { recorded_value: 1 }, calculationProvenance: { missingAsZero: false }, sourceKind: "collected", raterKey: family.id, raterLabel: "Family" }, { id: "other-child-result", patientId: "another-child", sessionId: "another-session", instrumentKey: "unavailable-other-child", instrumentVersion: "1", informant: "parent", observedOn: "2026-12-03", scoringKey: "fixture_recorded", scoringVersion: "1", values: { recorded_value: 999 }, answeredCounts: { recorded_value: 1 }, calculationProvenance: {}, sourceKind: "collected", raterKey: "another-parent" }];
  hook = { state, user: family, loading: false, store: { accessiblePatients: () => state.patients, patientForUser: (_: unknown, id: string) => state.patients.find((item: any) => item.id === id) }, confirmMeasurementBaseline: vi.fn(), reviewEvidenceImportItem: vi.fn(), startMeasurementSession: vi.fn(), saveMeasurementResponse: vi.fn(), submitMeasurementSession: vi.fn() };
});

function familyView(props: object = {}) {
  return render(<FamilyQuestionnairesView patientId={patientId} onOpenRequest={vi.fn()} onShowAll={vi.fn()} {...props} />);
}

describe("Restored family questionnaire history", () => {
  it("shows outstanding and completed requests together, and opens only the selected result", () => {
    familyView();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    const list = within(screen.getByRole("list", { name: "Your questionnaires" }));
    expect(list.getByRole("button", { name: "Start Questionnaire open-parent, due 10 Dec 2026" })).toBeVisible();
    const completed = within(list.getByRole("heading", { name: "Questionnaire completed-parent" }).closest("li")!);
    expect(completed.getByRole("img", { name: "Completed" }).querySelector(".family-progress-ring-value")).toHaveAttribute("stroke-dasharray", "100 100");
    fireEvent.click(completed.getByRole("button", { name: /^Open details:/ }));
    expect(completed.getByRole("list", { name: "Measurement history" })).toBeVisible();
    expect(completed.getByText("0.00")).toBeVisible();
    fireEvent.click(completed.getByText("Inspect original responses"));
    expect(completed.getByText("Original answer from this saved submission")).toBeVisible();
    expect(completed.queryByText("999.00")).not.toBeInTheDocument();
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
  });

  it("retains completed, cancelled and expired parent requests without another child or teacher requests", () => {
    familyView({ section: "history" });
    const previous = within(screen.getByRole("list", { name: "Your questionnaires" }));
    expect(previous.getByText("Questionnaire completed-parent")).toBeInTheDocument();
    expect(previous.getByText("Questionnaire cancelled-parent")).toBeInTheDocument();
    expect(previous.getByText("Questionnaire expired-parent")).toBeInTheDocument();
    expect(previous.getByText("Questionnaire open-parent")).toBeInTheDocument();
    expect(previous.queryByText("Questionnaire completed-teacher")).not.toBeInTheDocument();
    expect(previous.queryByText("Questionnaire other-child")).not.toBeInTheDocument();
    expect(previous.getByText("Completed 2 Dec 2026")).toHaveAttribute("datetime", "2026-12-02T10:30:00Z");
    expect(previous.getAllByText("Requested for 10 Dec 2026")).toHaveLength(3);
  });

  it("reads original answers and scoring provenance, preserving a recorded zero", () => {
    familyView({ section: "history" });
    const history = within(screen.getByRole("list", { name: "Measurement history" }));
    expect(history.getByText("0.00")).toBeInTheDocument();
    const provenance = history.getByText(/Derived using fixture_recorded, version 1/);
    expect(provenance).not.toBeVisible();
    fireEvent.click(history.getByText("Result details"));
    expect(provenance).toBeVisible();
    expect(history.getByText("Instrument version 1.")).toBeVisible();
    expect(history.getByText("Record reference: saved-family-result")).toBeVisible();
    expect(history.getByText("Original answer from this saved submission")).not.toBeVisible();
    fireEvent.click(history.getByText("Inspect original responses"));
    expect(history.getByText("Original answer from this saved submission")).toBeVisible();
    expect(history.getByText("0", { exact: true })).toBeVisible();
    expect(screen.queryByText("999.00")).not.toBeInTheDocument();
  });

  it("keeps clinician baseline and imported-evidence review actions out of family history", () => {
    familyView({ section: "history" });
    for (const name of ["Mark historical reference", "Establish treatment baseline", "Still relevant", "Needs updating", "Missing", "Preview package", "Authorise import"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    expect(hook.confirmMeasurementBaseline).not.toHaveBeenCalled();
    expect(hook.reviewEvidenceImportItem).not.toHaveBeenCalled();
  });

  it("keeps legacy history destinations available without restoring tabs", () => {
    familyView({ section: "history" });
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Measurement history" })).toBeVisible();
  });

  it("resumes only the current contributor's assigned draft without starting a new session", async () => {
    const onShowAll = vi.fn();
    hook.state.measurementSessions.push({ ...hook.state.measurementSessions[0], id: "another-parents-draft", requestId: "open-parent", contributorId: "another-parent", status: "in_progress" }, { ...hook.state.measurementSessions[0], id: "my-draft", requestId: "open-parent", contributorId: hook.user.id, status: "in_progress" });
    familyView({ requestId: "open-parent", section: "history", onShowAll });
    expect(await screen.findByRole("button", { name: "Save and close" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Previous questionnaires" })).not.toBeInTheDocument();
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save and close" }));
    expect(onShowAll).toHaveBeenCalledOnce();
  });

  it("loads the legacy history route with the combined list and saved results", async () => {
    window.history.replaceState(null, "", "/#/family/patient-priya/evidence/history");
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Measurement history" })).toBeVisible();
    expect(screen.getByRole("list", { name: "Your questionnaires" })).toBeVisible();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });
});
