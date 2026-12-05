import { describe, expect, it } from "vitest";
import { canAccessPatient, canManageCareTeam } from "../src/domain/access";
import { initialDemoState } from "../src/data/fixtures";

describe("patient-scoped access", () => {
  it("allows an active lead clinician to view and manage the care team", () => {
    const clinician = initialDemoState.users.find(({ id }) => id === "clinician-maya")!;
    expect(canAccessPatient(initialDemoState, clinician, "patient-priya")).toBe(true);
    expect(canManageCareTeam(initialDemoState, clinician, "patient-priya")).toBe(true);
  });

  it("allows an active guardian to view but not manage the care team", () => {
    const family = initialDemoState.users.find(({ id }) => id === "family-asha")!;
    expect(canAccessPatient(initialDemoState, family, "patient-priya")).toBe(true);
    expect(canManageCareTeam(initialDemoState, family, "patient-priya")).toBe(false);
  });

  it("denies a clinician without a care relationship", () => {
    const outsider = initialDemoState.users.find(({ id }) => id === "clinician-no-access")!;
    expect(canAccessPatient(initialDemoState, outsider, "patient-priya")).toBe(false);
    expect(canManageCareTeam(initialDemoState, outsider, "patient-priya")).toBe(false);
  });

  it("denies a revoked relationship", () => {
    const state = structuredClone(initialDemoState);
    state.relationships = state.relationships.map((relationship) =>
      relationship.userId === "clinician-maya" ? { ...relationship, status: "revoked" } : relationship,
    );
    const clinician = state.users.find(({ id }) => id === "clinician-maya")!;
    expect(canAccessPatient(state, clinician, "patient-priya")).toBe(false);
  });
});
