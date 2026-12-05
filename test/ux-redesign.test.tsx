import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { ThreadlinePatientWorkspace } from "../src/app/ThreadlinePatientWorkspace";
import { MeasurementPlanPanel } from "../src/app/MeasurementPlanPanel";
import { RecordSheet } from "../src/app/RecordSheet";
import { GoalExperience } from "../src/app/GoalExperience";
import { ThreadlineFamilyHome } from "../src/app/ThreadlineFamilyHome";
import App from "../src/App";
import { Patients, type ClientListView } from "../src/app/Patients";
import { ActionMenu } from "../src/ui/action-menu";
import { beforeAppNavigation, homeLocation, locationHref, readLocation, useAppNavigation } from "../src/app/app-navigation";

let hook: any;
const patientId = "ux-test-child";
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));

beforeEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
  const state: any = structuredClone(initialDemoState);
  const patient = { ...state.patients[0], id: patientId, givenName: "Synthetic child", createdAt: "2026-07-01T00:00:00Z", nextReviewDate: "2027-02-01" };
  state.patients = [patient];
  state.measurementPlans = [];
  state.measurementPlanVersions = [];
  state.measurementPlanItems = [];
  state.measurementRequests = [];
  state.clinicalReviews = [];
  state.reviewReports = [];
  hook = {
    state,
    user: { id: "ux-test-clinician", role: "clinician", status: "approved" },
    store: { accessiblePatients: () => state.patients, patientForUser: (_state: any, id: string) => state.patients.find((item: any) => item.id === id) },
    recordObservation: vi.fn().mockResolvedValue(undefined),
    applyMeasurementProfileStage: vi.fn().mockResolvedValue(undefined),
    addPatient: vi.fn(),
  };
});

describe("UX redesign task paths", () => {
  it("distinguishes absent tolerability records from recorded uncertain responses in Care", () => {
    hook.state.everydayObservations = [{ id: "existing-care-record", patientId, observationDate: "2026-12-02", category: "everyday", observation: "Synthetic care record", informant: "parent", sourceKind: "family_entry" }];
    hook.state.tolerabilityObservations = [];
    const view = render(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("link", { name: "Care" }));
    fireEvent.change(screen.getByLabelText("Browse care records"), { target: { value: "tolerability" } });
    expect(screen.getByRole("heading", { name: "No tolerability records yet" })).toBeInTheDocument();
    expect(screen.queryByText("Nothing reported above none")).not.toBeInTheDocument();
    hook.state.tolerabilityObservations = [{ id: "ux-uncertain", patientId, symptom: "Synthetic uncertain observation", observedOn: "2026-12-01", responseState: "not_sure", severity: "not_known", informant: "parent", sourceKind: "local_fixture" }];
    view.rerender(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Synthetic uncertain observation" })).toBeInTheDocument();
    expect(screen.getByText("Parent · Response: Not sure · Severity: Not known")).toBeInTheDocument();
    const record = within(screen.getByRole("list", { name: "Care records" })).getByRole("listitem");
    expect(record.querySelector("time")).toHaveAttribute("datetime", "2026-12-01");
    expect(screen.queryByRole("heading", { name: "No tolerability records yet" })).not.toBeInTheDocument();
  });

  it("keeps treatment, clinical information and interventions as distinct Care destinations", () => {
    hook.state.everydayObservations = [{ id: "existing-care-record", patientId, observationDate: "2026-12-02", category: "everyday", observation: "Synthetic care record", informant: "parent", sourceKind: "family_entry" }];
    render(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("link", { name: "Care" }));
    fireEvent.change(screen.getByLabelText("Browse care records"), { target: { value: "clinical" } });
    expect(screen.getByLabelText("Browse care records")).toHaveValue("clinical");
    expect(screen.getByRole("heading", { name: /^Clinical information/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Medication and treatment" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Browse care records"), { target: { value: "treatment" } });
    expect(screen.getByRole("heading", { name: "Medication and treatment" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Record medication event" })).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Record intervention or review")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Browse care records"), { target: { value: "interventions" } });
    expect(screen.getByRole("heading", { name: "Interventions and services" })).toBeInTheDocument();
    expect(screen.queryByText("Record intervention or review")).not.toBeInTheDocument();
    expect(screen.queryByText("Record service, learning context or support activity")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Medication and treatment" })).not.toBeInTheDocument();
  });

  it("keeps the current dated contribution in Story alongside earlier chapters", () => {
    hook.state.clinicalReviews = [{ id: "ux-review", patientId, reviewedOn: "2026-11-30", summary: "Synthetic review marker", sourceKind: "test" }];
    hook.state.everydayObservations = [
      { id: "ux-current", patientId, observationDate: "2026-12-02", observation: "Current synthetic observation", informant: "parent" },
      { id: "ux-earlier", patientId, observationDate: "2026-09-01", observation: "Earlier synthetic observation", informant: "parent" },
    ];
    render(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("link", { name: "Story" }));
    expect(screen.getByRole("heading", { name: "Current chapter" })).toBeInTheDocument();
    expect(screen.getByText("Current synthetic observation")).toBeVisible();
    const current = screen.getAllByRole("list", { name: "Story contributions" })[0];
    expect(within(current).queryByText("Source: Parent report")).not.toBeInTheDocument();
    fireEvent.click(within(current).getByRole("button", { name: "Record details for Everyday observation, 2 Dec 2026" }));
    expect(within(current).getByText("Parent report")).toBeVisible();
    expect(screen.getByText("Current synthetic observation").closest("li")?.querySelector("time")).toHaveAttribute("datetime", "2026-12-02");
    expect(screen.getByRole("heading", { name: "Earlier chapters" })).toBeInTheDocument();
    expect(screen.getByText("Earlier synthetic observation")).not.toBeVisible();
    fireEvent.click(screen.getByText("September 2026", { exact: true }));
    expect(screen.getByText("Earlier synthetic observation")).toBeVisible();
    expect(screen.getByText("Earlier synthetic observation").closest("li")?.querySelector("time")).toHaveAttribute("datetime", "2026-09-01");
  });

  it("initialises stage editing from the saved plan rather than the profile default", () => {
    hook.state.measurementProfiles = [{ id: "ux-profile", key: "ux-layout-only", version: 1, provisional: true, definition: { defaultStage: "first", stages: [
      { key: "first", label: "Default UI fixture", purpose: "UI fixture only", items: [], recordRequirements: [] },
      { key: "saved", label: "Saved UI fixture", purpose: "UI fixture only", items: [], recordRequirements: [] },
    ] } }];
    hook.state.measurementPlans = [{ id: "ux-plan", patientId, name: "Monitoring plan", status: "active", currentVersion: 3 }];
    hook.state.measurementPlanVersions = [{ id: "ux-version", planId: "ux-plan", version: 3, profileKey: "ux-layout-only", stageKey: "saved", effectiveFrom: "2026-11-30" }];
    render(<MeasurementPlanPanel patientId={patientId} />);
    fireEvent.click(screen.getByText("Change monitoring stage"));
    expect(screen.getByLabelText("Stage")).toHaveValue("saved");
    expect(screen.getByRole("button", { name: "Apply stage" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "first" } });
    expect(screen.getByRole("button", { name: "Apply stage" })).toBeEnabled();
  });

  it("keeps monitoring management in Care setup and Evidence focused on results", () => {
    render(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("link", { name: "Evidence" }));
    expect(screen.getByRole("heading", { name: "Evidence" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No submitted results yet" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm plan" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Evidence" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("button", { name: "View monitoring plan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Monitoring plan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm plan" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Care setup" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Care setup" })).getByRole("button", { name: "Set up monitoring" }));
    expect(screen.queryByRole("dialog", { name: "Care setup" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("dialog", { name: "Monitoring settings" })).getByRole("button", { name: "Confirm plan" })).toBeInTheDocument();
  });

  it("keeps story and results before the care sidebar, with the saved plan and its actions", () => {
    hook.state.measurementProfiles = [{ id: "overview-profile", key: "overview-ui-fixture", version: 1, provisional: true, definition: { defaultStage: "default", stages: [{ key: "default", label: "Default Overview UI stage", purpose: "UI fixture only", items: [], recordRequirements: [] }, { key: "saved", label: "Saved Overview UI stage", purpose: "UI fixture only", items: [], recordRequirements: [] }] } }];
    hook.state.measurementPlans = [{ id: "overview-plan", patientId, name: "Monitoring plan", status: "active", currentVersion: 3 }];
    hook.state.measurementPlanVersions = [{ id: "overview-version", planId: "overview-plan", version: 3, profileKey: "overview-ui-fixture", stageKey: "saved", effectiveFrom: "2026-11-30" }];
    const { container } = render(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Goals", "What people notice", "Current care chapter"]);
    const care = within(screen.getByRole("complementary", { name: "Care overview" }));
    expect(care.getByRole("heading", { name: "Current care chapter" })).toBeInTheDocument();
    expect(care.getByRole("region", { name: "Monitoring plan" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Care activity" })).toBeInTheDocument();
    for (const action of ["View questionnaires", "View reviews"]) expect(screen.getByRole("button", { name: action })).toBeInTheDocument();
    expect(screen.getByText("No questionnaire scheduled")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Monitoring plan" })).not.toBeInTheDocument();
    const plan = within(screen.getByRole("region", { name: "Monitoring plan" }));
    expect(plan.getByText("Saved Overview UI stage")).toBeVisible();
    expect(plan.getByText("Active", { exact: true })).toBeVisible();
    expect(plan.getByText("Active", { exact: true })).toHaveAttribute("data-ui", "badge");
    expect(plan.queryByText(/^Version 3/)).not.toBeInTheDocument();
    expect(plan.queryByText("Status", { exact: true })).not.toBeInTheDocument();
    expect(plan.queryByText("Default Overview UI stage")).not.toBeInTheDocument();
    fireEvent.click(plan.getByRole("button", { name: "Plan actions" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Plan actions actions" })).getByRole("button", { name: "Change stage" }));
    expect(within(screen.getByRole("dialog", { name: "Change monitoring stage" })).getByLabelText("Stage")).toHaveValue("saved");
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("button", { name: "Schedule and request activity" })).not.toBeInTheDocument();
    expect(container.querySelectorAll("form")).toHaveLength(0);
    fireEvent.click(screen.getByRole("link", { name: "Evidence" }));
    expect(screen.getByRole("heading", { name: "No submitted results yet" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Monitoring plan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plan actions" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collect evidence" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Care" }));
    expect(screen.getByRole("heading", { name: "Care history" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Monitoring plan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Current care" })).not.toBeInTheDocument();
  });

  it("separates Sharing into routed messages, resources, products and permissions", () => {
    render(<ThreadlinePatientWorkspace patientId={patientId} onBack={vi.fn()} />);
    const recordNavigation = screen.getByRole("navigation", { name: "Record section" });
    expect(within(recordNavigation).getAllByRole("link").map((link) => link.textContent)).toEqual(["Overview", "Story", "Care", "Evidence", "Reviews", "Sharing"]);
    const sharing = within(recordNavigation).getByRole("link", { name: "Sharing" });
    fireEvent.click(sharing);
    expect(sharing).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { name: "Messages" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Resources" })).not.toBeInTheDocument();
    const resources = screen.getByRole("link", { name: "Resources" });
    expect(resources).toHaveAttribute("href", `#/clients/${patientId}/sharing/resources`);
    fireEvent.click(resources);
    expect(resources).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { name: "Resources" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Messages" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Connected products" }));
    expect(screen.getByRole("heading", { name: "Connected products" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Resources" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Permissions" }));
    expect(screen.getByRole("heading", { name: "Permissions" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Connected products" })).not.toBeInTheDocument();
  });

  it("dismisses Record actions after selection, Escape and an outside pointer", () => {
    const select = vi.fn();
    render(<><ActionMenu label="Record" actions={[{ label: "Observation", onSelect: select }]} /><button>Outside</button></>);
    const trigger = screen.getByRole("button", { name: "Record" });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Observation" }));
    expect(select).toHaveBeenCalledOnce();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trigger);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});

describe("Record sheet work preservation", () => {
  it("contains keyboard focus and requires an explicit dirty discard", () => {
    const close = vi.fn();
    render(<RecordSheet patientId={patientId} kind="observation" onClose={close} />);
    const narrative = screen.getByRole("textbox", { name: /What was noticed/ });
    expect(narrative.tagName).toBe("TEXTAREA");
    expect(narrative).toHaveFocus();
    const save = screen.getByRole("button", { name: "Save record" });
    save.focus();
    fireEvent.keyDown(save, { key: "Tab" });
    expect(screen.getByRole("button", { name: "Close record sheet" })).toHaveFocus();
    fireEvent.change(narrative, { target: { value: "An unsaved synthetic observation" } });
    narrative.focus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Keep editing" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(narrative).toHaveValue("An unsaved synthetic observation");
    expect(narrative).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(close).toHaveBeenCalledOnce();
  });

  it("locks the submitted revision during a slow save and waits for Done after acknowledgement", async () => {
    let finish!: () => void;
    hook.recordObservation = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const close = vi.fn();
    render(<RecordSheet patientId={patientId} kind="observation" onClose={close} />);
    expect(screen.getByRole("combobox", { name: /Noticed by/ })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: /Noticed by/ })).toBeRequired();
    fireEvent.change(screen.getByRole("combobox", { name: /Noticed by/ }), { target: { value: "teacher" } });
    const narrative = screen.getByRole("textbox", { name: /What was noticed/ });
    fireEvent.change(narrative, { target: { value: "Submitted synthetic observation" } });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    expect(narrative).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close record sheet" })).toBeDisabled();
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(narrative).toHaveValue("Submitted synthetic observation");
    expect(hook.recordObservation).toHaveBeenCalledWith(expect.objectContaining({ patientId, observation: "Submitted synthetic observation", informant: "teacher" }));
    await act(async () => { finish(); });
    expect(screen.getByRole("status")).toHaveTextContent("Saved to the child's record.");
    expect(screen.getByRole("status")).toHaveFocus();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(close).toHaveBeenCalledOnce();
  });

  it("retains failed input and blocks dirty navigation unless the user discards it", async () => {
    hook.recordObservation.mockRejectedValueOnce(new Error("Synthetic service unavailable"));
    hook.refresh = vi.fn().mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const close = vi.fn();
    render(<RecordSheet patientId={patientId} kind="observation" onClose={close} />);
    fireEvent.change(screen.getByRole("combobox", { name: /Noticed by/ }), { target: { value: "parent" } });
    const narrative = screen.getByRole("textbox", { name: /What was noticed/ });
    fireEvent.change(narrative, { target: { value: "Retry this synthetic observation" } });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Synthetic service unavailable");
    expect(screen.getByRole("alert")).toHaveTextContent("could not confirm the save");
    fireEvent.click(screen.getByRole("button", { name: "Refresh record" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Record refreshed"));
    expect(hook.refresh).toHaveBeenCalledOnce();
    expect(hook.recordObservation).toHaveBeenCalledOnce();
    expect(narrative).toHaveValue("Retry this synthetic observation");
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    expect(confirm).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(narrative).toHaveValue("Retry this synthetic observation");
    confirm.mockReturnValue(true);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(true);
    expect(close).toHaveBeenCalledOnce();
  });
});

describe("Client retrieval and location", () => {
  it("keeps family deep links inside family views instead of mounting the clinician review editor", async () => {
    hook.user = { ...hook.user, role: "family", status: "active" };
    window.history.replaceState(null, "", `/#/clients/${patientId}/review`);
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Areas affecting Synthetic child's day." })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Review preparation|Clinical review/ })).not.toBeInTheDocument();
    expect(window.location.hash).toBe(`#/family/${patientId}/understanding`);
  });

  it("combines search and open-request filters, sorts reviews, and retains the query on return", () => {
    hook.state.patients = [
      { ...hook.state.patients[0], id: "alpha", givenName: "Alpha", nextReviewDate: "2027-03-01" },
      { ...hook.state.patients[0], id: "beta", givenName: "Beta", nextReviewDate: "2027-01-01" },
    ];
    hook.state.measurementRequests = [{ id: "open", patientId: "beta", status: "issued" }, { id: "closed", patientId: "alpha", status: "completed" }];
    function Retrieval() {
      const [view, setView] = useState<ClientListView>({ query: "", filter: "all", sort: "name" });
      const [record, setRecord] = useState<string | null>(null);
      return record ? <button onClick={() => setRecord(null)}>Back to Clients</button> : <Patients view={view} onViewChange={setView} onOpenPatient={setRecord} />;
    }
    render(<Retrieval />);
    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "review" } });
    expect(screen.getAllByRole("button", { name: /Open record/ }).map((item) => item.textContent)).toEqual([expect.stringContaining("Beta"), expect.stringContaining("Alpha")]);
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "open" } });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search clients" }), { target: { value: "be" } });
    expect(screen.getByRole("status")).toHaveTextContent("1 of 2 clients");
    fireEvent.click(screen.getByRole("button", { name: /Beta.*Open record/ }));
    fireEvent.click(screen.getByRole("button", { name: "Back to Clients" }));
    expect(screen.getByRole("searchbox", { name: "Search clients" })).toHaveValue("be");
    expect(screen.getByLabelText("Show")).toHaveValue("open");
    expect(screen.getByLabelText("Sort by")).toHaveValue("review");
  });

  it("round-trips a record Care URL and restores the previous destination with browser Back", async () => {
    const target = { ...homeLocation, page: "patients" as const, patientId, panel: "care" as const, careSection: "clinical" as const };
    expect(readLocation(locationHref(target))).toEqual(target);
    function Navigation() {
      const { location, navigate } = useAppNavigation();
      return <><p role="status">{locationHref(location)}</p><button onClick={() => navigate(target)}>Open clinical information</button></>;
    }
    render(<Navigation />);
    fireEvent.click(screen.getByRole("button", { name: "Open clinical information" }));
    expect(window.location.hash).toBe(locationHref(target));
    act(() => window.history.back());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("#/home"));
  });

  it("restores the record URL after cancelled browser Back and leaves only after explicit discard", async () => {
    const target = { ...homeLocation, page: "patients" as const, patientId, panel: "care" as const, careSection: "clinical" as const };
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    function ProtectedNavigation() {
      const { location, navigate } = useAppNavigation();
      return <><p data-testid="destination">{locationHref(location)}</p><button onClick={() => navigate(target)}>Open record</button>{location.patientId ? <RecordSheet patientId={patientId} kind="observation" onClose={vi.fn()} /> : null}</>;
    }
    render(<ProtectedNavigation />);
    fireEvent.click(screen.getByRole("button", { name: "Open record" }));
    fireEvent.change(screen.getByRole("textbox", { name: /What was noticed/ }), { target: { value: "Preserve during browser navigation" } });
    act(() => window.history.back());
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    await waitFor(() => expect(window.location.hash).toBe(locationHref(target)));
    expect(screen.getByRole("textbox", { name: /What was noticed/ })).toHaveValue("Preserve during browser navigation");
    confirm.mockReturnValue(true);
    act(() => window.history.back());
    await waitFor(() => expect(screen.getByTestId("destination")).toHaveTextContent("#/home"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("Goal history continuity", () => {
  it("keeps compact goals short and exposes the full set and history through one clear action", () => {
    hook.state.personalisedGoals = [1, 2, 3, 4].map((value) => ({ id: `ux-goal-${value}`, patientId, title: `Synthetic goal ${value}`, description: "UI fixture", ownerType: "family_defined", measurementType: "numeric", unit: "mornings", targetDate: null, status: "active" }));
    hook.state.goalProgress = [{ id: "ux-progress", goalId: "ux-goal-1", patientId, observedOn: "2026-11-01", value: { kind: "numeric", value: 1 }, note: "Synthetic goal context", sourceKind: "family_entry" }];
    render(<GoalExperience patientId={patientId} compact />);
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(3);
    expect(screen.queryByRole("heading", { name: "Synthetic goal 4" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Update goal" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View all goals and updates (4)" }));
    expect(screen.getByRole("heading", { name: "Synthetic goal 4" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Update goal" })).toHaveLength(4);
    expect(screen.getByText("Synthetic goal context")).toBeInTheDocument();
  });

  it("retains the note as well as the value and source on an older numeric update", () => {
    hook.state.personalisedGoals = [{ id: "ux-goal", patientId, title: "Synthetic routine", description: "UI fixture", ownerType: "family_defined", measurementType: "numeric", unit: "mornings", targetDate: null, status: "active" }];
    hook.state.goalProgress = [1, 2, 3].map((value) => ({ id: `ux-progress-${value}`, goalId: "ux-goal", patientId, observedOn: `2026-11-0${value}`, value: { kind: "numeric", value }, note: `Synthetic context ${value}`, sourceKind: "family_entry", sourceRecordKey: `ux-progress-${value}` }));
    render(<GoalExperience patientId={patientId} />);
    fireEvent.click(screen.getByText("1 earlier updates"));
    expect(screen.getByText("1 mornings")).toBeVisible();
    expect(screen.getByText("Synthetic context 1")).toBeVisible();
    expect(screen.getByText(/1 Nov 2026 · Family/)).toBeVisible();
  });
});

describe("Family page structure", () => {
  it("leads with child identity and next steps, exposes all task types and opens messages before marking them read", () => {
    hook.user = { ...hook.user, role: "family", status: "active" };
    hook.markCareCommunicationRead = vi.fn().mockResolvedValue(undefined);
    hook.state.strengthReflections = [{ id: "ux-strength", patientId, reflection: "Synthetic strength", observedOn: "2026-11-30", category: "strength", informant: "parent" }];
    hook.state.measurementRequests = [1, 2].map((value) => ({ id: `ux-request-${value}`, patientId, displayName: `Synthetic questionnaire ${value}`, respondent: "parent", status: "issued", dueLabel: "Synthetic due date" }));
    hook.state.actions = [{ id: "ux-action", patientId, title: "Synthetic authored task", detail: "Synthetic task detail", audience: "family", status: "open" }];
    hook.state.careCommunicationThreads = [1, 2].map((value) => ({ id: `ux-thread-${value}`, patientId, subject: `Synthetic message ${value}`, communicationType: "information_request", status: "open" }));
    hook.state.careCommunicationEntries = [1, 2].map((value) => ({ id: `ux-entry-${value}`, threadId: `ux-thread-${value}`, authorId: "ux-other", authorRole: "clinician", body: `Synthetic message body ${value}`, createdAt: "2026-12-02T00:00:00Z" }));
    hook.state.messageReadReceipts = [];
    render(<ThreadlineFamilyHome onOpenPatient={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Synthetic child's Thread");
    expect(screen.queryByRole("heading", { name: "Synthetic strength" })).not.toBeInTheDocument();
    const next = screen.getByRole("heading", { name: "What comes next" });
    const goals = screen.getByRole("heading", { name: "Goals" });
    expect(next.compareDocumentPosition(goals) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Synthetic questionnaire 1" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Synthetic questionnaire 2" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Synthetic authored task" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Messages from your care team" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Sharing/ }));
    expect(screen.getByRole("heading", { name: "Messages" })).toBeVisible();
    expect(screen.queryByText("Synthetic message body 2")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open conversation: Synthetic message 2" }));
    const conversation = within(screen.getByRole("dialog", { name: "Synthetic message 2" }));
    expect(conversation.getByText("Synthetic message body 2")).toBeVisible();
    expect(hook.markCareCommunicationRead).not.toHaveBeenCalled();
    fireEvent.click(conversation.getByRole("button", { name: "Mark as read" }));
    expect(hook.markCareCommunicationRead).toHaveBeenCalledWith("ux-thread-2");
  });
});
