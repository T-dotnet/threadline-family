import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PatientEvidencePanel } from "../src/app/PatientEvidencePanel";
import { initialDemoState } from "../src/data/fixtures";
import type { MeasurementResult } from "../src/domain/model";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
const patientId = "date-search-child";

function result(id: string, rater: string, date: string, value: number, instrumentKey = "interface_fixture", domain = "interface_field"): MeasurementResult {
  return { id, sessionId: `session-${id}`, patientId, instrumentKey, instrumentVersion: "1", informant: "parent", observedOn: date,
    scoringKey: "interface_fixture", scoringVersion: "1", values: { [domain]: value }, answeredCounts: { [domain]: 1 },
    calculationProvenance: { syntheticInterfaceFixture: true }, sourceKind: "collected", raterKey: rater,
    raterLabel: rater === "parent-a" ? "Caregiver A" : "Caregiver B" };
}

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId }];
  state.measurementResults = [];
  state.measurementImports = [];
  state.measurementSessions = [];
  state.measurementRequests = [];
  state.evidenceImports = [];
  state.evidenceImportItems = [];
  state.medicationEvents = [];
  state.interventionEvents = [];
  hook = { state, user: { id: "date-search-clinician", role: "clinician", status: "approved" } };
});

function search(value: string) { fireEvent.change(screen.getByRole("searchbox", { name: "Search results" }), { target: { value } }); }
function resultsList() { return screen.getByRole("list", { name: "Latest measurement results" }); }

describe("Results search across recorded observation dates", () => {
  it("finds an older human-readable date while keeping the latest zero, all history, and the complete chart", () => {
    hook.state.measurementResults = [result("a-old", "parent-a", "2026-11-05", 2), result("a-latest", "parent-a", "2026-12-01", 0)];
    render(<PatientEvidencePanel patientId={patientId} />);
    search("  5   NOV 2026  ");
    expect(screen.queryByRole("heading", { name: "No matching results" })).not.toBeInTheDocument();
    const row = within(resultsList()).getByRole("article", { name: "interface field, Caregiver A" });
    expect(row).toHaveTextContent("Latest value: 0");
    expect(row.querySelector("time")).toHaveAttribute("datetime", "2026-12-01");
    fireEvent.click(within(row).getByRole("button", { name: "History for interface field, Caregiver A" }));
    const table = within(row).getByRole("table", { name: "Measurements over time for interface field, Caregiver A" });
    expect(within(table).getByRole("cell", { name: "0" })).toBeVisible();
    expect(within(table).getByRole("cell", { name: "2" })).toBeVisible();
    expect(table).toHaveTextContent("1 Dec 2026");
    expect(table).toHaveTextContent("5 Nov 2026");
    expect(within(resultsList()).getByRole("img", { name: /trajectories from 5 Nov 2026 to 1 Dec 2026/ })).toBeVisible();
  });

  it("finds older ISO dates for every compatible reporter and composes correctly with measure/person filters", () => {
    hook.state.measurementResults = [
      result("a-old", "parent-a", "2026-11-05", 2), result("a-latest", "parent-a", "2026-12-01", 0),
      result("b-old", "parent-b", "2026-11-05", 3), result("b-latest", "parent-b", "2026-11-30", 4),
      result("other-old", "parent-b", "2026-11-05", 6, "another_fixture"), result("other-latest", "parent-b", "2026-11-29", 7, "another_fixture"),
    ];
    render(<PatientEvidencePanel patientId={patientId} />);
    search("2026-11-05");
    const initial = within(resultsList()).getAllByRole("article");
    expect(initial).toHaveLength(3);
    expect(within(initial[0].closest("li")!).getAllByRole("article")).toHaveLength(2);
    fireEvent.change(screen.getByRole("combobox", { name: "Measure" }), { target: { value: "interface_fixture" } });
    expect(within(resultsList()).getAllByRole("article")).toHaveLength(2);
    fireEvent.change(screen.getByRole("combobox", { name: "Person reporting" }), { target: { value: JSON.stringify(["parent", "parent-b"]) } });
    expect(within(resultsList()).getAllByRole("article")).toHaveLength(1);
    const row = within(resultsList()).getByRole("article", { name: "interface field, Caregiver B" });
    expect(row).toHaveTextContent("Latest value: 4");
    expect(within(resultsList()).getByRole("img", { name: /trajectories from 5 Nov 2026 to 30 Nov 2026/ })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("searchbox", { name: "Search results" })).toHaveValue("");
    expect(within(resultsList()).getAllByRole("article")).toHaveLength(3);
  });

  it("excludes another patient's dates while retaining latest-date search", () => {
    hook.state.measurementResults = [result("own", "parent-a", "2026-12-01", 0), { ...result("foreign-old", "parent-b", "2026-06-08", 99), patientId: "another-child" }, { ...result("foreign-new", "parent-b", "2026-12-01", 100), patientId: "another-child" }];
    render(<PatientEvidencePanel patientId={patientId} />);
    search("2026-06-08");
    expect(screen.getByRole("heading", { name: "No matching results" })).toBeVisible();
    expect(screen.queryByRole("list", { name: "Latest measurement results" })).not.toBeInTheDocument();
    search("2026-12-01");
    expect(within(resultsList()).getAllByRole("article")).toHaveLength(1);
    expect(resultsList()).not.toHaveTextContent("99");
    expect(resultsList()).not.toHaveTextContent("100");
  });

  it("keeps compatible reporters together through pagination when searching an older date", () => {
    hook.state.measurementResults = Array.from({ length: 8 }, (_, index) => [
      result(`a-old-${index}`, "parent-a", "2026-11-05", index, "interface_fixture", `field_${index}`),
      result(`a-new-${index}`, "parent-a", "2026-12-01", index + 1, "interface_fixture", `field_${index}`),
      result(`b-old-${index}`, "parent-b", "2026-11-05", index, "interface_fixture", `field_${index}`),
      result(`b-new-${index}`, "parent-b", "2026-11-30", index + 2, "interface_fixture", `field_${index}`),
    ]).flat();
    render(<PatientEvidencePanel patientId={patientId} />);
    search("5 Nov 2026");
    expect(within(resultsList()).getAllByRole("listitem")).toHaveLength(6);
    expect(within(resultsList()).getAllByRole("article")).toHaveLength(12);
    fireEvent.click(screen.getByRole("button", { name: "Show all 16 results" }));
    const groups = within(resultsList()).getAllByRole("listitem");
    expect(groups).toHaveLength(8);
    for (const group of groups) expect(within(group).getAllByRole("article")).toHaveLength(2);
    expect(screen.getByRole("status")).toHaveTextContent("Showing 16 of 16 results");
  });
});
