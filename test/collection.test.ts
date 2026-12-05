import { describe, expect, it } from "vitest";
import { collectionReadiness, isOpenRequest, requestStatusLabel } from "../src/domain/collection";
import type { MeasurementRequest } from "../src/domain/model";

function request(id: string, respondent: MeasurementRequest["respondent"], status: MeasurementRequest["status"]): MeasurementRequest {
  return {
    id, patientId: "patient-priya", instrumentKey: "swan", instrumentVersion: "phenx-px121502",
    instrumentDefinitionId: "definition-swan", displayName: "SWAN Rating Scale", respondent, status,
    requestKind: "plan", planVersionId: "plan-version-1", dueDate: "2026-12-01", dueLabel: "Due 1 Dec",
    issuedAt: "2026-11-26T00:00:00Z", completedAt: status === "completed" ? "2026-11-27T00:00:00Z" : null,
  };
}

describe("collection readiness", () => {
  it("counts factual states without treating pending work as evidence", () => {
    const result = collectionReadiness([
      request("parent-complete", "parent", "completed"),
      request("teacher-overdue", "teacher", "overdue"),
      request("child-cancelled", "child", "cancelled"),
    ]);
    expect(result).toEqual({ received: 1, outstanding: 1, overdue: 1, responseRate: 50, responseRateDenominator: 2, missingInformants: ["teacher"] });
  });

  it("keeps all open lifecycle states visible", () => {
    for (const status of ["draft", "issued", "pending", "in_progress", "overdue"] as const) expect(isOpenRequest(request(status, "parent", status))).toBe(true);
    expect(isOpenRequest(request("done", "parent", "completed"))).toBe(false);
    expect(requestStatusLabel("in_progress")).toBe("In progress");
  });

  it("reports no response percentage until an invitation has been issued", () => {
    const result = collectionReadiness([request("draft", "parent", "draft")]);
    expect(result.responseRate).toBeNull();
    expect(result.responseRateDenominator).toBe(0);
  });
});
