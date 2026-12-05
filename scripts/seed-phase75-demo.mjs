import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split = line.indexOf("="); return [line.slice(0, split), line.slice(split + 1)]; }));
const client = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(email) { const db = client(); const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error || !data.user) throw error ?? new Error(`Unable to sign in ${email}`); return { db, user: data.user }; }
async function required(query, label) { const { data, error } = await query; if (error) throw new Error(`${label}: ${error.message}`); return data; }

const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");

async function clinicianPatient(name, age) {
  const existing = await required(clinician.db.from("patients").select("id,given_name,is_synthetic").eq("given_name", name), `${name} lookup`);
  if (existing.length) {
    if (!existing[0].is_synthetic) throw new Error(`${name} is not synthetic.`);
    return { ...existing[0], created: false };
  }
  const id = await required(clinician.db.rpc("create_synthetic_patient", { p_given_name: name, p_age: age }), `${name} creation`);
  return { id, given_name: name, is_synthetic: true, created: true };
}

async function familyPatient(name, age) {
  const existing = await required(family.db.from("patients").select("id,given_name,is_synthetic,tracking_mode").eq("given_name", name), `${name} lookup`);
  if (existing.length) return { ...existing[0], created: false };
  const id = await required(family.db.rpc("create_family_synthetic_patient_with_authority", { p_given_name: name, p_age: age, p_authority_basis: "Synthetic demonstrator guardian authority" }), `${name} creation`);
  return { id, given_name: name, is_synthetic: true, tracking_mode: "family_independent", created: true };
}

const aria = await familyPatient("Aria", 8);
const eli = await clinicianPatient("Eli", 10);
const noah = await clinicianPatient("Noah", 12);
const zoe = await clinicianPatient("Zoe", 14);

async function ensureFamilyInvitation(patient) {
  const existing = await required(clinician.db.from("guardian_relationships").select("id,source_invitation_id").eq("patient_id", patient.id).eq("guardian_id", family.user.id).eq("status", "active"), `${patient.given_name} family relationship lookup`);
  if (existing[0]?.source_invitation_id) return;
  const invitationId = await required(clinician.db.rpc("create_patient_invitation", { p_patient_id: patient.id, p_email: "family.monitor@threadline.com.au", p_display_name: "Synthetic Family", p_relationship_role: "guardian", p_expires_at: new Date(Date.now() + 7 * 86400000).toISOString() }), `${patient.given_name} family invitation`);
  const prior = await required(family.db.from("consent_events").select("id").eq("patient_id", patient.id).eq("subject_user_id", family.user.id).eq("purpose", "care_team_access").order("occurred_at", { ascending: false }).limit(1), `${patient.given_name} consent lookup`);
  await required(family.db.rpc("record_consent_event", { p_patient_id: patient.id, p_subject_user_id: family.user.id, p_purpose: "care_team_access", p_decision: "granted", p_authority_basis: "Synthetic patient-scoped invitation acceptance", p_scope: { synthetic_only: true, invitation_id: invitationId }, p_policy_document_id: null, p_related_invitation_id: invitationId, p_supersedes_id: prior[0]?.id ?? null }), `${patient.given_name} family consent`);
  await required(family.db.rpc("accept_patient_invitation", { p_invitation_id: invitationId }), `${patient.given_name} invitation acceptance`);
}

for (const patient of [eli, zoe]) await ensureFamilyInvitation(patient);

if (!(await required(clinician.db.from("clinical_reviews").select("id").eq("patient_id", eli.id).limit(1), "Eli review lookup")).length) {
  await required(clinician.db.rpc("record_clinical_review", { p_patient_id: eli.id, p_reviewed_on: "2026-11-20", p_summary: "Synthetic initial baseline preparation. Measurement requests remain open." }), "Eli baseline context");
  await required(clinician.db.rpc("record_tolerability_observation", { p_patient_id: eli.id, p_symptom: "Baseline appetite context", p_severity: "none", p_observed_on: "2026-11-20", p_informant: "parent", p_treatment_context: "Pre-treatment synthetic baseline", p_is_baseline: true }), "Eli baseline tolerability");
}
if (!(await required(clinician.db.from("medication_events").select("id").eq("patient_id", noah.id).limit(1), "Noah treatment lookup")).length) {
  await required(clinician.db.rpc("record_medication_event", { p_patient_id: noah.id, p_event_type: "started", p_medication_name: "Synthetic treatment A", p_formulation: "demonstrator", p_dose_value: null, p_dose_unit: "", p_schedule: "Clinician-authored synthetic plan", p_adherence: null, p_reason: "Demonstrate active treatment monitoring", p_occurred_on: "2026-10-10" }), "Noah treatment context");
  await required(clinician.db.rpc("record_tolerability_observation", { p_patient_id: noah.id, p_symptom: "Sleep context", p_severity: "mild", p_observed_on: "2026-11-18", p_informant: "parent", p_treatment_context: "Synthetic active monitoring", p_is_baseline: false }), "Noah tolerability context");
}
if (!(await required(clinician.db.from("clinical_reviews").select("id").eq("patient_id", zoe.id).limit(1), "Zoe review lookup")).length) {
  await required(clinician.db.rpc("record_clinical_review", { p_patient_id: zoe.id, p_reviewed_on: "2026-11-12", p_summary: "Synthetic continuing-care review completed with follow-up monitoring planned." }), "Zoe continuing care context");
}
if (!(await required(clinician.db.from("personalised_goals").select("id").eq("patient_id", zoe.id).eq("title", "Study routine").limit(1), "Zoe goal lookup")).length)
  await required(clinician.db.rpc("create_personalised_goal", { p_patient_id: zoe.id, p_title: "Study routine", p_description: "Use the agreed first step on school mornings.", p_measurement_type: "frequency", p_unit: "days per week", p_target_date: "2027-02-20" }), "Zoe goal context");

const clinicianPatients = await required(clinician.db.from("patients").select("id,given_name,is_synthetic,tracking_mode,next_review_date").in("given_name", ["Priya", "Eli", "Noah", "Zoe"]).order("given_name"), "clinician demonstration set");
const familyPatients = await required(family.db.from("patients").select("id,given_name,is_synthetic,tracking_mode").in("given_name", ["Priya", "Anika", "Aria", "Eli", "Zoe"]).order("given_name"), "family demonstration set");
if (clinicianPatients.some((item) => !item.is_synthetic) || familyPatients.some((item) => !item.is_synthetic)) throw new Error("Demonstration set contains a non-synthetic record.");
console.log(JSON.stringify({ dataClassification: "synthetic-only", clinicianStates: { historicalAndReviewReady: "Priya", initialBaseline: "Eli", activeTreatmentMonitoring: "Noah", continuingCare: "Zoe" }, familyStates: { existingConnected: "Priya", independentExisting: "Anika", independentNew: aria.given_name, connectedBaseline: "Eli", connectedContinuingCare: "Zoe" }, clinicianPatientCount: clinicianPatients.length, familyPatientCount: familyPatients.length }, null, 2));
