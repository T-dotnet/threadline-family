import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { CareParticipationForm } from "../src/app/CareParticipationForm";
import { ChildParticipationPanel, SleepMonitoringPanel } from "../src/app/GoalD2Panels";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

beforeEach(() => {
  hook = {
    state: { ...structuredClone(initialDemoState), sleepObservations: [], sleepDiaryEntries: [], sleepLayerActivations: [], childParticipationProfiles: [], childStructuredContributions: [] },
    user: { id: "clinician", role: "clinician", status: "approved" },
    refresh: vi.fn().mockResolvedValue(undefined), recordSleepObservation: vi.fn().mockResolvedValue(undefined), activateSleepLayer: vi.fn().mockResolvedValue("activation"),
    recordSleepDiaryEntry: vi.fn().mockResolvedValue(undefined), configureChildParticipation: vi.fn().mockResolvedValue(undefined), recordChildContribution: vi.fn().mockResolvedValue(undefined),
  };
});

describe("Care participation views and modal forms", () => {
  it("shows sleep and participation records without inline editing in read-only mode", () => {
    hook.state.childParticipationProfiles = [{ id: "profile", patientId: "patient-priya", status: "paused", participationMode: "guardian_facilitated", guardianAuthority: "confirmed", assentStatus: "declined", confidentialityScope: "shared_with_care_team", remoteCollectionEnabled: false, updatedAt: "2026-12-02" }];
    const { container } = render(<><SleepMonitoringPanel patientId="patient-priya" readOnly /><ChildParticipationPanel patientId="patient-priya" readOnly /></>);
    expect(container.querySelector("form")).toBeNull();
    expect(screen.getByRole("heading", { name: "Sleep" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Child participation" })).toBeInTheDocument();
    expect(screen.getByText("paused")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No seven-night diary active" })).toBeInTheDocument();
    expect(screen.getByText(/Remote child collection and restricted questionnaire content are disabled/)).toBeInTheDocument();
    expect(screen.getByText(/PROMIS and CSHQ remain metadata-only/)).toBeInTheDocument();
  });

  it("initialises participation settings from the saved profile and sends the original payload", async () => {
    hook.state.childParticipationProfiles = [{ id: "profile", patientId: "patient-priya", status: "paused", participationMode: "guardian_facilitated", guardianAuthority: "not_required", assentStatus: "declined", confidentialityScope: "shared_with_care_team", remoteCollectionEnabled: false, updatedAt: "2026-12-02" }];
    const saved = vi.fn();
    const busy = vi.fn();
    render(<CareParticipationForm patientId="patient-priya" kind="child_settings" onSaved={saved} onBusyChange={busy} />);
    expect(screen.getByLabelText(/^Status/)).toHaveValue("paused");
    expect(screen.getByLabelText(/^Mode/)).toHaveValue("guardian_facilitated");
    expect(screen.getByLabelText(/^Guardian authority/)).toHaveValue("not_required");
    expect(screen.getByLabelText(/^Child assent/)).toHaveValue("declined");
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(hook.configureChildParticipation).toHaveBeenCalledWith({ patientId: "patient-priya", status: "paused", participationMode: "guardian_facilitated", guardianAuthority: "not_required", assentStatus: "declined", confidentialityScope: "shared_with_care_team" });
    expect(busy).toHaveBeenCalledWith(true);
    expect(busy).toHaveBeenCalledWith(false);
    expect(hook.refresh).not.toHaveBeenCalled();
  });

  it("starts new response choices blank and retains input when save acknowledgement fails", async () => {
    hook.recordSleepObservation.mockRejectedValue(new Error("Refresh unavailable"));
    const saved = vi.fn();
    render(<CareParticipationForm patientId="patient-priya" kind="sleep" onSaved={saved} />);
    expect(screen.getByLabelText(/^Response/)).toHaveValue("");
    expect(screen.getByLabelText(/^Informant/)).toHaveValue("");
    fireEvent.change(screen.getByLabelText(/^Observation date/), { target: { value: "2026-12-02" } });
    fireEvent.change(screen.getByLabelText(/^Response/), { target: { value: "not_observed" } });
    fireEvent.change(screen.getByLabelText(/^Time to settle/), { target: { value: "not_known" } });
    fireEvent.change(screen.getByLabelText(/^Informant/), { target: { value: "clinician" } });
    fireEvent.change(screen.getByLabelText(/^Baseline status/), { target: { value: "not_baseline" } });
    fireEvent.change(screen.getByLabelText(/^Factual context/), { target: { value: "Synthetic context retained" } });
    fireEvent.click(screen.getByRole("button", { name: "Save observation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The save could not be confirmed");
    expect(screen.getByLabelText(/^Factual context/)).toHaveValue("Synthetic context retained");
    expect(saved).not.toHaveBeenCalled();
    expect(hook.refresh).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Refresh record" }));
    await waitFor(() => expect(hook.refresh).toHaveBeenCalledOnce());
  });

  it("keeps diary activation and child assent boundaries visible without an entry form", () => {
    const diary = render(<CareParticipationForm patientId="patient-priya" kind="sleep_diary" />);
    expect(screen.getByText(/An active seven-night diary is required/)).toBeInTheDocument();
    expect(diary.container.querySelector("form")).toBeNull();
    diary.unmount();
    const child = render(<CareParticipationForm patientId="patient-priya" kind="child_contribution" />);
    expect(screen.getByText(/Enabled participation and recorded child assent are required/)).toBeInTheDocument();
    expect(child.container.querySelector("form")).toBeNull();
  });

  it("preserves a child's text when the response type changes", () => {
    hook.state.childParticipationProfiles = [{ id: "profile", patientId: "patient-priya", status: "enabled", participationMode: "clinician_facilitated", guardianAuthority: "confirmed", assentStatus: "agreed", confidentialityScope: "shared_with_care_team", remoteCollectionEnabled: false, updatedAt: "2026-12-02" }];
    render(<CareParticipationForm patientId="patient-priya" kind="child_contribution" />);
    fireEvent.change(screen.getByLabelText(/^Response type/), { target: { value: "short_text" } });
    fireEvent.change(screen.getByLabelText(/^Child's response/), { target: { value: "Synthetic response" } });
    fireEvent.change(screen.getByLabelText(/^Response type/), { target: { value: "rating" } });
    fireEvent.change(screen.getByLabelText(/^Child's response/), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText(/^Response type/), { target: { value: "short_text" } });
    expect(screen.getByLabelText(/^Child's response/)).toHaveValue("Synthetic response");
    fireEvent.change(screen.getByLabelText(/^Response type/), { target: { value: "rating" } });
    expect(screen.getByLabelText(/^Child's response/)).toHaveValue(5);
  });
});
