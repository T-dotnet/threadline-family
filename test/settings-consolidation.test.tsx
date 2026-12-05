import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { SettingsPage } from "../src/app/SettingsPage";
import { FamilyPatientContext } from "../src/app/FamilyWorkspaceShell";
import { homeLocation, locationHref, readLocation, settingsSections, useAppNavigation } from "../src/app/app-navigation";

const hook: any = { updateOwnProfile: vi.fn(), setNotificationPreferences: vi.fn() };
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

function RoutedSettings() {
  const { location, navigate } = useAppNavigation();
  return <SettingsPage patientId={location.settingsPatientId} section={location.settingsSection ?? "account"} policyKey={location.policyKey} initialEvidenceKey={location.explanationKey} onSectionChange={(settingsSection, policyKey, settingsPatientId) => navigate({ ...homeLocation, page: "settings", settingsSection, policyKey, ...(settingsPatientId ? { settingsPatientId } : {}) })} />;
}

beforeEach(() => {
  window.history.replaceState(null, "", "/#/settings");
  hook.state = structuredClone(initialDemoState);
  hook.user = { ...initialDemoState.users[0], role: "clinician" };
  hook.store = { accessiblePatients: vi.fn((state) => state.patients) };
  hook.requestClinicianConnection = vi.fn().mockResolvedValue(undefined);
  hook.refresh = vi.fn().mockResolvedValue(undefined);
  hook.updateOwnProfile.mockReset();
  hook.setNotificationPreferences.mockReset();
});

describe("Settings information architecture", () => {
  it("shows one task at a time with grouped navigation and a matching active destination", () => {
    render(<RoutedSettings />);
    expect(screen.getByRole("heading", { level: 1, name: "Profile" })).toBeVisible();
    expect(screen.getByRole("navigation", { name: "Account settings" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Help and resources" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("heading", { name: "Delivery contacts" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Sessions and access" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Notifications" }));
    expect(window.location.hash).toBe("#/settings/notifications");
    expect(screen.getByRole("heading", { level: 1, name: "Notifications" })).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Reminder preferences" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Delivery contacts" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Personal details" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Notifications" })).toHaveAttribute("aria-current", "page");
  });

  it("keeps client permissions in the client record and retains the menu on reference pages", async () => {
    render(<RoutedSettings />);
    fireEvent.click(screen.getByRole("link", { name: "Privacy and security" }));
    expect(screen.getByRole("link", { name: "Open clients" })).toHaveAttribute("href", "#/clients");
    expect(screen.queryByText("Connect another product")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Evidence Library" }));
    expect(window.location.hash).toBe("#/settings/evidence");
    expect(screen.getByRole("tab", { name: "Contextual guides" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("navigation", { name: "Account settings" })).toBeVisible();
    act(() => window.history.back());
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Privacy and security" })).toBeVisible());
    expect(window.location.hash).toBe("#/settings/security");
    fireEvent.click(screen.getByRole("link", { name: "Legal and policies" }));
    expect(screen.getAllByRole("heading", { name: "Legal and policies" })).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: "Legal and privacy" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Privacy policy" }));
    expect(window.location.hash).toBe("#/settings/legal/privacy_notice");
    expect(screen.getAllByRole("heading", { name: "Threadline Monitor privacy policy" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Legal and policies" })).toHaveAttribute("aria-current", "page");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Back to legal and policies" }));
    expect(window.location.hash).toBe("#/settings/legal");
    expect(screen.getByRole("button", { name: "Privacy policy" })).toBeVisible();
    act(() => window.history.back());
    await waitFor(() => expect(screen.getByRole("heading", { name: "Threadline Monitor privacy policy" })).toBeVisible());
  });

  it("preserves unfinished profile, notification and support inputs when switching destinations", () => {
    render(<RoutedSettings />);
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Synthetic reviewer" } });
    fireEvent.click(screen.getByRole("link", { name: "Notifications" }));
    fireEvent.change(screen.getByLabelText("Time zone"), { target: { value: "Australia/Adelaide" } });
    fireEvent.click(screen.getByRole("link", { name: "Help and support" }));
    fireEvent.change(screen.getByLabelText("Brief subject"), { target: { value: "Synthetic support draft" } });
    fireEvent.click(screen.getByRole("link", { name: "Profile" }));
    expect(screen.getByLabelText("Full name")).toHaveValue("Synthetic reviewer");
    fireEvent.click(screen.getByRole("link", { name: "Notifications" }));
    expect(screen.getByLabelText("Time zone")).toHaveValue("Australia/Adelaide");
    fireEvent.click(screen.getByRole("link", { name: "Help and support" }));
    expect(screen.getByLabelText("Brief subject")).toHaveValue("Synthetic support draft");
    expect(hook.updateOwnProfile).not.toHaveBeenCalled();
    expect(hook.setNotificationPreferences).not.toHaveBeenCalled();
  });

  it("saves reminder preferences from their destination and clears old feedback on navigation", async () => {
    render(<RoutedSettings />);
    fireEvent.change(screen.getByLabelText("Settings section"), { target: { value: "notifications" } });
    fireEvent.change(screen.getByLabelText("Time zone"), { target: { value: "Australia/Adelaide" } });
    fireEvent.click(screen.getByRole("button", { name: "Save notification preferences" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Notification preferences saved.");
    expect(hook.setNotificationPreferences).toHaveBeenCalledWith(expect.objectContaining({ timezone: "Australia/Adelaide" }));
    fireEvent.click(screen.getByRole("link", { name: "Profile" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("retains profile input and uses error feedback when a save fails", async () => {
    hook.updateOwnProfile.mockRejectedValueOnce(new Error("Synthetic save failure"));
    render(<SettingsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Synthetic reviewer" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Synthetic save failure");
    expect(screen.getByLabelText("Full name")).toHaveValue("Synthetic reviewer");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("offers connected products and care access to families without practice controls", () => {
    hook.user = { ...initialDemoState.users.find((user) => user.role === "family") };
    render(<SettingsPage />);
    const menu = screen.getByRole("navigation", { name: "Account settings" });
    expect(within(menu).queryByRole("link", { name: "Practice" })).not.toBeInTheDocument();
    fireEvent.click(within(menu).getByRole("link", { name: "Connected products" }));
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Connected products" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create practice" })).not.toBeInTheDocument();
    fireEvent.click(within(menu).getByRole("link", { name: "Care team and access" }));
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Care team" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Profile and authority" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Care mode" })).toBeVisible();
  });

  it("keeps care access controls scoped to the selected accessible child", async () => {
    hook.user = { ...initialDemoState.users.find((user) => user.role === "family") };
    const second = { ...hook.state.patients[0], id: "second-child", givenName: "Alex", mode: "family_independent", label: "Alex's selected record" };
    hook.state.patients.push(second);
    hook.state.relationships = [
      { id: "first-care", patientId: "patient-priya", status: "active", role: "clinician", displayName: "First child's clinician" },
      { id: "second-care", patientId: second.id, status: "active", role: "guardian", displayName: "Alex's guardian" },
    ];
    render(<SettingsPage patientId={second.id} section="permissions" />);
    expect(screen.getByText("Alex's guardian")).toBeVisible();
    expect(screen.getByText("Alex's selected record")).toBeVisible();
    expect(screen.queryByText("First child's clinician")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Connected products" })).toHaveAttribute("href", "#/settings/connections?child=second-child");
    fireEvent.change(screen.getByLabelText("Clinician email"), { target: { value: "clinician@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Request connection" }));
    await waitFor(() => expect(hook.requestClinicianConnection).toHaveBeenCalledWith(second.id, "clinician@example.test", { measurements: true, sleep: true, goals: true, documents: false }));
  });

  it("uses the remembered child for products and resets a connection draft when the child changes", () => {
    hook.user = { ...initialDemoState.users.find((user) => user.role === "family") };
    const second = { ...hook.state.patients[0], id: "second-child", givenName: "Alex" };
    hook.state.patients.push(second);
    const view = render(<FamilyPatientContext.Provider value={second.id}><SettingsPage section="connections" /></FamilyPatientContext.Provider>);
    fireEvent.click(screen.getByRole("button", { name: "Connect first product" }));
    expect(screen.getByRole("combobox", { name: "Child" })).toHaveValue(second.id);
    expect(screen.getByRole("combobox", { name: "Child" })).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "Single-use invitation code" }), { target: { value: "a".repeat(43) } });
    view.rerender(<FamilyPatientContext.Provider value="patient-priya"><SettingsPage section="connections" /></FamilyPatientContext.Provider>);
    fireEvent.click(screen.getByRole("button", { name: "Connect first product" }));
    expect(screen.getByRole("combobox", { name: "Child" })).toHaveValue("patient-priya");
    expect(screen.getByRole("textbox", { name: "Single-use invitation code" })).toHaveValue("");
  });

  it("preserves the remembered child when moving through Settings", () => {
    hook.user = { ...initialDemoState.users.find((user) => user.role === "family") };
    const second = { ...hook.state.patients[0], id: "second-child", givenName: "Alex" };
    hook.state.patients.push(second);
    render(<FamilyPatientContext.Provider value={second.id}><RoutedSettings /></FamilyPatientContext.Provider>);
    fireEvent.click(screen.getByRole("link", { name: "Care team and access" }));
    expect(window.location.hash).toBe("#/settings/permissions?child=second-child");
    fireEvent.click(screen.getByRole("link", { name: "Notifications" }));
    expect(window.location.hash).toBe("#/settings/notifications?child=second-child");
  });

  it("falls back to an accessible child and shows an empty state when none are available", () => {
    hook.user = { ...initialDemoState.users.find((user) => user.role === "family") };
    const view = render(<SettingsPage patientId="inaccessible-child" section="connections" />);
    fireEvent.click(screen.getByRole("button", { name: "Connect first product" }));
    expect(screen.getByRole("combobox", { name: "Child" })).toHaveValue("patient-priya");
    hook.store.accessiblePatients.mockReturnValue([]);
    view.rerender(<SettingsPage patientId="patient-priya" section="permissions" />);
    expect(screen.getByRole("heading", { name: "No family record is connected" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Export structured record" })).not.toBeInTheDocument();
    view.rerender(<SettingsPage patientId="patient-priya" section="connections" />);
    expect(screen.getByRole("heading", { name: "No family record is connected" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Connect first product" })).not.toBeInTheDocument();
  });

  it("keeps family care access out of clinician Settings", () => {
    render(<SettingsPage section="permissions" />);
    expect(screen.getByRole("heading", { level: 1, name: "Profile" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Care team and access" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Care mode" })).not.toBeInTheDocument();
  });

  it("opens notification deep links and restores destinations with browser Back and Forward", async () => {
    window.history.replaceState(null, "", "/#/settings/notifications");
    render(<RoutedSettings />);
    expect(screen.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: "Practice" }));
    expect(screen.getByRole("heading", { name: "Practice membership" })).toBeVisible();
    act(() => window.history.back());
    await waitFor(() => expect(screen.getByRole("link", { name: "Notifications" })).toHaveAttribute("aria-current", "page"));
    act(() => window.history.forward());
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Practice" })).toBeVisible());
  });

  it("round-trips every section URL and retains legacy reference links", () => {
    for (const settingsSection of settingsSections) {
      const location = { ...homeLocation, page: "settings" as const, settingsSection };
      expect(readLocation(locationHref(location))).toEqual(location);
    }
    expect(readLocation("#/settings?explanation=storybook-layout")).toMatchObject({ settingsSection: "evidence", explanationKey: "storybook-layout" });
    expect(readLocation("#/settings/legal/privacy_notice")).toMatchObject({ settingsSection: "legal", policyKey: "privacy_notice" });
    expect(readLocation("#/settings/unknown")).toMatchObject({ settingsSection: "account" });
  });
});
