import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { FamilyWorkspaceShell } from "../src/app/FamilyWorkspaceShell";
import { homeLocation } from "../src/app/app-navigation";
import { familyLocation } from "../src/app/family-navigation";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  hook = { state, user: state.users.find((user) => user.role === "family"), store: { accessiblePatients: () => state.patients }, signOut: vi.fn() };
});

afterEach(() => vi.unstubAllGlobals());

it("releases the mobile drawer's focus lock when the viewport becomes desktop", () => {
  let change: ((event: MediaQueryListEvent) => void) | undefined;
  const remove = vi.fn();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: (_: string, listener: typeof change) => { change = listener; }, removeEventListener: remove })));
  const view = render(<FamilyWorkspaceShell location={homeLocation} onLocationChange={vi.fn()}><main data-testid="family-content">Your family workspace</main></FamilyWorkspaceShell>);
  fireEvent.click(screen.getByRole("button", { name: "More family pages" }));
  expect(screen.getByRole("dialog", { name: "Family workspace" })).toBeInTheDocument();
  expect(screen.getByTestId("family-content").closest("[inert]")).not.toBeNull();
  act(() => change?.({ matches: true } as MediaQueryListEvent));
  expect(screen.queryByRole("dialog", { name: "Family workspace" })).not.toBeInTheDocument();
  expect(screen.getByTestId("family-content").closest("[inert]")).toBeNull();
  expect(screen.getByRole("button", { name: "More family pages" })).toHaveAttribute("aria-expanded", "false");
  view.unmount();
  expect(remove).toHaveBeenCalledWith("change", expect.any(Function));
});

it("keeps the selected child in Settings and safely falls back when access changes", () => {
  const second = { ...hook.state.patients[0], id: "second-child", givenName: "Alex" };
  hook.state.patients.push(second);
  const change = vi.fn();
  const view = render(<FamilyWorkspaceShell location={familyLocation(second.id, "understanding")} onLocationChange={change}><main>Family content</main></FamilyWorkspaceShell>);
  view.rerender(<FamilyWorkspaceShell location={{ ...homeLocation, page: "settings" }} onLocationChange={change}><main>Settings content</main></FamilyWorkspaceShell>);
  expect(screen.getByRole("combobox", { name: "Switch child profile" })).toHaveValue(second.id);
  const note = screen.getByRole("button", { name: "Add to the picture" });
  expect(note).toBeEnabled();
  fireEvent.click(note);
  expect(screen.getByRole("dialog", { name: "Add to the picture" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Add to Alex's Thread" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  hook.state.patients.splice(1);
  view.rerender(<FamilyWorkspaceShell location={{ ...homeLocation, page: "settings" }} onLocationChange={change}><main>Settings content</main></FamilyWorkspaceShell>);
  expect(screen.getByRole("combobox", { name: "Switch child profile" })).toHaveValue(hook.state.patients[0].id);
  fireEvent.click(screen.getByRole("button", { name: "Add to the picture" }));
  expect(screen.getByRole("button", { name: `Add to ${hook.state.patients[0].givenName}'s Thread` })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
});


it("uses the reference navigation labels while keeping the existing family destinations", () => {
  render(<FamilyWorkspaceShell location={familyLocation("patient-priya", "home")} onLocationChange={vi.fn()}><main>Family home</main></FamilyWorkspaceShell>);
  const navigation = within(screen.getByRole("navigation", { name: "Family views" }));
  expect(navigation.getByRole("link", { name: "Home" })).toHaveAttribute("href", "#/family/patient-priya/overview");
  expect(navigation.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  expect(navigation.getByRole("link", { name: "Assessment" })).toHaveAttribute("href", "#/family/patient-priya/evidence");
  expect(navigation.getByRole("link", { name: /Care team/ })).toHaveAttribute("href", "#/family/patient-priya/sharing/messages");
  expect(screen.getByRole("link", { name: "Open Document Locker" })).toHaveAttribute("href", "#/family/patient-priya/documents");
});
