import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import type { AccountStatus, DemoState, DemoUser, NewCareMemberInput, NewPatientInput, Patient, ReviewKind, ReviewSectionStatus } from "../domain/model";
import type { ResponseState, ResponseValue } from "../domain/instrument";
import { configurationError, supabase } from "../lib/supabase";
import { parseVerifiedEvidencePackage } from "../domain/evidence-package";
import { parseVerifiedMeasurementImport } from "../domain/measurement-import";
import { REPORT_RENDERER_VERSION } from "../domain/report-constants";

const emptyState: DemoState = {
  schemaVersion: 1, currentUserId: null, users: [], patients: [], relationships: [], actions: [],
  timeline: [], measurementRequests: [], evidenceImports: [], evidenceImportItems: [], measurementImports: [], auditEvents: [],
  measurementProfiles: [], measurementPlans: [], measurementPlanVersions: [], measurementPlanItems: [], reminderDeliveries: [],
  reminderPreferences: [],
  instrumentDefinitions: [], measurementSessions: [], measurementResults: [], measurementBaselines: [],
  instrumentCatalogue: [], instrumentLicenses: [], instrumentUsage: [],
  clinicalReviews: [],
  medicationEvents: [], interventionEvents: [], tolerabilityObservations: [], physicalHealthMeasurements: [],
  sleepRecords: [], sleepObservations: [], sleepLayerActivations: [], sleepDiaryEntries: [],
  checkInBudgetConfigurations: [], checkInBundles: [], checkInBundleItems: [],
  childParticipationProfiles: [], childStructuredContributions: [], careModeTransitions: [], clinicalReferenceConfigurations: [],
  threadConnectionRequests: [], productConnections: [], receivedThreadItems: [], threadActivity: [],
  clinicalInformationRecords: [],
  careActivityRecords: [], physicalMonitoringRequirements: [], patientDocuments: [],
  personalisedGoals: [], goalProgress: [], goalStatusEvents: [], strengthReflections: [], everydayObservations: [],
  measurementResultCorrections: [], reviewConfigurations: [], reviewInstances: [], reviewSections: [], carePlanVersions: [], reviewReports: [], reportDeliveryRecords: [],
  evidenceReferences: [], evidenceFeatures: [], evidenceMappings: [], contextualExplanations: [], evidenceReviewQuestions: [], evidenceSuggestions: [],
  careCommunicationThreads: [], careCommunicationEntries: [], messageReadReceipts: [], clinicalResources: [], resourceShares: [], reportTemplates: [],
  communicationTemplates: [], communicationSettings: null, notificationPreferences: [], communicationDeliveryContacts: [], communicationEvents: [], communicationAttempts: [],
  syntheticProviderDirectory: [], secureMessages: [], secureMessageAttempts: [], secureAcknowledgements: [],
  practices: [], pendingClinicians: [], patientInvitations: [], accountClosureRequests: [],
  platformOperations: { organisationInvitations: [], sessions: [], metrics: [], health: [], supportRequests: [], governanceConfiguration: null, entitlements: [], identityProviders: [], incidents: [], availabilityAlerts: [], recoveryVerifications: [], correctionRequests: [] },
};

const store = {
  accessiblePatients(state: DemoState, _user?: DemoUser): Patient[] { return state.patients; },
  patientForUser(state: DemoState, patientId: string): Patient {
    const patient = state.patients.find(({ id }) => id === patientId);
    if (!patient) throw new Error("You do not have access to this synthetic patient record.");
    return patient;
  },
};

interface DemoContextValue {
  localPreview?: boolean;
  state: DemoState;
  store: typeof store;
  user: DemoUser | null;
  loading: boolean;
  error: string | null;
  recoveringPassword: boolean;
  signIn(email: string, password: string): Promise<void>;
  register(input: { displayName: string; email: string; password: string; role: "clinician" | "family"; phone?: string; professionalTitle?: string; registrationAuthority?: string; registrationNumber?: string; practiceAffiliation?: string }): Promise<string>;
  requestPasswordReset(email: string): Promise<string>;
  resendEmailVerification(): Promise<string>;
  completePasswordRecovery(password: string): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
  addPatient(input: NewPatientInput): Promise<string>;
  addCareMember(patientId: string, input: NewCareMemberInput): Promise<void>;
  createPatientInvitation(patientId: string, email: string, displayName: string, role: "guardian" | "clinician", expiresAt: string, deliveryConsentConfirmed: boolean): Promise<string>;
  acceptPatientInvitation(invitationId: string): Promise<void>;
  recordConsentEvent(input: { patientId?: string | null; subjectUserId?: string | null; purpose: string; decision: "granted" | "declined" | "withdrawn" | "not_required"; authorityBasis: string; scope?: Record<string, unknown>; policyDocumentId?: string | null; relatedInvitationId?: string | null; supersedesId?: string | null }): Promise<string>;
  recordProfessionalVerificationReview(input: { clinicianId: string; status: "not_checked" | "manual_check_pending" | "confirmed" | "unable_to_confirm" | "expired"; sourceName: string; sourceReference: string; note?: string; expiresAt?: string | null }): Promise<string>;
  cancelPatientInvitation(invitationId: string, reason: string): Promise<void>;
  revokePatientRelationship(patientId: string, userId: string, reason: string): Promise<void>;
  updateOwnProfile(input: { displayName: string; phone: string; professionalTitle?: string; registrationAuthority?: string; registrationNumber?: string; practiceAffiliation?: string }): Promise<void>;
  submitClinicianAccessRequest(): Promise<void>;
  requestAccountClosure(reason: string): Promise<void>;
  cancelAccountClosureRequest(requestId: string): Promise<void>;
  resolveAccountClosureRequest(requestId: string, resolution: "completed" | "declined", note: string): Promise<void>;
  exportPatientRecord(patientId: string): Promise<Record<string, unknown>>;
  completeAction(actionId: string): Promise<void>;
  importEvidencePackage(patientId: string, input: unknown): Promise<void>;
  importMeasurement(patientId: string, input: unknown): Promise<void>;
  createPractice(name: string): Promise<void>;
  inviteOrganisationMember(practiceId: string, email: string, role: "owner" | "member"): Promise<string>;
  respondToOrganisationInvitation(invitationId: string, accept: boolean): Promise<void>;
  setOrganisationMembership(membershipId: string, role: "owner" | "member", active: boolean, reason?: string): Promise<void>;
  withdrawOrganisationMembership(membershipId: string, reason: string): Promise<void>;
  updateOrganisationConfiguration(practiceId: string, configuration: Record<string, unknown>): Promise<void>;
  offboardOrganisation(practiceId: string, reason: string): Promise<void>;
  revokeAppSession(sessionId: string, reason: string): Promise<void>;
  recordOperationalEvent(eventKey: string, outcome: "started" | "completed" | "failed" | "cancelled" | "suppressed", durationMs?: number | null, dimensions?: Record<string, string | number | boolean>): Promise<void>;
  createSupportRequest(input: { category: string; urgency: "routine" | "priority"; subject: string; description?: string }): Promise<string>;
  updateSupportRequest(requestId: string, status: string, owner: string, resolutionNote?: string): Promise<void>;
  requestDataCorrection(input: { patientId?: string | null; recordType: string; recordReference: string; requestedCorrection: string }): Promise<string>;
  setPlatformEntitlement(input: { subjectType: "account" | "organisation"; userId?: string | null; practiceId?: string | null; status: "evaluation" | "active" | "suspended" | "expired"; featureKeys: string[]; endsAt?: string | null; note?: string }): Promise<string>;
  setClinicianStatus(id: string, status: AccountStatus, reason?: string): Promise<void>;
  startMeasurementSession(patientId: string, requestId: string, informant: string, context?: Record<string, unknown>): Promise<string>;
  saveMeasurementResponse(sessionId: string, itemKey: string, state: ResponseState, rawValue: ResponseValue): Promise<void>;
  submitMeasurementSession(sessionId: string, observedOn: string): Promise<void>;
  confirmMeasurementBaseline(patientId: string, source: { resultId?: string; measurementImportId?: string }, type: "historical_reference" | "treatment_baseline", note?: string): Promise<void>;
  setInstrumentAvailability(definitionId: string, active: boolean, reason: string): Promise<void>;
  recordLicenseReview(licenseId: string, input: { status: string; responsiblePerson: string; outstandingQuestions: string[] }): Promise<void>;
  createMeasurementPlan(patientId: string, profileKey?: string): Promise<void>;
  confirmMeasurementPlan(patientId: string, stageKey: string, customItems?: unknown[] | null): Promise<void>;
  setMeasurementPlanStatus(planId: string, status: "active" | "suspended" | "completed", reason: string): Promise<void>;
  reviseMeasurementPlanItem(planId: string, definitionId: string, informant: string, cadence: "ad_hoc" | "monthly" | "quarterly"): Promise<void>;
  configureMeasurementPlanItem(planId: string, definitionId: string, informant: string, cadence: "ad_hoc" | "review" | "monthly" | "quarterly"): Promise<void>;
  applyMeasurementProfileStage(planId: string, stageKey: string): Promise<void>;
  issueMeasurementRequest(input: { patientId: string; definitionId: string; informant: string; dueDate: string; requestKind: "plan" | "ad_hoc" | "review"; planVersionId?: string | null }): Promise<string>;
  createCollectionInvitation(requestId: string, expiresAt: string, informantEmail: string, informantLabel: string, sendEmail: boolean, recipientConsentConfirmed: boolean): Promise<string>;
  createChildCollectionInvitation(requestId: string, expiresAt: string, normContext: { gradeBand: string; normGender: string }, guardianConsentReference: string): Promise<string>;
  cancelMeasurementRequest(requestId: string, reason: string): Promise<void>;
  rescheduleMeasurementRequest(requestId: string, dueDate: string, reason: string): Promise<void>;
  queueSyntheticReminder(requestId: string, kind: "upcoming" | "overdue"): Promise<void>;
  familyStartMeasurement(patientId: string, definitionId: string): Promise<string>;
  setReminderPreference(patientId: string, enabled: boolean): Promise<void>;
  recordMedicationEvent(input: { patientId: string; eventType: string; medicationName: string; formulation?: string; doseValue?: number | null; doseUnit?: string; schedule?: string; adherence?: string | null; reason?: string; occurredOn: string }): Promise<void>;
  recordClinicalReview(input: { patientId: string; reviewedOn: string; summary?: string }): Promise<void>;
  recordInterventionEvent(input: { patientId: string; interventionType: string; title: string; detail?: string; occurredOn: string; endedOn?: string | null }): Promise<void>;
  recordTolerability(input: { patientId: string; observationKey: string; symptom: string; responseState: string; severity: string; impact: string; observedOn: string; informant: string; treatmentContext?: string; isBaseline?: boolean; notes?: string }): Promise<void>;
  recordPhysicalHealth(input: { patientId: string; observedOn: string; heightCm?: number | null; weightKg?: number | null; systolicBp?: number | null; diastolicBp?: number | null; heartRate?: number | null; context?: string; growth?: Record<string, unknown> }): Promise<void>;
  recordSleepObservation(input: { patientId: string; observedOn: string; informant: string; responseState: string; sleepLatencyBand?: string | null; bedtime?: string | null; wakeTime?: string | null; context?: string; stageKey?: string | null; linkedMedicationEventId?: string | null; baselineStatus?: string }): Promise<void>;
  activateSleepLayer(input: { patientId: string; layerKey: string; activatedOn: string; dueOn?: string | null; rationale: string }): Promise<string>;
  recordSleepDiaryEntry(input: { activationId: string; diaryDate: string; responseState: string; bedtime?: string | null; sleepOnsetTime?: string | null; wakeTime?: string | null; nightWakings?: number | null; daytimeImpact?: string; informant?: string }): Promise<void>;
  configureChildParticipation(input: { patientId: string; status: string; participationMode: string; guardianAuthority: string; assentStatus: string; confidentialityScope: string }): Promise<void>;
  recordChildContribution(input: { patientId: string; observedOn: string; category: string; responseKind: string; responseValue: Record<string, unknown> }): Promise<void>;
  requestClinicianConnection(patientId: string, clinicianEmail: string, sharingScope: Record<string, unknown>): Promise<string>;
  confirmCareModeTransition(transitionId: string, note?: string): Promise<void>;
  recordClinicalInformation(input: { patientId: string; recordType: string; status: string; title: string; detail?: string; observedOn: string; setting?: string; structuredData?: Record<string, unknown> }): Promise<void>;
  recordCareActivity(input: { patientId: string; activityType: string; title: string; status: string; occurredOn: string; endedOn?: string | null; reportedBy: string; detail?: string }): Promise<void>;
  configurePhysicalMonitoring(input: { patientId: string; measurementKey: string; scheduleStatus: "scheduled" | "not_scheduled"; dueOn?: string | null; rationale?: string }): Promise<void>;
  preservePatientDocument(input: { patientId: string; title: string; classification: string; mimeType: string; originalFilename: string; contentBase64: string; sourceDate?: string | null; provenance?: Record<string, unknown> }): Promise<void>;
  downloadPatientDocument(documentId: string): Promise<{ title: string; mimeType: string; originalFilename: string; contentBase64: string; contentSha256: string }>;
  createPersonalisedGoal(input: { patientId: string; title: string; description?: string; measurementType: string; unit?: string; targetDate?: string | null }): Promise<void>;
  recordGoalProgress(input: { goalId: string; observedOn: string; value: unknown; note?: string }): Promise<void>;
  transitionGoalStatus(goalId: string, status: "active" | "achieved" | "paused" | "closed", reason?: string): Promise<void>;
  recordStrength(input: { patientId: string; category: string; reflection: string; observedOn: string; informant: string }): Promise<void>;
  recordObservation(input: { patientId: string; category: string; observationDate: string; observation: string; informant: string; supersedesId?: string | null; correctionReason?: string }): Promise<void>;
  correctDuplicateMeasurement(resultId: string, canonicalResultId: string, reason: string): Promise<void>;
  startClinicalReview(patientId: string, reviewType: ReviewKind, scheduledOn?: string | null, configurationKey?: string): Promise<string>;
  saveReviewSection(reviewId: string, sectionKey: string, status: ReviewSectionStatus, content: Record<string, unknown>, sourceReferences?: unknown[], reason?: string): Promise<void>;
  generateReviewOutputs(reviewId: string, nextReviewDate: string, carePlan: Record<string, unknown>, clinicianReport: Record<string, unknown>, familySummary: Record<string, unknown>): Promise<{ carePlanId: string; clinicianReportId: string; familyReportId: string }>;
  approveReviewReportWithArtifact(reportId: string, nextReviewDate: string | null, pdfBase64: string): Promise<void>;
  createReportAmendment(reportId: string): Promise<string>;
  revokeReviewReport(reportId: string, reason: string): Promise<void>;
  recordSyntheticReportDelivery(reportId: string, recipient: string, organisation: string, status: string, idempotencyKey: string): Promise<string>;
  upsertEvidenceReference(reference: Record<string, unknown>): Promise<string>;
  upsertEvidenceMapping(input: { referenceId: string; featureKey: string; relationshipType: string; rationale: string; status: string }): Promise<void>;
  upsertContextualExplanation(explanation: Record<string, unknown>): Promise<string>;
  triageEvidenceSuggestion(suggestionId: string, status: string, note?: string): Promise<void>;
  suggestEvidenceReference(input: { doiOrUrl: string; publicationTitle?: string; relevance: string; potentialImplications: string }): Promise<string>;
  updateDraftReportContent(reportId: string, content: Record<string, unknown>): Promise<void>;
  prepareAdditionalReviewReport(reviewId: string, reportType: string): Promise<string>;
  recordSchoolReportAuthorisation(input: { patientId: string; schoolName: string; grantedByName: string; includeSocialFunctioning: boolean }): Promise<string>;
  createCareCommunication(patientId: string, type: string, subject: string, body: string): Promise<string>;
  replyCareCommunication(threadId: string, body: string): Promise<string>;
  closeCareCommunication(threadId: string): Promise<void>;
  markCareCommunicationRead(threadId: string): Promise<void>;
  shareClinicalResource(patientId: string, resourceId: string, note?: string): Promise<string>;
  completeClinicalResourceShare(shareId: string): Promise<void>;
  withdrawClinicalResource(patientId: string, resourceId: string): Promise<void>;
  setNotificationPreferences(input: { preferredChannel: "email" | "sms" | "email_and_sms"; optionalReminders: boolean; emailEnabled: boolean; smsEnabled: boolean; smsAvailable: boolean; smsContactLast4: string; timezone: string; recordSmsConsent: boolean }): Promise<void>;
  requestSmsContactVerification(destination: string): Promise<void>;
  confirmSmsContactVerification(code: string): Promise<void>;
  revokeDeliveryContact(channel: "email" | "sms"): Promise<void>;
  setCommunicationTestMode(mode: "synthetic" | "restricted_test", allowlist: string[], emailDailyLimit: number, smsDailyLimit: number): Promise<void>;
  scheduleDueCommunications(asOf?: string): Promise<number>;
  processCommunicationQueue(limit?: number): Promise<number>;
  retryCommunicationEvent(eventId: string): Promise<void>;
  approveReviewBundleWithArtifacts(reviewId: string, approveFamily: boolean, nextReviewDate: string | null, clinicianPdfBase64: string, familyPdfBase64: string | null): Promise<void>;
  queueReportAvailabilityNotification(reportId: string): Promise<string>;
  shareFamilyReviewReport(reportId: string, notify: boolean): Promise<void>;
  prepareSyntheticSecureMessage(input: { reportId: string; recipientId: string; messageIdentifier: string; idempotencyKey: string; messageSnapshot: Record<string, unknown>; contentSha256: string; pdfBytes: number; encodedPayloadBytes: number; messageBytes: number }): Promise<string>;
  submitSyntheticSecureMessage(messageId: string, scenario: string): Promise<string>;
  retrySyntheticSecureMessage(messageId: string, scenario?: string): Promise<string>;
  cancelSyntheticSecureMessage(messageId: string, reason: string): Promise<void>;
  reviewEvidenceImportItem(itemId: string, status: "relevant" | "requires_update" | "missing" | "not_relevant", note?: string): Promise<void>;
  createThreadConnectionRequest(patientId: string, sourceSystem: "snap5" | "navigator", categories: string[]): Promise<{ requestId: string; requestCode: string }>;
  establishThreadConnection(patientId: string, invitation: Record<string, unknown>, claimReceipt: Record<string, unknown>, identityOutcome?: "none" | "minor"): Promise<string>;
  disconnectThreadConnection(connectionId: string, reason: string): Promise<void>;
  syncThreadConnection(connectionId: string): Promise<{ events: number; committed: number; failed: number }>;
  previewThreadInvitation(sourceSystem: "snap5" | "navigator", invitationToken: string): Promise<Record<string, unknown>>;
  establishThreadInvitation(input: { patientId: string; sourceSystem: "snap5" | "navigator"; invitationToken: string; connectionRequestId?: string | null; identityOutcome: "consistent" | "minor_difference_confirmed" }): Promise<string>;
  confirmImportedSeriesCompatibility(input: { receivedItemId: string; definitionHash: string; scoringKey: string; scoringVersion: string; subscaleKeys: string[]; respondent: string }): Promise<string>;
}

const DemoContext = createContext<DemoContextValue | null>(null);

function ageFromBirthYear(year: number): number { return new Date().getFullYear() - year; }
function numberOrNull(value: unknown): number | null { return value === null || value === undefined ? null : Number(value); }
function dueLabel(value: string | null): string { return value ? `Due ${new Date(`${value}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}` : "No due date"; }

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoState>(emptyState);
  const [user, setUser] = useState<DemoUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(configurationError);
  const [recoveringPassword, setRecoveringPassword] = useState(() => window.location.hash.includes("type=recovery"));

  async function refresh() {
    if (!supabase) { setLoading(false); return; }
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setUser(null); setState(emptyState); setLoading(false); return; }
    const { data: profile, error: profileError } = await supabase.from("profiles").select("id,display_name,role,status,status_reason,given_name,family_name,phone,professional_title,registration_authority,registration_number,practice_affiliation,professional_details_submitted_at").eq("id", auth.user.id).single();
    if (profileError) throw profileError;
    const current: DemoUser = { id: profile.id, displayName: profile.display_name, role: profile.role, status: profile.status, subtitle: profile.status_reason ?? `${profile.role} account`, email: auth.user.email, emailVerified: Boolean(auth.user.email_confirmed_at), givenName: profile.given_name, familyName: profile.family_name, phone: profile.phone, professionalTitle: profile.professional_title, registrationAuthority: profile.registration_authority, registrationNumber: profile.registration_number, practiceAffiliation: profile.practice_affiliation, professionalDetailsSubmittedAt: profile.professional_details_submitted_at };
    setUser(current);
    const mayUseApp = (current.role === "clinician" && current.status === "approved") || (current.role !== "clinician" && current.status === "active");
    if (!mayUseApp) { setState({ ...emptyState, currentUserId: current.id, users: [current] }); setLoading(false); return; }
    const { error: sessionRegistrationError } = await supabase.rpc("register_current_app_session", { p_device_label: "Threadline web application" });
    if (sessionRegistrationError) throw sessionRegistrationError;
    const { error: scheduleError } = await supabase.rpc("materialise_due_measurement_requests");
    if (scheduleError) throw scheduleError;
    const { error: refreshStatusError } = await supabase.rpc("refresh_measurement_request_states");
    if (refreshStatusError) throw refreshStatusError;
    const { error: communicationScheduleError } = await supabase.rpc("schedule_due_communications", { p_as_of: new Date().toISOString().slice(0, 10) });
    if (communicationScheduleError) throw communicationScheduleError;

    const queries = await Promise.all([
      supabase.from("patients").select("id,given_name,birth_year,date_of_birth,growth_reference_sex,tracking_mode,next_review_date,created_at").order("created_at"),
      supabase.from("care_relationships").select("id,patient_id,clinician_id,care_role,status,created_at,profiles!care_relationships_clinician_id_fkey(display_name)"),
      supabase.from("guardian_relationships").select("id,patient_id,guardian_id,authority,status,created_at,profiles!guardian_relationships_guardian_id_fkey(display_name)"),
      supabase.from("patient_actions").select("id,patient_id,title,detail,due_date,status,audience").order("due_date"),
      supabase.from("timeline_events").select("id,patient_id,occurred_at,title,detail,source_label").order("occurred_at", { ascending: false }),
      supabase.from("measurement_requests").select("id,patient_id,instrument_key,instrument_version,instrument_definition_id,display_name,respondent,status,request_kind,plan_version_id,due_date,issued_at,completed_at"),
      supabase.from("evidence_imports").select("id,package_id,patient_id,source_system,source_record_id,source_version,imported_at,imported_by,original_package,package_kind,sharing_authorisation,patient_match_snapshot,seal_snapshot"),
      supabase.from("measurement_imports").select("id,import_id,exchange_id,patient_id,instrument_key,instrument_version,respondent,imported_at,imported_by,original_import,exported_at,submitted_at,measured_at,definition_hash,informant_identity,scoring_provenance,sharing_authorisation,patient_match_snapshot"),
      supabase.from("audit_events").select("id,occurred_at,actor_id,patient_id,action,detail").order("occurred_at", { ascending: false }).limit(100),
      supabase.from("practice_memberships").select("id,practice_id,clinician_id,practice_role,status,practices(name,status,configuration),profiles!practice_memberships_clinician_id_fkey(display_name)"),
      current.role === "admin" ? supabase.from("profiles").select("id,display_name,role,status,status_reason,phone,professional_title,registration_authority,registration_number,practice_affiliation,professional_details_submitted_at").eq("role", "clinician").order("created_at") : Promise.resolve({ data: [], error: null }),
      current.role === "admin"
        ? supabase.from("instrument_definitions").select("id,instrument_key,instrument_version,display_name,content_hash,family_key,technical_status,availability_scope,is_active,release_date,source_references,definition").order("created_at")
        : supabase.from("instrument_definitions").select("id,instrument_key,instrument_version,display_name,content_hash,family_key,technical_status,availability_scope,is_active,release_date,source_references,definition").eq("is_active", true),
      supabase.from("measurement_sessions").select("id,patient_id,request_id,instrument_key,instrument_version,definition_hash,informant,status,context,started_at,saved_at,submitted_at,contributor_id,invitation_id,external_informant_id,contributor_label,assistance"),
      supabase.from("measurement_responses").select("session_id,item_key,state,raw_value,saved_at"),
      supabase.from("measurement_results").select("id,session_id,patient_id,instrument_key,instrument_version,informant,observed_on,scoring_key,scoring_version,values,answered_counts,calculation_provenance"),
      supabase.from("measurement_baselines").select("id,patient_id,result_id,measurement_import_id,baseline_type,confirmed_at,confirmed_by,note").is("revoked_at", null),
      current.role === "admin" ? supabase.from("instrument_catalogue").select("family_key,full_name,abbreviated_name,measurement_domain,purpose,description,eligible_informants,age_groups,intended_uses,technical_status,licensing_status,clinical_status,lifecycle_status,availability,current_definition_version,authoritative_source_url,outstanding_issues,updated_at").order("display_order") : Promise.resolve({ data: [], error: null }),
      current.role === "admin" ? supabase.from("instrument_licensing_records").select("*").order("family_key") : Promise.resolve({ data: [], error: null }),
      current.role === "admin" ? supabase.rpc("get_instrument_usage_summary") : Promise.resolve({ data: [], error: null }),
      supabase.from("measurement_profiles").select("id,profile_key,version,name,description,provisional,definition").eq("is_active", true),
      supabase.from("measurement_plans").select("id,patient_id,name,status,current_version,updated_at"),
      supabase.from("measurement_plan_versions").select("id,plan_id,patient_id,version,profile_key,profile_version,stage_key,status,effective_from,effective_to,reason"),
      supabase.from("measurement_plan_items").select("id,plan_version_id,instrument_definition_id,informant,cadence,interval_days,due_offset_days,is_enabled"),
      supabase.from("reminder_deliveries").select("id,request_id,patient_id,recipient_role,reminder_kind,channel,status,scheduled_for,delivered_at"),
      supabase.from("reminder_preferences").select("id,patient_id,user_id,channel,upcoming_days,overdue_enabled,is_enabled"),
      supabase.from("clinical_reviews").select("id,patient_id,reviewed_on,summary,source_kind,source_record_key").order("reviewed_on", { ascending: false }),
      supabase.from("current_medication_events").select("id,patient_id,event_type,medication_name,formulation,dose_value,dose_unit,schedule,adherence,reason,occurred_on,source_kind,source_record_key").order("occurred_on", { ascending: false }),
      supabase.from("intervention_events").select("id,patient_id,intervention_type,title,detail,occurred_on,ended_on,source_kind,source_record_key").order("occurred_on", { ascending: false }),
      supabase.from("tolerability_observations").select("id,patient_id,symptom,observation_key,response_state,severity,impact,notes,observed_on,informant,treatment_context,is_baseline,original_response,source_kind,source_record_key").order("observed_on", { ascending: false }),
      supabase.from("current_physical_health_measurements").select("id,patient_id,observed_on,height_cm,weight_kg,systolic_bp,diastolic_bp,heart_rate,bmi,age_months,height_z,height_percentile,weight_z,weight_percentile,bmi_z,bmi_percentile,calculation_provenance,growth_reference,context,source_kind,source_record_key,record_status,correction_reason,corrected_at").order("observed_on", { ascending: false }),
      supabase.from("sleep_records").select("id,patient_id,status,created_at"),
      supabase.from("sleep_observations").select("id,sleep_record_id,patient_id,observed_on,informant,response_state,sleep_latency_band,bedtime,wake_time,context,stage_key,linked_medication_event_id,baseline_status,source_kind,source_record_key,created_at").order("observed_on", { ascending: false }),
      supabase.from("sleep_layer_activations").select("id,patient_id,layer_key,status,activated_on,due_on,rationale,governance_snapshot,created_at").order("created_at", { ascending: false }),
      supabase.from("sleep_diary_entries").select("id,activation_id,patient_id,diary_date,response_state,bedtime,sleep_onset_time,wake_time,night_wakings,daytime_impact,informant,created_at").order("diary_date", { ascending: false }),
      supabase.from("check_in_budget_configurations").select("audience,target_seconds,ceiling_seconds,maximum_optional_instruments,version,clinical_status"),
      supabase.from("check_in_bundles").select("id,patient_id,audience,stage_key,expected_seconds,target_seconds,ceiling_seconds,exceeds_ceiling,exception_reason,status,bundle_version,created_at").order("created_at", { ascending: false }),
      supabase.from("check_in_bundle_items").select("id,bundle_id,item_key,item_type,label,expected_seconds,required,selected,rotation_group,governance_snapshot"),
      current.role === "clinician" ? supabase.from("child_participation_profiles").select("id,patient_id,status,participation_mode,remote_collection_enabled,guardian_authority,assent_status,confidentiality_scope,updated_at") : Promise.resolve({ data: [], error: null }),
      current.role === "clinician" ? supabase.from("child_structured_contributions").select("id,patient_id,profile_id,observed_on,category,response_kind,response_value,age_at_contribution,created_at").order("observed_on", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      supabase.from("care_mode_transitions").select("id,patient_id,from_mode,to_mode,status,requested_clinician_email,sharing_scope,preservation_snapshot,requested_at,resolved_at,resolution_note").order("requested_at", { ascending: false }),
      supabase.from("clinical_reference_configurations").select("reference_key,title,source_url,source_version,intended_use,limitation,implementation_status,server_controlled"),
      current.role === "clinician" ? supabase.from("clinical_information_records").select("id,patient_id,record_type,status,title,detail,observed_on,setting,structured_data,clinician_id,source_kind,source_record_key,created_at").order("observed_on", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      supabase.from("personalised_goals").select("id,patient_id,title,description,owner_type,measurement_type,unit,target_date,status,source_kind,source_record_key").order("created_at", { ascending: false }),
      supabase.from("goal_progress").select("id,goal_id,patient_id,observed_on,value,note,source_kind,source_record_key").order("observed_on", { ascending: false }),
      supabase.from("personalised_goal_status_events").select("id,goal_id,patient_id,from_status,to_status,reason,actor_id,created_at").order("created_at", { ascending: false }),
      supabase.from("strength_reflections").select("id,patient_id,category,reflection,observed_on,informant,source_kind,source_record_key").order("observed_on", { ascending: false }),
      supabase.from("everyday_observations").select("id,patient_id,category,observation_date,observation,informant,version,supersedes_id,correction_reason,source_kind,source_record_key,submitted_at").order("observation_date", { ascending: false }),
      supabase.from("measurement_result_corrections").select("id,patient_id,result_id,canonical_result_id,correction_type,reason,corrected_at"),
      supabase.from("review_configurations").select("id,configuration_key,version,name,provisional,sections,checklist,source_references,applicable_review_types").eq("is_active", true),
      supabase.from("review_instances").select("id,patient_id,reviewer_id,review_type,status,configuration_key,configuration_version,scheduled_on,started_at,approved_at,previous_review_id,preparation_snapshot,created_at").order("created_at", { ascending: false }),
      supabase.from("review_sections").select("id,review_id,patient_id,section_key,status,content,source_references,status_reason,updated_at"),
      supabase.from("care_plan_versions").select("id,patient_id,review_id,version,status,content,source_snapshot,approved_at,supersedes_id").order("version", { ascending: false }),
      supabase.from("review_reports").select("id,review_id,patient_id,audience,version,status,title,document_type,template_key,template_version,content,source_snapshot,generation_provenance,reviewer_id,author_id,approved_by,evidence_snapshot,approved_at,supersedes_id,revoked_at,revocation_reason,sharing_status,shared_at,shared_by,created_at").order("created_at", { ascending: false }),
      supabase.from("report_delivery_records").select("id,report_id,patient_id,intended_recipient,recipient_organisation,status,idempotency_key,delivery_timestamp,acknowledgement,failure_detail").order("created_at", { ascending: false }),
      supabase.from("evidence_references").select("id,full_citation,publication_title,authors,publication_date,doi,authoritative_url,evidence_category,clinical_topics,relevant_findings,evidence_summary,product_rationale,applicability_limitations,source_version,review_status,reviewed_on,provenance,related_publication_ids,is_active,demo_visible,updated_at").order("publication_date", { ascending: false }),
      supabase.from("evidence_features").select("feature_key,label,description,feature_type").order("label"),
      supabase.from("evidence_feature_mappings").select("reference_id,feature_key,relationship_type,rationale,status,reviewed_on,demo_visible"),
      supabase.from("contextual_explanations").select("explanation_key,title,concise_rationale,plain_language_rationale,feature_key,reference_ids,audiences,version,review_status,provenance,use_case_id,contextual_question,detailed_rationale,evidence_status,limitations,design_decisions,must_not_say,interface_locations,demo_visible").order("use_case_id"),
      supabase.from("evidence_review_questions").select("id,priority,question,use_case_ids,status,provenance").order("id"),
      current.role === "admin" ? supabase.from("evidence_suggestions").select("id,doi_or_url,publication_title,relevance,potential_implications,status,created_at").order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      current.role === "admin" ? supabase.from("communication_templates").select("id,template_key,channel,version,display_name,purpose,subject_template,body_template,html_template,mandatory,active,content_policy").order("display_name") : Promise.resolve({ data: [], error: null }),
      current.role === "admin" ? supabase.from("communication_settings").select("provider,environment_mode,production_delivery_enabled,email_provider_status,sms_provider_status,australian_processing_status,sender_domain,sms_sender_id,approved_recipient_allowlist,daily_send_limit,email_daily_limit,sms_daily_limit,retry_limit,timezone,updated_at").limit(1) : Promise.resolve({ data: [], error: null }),
      supabase.from("notification_preferences").select("id,user_id,preferred_channel,email_available,sms_available,optional_reminders_enabled,upcoming_days,email_reminders_enabled,sms_reminders_enabled,sms_contact_last4,email_consent_recorded_at,sms_consent_recorded_at,suspended,timezone,updated_at"),
      supabase.from("communication_delivery_contacts").select("id,user_id,channel,destination_mask,status,verified_at,revoked_at,delivery_enabled,delivery_authorised_at,last_delivery_status,last_delivery_at,updated_at").order("updated_at", { ascending: false }),
      supabase.from("communication_events").select("id,template_key,template_version,channel,workflow_type,workflow_reference,patient_id,recipient_user_id,recipient_role,recipient_mask,scheduled_for,status,idempotency_key,optional_message,template_snapshot,safe_payload,attempt_count,provider_reference,failure_reason,delivered_at,created_at").order("created_at", { ascending: false }).limit(200),
      current.role === "admin" ? supabase.from("communication_attempts").select("id,event_id,attempt_number,provider,outcome,provider_reference,failure_code,attempted_at").order("attempted_at", { ascending: false }).limit(200) : Promise.resolve({ data: [], error: null }),
      current.role === "clinician" ? supabase.from("synthetic_provider_directory").select("id,clinician_name,practice_name,organisation_identifier,provider_identifier,messaging_address,capabilities,active").eq("active", true).order("practice_name") : Promise.resolve({ data: [], error: null }),
      current.role === "clinician" ? supabase.from("secure_messages").select("id,patient_id,report_id,report_version,supersedes_report_id,recipient_id,recipient_snapshot,message_identifier,idempotency_key,status,message_snapshot,content_sha256,pdf_bytes,encoded_payload_bytes,message_bytes,attempt_count,failure_code,failure_detail,prepared_at,submitted_at,acknowledged_at").order("prepared_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      current.role === "clinician" ? supabase.from("secure_message_attempts").select("id,message_id,attempt_number,outcome,failure_code,attempted_at").order("attempted_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      current.role === "clinician" ? supabase.from("secure_acknowledgements").select("id,message_id,acknowledgement_identifier,code,detail,received_at,synthetic").order("received_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      supabase.from("evidence_import_items").select("id,evidence_import_id,patient_id,source_item_id,source_version,category,source_status,observed_at,recorded_at,informant,provenance,collected_state,verification,payload,instrument_snapshot,response_snapshot,document_snapshot,supersedes_source_item_id,relevance_status,relevance_note,reviewed_at").order("recorded_at"),
      supabase.from("patient_invitations").select("id,patient_id,invited_email,invited_display_name,relationship_role,status,expires_at,created_by,accepted_by,created_at").order("created_at", { ascending: false }),
      supabase.from("account_closure_requests").select("id,user_id,status,reason,requested_at,resolved_at,profiles!account_closure_requests_user_id_fkey(display_name,role)").order("requested_at", { ascending: false }),
      supabase.from("care_activity_records").select("id,patient_id,activity_type,title,status,occurred_on,ended_on,reported_by,detail,source_kind,source_record_key").order("occurred_on", { ascending: false }),
      supabase.from("physical_monitoring_requirements").select("id,patient_id,measurement_key,schedule_status,due_on,rationale,configured_at").is("superseded_at", null).order("configured_at", { ascending: false }),
      current.role === "clinician" ? supabase.from("patient_documents").select("id,patient_id,title,classification,mime_type,original_filename,content_sha256,byte_length,source_date,provenance,preserved_at").order("preserved_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      supabase.from("care_communication_threads").select("id,patient_id,subject,communication_type,status,created_by,closed_by,closed_at,created_at,updated_at").order("updated_at", { ascending: false }),
      supabase.from("care_communication_entries").select("id,thread_id,patient_id,author_id,author_role,body,created_at").order("created_at"),
      supabase.from("care_message_read_receipts").select("id,thread_id,patient_id,user_id,read_through_at,created_at,updated_at").order("updated_at", { ascending: false }),
      supabase.from("clinical_resources").select("id,resource_key,version,title,description,audience,authoritative_source,authoritative_url,applicability,sharing_permission,evidence_reference_ids,review_status,review_due_on,provisional,is_active").eq("is_active", true).order("title"),
      supabase.from("resource_shares").select("id,patient_id,resource_id,shared_by,note,status,shared_at,withdrawn_at,completed_at,completed_by").order("shared_at", { ascending: false }),
      supabase.from("report_templates").select("id,template_key,version,report_type,title,audience,sections,optional_appendices,review_status,provisional,is_active").eq("is_active", true).order("title"),
      supabase.from("organisation_invitations").select("id,practice_id,invited_email,invited_role,status,expires_at,created_at").order("created_at", { ascending: false }),
      supabase.from("app_session_controls").select("session_id,user_id,device_label,created_at,last_seen_at,revoked_at").order("last_seen_at", { ascending: false }),
      current.role === "admin" ? supabase.rpc("get_operational_metric_summary", { p_since: new Date(Date.now() - 30 * 86400000).toISOString() }) : Promise.resolve({ data: [], error: null }),
      current.role === "admin" ? supabase.from("operational_health_snapshots").select("id,component,status,check_kind,safe_detail,checked_at").order("checked_at", { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      supabase.from("support_requests").select("id,created_by,category,urgency,subject,description,status,assigned_owner,resolution_note,created_at,updated_at").order("updated_at", { ascending: false }),
      supabase.from("data_governance_configuration").select("retention_mode,retention_rules,processor_locations,automatic_deletion_enabled,updated_at").limit(1),
      supabase.from("platform_entitlements").select("id,subject_type,user_id,practice_id,status,feature_keys,starts_at,ends_at,commercial_model,payment_collection_enabled").order("updated_at", { ascending: false }),
      current.role === "admin" ? supabase.from("identity_provider_configurations").select("id,provider_key,display_name,status,pkce_required,secret_storage_status,last_validated_at").order("display_name") : Promise.resolve({ data: [], error: null }),
      current.role === "admin" ? supabase.from("operational_incidents").select("id,reference,component,severity,status,summary,detected_at,resolved_at").order("detected_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      current.role === "admin" ? supabase.from("availability_alerts").select("id,component,status,safe_reason,transport_mode,delivery_status,opened_at,last_detected_at,resolved_at").order("last_detected_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      current.role === "admin" ? supabase.from("recovery_verification_records").select("id,verification_key,environment,backup_sha256,migration_count,table_count,audit_count,artifact_count,assertions_passed,verified_at").order("verified_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      supabase.from("data_correction_requests").select("id,patient_id,record_type,record_reference,requested_correction,status,requested_at").order("requested_at", { ascending: false }),
      supabase.from("thread_connection_requests").select("id,patient_id,receiver_record_ref,source_system,requested_by,requested_role,suggested_categories,status,created_at,expires_at").order("created_at", { ascending: false }),
      supabase.from("product_connections").select("id,patient_id,source_system,status,current_grant_version,feed_cursor,established_at,last_successful_sync_at,failure_since,disconnected_at,disconnect_reason,remote_revoke_status,connection_grants(grant_version,grant_snapshot),sync_inbox(status),received_item_versions(current_status)").order("established_at", { ascending: false }),
      supabase.from("received_item_versions").select("id,patient_id,connection_id,item_key,item_version,contract,category,instrument_key,instrument_version,origin_system,origin_record_id,origin_version,current_status,clinical_status,baseline_status,derivative_review_required,provenance_routes,item_snapshot,received_at").order("received_at", { ascending: false }),
      supabase.from("connection_activity").select("id,patient_id,connection_id,event,actor_type,occurred_at,detail").order("occurred_at", { ascending: false }).limit(200),
    ]);
    const failed = queries.find((query) => query.error);
    if (failed?.error) throw failed.error;
    const [patients, care, guardians, actions, timeline, requests, evidence, measurements, audits, memberships, clinicians, definitions, sessions, responses, results, baselines, catalogue, licenses, usage, measurementProfiles, measurementPlans, planVersions, planItems, reminderDeliveries, reminderPreferences, clinicalReviews, medicationEvents, interventionEvents, tolerability, physicalHealth, sleepRecords, sleepObservations, sleepLayerActivations, sleepDiaryEntries, checkInBudgets, checkInBundles, checkInBundleItems, childParticipationProfiles, childContributions, careModeTransitions, clinicalReferenceConfigurations, clinicalInformation, goals, goalProgress, goalStatusEvents, strengths, observations, resultCorrections, reviewConfigurations, reviewInstances, reviewSections, carePlans, reviewReports, deliveries, evidenceReferences, evidenceFeatures, evidenceMappings, contextualExplanations, evidenceReviewQuestions, evidenceSuggestions, communicationTemplates, communicationSettings, notificationPreferences, communicationDeliveryContacts, communicationEvents, communicationAttempts, providerDirectory, secureMessages, secureAttempts, secureAcknowledgements, evidenceImportItems, patientInvitations, accountClosureRequests, careActivities, physicalRequirements, patientDocuments, careCommunicationThreads, careCommunicationEntries, messageReadReceipts, clinicalResources, resourceShares, reportTemplates, organisationInvitations, appSessions, operationalMetrics, operationalHealth, supportRequests, governanceConfigurations, platformEntitlements, identityProviders, operationalIncidents, availabilityAlerts, recoveryVerifications, correctionRequests, threadConnectionRequests, productConnections, receivedThreadItems, threadActivity] = queries.map((query) => query.data ?? []);
    const relationships = [
      ...care.map((row: any) => ({ id: row.id, patientId: row.patient_id, userId: row.clinician_id, displayName: row.profiles?.display_name ?? "Clinician", role: row.care_role, status: row.status, createdAt: row.created_at })),
      ...guardians.map((row: any) => ({ id: row.id, patientId: row.patient_id, userId: row.guardian_id, displayName: row.profiles?.display_name ?? "Family member", role: "guardian" as const, status: row.status, createdAt: row.created_at })),
    ];
    setState({
      schemaVersion: 1, currentUserId: current.id, users: [current],
      patients: patients.map((row: any) => ({ id: row.id, givenName: row.given_name, age: ageFromBirthYear(row.birth_year), dateOfBirth: row.date_of_birth, growthReferenceSex: row.growth_reference_sex, label: "Synthetic patient", mode: row.tracking_mode, nextReviewDate: row.next_review_date, createdAt: row.created_at })),
      relationships,
      actions: actions.map((row: any) => ({ id: row.id, patientId: row.patient_id, title: row.title, detail: row.detail, dueLabel: dueLabel(row.due_date), status: row.status, audience: row.audience })),
      timeline: timeline.map((row: any) => ({ id: row.id, patientId: row.patient_id, occurredOn: row.occurred_at, title: row.title, detail: row.detail, source: row.source_label })),
      measurementRequests: requests.map((row: any) => ({ id: row.id, patientId: row.patient_id, instrumentKey: row.instrument_key, instrumentVersion: row.instrument_version, instrumentDefinitionId: row.instrument_definition_id, displayName: row.display_name, respondent: row.respondent, status: row.status, requestKind: row.request_kind, planVersionId: row.plan_version_id, dueDate: row.due_date, dueLabel: dueLabel(row.due_date), issuedAt: row.issued_at, completedAt: row.completed_at })),
      measurementProfiles: measurementProfiles.map((row: any) => ({ id: row.id, key: row.profile_key, version: row.version, name: row.name, description: row.description, provisional: row.provisional, definition: row.definition })),
      measurementPlans: measurementPlans.map((row: any) => ({ id: row.id, patientId: row.patient_id, name: row.name, status: row.status, currentVersion: row.current_version, updatedAt: row.updated_at })),
      measurementPlanVersions: planVersions.map((row: any) => ({ id: row.id, planId: row.plan_id, patientId: row.patient_id, version: row.version, profileKey: row.profile_key, profileVersion: row.profile_version, stageKey: row.stage_key, status: row.status, effectiveFrom: row.effective_from, effectiveTo: row.effective_to, reason: row.reason })),
      measurementPlanItems: planItems.map((row: any) => ({ id: row.id, planVersionId: row.plan_version_id, instrumentDefinitionId: row.instrument_definition_id, informant: row.informant, cadence: row.cadence, intervalDays: row.interval_days, dueOffsetDays: row.due_offset_days, isEnabled: row.is_enabled })),
      reminderDeliveries: reminderDeliveries.map((row: any) => ({ id: row.id, requestId: row.request_id, patientId: row.patient_id, recipientRole: row.recipient_role, reminderKind: row.reminder_kind, channel: row.channel, status: row.status, scheduledFor: row.scheduled_for, deliveredAt: row.delivered_at })),
      reminderPreferences: reminderPreferences.map((row: any) => ({ id: row.id, patientId: row.patient_id, userId: row.user_id, channel: row.channel, upcomingDays: row.upcoming_days, overdueEnabled: row.overdue_enabled, isEnabled: row.is_enabled })),
      evidenceImports: evidence.map((row: any) => ({ id: row.id, packageId: row.package_id, patientId: row.patient_id, sourceSystem: row.source_system, sourceRecordId: row.source_record_id, sourceVersion: row.source_version, importedAt: row.imported_at, importedBy: row.imported_by, originalPackage: row.original_package, packageKind: row.package_kind, sharingAuthorisation: row.sharing_authorisation, patientMatchSnapshot: row.patient_match_snapshot, sealSnapshot: row.seal_snapshot })),
      evidenceImportItems: evidenceImportItems.map((row: any) => ({ id: row.id, evidenceImportId: row.evidence_import_id, patientId: row.patient_id, sourceItemId: row.source_item_id, sourceVersion: row.source_version, category: row.category, sourceStatus: row.source_status, observedAt: row.observed_at, recordedAt: row.recorded_at, informant: row.informant, provenance: row.provenance, collectedState: row.collected_state, verification: row.verification, payload: row.payload, instrumentSnapshot: row.instrument_snapshot, responseSnapshot: row.response_snapshot, documentSnapshot: row.document_snapshot, supersedesSourceItemId: row.supersedes_source_item_id, relevanceStatus: row.relevance_status, relevanceNote: row.relevance_note, reviewedAt: row.reviewed_at })),
      measurementImports: measurements.map((row: any) => ({ importId: row.id, exchangeId: row.exchange_id, patientId: row.patient_id, instrumentKey: row.instrument_key, instrumentVersion: row.instrument_version, respondent: row.respondent, importedAt: row.imported_at, importedBy: row.imported_by, originalImport: row.original_import, recordedAt: row.measured_at ?? row.original_import?.recordedAt, exportedAt: row.exported_at, submittedAt: row.submitted_at, measuredAt: row.measured_at, definitionHash: row.definition_hash, informantIdentity: row.informant_identity ?? {}, scoringProvenance: row.scoring_provenance ?? {}, sharingAuthorisation: row.sharing_authorisation ?? {}, patientMatchSnapshot: row.patient_match_snapshot ?? {} })),
      instrumentDefinitions: definitions.map((row: any) => ({ id: row.id, key: row.instrument_key, version: row.instrument_version, displayName: row.display_name, contentHash: row.content_hash, familyKey: row.family_key, technicalStatus: row.technical_status, availability: row.availability_scope, isActive: row.is_active, releaseDate: row.release_date, sourceReferences: row.source_references ?? [], definition: row.definition })),
      measurementSessions: sessions.map((row: any) => ({ id: row.id, patientId: row.patient_id, requestId: row.request_id, instrumentKey: row.instrument_key, instrumentVersion: row.instrument_version, definitionHash: row.definition_hash, informant: row.informant, status: row.status, context: row.context, startedAt: row.started_at, savedAt: row.saved_at, submittedAt: row.submitted_at, contributorId: row.contributor_id, invitationId: row.invitation_id, externalInformantId: row.external_informant_id, contributorLabel: row.contributor_label, assistance: row.assistance ?? {}, responses: responses.filter((item: any) => item.session_id === row.id).map((item: any) => ({ itemKey: item.item_key, state: item.state, rawValue: item.raw_value, savedAt: item.saved_at })) })),
      measurementResults: results.filter((row: any) => !resultCorrections.some((item: any) => item.result_id === row.id)).map((row: any) => {
        const session = sessions.find((item: any) => item.id === row.session_id);
        const raterKey = session?.context?.raterKey ?? session?.external_informant_id ?? session?.contributor_id ?? session?.invitation_id ?? `${row.informant}:unidentified`;
        return { id: row.id, sessionId: row.session_id, patientId: row.patient_id, instrumentKey: row.instrument_key, instrumentVersion: row.instrument_version, informant: row.informant, observedOn: row.observed_on, scoringKey: row.scoring_key, scoringVersion: row.scoring_version, values: row.values, answeredCounts: row.answered_counts, calculationProvenance: row.calculation_provenance, sourceKind: "collected" as const, raterKey, raterLabel: session?.contributor_label ?? row.informant };
      }),
      measurementBaselines: baselines.map((row: any) => ({ id: row.id, patientId: row.patient_id, resultId: row.result_id, measurementImportId: row.measurement_import_id, baselineType: row.baseline_type, confirmedAt: row.confirmed_at, confirmedBy: row.confirmed_by, note: row.note })),
      instrumentCatalogue: catalogue.map((row: any) => ({ familyKey: row.family_key, fullName: row.full_name, abbreviatedName: row.abbreviated_name, measurementDomain: row.measurement_domain, purpose: row.purpose, description: row.description, eligibleInformants: row.eligible_informants, ageGroups: row.age_groups, intendedUses: row.intended_uses, technicalStatus: row.technical_status, licensingStatus: row.licensing_status, clinicalStatus: row.clinical_status, lifecycleStatus: row.lifecycle_status, availability: row.availability, currentDefinitionVersion: row.current_definition_version, authoritativeSourceUrl: row.authoritative_source_url, outstandingIssues: row.outstanding_issues, updatedAt: row.updated_at })),
      instrumentLicenses: licenses.map((row: any) => ({ id: row.id, familyKey: row.family_key, instrumentVersion: row.instrument_version, copyrightOwner: row.copyright_owner, officialSourceUrl: row.official_source_url, permissionStatus: row.permission_status, permissionRequestId: row.permission_request_id, applicationDate: row.application_date, approvalDate: row.approval_date, approvedOrganisation: row.approved_organisation, approvedProducts: row.approved_products, approvedIntendedUses: row.approved_intended_uses, approvedVersions: row.approved_versions, approvedLanguages: row.approved_languages, digitalReproductionRights: row.digital_reproduction_rights, scoringRights: row.scoring_rights, commercialUseRights: row.commercial_use_rights, modificationRestrictions: row.modification_restrictions, attributionRequirements: row.attribution_requirements, geographicRestrictions: row.geographic_restrictions, expiryOrRenewal: row.expiry_or_renewal, supportingDocuments: row.supporting_documents, outstandingQuestions: row.outstanding_questions, responsiblePerson: row.responsible_person, lastVerifiedOn: row.last_verified_on, updatedAt: row.updated_at })),
      instrumentUsage: usage.map((row: any) => ({ familyKey: row.family_key, startedCount: Number(row.started_count), submittedCount: Number(row.submitted_count), lastUsedAt: row.last_used_at })),
      clinicalReviews: clinicalReviews.map((row: any) => ({ id: row.id, patientId: row.patient_id, reviewedOn: row.reviewed_on, summary: row.summary, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key })),
      medicationEvents: medicationEvents.map((row: any) => ({ id: row.id, patientId: row.patient_id, eventType: row.event_type, medicationName: row.medication_name, formulation: row.formulation, doseValue: row.dose_value === null ? null : Number(row.dose_value), doseUnit: row.dose_unit, schedule: row.schedule, adherence: row.adherence, reason: row.reason, occurredOn: row.occurred_on, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key })),
      interventionEvents: interventionEvents.map((row: any) => ({ id: row.id, patientId: row.patient_id, interventionType: row.intervention_type, title: row.title, detail: row.detail, occurredOn: row.occurred_on, endedOn: row.ended_on, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key })),
      tolerabilityObservations: tolerability.map((row: any) => ({ id: row.id, patientId: row.patient_id, symptom: row.symptom, observationKey: row.observation_key, responseState: row.response_state, severity: row.severity, impact: row.impact, notes: row.notes, observedOn: row.observed_on, informant: row.informant, treatmentContext: row.treatment_context, isBaseline: row.is_baseline, originalResponse: row.original_response, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key })),
      physicalHealthMeasurements: physicalHealth.map((row: any) => ({ id: row.id, patientId: row.patient_id, observedOn: row.observed_on, heightCm: numberOrNull(row.height_cm), weightKg: numberOrNull(row.weight_kg), systolicBp: row.systolic_bp, diastolicBp: row.diastolic_bp, heartRate: row.heart_rate, bmi: numberOrNull(row.bmi), ageMonths: numberOrNull(row.age_months), heightZ: numberOrNull(row.height_z), heightPercentile: numberOrNull(row.height_percentile), weightZ: numberOrNull(row.weight_z), weightPercentile: numberOrNull(row.weight_percentile), bmiZ: numberOrNull(row.bmi_z), bmiPercentile: numberOrNull(row.bmi_percentile), calculationProvenance: row.calculation_provenance, growthReference: row.growth_reference, context: row.context, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key, recordStatus: row.record_status, correctionReason: row.correction_reason, correctedAt: row.corrected_at })),
      sleepRecords: sleepRecords.map((row: any) => ({ id: row.id, patientId: row.patient_id, status: row.status, createdAt: row.created_at })),
      sleepObservations: sleepObservations.map((row: any) => ({ id: row.id, sleepRecordId: row.sleep_record_id, patientId: row.patient_id, observedOn: row.observed_on, informant: row.informant, responseState: row.response_state, sleepLatencyBand: row.sleep_latency_band, bedtime: row.bedtime, wakeTime: row.wake_time, context: row.context, stageKey: row.stage_key, linkedMedicationEventId: row.linked_medication_event_id, baselineStatus: row.baseline_status, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key, createdAt: row.created_at })),
      sleepLayerActivations: sleepLayerActivations.map((row: any) => ({ id: row.id, patientId: row.patient_id, layerKey: row.layer_key, status: row.status, activatedOn: row.activated_on, dueOn: row.due_on, rationale: row.rationale, governanceSnapshot: row.governance_snapshot, createdAt: row.created_at })),
      sleepDiaryEntries: sleepDiaryEntries.map((row: any) => ({ id: row.id, activationId: row.activation_id, patientId: row.patient_id, diaryDate: row.diary_date, responseState: row.response_state, bedtime: row.bedtime, sleepOnsetTime: row.sleep_onset_time, wakeTime: row.wake_time, nightWakings: row.night_wakings, daytimeImpact: row.daytime_impact, informant: row.informant, createdAt: row.created_at })),
      checkInBudgetConfigurations: checkInBudgets.map((row: any) => ({ audience: row.audience, targetSeconds: row.target_seconds, ceilingSeconds: row.ceiling_seconds, maximumOptionalInstruments: row.maximum_optional_instruments, version: row.version, clinicalStatus: row.clinical_status })),
      checkInBundles: checkInBundles.map((row: any) => ({ id: row.id, patientId: row.patient_id, audience: row.audience, stageKey: row.stage_key, expectedSeconds: row.expected_seconds, targetSeconds: row.target_seconds, ceilingSeconds: row.ceiling_seconds, exceedsCeiling: row.exceeds_ceiling, exceptionReason: row.exception_reason, status: row.status, bundleVersion: row.bundle_version, createdAt: row.created_at })),
      checkInBundleItems: checkInBundleItems.map((row: any) => ({ id: row.id, bundleId: row.bundle_id, itemKey: row.item_key, itemType: row.item_type, label: row.label, expectedSeconds: row.expected_seconds, required: row.required, selected: row.selected, rotationGroup: row.rotation_group, governanceSnapshot: row.governance_snapshot })),
      childParticipationProfiles: childParticipationProfiles.map((row: any) => ({ id: row.id, patientId: row.patient_id, status: row.status, participationMode: row.participation_mode, remoteCollectionEnabled: false as const, guardianAuthority: row.guardian_authority, assentStatus: row.assent_status, confidentialityScope: row.confidentiality_scope, updatedAt: row.updated_at })),
      childStructuredContributions: childContributions.map((row: any) => ({ id: row.id, patientId: row.patient_id, profileId: row.profile_id, observedOn: row.observed_on, category: row.category, responseKind: row.response_kind, responseValue: row.response_value, ageAtContribution: Number(row.age_at_contribution), createdAt: row.created_at })),
      careModeTransitions: careModeTransitions.map((row: any) => ({ id: row.id, patientId: row.patient_id, fromMode: row.from_mode, toMode: row.to_mode, status: row.status, requestedClinicianEmail: row.requested_clinician_email, sharingScope: row.sharing_scope, preservationSnapshot: row.preservation_snapshot, requestedAt: row.requested_at, resolvedAt: row.resolved_at, resolutionNote: row.resolution_note })),
      clinicalReferenceConfigurations: clinicalReferenceConfigurations.map((row: any) => ({ referenceKey: row.reference_key, title: row.title, sourceUrl: row.source_url, sourceVersion: row.source_version, intendedUse: row.intended_use, limitation: row.limitation, implementationStatus: row.implementation_status, serverControlled: row.server_controlled })),
      threadConnectionRequests: threadConnectionRequests.map((row: any) => ({ id: row.id, patientId: row.patient_id, receiverRecordRef: row.receiver_record_ref, sourceSystem: row.source_system, requestedBy: row.requested_by, requestedRole: row.requested_role, suggestedCategories: row.suggested_categories, status: row.status, createdAt: row.created_at, expiresAt: row.expires_at })),
      productConnections: productConnections.map((row: any) => {
        const currentGrant = (row.connection_grants ?? []).find((candidate: any) => candidate.grant_version === row.current_grant_version)?.grant_snapshot ?? {};
        return { id: row.id, patientId: row.patient_id, sourceSystem: row.source_system, status: row.status, currentGrantVersion: row.current_grant_version, feedCursor: Number(row.feed_cursor), establishedAt: row.established_at, lastSuccessfulSyncAt: row.last_successful_sync_at, failureSince: row.failure_since, disconnectedAt: row.disconnected_at, disconnectReason: row.disconnect_reason, remoteRevokeStatus: row.remote_revoke_status, syncMode: currentGrant.syncMode ?? "automatic", selectionMode: currentGrant.selectionMode ?? "all_eligible", pendingCount: (row.sync_inbox ?? []).filter((candidate: any) => ["pending", "processing", "retry_wait"].includes(candidate.status)).length, deadLetterCount: (row.sync_inbox ?? []).filter((candidate: any) => candidate.status === "dead_letter").length, currentItemCount: (row.received_item_versions ?? []).filter((candidate: any) => candidate.current_status === "current").length };
      }),
      receivedThreadItems: receivedThreadItems.map((row: any) => ({ id: row.id, patientId: row.patient_id, connectionId: row.connection_id, itemKey: row.item_key, itemVersion: row.item_version, contract: row.contract, category: row.category, instrumentKey: row.instrument_key, instrumentVersion: row.instrument_version, originSystem: row.origin_system, originRecordId: row.origin_record_id, originVersion: row.origin_version, currentStatus: row.current_status, clinicalStatus: row.clinical_status, baselineStatus: row.baseline_status, derivativeReviewRequired: row.derivative_review_required, provenanceRoutes: row.provenance_routes, itemSnapshot: row.item_snapshot, receivedAt: row.received_at })),
      threadActivity: threadActivity.map((row: any) => ({ id: row.id, patientId: row.patient_id, connectionId: row.connection_id, event: row.event, actorType: row.actor_type, occurredAt: row.occurred_at, detail: row.detail })),
      clinicalInformationRecords: clinicalInformation.map((row: any) => ({ id: row.id, patientId: row.patient_id, recordType: row.record_type, status: row.status, title: row.title, detail: row.detail, observedOn: row.observed_on, setting: row.setting, structuredData: row.structured_data, clinicianId: row.clinician_id, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key, createdAt: row.created_at })),
      careActivityRecords: careActivities.map((row: any) => ({ id: row.id, patientId: row.patient_id, activityType: row.activity_type, title: row.title, status: row.status, occurredOn: row.occurred_on, endedOn: row.ended_on, reportedBy: row.reported_by, detail: row.detail, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key })),
      physicalMonitoringRequirements: physicalRequirements.map((row: any) => ({ id: row.id, patientId: row.patient_id, measurementKey: row.measurement_key, scheduleStatus: row.schedule_status, dueOn: row.due_on, rationale: row.rationale, configuredAt: row.configured_at })),
      patientDocuments: patientDocuments.map((row: any) => ({ id: row.id, patientId: row.patient_id, title: row.title, classification: row.classification, mimeType: row.mime_type, originalFilename: row.original_filename, contentSha256: row.content_sha256, byteLength: row.byte_length, sourceDate: row.source_date, provenance: row.provenance, preservedAt: row.preserved_at })),
      personalisedGoals: goals.map((row: any) => ({ id: row.id, patientId: row.patient_id, title: row.title, description: row.description, ownerType: row.owner_type, measurementType: row.measurement_type, unit: row.unit, targetDate: row.target_date, status: row.status, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key })),
      goalProgress: goalProgress.map((row: any) => ({ id: row.id, goalId: row.goal_id, patientId: row.patient_id, observedOn: row.observed_on, value: row.value, note: row.note, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key })),
      goalStatusEvents: goalStatusEvents.map((row: any) => ({ id: row.id, goalId: row.goal_id, patientId: row.patient_id, fromStatus: row.from_status, toStatus: row.to_status, reason: row.reason, actorId: row.actor_id, createdAt: row.created_at })),
      strengthReflections: strengths.map((row: any) => ({ id: row.id, patientId: row.patient_id, category: row.category, reflection: row.reflection, observedOn: row.observed_on, informant: row.informant, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key })),
      everydayObservations: observations.map((row: any) => ({ id: row.id, patientId: row.patient_id, category: row.category, observationDate: row.observation_date, observation: row.observation, informant: row.informant, version: row.version, supersedesId: row.supersedes_id, correctionReason: row.correction_reason, sourceKind: row.source_kind, sourceRecordKey: row.source_record_key, submittedAt: row.submitted_at })),
      measurementResultCorrections: resultCorrections.map((row: any) => ({ id: row.id, patientId: row.patient_id, resultId: row.result_id, canonicalResultId: row.canonical_result_id, correctionType: row.correction_type, reason: row.reason, correctedAt: row.corrected_at })),
      reviewConfigurations: reviewConfigurations.map((row: any) => ({ id: row.id, key: row.configuration_key, version: row.version, name: row.name, provisional: row.provisional, sections: row.sections, checklist: row.checklist, sourceReferences: row.source_references, applicableReviewTypes: row.applicable_review_types ?? [] })),
      reviewInstances: reviewInstances.map((row: any) => ({ id: row.id, patientId: row.patient_id, reviewerId: row.reviewer_id, reviewType: row.review_type, status: row.status, configurationKey: row.configuration_key, configurationVersion: row.configuration_version, scheduledOn: row.scheduled_on, startedAt: row.started_at, approvedAt: row.approved_at, previousReviewId: row.previous_review_id, preparationSnapshot: row.preparation_snapshot, createdAt: row.created_at })),
      reviewSections: reviewSections.map((row: any) => ({ id: row.id, reviewId: row.review_id, patientId: row.patient_id, sectionKey: row.section_key, status: row.status, content: row.content, sourceReferences: row.source_references, statusReason: row.status_reason, updatedAt: row.updated_at })),
      carePlanVersions: carePlans.map((row: any) => ({ id: row.id, patientId: row.patient_id, reviewId: row.review_id, version: row.version, status: row.status, content: row.content, sourceSnapshot: row.source_snapshot, approvedAt: row.approved_at, supersedesId: row.supersedes_id })),
      reviewReports: reviewReports.map((row: any) => ({ id: row.id, reviewId: row.review_id, patientId: row.patient_id, audience: row.audience, version: row.version, status: row.status, title: row.title, documentType: row.document_type, templateKey: row.template_key, templateVersion: row.template_version, content: row.content, sourceSnapshot: row.source_snapshot, generationProvenance: row.generation_provenance, reviewerId: row.reviewer_id, authorId: row.author_id, approvedBy: row.approved_by, evidenceSnapshot: row.evidence_snapshot ?? [], approvedAt: row.approved_at, supersedesId: row.supersedes_id, revokedAt: row.revoked_at, revocationReason: row.revocation_reason ?? "", sharingStatus: row.sharing_status ?? "withheld", sharedAt: row.shared_at, sharedBy: row.shared_by, createdAt: row.created_at })),
      reportDeliveryRecords: deliveries.map((row: any) => ({ id: row.id, reportId: row.report_id, patientId: row.patient_id, intendedRecipient: row.intended_recipient, recipientOrganisation: row.recipient_organisation, status: row.status, idempotencyKey: row.idempotency_key, deliveryTimestamp: row.delivery_timestamp, acknowledgement: row.acknowledgement, failureDetail: row.failure_detail })),
      evidenceReferences: evidenceReferences.map((row: any) => ({ id: row.id, fullCitation: row.full_citation, publicationTitle: row.publication_title, authors: row.authors, publicationDate: row.publication_date, doi: row.doi, authoritativeUrl: row.authoritative_url, evidenceCategory: row.evidence_category, clinicalTopics: row.clinical_topics, relevantFindings: row.relevant_findings, evidenceSummary: row.evidence_summary, productRationale: row.product_rationale, applicabilityLimitations: row.applicability_limitations, sourceVersion: row.source_version, reviewStatus: row.review_status, reviewedOn: row.reviewed_on, provenance: row.provenance, relatedPublicationIds: row.related_publication_ids, isActive: row.is_active, demoVisible: row.demo_visible, updatedAt: row.updated_at })),
      evidenceFeatures: evidenceFeatures.map((row: any) => ({ key: row.feature_key, label: row.label, description: row.description, type: row.feature_type })),
      evidenceMappings: evidenceMappings.map((row: any) => ({ referenceId: row.reference_id, featureKey: row.feature_key, relationshipType: row.relationship_type, rationale: row.rationale, status: row.status, reviewedOn: row.reviewed_on, demoVisible: row.demo_visible })),
      contextualExplanations: contextualExplanations.map((row: any) => ({ key: row.explanation_key, title: row.title, rationale: row.concise_rationale, plainLanguageRationale: row.plain_language_rationale, featureKey: row.feature_key, referenceIds: row.reference_ids, audiences: row.audiences, version: row.version, reviewStatus: row.review_status, provenance: row.provenance, useCaseId: row.use_case_id, contextualQuestion: row.contextual_question, detailedRationale: row.detailed_rationale, evidenceStatus: row.evidence_status, limitations: row.limitations, designDecisions: row.design_decisions, mustNotSay: row.must_not_say, interfaceLocations: row.interface_locations, demoVisible: row.demo_visible })),
      careCommunicationThreads: careCommunicationThreads.map((row: any) => ({ id: row.id, patientId: row.patient_id, subject: row.subject, communicationType: row.communication_type, status: row.status, createdBy: row.created_by, closedBy: row.closed_by, closedAt: row.closed_at, createdAt: row.created_at, updatedAt: row.updated_at })),
      careCommunicationEntries: careCommunicationEntries.map((row: any) => ({ id: row.id, threadId: row.thread_id, patientId: row.patient_id, authorId: row.author_id, authorRole: row.author_role, body: row.body, createdAt: row.created_at })),
      messageReadReceipts: messageReadReceipts.map((row: any) => ({ id: row.id, threadId: row.thread_id, patientId: row.patient_id, userId: row.user_id, readThroughAt: row.read_through_at, createdAt: row.created_at, updatedAt: row.updated_at })),
      clinicalResources: clinicalResources.map((row: any) => ({ id: row.id, key: row.resource_key, version: row.version, title: row.title, description: row.description, audience: row.audience, authoritativeSource: row.authoritative_source, authoritativeUrl: row.authoritative_url, applicability: row.applicability, sharingPermission: row.sharing_permission, evidenceReferenceIds: row.evidence_reference_ids, reviewStatus: row.review_status, reviewDueOn: row.review_due_on, provisional: row.provisional, isActive: row.is_active })),
      resourceShares: resourceShares.map((row: any) => ({ id: row.id, patientId: row.patient_id, resourceId: row.resource_id, sharedBy: row.shared_by, note: row.note, status: row.status, sharedAt: row.shared_at, withdrawnAt: row.withdrawn_at, completedAt: row.completed_at, completedBy: row.completed_by })),
      reportTemplates: reportTemplates.map((row: any) => ({ id: row.id, key: row.template_key, version: row.version, reportType: row.report_type, title: row.title, audience: row.audience, sections: row.sections, optionalAppendices: row.optional_appendices, reviewStatus: row.review_status, provisional: row.provisional, isActive: row.is_active })),
      evidenceReviewQuestions: evidenceReviewQuestions.map((row: any) => ({ id: row.id, priority: row.priority, question: row.question, useCaseIds: row.use_case_ids, status: row.status, provenance: row.provenance })),
      evidenceSuggestions: evidenceSuggestions.map((row: any) => ({ id: row.id, doiOrUrl: row.doi_or_url, publicationTitle: row.publication_title, relevance: row.relevance, potentialImplications: row.potential_implications, status: row.status, createdAt: row.created_at })),
      communicationTemplates: communicationTemplates.map((row: any) => ({ id: row.id, key: row.template_key, channel: row.channel, version: row.version, displayName: row.display_name, purpose: row.purpose, subjectTemplate: row.subject_template, bodyTemplate: row.body_template, htmlTemplate: row.html_template, mandatory: row.mandatory, active: row.active, contentPolicy: row.content_policy })),
      communicationSettings: communicationSettings[0] ? { provider: communicationSettings[0].provider, environmentMode: communicationSettings[0].environment_mode, productionDeliveryEnabled: communicationSettings[0].production_delivery_enabled, emailProviderStatus: communicationSettings[0].email_provider_status, smsProviderStatus: communicationSettings[0].sms_provider_status, australianProcessingStatus: communicationSettings[0].australian_processing_status, senderDomain: communicationSettings[0].sender_domain, smsSenderId: communicationSettings[0].sms_sender_id, approvedRecipientAllowlist: communicationSettings[0].approved_recipient_allowlist, dailySendLimit: communicationSettings[0].daily_send_limit, emailDailyLimit: communicationSettings[0].email_daily_limit, smsDailyLimit: communicationSettings[0].sms_daily_limit, retryLimit: communicationSettings[0].retry_limit, timezone: communicationSettings[0].timezone, updatedAt: communicationSettings[0].updated_at } : null,
      notificationPreferences: notificationPreferences.map((row: any) => ({ id: row.id, userId: row.user_id, preferredChannel: row.preferred_channel, emailAvailable: row.email_available, smsAvailable: row.sms_available, optionalRemindersEnabled: row.optional_reminders_enabled, upcomingDays: row.upcoming_days, emailRemindersEnabled: row.email_reminders_enabled, smsRemindersEnabled: row.sms_reminders_enabled, smsContactLast4: row.sms_contact_last4, emailConsentRecordedAt: row.email_consent_recorded_at, smsConsentRecordedAt: row.sms_consent_recorded_at, suspended: row.suspended, timezone: row.timezone, updatedAt: row.updated_at })),
      communicationDeliveryContacts: communicationDeliveryContacts.map((row: any) => ({ id: row.id, userId: row.user_id, channel: row.channel, destinationMask: row.destination_mask, status: row.status, verifiedAt: row.verified_at, revokedAt: row.revoked_at, deliveryEnabled: row.delivery_enabled, deliveryAuthorisedAt: row.delivery_authorised_at, lastDeliveryStatus: row.last_delivery_status, lastDeliveryAt: row.last_delivery_at, updatedAt: row.updated_at })),
      communicationEvents: communicationEvents.map((row: any) => ({ id: row.id, templateKey: row.template_key, templateVersion: row.template_version, channel: row.channel, workflowType: row.workflow_type, workflowReference: row.workflow_reference, patientId: row.patient_id, recipientUserId: row.recipient_user_id, recipientRole: row.recipient_role, recipientMask: row.recipient_mask, scheduledFor: row.scheduled_for, status: row.status, idempotencyKey: row.idempotency_key, optionalMessage: row.optional_message, templateSnapshot: row.template_snapshot ?? {}, safePayload: row.safe_payload, attemptCount: row.attempt_count, providerReference: row.provider_reference, failureReason: row.failure_reason, deliveredAt: row.delivered_at, createdAt: row.created_at })),
      communicationAttempts: communicationAttempts.map((row: any) => ({ id: row.id, eventId: row.event_id, attemptNumber: row.attempt_number, provider: row.provider, outcome: row.outcome, providerReference: row.provider_reference, failureCode: row.failure_code, attemptedAt: row.attempted_at })),
      syntheticProviderDirectory: providerDirectory.map((row: any) => ({ id: row.id, clinicianName: row.clinician_name, practiceName: row.practice_name, organisationIdentifier: row.organisation_identifier, providerIdentifier: row.provider_identifier, messagingAddress: row.messaging_address, capabilities: row.capabilities, active: row.active })),
      secureMessages: secureMessages.map((row: any) => ({ id: row.id, patientId: row.patient_id, reportId: row.report_id, reportVersion: row.report_version, supersedesReportId: row.supersedes_report_id, recipientId: row.recipient_id, recipientSnapshot: row.recipient_snapshot, messageIdentifier: row.message_identifier, idempotencyKey: row.idempotency_key, status: row.status, messageSnapshot: row.message_snapshot, contentSha256: row.content_sha256, pdfBytes: row.pdf_bytes, encodedPayloadBytes: row.encoded_payload_bytes, messageBytes: row.message_bytes, attemptCount: row.attempt_count, failureCode: row.failure_code, failureDetail: row.failure_detail, preparedAt: row.prepared_at, submittedAt: row.submitted_at, acknowledgedAt: row.acknowledged_at })),
      secureMessageAttempts: secureAttempts.map((row: any) => ({ id: row.id, messageId: row.message_id, attemptNumber: row.attempt_number, outcome: row.outcome, failureCode: row.failure_code, attemptedAt: row.attempted_at })),
      secureAcknowledgements: secureAcknowledgements.map((row: any) => ({ id: row.id, messageId: row.message_id, acknowledgementIdentifier: row.acknowledgement_identifier, code: row.code, detail: row.detail, receivedAt: row.received_at, synthetic: true as const })),
      auditEvents: audits.map((row: any) => ({ id: row.id, occurredAt: row.occurred_at, actorId: row.actor_id ?? "system", patientId: row.patient_id, action: row.action, detail: row.detail })),
      practices: memberships.map((row: any) => ({ id: row.id, practiceId: row.practice_id, practiceName: row.practices?.name ?? "Practice", clinicianId: row.clinician_id, clinicianName: row.profiles?.display_name ?? "Clinician", role: row.practice_role, status: row.status, configuration: row.practices?.configuration ?? {}, organisationStatus: row.practices?.status ?? "active" })),
      pendingClinicians: clinicians.map((row: any) => ({ id: row.id, displayName: row.display_name, role: row.role, status: row.status, subtitle: row.status_reason ?? "Awaiting administrative review", phone: row.phone, professionalTitle: row.professional_title, registrationAuthority: row.registration_authority, registrationNumber: row.registration_number, practiceAffiliation: row.practice_affiliation, professionalDetailsSubmittedAt: row.professional_details_submitted_at })),
      patientInvitations: patientInvitations.map((row: any) => ({ id: row.id, patientId: row.patient_id, invitedEmail: row.invited_email, invitedDisplayName: row.invited_display_name, role: row.relationship_role, status: row.status, expiresAt: row.expires_at, createdBy: row.created_by, acceptedBy: row.accepted_by, createdAt: row.created_at })),
      accountClosureRequests: accountClosureRequests.map((row: any) => ({ id: row.id, userId: row.user_id, status: row.status, reason: row.reason, requestedAt: row.requested_at, resolvedAt: row.resolved_at, userDisplayName: row.profiles?.display_name, userRole: row.profiles?.role })),
      platformOperations: {
        organisationInvitations: organisationInvitations.map((row: any) => ({ id: row.id, practiceId: row.practice_id, invitedEmail: row.invited_email, invitedRole: row.invited_role, status: row.status, expiresAt: row.expires_at, createdAt: row.created_at })),
        sessions: appSessions.map((row: any) => ({ sessionId: row.session_id, userId: row.user_id, deviceLabel: row.device_label, createdAt: row.created_at, lastSeenAt: row.last_seen_at, revokedAt: row.revoked_at })),
        metrics: operationalMetrics.map((row: any) => ({ eventKey: row.event_key, completedCount: Number(row.completed_count), failedCount: Number(row.failed_count), medianDurationMs: row.median_duration_ms == null ? null : Number(row.median_duration_ms), lastSeenAt: row.last_seen_at })),
        health: operationalHealth.map((row: any) => ({ id: row.id, component: row.component, status: row.status, checkKind: row.check_kind, safeDetail: row.safe_detail ?? {}, checkedAt: row.checked_at })),
        supportRequests: supportRequests.map((row: any) => ({ id: row.id, createdBy: row.created_by, category: row.category, urgency: row.urgency, subject: row.subject, description: row.description, status: row.status, assignedOwner: row.assigned_owner, resolutionNote: row.resolution_note, createdAt: row.created_at, updatedAt: row.updated_at })),
        governanceConfiguration: governanceConfigurations[0] ? { retentionMode: governanceConfigurations[0].retention_mode, retentionRules: governanceConfigurations[0].retention_rules, processorLocations: governanceConfigurations[0].processor_locations, automaticDeletionEnabled: false as const, updatedAt: governanceConfigurations[0].updated_at } : null,
        entitlements: platformEntitlements.map((row: any) => ({ id: row.id, subjectType: row.subject_type, userId: row.user_id, practiceId: row.practice_id, status: row.status, featureKeys: row.feature_keys, startsAt: row.starts_at, endsAt: row.ends_at, commercialModel: row.commercial_model, paymentCollectionEnabled: false as const })),
        identityProviders: identityProviders.map((row: any) => ({ id: row.id, providerKey: row.provider_key, displayName: row.display_name, status: row.status, pkceRequired: row.pkce_required, secretStorageStatus: row.secret_storage_status, lastValidatedAt: row.last_validated_at })),
        incidents: operationalIncidents.map((row: any) => ({ id: row.id, reference: row.reference, component: row.component, severity: row.severity, status: row.status, summary: row.summary, detectedAt: row.detected_at, resolvedAt: row.resolved_at })),
        availabilityAlerts: availabilityAlerts.map((row: any) => ({ id: row.id, component: row.component, status: row.status, safeReason: row.safe_reason, transportMode: row.transport_mode, deliveryStatus: row.delivery_status, openedAt: row.opened_at, lastDetectedAt: row.last_detected_at, resolvedAt: row.resolved_at })),
        recoveryVerifications: recoveryVerifications.map((row: any) => ({ id: row.id, verificationKey: row.verification_key, environment: row.environment, backupSha256: row.backup_sha256, migrationCount: Number(row.migration_count), tableCount: Number(row.table_count), auditCount: Number(row.audit_count), artifactCount: Number(row.artifact_count), assertionsPassed: Number(row.assertions_passed), verifiedAt: row.verified_at })),
        correctionRequests: correctionRequests.map((row: any) => ({ id: row.id, patientId: row.patient_id, recordType: row.record_type, recordReference: row.record_reference, requestedCorrection: row.requested_correction, status: row.status, requestedAt: row.requested_at })),
      },
    });
    setLoading(false);
  }

  useEffect(() => {
    void refresh().catch((cause) => { setError(cause instanceof Error ? cause.message : "Unable to load Threadline."); setLoading(false); });
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecoveringPassword(true);
      if (event === "SIGNED_OUT") void refresh().catch(() => undefined);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function mutate(name: string, args: Record<string, unknown>) {
    if (!supabase) throw new Error(configurationError ?? "Threadline is not configured.");
    const { error: rpcError } = await supabase.rpc(name, args);
    if (rpcError) throw rpcError;
    await refresh();
  }

  async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    if (!supabase) throw new Error(configurationError ?? "Threadline is not configured.");
    const { data, error: rpcError } = await supabase.rpc(name, args);
    if (rpcError) throw rpcError;
    await refresh();
    return data as T;
  }

  async function recordOperationalEventBestEffort(
    eventKey: string,
    outcome: "completed" | "failed",
    dimensions: Record<string, string | number | boolean> = {},
  ) {
    if (!supabase) return;
    await supabase.rpc("record_operational_event", {
      p_event_key: eventKey,
      p_outcome: outcome,
      p_duration_ms: null,
      p_dimensions: dimensions,
    }).then(() => undefined, () => undefined);
  }

  const value = useMemo<DemoContextValue>(() => ({
    state, store, user, loading, error, recoveringPassword,
    async signIn(email, password) {
      if (!supabase) throw new Error(configurationError ?? "Threadline is not configured.");
      setError(null);
      setLoading(true);
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) {
        setLoading(false);
        throw authError;
      }
      try {
        await refresh();
      } catch (cause) {
        setLoading(false);
        throw cause;
      }
    },
    async register(input) {
      if (!supabase) throw new Error(configurationError ?? "Threadline is not configured.");
      const names = input.displayName.trim().split(/\s+/);
      const { data, error: authError } = await supabase.auth.signUp({ email: input.email.trim().toLowerCase(), password: input.password, options: { data: { display_name: input.displayName.trim(), given_name: names[0] ?? "", family_name: names.slice(1).join(" "), account_type: input.role, phone: input.phone ?? "", professional_title: input.professionalTitle ?? "", registration_authority: input.registrationAuthority ?? "", registration_number: input.registrationNumber ?? "", practice_affiliation: input.practiceAffiliation ?? "" }, emailRedirectTo: `${window.location.origin}/` } });
      if (authError) throw authError;
      return data.session ? (input.role === "clinician" ? "Account created and awaiting administrative approval." : "Account created.") : "Check your email to confirm the account, then sign in.";
    },
    async requestPasswordReset(email) {
      if (!supabase) throw new Error(configurationError ?? "Threadline is not configured.");
      const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/` });
      if (authError) throw authError;
      return "If an eligible account exists, password recovery instructions have been sent.";
    },
    async resendEmailVerification() {
      if (!supabase || !user?.email) throw new Error("A signed-in account email is required.");
      const { error: authError } = await supabase.auth.resend({ type: "signup", email: user.email, options: { emailRedirectTo: `${window.location.origin}/` } });
      if (authError) throw authError;
      return "Verification instructions requested.";
    },
    async completePasswordRecovery(password) {
      if (!supabase) throw new Error(configurationError ?? "Threadline is not configured.");
      const { error: authError } = await supabase.auth.updateUser({ password });
      if (authError) throw authError;
      setRecoveringPassword(false);
      window.history.replaceState({}, "", window.location.pathname);
    },
    async signOut() { if (supabase) await supabase.auth.signOut(); setUser(null); setState(emptyState); },
    refresh,
    async addPatient(input) {
      if (user?.role === "family") return rpc<string>("create_family_synthetic_patient_with_authority", { p_given_name: input.givenName, p_age: input.age, p_authority_basis: input.authorityBasis ?? "" });
      return rpc<string>("create_synthetic_patient", { p_given_name: input.givenName, p_age: input.age });
    },
    async addCareMember(patientId, input) {
      await rpc<string>("create_patient_invitation", { p_patient_id: patientId, p_email: input.displayName, p_display_name: input.displayName, p_relationship_role: input.role === "guardian" ? "guardian" : "clinician", p_expires_at: new Date(Date.now() + 7 * 86400000).toISOString() });
    },
    async createPatientInvitation(patientId, email, displayName, role, expiresAt, deliveryConsentConfirmed) { return rpc<string>("create_patient_invitation", { p_patient_id: patientId, p_email: email, p_display_name: displayName, p_relationship_role: role, p_expires_at: expiresAt, p_delivery_consent_confirmed: deliveryConsentConfirmed }); },
    async acceptPatientInvitation(invitationId) { await mutate("accept_patient_invitation", { p_invitation_id: invitationId }); },
    async recordConsentEvent(input) { return rpc<string>("record_consent_event", { p_patient_id: input.patientId ?? null, p_subject_user_id: input.subjectUserId ?? null, p_purpose: input.purpose, p_decision: input.decision, p_authority_basis: input.authorityBasis, p_scope: input.scope ?? {}, p_policy_document_id: input.policyDocumentId ?? null, p_related_invitation_id: input.relatedInvitationId ?? null, p_supersedes_id: input.supersedesId ?? null }); },
    async recordProfessionalVerificationReview(input) { return rpc<string>("record_professional_verification_review", { p_clinician_id: input.clinicianId, p_status: input.status, p_source_name: input.sourceName, p_source_reference: input.sourceReference, p_note: input.note ?? "", p_expires_at: input.expiresAt ?? null }); },
    async cancelPatientInvitation(invitationId, reason) { await mutate("cancel_patient_invitation", { p_invitation_id: invitationId, p_reason: reason }); },
    async revokePatientRelationship(patientId, userId, reason) { await mutate("revoke_patient_relationship", { p_patient_id: patientId, p_user_id: userId, p_reason: reason }); },
    async updateOwnProfile(input) { await mutate("update_own_profile", { p_display_name: input.displayName, p_phone: input.phone, p_professional_title: input.professionalTitle ?? "", p_registration_authority: input.registrationAuthority ?? "", p_registration_number: input.registrationNumber ?? "", p_practice_affiliation: input.practiceAffiliation ?? "" }); },
    async submitClinicianAccessRequest() { await mutate("submit_clinician_access_request", {}); },
    async requestAccountClosure(reason) { await mutate("request_account_closure", { p_reason: reason }); },
    async cancelAccountClosureRequest(requestId) { await mutate("cancel_account_closure_request", { p_request_id: requestId }); },
    async resolveAccountClosureRequest(requestId, resolution, note) { await mutate("resolve_account_closure_request", { p_request_id: requestId, p_resolution: resolution, p_note: note }); },
    async exportPatientRecord(patientId) { return rpc<Record<string, unknown>>("create_patient_data_export", { p_patient_id: patientId }); },
    async completeAction(actionId) { await mutate("complete_patient_action", { p_action_id: actionId }); },
    async importEvidencePackage(patientId, input) {
      const parsed = await parseVerifiedEvidencePackage(input); await mutate("import_evidence_package", { p_patient_id: patientId, p_package: parsed });
    },
    async importMeasurement(patientId, input) {
      const parsed = await parseVerifiedMeasurementImport(input); await mutate("import_measurement", { p_patient_id: patientId, p_import: parsed });
    },
    async createPractice(name) { await mutate("create_practice", { p_name: name }); },
    async inviteOrganisationMember(practiceId, email, role) { return rpc<string>("invite_organisation_member", { p_practice_id: practiceId, p_email: email, p_role: role, p_expires_at: new Date(Date.now() + 7 * 86400000).toISOString() }); },
    async respondToOrganisationInvitation(invitationId, accept) { await mutate("respond_to_organisation_invitation", { p_invitation_id: invitationId, p_accept: accept }); },
    async setOrganisationMembership(membershipId, role, active, reason = "") { await mutate("set_organisation_membership", { p_membership_id: membershipId, p_role: role, p_active: active, p_reason: reason }); },
    async withdrawOrganisationMembership(membershipId, reason) { await mutate("withdraw_organisation_membership", { p_membership_id: membershipId, p_reason: reason }); },
    async updateOrganisationConfiguration(practiceId, configuration) { await mutate("update_organisation_configuration", { p_practice_id: practiceId, p_configuration: configuration }); },
    async offboardOrganisation(practiceId, reason) { await mutate("offboard_organisation", { p_practice_id: practiceId, p_reason: reason }); },
    async revokeAppSession(sessionId, reason) { await mutate("revoke_app_session", { p_session_id: sessionId, p_reason: reason }); },
    async recordOperationalEvent(eventKey, outcome, durationMs = null, dimensions = {}) { await rpc<string>("record_operational_event", { p_event_key: eventKey, p_outcome: outcome, p_duration_ms: durationMs, p_dimensions: dimensions }); },
    async createSupportRequest(input) { return rpc<string>("create_support_request", { p_category: input.category, p_urgency: input.urgency, p_subject: input.subject, p_description: input.description ?? "" }); },
    async updateSupportRequest(requestId, status, owner, resolutionNote = "") { await mutate("update_support_request", { p_request_id: requestId, p_status: status, p_owner: owner, p_resolution_note: resolutionNote }); },
    async requestDataCorrection(input) { return rpc<string>("request_data_correction", { p_patient_id: input.patientId ?? null, p_record_type: input.recordType, p_record_reference: input.recordReference, p_requested_correction: input.requestedCorrection }); },
    async setPlatformEntitlement(input) { return rpc<string>("set_platform_entitlement", { p_subject_type: input.subjectType, p_user_id: input.userId ?? null, p_practice_id: input.practiceId ?? null, p_status: input.status, p_feature_keys: input.featureKeys, p_ends_at: input.endsAt ?? null, p_note: input.note ?? "" }); },
    async setClinicianStatus(id, status, reason) { await mutate("set_clinician_status", { p_clinician_id: id, p_status: status, p_reason: reason ?? null }); },
    async startMeasurementSession(patientId, requestId, informant, context = {}) {
      return rpc<string>("start_measurement_session", { p_patient_id: patientId, p_request_id: requestId, p_informant: informant, p_context: { purpose: "routine_monitoring", ...context } });
    },
    async saveMeasurementResponse(sessionId, itemKey, responseState, rawValue) {
      await rpc<void>("save_measurement_response", { p_session_id: sessionId, p_item_key: itemKey, p_state: responseState, p_raw_value: rawValue });
    },
    async submitMeasurementSession(sessionId, observedOn) {
      await rpc<string>("submit_measurement_session", { p_session_id: sessionId, p_observed_on: observedOn });
      await recordOperationalEventBestEffort("measurement.complete", "completed");
    },
    async confirmMeasurementBaseline(patientId, source, type, note) {
      await rpc<string>("confirm_measurement_baseline", { p_patient_id: patientId, p_result_id: source.resultId ?? null, p_measurement_import_id: source.measurementImportId ?? null, p_baseline_type: type, p_note: note ?? "" });
    },
    async setInstrumentAvailability(definitionId, active, reason) {
      await rpc<void>("set_instrument_synthetic_availability", { p_definition_id: definitionId, p_active: active, p_reason: reason });
    },
    async recordLicenseReview(licenseId, input) {
      await rpc<void>("record_instrument_license_review", { p_license_id: licenseId, p_status: input.status, p_responsible_person: input.responsiblePerson, p_outstanding_questions: input.outstandingQuestions });
    },
    async createMeasurementPlan(patientId, profileKey = "paediatric_adhd_demo") {
      await rpc<string>("create_measurement_plan", { p_patient_id: patientId, p_name: "Monitoring plan", p_profile_key: profileKey, p_items: null, p_effective_from: new Date().toISOString().slice(0, 10), p_reason: "Clinician-confirmed synthetic demonstration plan" });
    },
    async confirmMeasurementPlan(patientId, stageKey, customItems = null) {
      await rpc<string>("confirm_measurement_plan", { p_patient_id: patientId, p_stage_key: stageKey, p_custom_items: customItems, p_effective_from: new Date().toISOString().slice(0, 10), p_reason: "Clinician confirmed the provisional monitoring plan" });
    },
    async setMeasurementPlanStatus(planId, status, reason) {
      await rpc<void>("set_measurement_plan_status", { p_plan_id: planId, p_status: status, p_reason: reason });
    },
    async reviseMeasurementPlanItem(planId, definitionId, informant, cadence) {
      const intervalDays = cadence === "monthly" ? 30 : cadence === "quarterly" ? 90 : null;
      await rpc<string>("revise_measurement_plan_item", { p_plan_id: planId, p_instrument_definition_id: definitionId, p_informant: informant, p_cadence: cadence, p_interval_days: intervalDays, p_due_offset_days: 7, p_reason: "Clinician customised the patient schedule" });
    },
    async configureMeasurementPlanItem(planId, definitionId, informant, cadence) {
      const intervalDays = cadence === "monthly" ? 30 : cadence === "quarterly" ? 90 : null;
      await rpc<string>("configure_measurement_plan_item", { p_plan_id: planId, p_instrument_definition_id: definitionId, p_informant: informant, p_cadence: cadence, p_interval_days: intervalDays, p_due_offset_days: 7, p_reason: "Clinician added or updated a governed measure in the patient schedule" });
    },
    async applyMeasurementProfileStage(planId, stageKey) {
      await rpc<string>("apply_measurement_profile_stage", { p_plan_id: planId, p_stage_key: stageKey, p_reason: "Clinician confirmed the research-informed candidate stage" });
    },
    async issueMeasurementRequest(input) {
      const requestId = await rpc<string>("issue_measurement_request", { p_patient_id: input.patientId, p_instrument_definition_id: input.definitionId, p_informant: input.informant, p_due_date: input.dueDate, p_request_kind: input.requestKind, p_plan_version_id: input.planVersionId ?? null, p_issue: true });
      await recordOperationalEventBestEffort("measurement_request.issued", "completed", { informant: input.informant, request_kind: input.requestKind });
      return requestId;
    },
    async createCollectionInvitation(requestId, expiresAt, informantEmail, informantLabel, sendEmail, recipientConsentConfirmed) {
      return rpc<string>("create_collection_invitation", { p_request_id: requestId, p_expires_at: expiresAt, p_informant_email: informantEmail, p_informant_label: informantLabel, p_send_email: sendEmail, p_recipient_consent_confirmed: recipientConsentConfirmed });
    },
    async createChildCollectionInvitation(requestId, expiresAt, normContext, guardianConsentReference) {
      return rpc<string>("create_child_collection_invitation", { p_request_id: requestId, p_expires_at: expiresAt, p_grade_band: normContext.gradeBand, p_norm_gender: normContext.normGender, p_guardian_consent_reference: guardianConsentReference, p_reason: "Clinician created a synthetic youth participation link" });
    },
    async cancelMeasurementRequest(requestId, reason) {
      await rpc<void>("cancel_measurement_request", { p_request_id: requestId, p_reason: reason });
    },
    async rescheduleMeasurementRequest(requestId, dueDate, reason) {
      await rpc<void>("reschedule_measurement_request", { p_request_id: requestId, p_due_date: dueDate, p_reason: reason });
    },
    async queueSyntheticReminder(requestId, kind) {
      await rpc<string>("queue_synthetic_reminder", { p_request_id: requestId, p_reminder_kind: kind, p_channel: "synthetic_email" });
    },
    async familyStartMeasurement(patientId, definitionId) {
      return rpc<string>("family_start_measurement", { p_patient_id: patientId, p_instrument_definition_id: definitionId });
    },
    async setReminderPreference(patientId, enabled) {
      await rpc<string>("set_reminder_preference", { p_patient_id: patientId, p_channel: "in_app", p_enabled: enabled, p_upcoming_days: 3, p_overdue_enabled: true });
    },
    async recordMedicationEvent(input) { await mutate("record_medication_event", { p_patient_id: input.patientId, p_event_type: input.eventType, p_medication_name: input.medicationName, p_formulation: input.formulation ?? "", p_dose_value: input.doseValue ?? null, p_dose_unit: input.doseUnit ?? "", p_schedule: input.schedule ?? "", p_adherence: input.adherence ?? null, p_reason: input.reason ?? "", p_occurred_on: input.occurredOn }); },
    async recordClinicalReview(input) { await mutate("record_clinical_review", { p_patient_id: input.patientId, p_reviewed_on: input.reviewedOn, p_summary: input.summary ?? "" }); },
    async recordInterventionEvent(input) { await mutate("record_intervention_event", { p_patient_id: input.patientId, p_intervention_type: input.interventionType, p_title: input.title, p_detail: input.detail ?? "", p_occurred_on: input.occurredOn, p_ended_on: input.endedOn ?? null }); },
    async recordTolerability(input) { await mutate("record_tolerability_observation_v2", { p_patient_id: input.patientId, p_observation_key: input.observationKey, p_symptom: input.symptom, p_response_state: input.responseState, p_severity: input.severity, p_impact: input.impact, p_observed_on: input.observedOn, p_informant: input.informant, p_treatment_context: input.treatmentContext ?? "", p_is_baseline: input.isBaseline ?? false, p_notes: input.notes ?? "" }); },
    async recordPhysicalHealth(input) {
      if(!supabase) throw new Error(configurationError??"Threadline is not configured.");
      const {data}=await supabase.auth.getSession(); const token=data.session?.access_token;
      if(!token) throw new Error("Application authentication is required.");
      const response=await fetch("/api/clinical/growth",{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(input)});
      if(!response.ok){const result=await response.json().catch(()=>({})) as {code?:string};throw new Error(result.code==="growth_service_not_configured"?"The server-controlled growth service is not configured in this development environment.":"The physical health record could not be saved.");}
      await refresh();
    },
    async recordSleepObservation(input) { await mutate("record_sleep_observation", { p_patient_id: input.patientId, p_observed_on: input.observedOn, p_informant: input.informant, p_response_state: input.responseState, p_sleep_latency_band: input.sleepLatencyBand ?? null, p_bedtime: input.bedtime ?? null, p_wake_time: input.wakeTime ?? null, p_context: input.context ?? "", p_stage_key: input.stageKey ?? null, p_linked_medication_event_id: input.linkedMedicationEventId ?? null, p_baseline_status: input.baselineStatus ?? "not_baseline" }); },
    async activateSleepLayer(input) { return rpc<string>("activate_sleep_layer", { p_patient_id: input.patientId, p_layer_key: input.layerKey, p_activated_on: input.activatedOn, p_due_on: input.dueOn ?? null, p_rationale: input.rationale }); },
    async recordSleepDiaryEntry(input) { await mutate("record_sleep_diary_entry", { p_activation_id: input.activationId, p_diary_date: input.diaryDate, p_response_state: input.responseState, p_bedtime: input.bedtime ?? null, p_sleep_onset_time: input.sleepOnsetTime ?? null, p_wake_time: input.wakeTime ?? null, p_night_wakings: input.nightWakings ?? null, p_daytime_impact: input.daytimeImpact ?? "", p_informant: input.informant ?? "parent" }); },
    async configureChildParticipation(input) { await mutate("configure_child_participation", { p_patient_id: input.patientId, p_status: input.status, p_participation_mode: input.participationMode, p_guardian_authority: input.guardianAuthority, p_assent_status: input.assentStatus, p_confidentiality_scope: input.confidentialityScope }); },
    async recordChildContribution(input) { await mutate("record_child_structured_contribution", { p_patient_id: input.patientId, p_observed_on: input.observedOn, p_category: input.category, p_response_kind: input.responseKind, p_response_value: input.responseValue }); },
    async requestClinicianConnection(patientId, clinicianEmail, sharingScope) { return rpc<string>("request_clinician_connection", { p_patient_id: patientId, p_clinician_email: clinicianEmail, p_sharing_scope: sharingScope }); },
    async confirmCareModeTransition(transitionId, note = "") { await mutate("confirm_care_mode_transition", { p_transition_id: transitionId, p_resolution_note: note }); },
    async recordClinicalInformation(input) { await mutate("record_clinical_information", { p_patient_id: input.patientId, p_record_type: input.recordType, p_status: input.status, p_title: input.title, p_detail: input.detail ?? "", p_observed_on: input.observedOn, p_setting: input.setting ?? "", p_structured_data: input.structuredData ?? {} }); },
    async recordCareActivity(input) { await mutate("record_care_activity", { p_patient_id: input.patientId, p_activity_type: input.activityType, p_title: input.title, p_status: input.status, p_occurred_on: input.occurredOn, p_ended_on: input.endedOn ?? null, p_reported_by: input.reportedBy, p_detail: input.detail ?? "" }); },
    async configurePhysicalMonitoring(input) { await mutate("configure_physical_monitoring_requirement", { p_patient_id: input.patientId, p_measurement_key: input.measurementKey, p_schedule_status: input.scheduleStatus, p_due_on: input.dueOn ?? null, p_rationale: input.rationale ?? "" }); },
    async preservePatientDocument(input) { await mutate("preserve_synthetic_patient_document", { p_patient_id: input.patientId, p_title: input.title, p_classification: input.classification, p_mime_type: input.mimeType, p_original_filename: input.originalFilename, p_content_base64: input.contentBase64, p_source_date: input.sourceDate ?? null, p_provenance: input.provenance ?? {} }); },
    async downloadPatientDocument(documentId) { return rpc("get_synthetic_patient_document", { p_document_id: documentId }); },
    async createPersonalisedGoal(input) { await mutate("create_personalised_goal", { p_patient_id: input.patientId, p_title: input.title, p_description: input.description ?? "", p_measurement_type: input.measurementType, p_unit: input.unit ?? "", p_target_date: input.targetDate ?? null }); },
    async recordGoalProgress(input) { await mutate("record_goal_progress", { p_goal_id: input.goalId, p_observed_on: input.observedOn, p_value: input.value, p_note: input.note ?? "" }); },
    async transitionGoalStatus(goalId, status, reason = "") { await mutate("transition_personalised_goal_status", { p_goal_id: goalId, p_to_status: status, p_reason: reason }); },
    async recordStrength(input) { await mutate("record_strength_reflection", { p_patient_id: input.patientId, p_category: input.category, p_reflection: input.reflection, p_observed_on: input.observedOn, p_informant: input.informant }); },
    async recordObservation(input) { await mutate("record_everyday_observation", { p_patient_id: input.patientId, p_category: input.category, p_observation_date: input.observationDate, p_observation: input.observation, p_informant: input.informant, p_supersedes_id: input.supersedesId ?? null, p_correction_reason: input.correctionReason ?? "" }); },
    async correctDuplicateMeasurement(resultId, canonicalResultId, reason) { await mutate("correct_duplicate_measurement_result", { p_result_id: resultId, p_canonical_result_id: canonicalResultId, p_reason: reason }); },
    async startClinicalReview(patientId, reviewType, scheduledOn, configurationKey = "paediatric_adhd_review") {
      const reviewId = await rpc<string>("start_clinical_review_with_configuration", { p_patient_id: patientId, p_review_type: reviewType, p_configuration_key: configurationKey, p_scheduled_on: scheduledOn ?? null });
      await recordOperationalEventBestEffort("review.workflow", "completed", { step: "started", review_type: reviewType });
      return reviewId;
    },
    async saveReviewSection(reviewId, sectionKey, status, content, sourceReferences = [], reason = "") { await mutate("save_review_section", { p_review_id: reviewId, p_section_key: sectionKey, p_status: status, p_content: content, p_source_references: sourceReferences, p_status_reason: reason }); },
    async generateReviewOutputs(reviewId, nextReviewDate, carePlan, clinicianReport, familySummary) { return rpc("generate_review_outputs", { p_review_id: reviewId, p_next_review_date: nextReviewDate, p_care_plan: carePlan, p_clinician_report: clinicianReport, p_family_summary: familySummary }); },
    async approveReviewReportWithArtifact(reportId, nextReviewDate, pdfBase64) { await mutate("approve_review_report_with_artifact", { p_report_id: reportId, p_next_review_date: nextReviewDate, p_pdf_base64: pdfBase64, p_renderer_version: REPORT_RENDERER_VERSION }); },
    async createReportAmendment(reportId) { return rpc<string>("create_report_amendment", { p_report_id: reportId }); },
    async revokeReviewReport(reportId, reason) { await mutate("revoke_review_report", { p_report_id: reportId, p_reason: reason }); },
    async recordSyntheticReportDelivery(reportId, recipient, organisation, status, idempotencyKey) { return rpc<string>("record_synthetic_report_delivery", { p_report_id: reportId, p_recipient: recipient, p_organisation: organisation, p_status: status, p_idempotency_key: idempotencyKey }); },
    async upsertEvidenceReference(reference) { return rpc<string>("upsert_evidence_reference", { p_reference: reference }); },
    async upsertEvidenceMapping(input) { await mutate("upsert_evidence_mapping", { p_reference_id: input.referenceId, p_feature_key: input.featureKey, p_relationship_type: input.relationshipType, p_rationale: input.rationale, p_status: input.status }); },
    async upsertContextualExplanation(explanation) { return rpc<string>("upsert_contextual_explanation", { p_explanation: explanation }); },
    async triageEvidenceSuggestion(suggestionId, status, note = "") { await mutate("triage_evidence_suggestion", { p_suggestion_id: suggestionId, p_status: status, p_note: note }); },
    async suggestEvidenceReference(input) { return rpc<string>("suggest_evidence_reference", { p_doi_or_url: input.doiOrUrl, p_title: input.publicationTitle ?? "", p_relevance: input.relevance, p_implications: input.potentialImplications }); },
    async updateDraftReportContent(reportId, content) { await mutate("update_draft_report_content", { p_report_id: reportId, p_content: content }); },
    async prepareAdditionalReviewReport(reviewId, reportType) { return rpc<string>("prepare_additional_review_report", { p_review_id: reviewId, p_report_type: reportType }); },
    async recordSchoolReportAuthorisation(input) { return rpc<string>("record_school_report_authorisation", { p_patient_id: input.patientId, p_recipient_name: input.schoolName, p_granted_by_name: input.grantedByName, p_include_social_functioning: input.includeSocialFunctioning, p_expires_at: null, p_reason: "Purpose-specific family authority for the school progress summary." }); },
    async createCareCommunication(patientId, type, subject, body) { return rpc<string>("create_care_communication", { p_patient_id: patientId, p_type: type, p_subject: subject, p_body: body }); },
    async replyCareCommunication(threadId, body) { return rpc<string>("reply_care_communication", { p_thread_id: threadId, p_body: body }); },
    async closeCareCommunication(threadId) { await mutate("close_care_communication", { p_thread_id: threadId }); },
    async markCareCommunicationRead(threadId) { await mutate("mark_care_communication_read", { p_thread_id: threadId }); },
    async shareClinicalResource(patientId, resourceId, note = "") { return rpc<string>("share_clinical_resource", { p_patient_id: patientId, p_resource_id: resourceId, p_note: note }); },
    async completeClinicalResourceShare(shareId) { await mutate("complete_shared_clinical_resource", { p_share_id: shareId }); },
    async withdrawClinicalResource(patientId, resourceId) { await mutate("withdraw_clinical_resource", { p_patient_id: patientId, p_resource_id: resourceId }); },
    async setNotificationPreferences(input) { await mutate("set_notification_preferences", { p_preferred_channel: input.preferredChannel, p_optional_reminders: input.optionalReminders, p_email_enabled: input.emailEnabled, p_sms_enabled: input.smsEnabled, p_sms_available: input.smsAvailable, p_sms_contact_last4: input.smsContactLast4, p_timezone: input.timezone, p_record_sms_consent: input.recordSmsConsent }); },
    async requestSmsContactVerification(destination) {
      if (!supabase) throw new Error("Application service is unavailable.");
      const session = await supabase.auth.getSession(); const accessToken = session.data.session?.access_token;
      if (!accessToken) throw new Error("Application authentication is required.");
      const response = await fetch("/api/communications/contacts/verify", { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ channel: "sms", destination }) });
      const result = await response.json().catch(() => ({})) as { code?: string };
      if (!response.ok) throw new Error(result.code ?? "SMS verification could not be sent.");
      await refresh();
    },
    async confirmSmsContactVerification(code) { await mutate("confirm_delivery_contact_verification", { p_channel: "sms", p_code: code }); },
    async revokeDeliveryContact(channel) { await mutate("revoke_delivery_contact", { p_channel: channel }); },
    async setCommunicationTestMode(mode, allowlist, emailDailyLimit, smsDailyLimit) { await mutate("set_communication_test_controls", { p_mode: mode, p_allowlist: allowlist, p_email_daily_limit: emailDailyLimit, p_sms_daily_limit: smsDailyLimit }); },
    async scheduleDueCommunications(asOf) { return rpc<number>("schedule_due_communications", { p_as_of: asOf ?? new Date().toISOString().slice(0, 10) }); },
    async processCommunicationQueue(limit = 25) {
      if (state.communicationSettings?.environmentMode !== "restricted_test") return rpc<number>("process_communication_queue", { p_limit: limit });
      if (!supabase) throw new Error("Application service is unavailable.");
      const session = await supabase.auth.getSession(); const accessToken = session.data.session?.access_token;
      if (!accessToken) throw new Error("Application authentication is required.");
      const response = await fetch("/api/communications/process", { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ limit }) });
      const result = await response.json().catch(() => ({})) as { claimed?: number; code?: string };
      if (!response.ok) throw new Error(result.code ?? "Restricted test delivery could not be processed.");
      await refresh();
      const claimed = Number(result.claimed ?? 0);
      await recordOperationalEventBestEffort("communications.process", "completed", { claimed, mode: "restricted_test" });
      return claimed;
    },
    async retryCommunicationEvent(eventId) { await mutate("retry_communication_event", { p_event_id: eventId }); },
    async approveReviewBundleWithArtifacts(reviewId, approveFamily, nextReviewDate, clinicianPdfBase64, familyPdfBase64) {
      await mutate("approve_review_bundle_with_artifacts", { p_review_id: reviewId, p_approve_family: approveFamily, p_next_review_date: nextReviewDate, p_clinician_pdf_base64: clinicianPdfBase64, p_family_pdf_base64: familyPdfBase64, p_renderer_version: REPORT_RENDERER_VERSION });
      await recordOperationalEventBestEffort("review.workflow", "completed", { step: "approved", family_report: approveFamily });
    },
    async queueReportAvailabilityNotification(reportId) { return rpc<string>("queue_report_availability_notification", { p_report_id: reportId }); },
    async shareFamilyReviewReport(reportId, notify) { await mutate("share_family_review_report", { p_report_id: reportId, p_notify: notify }); },
    async prepareSyntheticSecureMessage(input) { return rpc<string>("prepare_synthetic_secure_message", { p_report_id: input.reportId, p_recipient_id: input.recipientId, p_message_identifier: input.messageIdentifier, p_idempotency_key: input.idempotencyKey, p_message_snapshot: input.messageSnapshot, p_content_sha256: input.contentSha256, p_pdf_bytes: input.pdfBytes, p_encoded_payload_bytes: input.encodedPayloadBytes, p_message_bytes: input.messageBytes }); },
    async submitSyntheticSecureMessage(messageId, scenario) {
      const attemptId = await rpc<string>("submit_synthetic_secure_message", { p_message_id: messageId, p_scenario: scenario });
      await recordOperationalEventBestEffort("integration.synthetic_transfer", "completed", { scenario });
      return attemptId;
    },
    async retrySyntheticSecureMessage(messageId, scenario = "positive_ack") { return rpc<string>("retry_synthetic_secure_message", { p_message_id: messageId, p_scenario: scenario }); },
    async cancelSyntheticSecureMessage(messageId, reason) { await mutate("cancel_synthetic_secure_message", { p_message_id: messageId, p_reason: reason }); },
    async reviewEvidenceImportItem(itemId, status, note = "") { await mutate("review_evidence_import_item", { p_item_id: itemId, p_relevance_status: status, p_note: note }); },
    async createThreadConnectionRequest(patientId, sourceSystem, categories) {
      const requestCode = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(requestCode));
      const requestCodeSha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const requestId = await rpc<string>("create_thread_connection_request", { p_patient_id: patientId, p_source_system: sourceSystem, p_suggested_categories: categories, p_request_code_sha256: requestCodeSha256 });
      return { requestId, requestCode };
    },
    async establishThreadConnection(patientId, invitation, claimReceipt, identityOutcome = "none") { return rpc<string>("establish_thread_connection", { p_patient_id: patientId, p_invitation: invitation, p_claim_receipt: claimReceipt, p_identity_outcome: identityOutcome }); },
    async disconnectThreadConnection(connectionId, reason) { await mutate("disconnect_thread_connection", { p_connection_id: connectionId, p_reason: reason }); },
    async syncThreadConnection(connectionId) {
      if (!supabase) throw new Error("Application service is unavailable.");
      const session = await supabase.auth.getSession(); const accessToken = session.data.session?.access_token;
      if (!accessToken) throw new Error("Application authentication is required.");
      const response = await fetch("/api/thread/sync", { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ connectionId }) });
      const result = await response.json().catch(() => ({})) as { events?: number; committed?: number; failed?: number; code?: string };
      if (!response.ok && response.status !== 207) throw new Error(result.code ?? "The connection could not be synchronised.");
      await refresh();
      return { events: Number(result.events ?? 0), committed: Number(result.committed ?? 0), failed: Number(result.failed ?? 0) };
    },
    async previewThreadInvitation(sourceSystem, invitationToken) {
      if (!supabase) throw new Error("Application service is unavailable.");
      const session = await supabase.auth.getSession(); const accessToken = session.data.session?.access_token;
      if (!accessToken) throw new Error("Application authentication is required.");
      const response = await fetch("/api/thread/invitations/preview", { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ sourceSystem, invitationToken }) });
      const result = await response.json().catch(() => ({})) as Record<string, unknown> & { code?: string };
      if (!response.ok) throw new Error(result.code ?? "The invitation could not be previewed.");
      return result;
    },
    async establishThreadInvitation(input) {
      if (!supabase) throw new Error("Application service is unavailable.");
      const session = await supabase.auth.getSession(); const accessToken = session.data.session?.access_token;
      if (!accessToken) throw new Error("Application authentication is required.");
      const response = await fetch("/api/thread/connections", { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const result = await response.json().catch(() => ({})) as { code?: string; connectionId?: string };
      if (!response.ok && response.status !== 207) throw new Error(result.code ?? "The connection could not be established.");
      await refresh();
      if (!result.connectionId) throw new Error("The connection response was incomplete.");
      return result.connectionId;
    },
    async confirmImportedSeriesCompatibility(input) { return rpc<string>("confirm_imported_series_compatibility", { p_received_item_id: input.receivedItemId, p_definition_hash: input.definitionHash, p_scoring_key: input.scoringKey, p_scoring_version: input.scoringVersion, p_subscale_keys: input.subscaleKeys, p_respondent: input.respondent }); },
  }), [state, user, loading, error, recoveringPassword]);
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoContextValue {
  const value = useContext(DemoContext);
  if (!value) throw new Error("useDemo must be used inside DemoProvider");
  return value;
}
