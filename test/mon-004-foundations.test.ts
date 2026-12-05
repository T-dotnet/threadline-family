import { describe, expect, it } from "vitest";
import { authoritativeNextReviewDate, careState, displayGoalProgress, effectiveGoalStatus } from "../src/domain/thread-chapters";
import type { DemoState, PersonalisedGoal } from "../src/domain/model";
import { prepareReview } from "../src/domain/review";

const goal: PersonalisedGoal = { id: "goal-1", patientId: "patient-1", title: "Morning routine", description: "", ownerType: "family_defined", measurementType: "numeric", unit: "mornings", targetDate: null, status: "active", sourceKind: "test", sourceRecordKey: "goal-1" };

describe("MON-004 foundations", () => {
  it("uses only the stored patient next review date", () => {
    expect(authoritativeNextReviewDate({ nextReviewDate: "2027-02-28" })).toBe("2027-02-28");
    expect(authoritativeNextReviewDate({ nextReviewDate: null })).toBeNull();
  });

  it("derives connected care from active relationships rather than the patient mode", () => {
    const state = fixture();
    state.relationships.push({ id: "rel-1", patientId: "patient-1", userId: "clinician-1", displayName: "Dr Lin", role: "lead_clinician", status: "active", createdAt: "2026-01-01" });
    expect(careState(state, "patient-1")).toEqual({ kind: "connected", clinicianName: "Dr Lin" });
    state.relationships[0].status = "revoked";
    expect(careState(state, "patient-1")).toEqual({ kind: "independent" });
  });

  it("renders legacy counts and new numeric values with units", () => {
    const base = { id: "progress-1", goalId: goal.id, patientId: goal.patientId, observedOn: "2026-11-30", note: "", sourceKind: "test", sourceRecordKey: "progress-1" };
    expect(displayGoalProgress(goal, { ...base, value: { count: 2 } }).primary).toBe("2 mornings");
    expect(displayGoalProgress(goal, { ...base, value: { kind: "numeric", value: 1.5 } }).primary).toBe("1.5 mornings");
    expect(displayGoalProgress(goal, { ...base, value: { unknown: true } }).primary).toBe("Update recorded on 2026-11-30");
  });

  it("uses the latest append-only lifecycle event without altering the goal", () => {
    const state = fixture();
    state.personalisedGoals = [goal];
    state.goalStatusEvents = [{ id: "event-1", goalId: goal.id, patientId: goal.patientId, fromStatus: "active", toStatus: "achieved", reason: "Completed", actorId: "family-1", createdAt: "2026-11-30T01:00:00Z" }];
    expect(effectiveGoalStatus(state, goal)).toBe("achieved");
    expect(goal.status).toBe("active");
  });

  it("starts clinical review contribution lines with a capital letter", () => {
    const state = fixture();
    state.measurementResults = [{ id: "result-1", sessionId: "session-1", patientId: "patient-1", instrumentKey: "swan", instrumentVersion: "1", scoringKey: "mean", scoringVersion: "1", observedOn: "2026-11-30", informant: "parent", raterKey: "parent-1", raterLabel: "parent", values: { attention: 1 }, answeredCounts: { attention: 1 }, calculationProvenance: {}, sourceKind: "collected" }];
    expect(prepareReview(state, "patient-1").facts[0].statement).toMatch(/^Parent contribution recorded/);
  });
});

function fixture(): DemoState {
  return {
    schemaVersion: 1, currentUserId: null, users: [], patients: [{ id: "patient-1", givenName: "Anika", age: 9, dateOfBirth: null, growthReferenceSex: null, label: "Synthetic patient", mode: "family_independent", nextReviewDate: null, createdAt: "2026-01-01" }], relationships: [], actions: [], timeline: [], measurementRequests: [], measurementProfiles: [], measurementPlans: [], measurementPlanVersions: [], measurementPlanItems: [], reminderDeliveries: [], reminderPreferences: [], evidenceImports: [], evidenceImportItems: [], measurementImports: [], instrumentDefinitions: [], measurementSessions: [], measurementResults: [], measurementBaselines: [], instrumentCatalogue: [], instrumentLicenses: [], instrumentUsage: [], clinicalReviews: [], medicationEvents: [], interventionEvents: [], tolerabilityObservations: [], physicalHealthMeasurements: [], sleepRecords: [], sleepObservations: [], sleepLayerActivations: [], sleepDiaryEntries: [], checkInBudgetConfigurations: [], checkInBundles: [], checkInBundleItems: [], childParticipationProfiles: [], childStructuredContributions: [], careModeTransitions: [], clinicalReferenceConfigurations: [], threadConnectionRequests: [], productConnections: [], receivedThreadItems: [], threadActivity: [], clinicalInformationRecords: [], careActivityRecords: [], physicalMonitoringRequirements: [], patientDocuments: [], personalisedGoals: [], goalProgress: [], strengthReflections: [], everydayObservations: [], measurementResultCorrections: [], reviewConfigurations: [], reviewInstances: [], reviewSections: [], carePlanVersions: [], reviewReports: [], reportDeliveryRecords: [], evidenceReferences: [], evidenceFeatures: [], evidenceMappings: [], contextualExplanations: [], evidenceReviewQuestions: [], evidenceSuggestions: [], careCommunicationThreads: [], careCommunicationEntries: [], clinicalResources: [], resourceShares: [], reportTemplates: [], communicationTemplates: [], communicationSettings: null, notificationPreferences: [], communicationDeliveryContacts: [], communicationEvents: [], communicationAttempts: [], syntheticProviderDirectory: [], secureMessages: [], secureMessageAttempts: [], secureAcknowledgements: [], auditEvents: [], practices: [], pendingClinicians: [], patientInvitations: [], accountClosureRequests: [], platformOperations: { organisationInvitations: [], sessions: [], metrics: [], health: [], supportRequests: [], governanceConfiguration: null, entitlements: [], identityProviders: [], incidents: [], availabilityAlerts: [], recoveryVerifications: [], correctionRequests: [] },
  };
}
