import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { initialDemoState } from "../src/data/fixtures";
import { locationHref, readLocation } from "../src/app/app-navigation";
import { familyLocation } from "../src/app/family-navigation";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  const first = state.patients[0];
  state.patients = [first, { ...first, id: "second-child", givenName: "Alex" }];
  const resource = { version: 1, description: "Synthetic shared information", audience: ["family"], authoritativeSource: "Synthetic source", authoritativeUrl: "https://example.test/resource", applicability: "General information", sharingPermission: "link_only" as const, evidenceReferenceIds: [], reviewStatus: "reviewed" as const, reviewDueOn: null, provisional: true, isActive: true };
  state.clinicalResources = [
    { ...resource, id: "first-resource", key: "first-resource", title: "First child's shared resource" },
    { ...resource, id: "second-resource", key: "second-resource", title: "Alex's shared resource" },
  ];
  const share = { sharedBy: "clinician-maya", note: "", status: "shared" as const, sharedAt: "2026-12-04T00:00:00Z", withdrawnAt: null, completedAt: null, completedBy: null };
  state.resourceShares = [
    { ...share, id: "first-share", patientId: first.id, resourceId: "first-resource" },
    { ...share, id: "second-share", patientId: "second-child", resourceId: "second-resource" },
  ];
  hook = { state, user: { ...state.users.find((item) => item.role === "family"), status: "active" }, loading: false,
    store: { accessiblePatients: () => state.patients, patientForUser: (_: unknown, id: string) => state.patients.find((item) => item.id === id) },
    completeClinicalResourceShare: vi.fn().mockResolvedValue(undefined) };
  window.history.replaceState(null, "", "/#/family/second-child/sharing/messages");
});

async function renderApp() { await act(async () => { render(<App />); }); }

describe("Standalone family Resources", () => {
  it("opens the selected child's resources from the book icon outside Care team", async () => {
    await renderApp();
    const book = await screen.findByRole("link", { name: "Open family resources" });
    expect(book).toHaveAttribute("href", "#/family/second-child/resources");
    fireEvent.click(book);
    expect(await screen.findByRole("heading", { name: "Resources", level: 1 })).toBeVisible();
    expect(window.location.hash).toBe("#/family/second-child/resources");
    expect(screen.getByRole("link", { name: "Open family resources" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("combobox", { name: "Switch child profile" })).toHaveValue("second-child");
    expect(screen.getByText("Alex's shared resource", { exact: true })).toBeVisible();
    expect(screen.queryByText("First child's shared resource", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Sharing sections" })).not.toBeInTheDocument();
    const navigation = within(screen.getByRole("navigation", { name: "Family views" }));
    expect(navigation.getByRole("link", { name: /Care team/ })).not.toHaveAttribute("aria-current");
    fireEvent.click(screen.getByRole("button", { name: "Mark as reviewed" }));
    await waitFor(() => expect(hook.completeClinicalResourceShare).toHaveBeenCalledWith("second-share"));
    fireEvent.change(screen.getByRole("combobox", { name: "Switch child profile" }), { target: { value: hook.state.patients[0].id } });
    expect(window.location.hash).toBe(`#/family/${hook.state.patients[0].id}/resources`);
    expect(await screen.findByText("First child's shared resource", { exact: true })).toBeVisible();
    expect(screen.queryByText("Alex's shared resource", { exact: true })).not.toBeInTheDocument();
  });

  it("redirects the old Care team Resources link to the same child's standalone page", async () => {
    window.history.replaceState(null, "", "/#/family/second-child/sharing/resources");
    await renderApp();
    expect(await screen.findByRole("heading", { name: "Resources", level: 1 })).toBeVisible();
    await waitFor(() => expect(window.location.hash).toBe("#/family/second-child/resources"));
    expect(screen.getByText("Alex's shared resource", { exact: true })).toBeVisible();
    expect(screen.queryByRole("navigation", { name: "Sharing sections" })).not.toBeInTheDocument();
  });

  it("round-trips standalone Resources deep links with the selected child", () => {
    const location = familyLocation("family child / 1", "resources");
    expect(locationHref(location)).toBe("#/family/family%20child%20%2F%201/resources");
    expect(readLocation(locationHref(location))).toEqual(location);
  });
});
