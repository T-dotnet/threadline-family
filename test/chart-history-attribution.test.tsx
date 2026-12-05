import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { measurementSeries } from "../src/domain/longitudinal";
import type { DemoState, MeasurementResult } from "../src/domain/model";

let currentState: DemoState;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => ({ state: currentState }) }));
import { CombinedMeasurementResultChart, ConsolidatedMeasurementTrajectories } from "../src/app/ConsolidatedMeasurements";

const patientId = "synthetic-attribution-patient";

function result(id: string, observedOn: string, overrides: Partial<MeasurementResult> = {}): MeasurementResult {
  return {
    id, sessionId: `session-${id}`, patientId, observedOn,
    instrumentKey: "synthetic-measure", instrumentVersion: "fixture-v1",
    scoringKey: "synthetic-summary", scoringVersion: "fixture-v1",
    informant: "teacher", raterKey: "teacher-a", raterLabel: "Updated teacher label",
    values: { fixture_score: 1 }, answeredCounts: {}, calculationProvenance: {}, sourceKind: "collected",
    ...overrides,
  };
}

function renderChart(mode: "inline" | "legacy" = "inline") {
  return render(mode === "legacy"
    ? <ConsolidatedMeasurementTrajectories patientId={patientId} defaultExpanded />
    : <CombinedMeasurementResultChart patientId={patientId} series={measurementSeries(currentState.measurementResults)} />);
}

function openTable() {
  fireEvent.click(screen.getByText("View accessible data table and provenance"));
  return screen.getByRole("table");
}

function rowFor(table: HTMLElement, resultId: string) {
  return within(table).getByText(resultId).closest("tr")!;
}

describe("Historical reporter attribution in chart provenance", () => {
  beforeEach(() => {
    currentState = { ...initialDemoState, contextualExplanations: [], measurementResults: [], medicationEvents: [], interventionEvents: [] };
  });

  it.each(["inline", "legacy"] as const)("preserves each observation's recorded reporter label in the %s chart while the legend uses the latest name", (mode) => {
    currentState.measurementResults = [
      result("earlier-source", "2026-01-01", { raterLabel: "Class teacher", sourceKind: "historical_import", values: { fixture_score: 0 } }),
      result("latest-source", "2026-01-21"),
    ];
    renderChart(mode);
    expect(screen.getByRole("button", { name: "Hide Updated teacher label for Fixture score" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hide Class teacher for Fixture score" })).not.toBeInTheDocument();

    const table = openTable();
    const earlier = rowFor(table, "earlier-source");
    const latest = rowFor(table, "latest-source");
    expect(within(earlier).getByText("Class teacher")).toBeInTheDocument();
    expect(within(earlier).queryByText("Updated teacher label")).not.toBeInTheDocument();
    expect(within(earlier).getByText("Historical import")).toBeInTheDocument();
    expect(within(earlier).getByText("0.00")).toBeInTheDocument();
    expect(within(latest).getByText("Updated teacher label")).toBeInTheDocument();
    expect(within(latest).getByText("Collected in Threadline")).toBeInTheDocument();
    expect(within(earlier).getByText("Rater reference: teacher-a")).toBeInTheDocument();
    expect(within(latest).getByText("Rater reference: teacher-a")).toBeInTheDocument();
  });

  it.each([
    ["parent", "Caregiver"], ["child", "Youth"], ["teacher", "Teacher"], ["clinician", "Clinician"],
  ] as const)("uses the observation's %s role when its recorded label is absent", (informant, expectedRole) => {
    currentState.measurementResults = [
      result("unlabelled-source", "2026-01-01", { informant, raterLabel: undefined }),
      result("named-source", "2026-01-21", { informant }),
    ];
    renderChart();
    const table = openTable();
    expect(within(rowFor(table, "unlabelled-source")).getByText(expectedRole)).toBeInTheDocument();
    expect(within(rowFor(table, "unlabelled-source")).queryByText("Updated teacher label")).not.toBeInTheDocument();
    expect(within(rowFor(table, "named-source")).getByText("Updated teacher label")).toBeInTheDocument();
  });

  it("keeps generated legend disambiguation out of recorded attribution while preserving distinct rater references", () => {
    currentState.measurementResults = [
      result("reporter-a-source", "2026-01-01", { informant: "parent", raterKey: "caregiver-a", raterLabel: "Caregiver" }),
      result("reporter-b-source", "2026-01-21", { informant: "parent", raterKey: "caregiver-b", raterLabel: "Caregiver" }),
    ];
    renderChart();
    expect(screen.getByRole("button", { name: "Hide Caregiver (1) for Fixture score" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide Caregiver (2) for Fixture score" })).toBeInTheDocument();
    const table = openTable();
    expect(within(rowFor(table, "reporter-a-source")).getByText("Caregiver")).toBeInTheDocument();
    expect(within(rowFor(table, "reporter-b-source")).getByText("Caregiver")).toBeInTheDocument();
    expect(within(table).queryByText("Caregiver (1)")).not.toBeInTheDocument();
    expect(within(table).queryByText("Caregiver (2)")).not.toBeInTheDocument();
    expect(within(table).getByText("Rater reference: caregiver-a")).toBeInTheDocument();
    expect(within(table).getByText("Rater reference: caregiver-b")).toBeInTheDocument();
  });
});
