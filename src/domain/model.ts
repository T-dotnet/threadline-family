export type UserRole = "clinician" | "family" | "admin";
export type AccountStatus = "active" | "pending" | "approved" | "rejected" | "suspended";

export interface DemoUser {
  id: string;
  displayName: string;
  role: UserRole;
  subtitle: string;
  status?: AccountStatus;
  email?: string;
  emailVerified?: boolean;
  givenName?: string;
  familyName?: string;
  phone?: string;
  professionalTitle?: string;
  registrationAuthority?: string;
  registrationNumber?: string;
  practiceAffiliation?: string;
  professionalDetailsSubmittedAt?: string | null;
}

export interface PatientInvitation {
  id: string;
  patientId: string;
  invitedEmail: string;
  invitedDisplayName: string;
  role: "guardian" | "clinician";
  status: "pending" | "accepted" | "cancelled" | "expired";
  expiresAt: string;
  createdBy: string;
  acceptedBy: string | null;
  createdAt: string;
}

export interface AccountClosureRequest {
  id: string;
  userId: string;
  status: "pending" | "cancelled" | "completed" | "declined";
  reason: string;
  requestedAt: string;
  resolvedAt: string | null;
  userDisplayName?: string;
  userRole?: UserRole;
}

export type CareRole = "lead_clinician" | "clinician" | "guardian";

export interface CareRelationship {
  id: string;
  patientId: string;
  userId: string;
  displayName: string;
  role: CareRole;
  status: "active" | "revoked";
  createdAt: string;
}

export interface Patient {
  id: string;
  givenName: string;
  age: number;
  dateOfBirth: string | null;
  growthReferenceSex: "male" | "female" | null;
  label: "Synthetic patient";
  mode: "clinician_connected" | "family_independent";
  nextReviewDate: string | null;
  createdAt: string;
}

export interface PatientAction {
  id: string;
  patientId: string;
  title: string;
  detail: string;
  dueLabel: string;
  status: "open" | "complete";
  audience: "clinician" | "family";
}

export interface TimelineEvent {
  id: string;
  patientId: string;
  occurredOn: string;
  title: string;
  detail: string;
  source: string;
}

export type LongitudinalInformant = "parent" | "teacher" | "child" | "clinician";
export interface ClinicalReview { id: string; patientId: string; reviewedOn: string; summary: string; sourceKind: string; sourceRecordKey: string; }
export interface MedicationEvent { id: string; patientId: string; eventType: "started" | "dose_changed" | "stopped" | "adherence_report"; medicationName: string; formulation: string; doseValue: number | null; doseUnit: string; schedule: string; adherence: string | null; reason: string; occurredOn: string; sourceKind: string; sourceRecordKey: string; }
export interface InterventionEvent { id: string; patientId: string; interventionType: string; title: string; detail: string; occurredOn: string; endedOn: string | null; sourceKind: string; sourceRecordKey: string; }
export interface TolerabilityObservation { id: string; patientId: string; symptom: string; observationKey?: "sleep" | "appetite" | "gastrointestinal" | "headache" | "chest_symptom" | "mood" | "other"; responseState?: "answered" | "not_collected" | "not_applicable" | "unknown"; severity: "none" | "mild" | "moderate" | "marked" | "not_known"; impact?: "none" | "mild" | "moderate" | "marked" | "not_known"; notes?: string; observedOn: string; informant: LongitudinalInformant; treatmentContext: string; isBaseline: boolean; originalResponse: Record<string, unknown>; sourceKind: string; sourceRecordKey: string; }
export interface PhysicalHealthMeasurement { id: string; patientId: string; observedOn: string; heightCm: number | null; weightKg: number | null; systolicBp: number | null; diastolicBp: number | null; heartRate: number | null; bmi: number | null; ageMonths: number | null; heightZ: number | null; heightPercentile: number | null; weightZ: number | null; weightPercentile: number | null; bmiZ: number | null; bmiPercentile: number | null; calculationProvenance: Record<string, unknown>; growthReference: Record<string, unknown>; context: string; sourceKind: string; sourceRecordKey: string; recordStatus?: "active" | "entered_in_error"; correctionReason?: string; correctedAt?: string | null; }
export interface ClinicalInformationRecord { id: string; patientId: string; recordType: "assessment_coverage" | "diagnosis_history" | "symptom_summary" | "impairment_setting" | "cooccurring_condition" | "medication_initiation" | "medication_response_review" | "cardiac_history_review" | "cardiovascular_exam" | "medication_consent" | "misuse_diversion_review" | "poor_response_review" | "school_performance" | "peer_relationships" | "mood_anxiety" | "daily_functioning"; status: "confirmed" | "reported" | "unknown" | "completed" | "not_completed" | "not_applicable" | "planned" | "in_progress" | "reviewed"; title: string; detail: string; observedOn: string; setting: string; structuredData: Record<string, unknown>; clinicianId: string; sourceKind: string; sourceRecordKey: string; createdAt: string; }
export interface CareActivityRecord { id: string; patientId: string; activityType: "other_service" | "school_holiday" | "literacy_support" | "psychoeducation" | "parent_training"; title: string; status: "planned" | "offered" | "in_progress" | "completed" | "declined" | "not_applicable"; occurredOn: string; endedOn: string | null; reportedBy: LongitudinalInformant; detail: string; sourceKind: string; sourceRecordKey: string; }
export interface PhysicalMonitoringRequirement { id: string; patientId: string; measurementKey: "height" | "weight" | "blood_pressure" | "heart_rate"; scheduleStatus: "scheduled" | "not_scheduled"; dueOn: string | null; rationale: string; configuredAt: string; }
export interface PatientDocument { id: string; patientId: string; title: string; classification: "source_evidence" | "clinical_correspondence" | "school_document" | "family_document" | "other"; mimeType: "application/pdf" | "text/plain"; originalFilename: string; contentSha256: string; byteLength: number; sourceDate: string | null; provenance: Record<string, unknown>; preservedAt: string; }
export interface PersonalisedGoal { id: string; patientId: string; title: string; description: string; ownerType: "family_defined" | "clinician_agreed"; measurementType: string; unit: string; targetDate: string | null; status: "active" | "achieved" | "paused" | "closed"; sourceKind: string; sourceRecordKey: string; }
export interface GoalProgress { id: string; goalId: string; patientId: string; observedOn: string; value: unknown; note: string; sourceKind: string; sourceRecordKey: string; }
export interface PersonalisedGoalStatusEvent { id: string; goalId: string; patientId: string; fromStatus: PersonalisedGoal["status"]; toStatus: PersonalisedGoal["status"]; reason: string; actorId: string; createdAt: string; }
export interface StrengthReflection { id: string; patientId: string; category: string; reflection: string; observedOn: string; informant: LongitudinalInformant; sourceKind: string; sourceRecordKey: string; }
export interface EverydayObservation { id: string; patientId: string; category: string; observationDate: string; observation: string; informant: LongitudinalInformant; version: number; supersedesId: string | null; correctionReason: string; sourceKind: string; sourceRecordKey: string; submittedAt: string; }
export interface MeasurementResultCorrection { id: string; patientId: string; resultId: string; canonicalResultId: string; correctionType: "duplicate"; reason: string; correctedAt: string; }
export type ReviewLifecycleStatus = "planned" | "preparing" | "in_progress" | "draft_completed" | "approved" | "shared" | "amended" | "superseded" | "cancelled";
export type ReviewKind = "baseline" | "treatment_initiation" | "treatment_optimisation" | "continuing_care" | "ad_hoc";
export type ReviewSectionStatus = "not_started" | "in_progress" | "reviewed" | "deferred" | "not_applicable";
export interface ReviewConfiguration { id: string; key: string; version: number; name: string; provisional: boolean; sections: { key: string; label: string }[]; checklist: { key: string; label: string }[]; sourceReferences: string[]; applicableReviewTypes: ReviewKind[]; }
export interface ReviewInstance { id: string; patientId: string; reviewerId: string; reviewType: ReviewKind; status: ReviewLifecycleStatus; configurationKey: string; configurationVersion: number; scheduledOn: string | null; startedAt: string | null; approvedAt: string | null; previousReviewId: string | null; preparationSnapshot: Record<string, unknown>; createdAt: string; }
export interface ReviewSection { id: string; reviewId: string; patientId: string; sectionKey: string; status: ReviewSectionStatus; content: Record<string, unknown>; sourceReferences: { type: string; id: string; label: string }[]; statusReason: string; updatedAt: string; }
export interface CarePlanVersion { id: string; patientId: string; reviewId: string; version: number; status: "draft" | "approved" | "superseded" | "revoked"; content: Record<string, unknown>; sourceSnapshot: Record<string, unknown>; approvedAt: string | null; supersedesId: string | null; }
export interface ReviewReport { id: string; reviewId: string; patientId: string; audience: "clinician" | "family"; version: number; status: "draft" | "approved" | "revoked"; title: string; documentType: string; templateKey: string; templateVersion: number; content: Record<string, unknown>; sourceSnapshot: Record<string, unknown>; generationProvenance: Record<string, unknown>; reviewerId: string | null; authorId: string | null; approvedBy: string | null; evidenceSnapshot: EvidenceReferenceSnapshot[]; approvedAt: string | null; supersedesId: string | null; revokedAt: string | null; revocationReason: string; sharingStatus: "withheld" | "shared" | "sharing_revoked"; sharedAt: string | null; sharedBy: string | null; createdAt: string; }
export interface ReportDeliveryRecord { id: string; reportId: string; patientId: string; intendedRecipient: string; recipientOrganisation: string; status: "prepared" | "synthetic_sent" | "acknowledged" | "failed" | "cancelled"; idempotencyKey: string; deliveryTimestamp: string | null; acknowledgement: string | null; failureDetail: string | null; }

export type EvidenceCategory = "published_evidence" | "clinical_guideline" | "instrument_methodology" | "reference_dataset" | "product_rationale" | "proposed_configuration" | "monitor_validation";
export interface EvidenceReference {
  id: string; fullCitation: string; publicationTitle: string; authors: string[]; publicationDate: string | null; doi: string | null; authoritativeUrl: string | null;
  evidenceCategory: EvidenceCategory; clinicalTopics: string[]; relevantFindings: string; evidenceSummary: string; productRationale: string; applicabilityLimitations: string;
  sourceVersion: string; reviewStatus: "draft" | "in_review" | "reviewed" | "rejected" | "superseded"; reviewedOn: string | null; provenance: Record<string, unknown>; relatedPublicationIds: string[]; isActive: boolean; demoVisible?: boolean; updatedAt: string;
}
export interface EvidenceFeature { key: string; label: string; description: string; type: "product_capability" | "instrument" | "protocol" | "reference_method"; }
export interface EvidenceMapping { referenceId: string; featureKey: string; relationshipType: string; rationale: string; status: string; reviewedOn: string | null; demoVisible?: boolean; }
export interface ContextualExplanation {
  key: string; title: string; rationale: string; featureKey: string; referenceIds: string[]; audiences: string[]; version: number; reviewStatus: string; provenance: Record<string, unknown>;
  useCaseId: string | null; contextualQuestion: string; detailedRationale: string; plainLanguageRationale: string; evidenceStatus: string[]; limitations: string[]; designDecisions: string[]; mustNotSay: string[]; interfaceLocations: string[]; demoVisible: boolean;
}

export interface CareCommunicationThread { id: string; patientId: string; subject: string; communicationType: "information_request" | "observation_clarification" | "administrative" | "care_coordination"; status: "open" | "closed"; createdBy: string; closedBy: string | null; closedAt: string | null; createdAt: string; updatedAt: string; }
export interface CareCommunicationEntry { id: string; threadId: string; patientId: string; authorId: string; authorRole: "clinician" | "family"; body: string; createdAt: string; }
export interface CareMessageReadReceipt { id: string; threadId: string; patientId: string; userId: string; readThroughAt: string; createdAt: string; updatedAt: string; }
export interface ClinicalResource { id: string; key: string; version: number; title: string; description: string; audience: string[]; authoritativeSource: string; authoritativeUrl: string; applicability: string; sharingPermission: "link_only" | "approved_copy"; evidenceReferenceIds: string[]; reviewStatus: "draft" | "in_review" | "reviewed" | "superseded" | "inactive"; reviewDueOn: string | null; provisional: boolean; isActive: boolean; }
export interface ResourceShare { id: string; patientId: string; resourceId: string; sharedBy: string; note: string; status: "shared" | "withdrawn"; sharedAt: string; withdrawnAt: string | null; completedAt: string | null; completedBy: string | null; }
export interface ReportTemplate { id: string; key: string; version: number; reportType: string; title: string; audience: "clinician" | "family"; sections: string[]; optionalAppendices: string[]; reviewStatus: string; provisional: boolean; isActive: boolean; }
export interface EvidenceReviewQuestion { id: string; priority: "P1" | "P2" | "P3"; question: string; useCaseIds: string[]; status: string; provenance: Record<string, unknown>; }
export interface EvidenceSuggestion { id: string; doiOrUrl: string; publicationTitle: string; relevance: string; potentialImplications: string; status: string; createdAt: string; }
export interface EvidenceReferenceSnapshot { id: string; fullCitation: string; sourceVersion: string; reviewStatus: string; reviewedOn: string | null; featureKeys: string[]; }

export type CommunicationChannel = "email" | "sms";
export interface CommunicationTemplate {
  id: string; key: string; channel: CommunicationChannel; version: number; displayName: string; purpose: string;
  subjectTemplate: string; bodyTemplate: string; htmlTemplate: string; mandatory: boolean; active: boolean;
  contentPolicy: Record<string, unknown>;
}
export interface CommunicationSettings {
  provider: "smtp2go"; environmentMode: "synthetic" | "restricted_test"; productionDeliveryEnabled: false;
  emailProviderStatus: "unconfigured" | "configured" | "verified" | "suspended";
  smsProviderStatus: "unconfigured" | "configured" | "verified" | "suspended";
  australianProcessingStatus: "unconfirmed" | "confirmed" | "not_available";
  senderDomain: string; smsSenderId: string; approvedRecipientAllowlist: string[]; dailySendLimit: number;
  emailDailyLimit: number; smsDailyLimit: number;
  retryLimit: number; timezone: string; updatedAt: string;
}
export interface NotificationPreference {
  id: string; userId: string; preferredChannel: "email" | "sms" | "email_and_sms";
  emailAvailable: boolean; smsAvailable: boolean; optionalRemindersEnabled: boolean; upcomingDays: number;
  emailRemindersEnabled: boolean; smsRemindersEnabled: boolean; smsContactLast4: string;
  emailConsentRecordedAt: string | null; smsConsentRecordedAt: string | null; suspended: boolean;
  timezone: string; updatedAt: string;
}
export interface CommunicationDeliveryContact {
  id: string; userId: string; channel: CommunicationChannel; destinationMask: string;
  status: "pending" | "verified" | "revoked"; verifiedAt: string | null; revokedAt: string | null;
  deliveryEnabled: boolean; deliveryAuthorisedAt: string | null;
  lastDeliveryStatus: "not_tested" | "provider_accepted" | "failed"; lastDeliveryAt: string | null; updatedAt: string;
}
export interface CommunicationEvent {
  id: string; templateKey: string; templateVersion: number; channel: CommunicationChannel; workflowType: string;
  workflowReference: string; patientId: string | null; recipientUserId: string | null; recipientRole: string;
  recipientMask: string; scheduledFor: string; status: "queued" | "dispatching" | "simulated_delivered" | "provider_accepted" | "delivered" | "failed" | "cancelled" | "suppressed";
  idempotencyKey: string; optionalMessage: boolean; templateSnapshot: Record<string, unknown>; safePayload: Record<string, unknown>; attemptCount: number;
  providerReference: string; failureReason: string; deliveredAt: string | null; createdAt: string;
}
export interface CommunicationAttempt {
  id: string; eventId: string; attemptNumber: number; provider: string; outcome: string;
  providerReference: string; failureCode: string; attemptedAt: string;
}

export interface SyntheticProviderDirectoryEntry {
  id: string; clinicianName: string; practiceName: string; organisationIdentifier: string;
  providerIdentifier: string; messagingAddress: string; capabilities: string[]; active: boolean;
}
export type SecureMessageStatus = "ready" | "queued" | "submitted" | "awaiting_acknowledgement" | "import_confirmed" | "failed" | "retry_required" | "cancelled";
export interface SecureMessage {
  id: string; patientId: string; reportId: string; reportVersion: number; supersedesReportId: string | null;
  recipientId: string; recipientSnapshot: Record<string, unknown>; messageIdentifier: string; idempotencyKey: string;
  status: SecureMessageStatus; messageSnapshot: Record<string, unknown>; contentSha256: string;
  pdfBytes: number; encodedPayloadBytes: number; messageBytes: number; attemptCount: number;
  failureCode: string; failureDetail: string; preparedAt: string; submittedAt: string | null; acknowledgedAt: string | null;
}
export interface SecureMessageAttempt { id: string; messageId: string; attemptNumber: number; outcome: string; failureCode: string; attemptedAt: string; }
export interface SecureAcknowledgement { id: string; messageId: string; acknowledgementIdentifier: string; code: "AA" | "AE" | "AR"; detail: string; receivedAt: string; synthetic: true; }

export interface MeasurementRequest {
  id: string;
  patientId: string;
  instrumentKey: string;
  instrumentVersion: string;
  instrumentDefinitionId: string | null;
  displayName: string;
  respondent: "parent" | "teacher" | "clinician" | "child";
  status: "draft" | "issued" | "pending" | "in_progress" | "completed" | "overdue" | "cancelled" | "expired";
  requestKind: "plan" | "ad_hoc" | "review" | "family_initiated";
  planVersionId: string | null;
  dueDate: string | null;
  dueLabel: string;
  issuedAt: string | null;
  completedAt: string | null;
}

export interface MeasurementProfile {
  id: string;
  key: string;
  version: number;
  name: string;
  description: string;
  provisional: boolean;
  definition: { defaultStage?: string; stages?: { key: string; label: string; purpose: string; items: unknown[]; recordRequirements?: string[] }[] };
}

export interface MeasurementPlan {
  id: string;
  patientId: string;
  name: string;
  status: "active" | "suspended" | "completed";
  currentVersion: number;
  updatedAt: string;
}

export interface MeasurementPlanVersion {
  id: string;
  planId: string;
  patientId: string;
  version: number;
  profileKey: string | null;
  profileVersion: number | null;
  status: MeasurementPlan["status"];
  effectiveFrom: string;
  effectiveTo: string | null;
  reason: string;
  stageKey: string | null;
}

export interface MeasurementPlanItem {
  id: string;
  planVersionId: string;
  instrumentDefinitionId: string;
  informant: import("./instrument").Informant;
  cadence: "ad_hoc" | "review" | "weekly" | "monthly" | "quarterly" | "custom";
  intervalDays: number | null;
  dueOffsetDays: number;
  isEnabled: boolean;
}

export interface ReminderDelivery {
  id: string;
  requestId: string;
  patientId: string;
  recipientRole: import("./instrument").Informant;
  reminderKind: "upcoming" | "overdue";
  channel: "in_app" | "synthetic_email";
  status: "queued" | "simulated_delivered" | "cancelled";
  scheduledFor: string;
  deliveredAt: string | null;
}

export interface ReminderPreference {
  id: string;
  patientId: string;
  userId: string;
  channel: "in_app" | "synthetic_email";
  upcomingDays: number;
  overdueEnabled: boolean;
  isEnabled: boolean;
}

export interface StoredInstrumentDefinition {
  id: string;
  key: string;
  version: string;
  displayName: string;
  contentHash: string;
  familyKey: string;
  technicalStatus: TechnicalImplementationStatus;
  availability: InstrumentAvailability;
  isActive: boolean;
  releaseDate: string | null;
  sourceReferences: { label: string; url: string }[];
  definition: import("./instrument").InstrumentDefinition;
}

export type TechnicalImplementationStatus = "planned" | "definition_in_progress" | "implemented" | "validated";
export type InstrumentLicensingStatus = "not_assessed" | "investigating" | "pending" | "approved_with_limits" | "approved" | "expired" | "not_permitted";
export type ClinicalApprovalStatus = "not_reviewed" | "pending" | "approved" | "restricted" | "suspended";
export type InstrumentLifecycleStatus = "planned" | "draft_definition" | "synthetic_testing" | "pending_clinical_review" | "approved" | "active" | "suspended" | "retired";
export type InstrumentAvailability = "unavailable" | "synthetic_only" | "clinical";

export interface InstrumentCatalogueEntry {
  familyKey: string;
  fullName: string;
  abbreviatedName: string;
  measurementDomain: string;
  purpose: string;
  description: string;
  eligibleInformants: string[];
  ageGroups: string[];
  intendedUses: string[];
  technicalStatus: TechnicalImplementationStatus;
  licensingStatus: InstrumentLicensingStatus;
  clinicalStatus: ClinicalApprovalStatus;
  lifecycleStatus: InstrumentLifecycleStatus;
  availability: InstrumentAvailability;
  currentDefinitionVersion: string | null;
  authoritativeSourceUrl: string | null;
  outstandingIssues: string[];
  updatedAt: string;
}

export interface InstrumentLicenseRecord {
  id: string;
  familyKey: string;
  instrumentVersion: string | null;
  copyrightOwner: string;
  officialSourceUrl: string;
  permissionStatus: InstrumentLicensingStatus;
  permissionRequestId: string | null;
  applicationDate: string | null;
  approvalDate: string | null;
  approvedOrganisation: string;
  approvedProducts: string[];
  approvedIntendedUses: string[];
  approvedVersions: string[];
  approvedLanguages: string[];
  digitalReproductionRights: string;
  scoringRights: string;
  commercialUseRights: string;
  modificationRestrictions: string;
  attributionRequirements: string;
  geographicRestrictions: string;
  expiryOrRenewal: string;
  supportingDocuments: { label: string; storagePath?: string; checksum?: string }[];
  outstandingQuestions: string[];
  responsiblePerson: string;
  lastVerifiedOn: string | null;
  updatedAt: string;
}

export interface InstrumentUsageSummary {
  familyKey: string;
  startedCount: number;
  submittedCount: number;
  lastUsedAt: string | null;
}

export type StoredMeasurementResponse = import("./instrument").MeasurementResponse & { savedAt: string };

export interface MeasurementSession {
  id: string;
  patientId: string;
  requestId: string | null;
  instrumentKey: string;
  instrumentVersion: string;
  definitionHash: string;
  informant: import("./instrument").Informant;
  status: "draft" | "in_progress" | "submitted" | "superseded";
  context: { purpose: string; source: string; observedOn?: string; rcads25Norm?: { gradeBand: "3-4" | "5-6" | "7-8" | "9-10" | "11-12"; normGender: "boys" | "girls" } };
  startedAt: string;
  savedAt: string;
  submittedAt: string | null;
  contributorId: string | null;
  invitationId: string | null;
  externalInformantId?: string | null;
  contributorLabel: string | null;
  assistance: Record<string, unknown>;
  responses: StoredMeasurementResponse[];
}

export interface MeasurementResult {
  id: string;
  sessionId: string;
  patientId: string;
  instrumentKey: string;
  instrumentVersion: string;
  informant: import("./instrument").Informant;
  observedOn: string;
  scoringKey: string;
  scoringVersion: string;
  values: Record<string, number>;
  answeredCounts: Record<string, number>;
  calculationProvenance: Record<string, unknown>;
  sourceKind: "collected" | "historical_import";
  raterKey?: string;
  raterLabel?: string;
}

export interface MeasurementBaseline {
  id: string;
  patientId: string;
  resultId: string | null;
  measurementImportId: string | null;
  baselineType: "historical_reference" | "treatment_baseline";
  confirmedAt: string;
  confirmedBy: string;
  note: string;
}

export interface StoredEvidenceImport {
  id?: string;
  packageId: string;
  patientId: string;
  sourceSystem: string;
  sourceRecordId: string;
  sourceVersion: string;
  importedAt: string;
  importedBy: string;
  originalPackage: unknown;
  packageKind?: string;
  sharingAuthorisation?: Record<string, unknown>;
  patientMatchSnapshot?: Record<string, unknown>;
  sealSnapshot?: Record<string, unknown>;
}

export interface EvidenceImportItem {
  id: string; evidenceImportId: string; patientId: string; sourceItemId: string; sourceVersion: string;
  category: string; sourceStatus: "draft" | "final" | "superseded"; observedAt: string | null; recordedAt: string;
  informant: Record<string, unknown>; provenance: string; collectedState: string; verification: string;
  payload: Record<string, unknown>; instrumentSnapshot: Record<string, unknown>; responseSnapshot: unknown[];
  documentSnapshot: Record<string, unknown>; supersedesSourceItemId: string | null;
  relevanceStatus: "not_reviewed" | "relevant" | "requires_update" | "missing" | "not_relevant";
  relevanceNote: string; reviewedAt: string | null;
}

export interface StoredMeasurementImport {
  importId: string;
  patientId: string;
  instrumentKey: string;
  instrumentVersion: string;
  respondent: "parent" | "teacher" | "clinician" | "child";
  importedAt: string;
  importedBy: string;
  originalImport: unknown;
  recordedAt?: string;
  exchangeId?: string | null;
  exportedAt?: string | null;
  submittedAt?: string | null;
  measuredAt?: string | null;
  definitionHash?: string | null;
  informantIdentity?: Record<string, unknown>;
  scoringProvenance?: Record<string, unknown>;
  sharingAuthorisation?: Record<string, unknown>;
  patientMatchSnapshot?: Record<string, unknown>;
}

export interface AuditEvent {
  id: string;
  occurredAt: string;
  actorId: string;
  action: string;
  patientId: string | null;
  detail: Record<string, string>;
}

export interface SleepRecord { id: string; patientId: string; status: "active" | "paused" | "closed"; createdAt: string }
export interface SleepObservation {
  id: string; patientId: string; sleepRecordId: string; observedOn: string; informant: "parent" | "teacher" | "child" | "clinician";
  responseState: "answered" | "not_observed" | "not_sure" | "declined" | "not_applicable"; sleepLatencyBand: string | null;
  bedtime: string | null; wakeTime: string | null; context: string; stageKey: string | null; linkedMedicationEventId: string | null;
  baselineStatus: "confirmed_treatment_baseline" | "historical_unconfirmed" | "not_baseline"; sourceKind: string; sourceRecordKey: string; createdAt: string;
}
export interface SleepLayerActivation { id: string; patientId: string; layerKey: string; status: "active" | "completed" | "cancelled"; activatedOn: string; dueOn: string | null; rationale: string; governanceSnapshot: Record<string, unknown>; createdAt: string }
export interface SleepDiaryEntry { id: string; activationId: string; patientId: string; diaryDate: string; responseState: string; bedtime: string | null; sleepOnsetTime: string | null; wakeTime: string | null; nightWakings: number | null; daytimeImpact: string; informant: string; createdAt: string }
export interface CheckInBudgetConfiguration { audience: "parent" | "child"; targetSeconds: number; ceilingSeconds: number; maximumOptionalInstruments: number; version: string; clinicalStatus: string }
export interface CheckInBundle { id: string; patientId: string; audience: "parent" | "child"; stageKey: string; expectedSeconds: number; targetSeconds: number; ceilingSeconds: number; exceedsCeiling: boolean; exceptionReason: string; status: string; bundleVersion: string; createdAt: string }
export interface CheckInBundleItem { id: string; bundleId: string; itemKey: string; itemType: string; label: string; expectedSeconds: number; required: boolean; selected: boolean; rotationGroup: string | null; governanceSnapshot: Record<string, unknown> }
export interface ChildParticipationProfile { id: string; patientId: string; status: string; participationMode: string; remoteCollectionEnabled: false; guardianAuthority: string; assentStatus: string; confidentialityScope: string; updatedAt: string }
export interface ChildStructuredContribution { id: string; patientId: string; profileId: string; observedOn: string; category: string; responseKind: string; responseValue: Record<string, unknown>; ageAtContribution: number; createdAt: string }
export interface CareModeTransition { id: string; patientId: string; fromMode: string; toMode: string; status: string; requestedClinicianEmail: string | null; sharingScope: Record<string, unknown>; preservationSnapshot: Record<string, unknown>; requestedAt: string; resolvedAt: string | null; resolutionNote: string }
export interface ClinicalReferenceConfiguration { referenceKey: string; title: string; sourceUrl: string; sourceVersion: string; intendedUse: string; limitation: string; implementationStatus: string; serverControlled: boolean }

export interface ThreadConnectionRequest {
  id: string; patientId: string; receiverRecordRef: string; sourceSystem: "snap5" | "navigator";
  requestedBy: string; requestedRole: "family" | "clinician"; suggestedCategories: string[];
  status: "issued" | "fulfilled" | "expired" | "revoked"; createdAt: string; expiresAt: string;
}
export interface ProductConnection {
  id: string; patientId: string; sourceSystem: "snap5" | "navigator"; status: "active" | "suspended_authority" | "suspended_identity" | "suspended_failure" | "disconnected";
  currentGrantVersion: number; feedCursor: number; establishedAt: string; lastSuccessfulSyncAt: string | null;
  failureSince: string | null; disconnectedAt: string | null; disconnectReason: string; remoteRevokeStatus: string;
  syncMode: "automatic" | "approve_each"; selectionMode: "all_eligible" | "selected"; pendingCount: number; deadLetterCount: number; currentItemCount: number;
}
export interface ReceivedThreadItem {
  id: string; patientId: string; connectionId: string; itemKey: string; itemVersion: number; contract: "evidence-package/1.1" | "measurement-exchange/1.1";
  category: string; instrumentKey: string | null; instrumentVersion: string | null; originSystem: "snap5" | "navigator";
  originRecordId: string; originVersion: number; currentStatus: "current" | "superseded" | "withdrawn" | "quarantined";
  clinicalStatus: "family_provided_history" | "awaiting_clinician_review" | "clinician_confirmed";
  baselineStatus: "not_baseline" | "historical_reference" | "treatment_baseline"; derivativeReviewRequired: boolean;
  provenanceRoutes: Array<Record<string, unknown>>; itemSnapshot: Record<string, unknown>; receivedAt: string;
}
export interface ThreadActivityRecord {
  id: string; patientId: string; connectionId: string | null; event: string; actorType: string; occurredAt: string;
  detail: Record<string, string | number | boolean | null>;
}

export interface DemoState {
  schemaVersion: 1;
  currentUserId: string | null;
  users: DemoUser[];
  patients: Patient[];
  relationships: CareRelationship[];
  actions: PatientAction[];
  timeline: TimelineEvent[];
  measurementRequests: MeasurementRequest[];
  measurementProfiles: MeasurementProfile[];
  measurementPlans: MeasurementPlan[];
  measurementPlanVersions: MeasurementPlanVersion[];
  measurementPlanItems: MeasurementPlanItem[];
  reminderDeliveries: ReminderDelivery[];
  reminderPreferences: ReminderPreference[];
  evidenceImports: StoredEvidenceImport[];
  evidenceImportItems: EvidenceImportItem[];
  measurementImports: StoredMeasurementImport[];
  instrumentDefinitions: StoredInstrumentDefinition[];
  measurementSessions: MeasurementSession[];
  measurementResults: MeasurementResult[];
  measurementBaselines: MeasurementBaseline[];
  instrumentCatalogue: InstrumentCatalogueEntry[];
  instrumentLicenses: InstrumentLicenseRecord[];
  instrumentUsage: InstrumentUsageSummary[];
  clinicalReviews: ClinicalReview[];
  medicationEvents: MedicationEvent[];
  interventionEvents: InterventionEvent[];
  tolerabilityObservations: TolerabilityObservation[];
  physicalHealthMeasurements: PhysicalHealthMeasurement[];
  sleepRecords: SleepRecord[];
  sleepObservations: SleepObservation[];
  sleepLayerActivations: SleepLayerActivation[];
  sleepDiaryEntries: SleepDiaryEntry[];
  checkInBudgetConfigurations: CheckInBudgetConfiguration[];
  checkInBundles: CheckInBundle[];
  checkInBundleItems: CheckInBundleItem[];
  childParticipationProfiles: ChildParticipationProfile[];
  childStructuredContributions: ChildStructuredContribution[];
  careModeTransitions: CareModeTransition[];
  clinicalReferenceConfigurations: ClinicalReferenceConfiguration[];
  threadConnectionRequests: ThreadConnectionRequest[];
  productConnections: ProductConnection[];
  receivedThreadItems: ReceivedThreadItem[];
  threadActivity: ThreadActivityRecord[];
  clinicalInformationRecords?: ClinicalInformationRecord[];
  careActivityRecords: CareActivityRecord[];
  physicalMonitoringRequirements: PhysicalMonitoringRequirement[];
  patientDocuments: PatientDocument[];
  personalisedGoals: PersonalisedGoal[];
  goalProgress: GoalProgress[];
  goalStatusEvents?: PersonalisedGoalStatusEvent[];
  strengthReflections: StrengthReflection[];
  everydayObservations: EverydayObservation[];
  measurementResultCorrections: MeasurementResultCorrection[];
  reviewConfigurations: ReviewConfiguration[];
  reviewInstances: ReviewInstance[];
  reviewSections: ReviewSection[];
  carePlanVersions: CarePlanVersion[];
  reviewReports: ReviewReport[];
  reportDeliveryRecords: ReportDeliveryRecord[];
  evidenceReferences: EvidenceReference[];
  evidenceFeatures: EvidenceFeature[];
  evidenceMappings: EvidenceMapping[];
  contextualExplanations: ContextualExplanation[];
  careCommunicationThreads: CareCommunicationThread[];
  careCommunicationEntries: CareCommunicationEntry[];
  messageReadReceipts?: CareMessageReadReceipt[];
  clinicalResources: ClinicalResource[];
  resourceShares: ResourceShare[];
  reportTemplates: ReportTemplate[];
  evidenceReviewQuestions?: EvidenceReviewQuestion[];
  evidenceSuggestions: EvidenceSuggestion[];
  communicationTemplates: CommunicationTemplate[];
  communicationSettings: CommunicationSettings | null;
  notificationPreferences: NotificationPreference[];
  communicationDeliveryContacts: CommunicationDeliveryContact[];
  communicationEvents: CommunicationEvent[];
  communicationAttempts: CommunicationAttempt[];
  syntheticProviderDirectory: SyntheticProviderDirectoryEntry[];
  secureMessages: SecureMessage[];
  secureMessageAttempts: SecureMessageAttempt[];
  secureAcknowledgements: SecureAcknowledgement[];
  auditEvents: AuditEvent[];
  practices?: PracticeMembership[];
  pendingClinicians?: DemoUser[];
  patientInvitations?: PatientInvitation[];
  accountClosureRequests?: AccountClosureRequest[];
  platformOperations: PlatformOperationsState;
}

export interface PracticeMembership {
  id: string;
  practiceId: string;
  practiceName: string;
  role: "owner" | "member";
  clinicianId?: string;
  clinicianName?: string;
  status?: "active" | "revoked";
  configuration?: Record<string, unknown>;
  organisationStatus?: "active" | "offboarding" | "offboarded";
}

export interface OrganisationInvitation {
  id: string;
  practiceId: string;
  invitedEmail: string;
  invitedRole: "owner" | "member";
  status: "pending" | "accepted" | "declined" | "cancelled" | "expired";
  expiresAt: string;
  createdAt: string;
}

export interface AppSessionControl {
  sessionId: string;
  userId: string;
  deviceLabel: string;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export interface OperationalMetric {
  eventKey: string;
  completedCount: number;
  failedCount: number;
  medianDurationMs: number | null;
  lastSeenAt: string;
}

export interface OperationalHealthSnapshot {
  id: string;
  component: string;
  status: "healthy" | "degraded" | "unavailable" | "not_configured" | "not_verified";
  checkKind: string;
  safeDetail: Record<string, unknown>;
  checkedAt: string;
}

export interface SupportRequest {
  id: string;
  createdBy: string;
  category: string;
  urgency: "routine" | "priority";
  subject: string;
  description: string;
  status: "open" | "acknowledged" | "in_progress" | "resolved" | "closed";
  assignedOwner: string;
  resolutionNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformEntitlement {
  id: string;
  subjectType: "account" | "organisation";
  userId: string | null;
  practiceId: string | null;
  status: "evaluation" | "active" | "suspended" | "expired";
  featureKeys: string[];
  startsAt: string;
  endsAt: string | null;
  commercialModel: string;
  paymentCollectionEnabled: false;
}

export interface PlatformOperationsState {
  organisationInvitations: OrganisationInvitation[];
  sessions: AppSessionControl[];
  metrics: OperationalMetric[];
  health: OperationalHealthSnapshot[];
  supportRequests: SupportRequest[];
  governanceConfiguration: null | {
    retentionMode: string;
    retentionRules: Record<string, unknown>;
    processorLocations: Array<Record<string, string>>;
    automaticDeletionEnabled: false;
    updatedAt: string;
  };
  entitlements: PlatformEntitlement[];
  identityProviders: Array<{ id: string; providerKey: string; displayName: string; status: string; pkceRequired: boolean; secretStorageStatus: string; lastValidatedAt: string | null }>;
  incidents: Array<{ id: string; reference: string; component: string; severity: string; status: string; summary: string; detectedAt: string; resolvedAt: string | null }>;
  availabilityAlerts: Array<{ id: string; component: string; status: "open" | "resolved"; safeReason: string; transportMode: "synthetic"; deliveryStatus: "recorded"; openedAt: string; lastDetectedAt: string; resolvedAt: string | null }>;
  recoveryVerifications: Array<{ id: string; verificationKey: string; environment: string; backupSha256: string; migrationCount: number; tableCount: number; auditCount: number; artifactCount: number; assertionsPassed: number; verifiedAt: string }>;
  correctionRequests: Array<{ id: string; patientId: string | null; recordType: string; recordReference: string; requestedCorrection: string; status: string; requestedAt: string }>;
}

export interface NewPatientInput {
  givenName: string;
  age: number;
  mode: Patient["mode"];
  authorityBasis?: string;
}

export interface NewCareMemberInput {
  displayName: string;
  role: CareRole;
}
