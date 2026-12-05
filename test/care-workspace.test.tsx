import { useRef, useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { interimSwanDefinition } from "../src/data/instruments/swan";
import { CareWorkspace } from "../src/app/CareWorkspace";
import { ThreadlinePatientWorkspace } from "../src/app/ThreadlinePatientWorkspace";
import { type CareSection, type WorkspaceLocation, homeLocation, locationHref, readLocation, useAppNavigation } from "../src/app/app-navigation";

const patientId = "care-workspace-child";
let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));

beforeEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
  const state: any = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId, givenName: "Synthetic child", age: 10, nextReviewDate: "2027-02-01" }];
  state.measurementPlans = [];
  state.measurementPlanVersions = [];
  state.measurementPlanItems = [];
  state.measurementRequests = [];
  state.clinicalInformationRecords = [];
  state.childParticipationProfiles = [];
  state.sleepLayerActivations = [];
  hook = {
    state,
    user: { id: "care-workspace-clinician", role: "clinician", status: "approved" },
    store: { accessiblePatients: () => state.patients, patientForUser: (_state: any, id: string) => state.patients.find((item: any) => item.id === id) },
    recordClinicalInformation: vi.fn().mockResolvedValue(undefined),
    configureChildParticipation: vi.fn().mockResolvedValue(undefined),
    recordChildContribution: vi.fn().mockResolvedValue(undefined),
    recordSleepObservation: vi.fn().mockResolvedValue(undefined),
    activateSleepLayer: vi.fn().mockResolvedValue(undefined),
    refresh: vi.fn().mockResolvedValue(undefined),
  };
});

function Care({ initialSection = "records" }: { initialSection?: CareSection }) {
  const [section, setSection] = useState<CareSection>(initialSection);
  const setupTrigger = useRef<HTMLButtonElement>(null);
  return <><button ref={setupTrigger} onClick={() => setSection("setup")}>Care setup</button><CareWorkspace patientId={patientId} section={section} onNavigate={setSection} setupReturnFocusRef={setupTrigger} /></>;
}

function CareRecordPage() {
  const [location, setLocation] = useState<WorkspaceLocation>({ panel: "care", careSection: "clinical", reviewOpen: false });
  return <ThreadlinePatientWorkspace patientId={patientId} location={location} onLocationChange={(next) => setLocation((current) => ({ ...current, ...next }))} onBack={vi.fn()} />;
}

describe("Care workspace structure", () => {
  it("retains search and counts while categories filter the same record list", () => {
    hook.state.clinicalInformationRecords = [{ id: "ui-clinical", patientId, recordType: "other", status: "active", title: "School routine", detail: "Synthetic context", observedOn: "2026-12-01", sourceKind: "clinician_entry", sourceRecordKey: "ui-clinical-source" }];
    hook.state.medicationEvents = [{ id: "ui-medication", patientId, occurredOn: "2026-12-02", medicationName: "Synthetic medication", eventType: "started", reason: "Routine recorded", sourceKind: "clinician_entry" }];
    render(<Care />);
    const search = screen.getByLabelText("Search records");
    fireEvent.change(search, { target: { value: "routine" } });
    fireEvent.change(screen.getByLabelText("Browse care records"), { target: { value: "clinical" } });
    expect(screen.getByLabelText("Search records")).toBe(search);
    expect(search).toHaveValue("routine");
    expect(screen.getByRole("status")).toHaveTextContent('Showing 1 of 1 care records matching “routine”');
    expect(screen.getByRole("heading", { name: "School routine" })).toBeVisible();
    const clinicalRecord = screen.getByRole("heading", { name: "School routine" }).closest("article")!;
    const recordDetails = within(clinicalRecord).getByRole("button", { name: "Record details for School routine, 1 Dec 2026" });
    expect(recordDetails).toHaveAttribute("aria-expanded", "false");
    expect(within(clinicalRecord).queryByText("Clinician entry")).not.toBeInTheDocument();
    expect(within(clinicalRecord).queryByText("ui-clinical-source")).not.toBeInTheDocument();
    fireEvent.click(recordDetails);
    expect(recordDetails).toHaveAttribute("aria-expanded", "true");
    const details = within(clinicalRecord).getByRole("region", { name: "Record details for School routine, 1 Dec 2026" });
    const sourceValue = within(details).getByText("Source", { selector: "dt" }).nextElementSibling;
    const referenceValue = within(details).getByText("Record reference", { selector: "dt" }).nextElementSibling;
    expect(sourceValue).toBeVisible();
    expect(sourceValue).toHaveTextContent(/^Clinician entry$/);
    expect(referenceValue).toBeVisible();
    expect(referenceValue).toHaveTextContent(/^ui-clinical-source$/);
    expect(screen.queryByRole("button", { name: /Source details for School routine/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Browse care records"), { target: { value: "treatment" } });
    expect(search).toHaveValue("routine");
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 1 care records");
    expect(screen.getByRole("heading", { name: /Synthetic medication/ })).toBeVisible();
    fireEvent.change(screen.getByLabelText("Browse care records"), { target: { value: "physical" } });
    expect(screen.getByRole("heading", { name: "No matching care records" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(screen.getByRole("button", { name: "Add physical health record" })).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("takes Overview goals into Care and opens updates in a protected dialog", () => {
    hook.state.personalisedGoals = [{ id: "ui-goal", patientId, title: "A synthetic priority", description: "Descriptive fixture", ownerType: "family", status: "active", measurementType: "qualitative", sourceKind: "clinician_entry" }];
    render(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Update goal" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View all goals and updates (1)" }));
    expect(screen.getByLabelText("Browse care records")).toHaveValue("goals");
    expect(screen.getByRole("heading", { name: "A synthetic priority" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Update goal" }));
    const dialog = screen.getByRole("dialog", { name: "Update goal" });
    expect(within(dialog).getByLabelText("What changed?")).toBeVisible();
    fireEvent.change(within(dialog).getByLabelText("What changed?"), { target: { value: "An unsaved update" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
  });

  it("opens setup in a modal from the header button after Add care record", () => {
    const { container } = render(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("link", { name: "Care" }));
    expect(locationHref({ ...homeLocation, page: "patients", patientId, panel: "care" })).toBe(`#/clients/${patientId}/care`);
    expect(readLocation(locationHref({ ...homeLocation, page: "patients", patientId, panel: "care" })).careSection).toBe("records");
    expect(screen.getByRole("heading", { name: "Care history" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Browse care records")).not.toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Search records" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View checklist" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Current care" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Monitoring plan" })).not.toBeInTheDocument();
    expect(container.querySelectorAll("form")).toHaveLength(0);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Guardian authority/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Configure requirements" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "Care sections" })).not.toBeInTheDocument();
    const setupTrigger = screen.getByRole("button", { name: "Care setup" });
    const addRecord = screen.getByRole("button", { name: "Add care record" });
    expect(setupTrigger.closest("[data-ui=page-header]")).toContainElement(addRecord);
    expect(addRecord.compareDocumentPosition(setupTrigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(setupTrigger).toHaveAttribute("aria-haspopup", "dialog");
    fireEvent.click(setupTrigger);
    const setup = screen.getByRole("dialog", { name: "Care setup" });
    expect(within(setup).getByRole("button", { name: "Configure requirements" })).toBeInTheDocument();
    expect(within(setup).getByRole("button", { name: "Participation settings" })).toBeInTheDocument();
    expect(within(setup).getByRole("heading", { name: "Monitoring plan" })).toBeInTheDocument();
    expect(within(setup).getByRole("button", { name: "Set up monitoring" })).toBeInTheDocument();
    const actions = [
      ["Set up monitoring", "Monitoring settings"],
      ["Configure requirements", "Configure monitoring requirement"],
      ["Participation settings", "Child participation settings"],
      ["Set up diary", "Set up a sleep diary"],
    ];
    for (const [action, title] of actions) {
      fireEvent.click(within(screen.getByRole("dialog", { name: "Care setup" })).getByRole("button", { name: action }));
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      fireEvent.click(within(screen.getByRole("dialog", { name: title })).getByRole("button", { name: "Back to care setup" }));
      expect(screen.getByRole("dialog", { name: "Care setup" })).toBeInTheDocument();
    }
    expect(container.querySelectorAll("form")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(setupTrigger).toHaveFocus();
    expect(screen.getByRole("button", { name: "Add care record" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open care setup" }));
    expect(screen.getByRole("dialog", { name: "Care setup" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
  });

  it("restores the latest selected record topic and header button focus after closing setup", () => {
    hook.state.everydayObservations = [{ id: "existing-care-record", patientId, observationDate: "2026-12-02", category: "everyday", observation: "Synthetic care record", informant: "parent", sourceKind: "family_entry" }];
    render(<Care initialSection="clinical" />);
    fireEvent.change(screen.getByLabelText("Browse care records"), { target: { value: "treatment" } });
    const trigger = screen.getByRole("button", { name: "Care setup" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Care setup" })).toBeInTheDocument();
    expect(screen.getByLabelText("Browse care records")).toHaveValue("treatment");
    fireEvent.click(within(screen.getByRole("dialog", { name: "Care setup" })).getByRole("button", { name: "View checklist" }));
    expect(screen.getByRole("dialog", { name: "Recording checklist" })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("dialog", { name: "Recording checklist" })).getByRole("button", { name: "Back to care setup" }));
    expect(screen.getByRole("dialog", { name: "Care setup" })).toBeInTheDocument();
    expect(screen.getByLabelText("Browse care records")).toHaveValue("treatment");
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Browse care records")).toHaveValue("treatment");
    expect(trigger).toHaveFocus();
  });

  it("routes setup and restores the selected history topic with browser Back", async () => {
    const clinicalHref = locationHref({ ...homeLocation, page: "patients", patientId, panel: "care", careSection: "clinical" });
    window.history.replaceState(null, "", clinicalHref);
    const push = vi.spyOn(window.history, "pushState");
    function RoutedCare() {
      const { location, navigate } = useAppNavigation();
      return <><button onClick={() => navigate({ ...location, careSection: "setup" })}>Care setup</button><CareWorkspace patientId={patientId} section={location.careSection} onNavigate={(careSection) => navigate({ ...location, careSection })} /></>;
    }
    render(<RoutedCare />);
    fireEvent.click(screen.getByRole("button", { name: "Care setup" }));
    expect(window.location.hash).toBe(`#/clients/${patientId}/care/setup`);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Care setup" })).getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.location.hash).toBe(clinicalHref);
    expect(push).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Care setup" }));
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(window.location.hash).toBe(clinicalHref);
    expect(push).toHaveBeenCalledTimes(3);
  });

  it("opens an active diary from setup and returns to the modal menu", () => {
    hook.state.sleepLayerActivations = [{ id: "care-diary", patientId, layerKey: "seven_night_diary", status: "active", activatedOn: "2026-12-01", dueOn: "2026-12-08", rationale: "Synthetic UI fixture" }];
    const onNavigate = vi.fn();
    render(<CareWorkspace patientId={patientId} section="setup" onNavigate={onNavigate} />);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Care setup" })).getByRole("button", { name: "View diary" }));
    const diary = screen.getByRole("dialog", { name: "Sleep diary" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(diary).getByRole("heading", { name: "Sleep" })).toBeInTheDocument();
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.click(within(diary).getByRole("button", { name: "Back to care setup" }));
    expect(screen.getByRole("dialog", { name: "Care setup" })).toBeInTheDocument();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("protects unsaved settings when returning to setup and returns there after saving", async () => {
    render(<Care initialSection="setup" />);
    fireEvent.click(screen.getByRole("button", { name: "Participation settings" }));
    let dialog = screen.getByRole("dialog", { name: "Child participation settings" });
    fireEvent.change(within(dialog).getByLabelText(/^Status/), { target: { value: "enabled" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Back to care setup" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(within(dialog).getByLabelText(/^Status/)).toHaveValue("enabled");
    fireEvent.click(within(dialog).getByRole("button", { name: "Back to care setup" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    expect(screen.getByRole("dialog", { name: "Care setup" })).toBeInTheDocument();
    expect(hook.configureChildParticipation).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Participation settings" }));
    dialog = screen.getByRole("dialog", { name: "Child participation settings" });
    expect(within(dialog).getByLabelText(/^Status/)).toHaveValue("");
    for (const [label, value] of [[/^Status/, "enabled"], [/^Mode/, "guardian_facilitated"], [/^Guardian authority/, "confirmed"], [/^Child assent/, "agreed"]] as const) {
      fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });
    }
    fireEvent.click(within(dialog).getByRole("button", { name: "Save settings" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent("Care settings saved.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.getByRole("dialog", { name: "Care setup" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(hook.configureChildParticipation).toHaveBeenCalledOnce();
  });

  it("browses every care-record topic without placing entry forms in the reading view", () => {
    hook.state.everydayObservations = [{ id: "existing-care-record", patientId, observationDate: "2026-12-02", category: "everyday", observation: "Synthetic care record", informant: "parent", sourceKind: "family_entry" }];
    const { container } = render(<Care initialSection="records" />);
    const topics: [CareSection, string][] = [
      ["clinical", "Clinical information"], ["treatment", "Medication and treatment"],
      ["interventions", "Interventions and services"], ["physical", "Physical health"],
      ["tolerability", "Tolerability"], ["sleep", "Sleep"], ["goals", "Goals"], ["child", "Child's perspective"],
    ];
    for (const [value, heading] of topics) {
      fireEvent.change(screen.getByLabelText("Browse care records"), { target: { value } });
      expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
      expect(container.querySelectorAll("form")).toHaveLength(0);
      expect(screen.queryByLabelText(/^Guardian authority/)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Save record" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Save settings" })).not.toBeInTheDocument();
    }
  });

  it("edits saved child participation settings in their own protected modal", () => {
    hook.state.childParticipationProfiles = [{ id: "child-settings", patientId, status: "paused", participationMode: "guardian_facilitated", remoteCollectionEnabled: false, guardianAuthority: "confirmed", assentStatus: "declined", confidentialityScope: "shared_with_care_team", updatedAt: "2026-12-02" }];
    render(<Care initialSection="setup" />);
    fireEvent.click(screen.getByRole("button", { name: "Participation settings" }));
    const dialog = screen.getByRole("dialog", { name: "Child participation settings" });
    expect(within(dialog).getByLabelText(/^Status/)).toHaveValue("paused");
    expect(within(dialog).getByLabelText(/^Mode/)).toHaveValue("guardian_facilitated");
    expect(within(dialog).getByLabelText(/^Guardian authority/)).toHaveValue("confirmed");
    expect(within(dialog).getByLabelText(/^Child assent/)).toHaveValue("declined");
    expect(within(dialog).queryByLabelText(/^Child's response/)).not.toBeInTheDocument();
    expect(hook.recordChildContribution).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText(/^Child assent/), { target: { value: "agreed" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(within(dialog).getByLabelText(/^Child assent/)).toHaveValue("agreed");
    expect(hook.configureChildParticipation).not.toHaveBeenCalled();
  });

  it("opens plan controls from Care setup and protects unsaved stage changes", () => {
    const definition = { id: "existing-definition", key: interimSwanDefinition.key, version: interimSwanDefinition.version, displayName: interimSwanDefinition.displayName, isActive: true, definition: interimSwanDefinition };
    hook.state.instrumentDefinitions = [definition];
    hook.state.measurementProfiles = [{ id: "ui-profile", key: "ui-profile", version: 1, provisional: true, definition: { defaultStage: "saved", stages: [
      { key: "saved", label: "Saved UI fixture", purpose: "UI fixture only", items: [], recordRequirements: [] },
      { key: "unapplied", label: "Unapplied UI fixture", purpose: "UI fixture only", items: [], recordRequirements: [] },
    ] } }];
    hook.state.measurementPlans = [{ id: "ui-plan", patientId, name: "Monitoring plan", status: "active", currentVersion: 1 }];
    hook.state.measurementPlanVersions = [{ id: "ui-version", planId: "ui-plan", version: 1, profileKey: "ui-profile", stageKey: "saved", effectiveFrom: "2026-11-30" }];
    hook.state.measurementPlanItems = [{ id: "ui-plan-item", planVersionId: "ui-version", instrumentDefinitionId: definition.id, informant: "parent", cadence: "monthly", isEnabled: true }];
    hook.state.measurementRequests = [
      { id: "ui-oneoff", patientId, instrumentDefinitionId: "ui-unmatched-definition", instrumentKey: "ui-fixture", instrumentVersion: "ui-fixture", displayName: "UI fixture one-off request", respondent: "parent", requestKind: "ad_hoc", status: "issued", dueLabel: "UI fixture due date" },
      { id: "ui-scheduled", patientId, instrumentDefinitionId: definition.id, instrumentKey: definition.key, instrumentVersion: definition.version, displayName: definition.displayName, respondent: "parent", requestKind: "plan", planVersionId: "ui-version", status: "issued", dueLabel: "Scheduled request UI due date" },
    ];
    hook.queueSyntheticReminder = vi.fn().mockResolvedValue(undefined);
    hook.applyMeasurementProfileStage = vi.fn().mockResolvedValue(undefined);
    render(<Care initialSection="setup" />);
    const setup = screen.getByRole("dialog", { name: "Care setup" });
    expect(within(setup).getByRole("heading", { name: "Monitoring plan" })).toBeInTheDocument();
    expect(within(setup).queryByRole("combobox", { name: "Stage" })).not.toBeInTheDocument();
    expect(within(setup).queryByText("UI fixture one-off request", { exact: true })).not.toBeInTheDocument();
    expect(within(setup).queryByText(/Scheduled request UI due date/)).not.toBeInTheDocument();
    for (const name of ["Set up monitoring", "Reminder", "Extend", "Cancel", "Create scoped link", "Send teacher invitation", "Create youth link"]) expect(within(setup).queryByRole("button", { name })).not.toBeInTheDocument();
    for (const name of ["Configure requirements", "Participation settings", "Set up diary"]) expect(within(setup).getByRole("button", { name })).toBeInTheDocument();
    fireEvent.click(within(setup).getByRole("button", { name: "Manage monitoring" }));
    const dialog = screen.getByRole("dialog", { name: "Monitoring settings" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(dialog).getByText(definition.displayName, { exact: true, selector: "p" })).toBeInTheDocument();
    expect(within(dialog).getByText(/monthly schedule/)).toBeInTheDocument();
    expect(within(dialog).getByText("Change frequency")).toBeInTheDocument();
    expect(within(dialog).queryByText("UI fixture one-off request", { exact: true })).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Scheduled request UI due date/)).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByText("Plan controls", { exact: true }));
    expect(within(dialog).getByRole("button", { name: "Suspend" })).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Complete" })).toBeVisible();
    fireEvent.click(within(dialog).getByText("Change monitoring stage", { exact: true }));
    fireEvent.change(within(dialog).getByLabelText("Stage"), { target: { value: "unapplied" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Back to care setup" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(within(dialog).getByLabelText("Stage")).toHaveValue("unapplied");
    expect(hook.queueSyntheticReminder).not.toHaveBeenCalled();
    expect(hook.applyMeasurementProfileStage).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Back to care setup" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    expect(screen.getByRole("dialog", { name: "Care setup" })).toBeInTheDocument();
  });

  it("keeps numeric goal values, notes and dated status changes in the combined care history", () => {
    hook.state.personalisedGoals = [{ id: "history-goal", patientId, title: "Synthetic routine goal", description: "UI fixture", ownerType: "family_defined", measurementType: "numeric", unit: "mornings", targetDate: null, status: "active" }];
    hook.state.goalProgress = [{ id: "history-progress", goalId: "history-goal", patientId, observedOn: "2026-11-30", value: { kind: "numeric", value: 3 }, note: "Synthetic context remains beside the number", sourceKind: "family_entry", sourceRecordKey: "history-progress" }];
    hook.state.goalStatusEvents = [{ id: "history-status", goalId: "history-goal", patientId, fromStatus: "active", toStatus: "paused", reason: "Synthetic recorded reason", actorId: hook.user.id, createdAt: "2026-12-02T00:00:00Z" }];
    render(<Care initialSection="records" />);
    const update = screen.getByText("Goal update", { exact: true }).closest("li")!;
    expect(update).toHaveTextContent("3 mornings");
    expect(update).toHaveTextContent("Synthetic context remains beside the number");
    expect(update).toHaveTextContent("Family");
    expect(within(update).getByText("30 Nov 2026")).toBeInTheDocument();
    const status = screen.getByText("Goal status", { exact: true }).closest("li")!;
    expect(status).toHaveTextContent("Active to Paused");
    expect(status).toHaveTextContent("Synthetic recorded reason");
    expect(within(status).getByText("2 Dec 2026")).toBeInTheDocument();
  });

  it("records clinical information in a modal with the full type/status set and reads the saved record afterward", async () => {
    let acknowledge!: () => void;
    hook.recordClinicalInformation.mockImplementation((input: any) => new Promise<void>((resolve) => {
      acknowledge = () => {
        hook.state.clinicalInformationRecords.push({ ...input, id: "saved-clinical", createdAt: "2026-12-02T00:00:00Z", sourceKind: "clinician_record", sourceRecordKey: "saved-clinical" });
        resolve();
      };
    }));
    render(<CareRecordPage />);
    expect(screen.getAllByRole("button", { name: "Add care record" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Record" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add care record" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Add care record actions" })).getByRole("button", { name: "Clinical information" }));
    const dialog = screen.getByRole("dialog", { name: "Add clinical information" });
    const type = within(dialog).getByLabelText(/^Record type/);
    const status = within(dialog).getByLabelText(/^Recorded status/);
    expect(type).toHaveValue("");
    expect(status).toHaveValue("");
    expect(within(type).getAllByRole("option")).toHaveLength(17);
    expect(within(status).getAllByRole("option")).toHaveLength(10);
    fireEvent.change(type, { target: { value: "medication_consent" } });
    fireEvent.change(status, { target: { value: "reported" } });
    fireEvent.change(within(dialog).getByLabelText(/^Concise record title/), { target: { value: "Saved synthetic clinical information" } });
    fireEvent.change(within(dialog).getByLabelText(/^Date/), { target: { value: "2026-12-02" } });
    fireEvent.change(within(dialog).getByLabelText(/^Factual detail/), { target: { value: "Synthetic factual detail\nRetained on a second line" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save record" }));
    expect(within(dialog).getByLabelText(/^Concise record title/)).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeDisabled();
    expect(hook.recordClinicalInformation).toHaveBeenCalledWith({ patientId, recordType: "medication_consent", status: "reported", title: "Saved synthetic clinical information", detail: "Synthetic factual detail\nRetained on a second line", observedOn: "2026-12-02", setting: "", structuredData: { provisionalConfiguration: true, interpretation: "none", externalConsentRecordOnly: true } });
    await act(async () => acknowledge());
    expect(within(dialog).getByRole("status")).toHaveTextContent("Saved to the child's record.");
    expect(within(dialog).getByRole("status")).toHaveFocus();
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Saved synthetic clinical information" })).toBeInTheDocument();
    expect(screen.getByText("Synthetic factual detail Retained on a second line")).toBeInTheDocument();
  });

  it("retains a failed clinical entry without claiming it was never stored", async () => {
    hook.recordClinicalInformation.mockRejectedValueOnce(new Error("Synthetic acknowledgement unavailable"));
    render(<CareRecordPage />);
    fireEvent.click(screen.getByRole("button", { name: "Add care record" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Add care record actions" })).getByRole("button", { name: "Clinical information" }));
    const dialog = screen.getByRole("dialog", { name: "Add clinical information" });
    fireEvent.change(within(dialog).getByLabelText(/^Record type/), { target: { value: "daily_functioning" } });
    fireEvent.change(within(dialog).getByLabelText(/^Recorded status/), { target: { value: "unknown" } });
    fireEvent.change(within(dialog).getByLabelText(/^Concise record title/), { target: { value: "Retain this synthetic entry" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save record" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("could not confirm");
    expect(within(dialog).getByLabelText(/^Concise record title/)).toHaveValue("Retain this synthetic entry");
    expect(within(dialog).getByLabelText(/^Recorded status/)).toHaveValue("unknown");
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeEnabled();
    expect(within(dialog).queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
  });
});
