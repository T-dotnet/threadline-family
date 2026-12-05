import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OverviewLatest } from "../src/app/OverviewLatest";
import { initialDemoState } from "../src/data/fixtures";
import type { MeasurementResult } from "../src/domain/model";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
const patientId = "overview-evidence-child";
function result(id: string, raterKey: string, observedOn: string, value: number): MeasurementResult {
  return { id, sessionId: `session-${id}`, patientId, instrumentKey: "swan", instrumentVersion: "1", informant: "parent", observedOn,
    scoringKey: "interface_fixture", scoringVersion: "1", values: { inattention: value }, answeredCounts: { inattention: 1 },
    calculationProvenance: { syntheticInterfaceFixture: true }, sourceKind: "collected", raterKey, raterLabel: raterKey };
}
beforeEach(() => {
  const state: any = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId }];
  state.measurementResults = [];
  hook = { state };
});

describe("Overview recorded measure summary", () => {
  it("hides the section when there are no recorded numeric values", () => {
    const view = render(<OverviewLatest patientId={patientId} onOpenEvidence={vi.fn()} />);
    expect(view.container).toBeEmptyDOMElement();
    hook.state.measurementResults = [{ ...result("unscored", "Caregiver A", "2026-12-02", 0), values: {} }];
    view.rerender(<OverviewLatest patientId={patientId} onOpenEvidence={vi.fn()} />);
    expect(view.container).toBeEmptyDOMElement();
  });

  it("shows one latest score per measure without person rows or another client's result", () => {
    hook.state.measurementResults = [result("old", "Caregiver A", "2026-11-01", 1), result("latest", "Caregiver A", "2026-12-02", 0), result("other-person", "Caregiver B", "2026-12-01", 3), { ...result("foreign", "Other client", "2026-12-03", 999), patientId: "another-child" }];
    render(<OverviewLatest patientId={patientId} onOpenEvidence={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Evidence" })).toBeVisible();
    expect(screen.getAllByRole("heading", { name: "Inattention" })).toHaveLength(1);
    const row = screen.getByRole("heading", { name: "Inattention" }).closest("article")!;
    expect(within(row).getAllByRole("definition")[0]).toHaveTextContent("0");
    expect(screen.queryByText("Caregiver A")).not.toBeInTheDocument();
    expect(screen.queryByText("Caregiver B")).not.toBeInTheDocument();
    expect(screen.queryByText("999")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Hyperactivity-impulsivity" })).not.toBeInTheDocument();
    expect(screen.queryByText("Not recorded")).not.toBeInTheDocument();
  });

  it("keeps zero and a previous compatible score with their dates", () => {
    hook.state.measurementResults = [result("older", "Caregiver A", "2026-11-01", 2), result("latest", "Caregiver A", "2026-12-02", 0)];
    render(<OverviewLatest patientId={patientId} onOpenEvidence={vi.fn()} />);
    const row = screen.getByRole("heading", { name: "Inattention" }).closest("article")!;
    expect(within(row).getAllByRole("definition")[0]).toHaveTextContent("0");
    expect(within(row).getAllByRole("definition")[1]).toHaveTextContent("2");
    expect(row.querySelectorAll("time")[0]).toHaveAttribute("datetime", "2026-12-02");
    expect(row.querySelectorAll("time")[1]).toHaveAttribute("datetime", "2026-11-01");
  });

  it("does not show a previous score when only another person or version has an older result", () => {
    hook.state.measurementResults = [result("latest", "Caregiver A", "2026-12-02", 0), result("other-person", "Caregiver B", "2026-12-01", 1), { ...result("other-version", "Caregiver A", "2026-11-30", 2), instrumentVersion: "2" }];
    render(<OverviewLatest patientId={patientId} onOpenEvidence={vi.fn()} />);
    expect(screen.getAllByRole("heading", { name: "Inattention" })).toHaveLength(1);
    expect(screen.queryByText("Previous score")).not.toBeInTheDocument();
    expect(screen.queryByText("First compatible result")).not.toBeInTheDocument();
  });

  it("shows five recorded rows initially and expands and collapses the remainder", () => {
    hook.state.measurementResults = [{ ...result("many", "Caregiver A", "2026-12-02", 0), values: { inattention: 0, hyperactivity_impulsivity: 1, fixture_three: 2, fixture_four: 3, fixture_five: 4, fixture_six: 5 } }];
    const view = render(<OverviewLatest patientId={patientId} onOpenEvidence={vi.fn()} />);
    expect(view.container.querySelectorAll("article")).toHaveLength(5);
    expect(screen.getByRole("button", { name: "Show all measures" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Show all measures" }));
    expect(view.container.querySelectorAll("article")).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Show fewer measures" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "Show fewer measures" }));
    expect(view.container.querySelectorAll("article")).toHaveLength(5);
  });

  it("hides expansion when fewer than six measures are recorded and resets when switching clients", () => {
    hook.state.measurementResults = [result("one", "Caregiver A", "2026-12-02", 0)];
    const view = render(<OverviewLatest patientId={patientId} onOpenEvidence={vi.fn()} />);
    expect(view.container.querySelectorAll("article")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Show all measures" })).not.toBeInTheDocument();
    view.rerender(<OverviewLatest patientId="another-child" onOpenEvidence={vi.fn()} />);
    expect(view.container).toBeEmptyDOMElement();
  });

  it("opens the full evidence workspace", () => {
    hook.state.measurementResults = [result("one", "Caregiver A", "2026-12-02", 0)];
    const onOpenEvidence = vi.fn();
    render(<OverviewLatest patientId={patientId} onOpenEvidence={onOpenEvidence} />);
    fireEvent.click(screen.getByRole("button", { name: "All evidence" }));
    expect(onOpenEvidence).toHaveBeenCalledOnce();
  });
});
