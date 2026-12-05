import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { initialDemoState } from "../src/data/fixtures";
import { homeLocation, locationHref, readLocation } from "../src/app/app-navigation";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  const first = state.patients[0];
  state.patients = [first, { ...first, id: "second-child", givenName: "Alex" }];
  state.relationships = [
    { id: "first-care", patientId: first.id, userId: "doctor-one", displayName: "First child's clinician", role: "lead_clinician", status: "active" },
    { id: "second-care", patientId: "second-child", userId: "doctor-two", displayName: "Alex's clinician", role: "lead_clinician", status: "active" },
  ] as any;
  hook = { state, user: { ...state.users.find((item) => item.role === "family"), status: "active" }, loading: false,
    store: { accessiblePatients: () => state.patients, patientForUser: (_: unknown, id: string) => state.patients.find((item) => item.id === id) } };
  window.history.replaceState(null, "", "/#/family/second-child/sharing/messages");
});

async function renderApp() { await act(async () => { render(<App />); }); }

describe("Family connections and access in Settings", () => {
  it("keeps Legal and policies in Family resources with child context while hiding the Evidence Library menu", async () => {
    await renderApp();
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    const account = within(await screen.findByRole("navigation", { name: "Account settings" }));
    expect(account.queryByRole("link", { name: "Evidence Library" })).not.toBeInTheDocument();
    expect(account.queryByRole("link", { name: "Legal and policies" })).not.toBeInTheDocument();
    expect(account.queryByRole("link", { name: "Help and support" })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Help and resources" })).not.toBeInTheDocument();

    const resources = within(screen.getByRole("navigation", { name: "Family resources" }));
    expect(resources.queryByRole("link", { name: "Evidence Library" })).not.toBeInTheDocument();
    expect(resources.getByRole("link", { name: "Legal and policies" })).toHaveAttribute("href", "#/settings/legal?child=second-child");

    fireEvent.click(resources.getByRole("link", { name: "Legal and policies" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Legal and policies" })).toBeVisible();
    expect(window.location.hash).toBe("#/settings/legal?child=second-child");
    expect(resources.getByRole("link", { name: "Legal and policies" })).toHaveAttribute("aria-current", "page");
    expect(resources.queryByRole("link", { name: "Evidence Library" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Switch child profile" })).toHaveValue("second-child");
  });

  it("preserves direct Evidence Library routes and the selected child without a sidebar entry", async () => {
    window.history.replaceState(null, "", "/#/settings/evidence?child=second-child");
    await renderApp();
    expect(await screen.findByRole("heading", { level: 1, name: "Evidence Library" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Switch child profile" })).toHaveValue("second-child");
    expect(within(screen.getByRole("navigation", { name: "Family resources" })).queryByRole("link", { name: "Evidence Library" })).not.toBeInTheDocument();
  });

  it("reads policy documents in tabs while keeping the selected child and histories in place", async () => {
    window.history.replaceState(null, "", "/#/settings/legal?child=second-child");
    await renderApp();
    const tabs = within(await screen.findByRole("tablist", { name: "Policy documents" }));
    expect(tabs.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Terms of use", "Privacy policy", "Clinician notice", "Family notice", "Acceptable use",
    ]);
    expect(tabs.getByRole("tab", { name: "Terms of use" })).toHaveAttribute("aria-selected", "true");
    const initialPanel = screen.getByRole("tabpanel");
    expect(within(initialPanel).getByRole("heading", { level: 2, name: "Threadline Monitor terms of use" })).toBeVisible();
    const acceptanceHistory = screen.getByText("Policy acceptance history", { exact: true });
    const consentHistory = screen.getByText("Consent and authority history", { exact: true });
    expect(initialPanel).not.toContainElement(acceptanceHistory);
    expect(initialPanel).not.toContainElement(consentHistory);
    const policyLink = screen.getByRole("button", { name: "View policy acceptance history" });
    policyLink.focus();
    fireEvent.click(policyLink);
    const policyDialog = screen.getByRole("dialog", { name: "Policy acceptance history" });
    expect(within(policyDialog).getByText("No policy acceptances recorded", { exact: true })).toBeVisible();
    expect(within(policyDialog).queryByText("No consent events recorded", { exact: true })).not.toBeInTheDocument();
    fireEvent.click(within(policyDialog).getByRole("button", { name: /^Close$/ }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(policyLink).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "View consent and authority history" }));
    const consentDialog = screen.getByRole("dialog", { name: "Consent and authority history" });
    expect(within(consentDialog).getByText("No consent events recorded", { exact: true })).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(tabs.getByRole("tab", { name: "Privacy policy" }));
    expect(window.location.hash).toBe("#/settings/legal/privacy_notice?child=second-child");
    expect(tabs.getByRole("tab", { name: "Privacy policy" })).toHaveAttribute("aria-selected", "true");
    const privacyPanel = screen.getByRole("tabpanel");
    expect(privacyPanel).toHaveAttribute("aria-labelledby", tabs.getByRole("tab", { name: "Privacy policy" }).id);
    expect(within(privacyPanel).getByRole("heading", { level: 2, name: "Threadline Monitor privacy policy" })).toBeVisible();
    expect(within(privacyPanel).queryByRole("heading", { name: "Threadline Monitor terms of use" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1, name: "Legal and policies" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Back to legal and policies" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Switch child profile" })).toHaveValue("second-child");
    expect(screen.queryByText("No policy acceptances recorded", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText("No consent events recorded", { exact: true })).not.toBeInTheDocument();
  });

  it("supports keyboard policy selection and restores deep-linked policies with browser history", async () => {
    window.history.replaceState(null, "", "/#/settings/legal/privacy_notice?child=second-child");
    await renderApp();
    const tabs = within(await screen.findByRole("tablist", { name: "Policy documents" }));
    const privacy = tabs.getByRole("tab", { name: "Privacy policy" });
    expect(privacy).toHaveAttribute("aria-selected", "true");
    expect(within(screen.getByRole("tabpanel")).getByRole("heading", { name: "Threadline Monitor privacy policy" })).toBeVisible();

    fireEvent.keyDown(privacy, { key: "ArrowRight" });
    const clinician = tabs.getByRole("tab", { name: "Clinician notice" });
    expect(clinician).toHaveFocus();
    expect(clinician).toHaveAttribute("aria-selected", "true");
    expect(window.location.hash).toBe("#/settings/legal/clinician_collection_notice?child=second-child");
    fireEvent.keyDown(clinician, { key: "End" });
    const acceptable = tabs.getByRole("tab", { name: "Acceptable use" });
    expect(acceptable).toHaveFocus();
    expect(acceptable).toHaveAttribute("aria-selected", "true");
    expect(within(screen.getByRole("tabpanel")).getByRole("heading", { name: "Acceptable use policy" })).toBeVisible();
    fireEvent.keyDown(acceptable, { key: "Home" });
    expect(tabs.getByRole("tab", { name: "Terms of use" })).toHaveFocus();
    expect(tabs.getByRole("tab", { name: "Terms of use" })).toHaveAttribute("aria-selected", "true");
    expect(window.location.hash).toBe("#/settings/legal/terms_of_use?child=second-child");

    act(() => window.history.back());
    await waitFor(() => expect(tabs.getByRole("tab", { name: "Acceptable use" })).toHaveAttribute("aria-selected", "true"));
    expect(within(screen.getByRole("tabpanel")).getByRole("heading", { name: "Acceptable use policy" })).toBeVisible();
    act(() => window.history.forward());
    await waitFor(() => expect(tabs.getByRole("tab", { name: "Terms of use" })).toHaveAttribute("aria-selected", "true"));
    expect(within(screen.getByRole("tabpanel")).getByRole("heading", { name: "Threadline Monitor terms of use" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Switch child profile" })).toHaveValue("second-child");
  });

  it("opens Care team messages directly and opens access through Settings", async () => {
    await renderApp();
    expect(await screen.findByRole("heading", { name: "Messages" })).toBeVisible();
    expect(screen.queryByRole("navigation", { name: "Sharing sections" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Resources" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    const settings = within(await screen.findByRole("navigation", { name: "Account settings" }));
    expect(settings.getByRole("link", { name: "Connected products" })).toHaveAttribute("href", "#/settings/connections?child=second-child");
    fireEvent.click(settings.getByRole("link", { name: "Care team and access" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    expect(screen.getByText("Alex's clinician", { exact: true })).toBeVisible();
    expect(screen.queryByText("First child's clinician", { exact: true })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Switch child profile" }), { target: { value: hook.state.patients[0].id } });
    await waitFor(() => expect(screen.getByText("First child's clinician", { exact: true })).toBeVisible());
    expect(screen.queryByText("Alex's clinician", { exact: true })).not.toBeInTheDocument();
    expect(window.location.hash).toBe(`#/settings/permissions?child=${hook.state.patients[0].id}`);
  });

  it.each([["connections", "Connected products"], ["permissions", "Care team and access"]] as const)("redirects legacy family %s links to the same child's Settings", async (section, title) => {
    window.history.replaceState(null, "", `/#/family/second-child/sharing/${section}`);
    await renderApp();
    expect(await screen.findByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await waitFor(() => expect(window.location.hash).toBe(`#/settings/${section}?child=second-child`));
    expect(screen.getByRole("combobox", { name: "Switch child profile" })).toHaveValue("second-child");
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    if (section === "connections") {
      fireEvent.click(screen.getByText("Connect a product", { exact: true }));
      expect(screen.getByRole("combobox", { name: "Child" })).toHaveValue("second-child");
      expect(screen.getByRole("combobox", { name: "Child" })).toBeDisabled();
    }
  });

  it("round-trips child context with Settings sections and reference links", () => {
    for (const settingsSection of ["account", "connections", "permissions", "evidence"] as const) {
      const location = { ...homeLocation, page: "settings" as const, settingsSection, settingsPatientId: "family child / 1", ...(settingsSection === "evidence" ? { explanationKey: "source / 2" } : {}) };
      expect(readLocation(locationHref(location))).toEqual(location);
    }
  });
});


it.each(["account", "notifications", "connections", "permissions", "security"] as const)("uses one Settings heading above the %s navigation and no tab title", async (section) => {
  window.history.replaceState(null, "", `/#/settings/${section}?child=second-child`);
  await renderApp();
  const heading = screen.getByRole("heading", { name: "Settings", level: 1 });
  const navigation = screen.getByRole("navigation", { name: "Account settings" });
  expect(heading.compareDocumentPosition(navigation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(heading.closest("[data-page-template]")).toHaveAttribute("data-page-template", "utility");
  expect(within(navigation).getAllByRole("link").find(link => link.getAttribute("aria-current") === "page")).toBeTruthy();
});

it("uses the same page template for Legal and policies", async () => {
  window.history.replaceState(null, "", "/#/settings/legal?child=second-child");
  await renderApp();
  const heading=screen.getByRole("heading", { name: "Legal and policies", level: 1 });
  expect(heading.closest("[data-page-template]")).toHaveAttribute("data-page-template", "utility");
  expect(heading.compareDocumentPosition(screen.getByRole("tablist", { name: "Policy documents" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
