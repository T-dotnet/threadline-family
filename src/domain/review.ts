import type { DemoState, EvidenceReferenceSnapshot, Patient, ReviewInstance, ReviewReport, ReviewSection } from "./model";
import { displayDate, measurementDomainLabel } from "./longitudinal";
import { createApprovedReportPdfBase64, downloadProfessionalReportPdf } from "./professional-report";

export interface ReviewFact { id: string; category: string; statement: string; sourceType: string; sourceId: string; date?: string; attention?: boolean; shareFamily?: boolean; }

export function prepareReview(state: DemoState, patientId: string): { facts: ReviewFact[]; missing: string[] } {
  const facts: ReviewFact[] = [];
  const results = state.measurementResults.filter((item) => item.patientId === patientId).sort((a, b) => a.observedOn.localeCompare(b.observedOn));
  const compatibleGroups = new Map<string, typeof results>();
  for (const result of results) {
    const key = [result.instrumentKey, result.instrumentVersion, result.scoringKey, result.scoringVersion, result.informant, result.raterKey ?? `${result.informant}:unidentified`].join("|");
    compatibleGroups.set(key, [...(compatibleGroups.get(key) ?? []), result]);
  }
  for (const compatible of compatibleGroups.values()) {
    const latest = compatible.at(-1)!;
    const rater = sentenceStart(latest.raterLabel ?? capitalize(latest.informant));
    const definition = state.instrumentDefinitions.find((item) => item.key === latest.instrumentKey && item.version === latest.instrumentVersion);
    const instrument = definition?.displayName ?? readableInstrumentName(latest.instrumentKey);
    facts.push({ id: `measurement-${latest.id}`, category: "Measurements", statement: `${rater} contribution recorded on ${displayDate(latest.observedOn)} using ${instrument}: ${formatValues(latest.values, latest.instrumentKey)}.`, sourceType: "measurement_result", sourceId: latest.id, date: latest.observedOn, shareFamily: latest.informant === "parent" });
    if (compatible.length > 1) {
      const prior = compatible.at(-2)!;
      facts.push({ id: `change-${latest.id}`, category: "Changes", statement: `${rater} results changed from ${formatValues(prior.values, prior.instrumentKey)} on ${displayDate(prior.observedOn)} to ${formatValues(latest.values, latest.instrumentKey)} on ${displayDate(latest.observedOn)} across the same instrument, version, scoring method, subscales and rater. This is descriptive and does not establish treatment effect.`, sourceType: "measurement_comparison", sourceId: latest.id, date: latest.observedOn, shareFamily: latest.informant === "parent" });
    }
  }
  const medication = state.medicationEvents.filter((item) => item.patientId === patientId).sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
  for (const item of medication.slice(-2)) facts.push({ id: `medication-${item.id}`, category: "Treatment", statement: `${item.medicationName}${item.formulation ? ` ${item.formulation}` : ""} ${item.eventType.replaceAll("_", " ")} on ${displayDate(item.occurredOn)}${item.doseValue === null ? "" : `, recorded dose ${item.doseValue} ${item.doseUnit}`}${item.schedule ? `, ${item.schedule}` : ""}.`, sourceType: "medication_event", sourceId: item.id, date: item.occurredOn });
  for (const item of (state.careActivityRecords ?? []).filter((entry) => entry.patientId === patientId).slice(0, 5)) facts.push({ id: `care-activity-${item.id}`, category: "Services and supports", statement: `${item.title} was reported as ${item.status.replaceAll("_", " ")} on ${displayDate(item.occurredOn)} by ${item.reportedBy}.`, sourceType: "care_activity", sourceId: item.id, date: item.occurredOn, shareFamily: item.reportedBy !== "teacher" });
  for (const item of state.tolerabilityObservations.filter((entry) => entry.patientId === patientId).slice(0, 3)) facts.push({ id: `tolerability-${item.id}`, category: "Tolerability", statement: (item.responseState ?? "answered") === "answered" ? `${capitalize(item.informant)} reported ${(item.symptom.trim() || item.observationKey?.replaceAll("_", " ") || "tolerability observation").toLowerCase()} as ${item.severity.replaceAll("_", " ")} on ${displayDate(item.observedOn)}.` : `${capitalize(item.informant)} ${String(item.responseState).replaceAll("_", " ")} for ${(item.symptom.trim() || item.observationKey?.replaceAll("_", " ") || "tolerability observation").toLowerCase()} on ${displayDate(item.observedOn)}.`, sourceType: "tolerability_observation", sourceId: item.id, date: item.observedOn, attention: (item.responseState ?? "answered") === "answered" && item.severity !== "none", shareFamily: item.informant === "parent" });
  for (const item of (state.clinicalInformationRecords ?? []).filter((entry) => entry.patientId === patientId).slice(0, 12)) facts.push({ id: `clinical-information-${item.id}`, category: "Clinician-recorded information", statement: `${item.title} was recorded as ${item.status.replaceAll("_", " ")} on ${displayDate(item.observedOn)}${item.setting ? ` for ${item.setting}` : ""}.${item.detail ? ` ${item.detail}` : ""}`, sourceType: "clinical_information_record", sourceId: item.id, date: item.observedOn, shareFamily: false });
  const physical = state.physicalHealthMeasurements.filter((item) => item.patientId === patientId && (item.recordStatus ?? "active") === "active").sort((a, b) => a.observedOn.localeCompare(b.observedOn)).at(-1);
  if (physical) facts.push({ id: `physical-${physical.id}`, category: "Physical health", statement: `Physical health was recorded on ${displayDate(physical.observedOn)}: ${[physical.heightCm === null ? "" : `${physical.heightCm} cm`, physical.weightKg === null ? "" : `${physical.weightKg} kg`, physical.systolicBp === null ? "" : `${physical.systolicBp}/${physical.diastolicBp} mmHg`, physical.heartRate === null ? "" : `${physical.heartRate} bpm`].filter(Boolean).join(", ")}. No clinical interpretation is generated.`, sourceType: "physical_health", sourceId: physical.id, date: physical.observedOn });
  for (const item of state.goalProgress.filter((entry) => entry.patientId === patientId).slice(0, 3)) facts.push({ id: `goal-${item.id}`, category: "Goals", statement: item.note || "Goal progress recorded.", sourceType: "goal_progress", sourceId: item.id, date: item.observedOn });
  for (const item of state.strengthReflections.filter((entry) => entry.patientId === patientId).slice(0, 3)) facts.push({ id: `strength-${item.id}`, category: "Strengths", statement: item.reflection, sourceType: "strength_reflection", sourceId: item.id, date: item.observedOn, shareFamily: item.informant === "parent" });
  for (const item of state.everydayObservations.filter((entry) => entry.patientId === patientId).slice(0, 3)) facts.push({ id: `observation-${item.id}`, category: "Everyday functioning", statement: item.observation, sourceType: "everyday_observation", sourceId: item.id, date: item.observationDate, shareFamily: item.informant === "parent" });
  const outstanding = state.measurementRequests.filter((item) => item.patientId === patientId && ["issued", "pending", "in_progress", "overdue"].includes(item.status));
  const clinicalTypes = new Set((state.clinicalInformationRecords ?? []).filter((item) => item.patientId === patientId).map((item) => item.recordType));
  const missing = [!results.some((item) => item.informant === "parent") ? "Parent measurement is not available." : "", !results.some((item) => item.informant === "teacher") ? "Teacher measurement is not available." : "", !physical ? "Physical health measurement is not available." : "", !clinicalTypes.has("diagnosis_history") ? "Clinician-confirmed or reported diagnosis history is not recorded." : "", !clinicalTypes.has("impairment_setting") ? "Impairment across settings has not been recorded in the structured clinical section." : "", ...outstanding.map((item) => `${capitalize(item.respondent)} ${item.displayName} remains ${item.status.replaceAll("_", " ")}.`)].filter(Boolean);
  return { facts: facts.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")), missing };
}

export function buildReviewOutputs(state: DemoState, review: ReviewInstance, sections: ReviewSection[], nextReviewDate: string) {
  const patient = state.patients.find((item) => item.id === review.patientId)!;
  const preparation = prepareReview(state, review.patientId);
  const content = Object.fromEntries(sections.map((item) => [item.sectionKey, item.content]));
  const findings = text(content.findings?.findings);
  const decisions = text(content.findings?.decisions);
  const actions = text(content.actions?.actions);
  const summary = [findings, decisions, actions].filter(Boolean).join(" ") || "The reviewing clinician has not added a concise summary.";
  const sourceReferences = preparation.facts.map((fact) => ({ type: fact.sourceType, id: fact.sourceId, statement: fact.statement, shareFamily: fact.shareFamily !== false }));
  const patientResults = state.measurementResults.filter((item) => item.patientId === patient.id).sort((a, b) => a.observedOn.localeCompare(b.observedOn));
  const featureKeys = new Set(["measurement-based-care", "structured-clinical-reviews", "clinical-reporting"]);
  for (const result of patientResults) {
    if (result.instrumentKey.toLowerCase().includes("swan")) { featureKeys.add("swan-adhd-measurement"); featureKeys.add("multi-informant-monitoring"); }
    if (result.instrumentKey.toLowerCase().includes("wfirs")) featureKeys.add("functional-impairment");
    if (result.instrumentKey.toLowerCase().includes("rcads")) featureKeys.add("emotional-wellbeing");
    if (result.instrumentKey.toLowerCase().includes("cgi")) featureKeys.add("clinical-global-assessment");
  }
  if (state.physicalHealthMeasurements.some((item) => item.patientId === patient.id && (item.recordStatus ?? "active") === "active")) featureKeys.add("physical-health-growth");
  if (state.tolerabilityObservations.some((item) => item.patientId === patient.id)) featureKeys.add("medication-tolerability");
  if (state.personalisedGoals.some((item) => item.patientId === patient.id)) featureKeys.add("personalised-goals");
  if (state.measurementPlans.some((item) => item.patientId === patient.id)) featureKeys.add("measurement-scheduling");
  const evidenceSnapshot: EvidenceReferenceSnapshot[] = state.evidenceReferences.filter((reference) => reference.id !== "admire-2026" && state.evidenceMappings.some((mapping) => mapping.referenceId === reference.id && featureKeys.has(mapping.featureKey))).map((reference) => ({ id: reference.id, fullCitation: reference.fullCitation, sourceVersion: reference.sourceVersion, reviewStatus: reference.reviewStatus, reviewedOn: reference.reviewedOn, featureKeys: state.evidenceMappings.filter((mapping) => mapping.referenceId === reference.id && featureKeys.has(mapping.featureKey)).map((mapping) => mapping.featureKey) }));
  const reviewer = state.users.find((item) => item.id === review.reviewerId) ?? state.users[0];
  const author = state.users.find((item) => item.id === state.currentUserId) ?? reviewer;
  const reportData = {
    schema: "threadline.monitor.professional-report-data.v1", reviewDate: review.scheduledOn ?? new Date().toISOString().slice(0, 10), nextReviewDate,
    roles: { reviewingClinician: { id: review.reviewerId, name: reviewer?.displayName ?? "Reviewing clinician" }, author: { id: author?.id ?? state.currentUserId, name: author?.displayName ?? reviewer?.displayName ?? "Reviewing clinician" }, approver: null },
    measurements: patientResults.map((item) => { const session = state.measurementSessions.find((entry) => entry.id === item.sessionId); return { ...item, raterKey: item.raterKey ?? session?.contributorId ?? session?.externalInformantId ?? session?.invitationId ?? `${item.informant}:unidentified`, raterName: item.raterLabel ?? session?.contributorLabel ?? capitalize(item.informant) }; }),
    medicationHistory: state.medicationEvents.filter((item) => item.patientId === patient.id), interventionHistory: state.interventionEvents.filter((item) => item.patientId === patient.id),
    tolerability: state.tolerabilityObservations.filter((item) => item.patientId === patient.id), physicalHealth: state.physicalHealthMeasurements.filter((item) => item.patientId === patient.id && (item.recordStatus ?? "active") === "active").sort((a, b) => a.observedOn.localeCompare(b.observedOn)),
    sleepObservations: state.sleepObservations.filter((item) => item.patientId === patient.id).sort((a, b) => a.observedOn.localeCompare(b.observedOn)),
    sleepDiary: state.sleepDiaryEntries.filter((item) => item.patientId === patient.id).sort((a, b) => a.diaryDate.localeCompare(b.diaryDate)),
    childContributions: state.childStructuredContributions.filter((item) => item.patientId === patient.id).sort((a, b) => a.observedOn.localeCompare(b.observedOn)),
    clinicalInformation: (state.clinicalInformationRecords ?? []).filter((item) => item.patientId === patient.id).sort((a, b) => a.observedOn.localeCompare(b.observedOn)),
    measurementBaselines: state.measurementBaselines.filter((item) => item.patientId === patient.id), physicalMonitoringRequirements: (state.physicalMonitoringRequirements ?? []).filter((item) => item.patientId === patient.id), careActivities: (state.careActivityRecords ?? []).filter((item) => item.patientId === patient.id),
    goals: state.personalisedGoals.filter((item) => item.patientId === patient.id).map((goal) => ({ ...goal, progress: state.goalProgress.filter((entry) => entry.goalId === goal.id).sort((a, b) => a.observedOn.localeCompare(b.observedOn)) })),
    strengths: state.strengthReflections.filter((item) => item.patientId === patient.id), observations: state.everydayObservations.filter((item) => item.patientId === patient.id), missingInformation: preparation.missing,
    evidenceSnapshot, options: { symptomLayout: "separate_informants", includeFoundations: evidenceSnapshot.length > 0, includeMeasurementRecord: patientResults.length > 8 },
  };
  const medicationHistory = state.medicationEvents.filter((item) => item.patientId === patient.id).sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
  const latestMedication = medicationHistory.at(-1);
  const carePlan = { patientId: patient.id, reviewId: review.id, currentTreatment: latestMedication?.eventType === "stopped" ? null : latestMedication ?? null, goals: state.personalisedGoals.filter((item) => item.patientId === patient.id && item.status === "active"), agreedActions: actions, supportStrategies: text(content.actions?.supportStrategies), responsibilities: text(content.actions?.responsibilities), measurementPlanIds: state.measurementPlans.filter((item) => item.patientId === patient.id).map((item) => item.id), nextReviewDate, outstandingFollowUp: preparation.missing, sourceReferences };
  const clinicianReport = { title: "Clinical review report", summary, reviewType: review.reviewType, reviewDate: reportData.reviewDate, patient: { givenName: patient.givenName, age: patient.age, synthetic: true }, sections: content, factualSynthesis: preparation.facts.map((item) => item.statement), missingInformation: preparation.missing, carePlan, reportData, evidenceSnapshot, limitations: ["Synthetic-data demonstrator", "Not clinically approved", "Recorded changes are descriptive and do not establish treatment effect"], sourceReferences };
  const familyFacts = preparation.facts.filter((item) => item.shareFamily !== false && ["Measurements", "Changes", "Goals", "Strengths", "Everyday functioning", "Tolerability", "Services and supports"].includes(item.category));
  const familySummary = { title: "Your review summary", whatWasDiscussed: text(content.findings?.familyDiscussion) || "Measurements, everyday progress, treatment experience and next steps were discussed.", familyNarrative: familyFacts.map((item) => item.statement).join(" "), narrativeOrigin: "generated_then_edited", clinicianNote: text(content.findings?.familyDiscussion), progress: familyFacts.map((item) => item.statement), agreedGoals: carePlan.goals.map((goal) => goal.title), treatmentDecisions: decisions, actions, familyNextSteps: text(content.actions?.familyNextSteps), nextReviewDate, reportData: { ...reportData, measurements: reportData.measurements.filter((item) => item.informant === "parent"), tolerability: reportData.tolerability.filter((item) => item.informant === "parent"), sleepObservations: reportData.sleepObservations.filter((item) => item.informant === "parent"), strengths: reportData.strengths.filter((item) => item.informant === "parent"), observations: reportData.observations.filter((item) => item.informant === "parent"), childContributions: [], clinicalInformation: [] }, evidenceSnapshot, limitations: ["This summary contains information approved for family sharing. Clinician-only structured clinical information and child contributions are excluded unless deliberately incorporated into approved family-facing wording."], sourceReferences: sourceReferences.filter((item) => item.shareFamily) };
  return { carePlan, clinicianReport, familySummary };
}

export async function downloadReviewPdf(report: ReviewReport, patient: Patient, reviewerName: string): Promise<void> {
  await downloadProfessionalReportPdf(report, patient, reviewerName);
}

export async function createReviewApprovalArtifact(report: ReviewReport, patient: Patient, approverName: string): Promise<string> {
  return createApprovedReportPdfBase64(report, patient, approverName);
}

function formatValues(values: Record<string, number>, instrumentKey: string): string {
  const entries = Object.entries(values).filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]));
  return entries.length ? entries.map(([key, value]) => `${measurementDomainLabel(instrumentKey, key)} ${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(2)}`).join(", ") : "no derived score available";
}
function readableInstrumentName(value: string): string {
  const acronyms = new Set(["swan", "wfirs", "cgi", "rcads", "promis"]);
  return value.split(/[-_]/).filter(Boolean).map((part) => acronyms.has(part.toLowerCase()) || (part.toUpperCase() === part && part.length <= 6) ? part.toUpperCase() : capitalize(part)).join(" ");
}
function capitalize(value: string): string { return value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " "); }
function sentenceStart(value: string): string { return value ? value.charAt(0).toUpperCase() + value.slice(1) : value; }
function text(value: unknown): string { return typeof value === "string" ? value.trim() : ""; }
