import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { MeasurementRequest } from "../src/domain/model";
import { QuestionnaireRequestControls } from "../src/app/QuestionnaireRequestControls";
import { MeasurementPlanPanel } from "../src/app/MeasurementPlanPanel";
import { beforeAppNavigation } from "../src/app/app-navigation";

const patientId = "request-controls-child";
let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));

function request(overrides: Partial<MeasurementRequest> = {}): MeasurementRequest {
  return { id: "ui-request", patientId, instrumentKey: "ui-fixture", instrumentVersion: "ui-fixture", instrumentDefinitionId: null, displayName: "UI fixture questionnaire", respondent: "parent", status: "issued", requestKind: "ad_hoc", planVersionId: null, dueDate: "2026-12-05", dueLabel: "UI fixture due date", issuedAt: "2026-12-01T00:00:00Z", completedAt: null, ...overrides };
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T00:00:00Z"));
  const state: any = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId }];
  state.measurementPlans = [];
  state.measurementPlanVersions = [];
  state.measurementPlanItems = [];
  state.measurementRequests = [];
  hook = {
    state, user: { id: "request-controls-clinician", role: "clinician", status: "approved" },
    queueSyntheticReminder: vi.fn().mockResolvedValue(undefined),
    rescheduleMeasurementRequest: vi.fn().mockResolvedValue(undefined),
    cancelMeasurementRequest: vi.fn().mockResolvedValue(undefined),
    createCollectionInvitation: vi.fn().mockResolvedValue("synthetic-teacher-token"),
    createChildCollectionInvitation: vi.fn().mockResolvedValue("synthetic-youth-token"),
  };
});
afterEach(() => vi.useRealTimers());

describe("Shared questionnaire request operations", () => {
  it("preserves Reminder, Extend and Cancel request-scoped payloads", async () => {
    render(<QuestionnaireRequestControls request={request()} />);
    fireEvent.click(screen.getByRole("button", { name: "Reminder" }));
    await waitFor(() => expect(hook.queueSyntheticReminder).toHaveBeenCalledWith("ui-request", "upcoming"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Extend" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Extend" }));
    await waitFor(() => expect(hook.rescheduleMeasurementRequest).toHaveBeenCalledWith("ui-request", "2026-12-09", "Clinician extended the due date"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(hook.cancelMeasurementRequest).toHaveBeenCalledWith("ui-request", "Clinician cancelled the request"));
  });

  it("uses an overdue reminder for an overdue request", async () => {
    render(<QuestionnaireRequestControls request={request({ status: "overdue" })} />);
    fireEvent.click(screen.getByRole("button", { name: "Reminder" }));
    await waitFor(() => expect(hook.queueSyntheticReminder).toHaveBeenCalledWith("ui-request", "overdue"));
  });

  it("disables concurrent operations while an acknowledgement is pending", async () => {
    let acknowledge!: () => void;
    hook.queueSyntheticReminder.mockImplementation(() => new Promise<void>((resolve) => { acknowledge = resolve; }));
    const busy = vi.fn();
    render(<QuestionnaireRequestControls request={request()} onBusyChange={busy} />);
    fireEvent.click(screen.getByRole("button", { name: "Reminder" }));
    for (const name of ["Reminder", "Extend", "Cancel"]) expect(screen.getByRole("button", { name })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reminder" }));
    expect(hook.queueSyntheticReminder).toHaveBeenCalledOnce();
    expect(busy).toHaveBeenCalledWith(true);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    await act(async () => acknowledge());
    expect(screen.getByRole("button", { name: "Reminder" })).toBeEnabled();
    expect(busy).toHaveBeenLastCalledWith(false);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(true);
  });

  it("requires the teacher identity and recipient consent before queuing an email invitation", async () => {
    render(<QuestionnaireRequestControls request={request({ respondent: "teacher" })} />);
    fireEvent.click(screen.getByText("Invite a teacher", { exact: true }));
    const send = screen.getByRole("button", { name: "Send teacher invitation" });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Teacher label"), { target: { value: "Synthetic teacher" } });
    fireEvent.change(screen.getByLabelText("Teacher email"), { target: { value: "synthetic.teacher@example.test" } });
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /I confirm this teacher agreed/ }));
    expect(send).toBeEnabled();
    fireEvent.click(send);
    await waitFor(() => expect(hook.createCollectionInvitation).toHaveBeenCalledWith("ui-request", "2026-12-09T00:00:00.000Z", "synthetic.teacher@example.test", "Synthetic teacher", true, true));
    expect(await screen.findByText(`${window.location.origin}/?invite=synthetic-teacher-token`, { exact: true })).toBeInTheDocument();
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const copy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copy } });
    try {
      fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
      await waitFor(() => expect(copy).toHaveBeenCalledWith(`${window.location.origin}/?invite=synthetic-teacher-token`));
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
    expect(hook.createChildCollectionInvitation).not.toHaveBeenCalled();
  });

  it("creates a scoped teacher link with email and recipient-consent flags false when delivery is off", async () => {
    render(<QuestionnaireRequestControls request={request({ respondent: "teacher" })} />);
    fireEvent.click(screen.getByText("Invite a teacher", { exact: true }));
    fireEvent.change(screen.getByLabelText("Teacher label"), { target: { value: "Synthetic teacher" } });
    fireEvent.change(screen.getByLabelText("Teacher email"), { target: { value: "synthetic.teacher@example.test" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Send the secure invitation by email/ }));
    const create = screen.getByRole("button", { name: "Create scoped link" });
    expect(create).toBeEnabled();
    fireEvent.click(create);
    await waitFor(() => expect(hook.createCollectionInvitation).toHaveBeenCalledWith("ui-request", "2026-12-09T00:00:00.000Z", "synthetic.teacher@example.test", "Synthetic teacher", false, false));
  });

  it("requires all youth norm and guardian-reference fields before creating a youth link", async () => {
    render(<QuestionnaireRequestControls request={request({ respondent: "child" })} />);
    fireEvent.click(screen.getByText("Create youth participation link", { exact: true }));
    const create = screen.getByRole("button", { name: "Create youth link" });
    expect(create).toBeDisabled();
    fireEvent.change(screen.getByLabelText("US grade reference band"), { target: { value: "3-4" } });
    fireEvent.change(screen.getByLabelText("Published norm reference group"), { target: { value: "girls" } });
    expect(create).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Guardian consent record reference"), { target: { value: "ui-consent-reference" } });
    expect(create).toBeEnabled();
    fireEvent.click(create);
    await waitFor(() => expect(hook.createChildCollectionInvitation).toHaveBeenCalledWith("ui-request", "2026-12-09T00:00:00.000Z", { gradeBand: "3-4", normGender: "girls" }, "ui-consent-reference"));
    expect(await screen.findByText(`${window.location.origin}/?invite=synthetic-youth-token`, { exact: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument();
    expect(hook.createCollectionInvitation).not.toHaveBeenCalled();
  });

  it("protects an unfinished invitation when closing the modal", () => {
    render(<QuestionnaireRequestControls request={request({ respondent: "teacher" })} />);
    fireEvent.click(screen.getByRole("button", { name: "Invite a teacher" }));
    const dialog = screen.getByRole("dialog", { name: "Invite a teacher" });
    fireEvent.change(within(dialog).getByLabelText("Teacher email"), { target: { value: "synthetic.teacher@example.test" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(within(dialog).getByLabelText("Teacher email")).toHaveValue("synthetic.teacher@example.test");
    expect(hook.createCollectionInvitation).not.toHaveBeenCalled();
  });

  it.each(["teacher", "child"] as const)("keeps draft %s requests manageable without issuing an invitation", (respondent) => {
    render(<QuestionnaireRequestControls request={request({ respondent, status: "draft" })} />);
    expect(screen.getByRole("button", { name: "Reminder" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Invite a teacher" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create youth participation link" })).not.toBeInTheDocument();
  });

  it.each([
    ["family", "issued"], ["clinician", "completed"], ["clinician", "cancelled"], ["clinician", "expired"],
  ] as const)("does not expose operations for a %s account on a %s request", (role, status) => {
    hook.user = { ...hook.user, role };
    render(<QuestionnaireRequestControls request={request({ respondent: "teacher", status })} />);
    for (const name of ["Reminder", "Extend", "Cancel", "Send teacher invitation", "Create scoped link"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    expect(screen.queryByText("Invite a teacher", { exact: true })).not.toBeInTheDocument();
  });
});

describe("Compact Evidence request controls", () => {
  it.each(["parent", "clinician"] as const)("keeps the %s reminder visible and opens secondary actions without writing", async (respondent) => {
    render(<QuestionnaireRequestControls request={request({ respondent })} compact />);
    expect(screen.getByRole("button", { name: "Reminder" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Extend due date" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel request" })).not.toBeInTheDocument();
    const more = screen.getByRole("button", { name: "More actions" });
    fireEvent.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    expect(hook.queueSyntheticReminder).not.toHaveBeenCalled();
    expect(hook.rescheduleMeasurementRequest).not.toHaveBeenCalled();
    expect(hook.cancelMeasurementRequest).not.toHaveBeenCalled();
    expect(hook.createCollectionInvitation).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Extend due date" }));
    expect(more).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(hook.rescheduleMeasurementRequest).toHaveBeenCalledWith("ui-request", "2026-12-09", "Clinician extended the due date"));
    await waitFor(() => expect(more).toBeEnabled());
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("button", { name: "Cancel request" }));
    await waitFor(() => expect(hook.cancelMeasurementRequest).toHaveBeenCalledWith("ui-request", "Clinician cancelled the request"));
    expect(hook.queueSyntheticReminder).not.toHaveBeenCalled();
  });

  it.each([
    ["teacher", "Invite a teacher"], ["child", "Create youth participation link"],
  ] as const)("puts the %s invitation first and keeps its reminder inside More actions", async (respondent, label) => {
    render(<QuestionnaireRequestControls request={request({ respondent })} compact />);
    expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reminder" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    expect(hook.createCollectionInvitation).not.toHaveBeenCalled();
    expect(hook.createChildCollectionInvitation).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Reminder" }));
    await waitFor(() => expect(hook.queueSyntheticReminder).toHaveBeenCalledWith("ui-request", "upcoming"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("opens the compact teacher action as a protected consent-gated invitation modal", async () => {
    render(<QuestionnaireRequestControls request={request({ respondent: "teacher" })} compact />);
    fireEvent.click(screen.getByRole("button", { name: "Invite a teacher" }));
    const dialog = screen.getByRole("dialog", { name: "Invite a teacher" });
    expect(hook.createCollectionInvitation).not.toHaveBeenCalled();
    const send = within(dialog).getByRole("button", { name: "Send teacher invitation" });
    fireEvent.change(within(dialog).getByLabelText("Teacher label"), { target: { value: "Compact synthetic teacher" } });
    fireEvent.change(within(dialog).getByLabelText("Teacher email"), { target: { value: "compact.teacher@example.test" } });
    expect(send).toBeDisabled();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /I confirm this teacher agreed/ }));
    fireEvent.click(send);
    await waitFor(() => expect(hook.createCollectionInvitation).toHaveBeenCalledWith("ui-request", "2026-12-09T00:00:00.000Z", "compact.teacher@example.test", "Compact synthetic teacher", true, true));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("locks the compact menu and blocks duplicate operations while an extension is pending", async () => {
    let acknowledge!: () => void;
    hook.rescheduleMeasurementRequest.mockImplementation(() => new Promise<void>((resolve) => { acknowledge = resolve; }));
    render(<QuestionnaireRequestControls request={request()} compact />);
    const more = screen.getByRole("button", { name: "More actions" });
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("button", { name: "Extend due date" }));
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(more).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reminder" })).toBeDisabled();
    fireEvent.click(more);
    expect(screen.queryByRole("button", { name: "Cancel request" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "More actions actions" })).not.toBeInTheDocument();
    expect(hook.rescheduleMeasurementRequest).toHaveBeenCalledOnce();
    expect(hook.cancelMeasurementRequest).not.toHaveBeenCalled();
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    await act(async () => acknowledge());
    expect(more).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reminder" })).toBeEnabled();
  });

  it.each([
    ["family", "issued"], ["clinician", "completed"], ["clinician", "draft"],
  ] as const)("keeps compact teacher invitation gates for a %s account on a %s request", (role, status) => {
    hook.user = { ...hook.user, role };
    render(<QuestionnaireRequestControls request={request({ respondent: "teacher", status })} compact />);
    expect(screen.queryByRole("button", { name: "Invite a teacher" })).not.toBeInTheDocument();
    if (role === "family" || status === "completed") expect(screen.queryByRole("button", { name: "More actions" })).not.toBeInTheDocument();
  });
});

describe("Monitoring panel compatibility", () => {
  it("retains operational request rows in the legacy default panel", () => {
    hook.state.measurementProfiles = [{ id: "ui-profile", key: "ui-profile", version: 1, provisional: true, definition: { defaultStage: "saved", stages: [{ key: "saved", label: "Saved UI stage", purpose: "UI fixture only", items: [], recordRequirements: [] }] } }];
    hook.state.measurementPlans = [{ id: "ui-plan", patientId, name: "Monitoring plan", status: "active", currentVersion: 1 }];
    hook.state.measurementPlanVersions = [{ id: "ui-version", planId: "ui-plan", version: 1, profileKey: "ui-profile", stageKey: "saved", effectiveFrom: "2026-11-30" }];
    hook.state.measurementRequests = [request()];
    render(<MeasurementPlanPanel patientId={patientId} />);
    expect(screen.getByRole("heading", { name: "Other open requests" })).toBeInTheDocument();
    expect(screen.getByText("UI fixture questionnaire", { exact: true })).toBeInTheDocument();
    for (const name of ["Reminder", "Extend", "Cancel"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Change monitoring stage", { exact: true }));
    expect(screen.getByLabelText("Stage")).toHaveValue("saved");
  });
});
