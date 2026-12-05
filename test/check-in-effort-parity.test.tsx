import { createRef } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyQuestionnairesView } from "../src/app/FamilyQuestionnairesView";
import { QuestionnairesDialog } from "../src/app/QuestionnairesDialog";
import { initialDemoState } from "../src/data/fixtures";
import type { MeasurementRequest } from "../src/domain/model";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
const patientId = "effort-parity-child";
function request(id: string, additions: Partial<MeasurementRequest> = {}): MeasurementRequest {
  return { id, patientId, instrumentKey: "interface_fixture", instrumentVersion: "1", instrumentDefinitionId: null, displayName: `Questionnaire ${id}`, respondent: "parent", status: "issued", requestKind: "ad_hoc", planVersionId: null, dueDate: "2026-12-10", dueLabel: "Due 10 Dec", issuedAt: "2026-12-02T00:00:00Z", completedAt: null, ...additions };
}
const familyView = () => <FamilyQuestionnairesView patientId={patientId} onOpenRequest={vi.fn()} onShowAll={vi.fn()} />;
const clinicianView = () => <QuestionnairesDialog patientId={patientId} onClose={vi.fn()} onNavigateAway={vi.fn()} returnFocusRef={createRef<HTMLElement>()} />;
beforeEach(() => {
  const state: any = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId }];
  state.measurementRequests = [];
  state.measurementSessions = [];
  state.measurementResults = [];
  state.sleepLayerActivations = [];
  state.checkInBudgetConfigurations = [{ audience: "parent", targetSeconds: 420, ceilingSeconds: 720, maximumOptionalInstruments: 2, version: "fixture-version", clinicalStatus: "synthetic" }];
  hook = { state, user: { id: "effort-parent", role: "family", status: "active" }, startMeasurementSession: vi.fn() };
});
function revealBudget() {
  const estimate = within(screen.getByRole("region", { name: "Completion time", hidden: true }));
  const information = screen.queryByText("Questionnaire information and help");
  if (information) fireEvent.click(information);
  else fireEvent.click(estimate.getByText("Time estimate and budget"));
  return estimate;
}

function revealBreakdown() {
  const summary = screen.getByText("What contributes to this estimate?");
  fireEvent.click(summary);
  return within(summary.closest("details")!);
}

describe("Restored check-in effort details", () => {
  it("shows a family estimate before starting and reveals configured parent budget and original task breakdown on request", () => {
    hook.state.measurementRequests = [request("own"), request("teacher", { respondent: "teacher" }), request("child", { respondent: "child" }), request("clinician", { respondent: "clinician" })];
    hook.state.sleepLayerActivations = [{ patientId, layerKey: "seven_night_diary", status: "active" }];
    render(familyView());
    const region = screen.getByRole("region", { name: "Completion time", hidden: true });
    expect(within(region).getByText("Expected time: About 4 minutes total, including sleep diary")).not.toBeVisible();
    expect(within(region).getByText("Parent target")).not.toBeVisible();
    const estimate = revealBudget();
    expect(estimate.getByText("Parent target")).toBeVisible();
    expect(estimate.getByText("About 7 minutes")).toBeVisible();
    expect(estimate.getByText("Usual ceiling")).toBeVisible();
    expect(estimate.getByText("About 12 minutes")).toBeVisible();
    const information = screen.getByText("Questionnaire information and help").closest("details")!;
    fireEvent.click(screen.getByText("Questionnaire information and help"));
    const breakdownElement = screen.getByText("What contributes to this estimate?").closest("details")!;
    expect(information.nextElementSibling).toBe(breakdownElement);
    expect(information).not.toContainElement(breakdownElement);
    expect(breakdownElement).not.toHaveAttribute("open");
    const breakdown = revealBreakdown();
    expect(information).not.toHaveAttribute("open");
    expect(breakdown.getByText("Questionnaire own, parent: about 3 minutes")).toBeVisible();
    expect(breakdown.getByText("Sleep diary entry: about 1 minute")).toBeVisible();
    for (const source of ["teacher", "child", "clinician"]) expect(breakdown.queryByText(`Questionnaire ${source}, ${source}: about 3 minutes`)).not.toBeInTheDocument();
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
  });

  it("retains the clinician aggregate and exposes its matching all-respondent breakdown and budget inside the existing dialog", () => {
    hook.user.role = "clinician";
    hook.state.measurementRequests = [request("parent"), request("teacher", { respondent: "teacher", status: "pending", requestKind: "plan" }), request("child", { respondent: "child", status: "overdue", requestKind: "review" }), request("closed", { status: "completed" }), request("draft", { status: "draft" }), request("foreign", { patientId: "other-child" })];
    hook.state.sleepLayerActivations = [{ patientId, layerKey: "seven_night_diary", status: "active" }];
    render(clinicianView());
    expect(screen.getByRole("region", { name: "Questionnaire summary" })).toHaveTextContent("3 outstanding · About 10 minutes total, including sleep diary");
    const estimate = revealBudget();
    expect(estimate.getByText("About 10 minutes")).toBeVisible();
    expect(estimate.getByText("About 7 minutes")).toBeVisible();
    fireEvent.click(estimate.getByText("What contributes to this estimate?"));
    expect(estimate.getAllByRole("listitem")).toHaveLength(4);
    for (const respondent of ["parent", "teacher", "child"]) expect(estimate.getByText(`Questionnaire ${respondent}, ${respondent}: about 3 minutes`)).toBeVisible();
    for (const id of ["closed", "draft", "foreign"]) expect(estimate.queryByText(new RegExp(`Questionnaire ${id},`))).not.toBeInTheDocument();
  });

  it("keeps budget details available for an empty family list without a zero-value summary on the default surface", () => {
    hook.state.checkInBudgetConfigurations = [];
    hook.state.measurementRequests = [request("draft", { status: "draft" }), request("closed", { status: "cancelled" }), request("foreign", { patientId: "other-child" })];
    render(familyView());
    expect(screen.getByRole("heading", { name: "Questionnaire closed" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Start/ })).not.toBeInTheDocument();
    const region = screen.getByRole("region", { name: "Completion time", hidden: true });
    expect(within(region).queryByText(/^Expected time:/)).not.toBeInTheDocument();
    expect(within(region).getByText("0 minutes")).not.toBeVisible();
    const estimate = revealBudget();
    expect(estimate.getByText("0 minutes")).toBeVisible();
    expect(estimate.getByText("5 minutes")).toBeVisible();
    expect(estimate.getByText("10 minutes")).toBeVisible();
    const breakdown = revealBreakdown();
    expect(breakdown.getByText("No active questionnaire or diary task.")).toBeVisible();
  });

  it("updates the estimate as this parent's workload closes and ignores other patients and inactive diary entries", () => {
    hook.state.measurementRequests = [request("own"), request("foreign", { patientId: "other-child" })];
    hook.state.sleepLayerActivations = [{ patientId, layerKey: "seven_night_diary", status: "completed" }, { patientId: "other-child", layerKey: "seven_night_diary", status: "active" }];
    const view = render(familyView());
    expect(screen.getByRole("region", { name: "Completion time", hidden: true })).toHaveTextContent("Expected time: About 3 minutes total");
    hook.state.measurementRequests = [request("own", { status: "completed" }), request("foreign", { patientId: "other-child" })];
    view.rerender(familyView());
    expect(within(screen.getByRole("region", { name: "Completion time", hidden: true })).queryByText(/^Expected time:/)).not.toBeInTheDocument();
    const estimate = revealBudget();
    expect(estimate.getByText("0 minutes")).toBeVisible();
  });

  it("retains the existing ceiling warning and intact-instrument explanation on demand", () => {
    hook.state.measurementRequests = [request("one"), request("two")];
    hook.state.checkInBudgetConfigurations[0].ceilingSeconds = 300;
    render(familyView());
    const estimate = revealBudget();
    expect(estimate.getByText(/This check-in is above the usual ceiling/)).toBeVisible();
    expect(estimate.getByText(/required instrument items are never split or silently omitted/)).toBeVisible();
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
  });

  it("retains an active diary-only estimate and breakdown for clinician and family", () => {
    hook.state.sleepLayerActivations = [{ patientId, layerKey: "seven_night_diary", status: "active" }];
    const view = render(familyView());
    expect(screen.getByRole("region", { name: "Completion time", hidden: true })).toHaveTextContent("Expected time: About 1 minute total, including sleep diary");
    view.unmount();
    hook.user.role = "clinician";
    render(clinicianView());
    expect(screen.getByRole("region", { name: "Questionnaire summary" })).toHaveTextContent("No outstanding questionnaires · About 1 minute total, including sleep diary");
    const estimate = revealBudget();
    fireEvent.click(estimate.getByText("What contributes to this estimate?"));
    expect(estimate.getAllByRole("listitem")).toHaveLength(1);
    expect(estimate.getByText("Sleep diary entry: about 1 minute")).toBeVisible();
  });
});
