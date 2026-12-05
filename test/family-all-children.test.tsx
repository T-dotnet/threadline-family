import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { initialDemoState } from "../src/data/fixtures";
import { canAccessPatient } from "../src/domain/access";
import type { DemoState, DemoUser, ReviewReport } from "../src/domain/model";
import { locationHref } from "../src/app/app-navigation";
import { familyLocation } from "../src/app/family-navigation";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

function report(id: string, patientId: string, changes: Partial<ReviewReport> = {}): ReviewReport {
  return { id, patientId, audience: "family", status: "approved", sharingStatus: "shared", revokedAt: null,
    title: id, sharedAt: "2026-12-04T00:00:00Z", createdAt: "2026-12-04T00:00:00Z", content: { familyNarrative: id }, ...changes } as ReviewReport;
}

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  const first = state.patients[0];
  state.patients = [first, { ...first, id: "second-child", givenName: "Alex" }, { ...first, id: "excluded-child", givenName: "Isla" }];
  const guardian = state.relationships.find((item) => item.role === "guardian")!;
  state.relationships.push({ ...guardian, id: "second-guardian", patientId: "second-child" },
    { ...guardian, id: "revoked-guardian", patientId: "excluded-child", status: "revoked" });
  state.reviewReports = [report("Priya's shared words", first.id), report("Alex's shared words", "second-child"),
    report("Unshared draft words", first.id, { status: "draft" }), report("Withheld words", first.id, { sharingStatus: "withheld" }),
    report("Private clinician words", "second-child", { audience: "clinician" }), report("Excluded child's words", "excluded-child")];
  state.actions = [{ id: "alex-task", patientId: "second-child", title: "Bring the family notebook", detail: "", dueLabel: "", status: "open", audience: "family" }];
  hook = { state, user: { ...state.users.find((item) => item.role === "family"), status: "active" }, loading: false,
    store: {
      accessiblePatients: (current: DemoState, user: DemoUser) => current.patients.filter((patient) => canAccessPatient(current, user, patient.id)),
      patientForUser: (current: DemoState, id: string) => current.patients.find((patient) => patient.id === id && canAccessPatient(current, hook.user, id)),
    }, recordObservation: vi.fn(), recordStrength: vi.fn() };
  window.history.replaceState(null, "", "/#/family");
});

async function renderApp() {
  await act(async () => { render(<App />); });
  return screen.findByRole("heading", { level: 1, name: "All Children at a glance." }, { timeout: 10000 });
}

describe("All children family overview", () => {
  it("shows only accessible children and their deliberately shared summaries", async () => {
    expect(await renderApp()).toBeVisible();
    expect(screen.getByRole("heading", { name: "Priya's Profile" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Alex's Profile" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Isla's Profile" })).not.toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Priya's shared summary" })).toHaveTextContent("Priya's shared words");
    expect(screen.getByRole("article", { name: "Alex's shared summary" })).toHaveTextContent("Alex's shared words");
    for (const text of ["Unshared draft words", "Withheld words", "Private clinician words", "Excluded child's words"]) {
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    }
    expect(screen.queryByRole("option", { name: "Isla" })).not.toBeInTheDocument();
    expect(document.title).toBe("Threadline · All children");
  });

  it("opens the chosen child's Home and returns through the All Children selector", async () => {
    await renderApp();
    fireEvent.click(screen.getByRole("link", { name: "Open Alex's profile" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Alex's Thread" })).toBeVisible();
    expect(window.location.hash).toBe(locationHref(familyLocation("second-child", "home")));
    expect(within(screen.getByRole("navigation", { name: "Family views" })).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    const selector = screen.getByRole("combobox", { name: "Switch child profile" });
    expect(selector).toHaveValue("second-child");
    fireEvent.change(selector, { target: { value: "all-children" } });
    expect(await screen.findByRole("heading", { level: 1, name: "All Children at a glance." })).toBeVisible();
    await waitFor(() => expect(window.location.hash).toBe("#/family"));
    expect(screen.getByRole("combobox", { name: "Switch child profile" })).toHaveValue("all-children");
  });

  it("changes the update carousel to the next child's real outstanding work", async () => {
    await renderApp();
    const updates = within(screen.getByRole("region", { name: "Family updates" }));
    expect(updates.getByText(/Priya has 1 questionnaire to complete/)).toBeVisible();
    fireEvent.click(updates.getByRole("button", { name: "Next family update" }));
    expect(updates.getByText("Alex has 1 practical task to do. Next: Bring the family notebook.")).toBeVisible();
    expect(updates.queryByText(/Priya has 1 questionnaire to complete/)).not.toBeInTheDocument();
    expect(updates.getByRole("button", { name: "Show update for Alex" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(updates.getByRole("button", { name: "Open Alex's priorities See the next step" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Where to focus, and why." })).toBeVisible();
    expect(window.location.hash).toBe(locationHref(familyLocation("second-child", "priorities")));
  });

  it("keeps one submitted status and one child-specific assessment action", async () => {
    const nextRequest = hook.state.measurementRequests.find((item: { id: string }) => item.id === "request-priya-parent-swan");
    hook.state.measurementRequests.push({ ...nextRequest, id: "priya-submitted-parent-request", status: "completed" });
    hook.state.patients.find((item: { id: string }) => item.id === "patient-priya").nextReviewDate = "2026-12-18";
    await renderApp();
    const progress = within(screen.getByRole("article", { name: "Priya's assessment progress" }));
    expect(progress.getByRole("heading", { name: "Assessment progress" })).toBeVisible();
    expect(progress.getByText("50%")).toBeVisible();
    expect(progress.getByText("1 of 2 questionnaires submitted")).toBeVisible();
    expect(progress.getByRole("progressbar", { name: "Priya's submitted questionnaires" })).toHaveAttribute("aria-valuenow", "1");
    expect(progress.getByRole("progressbar", { name: "Priya's submitted questionnaires" })).toHaveAttribute("aria-valuemax", "2");
    expect(progress.queryByText("SWAN Rating Scale")).not.toBeInTheDocument();
    expect(progress.getByText(/Next review/)).toBeVisible();
    expect(progress.getByText("18 Dec 2026")).toHaveAttribute("dateTime", "2026-12-18");
    expect(progress.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(progress.getByRole("button", { name: "Open assessment" }));
    await waitFor(() => expect(window.location.hash).toBe(locationHref({ ...familyLocation("patient-priya", "questionnaires"), requestId: "request-priya-parent-swan" })));
  });

  it("distinguishes submitted questionnaires from a child with no requests", async () => {
    hook.state.measurementRequests.find((item: { id: string }) => item.id === "request-priya-parent-swan").status = "completed";
    await renderApp();
    const submitted = within(screen.getByRole("article", { name: "Priya's assessment progress" }));
    expect(submitted.getByText("All questionnaires submitted")).toBeVisible();
    expect(submitted.getByText("100%")).toBeVisible();
    expect(submitted.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    expect(submitted.queryByText("SWAN Rating Scale")).not.toBeInTheDocument();
    expect(submitted.getByRole("button", { name: "View assessment" })).toBeVisible();
    const empty = within(screen.getByRole("article", { name: "Alex's assessment progress" }));
    expect(empty.getByText("No questionnaires requested")).toBeVisible();
    expect(empty.queryByText(/^\d+%$/)).not.toBeInTheDocument();
    expect(empty.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(empty.getByRole("button", { name: "View assessment" })).toBeVisible();
    expect(empty.getAllByRole("button")).toHaveLength(1);
  });

  it("shows an honest empty overview when this account has no accessible children", async () => {
    hook.state.relationships = [];
    await renderApp();
    expect(screen.getByRole("heading", { name: "Your children's profiles will appear here" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Family updates" })).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText("Priya's shared words")).not.toBeInTheDocument();
    expect(screen.queryByText("Alex's shared words")).not.toBeInTheDocument();
  });
});
