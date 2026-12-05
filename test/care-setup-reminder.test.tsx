import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThreadlinePatientWorkspace } from "../src/app/ThreadlinePatientWorkspace";
import { useAppNavigation } from "../src/app/app-navigation";
import { initialDemoState } from "../src/data/fixtures";
import { pendingCareSetupItems } from "../src/domain/care-setup";
import type { ChildParticipationProfile, DemoState, MeasurementPlan } from "../src/domain/model";

const patientId = "setup-reminder-child";
let seed: DemoState;
let hook: any;
const saveParticipation = vi.fn<(input: unknown) => Promise<void>>();
const savePlan = vi.fn<(stage: string) => Promise<void>>();
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));

beforeEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", `/#/clients/${patientId}/overview`);
  seed = structuredClone(initialDemoState);
  seed.patients = [{ ...seed.patients[0], id: patientId, givenName: "Synthetic child", age: 10 }];
  seed.measurementPlans = [];
  seed.measurementPlanVersions = [];
  seed.childParticipationProfiles = [];
  seed.measurementProfiles = [{ id: "setup-profile", key: "paediatric_adhd_demo", version: 1, name: "Synthetic setup profile", description: "UI fixture only", provisional: true, definition: { stages: [{ key: "setup-stage", label: "Synthetic stage", purpose: "UI fixture only", items: [] }] } }];
  saveParticipation.mockReset().mockResolvedValue(undefined);
  savePlan.mockReset().mockResolvedValue(undefined);
});

function addPlan(status: MeasurementPlan["status"] = "active", stageKey: string | null = "setup-stage") {
  seed.measurementPlans = [{ id: "setup-plan", patientId, name: "Monitoring plan", status, currentVersion: 2, updatedAt: "2026-12-02T00:00:00Z" }];
  seed.measurementPlanVersions = [{ id: "setup-version", planId: "setup-plan", patientId, version: 2, profileKey: null, profileVersion: null, status, effectiveFrom: "2026-12-02", effectiveTo: null, reason: "Synthetic UI fixture", stageKey }];
}

function Workspace() {
  const [state, setState] = useState(seed);
  const { location, navigate } = useAppNavigation();
  hook = {
    state,
    user: { id: "setup-clinician", role: "clinician", status: "approved" },
    store: { patientForUser: (current: DemoState, id: string) => current.patients.find((item) => item.id === id) },
    configureChildParticipation: async (input: Omit<ChildParticipationProfile, "id" | "updatedAt" | "remoteCollectionEnabled">) => {
      await saveParticipation(input);
      setState((current) => ({ ...current, childParticipationProfiles: [...current.childParticipationProfiles.filter((item) => item.patientId !== input.patientId), { ...input, id: "saved-participation", remoteCollectionEnabled: false, updatedAt: "2026-12-02T00:00:00Z" }] }));
    },
    confirmMeasurementPlan: async (_patientId: string, stageKey: string) => {
      await savePlan(stageKey);
      setState((current) => ({ ...current,
        measurementPlans: [{ id: "confirmed-plan", patientId, name: "Monitoring plan", status: "active", currentVersion: 1, updatedAt: "2026-12-02T00:00:00Z" }],
        measurementPlanVersions: [{ id: "confirmed-version", planId: "confirmed-plan", patientId, version: 1, profileKey: "paediatric_adhd_demo", profileVersion: 1, status: "active", effectiveFrom: "2026-12-02", effectiveTo: null, reason: "Synthetic UI fixture", stageKey }],
      }));
    },
  };
  return <ThreadlinePatientWorkspace patientId={patientId} location={location} onLocationChange={(next) => navigate({ ...location, ...next })} onBack={vi.fn()} />;
}

function careSetupAction() {
  return screen.getByRole("button", { name: "Care setup" });
}

function fillParticipation() {
  const dialog = within(screen.getByRole("dialog", { name: "Child participation settings" }));
  for (const [name, value] of [["Status", "paused"], ["Mode", "guardian_facilitated"], ["Guardian authority", "not_required"], ["Child assent", "declined"]]) {
    fireEvent.change(dialog.getByLabelText(new RegExp(`^${name}`)), { target: { value } });
  }
}

describe("Overview care setup reminder", () => {
  it("lists unfinished settings and opens setup directly without clearing on a visit", () => {
    render(<Workspace />);
    const reminder = screen.getByRole("region", { name: "Complete care setup" });
    expect(within(reminder).getByText("Care setup is incomplete")).toBeVisible();
    expect(within(reminder).getByRole("button", { name: "Complete setup" })).toHaveAccessibleDescription("Needs review: Monitoring plan, Child participation.");
    expect(reminder.closest("[data-ui=page-header]")).not.toBeNull();
    fireEvent.click(within(reminder).getByRole("button", { name: "Complete setup" }));
    expect(screen.getByRole("dialog", { name: "Care setup" })).toBeInTheDocument();
    expect(screen.getByText("Configure monitoring and participation. These settings describe how care is organised; observations and care events are kept in Care history.")).toBeVisible();
    expect(screen.queryByText(/^Still to review:/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    fireEvent.click(screen.getByRole("link", { name: "Overview" }));
    expect(careSetupAction()).toBeInTheDocument();
    expect(screen.getByText("Care setup is incomplete", { exact: true })).toBeVisible();
  });

  it("shows the incomplete notification only on Overview", () => {
    render(<Workspace />);
    for (const tab of ["Story", "Care", "Evidence", "Reviews", "Sharing"]) {
      fireEvent.click(screen.getByRole("link", { name: tab }));
      expect(screen.queryByRole("region", { name: "Complete care setup" })).not.toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole("link", { name: "Overview" }));
    const notice = within(screen.getByRole("region", { name: "Complete care setup" }));
    expect(notice.getByText("Care setup is incomplete", { exact: true })).toBeVisible();
    expect(notice.getByRole("button", { name: "Complete setup" })).toHaveAccessibleDescription("Needs review: Monitoring plan, Child participation.");
  });

  it("returns to Overview automatically after the final save is acknowledged, with the reminder cleared", async () => {
    addPlan();
    let finishSave!: () => void;
    saveParticipation.mockImplementationOnce(() => new Promise<void>((resolve) => { finishSave = resolve; }));
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    seed.medicationEvents = [];
    seed.tolerabilityObservations = [];
    seed.physicalHealthMeasurements = [];
    seed.physicalMonitoringRequirements = [];
    seed.sleepLayerActivations = [];
    render(<Workspace />);
    expect(screen.getByText("Needs review: Child participation.")).toBeVisible();
    const checklist = within(screen.getByRole("region", { name: "Care setup" }));
    expect(checklist.getByText("Monitoring plan configured.")).toBeInTheDocument();
    expect(checklist.getByText("Needs review", { exact: true })).toBeVisible();
    fireEvent.click(checklist.getByRole("button", { name: "Review child participation" }));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("dialog", { name: "Child participation settings" })).toBeInTheDocument();
    fillParticipation();
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(window.location.hash).toBe(`#/clients/${patientId}/care/setup`);
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    await act(async () => { finishSave(); });
    await waitFor(() => expect(window.location.hash).toBe(`#/clients/${patientId}/overview`));
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Care setup complete.");
    expect(screen.getByRole("status")).toHaveFocus();
    expect(screen.queryByRole("region", { name: "Complete care setup" })).not.toBeInTheDocument();
    expect(screen.queryByText("Care setup is incomplete", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Review child participation" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Care setup" })).getByText("Paused · Guardian facilitated")).toBeVisible();
    expect(careSetupAction()).toBeInTheDocument();
    expect(saveParticipation).toHaveBeenCalledWith(expect.objectContaining({ status: "paused", assentStatus: "declined" }));
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("link", { name: "Story" }));
    fireEvent.click(screen.getByRole("link", { name: "Overview" }));
    expect(screen.queryByText("Care setup complete.")).not.toBeInTheDocument();
  });

  it("stays in setup after an intermediate save and returns when the monitoring plan is saved last", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<Workspace />);
    fireEvent.click(careSetupAction());
    fireEvent.click(screen.getByRole("button", { name: "Participation settings" }));
    fillParticipation();
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(within(screen.getByRole("dialog", { name: "Child participation settings" })).getByRole("status")).toHaveTextContent("Care settings saved."));
    expect(window.location.hash).toBe(`#/clients/${patientId}/care/setup`);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(within(screen.getByRole("dialog", { name: "Care setup" })).getByText("No plan is configured.")).toBeInTheDocument();
    expect(screen.queryByText(/^Still to review:/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Set up monitoring" }));
    fireEvent.change(screen.getByRole("combobox", { name: /^Care stage/ }), { target: { value: "setup-stage" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm plan" }));
    await waitFor(() => expect(window.location.hash).toBe(`#/clients/${patientId}/overview`));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Complete care setup" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Care setup complete.");
    expect(savePlan).toHaveBeenCalledWith("setup-stage");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("waits for the final monitoring-plan save before returning to Overview", async () => {
    seed.childParticipationProfiles = [{ id: "participation", patientId, status: "paused", participationMode: "guardian_facilitated", guardianAuthority: "not_required", assentStatus: "declined", confidentialityScope: "shared_with_care_team", remoteCollectionEnabled: false, updatedAt: "2026-12-02T00:00:00Z" }];
    let finishSave!: () => void;
    savePlan.mockImplementationOnce(() => new Promise<void>((resolve) => { finishSave = resolve; }));
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<Workspace />);
    fireEvent.click(within(screen.getByRole("region", { name: "Care setup" })).getByRole("button", { name: "Set up monitoring" }));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    fireEvent.change(screen.getByRole("combobox", { name: /^Care stage/ }), { target: { value: "setup-stage" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm plan" }));
    expect(window.location.hash).toBe(`#/clients/${patientId}/care/setup`);
    expect(screen.getByRole("button", { name: "Confirm plan" })).toBeDisabled();
    expect(screen.getByRole("dialog", { name: "Monitoring settings" })).toBeInTheDocument();
    await act(async () => { finishSave(); });
    await waitFor(() => expect(window.location.hash).toBe(`#/clients/${patientId}/overview`));
    expect(screen.queryByRole("region", { name: "Complete care setup" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Care setup complete.");
    expect(within(screen.getByRole("region", { name: "Care setup" })).queryByRole("button", { name: "Set up monitoring" })).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("retains an unsuccessful final monitoring-plan save and returns only after a successful retry", async () => {
    seed.childParticipationProfiles = [{ id: "participation", patientId, status: "paused", participationMode: "guardian_facilitated", guardianAuthority: "not_required", assentStatus: "declined", confidentialityScope: "shared_with_care_team", remoteCollectionEnabled: false, updatedAt: "2026-12-02T00:00:00Z" }];
    savePlan.mockRejectedValueOnce(new Error("Synthetic plan save failure"));
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<Workspace />);
    fireEvent.click(careSetupAction());
    fireEvent.click(screen.getByRole("button", { name: "Set up monitoring" }));
    fireEvent.change(screen.getByRole("combobox", { name: /^Care stage/ }), { target: { value: "setup-stage" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm plan" }));
    await waitFor(() => expect(within(screen.getByRole("dialog", { name: "Monitoring settings" })).getByRole("alert")).toHaveTextContent("Synthetic plan save failure"));
    expect(window.location.hash).toBe(`#/clients/${patientId}/care/setup`);
    expect(screen.getByRole("combobox", { name: /^Care stage/ })).toHaveValue("setup-stage");
    expect(pendingCareSetupItems(hook.state, patientId)).toEqual(["Monitoring plan"]);
    fireEvent.click(screen.getByRole("button", { name: "Confirm plan" }));
    await waitFor(() => expect(window.location.hash).toBe(`#/clients/${patientId}/overview`));
    expect(screen.queryByRole("region", { name: "Complete care setup" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Care setup complete.");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("keeps later edits to an already completed setup in the settings dialog", async () => {
    addPlan();
    seed.childParticipationProfiles = [{ id: "participation", patientId, status: "paused", participationMode: "guardian_facilitated", guardianAuthority: "not_required", assentStatus: "declined", confidentialityScope: "shared_with_care_team", remoteCollectionEnabled: false, updatedAt: "2026-12-02T00:00:00Z" }];
    render(<Workspace />);
    fireEvent.click(careSetupAction());
    fireEvent.click(screen.getByRole("button", { name: "Participation settings" }));
    fillParticipation();
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(within(screen.getByRole("dialog", { name: "Child participation settings" })).getByRole("status")).toHaveTextContent("Care settings saved."));
    expect(window.location.hash).toBe(`#/clients/${patientId}/care/setup`);
    expect(screen.getByRole("dialog", { name: "Child participation settings" })).toBeInTheDocument();
  });

  it("keeps the task when saving fails", async () => {
    addPlan();
    saveParticipation.mockRejectedValueOnce(new Error("Synthetic save failure"));
    render(<Workspace />);
    fireEvent.click(careSetupAction());
    fireEvent.click(screen.getByRole("button", { name: "Participation settings" }));
    fillParticipation();
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Synthetic save failure"));
    fireEvent.click(screen.getByRole("button", { name: "Back to care setup" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(within(screen.getByRole("dialog", { name: "Care setup" })).getByText("Participation has not been configured.")).toBeInTheDocument();
    expect(screen.queryByText(/^Still to review:/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    fireEvent.click(screen.getByRole("link", { name: "Overview" }));
    expect(careSetupAction()).toBeInTheDocument();
    expect(screen.getByText("Care setup is incomplete", { exact: true })).toBeVisible();
  });

  it.each(["active", "suspended", "completed"] as const)("does not reopen setup for a saved %s plan or declined participation", (status) => {
    addPlan(status);
    seed.childParticipationProfiles = [{ id: "participation", patientId, status: "paused", participationMode: "guardian_facilitated", guardianAuthority: "not_required", assentStatus: "declined", confidentialityScope: "shared_with_care_team", remoteCollectionEnabled: false, updatedAt: "2026-12-02T00:00:00Z" }];
    render(<Workspace />);
    expect(screen.queryByRole("region", { name: "Complete care setup" })).not.toBeInTheDocument();
    const checklist = within(screen.getByRole("region", { name: "Care setup" }));
    expect(checklist.queryByText("Needs review", { exact: true })).not.toBeInTheDocument();
    expect(checklist.getByText("Child participation configured.")).toBeInTheDocument();
    expect(checklist.getByRole("button", { name: "Participation settings" })).toBeInTheDocument();
  });

  it("omits child participation from the adult setup checklist", () => {
    addPlan();
    seed.patients[0].age = 18;
    render(<Workspace />);
    const checklist = within(screen.getByRole("region", { name: "Care setup" }));
    expect(checklist.getByRole("region", { name: "Monitoring plan" })).toBeInTheDocument();
    expect(checklist.queryByText("Child participation", { exact: true })).not.toBeInTheDocument();
    expect(checklist.queryByText("Needs review", { exact: true })).not.toBeInTheDocument();
  });

  it("keeps an unconfirmed current plan pending even if an earlier version has a stage", () => {
    addPlan("active", null);
    seed.measurementPlanVersions.push({ ...seed.measurementPlanVersions[0], id: "earlier-version", version: 1, stageKey: "earlier-stage" });
    expect(pendingCareSetupItems(seed, patientId)).toContain("Monitoring plan");
    seed.measurementPlanVersions = [];
    expect(pendingCareSetupItems(seed, patientId)).toContain("Monitoring plan");
  });

  it("applies child participation only to children and keeps setup scoped to each patient", () => {
    addPlan();
    seed.patients[0].age = 18;
    expect(pendingCareSetupItems(seed, patientId)).toEqual([]);
    seed.patients[0].age = 10;
    seed.childParticipationProfiles = [{ id: "other-participation", patientId: "other-child", status: "paused", participationMode: "guardian_facilitated", guardianAuthority: "not_required", assentStatus: "declined", confidentialityScope: "shared_with_care_team", remoteCollectionEnabled: false, updatedAt: "2026-12-02T00:00:00Z" }];
    expect(pendingCareSetupItems(seed, patientId)).toEqual(["Child participation"]);
    seed.measurementPlans[0].patientId = "other-child";
    expect(pendingCareSetupItems(seed, patientId)).toEqual(["Monitoring plan", "Child participation"]);
  });
});

describe("Overview care record entry", () => {
  it("keeps care record summaries and missing-record messages out of Overview", () => {
    seed.medicationEvents = [];
    seed.tolerabilityObservations = [];
    seed.physicalHealthMeasurements = [];
    render(<Workspace />);
    expect(screen.queryByRole("region", { name: "Care records" })).not.toBeInTheDocument();
    for (const message of ["No medication history recorded", "No side-effect report recorded", "No physical measurements recorded"]) {
      expect(screen.queryByText(message)).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/Still to record/)).not.toBeInTheDocument();
    expect(screen.queryByText("No due check from existing rules")).not.toBeInTheDocument();
  });

  it.each([
    ["Medication event", "Record medication event", "treatment"],
    ["Tolerability observation", "Add structured tolerability observation", "tolerability"],
    ["Physical health record", "Add physical health record", "physical"],
  ])("opens %s through Add care record", (action, title, topic) => {
    render(<Workspace />);
    fireEvent.click(screen.getByRole("button", { name: "Add care record" }));
    fireEvent.click(screen.getByRole("button", { name: action }));
    expect(window.location.hash).toBe(`#/clients/${patientId}/care/${topic}`);
    expect(screen.getByRole("dialog", { name: title })).toBeInTheDocument();
  });
});
