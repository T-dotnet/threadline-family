import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyQuestionnairesView } from "../src/app/FamilyQuestionnairesView";
import { initialDemoState } from "../src/data/fixtures";
import type { MeasurementRequest } from "../src/domain/model";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

const patientId = "patient-priya";
function request(id: string, additions: Partial<MeasurementRequest> = {}): MeasurementRequest {
  return {
    id, patientId, instrumentKey: "recorded-source", instrumentVersion: "source-version-3",
    instrumentDefinitionId: null, displayName: `Recorded request ${id}`, respondent: "parent", status: "completed",
    requestKind: "ad_hoc", planVersionId: null, dueDate: "2026-11-27", dueLabel: "Due 27 Nov",
    issuedAt: "2026-11-20T08:00:00Z", completedAt: "2026-12-02T09:30:00Z", ...additions,
  };
}

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  state.measurementRequests = [];
  state.measurementResults = [];
  state.measurementSessions = [];
  hook = { state, user: state.users.find((item) => item.role === "family") };
});

function history(requests: MeasurementRequest[]) {
  hook.state.measurementRequests = requests;
  render(<FamilyQuestionnairesView patientId={patientId} section="history" onOpenRequest={vi.fn()} onShowAll={vi.fn()} />);
  return within(screen.getByRole("list", { name: "Your questionnaires" }));
}
function row(id: string) {
  return within(screen.getByRole("heading", { name: `Recorded request ${id}` }).closest("li")!);
}

describe("Family previous-request metadata parity", () => {
  it("retains the original requested date independently of the later completion date", () => {
    history([request("completed")]);
    const previous = row("completed");
    expect(previous.getByText("Completed 2 Dec 2026")).toHaveAttribute("datetime", "2026-12-02T09:30:00Z");
    expect(previous.getByText("Requested for 27 Nov 2026")).toHaveAttribute("datetime", "2026-11-27");
    expect(previous.getAllByRole("time")).toHaveLength(2);
  });

  it.each([
    ["plan", "Scheduled"], ["ad_hoc", "One-off"], ["review", "Review"], ["family_initiated", "Family initiated"],
  ] as const)("preserves the recorded version and %s request kind", (requestKind, label) => {
    history([request(requestKind, { requestKind, instrumentVersion: `recorded-${requestKind}-version` })]);
    const previous = row(requestKind);
    fireEvent.click(previous.getByRole("button", { name: /^Open details:/ }));
    const version = previous.getByText(`Instrument version recorded-${requestKind}-version`);
    expect(version).toBeVisible();
    expect(previous.getByText(`${label} request`)).toBeVisible();

  });

  it("keeps a recorded due label when the source has no machine-readable due date", () => {
    history([request("label-only", { dueDate: null, dueLabel: "Due date not specified by source" })]);
    const previous = row("label-only");
    expect(previous.getByText("Due date not specified by source")).toBeVisible();
    expect(previous.getByText("Completed 2 Dec 2026")).toHaveAttribute("datetime", "2026-12-02T09:30:00Z");
    expect(previous.getAllByRole("time")).toHaveLength(1);
  });

  it("states missing due timing without treating the completion date as its due date", () => {
    history([request("unknown-due", { dueDate: null, dueLabel: "" })]);
    const previous = row("unknown-due");
    expect(previous.getByText("No due date recorded")).toBeVisible();
    expect(previous.queryByText("Requested for 2 Dec 2026")).not.toBeInTheDocument();
    expect(previous.getAllByRole("time")).toHaveLength(1);
  });

  it("preserves cancelled and expired request metadata without inventing a completion timestamp", () => {
    history([
      request("cancelled", { status: "cancelled", completedAt: null, requestKind: "plan", instrumentVersion: "original-plan-v2" }),
      request("expired", { status: "expired", completedAt: null, requestKind: "review", instrumentVersion: "original-review-v4" }),
    ]);
    for (const id of ["cancelled", "expired"]) {
      const previous = row(id);
      expect(previous.getByText("Requested for 27 Nov 2026")).toHaveAttribute("datetime", "2026-11-27");
      expect(previous.queryByText(/^Completed /)).not.toBeInTheDocument();
      expect(previous.getAllByRole("time")).toHaveLength(1);
    }
    fireEvent.click(row("cancelled").getByRole("button", { name: /^Open details:/ }));
    expect(row("cancelled").getByText("Instrument version original-plan-v2")).toBeVisible();
    fireEvent.click(row("expired").getByRole("button", { name: /^Open details:/ }));
    expect(row("expired").getByText("Instrument version original-review-v4")).toBeVisible();
  });
});
