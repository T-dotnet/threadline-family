import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState, InterventionEvent, MeasurementResult, MedicationEvent } from "../src/domain/model";
import { measurementSeries } from "../src/domain/longitudinal";

let currentState: DemoState;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => ({ state: currentState }) }));
import { CombinedMeasurementResultChart, ConsolidatedMeasurementTrajectories } from "../src/app/ConsolidatedMeasurements";

const patientId = "synthetic-chart-patient";

function result(id: string, observedOn: string, value: number, overrides: Partial<MeasurementResult> = {}): MeasurementResult {
  return {
    id, sessionId: `session-${id}`, patientId, observedOn,
    instrumentKey: "synthetic-measure", instrumentVersion: "fixture-v1",
    scoringKey: "synthetic-summary", scoringVersion: "fixture-v1",
    informant: "parent", raterKey: "caregiver-a", raterLabel: "Caregiver A",
    values: { domain_a: value }, answeredCounts: {}, calculationProvenance: {},
    sourceKind: "collected", ...overrides,
  };
}

function medication(id: string, occurredOn: string, overrides: Partial<MedicationEvent> = {}): MedicationEvent {
  return {
    id, patientId, occurredOn, eventType: "started", medicationName: `Synthetic medication ${id}`,
    formulation: "Recorded formulation", doseValue: null, doseUnit: "mg", schedule: "As recorded",
    adherence: null, reason: "Synthetic QA record", sourceKind: "synthetic_fixture", sourceRecordKey: `source-${id}`,
    ...overrides,
  };
}

function intervention(id: string, occurredOn: string, overrides: Partial<InterventionEvent> = {}): InterventionEvent {
  return {
    id, patientId, occurredOn, endedOn: null, interventionType: "school_support", title: "Synthetic school support",
    detail: "Recorded intervention detail", sourceKind: "synthetic_fixture", sourceRecordKey: `source-${id}`,
    ...overrides,
  };
}

function renderChart() { return render(<ConsolidatedMeasurementTrajectories patientId={patientId} defaultExpanded />); }
function xOfPoint(element: Element) {
  const marker = element.querySelector("circle, rect")!;
  return marker.tagName.toLowerCase() === "circle" ? Number(marker.getAttribute("cx")) : Number(marker.getAttribute("x")) + Number(marker.getAttribute("width")) / 2;
}

describe("Combined measurement charts with treatment context", () => {
  beforeEach(() => {
    currentState = { ...initialDemoState, measurementResults: [], medicationEvents: [], interventionEvents: [] };
  });

  it("overlays compatible results while keeping individual raters and incompatible sources separate", () => {
    currentState.measurementResults = [
      result("a1", "2026-01-01", 0), result("a2", "2026-01-21", 2),
      result("b1", "2026-01-05", 1, { raterKey: "caregiver-b", raterLabel: "Caregiver B" }),
      result("b2", "2026-01-15", 3, { raterKey: "caregiver-b", raterLabel: "Caregiver B" }),
      result("teacher", "2026-01-11", 2, { informant: "teacher", raterKey: "teacher-a", raterLabel: "Teacher" }),
      result("instrument", "2026-01-11", 1, { instrumentKey: "another-synthetic-measure" }),
      result("version", "2026-01-11", 1, { instrumentVersion: "fixture-v2" }),
      result("scorer", "2026-01-11", 1, { scoringKey: "another-synthetic-summary" }),
      result("scorer-version", "2026-01-11", 1, { scoringVersion: "fixture-v2" }),
      result("domain", "2026-01-11", 1, { values: { domain_b: 1 } }),
      result("other-patient", "2026-01-11", 99, { patientId: "another-patient" }),
    ];
    const { container } = renderChart();
    expect(container.querySelectorAll("[data-compatible-key]")).toHaveLength(6);
    const compatible = container.querySelector('[data-compatible-key="synthetic-measure|fixture-v1|synthetic-summary|fixture-v1|domain_a"]')!;
    expect(compatible.querySelectorAll("[data-rater-series]")).toHaveLength(3);
    expect(compatible.querySelectorAll("polyline")).toHaveLength(2);
    expect(compatible.querySelector('[data-rater-series$="teacher-a"] polyline')).toBeNull();
    expect(within(compatible as HTMLElement).getByText("Caregiver A: 2.00")).toBeInTheDocument();
    expect(container.querySelector('[data-measurement-value="99"]')).toBeNull();
    expect(screen.getByText(/Instrument version fixture-v2/)).toBeInTheDocument();
    expect(screen.getByText(/^Instrument version fixture-v1 · Synthetic Summary version fixture-v2$/)).toBeInTheDocument();
  });

  it("keeps each rater's visual identity consistent when a rater is absent from another domain", () => {
    currentState.measurementResults = [
      result("a", "2026-01-01", 1, { values: { domain_a: 1 } }),
      result("b", "2026-01-01", 2, { raterKey: "caregiver-b", raterLabel: "Caregiver B", values: { domain_a: 2, domain_b: 3 } }),
    ];
    const { container } = renderChart();
    const markers = [...container.querySelectorAll('[data-rater-series$="caregiver-b"]')].map((series) => series.querySelector("circle, rect")!);
    expect(markers).toHaveLength(2);
    expect(markers[0].tagName).toBe(markers[1].tagName);
    expect(markers[0].getAttribute("fill")).toBe(markers[1].getAttribute("fill"));
    expect(markers[0].hasAttribute("transform")).toBe(markers[1].hasAttribute("transform"));
  });

  it("distinguishes two rater identities even when they share a display label", () => {
    currentState.measurementResults = [
      result("a", "2026-01-01", 1, { raterLabel: "Caregiver" }),
      result("b", "2026-01-11", 2, { raterKey: "caregiver-b", raterLabel: "Caregiver" }),
    ];
    const { container } = renderChart();
    expect(screen.getByRole("button", { name: "Hide Caregiver (1) for Domain a" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide Caregiver (2) for Domain a" })).toBeInTheDocument();
    expect(container.querySelectorAll("[data-rater-series]")).toHaveLength(2);
    expect(container.querySelectorAll("polyline")).toHaveLength(0);
    fireEvent.click(screen.getByText("View accessible data table and provenance"));
    expect(screen.getByText("Rater reference: caregiver-a")).toBeInTheDocument();
    expect(screen.getByText("Rater reference: caregiver-b")).toBeInTheDocument();
  });

  it("aligns dated treatment records and every measure by elapsed time on a shared date axis", () => {
    currentState.measurementResults = [
      result("start", "2026-01-01", 1), result("middle", "2026-01-11", 2), result("end", "2026-01-21", 3),
      result("other-measure", "2026-01-11", 1, { instrumentKey: "another-synthetic-measure" }),
    ];
    currentState.medicationEvents = [medication("inside", "2026-01-11")];
    const { container } = renderChart();
    const treatmentX = Number(container.querySelector('[data-treatment-date="2026-01-11"] circle')!.getAttribute("cx"));
    const points = [...container.querySelectorAll('[data-measurement-date="2026-01-11"]')];
    expect(points).toHaveLength(2);
    points.forEach((point) => expect(xOfPoint(point)).toBe(treatmentX));
    const first = xOfPoint(container.querySelector('[data-measurement-date="2026-01-01"]')!);
    const last = xOfPoint(container.querySelector('[data-measurement-date="2026-01-21"]')!);
    expect(treatmentX).toBe((first + last) / 2);
    const guides = container.querySelectorAll('[data-context-date="2026-01-11"]');
    expect(guides).toHaveLength(2);
    guides.forEach((line) => expect(Number(line.getAttribute("x1"))).toBe(treatmentX));
  });

  it("retains medication and intervention history, including outside dates, and preserves source references", () => {
    currentState.measurementResults = [result("first", "2026-01-01", 1), result("last", "2026-01-21", 2)];
    currentState.medicationEvents = [
      medication("before", "2025-12-15"), medication("inside", "2026-01-11", { doseValue: 0 }),
      medication("after", "2026-02-01"), medication("unrelated", "2026-01-12", { patientId: "another-patient" }),
    ];
    currentState.interventionEvents = [intervention("support", "2026-01-11", { endedOn: "2026-02-20" })];
    const { container } = renderChart();
    expect(container.querySelectorAll("[data-treatment-record]")).toHaveLength(4);
    expect(container.querySelectorAll("[data-treatment-date]")).toHaveLength(1);
    expect(screen.getAllByText("Outside chart dates")).toHaveLength(2);
    expect(within(container.querySelector('[data-treatment-record="support"]')! as HTMLElement).getByText("Synthetic school support")).toBeInTheDocument();
    expect(screen.getByText("Intervention · School support")).toBeInTheDocument();
    expect(screen.getByText(/Recorded formulation · 0 mg/)).toBeInTheDocument();
    expect(screen.getByText("20 Feb 2026")).toBeInTheDocument();
    expect(screen.queryByText("Synthetic medication unrelated")).not.toBeInTheDocument();
    const source = container.querySelector('[data-treatment-record="support"]')!;
    expect(screen.queryByRole("list", { name: "Treatment event key" })).not.toBeInTheDocument();
    const supportButton = screen.getByRole("button", { name: /T3 11 Jan 2026 Synthetic school support/ });
    expect(supportButton).toBeVisible();
    expect(supportButton).not.toHaveAttribute("href");
    expect(source.id).not.toBe("");
    expect(screen.queryByRole("button", { name: /^T1.*Synthetic medication before/ })).not.toBeInTheDocument();
    fireEvent.click(within(source as HTMLElement).getByRole("button", { name: /^Source for Synthetic school support/ }));
    expect(within(source as HTMLElement).getByText(/source-support/)).toBeInTheDocument();
    expect(container.querySelector('[data-treatment-date="2026-01-11"]')!.textContent).toContain("T2 + 1");
    fireEvent.focus(supportButton);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Synthetic school support");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Synthetic medication inside");
  });

  it("lets the reader hide one rater without losing another rater or the source table", () => {
    currentState.measurementResults = [
      result("a1", "2026-01-01", 0), result("a2", "2026-01-21", 2),
      result("b", "2026-01-11", 1, { raterKey: "caregiver-b", raterLabel: "Caregiver B" }),
    ];
    const { container } = renderChart();
    const caregiver = screen.getByRole("button", { name: "Hide Caregiver A for Domain a" });
    fireEvent.click(caregiver);
    expect(caregiver).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelector('[data-rater-series$="caregiver-a"]')).toBeNull();
    expect(container.querySelector('[data-rater-series$="caregiver-b"]')).not.toBeNull();
    fireEvent.click(screen.getByText("View accessible data table and provenance"));
    const table = screen.getByRole("table");
    expect(within(table).getByText("0.00")).toBeInTheDocument();
    expect(within(table).getByText("a1")).toBeInTheDocument();
    expect(within(table).getAllByText("Caregiver A")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Hide Caregiver B for Domain a" }));
    expect(screen.getByRole("status")).toHaveTextContent("No people selected");
    fireEvent.click(screen.getByRole("button", { name: "Show Caregiver A for Domain a" }));
    expect(container.querySelector('[data-rater-series$="caregiver-a"]')).not.toBeNull();
  });

  it("plots an observed zero and a lone observation without inventing values for missing responses", () => {
    currentState.measurementResults = [
      result("zero", "2026-01-11", 0), result("missing", "2026-01-11", 0, { values: {} }),
      result("non-finite", "2026-01-11", Number.NaN),
    ];
    currentState.medicationEvents = [medication("same-date", "2026-01-11")];
    const { container } = renderChart();
    expect(container.querySelectorAll("[data-measurement-date]")).toHaveLength(1);
    expect(container.querySelectorAll("polyline")).toHaveLength(0);
    expect(screen.getByText("Caregiver A: 0.00")).toBeInTheDocument();
    expect(screen.getByText(/One observation is shown as a point/)).toBeInTheDocument();
    const point = container.querySelector('[data-measurement-value="0"]')!;
    const treatmentX = Number(container.querySelector('[data-treatment-date="2026-01-11"] circle')!.getAttribute("cx"));
    expect(xOfPoint(point)).toBe(treatmentX);
    expect(Number.isFinite(treatmentX)).toBe(true);
  });

  it("keeps treatment history available when no numeric measurements have been recorded", () => {
    currentState.measurementResults = [result("missing", "2026-01-11", 0, { values: {} })];
    currentState.medicationEvents = [medication("history", "2026-01-11")];
    const { container } = renderChart();
    expect(screen.getByText("No trajectory to show yet")).toBeInTheDocument();
    expect(screen.getByText("Synthetic medication history: Started")).toBeInTheDocument();
    expect(screen.queryByText("Outside chart dates")).not.toBeInTheDocument();
    expect(container.querySelector("[data-compatible-key]")).toBeNull();
  });

  it("uses the supplied filtered series with their full history and original sources", () => {
    currentState.measurementResults = [
      result("earlier-source", "2026-01-01", 1), result("latest-source", "2026-01-21", 2),
      result("other-rater", "2026-01-11", 3, { raterKey: "caregiver-b", raterLabel: "Caregiver B" }),
      result("other-domain", "2026-01-11", 4, { values: { domain_b: 4 } }),
    ];
    const supplied = measurementSeries(currentState.measurementResults).filter((series) => series.key.endsWith("domain_a|parent|caregiver-a"));
    const { container } = render(<ConsolidatedMeasurementTrajectories patientId={patientId} series={supplied} defaultExpanded headingLevel={3} />);
    expect(screen.getByRole("heading", { name: "Measurements over time", level: 3 })).toBeInTheDocument();
    expect(container.querySelectorAll("[data-compatible-key]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-rater-series]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-measurement-date]")).toHaveLength(2);
    expect(container.querySelector('[data-measurement-date="2026-01-01"]')).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Caregiver B/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("View accessible data table and provenance"));
    expect(screen.getByText("earlier-source")).toBeInTheDocument();
    expect(screen.getByText("latest-source")).toBeInTheDocument();
  });

  it("respects an empty supplied filter result instead of restoring unfiltered state results", () => {
    currentState.measurementResults = [result("unmatched", "2026-01-11", 1)];
    const { container } = render(<ConsolidatedMeasurementTrajectories patientId={patientId} series={[]} defaultExpanded />);
    expect(container.querySelector("[data-compatible-key]")).toBeNull();
    expect(screen.getByText("No trajectory to show yet")).toBeInTheDocument();
  });

  it("renders plots directly in embedded mode and keeps details available on request", () => {
    currentState.measurementResults = [result("first", "2026-01-01", 1), result("last", "2026-01-21", 2)];
    currentState.medicationEvents = [medication("inside", "2026-01-11")];
    const { container } = render(<ConsolidatedMeasurementTrajectories patientId={patientId} embedded />);
    expect(screen.getByRole("heading", { name: "Measurements over time", level: 3 })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Synthetic Measure Domain a trajectories/ })).toBeVisible();
    expect(container.querySelector('[data-treatment-date="2026-01-11"]')).toBeVisible();
    expect(screen.queryByText("Show trajectories with treatment context")).not.toBeInTheDocument();
    expect(screen.getByText("View accessible data table and provenance").closest("details")).not.toHaveAttribute("open");
  });

  it("preserves rater colours and markers when shared filters hide another person", () => {
    currentState.measurementResults = [
      result("a", "2026-01-01", 1),
      result("b", "2026-01-11", 2, { raterKey: "caregiver-b", raterLabel: "Caregiver B" }),
    ];
    const allSeries = measurementSeries(currentState.measurementResults);
    const { container, rerender } = render(<ConsolidatedMeasurementTrajectories patientId={patientId} series={allSeries} embedded />);
    const original = container.querySelector('[data-rater-series$="caregiver-b"] circle, [data-rater-series$="caregiver-b"] rect')!;
    const identity = { shape: original.tagName, fill: original.getAttribute("fill"), transform: original.getAttribute("transform") };
    rerender(<ConsolidatedMeasurementTrajectories patientId={patientId} series={allSeries.filter((series) => series.key.endsWith("caregiver-b"))} embedded />);
    const filtered = container.querySelector('[data-rater-series$="caregiver-b"] circle, [data-rater-series$="caregiver-b"] rect')!;
    expect(filtered.tagName).toBe(identity.shape);
    expect(filtered.getAttribute("fill")).toBe(identity.fill);
    expect(filtered.getAttribute("transform")).toBe(identity.transform);
    expect(screen.queryByRole("button", { name: /Caregiver A/ })).not.toBeInTheDocument();
  });

  it("renders a result-row chart without a second heading or latest-value block and uses shared context dates", () => {
    currentState.measurementResults = [
      result("a", "2026-01-11", 0),
      result("b", "2026-01-11", 2, { raterKey: "caregiver-b", raterLabel: "Caregiver B" }),
      result("context-first", "2026-01-01", 1, { values: { domain_b: 1 } }),
      result("context-last", "2026-01-21", 2, { values: { domain_b: 2 } }),
    ];
    currentState.medicationEvents = [medication("inside", "2026-01-11")];
    const contextSeries = measurementSeries(currentState.measurementResults);
    const group = contextSeries.filter((series) => series.key.includes("|domain_a|"));
    const { container } = render(<CombinedMeasurementResultChart patientId={patientId} series={group} contextSeries={contextSeries} />);
    expect(screen.queryByRole("heading", { name: "Measurements over time" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Synthetic Measure: Domain a/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Caregiver A: 0.00")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide Caregiver A for Domain a" })).toHaveTextContent("Caregiver A");
    expect(container.querySelectorAll("[data-compatible-key]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-measurement-date]")).toHaveLength(2);
    expect(container.querySelectorAll("polyline")).toHaveLength(0);
    const pointX = xOfPoint(container.querySelector('[data-measurement-value="0"]')!);
    const lane = container.querySelector('[data-treatment-date="2026-01-11"]')!;
    expect(Number(lane.querySelector("circle")!.getAttribute("cx"))).toBe(pointX);
    expect(pointX).toBe((Number(lane.parentElement!.querySelector("line")!.getAttribute("x1")) + Number(lane.parentElement!.querySelector("line")!.getAttribute("x2"))) / 2);
    const recordDisclosure = screen.getByText("View treatment records and sources").closest("details")!;
    expect(recordDisclosure).not.toHaveAttribute("open");
    const hash = window.location.hash;
    const animationFrame = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    fireEvent.click(screen.getByRole("button", { name: "T1 11 Jan 2026 Synthetic medication inside: Started" }));
    animationFrame.mockRestore();
    expect(recordDisclosure).not.toHaveAttribute("open");
    const modal = screen.getByRole("dialog", { name: "Synthetic medication inside: Started" });
    expect(window.location.hash).toBe(hash);
    fireEvent.click(within(modal).getByRole("button", { name: /^Source for Synthetic medication inside/ }));
    expect(within(modal).getByText(/source-inside/)).toBeInTheDocument();
  });

  it("keeps the treatment lane and plot aligned when either scrolls without moving provenance or another result row", () => {
    currentState.measurementResults = [result("first", "2026-01-01", 0), result("last", "2026-01-21", 2)];
    currentState.medicationEvents = [medication("inside", "2026-01-11")];
    const series = measurementSeries(currentState.measurementResults);
    const { container } = render(<>
      <CombinedMeasurementResultChart patientId={patientId} series={series} />
      <CombinedMeasurementResultChart patientId={patientId} series={series} />
    </>);
    const rows = container.querySelectorAll<HTMLElement>('[data-ui="combined-measurement-result-chart"]');
    const lane = within(rows[0]).getByRole("region", { name: "Scrollable treatment timeline" });
    const plot = within(rows[0]).getByRole("region", { name: "Scrollable chart for Domain a" });
    const otherLane = within(rows[1]).getByRole("region", { name: "Scrollable treatment timeline" });
    const provenance = rows[0].querySelector("table")!.parentElement!;
    provenance.scrollLeft = 12;
    const hash = window.location.hash;

    fireEvent.scroll(lane, { target: { scrollLeft: 144 } });
    expect(plot.scrollLeft).toBe(144);
    expect(provenance.scrollLeft).toBe(12);
    expect(otherLane.scrollLeft).toBe(0);

    fireEvent.scroll(plot, { target: { scrollLeft: 48 } });
    expect(lane.scrollLeft).toBe(48);
    fireEvent.scroll(provenance, { target: { scrollLeft: 24 } });
    expect(lane.scrollLeft).toBe(48);
    expect(plot.scrollLeft).toBe(48);
    expect(window.location.hash).toBe(hash);
  });
});
