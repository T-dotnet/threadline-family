import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { FamilyUnderstandingView } from "../src/app/FamilyUnderstandingView";
import { FamilyStoryView } from "../src/app/FamilyStoryView";

let hook: any;
const patientId = "patient-priya";
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

function observation(id: string, text: string, additions: object = {}) {
  return { id, patientId, category: "everyday", observationDate: "2026-12-02", observation: text, informant: "parent", version: 1, supersedesId: null, correctionReason: "", submittedAt: "2026-12-02T00:00:00Z", sourceKind: "family_entry", sourceRecordKey: id, ...additions };
}

function report(id: string, additions: object = {}) {
  return { id, patientId, audience: "family", status: "approved", sharingStatus: "shared", revokedAt: null, title: `Summary ${id}`, version: 1, sharedAt: "2026-12-02T00:00:00Z", createdAt: "2026-12-02T00:00:00Z", content: { familyNarrative: `Shared family words ${id}`, actions: "Keep the agreed next steps together." }, ...additions };
}

beforeEach(() => {
  window.history.replaceState(null, "", "/#/family/patient-priya/understanding");
  const state = structuredClone(initialDemoState);
  hook = { state, user: state.users.find((item) => item.role === "family") };
  for (const collection of ["measurementResults", "medicationEvents", "interventionEvents", "goalProgress", "careActivityRecords", "receivedThreadItems", "reviewReports"]) hook.state[collection] = [];
  hook.state.clinicalReviews = [{ id: "cutoff", patientId, reviewedOn: "2026-11-01" }];
  hook.state.everydayObservations = Array.from({ length: 6 }, (_, index) => observation(`current-${index}`, `Family note ${index + 1}`, { observationDate: ["2026-12-03", "2026-11-30", "2026-11-29", "2026-11-28", "2026-11-27", "2026-11-26"][index] }));
  hook.state.strengthReflections = [{ id: "music", patientId, category: "strength", reflection: "Making music together", observedOn: "2026-12-02", informant: "parent", sourceKind: "family_entry", sourceRecordKey: "music" }];
  hook.state.interventionEvents = [{ id: "care", patientId, interventionType: "school_adjustment", occurredOn: "2026-12-01", title: "Recorded care event", detail: "Original care detail", sourceKind: "family_report" }];
  hook.state.careActivityRecords = [{ id: "support", patientId, activityType: "family_session", occurredOn: "2026-12-02", title: "Recorded support activity", detail: "Original support detail", status: "completed", reportedBy: "parent" }];
});

function content(props: { patientId?: string; summaryId?: string | null; onOpenStory?: () => void } = {}) {
  return <FamilyUnderstandingView patientId={props.patientId ?? patientId} summaryId={props.summaryId} onOpenSummary={vi.fn()} onAddNote={vi.fn()} onOpenStory={props.onOpenStory} onOpenPriorities={vi.fn()} />;
}

describe("Story content inside Understanding", () => {
  it.each([0, 1, 2, 3, 4])("shows up to three strengths and offers one add card with %i existing strengths", (count) => {
    hook.state.strengthReflections = Array.from({ length: count }, (_, index) => ({ id: `strength-${index}`, patientId, category: "strength", reflection: `Family strength ${index + 1}`, observedOn: `2026-12-0${index + 1}`, informant: "parent", sourceKind: "family_entry", sourceRecordKey: `strength-${index}` }));
    const addStrength = vi.fn(), addNote = vi.fn();
    render(<FamilyUnderstandingView patientId={patientId} onOpenSummary={vi.fn()} onAddNote={addNote} onAddStrength={addStrength} onOpenPriorities={vi.fn()} />);
    const strengths = within(screen.getByRole("region", { name: "Strengths to build on." }));
    expect(strengths.queryAllByRole("heading", { level: 3 })).toHaveLength(Math.min(count, 3));
    if (count < 3) {
      fireEvent.click(strengths.getByRole("button", { name: "Add a strength" }));
      expect(addStrength).toHaveBeenCalledOnce();
      expect(addNote).not.toHaveBeenCalled();
    } else {
      expect(strengths.queryByRole("button", { name: "Add a strength" })).not.toBeInTheDocument();
    }
    if (count === 4) expect(strengths.queryByRole("heading", { name: "Family strength 1" })).not.toBeInTheDocument();
  });

  it("offers adding a family contribution from the picture banner even when a summary is shared", () => {
    hook.state.reviewReports = [report("shared")];
    const onAddNote = vi.fn(), onOpenSummary = vi.fn();
    render(<FamilyUnderstandingView patientId={patientId} onOpenSummary={onOpenSummary} onAddNote={onAddNote} onOpenPriorities={vi.fn()} />);
    const banner = within(screen.getByRole("region", { name: "The picture so far" }));
    fireEvent.click(banner.getByRole("button", { name: /Add to the picture.*Share something you’ve noticed/ }));
    expect(onAddNote).toHaveBeenCalledOnce();
    expect(onOpenSummary).not.toHaveBeenCalled();
    expect(banner.getByText(/Shared family words shared/)).toBeVisible();
  });

  it("shows the three most recent observations and care activities in one dated list", () => {
    render(content());
    const updates = within(screen.getByRole("region", { name: "Areas affecting Priya's day." }));
    const list = within(updates.getByRole("list", { name: "Observations, care events and support activities" }));
    expect(list.getByText("Recorded care event")).toBeVisible();
    expect(list.getByText("Recorded support activity")).toBeVisible();
    expect(list.getByText("Family note 1")).toBeVisible();
    expect(list.queryByText("Family note 2")).not.toBeInTheDocument();
    expect(list.queryByText("Family note 3")).not.toBeInTheDocument();
    expect(list.queryByText("Family note 6")).not.toBeInTheDocument();
    expect(updates.getAllByRole("list")).toHaveLength(1);
    expect(updates.queryByRole("heading", { name: "Current chapter" })).not.toBeInTheDocument();
    const entries = within(updates.getByRole("list", { name: "Observations, care events and support activities" })).getAllByRole("listitem");
    expect(entries).toHaveLength(3);
    expect(entries[0]).toHaveTextContent("Family note 1");
    expect(entries[1]).toHaveTextContent("Recorded support activity");
    expect(entries[2]).toHaveTextContent("Recorded care event");
    expect(list.queryByText("Making music together")).not.toBeInTheDocument();
    expect(updates.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(updates.queryByRole("combobox")).not.toBeInTheDocument();
    expect(updates.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
  });

  it("omits summaries from Understanding while retaining approved summary access in standalone Story", () => {
    hook.state.reviewReports = [report("shared"), report("withheld", { sharingStatus: "withheld" }), report("clinician", { audience: "clinician" }), report("revoked", { revokedAt: "2026-12-03T00:00:00Z" }), report("private", { patientId: "other-child" })];
    const page = render(content({ summaryId: "shared" }));
    expect(screen.queryByRole("heading", { name: "Shared summaries" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download summary PDF" })).not.toBeInTheDocument();
    page.unmount();
    render(<FamilyStoryView patientId={patientId} summaryId="shared" onAddNote={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Shared summaries", level: 2 })).toBeVisible();
    expect(screen.getByText("Summary shared").closest("details")).toHaveAttribute("open");
    expect(screen.getByText("Shared family words shared", { exact: true })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Agreed actions", level: 3 })).toBeVisible();
    expect(screen.getByRole("button", { name: "Download summary PDF" })).toBeVisible();
    for (const id of ["withheld", "clinician", "revoked", "private"]) expect(screen.queryByText(`Shared family words ${id}`, { exact: true })).not.toBeInTheDocument();
  });

  it("omits earlier chapters and record controls while preserving visible sources and child boundaries", () => {
    hook.state.everydayObservations.push(observation("earlier", "Earlier family memory", { observationDate: "2026-10-12" }), observation("private", "Another child's private note", { patientId: "other-child" }));
    hook.state.childStructuredContributions = [{ id: "confidential", patientId, responseValue: "Confidential child-only material", observedOn: "2026-12-02", profileId: "private" }];
    hook.state.childParticipationProfiles = [{ id: "private", patientId, confidentialityScope: "clinician_only" }];
    render(content());
    const updates = within(screen.getByRole("region", { name: "Areas affecting Priya's day." }));
    expect(screen.queryByRole("heading", { name: "Earlier chapters" })).not.toBeInTheDocument();
    expect(updates.queryByRole("button", { name: /Record details/ })).not.toBeInTheDocument();
    expect(updates.getByText("Family report", { exact: true })).toBeVisible();
    expect(updates.getByText("Original care detail", { exact: true })).toBeVisible();
    expect(screen.queryByText("Another child's private note")).not.toBeInTheDocument();
    expect(screen.queryByText("Confidential child-only material")).not.toBeInTheDocument();
  });

  it("opens the complete story browser from a strength while preserving the page", async () => {
    const route = window.location.hash;
    const onOpenStory = vi.fn();
    render(content({ onOpenStory }));
    const section = screen.getByRole("region", { name: "Areas affecting Priya's day." });
    section.scrollIntoView = vi.fn();
    fireEvent.click(screen.getByRole("button", { name: "Explore in story" }));
    const history = screen.getByText("Browse all story entries");
    await waitFor(() => expect(history).toHaveFocus());
    expect(screen.getByLabelText("Search contributions")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Open story" })).not.toBeInTheDocument();
    expect(screen.queryByText("A small note can keep the picture growing.")).not.toBeInTheDocument();

    expect(onOpenStory).not.toHaveBeenCalled();
    expect(window.location.hash).toBe(route);
  });

  it("keeps care activities scoped to the selected child and shows an honest empty state", () => {
    hook.state.patients.push({ ...hook.state.patients[0], id: "another-child", givenName: "Alex" });
    const page = render(content());
    page.rerender(content({ patientId: "another-child" }));
    const updates = within(screen.getByRole("region", { name: "Areas affecting Alex's day." }));
    expect(updates.queryByText("Recorded care event")).not.toBeInTheDocument();
    expect(updates.queryByText("Recorded support activity")).not.toBeInTheDocument();
    expect(updates.getByText("Nothing recorded yet.")).toBeVisible();
    expect(updates.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("preserves standalone Story's default heading and goal sidebar", () => {
    hook.state.everydayObservations.push(observation("earlier", "Earlier family memory", { observationDate: "2026-10-12" }));
    render(<FamilyStoryView patientId={patientId} summaryId={null} onAddNote={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Earlier chapters", level: 2 })).toBeVisible();
    fireEvent.click(screen.getByText("October 2026", { exact: true }));
    expect(screen.getByText("Earlier family memory")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Current chapter", level: 2 })).toBeVisible();
    expect(screen.getAllByRole("heading", { name: "Everyday observation", level: 3 })).toHaveLength(7);
    expect(screen.getByRole("complementary", { name: "What matters to your family" })).toBeVisible();
    const careDetails = screen.getByRole("button", { name: "Record details for Recorded care event, 1 Dec 2026" });
    fireEvent.click(careDetails);
    expect(careDetails).toHaveAttribute("aria-expanded", "true");
  });
});
