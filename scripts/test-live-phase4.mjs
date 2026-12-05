import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split = line.indexOf("="); return [line.slice(0, split), line.slice(split + 1)]; }));
const client = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(email) { const supabase = client(); const { data, error } = await supabase.auth.signInWithPassword({ email, password }); if (error || !data.user) throw error ?? new Error(`Unable to sign in ${email}`); return { supabase, user: data.user }; }
async function required(query, label) { const { data, error } = await query; if (error) throw new Error(`${label}: ${error.message}`); return data; }

const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");
const admin = await signIn("admin.monitor@threadline.com.au");
const anon = client();
const patient = await required(clinician.supabase.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Priya").single(), "synthetic Priya");
if (!patient.is_synthetic) throw new Error("Phase 4 test refuses to use a non-synthetic patient.");
const patientId = patient.id;
const definition = await required(clinician.supabase.from("instrument_definitions").select("id,definition").eq("instrument_key", "swan").eq("is_active", true).single(), "active synthetic SWAN");
const openStatuses = ["draft", "issued", "pending", "in_progress", "overdue"];

async function openRequest(informant) {
  const existing = await required(clinician.supabase.from("measurement_requests").select("id").eq("patient_id", patientId).eq("instrument_definition_id", definition.id).eq("respondent", informant).in("status", openStatuses).limit(1), `open ${informant} request`);
  if (existing[0]) return existing[0].id;
  const validDueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  return required(clinician.supabase.rpc("issue_measurement_request", { p_patient_id: patientId, p_instrument_definition_id: definition.id, p_informant: informant, p_due_date: validDueDate, p_request_kind: "review", p_plan_version_id: null, p_issue: true }), `issue ${informant} request`);
}

async function completeParent(observedOn, values) {
  const existing = await required(clinician.supabase.from("measurement_results").select("id").eq("patient_id", patientId).eq("instrument_key", "swan").eq("instrument_version", "phenx-px121502").eq("informant", "parent").eq("observed_on", observedOn).limit(1), "existing parent measurement");
  if (existing[0]) return existing[0].id;
  const requestId = await openRequest("parent");
  const sessionId = await required(family.supabase.rpc("start_measurement_session", { p_patient_id: patientId, p_request_id: requestId, p_informant: "parent", p_context: { purpose: "phase4_synthetic_longitudinal_case", source: "synthetic_fixture" } }), "start parent measurement");
  for (let index = 0; index < 18; index += 1) await required(family.supabase.rpc("save_measurement_response", { p_session_id: sessionId, p_item_key: `swan_${String(index + 1).padStart(2, "0")}`, p_state: "answered", p_raw_value: values[index] }), `save parent response ${index + 1}`);
  return required(family.supabase.rpc("submit_measurement_session", { p_session_id: sessionId, p_observed_on: observedOn }), "submit parent measurement");
}

async function completeTeacher(observedOn, values) {
  const existing = await required(clinician.supabase.from("measurement_results").select("id").eq("patient_id", patientId).eq("instrument_key", "swan").eq("instrument_version", "phenx-px121502").eq("informant", "teacher").eq("observed_on", observedOn).limit(1), "existing teacher measurement");
  if (existing[0]) return existing[0].id;
  const requestId = await openRequest("teacher");
  const token = await required(clinician.supabase.rpc("create_collection_invitation", { p_request_id: requestId, p_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(), p_informant_email: "teacher.one@example.test", p_informant_label: "Synthetic Teacher One" }), "create teacher invitation");
  await required(anon.rpc("start_invited_measurement_session", { p_token: token, p_assistance: { participationNoticeAcknowledged: true, participationNoticeVersion: "teacher-participation-v1", patientScoped: true, synthetic: true } }), "start teacher measurement");
  for (let index = 0; index < 18; index += 1) await required(anon.rpc("save_invited_measurement_response", { p_token: token, p_item_key: `swan_${String(index + 1).padStart(2, "0")}`, p_state: "answered", p_raw_value: values[index] }), `save teacher response ${index + 1}`);
  return required(anon.rpc("submit_invited_measurement_session", { p_token: token, p_observed_on: observedOn }), "submit teacher measurement");
}

const existingResults = await required(clinician.supabase.from("measurement_results").select("id,observed_on,informant").eq("patient_id", patientId), "existing longitudinal results");
if (existingResults.length < 5) {
  await completeParent("2026-07-14", [2,2,1,2,1,2,1,2,1,1,1,0,1,1,0,1,0,1]);
  await completeTeacher("2026-07-15", [2,2,2,2,1,2,2,1,2,1,1,1,1,1,1,1,0,1]);
  await completeParent("2026-09-16", [1,1,1,1,0,1,1,1,0,0,0,0,1,0,0,0,0,0]);
  await completeTeacher("2026-09-17", [2,1,2,1,1,1,2,1,1,1,0,1,1,0,1,0,0,0]);
}

const existingReviews = await required(clinician.supabase.from("clinical_reviews").select("id"), "clinical review history");
if (!existingReviews.length) {
  await required(clinician.supabase.rpc("record_clinical_review", { p_patient_id: patientId, p_reviewed_on: "2026-09-20", p_summary: "Synthetic review marker. Parent and teacher reports were considered separately." }), "seed clinical review");
  await required(clinician.supabase.rpc("record_medication_event", { p_patient_id: patientId, p_event_type: "started", p_medication_name: "Synthetic medicine A", p_formulation: "synthetic tablet", p_dose_value: 5, p_dose_unit: "mg", p_schedule: "morning", p_adherence: null, p_reason: "Synthetic demonstration start", p_occurred_on: "2026-07-20" }), "seed medication start");
  await required(clinician.supabase.rpc("record_medication_event", { p_patient_id: patientId, p_event_type: "dose_changed", p_medication_name: "Synthetic medicine A", p_formulation: "synthetic tablet", p_dose_value: 10, p_dose_unit: "mg", p_schedule: "morning", p_adherence: null, p_reason: "Synthetic demonstration change", p_occurred_on: "2026-09-20" }), "seed medication change");
  await required(clinician.supabase.rpc("record_intervention_event", { p_patient_id: patientId, p_intervention_type: "school_adjustment", p_title: "Synthetic classroom routine introduced", p_detail: "A visual start-of-task routine was recorded for demonstration.", p_occurred_on: "2026-08-03", p_ended_on: null }), "seed school intervention");
  await required(clinician.supabase.rpc("record_intervention_event", { p_patient_id: patientId, p_intervention_type: "parent_support", p_title: "Synthetic home routine support", p_detail: "A short evening planning routine was recorded for demonstration.", p_occurred_on: "2026-08-10", p_ended_on: null }), "seed family intervention");
  await required(clinician.supabase.rpc("record_tolerability_observation", { p_patient_id: patientId, p_symptom: "Reduced appetite at lunch", p_severity: "mild", p_observed_on: "2026-09-25", p_informant: "parent", p_treatment_context: "After synthetic dose change", p_is_baseline: false }), "seed tolerability observation");
  await required(clinician.supabase.rpc("record_tolerability_observation", { p_patient_id: patientId, p_symptom: "Difficulty settling to sleep", p_severity: "none", p_observed_on: "2026-10-12", p_informant: "parent", p_treatment_context: "Routine monitoring", p_is_baseline: false }), "seed tolerability follow-up");
  await required(clinician.supabase.rpc("record_physical_health", { p_patient_id: patientId, p_observed_on: "2026-07-20", p_height_cm: 137.2, p_weight_kg: 32.4, p_systolic_bp: 101, p_diastolic_bp: 64, p_heart_rate: 78, p_context: "Synthetic baseline" }), "seed physical baseline");
  await required(clinician.supabase.rpc("record_physical_health", { p_patient_id: patientId, p_observed_on: "2026-10-20", p_height_cm: 138.1, p_weight_kg: 32.1, p_systolic_bp: 103, p_diastolic_bp: 65, p_heart_rate: 80, p_context: "Synthetic follow-up" }), "seed physical follow-up");
  const goalId = await required(family.supabase.rpc("create_personalised_goal", { p_patient_id: patientId, p_title: "Start homework with one reminder", p_description: "Synthetic family-defined routine goal", p_measurement_type: "count", p_unit: "reminders", p_target_date: "2026-12-10" }), "seed family goal");
  await required(family.supabase.rpc("record_goal_progress", { p_goal_id: goalId, p_observed_on: "2026-10-05", p_value: { count: 2 }, p_note: "Needed two reminders on three synthetic evenings." }), "seed goal progress one");
  await required(family.supabase.rpc("record_goal_progress", { p_goal_id: goalId, p_observed_on: "2026-11-12", p_value: { count: 1 }, p_note: "Started with one reminder on four synthetic evenings." }), "seed goal progress two");
  await required(family.supabase.rpc("record_strength_reflection", { p_patient_id: patientId, p_category: "strength", p_reflection: "Priya stayed curious and explained a science project to the family.", p_observed_on: "2026-10-18", p_informant: "parent" }), "seed strength reflection");
  await required(family.supabase.rpc("record_strength_reflection", { p_patient_id: patientId, p_category: "what_helps", p_reflection: "A written first step and a quiet start helped with homework.", p_observed_on: "2026-11-08", p_informant: "parent" }), "seed what helps reflection");
  await required(family.supabase.rpc("record_everyday_observation", { p_patient_id: patientId, p_category: "home routine", p_observation_date: "2026-10-05", p_observation: "Homework started after two reminders on three synthetic evenings.", p_informant: "parent", p_supersedes_id: null, p_correction_reason: "" }), "seed family observation one");
  await required(family.supabase.rpc("record_everyday_observation", { p_patient_id: patientId, p_category: "home routine", p_observation_date: "2026-11-12", p_observation: "Homework started after one reminder on four synthetic evenings.", p_informant: "parent", p_supersedes_id: null, p_correction_reason: "" }), "seed family observation two");
}

const familyMedication = await family.supabase.rpc("record_medication_event", { p_patient_id: patientId, p_event_type: "started", p_medication_name: "Forbidden", p_formulation: "", p_dose_value: null, p_dose_unit: "", p_schedule: "", p_adherence: null, p_reason: "negative test", p_occurred_on: "2026-11-26" });
if (!familyMedication.error) throw new Error("Family account unexpectedly recorded a medication event.");
const familyPhysical = await family.supabase.rpc("record_physical_health", { p_patient_id: patientId, p_observed_on: "2026-11-26", p_height_cm: null, p_weight_kg: 30, p_systolic_bp: null, p_diastolic_bp: null, p_heart_rate: null, p_context: "negative test" });
if (!familyPhysical.error) throw new Error("Family account unexpectedly recorded physical health.");
const adminRows = await required(admin.supabase.from("medication_events").select("id"), "administrator longitudinal isolation");
if (adminRows.length) throw new Error("Administrator unexpectedly accessed patient longitudinal records.");
const anonRows = await anon.from("everyday_observations").select("id");
if (!anonRows.error) throw new Error("Anonymous user unexpectedly read longitudinal records.");

const tables = ["clinical_reviews","medication_events","intervention_events","tolerability_observations","physical_health_measurements","personalised_goals","goal_progress","strength_reflections","everyday_observations"];
const counts = {};
for (const table of tables) counts[table] = (await required(clinician.supabase.from(table).select("id"), `${table} persistence`)).length;
const freshClinician = await signIn("clinician.monitor@threadline.com.au");
const persistedThread = await required(freshClinician.supabase.from("everyday_observations").select("id,source_record_key,observation_date").eq("patient_id", patientId), "cross-session persistence");
const audits = await required(clinician.supabase.from("audit_events").select("action").eq("patient_id", patientId), "Phase 4 audit trail");
const auditActions = new Set(audits.map((item) => item.action));
for (const action of ["clinical_review_recorded","medication_event_recorded","intervention_event_recorded","tolerability_observation_recorded","physical_health_recorded","personalised_goal_created","goal_progress_recorded","strength_reflection_recorded","everyday_observation_recorded"]) if (!auditActions.has(action)) throw new Error(`Missing Phase 4 audit action: ${action}`);

console.log(JSON.stringify({ patient: { name: patient.given_name, synthetic: patient.is_synthetic }, longitudinalRecords: counts, measurementResults: (await required(clinician.supabase.from("measurement_results").select("id,informant,observed_on").eq("patient_id", patientId), "final measurements")).length, security: { familyMedicationRejected: Boolean(familyMedication.error), familyPhysicalRejected: Boolean(familyPhysical.error), adminPatientRows: adminRows.length, anonymousReadRejected: Boolean(anonRows.error) }, persistence: { freshAuthenticatedSessionRecords: persistedThread.length }, audit: { requiredActionsPresent: true } }, null, 2));
