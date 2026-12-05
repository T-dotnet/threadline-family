import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyQuestionnairesView } from "../src/app/FamilyQuestionnairesView";
import { initialDemoState } from "../src/data/fixtures";
import type { MeasurementRequest } from "../src/domain/model";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

const patientId = "patient-priya";
function request(id: string, respondent: MeasurementRequest["respondent"], status: MeasurementRequest["status"], additions: Partial<MeasurementRequest> = {}): MeasurementRequest {
  return { id, patientId, respondent, status, instrumentKey: "synthetic-status-form", instrumentVersion: "source-v2", instrumentDefinitionId: null,
    displayName: `Status form ${id}`, requestKind: "ad_hoc", planVersionId: null, dueDate: "2026-12-10", dueLabel: "Due 10 Dec 2026",
    issuedAt: "2026-12-01T00:00:00Z", completedAt: status === "completed" ? "2026-12-02T01:00:00Z" : null, ...additions };
}

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  state.measurementRequests = [request("own-parent", "parent", "issued"), request("youth-open", "child", "in_progress"), request("clinician-open", "clinician", "pending"),
    request("youth-completed", "child", "completed"), request("clinician-completed", "clinician", "completed"), request("parent-completed", "parent", "completed"),
    request("teacher-open", "teacher", "pending"), request("teacher-completed", "teacher", "completed"),
    request("other-patient", "child", "pending", { patientId: "different-patient" }), request("draft-youth", "child", "draft")];
  state.measurementSessions = [];
  state.measurementResults = [];
  state.measurementImports = [];
  state.evidenceImports = [];
  state.sleepLayerActivations = [];
  hook = { state, user: { id: "current-family", role: "family", status: "active" }, startMeasurementSession: vi.fn(), saveMeasurementResponse: vi.fn(), submitMeasurementSession: vi.fn() };
});

function familyView(props: object = {}) {
  return render(<FamilyQuestionnairesView patientId={patientId} onOpenRequest={vi.fn()} onShowAll={vi.fn()} {...props} />);
}

describe("Family-visible request status parity", () => {
  it("keeps the parent's completion queue separate from read-only youth and clinician requests", () => {
    const onOpenRequest = vi.fn();
    familyView({ onOpenRequest });
    const own = within(screen.getByRole("list", { name: "Your questionnaires" }));
    expect(own.getByRole("button", { name: "Start Status form own-parent, due 10 Dec 2026" })).toBeVisible();
    expect(own.queryByText("Status form youth-open")).not.toBeInTheDocument();
    expect(own.queryByText("Status form clinician-open")).not.toBeInTheDocument();
    const disclosure = screen.getByText("Other questionnaire requests").closest("details")!;
    expect(disclosure).not.toHaveAttribute("open");
    fireEvent.click(screen.getByText("Other questionnaire requests"));
    const other = within(disclosure);
    expect(other.getByText("Status form youth-open")).toBeVisible();
    expect(other.getByText("Youth")).toBeVisible();
    expect(other.getByText("In progress")).toBeVisible();
    expect(other.getByText("Status form clinician-open")).toBeVisible();
    expect(other.getByText("Clinician")).toBeVisible();
    expect(other.getByText("Pending")).toBeVisible();
    expect(other.queryByRole("button")).not.toBeInTheDocument();
    fireEvent.click(own.getByRole("button", { name: "Start Status form own-parent, due 10 Dec 2026" }));
    expect(onOpenRequest).toHaveBeenCalledExactlyOnceWith("own-parent");
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
  });

  it("retains completed youth and clinician requests in history with the named respondent", () => {
    familyView({ section: "history" });
    const history = within(screen.getByRole("list", { name: "Your questionnaires" }));
    for (const id of ["parent-completed", "youth-completed", "clinician-completed"]) expect(history.getByText(`Status form ${id}`)).toBeVisible();
    expect(history.getByText("Youth")).toBeVisible();
    expect(history.getByText("Clinician")).toBeVisible();
    expect(history.getByText("Caregiver")).toBeVisible();
    expect(history.getAllByText("Completed")).toHaveLength(3);
    expect(history.getAllByRole("button", { name: /^Open details:/ })).toHaveLength(3);
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
  });

  it("does not expose teacher requests, another patient, or unissued drafts", () => {
    const view = familyView();
    fireEvent.click(screen.getByText("Other questionnaire requests"));
    for (const id of ["teacher-open", "teacher-completed", "other-patient", "draft-youth"]) expect(screen.queryByText(`Status form ${id}`)).not.toBeInTheDocument();
    view.rerender(<FamilyQuestionnairesView patientId={patientId} section="history" onOpenRequest={vi.fn()} onShowAll={vi.fn()} />);
    for (const id of ["teacher-open", "teacher-completed", "other-patient", "draft-youth"]) expect(screen.queryByText(`Status form ${id}`)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Start Status form own-parent/ })).toBeVisible();
  });

  it("retains terminal statuses for youth and clinician requests without treating them as active", () => {
    hook.state.measurementRequests.push(request("youth-cancelled", "child", "cancelled"), request("clinician-expired", "clinician", "expired"));
    familyView({ section: "history" });
    const history = within(screen.getByRole("list", { name: "Your questionnaires" }));
    expect(history.getByText("Status form youth-cancelled")).toBeVisible();
    expect(history.getByText("Cancelled")).toBeVisible();
    expect(history.getByText("Status form clinician-expired")).toBeVisible();
    expect(history.getByText("Expired")).toBeVisible();
    expect(history.queryByText("Status form youth-open")).not.toBeInTheDocument();
  });

  it("lets a parent follow other requests when their own completion queue is empty", () => {
    hook.state.measurementRequests = hook.state.measurementRequests.filter((item: MeasurementRequest) => item.respondent !== "parent");
    familyView();
    expect(screen.queryByRole("button", { name: /Start|Continue|Resume/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Other questionnaire requests"));
    expect(screen.getByText("Status form clinician-open")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Start|Continue|Resume/ })).not.toBeInTheDocument();
  });

  it("drops former-patient status rows when the viewed patient changes", () => {
    const view = familyView();
    fireEvent.click(screen.getByText("Other questionnaire requests"));
    expect(screen.getByText("Status form youth-open")).toBeVisible();
    view.rerender(<FamilyQuestionnairesView patientId="different-patient" onOpenRequest={vi.fn()} onShowAll={vi.fn()} />);
    expect(screen.queryByText("Status form youth-open")).not.toBeInTheDocument();
    expect(screen.queryByText("Status form clinician-open")).not.toBeInTheDocument();
    expect(screen.getByText("Status form other-patient")).toBeVisible();
  });

  it.each(["youth-open", "clinician-open", "teacher-open"])("cannot complete another respondent's request through a direct %s destination", (requestId) => {
    const view = familyView({ requestId });
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "This questionnaire is unavailable" })).toBeVisible();
    expect(dialog.queryByRole("button", { name: /Start|Continue|Resume|Save and close/ })).not.toBeInTheDocument();
    expect(view.container).toHaveProperty("inert", true);
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
  });
});
