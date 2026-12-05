import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MeasurementPanel } from "../src/app/MeasurementPanel";
import { PatientEvidencePanel } from "../src/app/PatientEvidencePanel";
import { ThreadlinePatientWorkspace } from "../src/app/ThreadlinePatientWorkspace";
import { initialDemoState } from "../src/data/fixtures";
import { beforeAppNavigation } from "../src/app/app-navigation";
import type { MeasurementRequest } from "../src/domain/model";

let hook: any;
const patientId = "request-merge-child";
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
function request(id: string, respondent: MeasurementRequest["respondent"] = "parent", status: MeasurementRequest["status"] = "issued"): MeasurementRequest {
  return { id, patientId, displayName: `Interface request ${id}`, instrumentKey: "interface_fixture", instrumentVersion: "1", instrumentDefinitionId: null, respondent, status, requestKind: "plan", planVersionId: "merge-version", dueDate: "2026-12-10", dueLabel: "Due 10 Dec 2026", issuedAt: "2026-12-02T00:00:00Z", completedAt: null };
}
beforeEach(() => {
  vi.restoreAllMocks();
  const state: any = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId }];
  state.measurementRequests = [];
  state.measurementPlanVersions = [{ id: "merge-version", planId: "merge-plan", version: 3, effectiveFrom: "2026-12-01", profileKey: "interface_fixture", stageKey: "fixture" }];
  hook = { state, user: { id: "merge-clinician", role: "clinician", status: "approved" },
    store: { patientForUser: () => state.patients[0] },
    queueSyntheticReminder: vi.fn().mockResolvedValue(undefined),
    rescheduleMeasurementRequest: vi.fn().mockResolvedValue(undefined),
    cancelMeasurementRequest: vi.fn().mockResolvedValue(undefined),
    createCollectionInvitation: vi.fn().mockResolvedValue("interface-token"),
  };
});

describe("Questionnaire request management merge", () => {
  it("keeps one actionable row per request and leaves completed rows read-only", () => {
    hook.state.measurementRequests = [request("open"), request("closed", "teacher", "completed")];
    render(<MeasurementPanel patientId={patientId} sections="requests" showPlan={false} />);
    const rows = within(screen.getByRole("list", { name: "Questionnaire requests" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    const open = rows.find((row) => row.textContent?.includes("Interface request open"))!;
    const closed = rows.find((row) => row.textContent?.includes("Interface request closed"))!;
    expect(within(open).getByRole("button", { name: "Reminder" })).toBeInTheDocument();
    expect(within(open).queryByRole("button", { name: "Extend due date" })).not.toBeInTheDocument();
    expect(within(open).queryByRole("button", { name: "Cancel request" })).not.toBeInTheDocument();
    fireEvent.click(within(open).getByRole("button", { name: "More actions" }));
    expect(within(screen.getByRole("group", { name: "More actions actions" })).getByRole("button", { name: "Extend due date" })).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "More actions actions" })).getByRole("button", { name: "Cancel request" })).toBeInTheDocument();
    expect(hook.rescheduleMeasurementRequest).not.toHaveBeenCalled();
    expect(hook.cancelMeasurementRequest).not.toHaveBeenCalled();
    fireEvent.click(within(open).getByRole("button", { name: /^Request details for/ }));
    expect(open).toHaveTextContent("Monitoring plan version3");
    expect(within(closed).queryByRole("button", { name: "Reminder" })).not.toBeInTheDocument();
    expect(within(closed).queryByRole("button", { name: "More actions" })).not.toBeInTheDocument();
  });

  it("locks questionnaire completion until a pending request action resolves", async () => {
    let finish!: () => void;
    hook.queueSyntheticReminder = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    hook.state.measurementRequests = [request("child", "child")];
    render(<MeasurementPanel patientId={patientId} sections="requests" showPlan={false} />);
    expect(screen.getByRole("button", { name: "Create youth participation link" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reminder" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Reminder" }));
    expect(screen.getByRole("button", { name: "Start facilitated" })).toBeDisabled();
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    await act(async () => finish());
    expect(screen.getByRole("button", { name: "Start facilitated" })).not.toBeDisabled();
  });

  it("retains a generated one-use link while request details are toggled", async () => {
    hook.state.measurementRequests = [request("teacher", "teacher")];
    render(<MeasurementPanel patientId={patientId} sections="requests" showPlan={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Invite a teacher" }));
    fireEvent.change(screen.getByLabelText("Teacher label"), { target: { value: "Interface teacher" } });
    fireEvent.change(screen.getByLabelText("Teacher email"), { target: { value: "interface@example.invalid" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Send the secure invitation/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create scoped link" }));
    await screen.findByText("Scoped teacher link");
    expect(hook.createCollectionInvitation).toHaveBeenCalledOnce();
    const details = screen.getByRole("button", { name: /^Request details for/ });
    fireEvent.click(details);
    expect(screen.getByText(/invite=interface-token/)).toBeVisible();
    fireEvent.click(details);
    expect(screen.getByText(/invite=interface-token/)).toBeVisible();
    expect(hook.createCollectionInvitation).toHaveBeenCalledOnce();
  });

  it("keeps request management reachable from Overview through Evidence", () => {
    hook.state.measurementRequests = [request("open")];
    render(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("link", { name: "Evidence" }));
    fireEvent.click(screen.getByRole("button", { name: /evidence collections?/i }));
    expect(screen.getByRole("dialog", { name: "Questionnaires" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Reminder" })).toBeInTheDocument();
  });

  it("keeps the questionnaire dialog open until a request action finishes saving", async () => {
    let finish!: () => void;
    hook.queueSyntheticReminder = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    hook.state.measurementRequests = [request("open")];
    render(<PatientEvidencePanel patientId={patientId} section="requests" />);
    const dialog = screen.getByRole("dialog", { name: "Questionnaires" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reminder" }));
    expect(dialog).toHaveAttribute("aria-busy", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dialog).toBeVisible();
    await act(async () => finish());
    expect(dialog).not.toHaveAttribute("aria-busy", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Questionnaires" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /evidence collections?/i })).toHaveFocus();
  });
});
