import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split = line.indexOf("="); return [line.slice(0, split), line.slice(split + 1)]; }));
const client = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(email) { const db = client(); const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error || !data.user) throw error ?? new Error(`Unable to sign in ${email}`); return db; }
async function required(query, label) { const { data, error } = await query; if (error) throw new Error(`${label}: ${error.message}`); return data; }
const verificationPdfBase64 = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n").toString("base64");

const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");
const admin = await signIn("admin.monitor@threadline.com.au");
const patient = await required(clinician.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Priya").single(), "synthetic Priya");
if (!patient.is_synthetic) throw new Error("Phase 5.3 test refuses non-synthetic records.");

const templates = await required(admin.from("communication_templates").select("template_key,channel,version,active"), "communication templates");
const emailTemplates = templates.filter((item) => item.channel === "email" && item.active);
const smsTemplates = templates.filter((item) => item.channel === "sms" && item.active);
if (emailTemplates.length !== 20 || smsTemplates.length !== 8) throw new Error(`Unexpected template catalogue after account-lifecycle additions: ${emailTemplates.length} email, ${smsTemplates.length} SMS.`);
const familyTemplateRead = await required(family.from("communication_templates").select("id"), "family template isolation");
if (familyTemplateRead.length) throw new Error("Family unexpectedly accessed the administration template catalogue.");

await required(family.rpc("set_notification_preferences", { p_preferred_channel: "email", p_optional_reminders: true, p_email_enabled: true, p_sms_enabled: false, p_sms_available: false, p_sms_contact_last4: "", p_timezone: "Australia/Sydney", p_record_sms_consent: false }), "family notification preferences");
const familyPreference = await required(family.from("notification_preferences").select("user_id,preferred_channel,email_reminders_enabled,sms_reminders_enabled,timezone").single(), "persisted family preference");
if (familyPreference.preferred_channel !== "email" || familyPreference.sms_reminders_enabled) throw new Error("Family notification preference was not preserved.");
const clinicianPreferenceRead = await required(clinician.from("notification_preferences").select("user_id"), "clinician preference isolation");
if (clinicianPreferenceRead.some((item) => item.user_id === familyPreference.user_id)) throw new Error("Clinician unexpectedly accessed family notification preferences.");

const productionAttempt = await admin.rpc("set_communication_test_controls", { p_mode: "production", p_allowlist: [], p_email_daily_limit: 25, p_sms_daily_limit: 5 });
if (!productionAttempt.error) throw new Error("Production communication mode was unexpectedly accepted.");
await required(admin.rpc("set_communication_test_controls", { p_mode: "synthetic", p_allowlist: ["admin.monitor@threadline.com.au"], p_email_daily_limit: 25, p_sms_daily_limit: 5 }), "retain synthetic mode");
await required(admin.rpc("set_communication_provider_status", { p_email_status: "configured", p_sms_status: "configured", p_australian_processing_status: "confirmed", p_sender_domain: "threadline.com.au", p_sms_sender_id: "" }), "record provider configuration status");
const settings = await required(admin.from("communication_settings").select("environment_mode,production_delivery_enabled,daily_send_limit,email_daily_limit,sms_daily_limit,email_provider_status,sms_provider_status,australian_processing_status").single(), "communication settings");
if (settings.environment_mode !== "synthetic" || settings.production_delivery_enabled) throw new Error("Production delivery lock is not active.");
if (settings.email_daily_limit !== 25 || settings.sms_daily_limit !== 5 || settings.daily_send_limit !== 30) throw new Error("Per-channel application limits are not active.");
if (settings.email_provider_status !== "configured" || settings.sms_provider_status !== "configured" || settings.australian_processing_status !== "confirmed") throw new Error("Provider configuration status was not preserved.");

await required(clinician.rpc("schedule_due_communications", { p_as_of: "2026-11-26" }), "first repeat-safe scheduling pass");
const firstScheduled = await required(clinician.from("communication_events").select("id,idempotency_key"), "first scheduled event count");
await required(clinician.rpc("schedule_due_communications", { p_as_of: "2026-11-26" }), "second repeat-safe scheduling pass");
const secondScheduled = await required(clinician.from("communication_events").select("id,idempotency_key"), "second scheduled event count");
if (new Set(secondScheduled.map((item) => item.idempotency_key)).size !== secondScheduled.length || secondScheduled.length !== firstScheduled.length) throw new Error("Repeat-safe scheduling created a duplicate communication event.");

const cgiDefinition = (await required(clinician.from("instrument_definitions").select("id,instrument_key").eq("instrument_key", "cgi-s").eq("is_active", true).limit(1), "active CGI-S definition"))[0];
let cancelledEventVerified = false;
if (cgiDefinition) {
  const requestId = await required(clinician.rpc("issue_measurement_request", { p_patient_id: patient.id, p_instrument_definition_id: cgiDefinition.id, p_informant: "clinician", p_due_date: "2026-12-10", p_request_kind: "ad_hoc", p_plan_version_id: null, p_issue: true }), "issue cancellation test request");
  await required(clinician.rpc("cancel_measurement_request", { p_request_id: requestId, p_reason: "Synthetic Phase 5.3 reminder cancellation test." }), "cancel measurement request");
  const event = await required(clinician.from("communication_events").select("status,failure_reason").eq("workflow_reference", requestId).single(), "cancelled request communication");
  cancelledEventVerified = event.status === "cancelled" && event.failure_reason === "workflow_closed";
  if (!cancelledEventVerified) throw new Error("Closing a measurement request did not cancel its pending communication.");
}

const marker = "phase53-integrated-approval";
let reports = await required(clinician.from("review_reports").select("id,review_id,audience,status,sharing_status,approved_at,shared_at,content").contains("content", { acceptanceMarker: marker }), "Phase 5.3 report lookup");
if (!reports.length) {
  const reviewId = await required(clinician.rpc("start_clinical_review", { p_patient_id: patient.id, p_review_type: "ad_hoc", p_scheduled_on: "2026-11-26" }), "start Phase 5.3 review");
  await required(clinician.rpc("save_review_section", { p_review_id: reviewId, p_section_key: "findings", p_status: "reviewed", p_content: { findings: "Synthetic Phase 5.3 findings.", decisions: "Continue synthetic monitoring." }, p_source_references: [], p_status_reason: "" }), "save Phase 5.3 findings");
  await required(clinician.rpc("save_review_section", { p_review_id: reviewId, p_section_key: "actions", p_status: "reviewed", p_content: { actions: "Complete the next synthetic measurement.", nextReviewDate: "2027-02-24" }, p_source_references: [], p_status_reason: "" }), "save Phase 5.3 actions");
  await required(clinician.rpc("generate_review_outputs", { p_review_id: reviewId, p_next_review_date: "2027-02-24", p_care_plan: { acceptanceMarker: marker, actions: "Complete the next synthetic measurement." }, p_clinician_report: { acceptanceMarker: marker, summary: "Synthetic integrated approval report.", limitations: ["Synthetic demonstrator"] }, p_family_summary: { acceptanceMarker: marker, whatWasDiscussed: "Synthetic review discussion.", familyNarrative: "A concise synthetic family summary.", limitations: ["Synthetic demonstrator"] } }), "generate Phase 5.3 outputs");
  await required(clinician.rpc("approve_review_bundle_with_artifacts", { p_review_id: reviewId, p_approve_family: true, p_next_review_date: "2027-02-24", p_clinician_pdf_base64: verificationPdfBase64, p_family_pdf_base64: verificationPdfBase64, p_renderer_version: "phase75f-v1" }), "integrated report approval");
  reports = await required(clinician.from("review_reports").select("id,review_id,audience,status,sharing_status,approved_at,shared_at,content").eq("review_id", reviewId), "approved Phase 5.3 reports");
}
if (reports.length !== 2 || reports.some((report) => report.status !== "approved")) throw new Error("Integrated approval did not preserve both approved audience reports.");
const familyReport = reports.find((report) => report.audience === "family");
if (familyReport.sharing_status === "withheld") {
  const familyBeforeShare = await required(family.from("review_reports").select("id").eq("review_id", familyReport.review_id), "family access before explicit sharing");
  if (familyBeforeShare.length) throw new Error("Approval automatically exposed a family report.");
  await required(clinician.rpc("share_family_review_report", { p_report_id: familyReport.id, p_notify: true }), "explicit family report sharing");
}
const familyAfterShare = await required(family.from("review_reports").select("id,audience,status,sharing_status").eq("review_id", familyReport.review_id), "family access after explicit sharing");
if (familyAfterShare.length !== 1 || familyAfterShare[0].audience !== "family" || familyAfterShare[0].sharing_status !== "shared") throw new Error("Explicit family sharing boundary failed.");
const sharedReport = await required(clinician.from("review_reports").select("approved_at,shared_at").eq("id", familyReport.id).single(), "separate approval and sharing timestamps");
if (!sharedReport.approved_at || !sharedReport.shared_at || sharedReport.shared_at === sharedReport.approved_at) throw new Error("Approval and sharing were not recorded as distinct actions.");

const processed = await required(admin.rpc("process_communication_queue", { p_limit: 30 }), "synthetic queue processing");
const attempts = await required(admin.from("communication_attempts").select("event_id,outcome,provider"), "communication attempts");
if (!attempts.some((item) => item.outcome === "simulated_delivered" && item.provider === "synthetic")) throw new Error("Synthetic delivery attempts were not recorded.");
const clinicianClaim = await clinician.rpc("claim_communication_events", { p_limit: 1 });
if (!clinicianClaim.error) throw new Error("Clinician unexpectedly claimed the restricted provider queue.");
const adminReports = await required(admin.from("review_reports").select("id"), "administrator patient isolation");
if (adminReports.length) throw new Error("Communications administration unexpectedly granted patient report access.");
const administrativeAudit = await required(admin.from("audit_events").select("action").in("action", ["notification_preferences_updated", "communication_environment_updated", "communication_provider_status_updated", "communication_queue_processed"]), "Phase 5.3 administrative audit trail");
const patientAudit = await required(clinician.from("audit_events").select("action").eq("patient_id", patient.id).in("action", ["review_bundle_approval_completed", "family_report_explicitly_shared"]), "Phase 5.3 patient audit trail");
for (const action of ["notification_preferences_updated", "communication_environment_updated", "communication_provider_status_updated", "communication_queue_processed"]) if (!administrativeAudit.some((item) => item.action === action)) throw new Error(`Missing Phase 5.3 administrative audit action: ${action}`);
for (const action of ["review_bundle_approval_completed", "family_report_explicitly_shared"]) if (!patientAudit.some((item) => item.action === action)) throw new Error(`Missing Phase 5.3 patient audit action: ${action}`);

console.log(JSON.stringify({ patient: { name: patient.given_name, synthetic: true }, templates: { email: emailTemplates.length, sms: smsTemplates.length }, preferences: { persisted: true, isolated: true }, scheduling: { duplicatePrevented: true, cancelledRequestSuppressed: cancelledEventVerified }, reports: { integratedApproval: true, approvalDidNotShare: true, explicitFamilySharing: true }, delivery: { mode: settings.environment_mode, productionLocked: true, processed, attempts: attempts.length, applicationLimits: { emailPerSydneyDay: settings.email_daily_limit, smsPerSydneyDay: settings.sms_daily_limit, smsUnitsPerMessage: 1 }, provider: { email: settings.email_provider_status, sms: settings.sms_provider_status, australianProcessing: settings.australian_processing_status } }, security: { familyAdministrationRows: familyTemplateRead.length, clinicianQueueClaimRejected: Boolean(clinicianClaim.error), administratorPatientRows: adminReports.length }, audit: { requiredActionsPresent: true } }, null, 2));
