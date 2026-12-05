import axe from "axe-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState, ReceivedThreadItem } from "../src/domain/model";
import { receivedItemLabel, receivedItemProvider, threadContributions, threadSummary } from "../src/domain/thread-experience";
import { NewThreadItemCard, ReceivedThreadHistory, ThreadHomeStrip } from "../src/app/ThreadExperience";
import { ThreadLine } from "../src/ui/thread-line";

const received: ReceivedThreadItem = {
  id: "received-d4",
  patientId: "patient-priya",
  connectionId: "connection-d4",
  itemKey: "screening-parent",
  itemVersion: 1,
  contract: "measurement-exchange/1.1",
  category: "screening",
  instrumentKey: "provisional-screening",
  instrumentVersion: "0.1",
  originSystem: "snap5",
  originRecordId: "source-d4",
  originVersion: 1,
  currentStatus: "current",
  clinicalStatus: "family_provided_history",
  baselineStatus: "not_baseline",
  derivativeReviewRequired: false,
  provenanceRoutes: [],
  itemSnapshot: { payload: { instrument: { displayName: "Provisional screening response" }, informant: { role: "parent", displayName: "Synthetic parent" }, measuredAt: "2026-11-27T04:00:00.000Z" } },
  receivedAt: "2026-11-27T04:01:00.000Z",
};

const state: DemoState = { ...initialDemoState, receivedThreadItems: [received] };

describe("Goal D4A Thread experience", () => {
  it("derives the Living Line from actual local and received records", () => {
    const contributions = threadContributions(state, "patient-priya");
    expect(contributions.some((item) => item.receivedItem?.id === received.id)).toBe(true);
    expect(threadSummary(contributions)).toMatch(/contribution/);
    expect(receivedItemLabel(received)).toBe("Provisional screening response");
    expect(receivedItemProvider(received)).toBe("Synthetic parent");
  });

  it("renders an accessible line with a plain-language summary", async () => {
    const contributions = threadContributions(state, "patient-priya");
    const { container } = render(<><ThreadLine contributions={contributions} /><p>{threadSummary(contributions)}</p></>);
    expect(screen.getByRole("img", { name: /contribution/ })).toBeInTheDocument();
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.filter((item) => ["critical", "serious"].includes(item.impact ?? ""))).toEqual([]);
  }, 15000);

  it("uses the same compact home experience for family and clinician language", () => {
    const open = vi.fn();
    const view = render(<ThreadHomeStrip state={state} patientId="patient-priya" childName="Priya" audience="family" onOpen={open} />);
    fireEvent.click(screen.getByRole("button", { name: "Open Priya's Thread" }));
    expect(open).toHaveBeenCalledOnce();
    expect(screen.getByText("Each product shows only what has been shared with it.")).toBeInTheDocument();
    view.rerender(<ThreadHomeStrip state={state} patientId="patient-priya" childName="Priya" audience="clinician" onOpen={open} />);
    expect(screen.getByRole("button", { name: "Open Priya's shared history" })).toBeInTheDocument();
  });

  it("shows new source-attributed information without interpreting screening results", () => {
    render(<NewThreadItemCard state={state} patientId="patient-priya" childName="Priya" audience="family" />);
    expect(screen.getByText("New in your Thread")).toBeInTheDocument();
    expect(screen.getByText(/as SNAP-5 reported it/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByText("New in your Thread")).not.toBeInTheDocument();
  });

  it("keeps corrections and withdrawals source-attributed and visibly non-current", () => {
    const withdrawn = { ...received, id: "received-withdrawn", currentStatus: "withdrawn" as const, derivativeReviewRequired: true };
    render(<ReceivedThreadHistory state={{ ...state, receivedThreadItems: [withdrawn] }} patientId="patient-priya" audience="clinician" />);
    expect(screen.getByText("Shared history")).toBeInTheDocument();
    expect(screen.getByText(/source withdrew this item/i)).toBeInTheDocument();
    expect(screen.getByText(/correction requires clinician review/i)).toBeInTheDocument();
    expect(screen.getByText(/Family-provided history/)).toBeInTheDocument();
  });
});
