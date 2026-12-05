import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";

const actions = {
  updateOwnProfile: vi.fn().mockResolvedValue(undefined),
  submitClinicianAccessRequest: vi.fn().mockResolvedValue(undefined),
  resendEmailVerification: vi.fn().mockResolvedValue("Verification instructions requested."),
  requestAccountClosure: vi.fn().mockResolvedValue(undefined),
  cancelAccountClosureRequest: vi.fn().mockResolvedValue(undefined),
  createPractice: vi.fn().mockResolvedValue(undefined),
  setNotificationPreferences: vi.fn().mockResolvedValue(undefined),
  addPatient: vi.fn().mockResolvedValue(undefined),
  acceptPatientInvitation: vi.fn().mockResolvedValue(undefined),
  recordConsentEvent: vi.fn().mockResolvedValue("consent-test"),
  completePasswordRecovery: vi.fn().mockResolvedValue(undefined),
  exportPatientRecord: vi.fn().mockResolvedValue({ schema: "threadline.monitor.patient-export.v1", syntheticOnly: true }),
  signOut: vi.fn().mockResolvedValue(undefined),
};

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
import { AccountStatus } from "../src/app/AccountStatus";
import { FamilyHome } from "../src/app/FamilyHome";
import { PasswordRecovery } from "../src/app/PasswordRecovery";
import { PatientWorkspace } from "../src/app/PatientWorkspace";
import { SettingsPage } from "../src/app/SettingsPage";

describe("Phase 7.1 account lifecycle UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hook = {
      ...actions,
      user: { id: "clinician-new", displayName: "Dr New Clinician", role: "clinician", status: "pending", subtitle: "Awaiting review", email: "new@example.test", emailVerified: false },
      state: { ...initialDemoState, currentUserId: "clinician-new", patients: [], relationships: [], patientInvitations: [], accountClosureRequests: [], practices: [], notificationPreferences: [], auditEvents: [] },
      store: { accessiblePatients: (state: any) => state.patients, patientForUser: (state: any, patientId: string) => state.patients.find((patient: any) => patient.id === patientId) },
    };
  });

  it("collects missing clinician details and submits the access request", async () => {
    render(<AccountStatus />);
    expect(screen.getByText("Verification required")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Complete professional information" }));
    fireEvent.change(screen.getByLabelText("Professional title"), { target: { value: "Paediatrician" } });
    fireEvent.change(screen.getByLabelText("Registration authority"), { target: { value: "Synthetic authority" } });
    fireEvent.change(screen.getByLabelText("Registration number"), { target: { value: "SYN-100" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and submit request" }));
    await waitFor(() => expect(actions.updateOwnProfile).toHaveBeenCalled());
    expect(actions.submitClinicianAccessRequest).toHaveBeenCalled();
  });

  it("supports profile changes and a reviewable closure request", async () => {
    hook.user = { ...hook.user, role: "family", status: "active", emailVerified: true };
    render(<SettingsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Synthetic Guardian" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(actions.updateOwnProfile).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("link", { name: "Privacy and security" }));
    fireEvent.click(screen.getByText("Request account closure", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: "Synthetic lifecycle test" } });
    fireEvent.click(screen.getByRole("button", { name: "Request account closure" }));
    await waitFor(() => expect(actions.requestAccountClosure).toHaveBeenCalledWith("Synthetic lifecycle test"));
  });

  it("allows a family to create an independent synthetic child record", async () => {
    hook.user = { id: "family-new", displayName: "Synthetic Guardian", role: "family", status: "active" };
    render(<FamilyHome onOpenPatient={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Child first name"), { target: { value: "Aria" } });
    fireEvent.change(screen.getByLabelText("Age"), { target: { value: "8" } });
    fireEvent.click(screen.getByLabelText(/guardian or otherwise have appropriate authority/));
    fireEvent.click(screen.getByRole("button", { name: /Create synthetic record/ }));
    await waitFor(() => expect(actions.addPatient).toHaveBeenCalledWith({ givenName: "Aria", age: 8, mode: "family_independent", authorityBasis: expect.stringContaining("lawful authority") }));
  });

  it("derives family care connection and review arrangements from active records", () => {
    hook.user = { id: "family-anika", displayName: "Synthetic Guardian", role: "family", status: "active" };
    hook.state = {
      ...initialDemoState,
      patients: [{ ...initialDemoState.patients[0], id: "patient-anika", givenName: "Anika", mode: "family_independent", nextReviewDate: null }],
      relationships: [
        { id: "guardian-anika", patientId: "patient-anika", userId: "family-anika", displayName: "Synthetic Guardian", role: "guardian", status: "active", createdAt: "2026-11-01" },
        { id: "clinician-anika", patientId: "patient-anika", userId: "clinician-anika", displayName: "Synthetic Clinician", role: "lead_clinician", status: "active", createdAt: "2026-11-02" },
      ],
      reviewInstances: [{ ...initialDemoState.reviewInstances[0], id: "review-anika", patientId: "patient-anika", status: "planned", scheduledOn: "2026-12-12" }],
    };
    render(<FamilyHome onOpenPatient={vi.fn()} />);
    expect(screen.getByText("Care team connected")).toBeInTheDocument();
    expect(screen.getByText(/next clinical review is scheduled for 12 Dec 2026/)).toBeInTheDocument();
    expect(screen.queryByText(/No care team is connected/)).not.toBeInTheDocument();
  });

  it("completes password recovery without leaving recovery state in the UI", async () => {
    render(<PasswordRecovery />);
    const inputs = screen.getAllByLabelText(/password/i);
    fireEvent.change(inputs[0], { target: { value: "Synthetic-Password-42" } });
    fireEvent.change(inputs[1], { target: { value: "Synthetic-Password-42" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    await waitFor(() => expect(actions.completePasswordRecovery).toHaveBeenCalledWith("Synthetic-Password-42"));
    expect(await screen.findByText(/Password updated/)).toBeInTheDocument();
  });

  it("creates an audited structured patient export from the profile", async () => {
    const createObjectURL = vi.fn().mockReturnValue("blob:synthetic-export");
    const revokeObjectURL = vi.fn();
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    hook.user = initialDemoState.users.find((user) => user.role === "clinician");
    hook.state = initialDemoState;
    render(<PatientWorkspace patientId="patient-priya" onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Reports and export" }));
    fireEvent.click(screen.getByRole("button", { name: /Export structured record/ }));
    await waitFor(() => expect(actions.exportPatientRecord).toHaveBeenCalledWith("patient-priya"));
    expect(await screen.findByText(/record exported and recorded/)).toBeInTheDocument();
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:synthetic-export");
    anchorClick.mockRestore();
  });

  it("keeps a long measurement history behind progressive disclosure", () => {
    const request = initialDemoState.measurementRequests[0];
    hook.user = initialDemoState.users.find((user) => user.role === "clinician");
    hook.state = {
      ...initialDemoState,
      reviewReports: [],
      measurementRequests: Array.from({ length: 7 }, (_, index) => ({ ...request, id: `request-${index}` })),
    };
    render(<PatientWorkspace patientId="patient-priya" onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Evidence" }));
    const requests = within(screen.getByRole("region", { name: "Questionnaire requests" }));
    expect(requests.getAllByText(request.displayName)).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Show all 7 requests" }));
    expect(requests.getAllByText(request.displayName)).toHaveLength(7);
    expect(screen.getByRole("button", { name: "Show fewer requests" })).toBeInTheDocument();
  });
});
