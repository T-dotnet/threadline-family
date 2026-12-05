import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const index = line.indexOf("="); return [line.slice(0, index), line.slice(index + 1)]; }));
const client = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(email) { const db = client(); const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error || !data.user) throw error ?? new Error(`Unable to sign in ${email}`); return db; }
async function required(query, label) { const { data, error } = await query; if (error) throw new Error(`${label}: ${error.message}`); return data; }
const verificationPdfBase64 = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n").toString("base64");

const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");
const admin = await signIn("admin.monitor@threadline.com.au");
const anon = client();
const patient = await required(clinician.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Priya").single(), "synthetic Priya");
if (!patient.is_synthetic) throw new Error("Phase 5.2 test refuses non-synthetic records.");

const clinicianReferences = await required(clinician.from("evidence_references").select("id,full_citation,source_version,review_status,reviewed_on").eq("review_status", "reviewed"), "clinician evidence library");
const familyReferences = await required(family.from("evidence_references").select("id").eq("review_status", "reviewed"), "family evidence library");
if (clinicianReferences.length < 8 || familyReferences.length !== clinicianReferences.length) throw new Error("Reviewed evidence library is not consistently available.");
const features = await required(admin.from("evidence_features").select("feature_key"), "evidence features");
const mappings = await required(admin.from("evidence_feature_mappings").select("reference_id,feature_key"), "evidence mappings");
const explanations = await required(admin.from("contextual_explanations").select("explanation_key,review_status"), "contextual explanations");
if (features.length < 10 || mappings.length < 12 || explanations.filter((item) => item.review_status === "reviewed").length < 7) throw new Error("Evidence governance seeds are incomplete.");

const forbiddenReference = await clinician.rpc("upsert_evidence_reference", { p_reference: { id: "forbidden", fullCitation: "Forbidden", publicationTitle: "Forbidden" } });
if (!forbiddenReference.error) throw new Error("Clinician unexpectedly administered the evidence library.");
await required(admin.rpc("upsert_evidence_mapping", { p_reference_id: "dundee-2015", p_feature_key: "structured-clinical-reviews", p_relationship_type: "supports_rationale", p_rationale: "Informs the continuing-care review loop.", p_status: "reviewed" }), "audited mapping update");

const suggestionSource = "https://example.invalid/threadline-phase52-synthetic-suggestion";
let suggestion = (await required(admin.from("evidence_suggestions").select("id,status").eq("doi_or_url", suggestionSource).limit(1), "suggestion lookup"))[0];
if (!suggestion) {
  const id = await required(clinician.rpc("suggest_evidence_reference", { p_doi_or_url: suggestionSource, p_title: "Synthetic literature suggestion", p_relevance: "Tests the governed suggestion workflow.", p_implications: "No product change without formal review." }), "submit suggestion");
  suggestion = { id, status: "suggested" };
}
if (suggestion.status !== "accepted_for_review") await required(admin.rpc("triage_evidence_suggestion", { p_suggestion_id: suggestion.id, p_status: "accepted_for_review", p_note: "Accepted for synthetic workflow verification only." }), "triage suggestion");

const evidenceSnapshot = clinicianReferences.slice(0, 4).map((item) => ({ id: item.id, fullCitation: item.full_citation, sourceVersion: item.source_version, reviewStatus: item.review_status, reviewedOn: item.reviewed_on, featureKeys: mappings.filter((mapping) => mapping.reference_id === item.id).map((mapping) => mapping.feature_key) }));
const [measurementRows, medicationRows, interventionRows, tolerabilityRows, physicalRows, goalRows, strengthRows, observationRows] = await Promise.all([
  required(clinician.from("measurement_results").select("*").eq("patient_id", patient.id).order("observed_on"), "report measurements"),
  required(clinician.from("medication_events").select("*").eq("patient_id", patient.id).order("occurred_on"), "report medications"),
  required(clinician.from("intervention_events").select("*").eq("patient_id", patient.id).order("occurred_on"), "report interventions"),
  required(clinician.from("tolerability_observations").select("*").eq("patient_id", patient.id).order("observed_on"), "report tolerability"),
  required(clinician.from("physical_health_measurements").select("*").eq("patient_id", patient.id).order("observed_on"), "report physical health"),
  required(clinician.from("personalised_goals").select("*").eq("patient_id", patient.id), "report goals"),
  required(clinician.from("strength_reflections").select("*").eq("patient_id", patient.id), "report strengths"),
  required(clinician.from("everyday_observations").select("*").eq("patient_id", patient.id), "report observations"),
]);
const camel = (row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), value]));
const measurementData = measurementRows.map((row) => ({ ...camel(row), raterName: `${row.informant.charAt(0).toUpperCase()}${row.informant.slice(1)} contributor` }));
const marker = "phase52-rich";
let report = (await required(clinician.from("review_reports").select("id,review_id,audience,status,content,reviewer_id,author_id,approved_by,evidence_snapshot").contains("content", { acceptanceMarker: marker }).eq("audience", "clinician").order("created_at", { ascending: false }).limit(1), "Phase 5.2 report lookup"))[0];
if (!report) {
  const reviewId = await required(clinician.rpc("start_clinical_review", { p_patient_id: patient.id, p_review_type: "ad_hoc", p_scheduled_on: "2026-11-26" }), "start Phase 5.2 review");
  for (const [key, content] of Object.entries({ findings: { findings: "Synthetic findings reviewed for professional reporting.", decisions: "Continue the synthetic demonstration plan.", familyDiscussion: "Progress and next steps were discussed." }, actions: { actions: "Collect the next parent and teacher contributions.", familyNextSteps: "Complete the next parent questionnaire.", nextReviewDate: "2027-02-24" } })) await required(clinician.rpc("save_review_section", { p_review_id: reviewId, p_section_key: key, p_status: "reviewed", p_content: content, p_source_references: [], p_status_reason: "" }), `save ${key}`);
  const reportData = { schema: "threadline.monitor.professional-report-data.v1", reviewDate: "2026-11-26", nextReviewDate: "2027-02-24", roles: {}, measurements: measurementData, medicationHistory: medicationRows.map(camel), interventionHistory: interventionRows.map(camel), tolerability: tolerabilityRows.map(camel), physicalHealth: physicalRows.map(camel), goals: goalRows.map(camel), strengths: strengthRows.map(camel), observations: observationRows.map(camel), missingInformation: ["Child contribution is not available."], evidenceSnapshot };
  const clinicianReport = { acceptanceMarker: marker, summary: "Synthetic Phase 5.2 professional report generated from governed longitudinal source data.", sections: { findings: { findings: "Parent and teacher measurements, physical health, treatment experience and everyday function were reviewed separately.", decisions: "Continue the synthetic demonstration plan and collect the next scheduled contributions." }, actions: { actions: "Collect the next parent and teacher contributions.", supportStrategies: "Continue the recorded first-step routine.", responsibilities: "Family records observations and the clinician reviews submitted measures." } }, factualSynthesis: ["Longitudinal measurements remain separated by informant and compatible version."], missingInformation: ["Child contribution is not available."], reportData, evidenceSnapshot, limitations: ["Synthetic demonstrator", "Not clinically approved", "Recorded changes do not establish treatment effect"], sourceReferences: [] };
  const familySummary = { acceptanceMarker: marker, whatWasDiscussed: "Progress, strengths, treatment experience and next steps were discussed.", familyNarrative: "Priya's strengths and agreed goals were reviewed using information approved for family sharing.", progress: ["A positive homework routine was discussed.", "Parent-reported observations were reviewed."], agreedGoals: ["Continue the agreed first-step routine."], treatmentDecisions: "Continue the synthetic demonstration plan.", actions: "Collect the next parent contribution.", familyNextSteps: "Complete the next parent questionnaire.", nextReviewDate: "2027-02-24", reportData: { ...reportData, measurements: measurementData.filter((item) => item.informant === "parent"), strengths: reportData.strengths.filter((item) => item.informant === "parent"), observations: reportData.observations.filter((item) => item.informant === "parent") }, evidenceSnapshot, limitations: ["Synthetic demonstrator", "Information is limited to the approved family-sharing boundary."], sourceReferences: [] };
  const generated = await required(clinician.rpc("generate_review_outputs", { p_review_id: reviewId, p_next_review_date: "2027-02-24", p_care_plan: { agreedActions: "Collect the next parent and teacher contributions.", nextReviewDate: "2027-02-24", sourceReferences: [] }, p_clinician_report: clinicianReport, p_family_summary: familySummary }), "generate Phase 5.2 reports");
  await required(clinician.rpc("update_draft_report_content", { p_report_id: generated.clinicianReportId, p_content: { ...clinicianReport, summary: "Clinician-edited synthetic Phase 5.2 professional report.", narrativeOrigin: "generated_then_clinician_edited" } }), "edit draft report");
  await required(clinician.rpc("approve_review_report_with_artifact", { p_report_id: generated.clinicianReportId, p_next_review_date: "2027-02-24", p_pdf_base64: verificationPdfBase64, p_renderer_version: "phase75f-v1" }), "approve clinical report");
  await required(clinician.rpc("approve_review_report_with_artifact", { p_report_id: generated.familyReportId, p_next_review_date: "2027-02-24", p_pdf_base64: verificationPdfBase64, p_renderer_version: "phase75f-v1" }), "approve family report");
  report = await required(clinician.from("review_reports").select("id,review_id,audience,status,content,reviewer_id,author_id,approved_by,evidence_snapshot").eq("id", generated.clinicianReportId).single(), "persisted Phase 5.2 report");
}
if (report.status !== "approved" || !report.reviewer_id || !report.author_id || !report.approved_by || report.evidence_snapshot.length < 4) throw new Error("Report roles or immutable evidence snapshot are incomplete.");
const immutableAttempt = await clinician.from("review_reports").update({ title: "Forbidden" }).eq("id", report.id);
if (!immutableAttempt.error) throw new Error("Approved report unexpectedly accepted an update.");
const governedFamilyReport = await required(clinician.from("review_reports").select("audience,status,sharing_status").eq("review_id", report.review_id).eq("audience", "family").single(), "governed family report");
const familyReports = await required(family.from("review_reports").select("audience,status,content,sharing_status").eq("review_id", report.review_id), "family report boundary");
const expectedFamilyRows = governedFamilyReport.status === "approved" && governedFamilyReport.sharing_status === "shared" ? 1 : 0;
if (familyReports.length !== expectedFamilyRows || familyReports.some((item) => item.audience !== "family" || item.status !== "approved" || item.sharing_status !== "shared")) throw new Error("Family report boundary failed.");
const adminReports = await required(admin.from("review_reports").select("id"), "administrator patient isolation");
const anonymousEvidence = await anon.from("evidence_references").select("id");
if (adminReports.length || !anonymousEvidence.error) throw new Error("Evidence or patient isolation failed.");
const audits = await required(admin.from("audit_events").select("action").in("action", ["evidence_mapping_upserted", "evidence_reference_suggested", "evidence_suggestion_triaged"]), "evidence audit");
for (const action of ["evidence_mapping_upserted", "evidence_reference_suggested", "evidence_suggestion_triaged"]) if (!audits.some((item) => item.action === action)) throw new Error(`Missing audit action ${action}`);
const patientAudits = await required(clinician.from("audit_events").select("action").eq("patient_id", patient.id).in("action", ["draft_review_report_edited", "review_report_approved"]), "report audit");
for (const action of ["draft_review_report_edited", "review_report_approved"]) if (!patientAudits.some((item) => item.action === action)) throw new Error(`Missing report audit action ${action}`);

console.log(JSON.stringify({ patient: { name: patient.given_name, synthetic: true }, evidence: { references: clinicianReferences.length, features: features.length, mappings: mappings.length, explanations: explanations.length, suggestionGovernance: true }, reporting: { rolesDistinct: true, evidenceSnapshot: report.evidence_snapshot.length, editableDraftAudited: true, approvedImmutable: true, familyBoundary: true }, security: { clinicianAdministrationRejected: true, administratorPatientRows: adminReports.length, anonymousEvidenceReadRejected: Boolean(anonymousEvidence.error) }, audit: { requiredActionsPresent: true } }, null, 2));
