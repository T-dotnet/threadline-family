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
const admin = await signIn("admin.monitor@threadline.com.au");

const documents = await required(admin.db.from("policy_documents").select("id,policy_key,version,status,audience,required_for_access").eq("required_for_access", true).eq("status", "demonstration_draft"), "current policy documents");
if (documents.length !== 5) throw new Error(`Expected 5 current policy documents, found ${documents.length}.`);

for (const account of [clinician, family, admin]) {
  const profile = await required(account.db.from("profiles").select("role").eq("id", account.user.id).single(), "account role");
  const applicable = documents.filter((item) => item.audience.includes("all") || item.audience.includes(profile.role));
  for (const document of applicable) await required(account.db.rpc("accept_policy_version", { p_policy_document_id: document.id, p_context: { surface: "phase74_live_verification", working_draft_acknowledged: true } }), "policy acceptance");
  const acceptances = await required(account.db.from("policy_acceptances").select("policy_document_id,user_id,acceptance_method,document_snapshot,demonstration_notice_acknowledged"), "own policy acceptances");
  const current = acceptances.filter((item) => item.user_id === account.user.id && applicable.some((document) => document.id === item.policy_document_id));
  if (current.length !== applicable.length || current.some((item) => item.acceptance_method !== "authenticated_checkbox" || !item.demonstration_notice_acknowledged || !item.document_snapshot?.content_hash)) throw new Error(`Policy acceptance provenance failed for ${profile.role}.`);
}

const familyAcceptanceRows = await required(family.db.from("policy_acceptances").select("user_id"), "family acceptance RLS");
if (familyAcceptanceRows.some((item) => item.user_id !== family.user.id)) throw new Error("Family user accessed another user's policy acceptance.");

const patient = await required(family.db.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Priya").single(), "synthetic patient");
if (!patient.is_synthetic) throw new Error("Phase 7.4 test refuses non-synthetic records.");
const granted = await required(family.db.rpc("record_consent_event", { p_patient_id: patient.id, p_subject_user_id: family.user.id, p_purpose: "data_export", p_decision: "granted", p_authority_basis: "Synthetic Phase 7.4 live permission test", p_scope: { synthetic_only: true, patient_scoped: true }, p_policy_document_id: null, p_related_invitation_id: null, p_supersedes_id: null }), "grant purpose-specific consent");
await required(family.db.rpc("record_consent_event", { p_patient_id: patient.id, p_subject_user_id: family.user.id, p_purpose: "data_export", p_decision: "withdrawn", p_authority_basis: "Synthetic Phase 7.4 live withdrawal test", p_scope: { synthetic_only: true, patient_scoped: true }, p_policy_document_id: null, p_related_invitation_id: null, p_supersedes_id: granted }), "withdraw purpose-specific consent");
const consentHistory = await required(family.db.from("consent_events").select("id,purpose,decision,supersedes_id").eq("patient_id", patient.id).eq("purpose", "data_export").in("id", [granted]), "consent provenance");
const latestConsent = await required(family.db.from("consent_events").select("id,decision,supersedes_id").eq("patient_id", patient.id).eq("purpose", "data_export").order("occurred_at", { ascending: false }).limit(1).single(), "latest consent event");
if (!consentHistory.length || latestConsent.decision !== "withdrawn" || latestConsent.supersedes_id !== granted) throw new Error("Append-only consent withdrawal provenance failed.");

const familyVerificationAttempt = await family.db.rpc("record_professional_verification_review", { p_clinician_id: clinician.user.id, p_status: "manual_check_pending", p_source_name: "Ahpra public register", p_source_reference: "public register", p_note: "negative permission test", p_expires_at: null });
if (!familyVerificationAttempt.error) throw new Error("Family account unexpectedly recorded professional verification.");
await required(admin.db.rpc("record_professional_verification_review", { p_clinician_id: clinician.user.id, p_status: "manual_check_pending", p_source_name: "Ahpra public register", p_source_reference: "https://www.ahpra.gov.au/registration/registers-of-practitioners.aspx", p_note: "Synthetic Phase 7.4 workflow verification. No register conclusion made.", p_expires_at: null }), "administrator verification review");
const adminReviews = await required(admin.db.from("professional_verification_reviews").select("clinician_id,status,source_name"), "administrator verification visibility");
if (!adminReviews.some((item) => item.clinician_id === clinician.user.id && item.status === "manual_check_pending")) throw new Error("Administrator verification review was not preserved.");
const familyReviews = await required(family.db.from("professional_verification_reviews").select("id"), "family verification isolation");
if (familyReviews.length) throw new Error("Family account accessed professional verification records.");

const auditActions = await required(admin.db.from("audit_events").select("action").in("action", ["policy_version_accepted", "professional_verification_review_recorded"]), "Phase 7.4 audit records");
for (const action of ["policy_version_accepted", "professional_verification_review_recorded"]) if (!auditActions.some((item) => item.action === action)) throw new Error(`Missing Phase 7.4 audit action ${action}.`);

console.log(JSON.stringify({ policies: { current: documents.length, versionedAcceptances: true, ownRecordRls: true }, consent: { patient: patient.given_name, synthetic: true, appendOnlyWithdrawal: true }, professionalVerification: { separateFromAccessApproval: true, familyMutationRejected: true, familyReadRows: familyReviews.length }, audit: { requiredActionsPresent: true }, externalDelivery: false }, null, 2));
