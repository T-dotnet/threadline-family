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
const anonymous = client();

const eli = await required(clinician.db.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Eli").single(), "Eli lookup");
const noah = await required(clinician.db.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Noah").single(), "Noah lookup");
if (!eli.is_synthetic || !noah.is_synthetic) throw new Error("Phase 7.5 test refuses non-synthetic records.");

const familyNoah = await required(family.db.from("patients").select("id").eq("id", noah.id), "family cross-patient check");
if (familyNoah.length) throw new Error("Family account accessed a clinician-only patient.");
const adminPatients = await required(admin.db.from("patients").select("id"), "administrator patient isolation");
if (adminPatients.length) throw new Error("Administrator received blanket patient access.");

const teacherRequest = await required(clinician.db.from("measurement_requests").select("id,status,respondent").eq("patient_id", eli.id).eq("respondent", "teacher").eq("status", "pending").limit(1).single(), "Eli teacher request");
const token = await required(clinician.db.rpc("create_collection_invitation", { p_request_id: teacherRequest.id, p_expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(), p_informant_email: "teacher.one@example.test", p_informant_label: "Synthetic Teacher One" }), "teacher invitation");
const invitation = await required(anonymous.rpc("get_collection_invitation", { p_token: token }), "teacher invitation preview");
const bypass = await anonymous.rpc("start_invited_measurement_session", { p_token: token, p_assistance: { participationNoticeAcknowledged: false, patientScoped: true } });
if (!bypass.error) throw new Error("Teacher participation notice was bypassed at the RPC boundary.");
await required(anonymous.rpc("start_invited_measurement_session", { p_token: token, p_assistance: { participationNoticeAcknowledged: true, participationNoticeVersion: "teacher-participation-v1", patientScoped: true } }), "teacher acknowledged session");
await required(clinician.db.rpc("revoke_collection_invitation", { p_invitation_id: invitation.invitationId, p_reason: "Phase 7.5 synthetic security test complete" }), "teacher invitation cleanup");

const priya = await required(family.db.from("patients").select("id,given_name").eq("given_name", "Priya").single(), "Priya family scope");
const exported = await required(family.db.rpc("create_patient_data_export", { p_patient_id: priya.id }), "patient data export");
if (exported.syntheticOnly !== true || !exported.checksum || !exported.schema) throw new Error("Structured export provenance is incomplete.");
const importedEvidence = await required(family.db.from("evidence_import_items").select("id").eq("patient_id", priya.id), "restricted import boundary");
if (importedEvidence.length) throw new Error("Family account accessed clinician-only imported evidence.");
const familyReports = await required(family.db.from("review_reports").select("id,audience,sharing_status,status").eq("patient_id", priya.id), "family report sharing boundary");
if (familyReports.some((item) => item.audience !== "family" || item.sharing_status !== "shared" || item.status !== "approved")) throw new Error("Family report query crossed the approved sharing boundary.");

const closureId = await required(family.db.rpc("request_account_closure", { p_reason: "Synthetic Phase 7.5 reversible lifecycle test" }), "account closure request");
await required(family.db.rpc("cancel_account_closure_request", { p_request_id: closureId }), "account closure cancellation");
const closure = await required(family.db.from("account_closure_requests").select("id,status,resolution_note").eq("id", closureId).single(), "account closure persistence");
if (closure.status !== "cancelled") throw new Error("Account closure request did not remain a reversible request lifecycle.");

console.log(JSON.stringify({ syntheticOnly: true, permissions: { familyCrossPatientRejected: true, administratorPatientRows: 0, clinicianOnlyImportRowsForFamily: 0 }, participation: { teacherNoticeBypassRejected: true, acknowledgedStartAccepted: true, invitationRevokedAfterTest: true }, privacy: { structuredExportAudited: true, familyReportsRestrictedToExplicitSharing: true, closureIsRequestLifecycle: true }, externalDelivery: false }, null, 2));
