import { render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import App from "../src/App";
import { initialDemoState } from "../src/data/fixtures";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  hook = { state, user: { ...state.users.find((item) => item.role === "family"), status: "active" }, loading: false,
    store: { accessiblePatients: () => state.patients.filter((item) => item.id === "patient-priya"), patientForUser: (_: unknown, id: string) => state.patients.find((item) => item.id === id) },
    recordObservation: vi.fn().mockResolvedValue(undefined), recordStrength: vi.fn().mockResolvedValue(undefined) };
});

it("keeps legacy Story links working in Understanding and removes redundant family navigation", async () => {
  hook.state.everydayObservations.push(...Array.from({ length: 6 }, (_, index) => ({ id: `merged-note-${index}`, patientId: "patient-priya", observationDate: `2026-11-${24 + index}`, observation: `Current history record ${index + 1}`, category: "everyday", informant: "parent", sourceKind: "family_entry", sourceRecordKey: `merged-note-${index}` })));
  window.history.replaceState(null, "", "/#/family/patient-priya/story");
  render(<App />);
  expect(await screen.findByRole("heading", { name: "A clear picture of how Priya is doing.", level: 1 })).toBeVisible();
  expect(await screen.findByRole("heading", { name: "Areas affecting Priya's day." })).toBeVisible();
  expect(screen.getByRole("list", { name: "Observations, care events and support activities" })).toBeVisible();
  expect(screen.getAllByText(/^Current history record /)).toHaveLength(3);
  expect(screen.getByText("Current history record 6")).toBeVisible();
  await waitFor(() => expect(window.location.hash).toBe("#/family/patient-priya/understanding"));
  const navigation = within(screen.getByRole("navigation", { name: "Family views" }));
  expect(navigation.getByRole("link", { name: "Your story" })).toHaveAttribute("aria-current", "page");
  expect(navigation.queryByRole("link", { name: "Story" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Open family story" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add to the picture" })).toHaveAttribute("aria-haspopup", "dialog");
});

it("does not expose another child's history through a legacy Story address", async () => {
  window.history.replaceState(null, "", "/#/family/private-child/story");
  hook.state.patients.push({ ...hook.state.patients[0], id: "private-child", givenName: "Private child" });
  hook.state.everydayObservations.push({ id: "private-note", patientId: "private-child", observationDate: "2026-12-04", observation: "Another family's private history", informant: "parent" });
  render(<App />);
  expect(await screen.findByRole("heading", { name: "This record is unavailable" })).toBeVisible();
  expect(screen.queryByText("Another family's private history")).not.toBeInTheDocument();
});
