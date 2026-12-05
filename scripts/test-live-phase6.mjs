import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { syntheticNavigatorEvidencePackage, syntheticSnap5Exchange } from "../src/data/import-fixtures.ts";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split = line.indexOf("="); return [line.slice(0, split), line.slice(split + 1)]; }));
const client = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(email) { const db = client(); const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error || !data.user) throw error ?? new Error(`Unable to sign in ${email}`); return db; }
async function required(query, label) { const { data, error } = await query; if (error) throw new Error(`${label}: ${error.message}`); return data; }

const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");
const admin = await signIn("admin.monitor@threadline.com.au");
const patient = await required(clinician.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Priya").single(), "synthetic Priya");
if (!patient.is_synthetic) throw new Error("Phase 6 test refuses non-synthetic records.");

const measurement = { ...syntheticSnap5Exchange, subject: { ...syntheticSnap5Exchange.subject, externalId: patient.id } };
const measurementId = await required(clinician.rpc("import_measurement", { p_patient_id: patient.id, p_import: measurement }), "SNAP ecosystem measurement import");
const measurementDuplicateId = await required(clinician.rpc("import_measurement", { p_patient_id: patient.id, p_import: measurement }), "measurement duplicate prevention");
if (measurementId !== measurementDuplicateId) throw new Error("Measurement duplicate prevention returned a second record.");
const importedMeasurement = await required(clinician.from("measurement_imports").select("id,instrument_key,instrument_version,respondent,measured_at,definition_hash,scoring_provenance,sharing_authorisation,original_import").eq("id", measurementId).single(), "measurement provenance");
if (importedMeasurement.instrument_key !== "swan" || importedMeasurement.respondent !== "parent" || !importedMeasurement.measured_at || importedMeasurement.sharing_authorisation.reference !== measurement.sharingAuthorisation.reference) throw new Error("Measurement provenance was not preserved.");

const evidence = { ...syntheticNavigatorEvidencePackage, subject: { ...syntheticNavigatorEvidencePackage.subject, externalId: patient.id } };
const evidenceId = await required(clinician.rpc("import_evidence_package", { p_patient_id: patient.id, p_package: evidence }), "Navigator Evidence Package import");
const evidenceDuplicateId = await required(clinician.rpc("import_evidence_package", { p_patient_id: patient.id, p_package: evidence }), "evidence duplicate prevention");
if (evidenceId !== evidenceDuplicateId) throw new Error("Evidence duplicate prevention returned a second record.");
const evidenceItems = await required(clinician.from("evidence_import_items").select("id,category,informant,relevance_status,instrument_snapshot,response_snapshot").eq("evidence_import_id", evidenceId), "structured evidence items");
if (evidenceItems.length !== evidence.items.length) throw new Error(`Expected ${evidence.items.length} evidence items, found ${evidenceItems.length}.`);
for (const role of ["parent", "teacher", "child"]) if (!evidenceItems.some((item) => item.category === "perspective" && item.informant.role === role)) throw new Error(`Missing ${role} perspective.`);
const reviewItem = evidenceItems.find((item) => item.relevance_status === "not_reviewed" && item.category === "developmental_clinical_background");
if (reviewItem) await required(clinician.rpc("review_evidence_import_item", { p_item_id: reviewItem.id, p_relevance_status: "relevant", p_note: "" }), "clinician evidence relevance review");
const historical = await required(clinician.from("measurement_imports").select("id,source_record_id,respondent,original_import").like("source_record_id", `${evidence.sourceRecordId}:%`).single(), "historical measurement materialisation");
const baseline = await required(clinician.from("measurement_baselines").select("id").eq("measurement_import_id", historical.id).eq("baseline_type", "historical_reference"), "historical baseline lookup");
if (!baseline.length) await required(clinician.rpc("confirm_measurement_baseline", { p_patient_id: patient.id, p_result_id: null, p_measurement_import_id: historical.id, p_baseline_type: "historical_reference", p_note: "Synthetic Phase 6 Navigator historical reference" }), "historical baseline establishment");

const providers = await required(clinician.from("synthetic_provider_directory").select("id,clinician_name,practice_name,messaging_address").order("messaging_address"), "synthetic directory");
if (providers.length < 3) throw new Error("Synthetic directory is incomplete.");
const report = (await required(clinician.from("review_reports").select("id,patient_id,version,status,audience,supersedes_id").eq("patient_id", patient.id).eq("status", "approved").eq("audience", "clinician").order("approved_at", { ascending: false }).limit(1), "approved report"))[0];
if (!report) throw new Error("An approved synthetic clinical report is required.");
async function ensureMessage(provider, outcome, retry = false) {
  const key = `phase6-live:${report.id}:${report.version}:${provider.id}`;
  let rows = await required(clinician.from("secure_messages").select("id,status,attempt_count").eq("idempotency_key", key), "existing secure message");
  let id;
  if (!rows.length) id = await required(clinician.rpc("prepare_synthetic_secure_message", { p_report_id: report.id, p_recipient_id: provider.id, p_message_identifier: `PHASE6-${provider.messaging_address}-${report.version}`, p_idempotency_key: key, p_message_snapshot: { format: "HL7 v2.3.1 REF^I12", syntheticTransport: "true", formalComplianceTested: false, message: `MSH|^~\\&|THREADLINE_MONITOR|||||||REF^I12|PHASE6|P|2.3.1\rPID|||${patient.id}\rOBR|1||${report.id}\rOBX|1|ED|REPORT_PDF||^application^pdf^Base64^U1lOVEhFVElD\r` }, p_content_sha256: "a".repeat(64), p_pdf_bytes: 9, p_encoded_payload_bytes: 12, p_message_bytes: 256 }), "prepare secure message");
  else id = rows[0].id;
  rows = await required(clinician.from("secure_messages").select("id,status,attempt_count").eq("id", id), "prepared secure message state");
  let state = rows[0];
  if (state.status === "ready") {
    if (retry) {
      await required(clinician.rpc("submit_synthetic_secure_message", { p_message_id: id, p_scenario: "temporary_failure" }), "temporary failure outcome");
      await required(clinician.rpc("retry_synthetic_secure_message", { p_message_id: id, p_scenario: outcome }), "controlled retry outcome");
    } else await required(clinician.rpc("submit_synthetic_secure_message", { p_message_id: id, p_scenario: outcome }), "synthetic secure message outcome");
  }
  return required(clinician.from("secure_messages").select("id,status,attempt_count").eq("id", id).single(), "final secure message state");
}
const positive = await ensureMessage(providers[0], "positive_ack", true);
const negative = await ensureMessage(providers[1], "negative_ack");
if (positive.status !== "import_confirmed" || positive.attempt_count < 1) throw new Error("Positive acknowledgement workflow failed.");
if (negative.status !== "failed") throw new Error("Negative acknowledgement workflow failed.");
const acks = await required(clinician.from("secure_acknowledgements").select("message_id,code,detail").in("message_id", [positive.id, negative.id]), "synthetic acknowledgements");
if (!acks.some((ack) => ack.message_id === positive.id && ack.code === "AA") || !acks.some((ack) => ack.message_id === negative.id && ack.code === "AE")) throw new Error("Acknowledgement codes were not preserved.");

const familyEvidence = await required(family.from("evidence_imports").select("id"), "family evidence isolation");
const familyEvidenceItems = await required(family.from("evidence_import_items").select("id"), "family evidence item isolation");
const familySecureMessages = await required(family.from("secure_messages").select("id"), "family secure message isolation");
const adminDirectory = await required(admin.from("synthetic_provider_directory").select("id"), "admin directory isolation");
if (familyEvidence.length || familyEvidenceItems.length || familySecureMessages.length || adminDirectory.length) throw new Error("Phase 6 role isolation failed.");
const audits = await required(clinician.from("audit_events").select("action").eq("patient_id", patient.id).in("action", ["measurement_exchange_imported", "measurement_import_duplicate_prevented", "evidence_package_imported", "evidence_import_duplicate_prevented", "imported_evidence_reviewed", "synthetic_secure_message_prepared", "synthetic_secure_message_outcome"]), "Phase 6 audit evidence");
for (const action of ["measurement_exchange_imported", "measurement_import_duplicate_prevented", "evidence_package_imported", "evidence_import_duplicate_prevented", "imported_evidence_reviewed", "synthetic_secure_message_prepared", "synthetic_secure_message_outcome"]) if (!audits.some((row) => row.action === action)) throw new Error(`Missing Phase 6 audit action: ${action}`);

console.log(JSON.stringify({ patient: { name: patient.given_name, synthetic: patient.is_synthetic }, measurement: { imported: true, duplicatePrevented: true, instrument: `${importedMeasurement.instrument_key} ${importedMeasurement.instrument_version}`, informant: importedMeasurement.respondent, provenancePreserved: true }, evidence: { imported: true, duplicatePrevented: true, itemCount: evidenceItems.length, perspectivesSeparated: true, historicalMeasurementMaterialised: true, baselineEstablished: true }, secureMessaging: { directoryEntries: providers.length, positiveAcknowledgement: positive.status, negativeAcknowledgement: negative.status, controlledRetryAttempts: positive.attempt_count, externalTransmission: false }, security: { familyEvidenceRows: familyEvidence.length, familyEvidenceItemRows: familyEvidenceItems.length, familySecureMessageRows: familySecureMessages.length, adminDirectoryRows: adminDirectory.length }, audit: { requiredActionsPresent: true } }, null, 2));
