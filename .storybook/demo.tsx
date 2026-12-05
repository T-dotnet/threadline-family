import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { useDemo as useApplicationDemo } from "../src/app/use-demo";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState, DemoUser } from "../src/domain/model";

type DemoValue = ReturnType<typeof useApplicationDemo>;
export type PreviewRole = "clinician" | "family" | "admin" | "signed-out" | "pending" | "suspended";
const Context = createContext<DemoValue | null>(null);
export const patientId = "patient-priya";

export function makeStoryState(empty = false, familyActivity = false, sharingActivity = false, referenceSummary?: boolean): DemoState {
  const state = structuredClone(initialDemoState);
  state.currentUserId = "clinician-maya";
  state.goalStatusEvents ??= [];
  state.messageReadReceipts ??= [];
  state.evidenceReviewQuestions ??= [];
  state.clinicalInformationRecords ??= [];
  state.practices ??= [];
  state.pendingClinicians ??= [];
  state.communicationSettings = {
    provider: "smtp2go", environmentMode: "synthetic", productionDeliveryEnabled: false,
    emailProviderStatus: "unconfigured", smsProviderStatus: "unconfigured", australianProcessingStatus: "unconfirmed",
    senderDomain: "example.invalid", smsSenderId: "Preview", approvedRecipientAllowlist: [], dailySendLimit: 1,
    emailDailyLimit: 1, smsDailyLimit: 0, retryLimit: 1, timezone: "Australia/Adelaide", updatedAt: "2026-12-02T00:00:00Z",
  };
  state.contextualExplanations.push({
    key: "storybook-layout", title: "Source transparency preview", featureKey: "storybook-layout",
    rationale: "This preview demonstrates how source details appear on request.",
    plainLanguageRationale: "This is a layout example using synthetic content.",
    referenceIds: [], audiences: ["clinician", "family"], version: 1, reviewStatus: "draft",
    provenance: { source: "Storybook layout fixture" }, useCaseId: null,
    contextualQuestion: "How are source details displayed?", detailedRationale: "Layout example only.",
    evidenceStatus: ["UI fixture only"], limitations: ["No scientific or clinical claim."],
    designDecisions: ["Progressive disclosure"], mustNotSay: [], interfaceLocations: [], demoVisible: true,
  });
  if (familyActivity) {
    const request = state.measurementRequests.find((item) => item.respondent === "parent")!;
    state.measurementRequests.push({ ...request, id: "storybook-family-follow-up", displayName: "Synthetic follow-up questionnaire", dueDate: "2026-12-10", dueLabel: "Due 10 Dec" });
    state.careCommunicationThreads.push({ id: "storybook-family-message", patientId, subject: "A message from your care team", communicationType: "administrative", status: "open", createdBy: "clinician-maya", closedBy: null, closedAt: null, createdAt: "2026-12-02T00:00:00Z", updatedAt: "2026-12-02T00:00:00Z" });
    state.careCommunicationEntries.push({ id: "storybook-family-entry", threadId: "storybook-family-message", patientId, authorId: "clinician-maya", authorRole: "clinician", body: "This synthetic message demonstrates the family inbox. Open it to read, then choose whether to mark it as read.", createdAt: "2026-12-02T00:00:00Z" });
    state.everydayObservations.push({ id: "storybook-family-note", patientId, category: "everyday", observationDate: "2026-12-01", observation: "An example of an everyday family update, kept with its original date.", informant: "parent", version: 1, supersedesId: null, correctionReason: "", sourceKind: "family_entry", sourceRecordKey: "storybook-family-note", submittedAt: "2026-12-01T01:00:00Z" });
    state.strengthReflections.push({ id: "storybook-family-strength", patientId, category: "strength", reflection: "An example of something going well, in the family's own words.", observedOn: "2026-12-02", informant: "parent", sourceKind: "family_entry", sourceRecordKey: "storybook-family-strength" });
  }
  if (sharingActivity) {
    state.careCommunicationThreads.push({ id: "storybook-sharing-message", patientId, subject: "A question for the care team", communicationType: "information_request", status: "open", createdBy: "clinician-maya", closedBy: null, closedAt: null, createdAt: "2026-12-02T00:00:00Z", updatedAt: "2026-12-02T00:00:00Z" });
    state.careCommunicationEntries.push({ id: "storybook-sharing-entry", threadId: "storybook-sharing-message", patientId, authorId: "clinician-maya", authorRole: "clinician", body: "A synthetic message for inspecting the shared heading, date, metadata and reply layout. No message is delivered from Storybook.", createdAt: "2026-12-02T00:00:00Z" });
    state.clinicalResources.push({ id: "storybook-resource", key: "storybook-resource", version: 1, title: "General information example", description: "A synthetic resource for reviewing link actions and shared resource metadata.", audience: ["clinician", "family"], authoritativeSource: "Synthetic layout source", authoritativeUrl: "https://example.invalid/resource", applicability: "Interface example only. It contains no clinical guidance.", sharingPermission: "link_only", evidenceReferenceIds: [], reviewStatus: "in_review", reviewDueOn: null, provisional: true, isActive: true });
    state.productConnections.push({ id: "storybook-connection", patientId, sourceSystem: "snap5", status: "active", currentGrantVersion: 1, feedCursor: 0, establishedAt: "2026-12-02T00:00:00Z", lastSuccessfulSyncAt: "2026-12-02T00:00:00Z", failureSince: null, disconnectedAt: null, disconnectReason: "", remoteRevokeStatus: "not_requested", syncMode: "automatic", selectionMode: "all_eligible", pendingCount: 0, deadLetterCount: 0, currentItemCount: 0 });
  }
  if (referenceSummary !== undefined) {
    state.reviewReports = state.reviewReports.filter((item) => item.patientId !== patientId || item.audience !== "family");
    if (referenceSummary) state.reviewReports.push({
      id: "storybook-shared-family-summary", patientId, version: 1, title: "Family review summary",
      audience: "family", status: "approved", sharingStatus: "shared", revokedAt: null,
      reviewId: "storybook-family-review", documentType: "family_summary", templateKey: "storybook-layout", templateVersion: 1,
      sourceSnapshot: {}, generationProvenance: { source: "Synthetic Storybook layout fixture" },
      reviewerId: "clinician-maya", authorId: "clinician-maya", evidenceSnapshot: [], supersedesId: null, revocationReason: "", sharedBy: "clinician-maya",
      approvedBy: "clinician-maya", approvedAt: "2026-12-02T00:00:00Z", sharedAt: "2026-12-02T00:00:00Z", createdAt: "2026-12-02T00:00:00Z",
      content: { familyNarrative: "Your family's observations and the questions you want to discuss are kept together, with their original dates and sources.", actions: "Bring your notes and questions to the next conversation.", familyNextSteps: "Keep an everyday observation when there is something new to share." },
    });
  }
  if (empty) {
    state.patients = [];
    state.relationships = [];
    state.actions = [];
    state.measurementRequests = [];
    state.timeline = [];
  }
  return state;
}

export function StoryDemoProvider({ children, role = "clinician", empty = false, familyActivity = false, sharingActivity = false, referenceSummary }: { children: ReactNode; role?: PreviewRole; empty?: boolean; familyActivity?: boolean; sharingActivity?: boolean; referenceSummary?: boolean }) {
  const value = useMemo(() => {
    const state = makeStoryState(empty, familyActivity, sharingActivity, referenceSummary);
    const source = state.users.find((user) => user.role === (role === "family" ? "family" : "clinician"))!;
    const user: DemoUser | null = role === "signed-out" ? null : {
      ...source,
      role: role === "admin" ? "admin" : role === "family" ? "family" : "clinician",
      status: role === "pending" ? "pending" : role === "suspended" ? "suspended" : "approved",
      email: "preview@example.invalid",
      emailVerified: true,
    };
    state.currentUserId = user?.id ?? null;
    const unavailable = async () => { throw new Error("This is a synthetic Storybook preview. Saving and delivery are disabled."); };
    return new Proxy({
      state, user, loading: false, error: null, recoveringPassword: false,
      store: {
        accessiblePatients: (current: DemoState) => current.patients,
        patientForUser: (current: DemoState, id: string) => {
          const patient = current.patients.find((item) => item.id === id);
          if (!patient) throw new Error("Synthetic preview record is unavailable.");
          return patient;
        },
      },
      refresh: async () => undefined,
    }, { get: (target, key) => key in target ? Reflect.get(target, key) : unavailable }) as unknown as DemoValue;
  }, [role, empty, familyActivity, sharingActivity, referenceSummary]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const DemoProvider = StoryDemoProvider;
export function useDemo(): DemoValue {
  const context = useContext(Context);
  if (!context) throw new Error("Storybook requires StoryDemoProvider.");
  return context;
}
