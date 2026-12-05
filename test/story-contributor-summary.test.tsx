import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CurrentStoryChapter } from "../src/app/StoryRecord";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState, MeasurementResult } from "../src/domain/model";

let state: DemoState;
const patientId = "story-contributor-child";
vi.mock("../src/app/use-demo", () => ({ useDemo: () => ({ state }) }));

function result(id: string, raterKey: string): MeasurementResult {
  return {
    id, patientId, sessionId: `session-${id}`, instrumentKey: "interface_fixture", instrumentVersion: "1",
    informant: "parent", observedOn: "2026-12-01", scoringKey: "interface_fixture", scoringVersion: "1",
    values: { interface_value: 0 }, answeredCounts: { interface_value: 1 }, calculationProvenance: {},
    sourceKind: "collected", raterKey, raterLabel: raterKey === "contributor-a" ? "Caregiver A" : "Caregiver B",
  };
}

beforeEach(() => {
  state = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId, createdAt: "2026-11-28T00:00:00Z" }];
});

describe("Story chapter contributor summary", () => {
  it("shows distinct people across the whole chapter while contribution filters change", () => {
    state.measurementResults = [result("first", "contributor-a"), result("repeat", "contributor-a"), result("second", "contributor-b")];
    render(<CurrentStoryChapter patientId={patientId} />);
    const summary = screen.getByRole("region", { name: "Current chapter" }).querySelector("header p")!;
    expect(summary).toHaveTextContent("Since 28 Nov 2026.");
    const trigger = screen.getByRole("button", { name: "2 contributors" });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.getByRole("status")).toHaveTextContent("Showing 3 of 3 contributions");

    fireEvent.change(screen.getByRole("searchbox", { name: "Search contributions" }), { target: { value: "no matching entry" } });

    expect(screen.getByRole("status")).toHaveTextContent("Showing 0 of 3 contributions");
    expect(trigger).toHaveTextContent("2 contributors");
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Chapter contributors" });
    expect(within(dialog).getByText(/3 contributions since 28 Nov 2026/)).toBeVisible();
    const rows = within(dialog).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Caregiver A");
    expect(rows[0]).toHaveTextContent("2 contributions");
    expect(rows[1]).toHaveTextContent("Caregiver B");
    expect(rows[1]).toHaveTextContent("1 contribution");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(trigger).toHaveFocus();
  });

  it("uses singular and empty counts and qualifies records without a person identity", () => {
    state.measurementResults = [result("first", "contributor-a")];
    const view = render(<CurrentStoryChapter patientId={patientId} />);
    expect(screen.getByRole("button", { name: "1 contributor" })).toBeVisible();

    state.measurementResults.push(result("unattributed", "parent:unidentified"));
    view.rerender(<CurrentStoryChapter patientId={patientId} />);
    fireEvent.click(screen.getByRole("button", { name: "1 identified contributor" }));
    const dialog = screen.getByRole("dialog", { name: "Chapter contributors" });
    const unattributed = within(dialog).getByRole("heading", { name: "Contributor not recorded" }).closest("li")!;
    expect(unattributed).toHaveTextContent("1 contribution");
    expect(unattributed).toHaveTextContent("do not identify a person");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));

    state.measurementResults = [];
    view.rerender(<CurrentStoryChapter patientId={patientId} />);
    expect(screen.queryByRole("button", { name: /contributors?/i })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No contributions in this chapter yet" })).toBeVisible();
  });
});
