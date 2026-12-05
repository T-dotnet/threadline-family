import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PatientEvidencePanel } from "../src/app/PatientEvidencePanel";
import { MeasurementPanel } from "../src/app/MeasurementPanel";
import { CheckInBurdenPanel } from "../src/app/GoalD2Panels";
import { beforeAppNavigation } from "../src/app/app-navigation";
import { initialDemoState } from "../src/data/fixtures";
import type { MeasurementRequest, MeasurementResult } from "../src/domain/model";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
const patientId = "evidence-ui-child";
const props = { patientId };

function result(id: string, raterKey: string, observedOn: string, value: number, instrumentVersion = "1"): MeasurementResult {
  return { id, sessionId: `session-${id}`, patientId, instrumentKey: "interface_fixture", instrumentVersion, informant: "parent", observedOn,
    scoringKey: "interface_fixture", scoringVersion: "1", values: { interface_field: value }, answeredCounts: { interface_field: 1 },
    calculationProvenance: { syntheticInterfaceFixture: true }, sourceKind: "collected", raterKey, raterLabel: raterKey === "parent-a" ? "Caregiver A" : "Caregiver B" };
}

function request(id: string, requestKind: MeasurementRequest["requestKind"], status: MeasurementRequest["status"] = "issued", respondent: MeasurementRequest["respondent"] = "parent"): MeasurementRequest {
  return { id, patientId, instrumentKey: "interface_fixture", instrumentVersion: "1", instrumentDefinitionId: "interface-definition", displayName: `Interface request ${id}`,
    respondent, status, requestKind, planVersionId: requestKind === "plan" ? "interface-plan-v3" : null, dueDate: "2026-12-10", dueLabel: "Due 10 Dec", issuedAt: "2026-12-02T00:00:00Z", completedAt: status === "completed" ? "2026-12-02T00:00:00Z" : null };
}

beforeEach(() => {
  vi.clearAllMocks();
  const state: any = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId }];
  hook = { state, user: { id: "interface-clinician", role: "clinician", status: "approved" }, startMeasurementSession: vi.fn().mockResolvedValue("new-interface-session"),
    confirmMeasurementBaseline: vi.fn().mockResolvedValue(undefined), importEvidencePackage: vi.fn().mockResolvedValue(undefined), importMeasurement: vi.fn().mockResolvedValue(undefined) };
});

describe("Patient Evidence", () => {
  it("offers questionnaire access in an empty record and keeps collection actions in the workspace", () => {
    render(<PatientEvidencePanel {...props} />);
    expect(screen.queryByRole("tablist", { name: "Evidence views" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /evidence collections?/i })).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.getByRole("heading", { name: "No submitted results yet" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Estimated completion time" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Questionnaires" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Questionnaire summary" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Measurements over time" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview package", hidden: true })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import evidence" })).not.toBeInTheDocument();
    expect(screen.queryByText("Submission history and imports")).not.toBeInTheDocument();
    expect(screen.getByText(/View questionnaires or import existing evidence/)).toBeVisible();
    expect(hook.importMeasurement).not.toHaveBeenCalled();
    expect(hook.importEvidencePackage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "View questionnaires" }));
    expect(screen.getByRole("region", { name: "Questionnaire requests" })).toHaveTextContent("No questionnaires requested");
    expect(screen.queryByRole("button", { name: "Set up plan" })).not.toBeInTheDocument();
  });

  it("shows the completion estimate as summary text and restores focus when questionnaires close", () => {
    hook.state.measurementRequests = [request("in-progress", "plan", "in_progress"), request("completed", "ad_hoc", "completed")];
    const view = render(<PatientEvidencePanel {...props} section="requests" />);
    const summary = screen.getByRole("region", { name: "Questionnaire summary" });
    expect(summary).toHaveTextContent("1 outstanding");
    expect(summary).toHaveTextContent("About 3 minutes");
    expect(within(summary).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Estimated completion time" })).not.toBeInTheDocument();
    const trigger = screen.getByRole("button", { name: /evidence collections?/i, hidden: true });
    const dialog = screen.getByRole("dialog", { name: "Questionnaires" });
    expect(view.container.querySelector('[role="dialog"]')).toBeNull();
    expect(within(dialog).getByRole("heading", { name: "Questionnaires" })).toHaveFocus();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog", { name: "Questionnaires" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Questionnaires" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    view.rerender(<PatientEvidencePanel {...props} section="results" />);
    expect(screen.queryByRole("dialog", { name: "Questionnaires" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Questionnaire summary" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View time estimate" })).not.toBeInTheDocument();
  });

  it("includes every outstanding request in the completion estimate, across request types and respondents", () => {
    hook.state.measurementRequests = [
      request("issued", "plan", "issued"),
      request("pending", "ad_hoc", "pending", "teacher"),
      request("in-progress", "review", "in_progress"),
      request("overdue", "family_initiated", "overdue", "child"),
      request("draft", "ad_hoc", "draft"),
      request("completed", "ad_hoc", "completed"),
      request("cancelled", "plan", "cancelled"),
      request("expired", "review", "expired"),
      { ...request("other-child", "plan", "issued"), patientId: "other-child" },
    ];
    const view = render(<PatientEvidencePanel {...props} section="requests" />);
    expect(screen.getByRole("button", { name: /evidence collections?/i })).toHaveTextContent("4");
    const summary = screen.getByRole("region", { name: "Questionnaire summary" });
    expect(summary).toHaveTextContent("4 outstanding");
    expect(summary).toHaveTextContent("About 12 minutes");
    expect(screen.queryByRole("button", { name: "View time estimate" })).not.toBeInTheDocument();
    view.rerender(<CheckInBurdenPanel patientId={patientId} />);
    expect(screen.getByText("About 12 minutes")).toBeVisible();
    fireEvent.click(screen.getByText("What contributes to this estimate?"));
    const contributions = screen.getAllByRole("listitem");
    expect(contributions).toHaveLength(4);
    expect(contributions.map((item) => item.textContent)).toEqual([
      "Interface request issued, parent: about 3 minutes",
      "Interface request pending, teacher: about 3 minutes",
      "Interface request in-progress, parent: about 3 minutes",
      "Interface request overdue, child: about 3 minutes",
    ]);
  });

  it("shows zero minutes for an empty workload without counting drafts, closed requests or another child's tasks", () => {
    hook.state.measurementRequests = [
      request("draft", "ad_hoc", "draft"), request("completed", "plan", "completed"),
      request("cancelled", "review", "cancelled"), request("expired", "review", "expired"),
      { ...request("other-child", "plan", "issued"), patientId: "other-child" },
    ];
    hook.state.sleepLayerActivations = [{ patientId: "other-child", layerKey: "seven_night_diary", status: "active" }];
    render(<CheckInBurdenPanel patientId={patientId} />);
    expect(screen.getByRole("heading", { name: "Estimated completion time" })).toBeVisible();
    expect(screen.getByText("0 minutes")).toBeVisible();
    expect(screen.queryByText("About 1 minute")).not.toBeInTheDocument();
  });

  it("adds one minute for this child's active sleep diary and excludes inactive diaries", () => {
    hook.state.measurementRequests = [request("issued", "plan", "issued"), request("pending", "ad_hoc", "pending")];
    hook.state.sleepLayerActivations = [{ patientId, layerKey: "seven_night_diary", status: "active" }];
    const view = render(<PatientEvidencePanel {...props} section="requests" />);
    expect(screen.getByRole("region", { name: "Questionnaire summary" })).toHaveTextContent("About 7 minutes");
    hook.state.sleepLayerActivations = [{ patientId, layerKey: "seven_night_diary", status: "completed" }];
    view.rerender(<PatientEvidencePanel {...props} section="requests" />);
    expect(screen.getByRole("region", { name: "Questionnaire summary" })).toHaveTextContent("About 6 minutes");
    expect(screen.queryByRole("button", { name: "View time estimate" })).not.toBeInTheDocument();
  });

  it("shows an empty workload without a time action for drafts, closed requests and other patients", () => {
    hook.state.measurementRequests = [request("draft", "ad_hoc", "draft"), request("completed", "plan", "completed"), request("cancelled", "review", "cancelled"), request("expired", "review", "expired"), { ...request("other-child", "plan", "issued"), patientId: "other-child" }];
    hook.state.sleepLayerActivations = [{ patientId, layerKey: "seven_night_diary", status: "completed" }, { patientId: "other-child", layerKey: "seven_night_diary", status: "active" }];
    render(<PatientEvidencePanel {...props} section="requests" />);
    const summary = screen.getByRole("region", { name: "Questionnaire summary" });
    expect(summary).toHaveTextContent("No outstanding questionnaires");
    expect(summary).not.toHaveTextContent("About");
    expect(within(summary).queryByRole("button", { name: "View time estimate" })).not.toBeInTheDocument();
  });

  it("keeps a diary-only workload available in the summary and standalone breakdown", () => {
    hook.state.measurementRequests = [request("draft", "plan", "draft"), { ...request("other-child", "plan", "issued"), patientId: "other-child" }];
    hook.state.sleepLayerActivations = [{ patientId, layerKey: "seven_night_diary", status: "active" }];
    const view = render(<PatientEvidencePanel {...props} section="requests" />);
    const summary = screen.getByRole("region", { name: "Questionnaire summary" });
    expect(summary).toHaveTextContent("No outstanding questionnaires");
    expect(summary).toHaveTextContent("About 1 minute");
    expect(within(summary).queryByRole("button")).not.toBeInTheDocument();
    view.rerender(<CheckInBurdenPanel patientId={patientId} />);
    expect(screen.getByText("About 1 minute")).toBeVisible();
    fireEvent.click(screen.getByText("What contributes to this estimate?"));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Sleep diary entry: about 1 minute")).toBeVisible();
  });

  it("updates the summary when workload changes without exposing a time-estimate action", () => {
    hook.state.measurementRequests = [request("issued", "plan", "issued")];
    const view = render(<PatientEvidencePanel {...props} section="requests" />);
    expect(screen.getByRole("region", { name: "Questionnaire summary" })).toHaveTextContent("1 outstanding · About 3 minutes total");
    hook.state.measurementRequests = [request("issued", "plan", "completed")];
    view.rerender(<PatientEvidencePanel {...props} section="requests" />);
    expect(screen.getByRole("region", { name: "Questionnaire summary" })).toHaveTextContent("No outstanding questionnaires");
    expect(screen.queryByRole("dialog", { name: "Estimated completion time" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View time estimate" })).not.toBeInTheDocument();
    hook.state.measurementRequests = [request("new", "review", "issued")];
    view.rerender(<PatientEvidencePanel {...props} section="requests" />);
    expect(screen.queryByRole("dialog", { name: "Estimated completion time" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Questionnaire summary" })).toHaveTextContent("1 outstanding · About 3 minutes total");
    expect(screen.queryByRole("button", { name: "View time estimate" })).not.toBeInTheDocument();
  });

  it("keeps the monitoring plan strip out of Evidence while retaining the evidence controls", () => {
    hook.state.measurementPlans = [{ id: "interface-plan", patientId, name: "Monitoring plan", currentVersion: 3, status: "suspended" }];
    hook.state.measurementPlanVersions = [{ id: "interface-plan-v3", planId: "interface-plan", version: 3, profileKey: "interface-profile", profileVersion: 2, stageKey: "saved", effectiveFrom: "2026-12-02" }];
    hook.state.measurementProfiles = [
      { key: "interface-profile", version: 1, definition: { stages: [{ key: "saved", label: "Old profile stage" }] } },
      { key: "interface-profile", version: 2, provisional: true, definition: { defaultStage: "default", stages: [{ key: "default", label: "Default fixture stage" }, { key: "saved", label: "Saved fixture stage" }] } },
    ];
    render(<PatientEvidencePanel {...props} />);
    expect(screen.queryByRole("region", { name: "Monitoring plan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plan actions" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "Evidence views" })).not.toBeInTheDocument();
    const questionnaires = screen.getByRole("button", { name: /evidence collections?/i });
    expect(questionnaires.closest("header")).toContainElement(screen.getByRole("heading", { name: "Evidence" }));
    expect(screen.queryByRole("button", { name: "Collect evidence" })).not.toBeInTheDocument();
    fireEvent.click(questionnaires);
    expect(screen.getByRole("dialog", { name: "Questionnaires" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Monitoring plan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plan actions" })).not.toBeInTheDocument();
  });

  it("keeps each domain, rater, version and scoring method separate and retains zero values", () => {
    hook.state.measurementResults = [result("a-old", "parent-a", "2026-11-01", 1), result("a-new", "parent-a", "2026-12-02", 0), result("b-new", "parent-b", "2026-12-01", 7), result("v2", "parent-a", "2026-11-30", 5, "2"),
      { ...result("method2", "parent-a", "2026-11-29", 4), scoringVersion: "2" },
      { ...result("other-domain", "parent-a", "2026-11-28", 3), values: { other_interface_field: 3 } },
      { ...result("other-patient", "parent-b", "2026-12-02", 99), patientId: "other-patient" },
    ];
    render(<PatientEvidencePanel {...props} />);
    const list = screen.getByRole("list", { name: "Latest measurement results" });
    const rows = within(list).getAllByRole("article");
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveAccessibleName("interface field, Caregiver A");
    expect(rows[0]).toHaveTextContent("Caregiver A");
    expect(rows[0].querySelector("time")).toHaveAttribute("datetime", "2026-12-02");
    expect(rows[0]).toHaveTextContent("Latest value: 0");
    expect(within(list).queryByText("99")).not.toBeInTheDocument();
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
    expect(within(list).getAllByRole("img", { name: /trajectories/ })).toHaveLength(4);
    expect(within(rows[0].closest("li")!).getByRole("img", { name: /trajectories/ })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Measurements over time" })).not.toBeInTheDocument();
    fireEvent.click(within(rows[0]).getByRole("button", { name: /^History for/ }));
    const table = within(rows[0]).getByRole("table", { name: "Measurements over time for interface field, Caregiver A" });
    expect(table).toHaveTextContent("1 Nov 2026");
    expect(within(table).getByRole("cell", { name: "1" })).toBeInTheDocument();
    expect(table).toHaveTextContent("2 Dec 2026");
    expect(within(table).getByRole("cell", { name: "0" })).toBeInTheDocument();
    expect(within(table).queryByRole("cell", { name: "7" })).not.toBeInTheDocument();
  });

  it("integrates combined charts into Results and shares the result filters without truncating observations", () => {
    hook.state.measurementResults = [
      result("a-old", "parent-a", "2026-11-01", 1), result("a-new", "parent-a", "2026-12-02", 0),
      result("b-old", "parent-b", "2026-11-03", 3), result("b-new", "parent-b", "2026-12-01", 4),
      { ...result("other-measure-old", "parent-a", "2026-11-02", 5), instrumentKey: "another_fixture" },
      { ...result("other-measure-new", "parent-a", "2026-11-30", 6), instrumentKey: "another_fixture" },
      { ...result("other-patient", "parent-a", "2026-12-02", 99), patientId: "other-patient" },
    ];
    render(<PatientEvidencePanel {...props} />);
    expect(screen.queryByRole("tablist", { name: "Evidence views" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Trends and treatment" })).not.toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Latest measurement results" });
    const groups = within(list).getAllByRole("listitem");
    expect(groups).toHaveLength(2);
    expect(within(groups[0]).getAllByRole("article")).toHaveLength(2);
    expect(within(groups[0]).getAllByRole("img", { name: /trajectories/ })).toHaveLength(1);
    expect(within(list).getAllByRole("img", { name: /trajectories/ })).toHaveLength(2);
    expect(list).toHaveTextContent("Caregiver A");
    expect(list).toHaveTextContent("Caregiver B");
    expect(list).not.toHaveTextContent("99");
    expect(screen.queryByRole("region", { name: "Measurements over time" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: "Measure" }), { target: { value: "interface_fixture" } });
    const person = screen.getByRole("combobox", { name: "Person reporting" });
    fireEvent.change(person, { target: { value: (within(person).getByRole("option", { name: "Caregiver A" }) as HTMLOptionElement).value } });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search results" }), { target: { value: "2026-12-02" } });
    expect(within(list).getAllByRole("img", { name: /trajectories/ })).toHaveLength(1);
    expect(list).not.toHaveTextContent("Caregiver B");
    expect(within(list).getByRole("img", { name: /trajectories/ })).toHaveAccessibleName(/1 Nov 2026.*2 Dec 2026/);
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(list).toHaveTextContent("Latest value: 0");

    fireEvent.change(screen.getByRole("searchbox", { name: "Search results" }), { target: { value: "no matching measure" } });
    expect(screen.queryByRole("region", { name: "Measurements over time" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No matching results" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(within(screen.getByRole("list", { name: "Latest measurement results" })).getAllByRole("img", { name: /trajectories/ })).toHaveLength(2);
  });

  it("opens previous trends destinations on Results with the combined measurements available", () => {
    hook.state.measurementResults = [result("old", "parent-a", "2026-11-01", 1), result("new", "parent-a", "2026-12-02", 0)];
    render(<PatientEvidencePanel {...props} section="trends" />);
    expect(screen.queryByRole("tablist", { name: "Evidence views" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: /trajectories/ })).toBeVisible();
    expect(screen.getByRole("list", { name: "Latest measurement results" })).toBeVisible();
  });

  it("combines result search, measure and individual reporter filters without truncating history or losing zero values", () => {
    hook.state.measurementResults = [
      result("a-old", "parent-a", "2026-11-01", 1), result("a-new", "parent-a", "2026-12-02", 0),
      result("b-new", "parent-b", "2026-12-01", 7), result("a-version2", "parent-a", "2026-11-30", 5, "2"),
      { ...result("a-domain2", "parent-a", "2026-11-29", 3), values: { other_interface_field: 3 } },
      { ...result("another-measure", "parent-a", "2026-11-28", 2), instrumentKey: "another_fixture" },
      { ...result("other-patient", "parent-a", "2026-12-02", 99), patientId: "other-patient" },
    ];
    render(<PatientEvidencePanel {...props} />);
    const search = screen.getByRole("searchbox", { name: "Search results" });
    const measure = screen.getByRole("combobox", { name: "Measure" });
    const person = screen.getByRole("combobox", { name: "Person reporting" });
    const option = (label: string) => (within(person).getByRole("option", { name: label }) as HTMLOptionElement).value;
    expect(screen.getByRole("status")).toHaveTextContent("Showing 5 of 5 results");
    fireEvent.change(search, { target: { value: "   CAREGIVER   a   " } });
    fireEvent.change(measure, { target: { value: "interface_fixture" } });
    expect(within(screen.getByRole("list", { name: "Latest measurement results" })).getAllByRole("listitem")).toHaveLength(3);
    fireEvent.change(person, { target: { value: option("Caregiver B") } });
    expect(screen.getByRole("heading", { name: "No matching results" })).toBeVisible();
    fireEvent.change(person, { target: { value: option("Caregiver A") } });
    fireEvent.change(search, { target: { value: "2026-12-02" } });
    const list = screen.getByRole("list", { name: "Latest measurement results" });
    const rows = within(list).getAllByRole("article");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("Latest value: 0");
    expect(within(rows[0].closest("li")!).getByRole("img", { name: /trajectories/ }).querySelectorAll("[data-measurement-date]")).toHaveLength(2);
    fireEvent.click(within(rows[0]).getByRole("button", { name: /^History for/ }));
    expect(within(rows[0]).getByRole("table")).toHaveTextContent("1 Nov 2026");
    expect(within(list).queryByText("99")).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: "nothing matches" } });
    expect(screen.getByRole("heading", { name: "No matching results" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(measure).toHaveValue("");
    expect(person).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("Showing 5 of 5 results");
  });

  it("filters every result before applying the six-result limit and resets expansion when criteria change", () => {
    hook.state.measurementResults = Array.from({ length: 8 }, (_, index) => result(`result-${index}`, index === 0 ? "parent-a" : `reporter-${index}`, `2026-12-${String(index + 1).padStart(2, "0")}`, index, String(index + 1)));
    render(<PatientEvidencePanel {...props} />);
    expect(screen.getByRole("status")).toHaveTextContent("Showing 6 of 8 results");
    const person = screen.getByRole("combobox", { name: "Person reporting" });
    fireEvent.change(person, { target: { value: (within(person).getByRole("option", { name: "Caregiver A" }) as HTMLOptionElement).value } });
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 1 results (8 total)");
    expect(screen.getByRole("list", { name: "Latest measurement results" })).toHaveTextContent("Latest value: 0");
    expect(screen.queryByRole("button", { name: /^Show all/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Show all 8 results" }));
    expect(screen.getByRole("status")).toHaveTextContent("Showing 8 of 8 results");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search results" }), { target: { value: "1 Dec 2026" } });
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 1 results (8 total)");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search results" }), { target: { value: "" } });
    expect(screen.getByRole("status")).toHaveTextContent("Showing 6 of 8 results");
  });

  it("resets result search and filters when switching children", () => {
    hook.state.measurementResults = [result("first", "parent-a", "2026-12-02", 0), { ...result("second", "parent-b", "2026-12-01", 7), patientId: "second-child", instrumentKey: "another_fixture" }];
    const view = render(<PatientEvidencePanel {...props} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Measure" }), { target: { value: "interface_fixture" } });
    const person = screen.getByRole("combobox", { name: "Person reporting" });
    fireEvent.change(person, { target: { value: (within(person).getByRole("option", { name: "Caregiver A" }) as HTMLOptionElement).value } });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search results" }), { target: { value: "no match" } });
    view.rerender(<PatientEvidencePanel patientId="second-child" />);
    expect(screen.getByRole("searchbox", { name: "Search results" })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Measure" })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Person reporting" })).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 1 results");
    const list = screen.getByRole("list", { name: "Latest measurement results" });
    expect(list).toHaveTextContent("Caregiver B");
    expect(list).not.toHaveTextContent("Caregiver A");
  });

  it("keeps all request types identifiable in the shared timeline without truncation", () => {
    hook.state.measurementRequests = [request("scheduled", "plan"), ...Array.from({ length: 7 }, (_, index) => request(`one-off-${index}`, "ad_hoc")), request("review", "review"), request("family", "family_initiated")];
    render(<PatientEvidencePanel {...props} section="requests" />);
    const list = screen.getByRole("list", { name: "Questionnaire requests" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(10);
    const scheduled = rows.find((row) => within(row).queryByRole("heading", { name: "Interface request scheduled" }))!;
    expect(scheduled).toHaveTextContent("Scheduled");
    expect(scheduled).toHaveTextContent("Due 10 Dec 2026");
    for (let index = 0; index < 7; index++) expect(within(list).getByText(`Interface request one-off-${index}`)).toBeInTheDocument();
    expect(within(list).getByText("Interface request review")).toBeInTheDocument();
    expect(within(list).getByText("Interface request family")).toBeInTheDocument();
    expect(within(list).getByText("Family initiated", { exact: true })).toBeInTheDocument();
    expect(within(screen.getByRole("dialog", { name: "Questionnaires" })).queryByRole("heading", { name: "Measurement history" })).not.toBeInTheDocument();
  });

  it("uses only the current contributor's resumable session and prevents unissued requests from starting", () => {
    hook.state.measurementRequests = [request("child", "review", "issued", "child"), request("unissued", "review", "draft", "child")];
    hook.state.measurementSessions = [{ id: "another-contributor", patientId, requestId: "child", contributorId: "other-clinician", status: "in_progress" }];
    render(<PatientEvidencePanel {...props} section="requests" />);
    expect(screen.queryByRole("button", { name: "Resume" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Start facilitated" })).toHaveLength(1);
    expect(within(screen.getByRole("list", { name: "Questionnaire requests" })).getByText("Draft", { exact: true })).toBeVisible();
  });

  it("resumes the existing permitted session without creating another session", () => {
    hook.state.instrumentDefinitions = [{ id: "interface-definition", key: "interface_fixture", version: "1", contentHash: "interface-hash", definition: {
      displayName: "Synthetic interface questionnaire", instructions: [], items: [{ key: "field", prompt: "Interface test entry", responseType: "text", required: true }],
      scoring: { method: "none" },
    } }];
    hook.state.measurementRequests = [request("child", "review", "issued", "child")];
    hook.state.measurementSessions = [{ id: "saved-session", patientId, requestId: "child", contributorId: hook.user.id, status: "in_progress", instrumentKey: "interface_fixture", instrumentVersion: "1", definitionHash: "interface-hash", context: {}, responses: [] }];
    render(<PatientEvidencePanel {...props} section="requests" />);
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(screen.getByRole("heading", { name: "Synthetic interface questionnaire" })).toBeInTheDocument();
    expect(screen.getByText("Interface test entry")).toBeInTheDocument();
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save and close" }));
    expect(screen.getByRole("list", { name: "Questionnaire requests" })).toBeInTheDocument();
  });

  it("shows every current child's questionnaire without the count and filter row", () => {
    hook.state.measurementRequests = [request("scheduled-parent", "plan"), request("scheduled-teacher", "plan", "issued", "teacher"), request("finished", "review", "completed", "teacher"), request("one-off", "ad_hoc"), { ...request("other-child", "plan"), patientId: "another-child" }];
    render(<PatientEvidencePanel {...props} section="requests" />);
    expect(screen.queryByRole("button", { name: /^Filters/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Search questionnaires" })).not.toBeInTheDocument();
    expect(screen.queryByText("4 questionnaires", { exact: true })).not.toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Questionnaire requests" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
    for (const id of ["scheduled-parent", "scheduled-teacher", "finished", "one-off"]) expect(within(list).getByRole("heading", { name: `Interface request ${id}` })).toBeVisible();
    expect(within(list).queryByRole("heading", { name: "Interface request other-child" })).not.toBeInTheDocument();
  });

  it("shows the contributor session status and retains missing dates and request provenance", () => {
    hook.state.measurementRequests = [{ ...request("started", "plan", "issued", "child"), dueDate: null, dueLabel: "" }, request("finished", "review", "completed")];
    hook.state.measurementSessions = [{ id: "my-session", patientId, requestId: "started", contributorId: hook.user.id, status: "in_progress" }];
    render(<PatientEvidencePanel {...props} section="requests" />);
    const rows = within(screen.getByRole("list", { name: "Questionnaire requests" })).getAllByRole("listitem");
    const row = rows.find((item) => within(item).queryByRole("heading", { name: "Interface request started" }))!;
    expect(row).toHaveTextContent("In progress");
    expect(row).toHaveTextContent("No due date recorded");
    expect(row.querySelector("time")).toBeNull();
    expect(within(row).getByRole("button", { name: "Resume" })).toBeInTheDocument();
    const details = within(row).getByRole("button", { name: /^Request details for/ });
    expect(details).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(details);
    expect(details).toHaveAttribute("aria-expanded", "true");
    expect(within(row).getByRole("region", { name: /^Request details for/ })).toHaveAttribute("id", details.getAttribute("aria-controls"));
    expect(within(row).getByText("Record reference: started")).toBeVisible();
    expect(within(row).getByText("Instrument version")).toBeVisible();
    expect(within(row).getByText("2 Dec 2026")).toBeVisible();
    fireEvent.click(details);
    expect(details).toHaveAttribute("aria-expanded", "false");
    expect(within(row).queryByRole("region", { name: /^Request details for/ })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Interface request finished" })).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Resume" })).toBeVisible();
  });

  it("switches questionnaire lists when changing the selected child", () => {
    hook.state.measurementRequests = [request("first", "plan"), { ...request("second", "review"), patientId: "second-child" }];
    const view = render(<PatientEvidencePanel {...props} section="requests" />);
    expect(screen.getByRole("heading", { name: "Interface request first" })).toBeInTheDocument();
    view.rerender(<PatientEvidencePanel {...props} patientId="second-child" section="requests" />);
    expect(screen.queryByRole("heading", { name: "Interface request first" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Interface request second" })).toBeInTheDocument();
  });

  it("maps the former history destination to Results without a duplicate timeline", () => {
    hook.state.measurementResults = [result("history-result", "parent-a", "2026-12-02", 1)];
    const onSectionChange = vi.fn();
    render(<PatientEvidencePanel {...props} section="history" onSectionChange={onSectionChange} />);
    expect(onSectionChange).toHaveBeenCalledWith("results");
    expect(screen.queryByRole("tab", { name: "History and imports" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Latest results" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Measurement history" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Historical evidence" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^History for/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import evidence" })).not.toBeInTheDocument();
    expect(hook.importEvidencePackage).not.toHaveBeenCalled();
  });

  it("retains each timeline entry's source, date, baseline and original responses", () => {
    hook.state.measurementResults = [result("timeline-result", "parent-a", "2026-12-02", 0)];
    hook.state.instrumentDefinitions = [{ key: "interface_fixture", version: "1", definition: {
      displayName: "Synthetic interface questionnaire", domains: [{ key: "interface_field", label: "Interface value" }],
      items: [{ key: "interface_field", prompt: "Original interface answer" }],
    } }];
    hook.state.measurementSessions = [{ id: "session-timeline-result", patientId, responses: [{ itemKey: "interface_field", state: "answered", rawValue: 0 }] }];
    hook.state.measurementBaselines = [{ patientId, resultId: "timeline-result", baselineType: "treatment_baseline" }];
    hook.state.measurementImports = [{ patientId, importId: "timeline-import", instrumentKey: "interface_fixture", instrumentVersion: "1", respondent: "teacher", importedAt: "2026-12-01T00:00:00Z", originalImport: {
      instrument: { displayName: "Imported interface questionnaire" }, recordedAt: "2026-11-01", measuredAt: "2026-10-31",
      responses: [{ itemKey: "imported_field", state: "not_collected", rawValue: null }],
    } }];

    render(<MeasurementPanel patientId={patientId} showPlan={false} sections="history" />);
    const history = screen.getByRole("list", { name: "Measurement history" });
    const [imported, collected] = within(history).getAllByRole("listitem");
    expect(within(imported).getByText("teacher", { exact: true })).toBeVisible();
    expect(imported.querySelector("time")).toHaveAttribute("datetime", "2026-10-31");
    expect(within(imported).getByText("Source: Historical import")).toBeVisible();
    expect(within(imported).getByText("Record reference: timeline-import")).toBeVisible();
    expect(imported).toHaveTextContent("Measured at source on 31 Oct 2026");
    expect(within(collected).getByText("Caregiver A", { exact: true })).toBeVisible();
    expect(collected.querySelector("time")).toHaveAttribute("datetime", "2026-12-02");
    expect(within(collected).getByText("Source: Collected in Threadline")).toBeVisible();
    expect(collected).toHaveTextContent("treatment baseline");
    expect(collected).toHaveTextContent("0.00");
    expect(within(collected).queryByRole("button", { name: "Establish treatment baseline" })).not.toBeInTheDocument();
    expect(within(collected).getByText("Original interface answer")).not.toBeVisible();
    fireEvent.click(within(collected).getByText("Inspect original responses"));
    expect(within(collected).getByText("Original interface answer")).toBeVisible();
    fireEvent.click(within(imported).getByText("Inspect original responses"));
    expect(within(imported).getByText("not collected")).toBeVisible();
    expect(hook.confirmMeasurementBaseline).not.toHaveBeenCalled();
  });

  it("keeps questionnaire routes in sync with the dialog and restores focus to its link", () => {
    const onSectionChange = vi.fn();
    const view = render(<PatientEvidencePanel {...props} section="results" onSectionChange={onSectionChange} />);
    const questionnaires = screen.getByRole("button", { name: /evidence collections?/i });
    questionnaires.focus();
    fireEvent.click(questionnaires);
    expect(onSectionChange).toHaveBeenCalledWith("requests");
    expect(screen.getByRole("dialog", { name: "Questionnaires" })).toBeVisible();
    view.rerender(<PatientEvidencePanel {...props} section="requests" onSectionChange={onSectionChange} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onSectionChange).toHaveBeenLastCalledWith("results");
    expect(screen.queryByRole("dialog", { name: "Questionnaires" })).not.toBeInTheDocument();
    expect(questionnaires).toHaveFocus();
    view.rerender(<PatientEvidencePanel {...props} section="results" onSectionChange={onSectionChange} />);
    view.rerender(<PatientEvidencePanel {...props} section="requests" onSectionChange={onSectionChange} />);
    expect(screen.getByRole("dialog", { name: "Questionnaires" })).toBeVisible();
    const changesBeforeLeaving = onSectionChange.mock.calls.length;
    expect(fireEvent(window, new Event(beforeAppNavigation, { cancelable: true }))).toBe(true);
    expect(onSectionChange).toHaveBeenCalledTimes(changesBeforeLeaving);
    expect(screen.queryByRole("dialog", { name: "Questionnaires" })).not.toBeInTheDocument();
    view.rerender(<PatientEvidencePanel {...props} section="results" onSectionChange={onSectionChange} />);
    expect(screen.queryByRole("dialog", { name: "Questionnaires" })).not.toBeInTheDocument();
  });

  it("opens the exact selected observation in a dialog and restores focus to View responses", () => {
    hook.state.measurementResults = [result("old", "parent-a", "2026-11-01", 1), result("latest", "parent-a", "2026-12-02", 0), result("other-rater", "parent-b", "2026-12-01", 7)];
    const onSectionChange = vi.fn();
    render(<PatientEvidencePanel {...props} onSectionChange={onSectionChange} />);
    expect(screen.queryByRole("tablist", { name: "Evidence views" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Measurement history", hidden: true })).not.toBeInTheDocument();
    expect(screen.queryByText("Submission history and imports")).not.toBeInTheDocument();
    const latest = within(screen.getByRole("list", { name: "Latest measurement results" })).getAllByRole("article")[0];
    fireEvent.click(within(latest).getByRole("button", { name: /^History for/ }));
    const responses = within(latest).getByRole("button", { name: /View responses.*1 Nov 2026/ });
    responses.focus(); fireEvent.click(responses);
    expect(screen.queryByRole("dialog", { name: "Questionnaires" })).not.toBeInTheDocument();
    const dialog = screen.getByRole("dialog", { name: "Original responses" });
    const submission = within(dialog).getByRole("article");
    expect(submission).toHaveTextContent("1 Nov 2026");
    expect(submission).toHaveTextContent("Caregiver A");
    expect(submission).toHaveTextContent("1.00");
    expect(submission).not.toHaveTextContent("7.00");
    expect(within(dialog).queryByRole("list", { name: "Measurement history" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Historical evidence" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Original responses", level: 2 })).toHaveFocus();
    expect(onSectionChange).not.toHaveBeenCalled();
    expect(within(dialog).queryByRole("button", { name: "Show all submissions and imports" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Preview package" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog", { name: "Original responses" })).not.toBeInTheDocument();
    expect(responses).toHaveFocus();
    expect(within(latest).getByRole("table")).toBeVisible();
  });

  it("opens only the selected domain from History and restores the whole source only on request", () => {
    hook.state.instrumentDefinitions = [{ key: "interface_fixture", version: "1", displayName: "Interface questionnaire", definition: {
      key: "interface_fixture", version: "1", displayName: "Interface questionnaire",
      domains: [{ key: "interface_field", label: "Activity" }, { key: "other_interface_field", label: "Attention" }],
      items: [{ key: "activity-item", domainKey: "interface_field", prompt: "Recorded activity response" }, { key: "attention-item", domainKey: "other_interface_field", prompt: "Recorded attention response" }],
      scoring: { key: "interface_fixture", version: "1", method: "domain_mean", decimals: 2 },
    } }];
    hook.state.measurementResults = [{ ...result("two-domains", "parent-a", "2026-12-02", 2), values: { interface_field: 2, other_interface_field: 0 } }];
    hook.state.measurementSessions = [{ id: "session-two-domains", patientId, responses: [{ itemKey: "activity-item", state: "answered", rawValue: 2 }, { itemKey: "attention-item", state: "answered", rawValue: 0 }] }];
    render(<PatientEvidencePanel {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "History for Activity, Caregiver A" }));
    const activity = screen.getByRole("button", { name: /View responses.*Activity.*Caregiver A/ });
    activity.focus(); fireEvent.click(activity);
    const dialog = screen.getByRole("dialog", { name: "Original responses" });
    const scores = within(dialog).getByRole("region", { name: "Recorded scores" });
    expect(scores).toHaveTextContent("2.00");
    expect(scores).not.toHaveTextContent("0.00");
    expect(within(dialog).getByText("Recorded activity response")).toBeVisible();
    expect(within(dialog).queryByText("Recorded attention response")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "View full submission" }));
    expect(scores).toHaveTextContent("0.00");
    expect(within(dialog).getByRole("group", { name: "Attention responses" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(activity).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "History for Attention, Caregiver A" }));
    fireEvent.click(screen.getByRole("button", { name: /View responses.*Attention.*Caregiver A/ }));
    const next = screen.getByRole("dialog", { name: "Original responses" });
    expect(within(next).getByRole("region", { name: "Recorded scores" })).toHaveTextContent("0.00");
    expect(within(next).getByRole("region", { name: "Recorded scores" })).not.toHaveTextContent("2.00");
    expect(within(next).getByText("Recorded attention response")).toBeVisible();
    expect(within(next).queryByText("Recorded activity response")).not.toBeInTheDocument();
  });

  it("opens History and Source independently while keeping the trajectory visible", () => {
    hook.state.measurementResults = [result("older", "parent-a", "2026-11-01", 1), result("current", "parent-a", "2026-12-02", 0)];
    render(<PatientEvidencePanel {...props} />);
    const group = within(screen.getByRole("list", { name: "Latest measurement results" })).getAllByRole("listitem")[0];
    const row = within(group).getByRole("article");
    const history = within(row).getByRole("button", { name: /^History for/ });
    const source = within(row).getByRole("button", { name: /^Source for/ });
    expect(history).toHaveAttribute("aria-expanded", "false");
    expect(source).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(history);
    expect(within(row).getByRole("table")).toBeVisible();
    expect(source).toHaveAttribute("aria-expanded", "false");
    expect(within(row).queryByRole("region", { name: /^Source for/ })).not.toBeInTheDocument();
    fireEvent.click(source);
    expect(within(row).getByRole("region", { name: /^Source for/ })).toHaveTextContent("Scoring method");
    expect(within(row).getByRole("table")).toBeVisible();
    fireEvent.click(history);
    expect(within(row).queryByRole("table")).not.toBeInTheDocument();
    expect(within(row).getByRole("region", { name: /^Source for/ })).toBeVisible();
    expect(within(group).getByRole("img", { name: /trajectories/ })).toBeVisible();
  });

  it("uses real date spacing and never invents a line for a single observation", () => {
    hook.state.measurementResults = [result("day1", "parent-a", "2026-12-01", 0), result("day2", "parent-a", "2026-12-02", 1), result("day11", "parent-a", "2026-12-11", 2), result("single", "parent-b", "2026-12-01", 7)];
    render(<PatientEvidencePanel {...props} />);
    const row = within(screen.getByRole("list", { name: "Latest measurement results" })).getAllByRole("listitem")[0];
    const chart = within(row).getByRole("img", { name: /trajectories/ });
    const firstRater = chart.querySelector('[data-rater-series$="parent-a"]')!;
    const points = firstRater.querySelectorAll("circle");
    expect(points).toHaveLength(3);
    const x = Array.from(points).map((point) => Number.parseFloat(point.getAttribute("cx")!));
    expect((x[1] - x[0]) / (x[2] - x[0])).toBeCloseTo(0.1);
    const single = chart.querySelector('[data-rater-series$="parent-b"]')!;
    expect(single.querySelectorAll("[data-measurement-date]")).toHaveLength(1);
    expect(single.querySelector("[data-rater-line]")).toBeNull();
  });

  it("keeps a missing or another patient's submission from falling back to unrelated history", () => {
    hook.state.measurementResults = [result("own", "parent-a", "2026-12-02", 0), { ...result("other", "parent-b", "2026-12-02", 99), patientId: "another-child" }];
    render(<MeasurementPanel patientId={patientId} showPlan={false} sections="history" resultId="other" />);
    expect(screen.getByText("This submission is no longer available.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Measurement history" })).not.toBeInTheDocument();
    expect(screen.queryByText("99")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview package" })).not.toBeInTheDocument();
  });

  it("preserves the combined MeasurementPanel default for other callers", () => {
    render(<MeasurementPanel patientId={patientId} showPlan={false} />);
    expect(screen.getByRole("region", { name: "Questionnaire requests" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Measurements" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Measurement history" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Measurements over time" })).toBeInTheDocument();
  });
});
