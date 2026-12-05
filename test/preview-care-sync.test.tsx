import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoProvider, useDemo } from "../preview/ux/use-demo";
import { PREVIEW_STORAGE_KEY } from "../preview/ux/shared-state";
import { familySharedReports } from "../src/domain/family-understanding";
import { scoreResponses } from "../src/domain/instrument";

const patientId = "ux-client-anika";
const otherPatientId = "ux-client-noah";
let accounts: Record<string, any>;

function Probe({ name }: { name: string }) {
  accounts[name] = useDemo();
  return null;
}

function mountRole(name: string, role: "family" | "clinician") {
  window.history.replaceState(null, "", `/?view=${role}#/home`);
  return render(<DemoProvider><Probe name={name} /></DemoProvider>);
}

async function change<T>(operation: () => Promise<T>): Promise<T> {
  let value!: T;
  await act(async () => {
    const pending = operation();
    await vi.runAllTimersAsync();
    value = await pending;
  });
  return value;
}

beforeEach(() => {
  accounts = {};
  vi.useFakeTimers();
  mountRole("clinician", "clinician");
  mountRole("family", "family");
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Connected local preview care records", () => {
  it("returns an issued questionnaire and exact versioned answers to the clinician, including after a family reload", async () => {
    const definition = accounts.clinician.state.instrumentDefinitions.find((item: any) => item.isActive && item.definition.eligibleInformants.includes("parent"));
    expect(definition).toBeDefined();
    const requestId = await change(() => accounts.clinician.issueMeasurementRequest({ patientId, definitionId: definition.id, informant: "parent", requestKind: "ad_hoc", dueDate: "2026-12-11" }));
    expect(accounts.family.state.measurementRequests.find((item: any) => item.id === requestId)).toMatchObject({ instrumentVersion: definition.version, status: "issued", patientId });
    expect(accounts.family.user.role).toBe("family");
    expect(accounts.clinician.user.role).toBe("clinician");

    const sessionId = await change(() => accounts.family.startMeasurementSession(patientId, requestId, "parent"));
    await expect(accounts.family.submitMeasurementSession(sessionId, "2026-12-04")).rejects.toThrow();
    expect(accounts.clinician.state.measurementRequests.find((item: any) => item.id === requestId).status).toBe("in_progress");
    const firstItem = definition.definition.items[0];
    const firstValue = firstItem.options[0].value;
    await change(() => accounts.family.saveMeasurementResponse(sessionId, firstItem.key, "answered", firstValue));
    const reloaded = mountRole("reloadedFamily", "family");
    expect(accounts.reloadedFamily.state.measurementSessions.find((item: any) => item.id === sessionId).responses).toEqual([expect.objectContaining({ itemKey: firstItem.key, state: "answered", rawValue: firstValue })]);
    expect(await change(() => accounts.reloadedFamily.startMeasurementSession(patientId, requestId, "parent"))).toBe(sessionId);

    for (const item of definition.definition.items.slice(1)) {
      await change(() => accounts.reloadedFamily.saveMeasurementResponse(sessionId, item.key, "answered", item.options[0].value));
    }
    await change(() => accounts.reloadedFamily.submitMeasurementSession(sessionId, "2026-12-04"));
    const session = accounts.clinician.state.measurementSessions.find((item: any) => item.id === sessionId);
    const result = accounts.clinician.state.measurementResults.find((item: any) => item.sessionId === sessionId);
    expect(session).toMatchObject({ status: "submitted", contributorId: "ux-family", instrumentVersion: definition.version });
    expect(session.responses).toHaveLength(definition.definition.items.length);
    expect(result).toMatchObject({ patientId, informant: "parent", instrumentVersion: definition.version, observedOn: "2026-12-04", raterKey: "ux-family" });
    expect(result.values).toEqual(scoreResponses(definition.definition, session.definitionHash, session.responses).values);
    expect(accounts.clinician.state.measurementRequests.find((item: any) => item.id === requestId).status).toBe("completed");
    reloaded.unmount();
  });

  it("feeds clinician request changes to the family and prevents the family from issuing requests", async () => {
    const definition = accounts.clinician.state.instrumentDefinitions.find((item: any) => item.isActive && item.definition.eligibleInformants.includes("parent"));
    const input = { patientId, definitionId: definition.id, informant: "parent", requestKind: "ad_hoc", dueDate: "2026-12-11" };
    await expect(accounts.family.issueMeasurementRequest(input)).rejects.toThrow();
    const requestId = await change(() => accounts.clinician.issueMeasurementRequest(input));
    await change(() => accounts.clinician.rescheduleMeasurementRequest(requestId, "2026-12-12"));
    expect(accounts.family.state.measurementRequests.find((item: any) => item.id === requestId)).toMatchObject({ dueDate: "2026-12-12", status: "issued" });
    const sessionId = await change(() => accounts.family.startMeasurementSession(patientId, requestId, "parent"));
    for (const item of definition.definition.items) {
      await change(() => accounts.family.saveMeasurementResponse(sessionId, item.key, "answered", item.options[0].value));
    }
    const savedDraft = structuredClone(accounts.family.state.measurementSessions.find((item: any) => item.id === sessionId));
    await change(() => accounts.clinician.cancelMeasurementRequest(requestId));
    expect(accounts.family.state.measurementRequests.find((item: any) => item.id === requestId).status).toBe("cancelled");
    await expect(accounts.family.startMeasurementSession(patientId, requestId, "parent")).rejects.toThrow();
    const firstItem = definition.definition.items[0];
    await expect(accounts.family.saveMeasurementResponse(sessionId, firstItem.key, "answered", firstItem.options.at(-1).value)).rejects.toThrow();
    await expect(accounts.family.submitMeasurementSession(sessionId, "2026-12-04")).rejects.toThrow();
    expect(accounts.clinician.state.measurementRequests.find((item: any) => item.id === requestId).status).toBe("cancelled");
    expect(accounts.family.state.measurementSessions.find((item: any) => item.id === sessionId)).toEqual(savedDraft);
    expect(accounts.clinician.state.measurementResults.some((item: any) => item.sessionId === sessionId)).toBe(false);
  });

  it("shares family observations and clinician goals without changing either tab's role", async () => {
    await change(() => accounts.family.recordObservation({ patientId, observationDate: "2026-12-04", category: "everyday", observation: "A synthetic family observation for the connected preview.", informant: "parent" }));
    expect(accounts.clinician.state.everydayObservations).toContainEqual(expect.objectContaining({ patientId, observation: "A synthetic family observation for the connected preview.", informant: "parent" }));
    const goalId = await change(() => accounts.clinician.createPersonalisedGoal({ patientId, title: "Connected preview goal", description: "Synthetic interaction verification", measurementType: "numeric", unit: "updates", targetDate: null }));
    expect(accounts.family.state.personalisedGoals).toContainEqual(expect.objectContaining({ id: goalId, ownerType: "clinician_agreed" }));
    await change(() => accounts.family.recordGoalProgress({ goalId, observedOn: "2026-12-04", value: { kind: "numeric", value: 2 }, note: "Two synthetic updates." }));
    expect(accounts.clinician.state.goalProgress).toContainEqual(expect.objectContaining({ goalId, patientId, note: "Two synthetic updates." }));
    expect(accounts.clinician.user.role).toBe("clinician");
    expect(accounts.family.user.role).toBe("family");
  });

  it("keeps updates on the goal's own patient and rejects a family write to another child", async () => {
    const goalId = await change(() => accounts.clinician.createPersonalisedGoal({ patientId: otherPatientId, title: "Other child's synthetic goal", description: "Patient scope verification", measurementType: "qualitative", unit: "", targetDate: null }));
    await change(() => accounts.clinician.recordGoalProgress({ goalId, observedOn: "2026-12-04", value: { kind: "qualitative", value: "recorded" }, note: "Noah's synthetic update." }));
    expect(accounts.clinician.state.goalProgress).toContainEqual(expect.objectContaining({ goalId, patientId: otherPatientId }));
    await expect(accounts.family.recordGoalProgress({ goalId, observedOn: "2026-12-04", value: { kind: "qualitative", value: "recorded" }, note: "Unavailable child" })).rejects.toThrow();
    await expect(accounts.family.startMeasurementSession(otherPatientId, "missing-request", "parent")).rejects.toThrow();
    expect(accounts.family.store.patientForUser(accounts.family.state, otherPatientId)).toBeUndefined();
    expect(accounts.clinician.state.goalProgress.filter((item: any) => item.goalId === goalId)).toHaveLength(1);
  });

  it("feeds task completion back to the clinician and retains it through refresh", async () => {
    await change(() => accounts.family.completeAction("ux-task-1"));
    expect(accounts.clinician.state.actions.find((item: any) => item.id === "ux-task-1").status).toBe("complete");
    const refreshed = mountRole("refreshedClinician", "clinician");
    expect(accounts.refreshedClinician.state.actions.find((item: any) => item.id === "ux-task-1").status).toBe("complete");
    refreshed.unmount();
  });

  it("shows only deliberately shared family reports and removes a revoked report in the other view", async () => {
    const report = accounts.clinician.state.reviewReports.find((item: any) => item.audience === "family" && item.status === "approved" && item.sharingStatus === "withheld");
    expect(familySharedReports(accounts.family.state, patientId).some((item) => item.id === report.id)).toBe(false);
    await change(() => accounts.clinician.shareFamilyReviewReport(report.id, false));
    expect(familySharedReports(accounts.family.state, patientId).some((item) => item.id === report.id)).toBe(true);
    expect(familySharedReports(accounts.family.state, patientId).every((item) => item.audience === "family")).toBe(true);
    await change(() => accounts.clinician.revokeReviewReport(report.id, "Synthetic verification withdrawal"));
    expect(familySharedReports(accounts.family.state, patientId).some((item) => item.id === report.id)).toBe(false);
    await expect(accounts.family.shareFamilyReviewReport(report.id, false)).rejects.toThrow();
  });

  it("reads the latest saved state before writing and receives cross-tab storage changes", async () => {
    await change(() => accounts.family.recordStrength({ patientId, category: "strength", reflection: "Synthetic shared starting record", observedOn: "2026-12-04", informant: "parent" }));
    const envelope = JSON.parse(window.localStorage.getItem(PREVIEW_STORAGE_KEY)!);
    envelope.revision += 1;
    envelope.state.everydayObservations.push({ id: "external-preview-observation", patientId, observation: "Saved by the other tab", observationDate: "2026-12-04", informant: "parent" });
    window.localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(envelope));
    await change(() => accounts.family.recordStrength({ patientId, category: "strength", reflection: "Written from a stale tab", observedOn: "2026-12-04", informant: "parent" }));
    expect(accounts.clinician.state.everydayObservations).toContainEqual(expect.objectContaining({ id: "external-preview-observation" }));

    const external = JSON.parse(window.localStorage.getItem(PREVIEW_STORAGE_KEY)!);
    external.revision += 1;
    external.state.personalisedGoals.push({ id: "external-preview-goal", patientId, title: "A goal from another tab" });
    const newValue = JSON.stringify(external);
    window.localStorage.setItem(PREVIEW_STORAGE_KEY, newValue);
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: PREVIEW_STORAGE_KEY, newValue, storageArea: window.localStorage })));
    expect(accounts.family.state.personalisedGoals).toContainEqual(expect.objectContaining({ id: "external-preview-goal" }));
    expect(accounts.clinician.state.personalisedGoals).toContainEqual(expect.objectContaining({ id: "external-preview-goal" }));
  });

  it("rejects an unsaved completion when browser storage fails", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Synthetic storage quota failure", "QuotaExceededError"); });
    await expect(accounts.family.completeAction("ux-task-1")).rejects.toThrow(/quota/i);
    expect(accounts.family.state.actions.find((item: any) => item.id === "ux-task-1").status).toBe("open");
    expect(accounts.clinician.state.actions.find((item: any) => item.id === "ux-task-1").status).toBe("open");
  });
});


it("withdraws local family access while preserving account settings and historical records", async () => {
  const count = accounts.family.state.personalisedGoals.length;
  await change(() => accounts.family.recordConsentEvent({ patientId, purpose: "care_team_access", decision: "withdrawn" }));
  expect(accounts.family.store.accessiblePatients(accounts.family.state)).toEqual([]);
  await expect(accounts.family.createPersonalisedGoal({ patientId, title: "Unavailable" })).rejects.toThrow("withdrawn");
  await expect(accounts.family.exportPatientRecord(patientId)).rejects.toThrow("withdrawn");
  await change(() => accounts.family.updateOwnProfile({ displayName: "Family account", phone: "" }));
  expect(accounts.family.user.displayName).toBe("Family account");
  expect(accounts.family.state.personalisedGoals).toHaveLength(count);
});
