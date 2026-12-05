import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { GoalExperience } from "../src/app/GoalExperience";
import { MeasurementPlanPanel } from "../src/app/MeasurementPlanPanel";
import { ThreadlineFamilyHome } from "../src/app/ThreadlineFamilyHome";
import { ThreadlinePatientWorkspace } from "../src/app/ThreadlinePatientWorkspace";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));

describe("MON-004 interface behaviour", () => {
  beforeEach(() => {
    const state: any = structuredClone(initialDemoState);
    const user = { id: "family-mon004", displayName: "Synthetic parent", givenName: "Synthetic", role: "family", status: "active" };
    const patient = { ...state.patients[0], id: "patient-mon004", givenName: "Anika", nextReviewDate: "2027-02-28" };
    state.currentUserId = user.id;
    state.users = [user];
    state.patients = [patient];
    state.relationships = [];
    state.measurementPlans = [];
    state.measurementPlanVersions = [];
    state.measurementPlanItems = [];
    state.measurementRequests = [];
    state.personalisedGoals = [];
    state.goalProgress = [];
    state.goalStatusEvents = [];
    state.messageReadReceipts = [];
    state.reviewReports = [];
    hook = {
      state, user,
      store: { accessiblePatients: () => [patient], patientForUser: () => patient },
      confirmMeasurementPlan: vi.fn().mockResolvedValue(undefined), transitionGoalStatus: vi.fn().mockResolvedValue(undefined),
      markCareCommunicationRead: vi.fn().mockResolvedValue(undefined), recordGoalProgress: vi.fn().mockResolvedValue(undefined),
      createPersonalisedGoal: vi.fn().mockResolvedValue(undefined), recordObservation: vi.fn().mockResolvedValue(undefined), recordStrength: vi.fn().mockResolvedValue(undefined),
    };
  });

  it("requires an explicit care stage selection before confirming a measurement plan", () => {
    hook.state.measurementProfiles = [{ id: "profile", key: "paediatric_adhd_demo", version: 3, name: "Paediatric ADHD monitoring", description: "", provisional: true, definition: { defaultStage: "P1", stages: [{ key: "P1", label: "Pre-treatment baseline", purpose: "Establish a clinician-confirmed baseline.", recordRequirements: [], items: [] }] } }];
    render(<MeasurementPlanPanel patientId="patient-mon004" />);
    const select = screen.getByLabelText("Care stage") as HTMLSelectElement;
    expect(select.value).toBe("");
    expect(screen.getByRole("button", { name: "Confirm plan" })).toBeDisabled();
  });

  it("keeps achieved goals and their numeric history under Earlier goals", () => {
    hook.state.personalisedGoals = [{ id: "goal", patientId: "patient-mon004", title: "Morning routine", description: "", ownerType: "family_defined", measurementType: "numeric", unit: "mornings", targetDate: null, status: "active", sourceKind: "test", sourceRecordKey: "goal" }];
    hook.state.goalProgress = [{ id: "progress", goalId: "goal", patientId: "patient-mon004", observedOn: "2026-11-30", value: { kind: "numeric", value: 2 }, note: "", sourceKind: "family_entry", sourceRecordKey: "progress" }];
    hook.state.goalStatusEvents = [{ id: "event", goalId: "goal", patientId: "patient-mon004", fromStatus: "active", toStatus: "achieved", reason: "Done", actorId: hook.user.id, createdAt: "2026-11-30T00:00:00Z" }];
    render(<GoalExperience patientId="patient-mon004" />);
    fireEvent.click(screen.getByText("Earlier goals (1)"));
    expect(screen.getByText("2 mornings")).toBeInTheDocument();
  });

  it("states that a family summary is withheld when no approved shared report exists", () => {
    render(<ThreadlineFamilyHome onOpenPatient={vi.fn()} />);
    expect(screen.getByText("No approved family summary has been shared with you.")).toBeInTheDocument();
    expect(screen.getByText("Next review on 28 Feb 2027")).toBeInTheDocument();
  });

  it("opens current and previous reviews through visible record navigation", () => {
    hook.user = { ...hook.user, role: "clinician", status: "approved" };
    const previous = {
      id: "previous-mon004", patientId: "patient-mon004", reviewerId: hook.user.id,
      reviewType: "continuing_care", status: "approved", configurationKey: "synthetic-review", configurationVersion: 1,
      scheduledOn: "2026-11-28", startedAt: "2026-11-28T00:00:00Z", approvedAt: "2026-11-28T01:00:00Z",
      previousReviewId: null, preparationSnapshot: {}, createdAt: "2026-11-28T00:00:00Z",
    };
    hook.state.reviewInstances = [previous, {
      ...previous, id: "current-mon004", status: "in_progress", previousReviewId: previous.id,
      scheduledOn: "2026-12-03", startedAt: "2026-12-03T00:00:00Z", approvedAt: null, createdAt: "2026-12-03T00:00:00Z",
    }];
    render(<ThreadlinePatientWorkspace patientId="patient-mon004" onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("link", { name: "Reviews" }));
    expect(screen.getByRole("heading", { name: "Current review" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resume review" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Previous reviews" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Previous reviews" })).toHaveTextContent("28 Nov 2026");
  });
});
