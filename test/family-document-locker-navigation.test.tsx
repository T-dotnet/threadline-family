import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { initialDemoState } from "../src/data/fixtures";
import { locationHref, readLocation } from "../src/app/app-navigation";
import { familyLocation } from "../src/app/family-navigation";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));
vi.mock("../src/app/FamilyDocumentLocker", () => ({
  FamilyDocumentLocker: ({ patientId }: { patientId: string }) => <><h1>Document Locker</h1><p>Documents for {patientId}</p></>,
}));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  const first = state.patients[0];
  state.patients = [first, { ...first, id: "second-child", givenName: "Alex" }];
  hook = { state, user: { ...state.users.find((item) => item.role === "family"), status: "active" }, loading: false,
    store: { accessiblePatients: () => state.patients, patientForUser: (_: unknown, id: string) => state.patients.find((item) => item.id === id) } };
  window.history.replaceState(null, "", "/#/settings/permissions?child=second-child");
});

describe("Family Document Locker navigation", () => {
  it("opens the selected child's locker from the lock shortcut in Settings and keeps child switching in the locker", async () => {
    await act(async () => { render(<App />); });
    const shortcut = await screen.findByRole("link", { name: "Open Document Locker" });
    expect(shortcut).toHaveAttribute("href", "#/family/second-child/documents");
    fireEvent.click(shortcut);
    expect(await screen.findByRole("heading", { name: "Document Locker", level: 1 })).toBeVisible();
    expect(screen.getByText("Documents for second-child")).toBeVisible();
    expect(window.location.hash).toBe("#/family/second-child/documents");
    expect(shortcut).toHaveAttribute("aria-current", "page");
    await waitFor(() => expect(document.title).toBe("Threadline · Document Locker"));
    fireEvent.change(screen.getByRole("combobox", { name: "Switch child profile" }), { target: { value: hook.state.patients[0].id } });
    expect(window.location.hash).toBe(`#/family/${hook.state.patients[0].id}/documents`);
    expect(await screen.findByText(`Documents for ${hook.state.patients[0].id}`)).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    fireEvent.click((await screen.findByRole("navigation", { name: "Account settings" })).querySelector<HTMLAnchorElement>('a[href*="permissions"]')!);
    expect(await screen.findByRole("heading", { name: "Care team and access", level: 1 })).toBeVisible();
    expect(window.location.hash).toBe(`#/settings/permissions?child=${hook.state.patients[0].id}`);
  });

  it("round-trips a locker deep link with an encoded child identity", () => {
    const location = familyLocation("child / 1", "documents");
    expect(locationHref(location)).toBe("#/family/child%20%2F%201/documents");
    expect(readLocation(locationHref(location))).toEqual(location);
  });
});
