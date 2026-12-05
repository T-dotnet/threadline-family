import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split = line.indexOf("="); return [line.slice(0, split), line.slice(split + 1)]; }));
const client = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(email) { const db = client(); const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error || !data.user) throw error ?? new Error(`Unable to sign in ${email}`); return { db, user: data.user }; }
async function required(promise, label) { const { data, error } = await promise; if (error) throw new Error(`${label}: ${error.message}`); return data; }
async function rejected(promise, label, pattern) { const { error } = await promise; if (!error || !pattern.test(error.message)) throw new Error(`${label}: expected rejection matching ${pattern}, received ${error?.message ?? "success"}`); return error.message; }

const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");
const admin = await signIn("admin.monitor@threadline.com.au");
const anon = client();

const policies = await required(admin.db.from("policy_documents").select("id,policy_key,version,status,audience,content_hash,content_snapshot,required_for_access").eq("required_for_access", true).in("status", ["demonstration_draft", "approved"]), "current policies");
for (const account of [clinician, family, admin]) {
  const profile = await required(account.db.from("profiles").select("role").eq("id", account.user.id).single(), "profile role");
  for (const policy of policies.filter((item) => item.audience.includes("all") || item.audience.includes(profile.role))) {
    await required(account.db.rpc("accept_policy_version", { p_policy_document_id: policy.id, p_context: { surface: "phase75b_live_verification" } }), "policy acceptance");
  }
}
const patient = await required(family.db.from("patients").select("id,given_name,is_synthetic,date_of_birth").eq("given_name", "Priya").single(), "Priya synthetic patient");
if (!patient.is_synthetic) throw new Error("Phase 7.5B verification refuses non-synthetic data.");

async function latestConsent(purpose) {
  const rows = await required(family.db.from("consent_events").select("id,decision,subject_user_id").eq("patient_id", patient.id).eq("purpose", purpose).eq("subject_user_id", family.user.id).order("occurred_at", { ascending: false }).limit(1), `latest ${purpose} consent`);
  return rows[0] ?? null;
}
async function consent(purpose, decision) {
  const prior = await latestConsent(purpose);
  return required(family.db.rpc("record_consent_event", { p_patient_id: patient.id, p_subject_user_id: family.user.id, p_purpose: purpose, p_decision: decision, p_authority_basis: `Synthetic Phase 7.5B ${purpose} ${decision} verification`, p_scope: { synthetic_only: true, behavioural_test: true }, p_policy_document_id: null, p_related_invitation_id: null, p_supersedes_id: prior?.id ?? null }), `${purpose} ${decision}`);
}

if ((await latestConsent("data_export"))?.decision !== "granted") await consent("data_export", "granted");
const exportBefore = await required(family.db.rpc("create_patient_data_export", { p_patient_id: patient.id }), "authorised export");
await consent("data_export", "withdrawn");
const exportBlocked = await rejected(family.db.rpc("create_patient_data_export", { p_patient_id: patient.id }), "withdrawn export", /authorisation/i);
await consent("data_export", "granted");
const exportAfter = await required(family.db.rpc("create_patient_data_export", { p_patient_id: patient.id }), "re-authorised export");
if (exportAfter.restrictedInformation?.teacherResponsesIncluded !== false || exportAfter.measurementSessions.some((item) => item.informant === "teacher")) throw new Error("Family export exposed restricted teacher data.");

if ((await latestConsent("questionnaire_sharing"))?.decision !== "granted") await consent("questionnaire_sharing", "granted");
const definition = await required(clinician.db.from("instrument_definitions").select("id,definition").eq("instrument_key", "swan").eq("instrument_version", "phenx-px121502").single(), "SWAN definition");
const openRequests = await required(clinician.db.from("measurement_requests").select("id,status,respondent").eq("patient_id", patient.id).eq("respondent", "teacher").in("status", ["draft", "issued", "pending", "in_progress", "overdue"]), "open teacher requests");
for (const request of openRequests) await required(clinician.db.rpc("cancel_measurement_request", { p_request_id: request.id, p_reason: "Phase 7.5B synthetic verification cleanup" }), "cancel open teacher request");
const requestId = await required(clinician.db.rpc("issue_measurement_request", { p_patient_id: patient.id, p_instrument_definition_id: definition.id, p_informant: "teacher", p_due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), p_request_kind: "ad_hoc", p_plan_version_id: null, p_issue: true }), "issue authorised teacher request");
const revokedToken = await required(clinician.db.rpc("create_collection_invitation", { p_request_id: requestId, p_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(), p_informant_email: "teacher.one@example.test", p_informant_label: "Synthetic Teacher One" }), "create authorised teacher invitation");
await consent("questionnaire_sharing", "withdrawn");
const revokedInvitationBlocked = await rejected(anon.rpc("start_invited_measurement_session", { p_token: revokedToken, p_assistance: { participationNoticeAcknowledged: true, participationNoticeVersion: "teacher-participation-v1" } }), "revoked teacher invitation", /invalid|unavailable|authorisation/i);
await consent("questionnaire_sharing", "granted");

const requestId2 = await required(clinician.db.rpc("issue_measurement_request", { p_patient_id: patient.id, p_instrument_definition_id: definition.id, p_informant: "teacher", p_due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), p_request_kind: "ad_hoc", p_plan_version_id: null, p_issue: true }), "issue date validation request");
const token = await required(clinician.db.rpc("create_collection_invitation", { p_request_id: requestId2, p_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(), p_informant_email: "teacher.one@example.test", p_informant_label: "Synthetic Teacher One" }), "create date validation invitation");
await required(anon.rpc("start_invited_measurement_session", { p_token: token, p_assistance: { participationNoticeAcknowledged: true, participationNoticeVersion: "teacher-participation-v1" } }), "start teacher session with versioned notice");
for (const item of definition.definition.items) await required(anon.rpc("save_invited_measurement_response", { p_token: token, p_item_key: item.key, p_state: "answered", p_raw_value: 0 }), `save ${item.key}`);
const invalidDateBlocked = await rejected(anon.rpc("submit_invited_measurement_session", { p_token: token, p_observed_on: "2001-01-01" }), "invalid measurement date", /outside the permitted collection period/i);
await required(clinician.db.rpc("cancel_measurement_request", { p_request_id: requestId2, p_reason: "Phase 7.5B synthetic date validation complete" }), "cancel date validation request");

const familyTeacherResults = await required(family.db.from("measurement_results").select("id").eq("patient_id", patient.id).eq("informant", "teacher"), "family teacher result visibility");
const familyTeacherResponses = await required(family.db.from("measurement_sessions").select("id,measurement_responses(id)").eq("patient_id", patient.id).eq("informant", "teacher"), "family teacher response visibility");
if (familyTeacherResults.length || familyTeacherResponses.length) throw new Error("Family account accessed restricted teacher contribution data.");

const physicalId = await required(clinician.db.rpc("record_physical_health", { p_patient_id: patient.id, p_observed_on: new Date().toISOString().slice(0, 10), p_height_cm: 140, p_weight_kg: 90, p_systolic_bp: 105, p_diastolic_bp: 67, p_heart_rate: 81, p_context: "Phase 7.5B synthetic validation", p_growth: { ageMonths: 5, bmi: { value: 45.92, z: 9.9, percentile: 100 }, height: { z: -8, percentile: 0 } } }), "server-controlled physical record");
const physical = await required(clinician.db.from("physical_health_measurements").select("age_months,bmi,bmi_z,bmi_percentile,height_z,calculation_provenance,growth_reference").eq("id", physicalId).single(), "stored physical record");
if (Number(physical.age_months) === 5 || physical.bmi_z !== null || physical.bmi_percentile !== null || physical.height_z !== null || physical.calculation_provenance?.clientDerivedValuesTrusted !== false) throw new Error("Browser-supplied growth values were trusted.");

const responses = definition.definition.items.map((item) => ({ itemKey: item.key, state: "answered", rawValue: 0 }));
const score = await required(admin.db.rpc("verify_measurement_scoring", { p_patient_id: patient.id, p_definition_id: definition.id, p_informant: "parent", p_responses: responses }), "production database score vector");
if (score.values?.inattention !== 0 || score.values?.hyperactivity_impulsivity !== 0) throw new Error("Production database SWAN score vector mismatch.");

const snapshots = await required(clinician.db.from("review_report_approval_snapshots").select("report_id,approver_id,approved_at,renderer_version,content_sha256,source_snapshot_sha256"), "report approval snapshots");
if (!snapshots.length || snapshots.some((item) => item.approver_id == null || !/^[a-f0-9]{64}$/.test(item.content_sha256))) throw new Error("Report approval snapshot integrity failed.");
const professionalSourceRequired = await rejected(admin.db.rpc("record_professional_verification_review", { p_clinician_id: clinician.user.id, p_status: "confirmed", p_source_name: "", p_source_reference: "", p_note: "Phase 7.5B negative verification test", p_expires_at: new Date(Date.now() + 365 * 86400000).toISOString() }), "professional verification without source", /source name and reference are required/i);
const professionalColumns = await required(admin.db.from("professional_verification_reviews").select("checked_display_name,checked_registration_authority,checked_registration_number").eq("clinician_id", clinician.user.id).limit(1), "professional verification snapshot columns");

const output = {
  phase: "7.5B",
  verifiedAt: new Date().toISOString(),
  syntheticOnly: true,
  consent: { exportBefore: Boolean(exportBefore.checksum), withdrawalBlocked: exportBlocked, exportAfter: Boolean(exportAfter.checksum), teacherInvitationWithdrawalBlocked: revokedInvitationBlocked },
  restrictedInformation: { familyTeacherResults: familyTeacherResults.length, familyTeacherSessions: familyTeacherResponses.length, familyExportTeacherResponses: exportAfter.restrictedInformation.teacherResponsesIncluded },
  teacherParticipation: { versionedNoticeAccepted: true, invalidDateBlocked },
  physicalHealth: { storedAgeMonths: physical.age_months, storedBmi: physical.bmi, suppliedAgeIgnored: Number(physical.age_months) !== 5, suppliedCentilesIgnored: physical.bmi_z === null && physical.height_z === null, referenceStatus: physical.growth_reference?.status },
  databaseScoring: { method: score.method, values: score.values, counts: score.counts },
  reportIntegrity: { approvalSnapshots: snapshots.length, rendererVersions: [...new Set(snapshots.map((item) => item.renderer_version))] },
  professionalVerification: { sourceRequired: professionalSourceRequired, snapshotColumnsAvailable: Array.isArray(professionalColumns) },
  externalDelivery: false,
};
mkdirSync(new URL("../output/phase75b/", import.meta.url), { recursive: true });
writeFileSync(new URL("../output/phase75b/live-verification.json", import.meta.url), `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify(output, null, 2));
