import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState, ReviewReport } from "../src/domain/model";
import { familySharedReports, familyUnderstanding } from "../src/domain/family-understanding";
import { FamilyUnderstandingView } from "../src/app/FamilyUnderstandingView";
import { familyLocation, familySection } from "../src/app/family-navigation";
import { locationHref, readLocation } from "../src/app/app-navigation";
import App from "../src/App";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

beforeEach(() => {
  window.history.replaceState(null, "", "/#/home");
  const state = structuredClone(initialDemoState);
  hook = { state, user: { ...state.users.find((user) => user.role === "family"), status: "active" }, loading: false,
    store: { accessiblePatients: () => state.patients, patientForUser: (_: unknown, id: string) => state.patients.find((patient) => patient.id === id) },
    recordObservation: vi.fn().mockResolvedValue(undefined), recordStrength: vi.fn().mockResolvedValue(undefined) };
});

function report(id: string, changes: Partial<ReviewReport> = {}): ReviewReport {
  return { id, patientId: "patient-priya", audience: "family", status: "approved", sharingStatus: "shared", revokedAt: null,
    title: `Summary ${id}`, sharedAt: "2026-12-01T00:00:00Z", createdAt: "2026-12-01T00:00:00Z", content: { familyNarrative: `Family words ${id}` }, ...changes } as ReviewReport;
}

describe("Family picture content boundaries", () => {
  it("uses the current deliberately shared family summary and excludes restricted reports", () => {
    hook.state.reviewReports = [report("old"), report("current", { supersedesId: "old", sharedAt: "2026-12-02T00:00:00Z" }),
      report("draft", { status: "draft" }), report("withheld", { sharingStatus: "withheld" }),
      report("revoked", { revokedAt: "2026-12-03T00:00:00Z" }), report("sharing-revoked", { sharingStatus: "sharing_revoked" }),
      report("clinician", { audience: "clinician" }), report("other-child", { patientId: "another-child" })];
    expect(familySharedReports(hook.state, "patient-priya").map((item) => item.id)).toEqual(["current"]);
    expect(familyUnderstanding(hook.state, "patient-priya").narrative).toBe("Family words current");
  });

  it("keeps the last shared report available when its replacement is still withheld", () => {
    hook.state.reviewReports = [report("shared"), report("replacement", { supersedesId: "shared", sharingStatus: "withheld" })];
    expect(familyUnderstanding(hook.state, "patient-priya").report.id).toBe("shared");
  });

  it("shows only the selected child's parent strengths and current parent observations", () => {
    hook.state.reviewReports = [];
    hook.state.strengthReflections = [
      { id: "family", patientId: "patient-priya", informant: "parent", reflection: "A family strength", observedOn: "2026-12-02" },
      { id: "clinician", patientId: "patient-priya", informant: "clinician", reflection: "Private clinical strength", observedOn: "2026-12-03" },
      { id: "other", patientId: "other", informant: "parent", reflection: "Other child strength", observedOn: "2026-12-04" }];
    hook.state.everydayObservations = [
      { id: "old", patientId: "patient-priya", informant: "parent", observationDate: "2026-12-01", observation: "Original note" },
      { id: "current", patientId: "patient-priya", informant: "parent", observationDate: "2026-12-02", observation: "Corrected note", supersedesId: "old" },
      { id: "teacher", patientId: "patient-priya", informant: "teacher", observationDate: "2026-12-04", observation: "Unshared teacher note" }];
    const picture = familyUnderstanding(hook.state as DemoState, "patient-priya");
    expect(picture.strengths.map((item) => item.id)).toEqual(["family"]);
    expect(picture.observations.map((item) => item.id)).toEqual(["current"]);
    expect(picture.updatedAt).toBe("2026-12-02");
  });

  it("provides an honest empty picture and real actions without invented conclusions", () => {
    hook.state.reviewReports = []; hook.state.strengthReflections = []; hook.state.everydayObservations = [];
    const add = vi.fn(), priorities = vi.fn();
    render(<FamilyUnderstandingView patientId="patient-priya" onAddNote={add} onOpenSummary={vi.fn()} onOpenStory={vi.fn()} onOpenPriorities={priorities} />);
    expect(screen.getByText(/Everyday observations and things going well help build/)).toBeVisible();
    expect(screen.queryByText(/strong.*evidence/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/classroom focus/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Add to the picture Share something/ }));
    expect(add).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "See your priorities" }));
    expect(priorities).toHaveBeenCalledOnce();
  });
});

describe("Family reference navigation", () => {
  it.each([
    ["#/family/patient-priya/evidence", "Your questionnaires"],
    ["#/family/patient-priya/sharing/messages", "Messages"],
  ])("keeps the shared Understanding narrative out of the unrelated %s page", async (route, heading) => {
    hook.state.reviewReports = [report("summary-only-for-understanding")];
    window.history.replaceState(null, "", `/${route}`);
    render(<App />);
    expect(await screen.findByRole("heading", { name: heading }, { timeout: 10000 })).toBeVisible();
    expect(screen.queryByRole("region", { name: "The picture so far" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Family words summary-only-for-understanding/)).not.toBeInTheDocument();
  });

  it.each(["understanding", "priorities", "reviews"] as const)("round trips the child-scoped %s destination", (section) => {
    const location = familyLocation("family child / one", section);
    const restored = readLocation(locationHref(location));
    expect(restored).toMatchObject(location);
    expect(familySection(restored)).toBe(section);
    expect(readLocation(`#/clients/child/${section}`).familyView).toBeUndefined();
  });

  it("keeps a selected child's overview separate from its understanding", () => {
    const restored = readLocation(locationHref(familyLocation("child-2", "home")));
    expect(restored.patientId).toBe("child-2");
    expect(familySection(restored)).toBe("home");
  });

  it("loads the Understanding route and preserves it when using Skip to content", async () => {
    window.history.replaceState(null, "", "/#/family/patient-priya/understanding");
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "A clear picture of how Priya is doing." }, { timeout: 10000 })).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: "Skip to family content" }));
    expect(window.location.hash).toBe("#/family/patient-priya/understanding");
    expect(screen.getByRole("region", { name: "Your story" })).toHaveFocus();
  });

  it("does not render an inaccessible child's family picture", async () => {
    window.history.replaceState(null, "", "/#/family/another-child/understanding");
    hook.state.reviewReports = [report("private", { patientId: "another-child", content: { familyNarrative: "Another family's private words" } })];
    render(<App />);
    expect(await screen.findByRole("heading", { name: "This record is unavailable" })).toBeVisible();
    expect(screen.queryByText(/Another family's private words/)).not.toBeInTheDocument();
  });
});


it("opens assessment results separately from Your story and removes trajectories from Assessment", async () => {
  window.history.replaceState(null, "", "/#/family/patient-priya/evidence");
  render(<App />);
  expect(screen.queryByRole("heading", { name: "Measurements over time" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("navigation", { name: "Family views" }).querySelector('a[href="#/family/patient-priya/measurements"]')!);
  expect(await screen.findByRole("heading", { name: "See how things change over time.", level: 1 })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Measurements over time" })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Recorded measurements" })).toBeVisible();
  expect(window.location.hash).toBe("#/family/patient-priya/measurements");
  expect(document.title).toBe("Threadline · Understanding");
  fireEvent.click(screen.getByRole("navigation", { name: "Family views" }).querySelector('a[href="#/family/patient-priya/understanding"]')!);
  expect(await screen.findByText("Your story · What's happening")).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Measurements over time" })).not.toBeInTheDocument();
});
