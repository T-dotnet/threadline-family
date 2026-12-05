import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";

let currentUser: any = { ...initialDemoState.users[0], status: "approved" };
const hook: any = {
  state: { ...initialDemoState, currentUserId: currentUser.id, practices: [], pendingClinicians: [] },
  store: {
    accessiblePatients: (state: typeof initialDemoState) => state.patients,
    patientForUser: (state: typeof initialDemoState, id: string) => state.patients.find((patient) => patient.id === id)!,
  },
  get user() { return currentUser; },
  loading: false, error: null, recoveringPassword: false,
  signIn: vi.fn(), register: vi.fn(), requestPasswordReset: vi.fn().mockResolvedValue("Recovery requested"), resendEmailVerification: vi.fn(), completePasswordRecovery: vi.fn(), signOut: vi.fn(), refresh: vi.fn(), addPatient: vi.fn(),
  addCareMember: vi.fn(), completeAction: vi.fn(), importEvidencePackage: vi.fn(), importMeasurement: vi.fn(),
  createPractice: vi.fn(), setClinicianStatus: vi.fn(), createPatientInvitation: vi.fn(), acceptPatientInvitation: vi.fn(), cancelPatientInvitation: vi.fn(), revokePatientRelationship: vi.fn(), updateOwnProfile: vi.fn(), submitClinicianAccessRequest: vi.fn(), requestAccountClosure: vi.fn(), cancelAccountClosureRequest: vi.fn(), resolveAccountClosureRequest: vi.fn(),
  inviteOrganisationMember: vi.fn(), respondToOrganisationInvitation: vi.fn(), setOrganisationMembership: vi.fn(), withdrawOrganisationMembership: vi.fn(), updateOrganisationConfiguration: vi.fn(), offboardOrganisation: vi.fn(), revokeAppSession: vi.fn(), recordOperationalEvent: vi.fn(), createSupportRequest: vi.fn(), updateSupportRequest: vi.fn(), requestDataCorrection: vi.fn(), setPlatformEntitlement: vi.fn(),
  setInstrumentAvailability: vi.fn(), recordLicenseReview: vi.fn(),
};

// This Phase 1 fixture exercises the retained legacy flow, independently of local preview flags.
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: false } }));
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
import App from "../src/App";

describe("Phase 1 application", () => {
  beforeEach(() => { window.history.replaceState(null, "", "/"); currentUser = { ...initialDemoState.users[0], status: "approved" }; });
  it("uses the approved Threadline brand on sign in", async () => {
    currentUser = null;
    render(<App />);
    const logo = await screen.findByRole("img", { name: "Threadline" });
    expect(logo).toHaveAttribute("src", "/logo/threadline-logo.svg");
    expect(screen.queryByText("Application authentication")).not.toBeInTheDocument();
    expect(screen.getByText("Measurement-based care")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(document.title).toBe("Threadline · Sign in");
  });
  it("offers production-style registration and privacy-preserving password recovery", async () => {
    currentUser = null;
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Create an account" }));
    expect(screen.getByRole("heading", { name: "Create an account" })).toBeInTheDocument();
    expect(screen.getByLabelText("Professional title")).toBeRequired();
    fireEvent.click(screen.getByRole("button", { name: "Family" }));
    expect(screen.getByText(/monitor independently/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Back to sign in/ }));
    fireEvent.click(screen.getByRole("button", { name: /Forgot password/ }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "synthetic@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send recovery instructions" }));
    expect(await screen.findByText("Recovery requested")).toBeInTheDocument();
    expect(hook.requestPasswordReset).toHaveBeenCalledWith("synthetic@example.test");
  });
  it("shows the action-oriented clinician home", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { name: "What needs your attention" })).toBeInTheDocument();
    const logo = screen.getByRole("img", { name: "Threadline" });
    expect(logo).toHaveAttribute("src", "/logo/threadline-logo.svg");
    expect(logo.closest("header")).toBe(screen.getByRole("banner"));
    expect(screen.getByRole("navigation", { name: "Main navigation" }).closest("header")).toBe(screen.getByRole("banner"));
    expect(screen.getByRole("banner")).not.toHaveTextContent("Synthetic data only");
    expect(screen.queryByText("MONITOR")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Children needing attention" })).toBeInTheDocument();
    expect(screen.getAllByText("Prepare Priya's next review").length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("link", { name: "Clients" })[0]);
    expect(await screen.findByRole("heading", { name: "Clients" })).toBeInTheDocument();
  });
  it("shows the family shell without clinician navigation", async () => {
    currentUser = { ...initialDemoState.users[1], status: "active" };
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Priya's story" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Start questionnaire/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Start questionnaire/ }));
    expect(await screen.findByRole("heading", { name: "Measurements" }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Clients" })).not.toBeInTheDocument();
  });
  it("resets patient navigation when the authenticated identity changes", async () => {
    const view = render(<App />);
    fireEvent.click(screen.getAllByRole("link", { name: "Clients" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: /Priya/ }));
    expect(await screen.findByRole("heading", { name: "Priya" })).toBeInTheDocument();
    expect(document.title).toBe("Threadline · Overview");

    currentUser = { ...initialDemoState.users[1], status: "active" };
    view.rerender(<App />);

    expect(await screen.findByRole("heading", { name: "Priya's story" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Clients" })).not.toBeInTheDocument();
  });
  it("keeps the governed Instrument Library inside administration", async () => {
    currentUser = { id: "admin", displayName: "Monitor Administrator", role: "admin", status: "active", subtitle: "Synthetic administrator" };
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: /Instrument Library/ }, { timeout: 5000 }));
    expect(await screen.findByRole("heading", { name: "Instrument Library" }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/Questionnaire content remains versioned in code/)).toBeInTheDocument();
    expect(document.title).toBe("Monitor · Instrument Library");
  });
  it("keeps platform operations inside existing administration navigation", async () => {
    currentUser = { id: "admin", displayName: "Monitor Administrator", role: "admin", status: "active", subtitle: "Synthetic administrator" };
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: /Operations/ }, { timeout: 5000 }));
    expect(await screen.findByRole("heading", { name: "Platform operations" })).toBeInTheDocument();
    expect(screen.getByText(/without exposing patient-specific clinical information/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Operations/ })).toHaveAttribute("aria-current", "page");
  });
});
