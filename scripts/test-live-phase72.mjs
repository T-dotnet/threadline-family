import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split = line.indexOf("="); return [line.slice(0, split), line.slice(split + 1)]; }));
const client = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(email) { const db = client(); const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error || !data.user) throw error ?? new Error(`Unable to sign in ${email}`); return { db, user: data.user }; }
async function required(query, label) { const { data, error } = await query; if (error) throw new Error(`${label}: ${error.message}`); return data; }
async function mustFail(query, label) { const { error } = await query; if (!error) throw new Error(`${label}: expected failure`); return error.message; }

const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");
const admin = await signIn("admin.monitor@threadline.com.au");
const priya = await required(clinician.db.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Priya").single(), "Priya lookup");
if (!priya.is_synthetic) throw new Error("Phase 7.2 test refuses non-synthetic records.");

const clinicianExport = await required(clinician.db.rpc("create_patient_data_export", { p_patient_id: priya.id }), "clinician structured export");
if (clinicianExport.schema !== "threadline.monitor.patient-export.v1" || clinicianExport.schemaVersion !== "1.0") throw new Error("Unexpected export contract.");
if (!/^[a-f0-9]{64}$/.test(clinicianExport.checksum)) throw new Error("Export checksum is invalid.");
if (!clinicianExport.measurementSessions.some((session) => Array.isArray(session.responses) && session.responses.some((response) => response.state))) throw new Error("Original measurement response states are missing.");
if (!clinicianExport.measurementResults.length || !clinicianExport.measurementImports.length) throw new Error("Measurement provenance is incomplete.");
if (!clinicianExport.evidencePackages.length || !clinicianExport.evidenceItems.length) throw new Error("Imported evidence provenance is incomplete.");
if (!clinicianExport.reports.length || clinicianExport.manifest.reports !== clinicianExport.reports.length) throw new Error("Report manifest is incomplete.");

const familyExport = await required(family.db.rpc("create_patient_data_export", { p_patient_id: priya.id }), "family structured export");
if (familyExport.evidencePackages.length || familyExport.evidenceItems.length) throw new Error("Clinician evidence package details leaked into the family export.");
if (familyExport.reports.some((report) => report.audience !== "family" || report.status !== "approved" || report.sharingStatus !== "shared")) throw new Error("Family report-sharing boundary failed.");
const anika = await required(family.db.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Anika").single(), "independent family child");
if (!anika.is_synthetic) throw new Error("Independent family record is not synthetic.");
const anikaExport = await required(family.db.rpc("create_patient_data_export", { p_patient_id: anika.id }), "independent family export");
if (anikaExport.subject.id !== anika.id) throw new Error("Independent family export subject mismatch.");

const adminDenial = await mustFail(admin.db.rpc("create_patient_data_export", { p_patient_id: priya.id }), "unrelated administrator patient export");
const clinicianRecord = await required(clinician.db.from("data_export_records").select("id,checksum,schema_version,patient_id").eq("id", clinicianExport.exportId).single(), "clinician export record");
const familyLeak = await required(family.db.from("data_export_records").select("id").eq("id", clinicianExport.exportId), "export requester isolation");
if (familyLeak.length) throw new Error("A family account could read another user's export record.");
const audit = await required(clinician.db.from("audit_events").select("action,detail").eq("patient_id", priya.id).eq("action", "patient_data_export_created").eq("detail->>export_id", clinicianExport.exportId), "export audit record");
if (audit.length !== 1) throw new Error("Expected one export audit record.");

const catalogue = await required(admin.db.from("instrument_catalogue").select("family_key,technical_status,licensing_status,clinical_status,lifecycle_status,availability,current_definition_version").order("display_order"), "instrument catalogue");
if (catalogue.length !== 7 || catalogue.some((item) => item.clinical_status === "approved")) throw new Error("Instrument governance state is inconsistent.");
const references = await required(admin.db.from("evidence_references").select("id,review_status,applicability_limitations,is_active"), "evidence references");
const features = await required(admin.db.from("evidence_features").select("feature_key,is_active"), "evidence features");
const mappings = await required(admin.db.from("evidence_feature_mappings").select("reference_id,feature_key,status,rationale"), "evidence mappings");
const explanations = await required(admin.db.from("contextual_explanations").select("explanation_key,use_case_id,review_status,concise_rationale"), "contextual explanations");
if (references.length < 9 || features.length < 12 || mappings.length < 14 || explanations.filter((item) => item.use_case_id).length !== 15) throw new Error("Evidence Library inventory is incomplete.");
if (references.some((item) => !["reviewed", "in_review"].includes(item.review_status) || !item.applicability_limitations) || mappings.some((item) => !["reviewed", "in_review"].includes(item.status) || !item.rationale) || explanations.some((item) => !["reviewed", "in_review"].includes(item.review_status) || !item.concise_rationale)) throw new Error("Evidence governance metadata is incomplete.");

console.log(JSON.stringify({
  structuredExport: {
    schema: clinicianExport.schema,
    checksumVerified: clinicianRecord.checksum === clinicianExport.checksum,
    clinicianManifest: clinicianExport.manifest,
    familyEvidencePackages: familyExport.evidencePackages.length,
    familyReports: familyExport.reports.length,
    independentFamilyChildExported: anikaExport.subject.givenName,
  },
  permissions: { administratorWithoutRelationshipDenied: true, denial: adminDenial, requesterIsolationPassed: familyLeak.length === 0 },
  audit: { exportEventPersisted: audit.length === 1 },
  instrumentCatalogue: catalogue,
  evidenceLibrary: { references: references.length, features: features.length, mappings: mappings.length, explanations: explanations.length },
  restrictions: { syntheticOnly: true, externalCommunicationSent: false, phase72ScopeOnly: true },
}, null, 2));
