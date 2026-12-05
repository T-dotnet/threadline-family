import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState } from "../src/domain/model";
import { storyDevelopments } from "../src/domain/story";
import { storyContributionDetails } from "../src/domain/story-contribution-details";
import { CurrentStoryChapter } from "../src/app/StoryRecord";
import { RecordNarrative } from "../src/ui/record-timeline";

let state: DemoState;
const patientId = "story-detail-child";
vi.mock("../src/app/use-demo", () => ({ useDemo: () => ({ state }) }));
beforeEach(() => {
  state = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId, createdAt: "2026-11-28T00:00:00Z" }];
  state.everydayObservations = [{ id: "note", patientId, category: "home_routine", observationDate: "2026-12-02", observation: "A short synthetic note.", informant: "parent", version: 1, supersedesId: null, correctionReason: "", sourceKind: "family_entry", sourceRecordKey: "source-note", submittedAt: "2026-12-02T00:00:00Z" }];
});

describe("Story contribution reading", () => {
  it("keeps short notes readable and exposes extra fields through an explicit disclosure", () => {
    render(<CurrentStoryChapter patientId={patientId} />);
    const row = screen.getByRole("heading", { name: "Everyday observation" }).closest("li")!;
    expect(within(row).getByText("A short synthetic note.")).toBeVisible();
    expect(within(row).queryByRole("button", { name: /Read more/ })).not.toBeInTheDocument();
    expect(within(row).queryByText("Home routine")).not.toBeInTheDocument();
    expect(within(row).queryByText("Source: Parent report")).not.toBeInTheDocument();
    expect(row.querySelector("article")).not.toHaveAttribute("tabindex");
    const toggle = within(row).getByRole("button", { name: /Record details for Everyday observation/ });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(row).getByText("Home routine")).toBeVisible();
    expect(within(row).getByText("source-note")).toBeVisible();
    expect(within(row).getByText("Parent report")).toBeVisible();
    expect(within(row).getByText("Version")).toBeVisible();
    fireEvent.click(toggle);
    expect(within(row).queryByText("Home routine")).not.toBeInTheDocument();
  });

  it("expands and collapses overflowing text without losing the final paragraph", () => {
    const getter = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(240);
    try {
      const text = "A long synthetic observation. ".repeat(40) + "\n\nFinal paragraph retained.";
      render(<RecordNarrative text={text} label="Synthetic observation" />);
      const toggle = screen.getByRole("button", { name: "Read more of Synthetic observation" });
      const content = document.getElementById(toggle.getAttribute("aria-controls")!)!;
      expect(content).toHaveClass("line-clamp-3");
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(content).not.toHaveClass("line-clamp-3");
      expect(content.textContent).toBe(text);
      fireEvent.click(screen.getByRole("button", { name: "Show less of Synthetic observation" }));
      expect(content).toHaveClass("line-clamp-3");
    } finally { getter.mockRestore(); }
  });

  it("keeps correction and earlier-version labels visible before opening details", () => {
    state.everydayObservations.push({ ...state.everydayObservations[0], id: "corrected", version: 2, supersedesId: "note", correctionReason: "Corrected a synthetic date.", sourceRecordKey: "source-corrected" });
    render(<CurrentStoryChapter patientId={patientId} />);
    expect(screen.getByText("Corrected observation")).toBeVisible();
    expect(screen.getByText("Earlier version")).toBeVisible();
    const corrected = screen.getByText("Corrected observation").closest("li")!;
    fireEvent.click(within(corrected).getByRole("button", { name: /Record details/ }));
    expect(within(corrected).getByText("Corrected a synthetic date.")).toBeVisible();
  });

  it("searches the complete note, including text beyond the preview", () => {
    state.everydayObservations[0].observation = "Synthetic beginning. ".repeat(40) + "Unique final detail.";
    render(<CurrentStoryChapter patientId={patientId} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search contributions" }), { target: { value: "Unique final detail" } });
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 1 contributions");
  });

  it("preserves a goal's numeric zero alongside the note", () => {
    state.personalisedGoals = [{ id: "goal", patientId, title: "Synthetic routine", description: "", ownerType: "family_defined", measurementType: "numeric", unit: "mornings", targetDate: null, status: "active", sourceKind: "fixture", sourceRecordKey: "goal" }];
    state.goalProgress = [{ id: "progress", patientId, goalId: "goal", observedOn: "2026-12-02", value: { kind: "numeric", value: 0 }, note: "An accompanying note.", sourceKind: "fixture", sourceRecordKey: "progress" }];
    const item = storyDevelopments(state, patientId, "clinician").find((entry) => entry.kind === "goal")!;
    expect(storyContributionDetails(state, item).fields).toContainEqual({ label: "Recorded progress", value: "0 mornings" });
  });
});
