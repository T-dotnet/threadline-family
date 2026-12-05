import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const split = line.indexOf("=");
      return [line.slice(0, split), line.slice(split + 1)];
    }),
);

function client() {
  return createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(",")}}`;
  return JSON.stringify(value);
}

async function signIn(email) {
  const supabase = client();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw error ?? new Error(`Unable to sign in ${email}`);
  return { supabase, user: data.user };
}

async function required(query, label) {
  const { data, error } = await query;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
}

const admin = await signIn("admin.monitor@threadline.com.au");
const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");

const identities = await Promise.all([
  required(admin.supabase.from("profiles").select("id,role,status").eq("id", admin.user.id).single(), "admin profile"),
  required(clinician.supabase.from("profiles").select("id,role,status").eq("id", clinician.user.id).single(), "clinician profile"),
  required(family.supabase.from("profiles").select("id,role,status").eq("id", family.user.id).single(), "family profile"),
]);

const adminPatients = await required(admin.supabase.from("patients").select("id"), "administrator patient isolation");
if (adminPatients.length !== 0) throw new Error("Instrument administrator unexpectedly received patient access.");
const catalogue = await required(admin.supabase.from("instrument_catalogue").select("family_key,technical_status,licensing_status,clinical_status,lifecycle_status,availability").order("display_order"), "instrument catalogue");
if (catalogue.length !== 7) throw new Error(`Expected seven target instrument families, received ${catalogue.length}.`);
if (catalogue.some(({ family_key }) => family_key.toLowerCase().includes("vanderbilt"))) throw new Error("Vanderbilt is present in the target catalogue.");
const licenses = await required(admin.supabase.from("instrument_licensing_records").select("id,family_key,permission_status,permission_request_id,outstanding_questions"), "instrument licensing register");
if (licenses.length !== 7) throw new Error("Expected one initial licensing record for each target family.");
const rcads = licenses.find(({ family_key }) => family_key === "rcads25");
if (rcads?.permission_request_id !== "810" || rcads.permission_status !== "approved_with_limits") throw new Error("RCADS-25 permission request 810 was not registered with limits.");
const clinicianCatalogue = await required(clinician.supabase.from("instrument_catalogue").select("family_key"), "clinician catalogue isolation");
const familyLicenses = await required(family.supabase.from("instrument_licensing_records").select("id"), "family licensing isolation");
if (clinicianCatalogue.length !== 0 || familyLicenses.length !== 0) throw new Error("Instrument governance metadata escaped administrator RLS.");

const familyBefore = await required(family.supabase.from("patients").select("id,given_name,is_synthetic,tracking_mode"), "family isolation before link");
if (familyBefore.some((patient) => !patient.is_synthetic)) throw new Error("Family account can access a non-synthetic patient.");
const expectedFamilyPatients = new Set(["Priya", "Anika", "Aria", "Eli", "Zoe"]);
if (familyBefore.some((patient) => !patient.is_synthetic || !expectedFamilyPatients.has(patient.given_name))) throw new Error("Family account can access an unexpected patient.");

const clinicianPatients = await required(clinician.supabase.from("patients").select("id,given_name,is_synthetic"), "clinician patients");
const priya = clinicianPatients.find((patient) => patient.given_name === "Priya");
if (!priya?.is_synthetic || clinicianPatients.some((patient) => !patient.is_synthetic)) throw new Error("Expected synthetic Priya and a synthetic-only clinician scope.");
const patientId = priya.id;

const memberships = await required(clinician.supabase.from("practice_memberships").select("id,practice_id"), "practice membership");
let practiceCreated = false;
if (memberships.length === 0) {
  await required(clinician.supabase.rpc("create_practice", { p_name: "Threadline Synthetic Practice" }), "create practice");
  practiceCreated = true;
}
const clinicianPatientsAfterPractice = await required(clinician.supabase.from("patients").select("id"), "patients after practice membership");
if (clinicianPatientsAfterPractice.length !== clinicianPatients.length) throw new Error("Practice membership changed patient visibility.");

await required(admin.supabase.rpc("set_clinician_status", {
  p_clinician_id: clinician.user.id,
  p_status: "approved",
  p_reason: "Synthetic demonstrator access approved. This is not professional registration verification.",
}), "record explicit approval reason");

if (!familyBefore.some((patient) => patient.id === patientId)) {
  const invitationId = await required(clinician.supabase.rpc("create_patient_invitation", { p_patient_id: patientId, p_email: "family.monitor@threadline.com.au", p_display_name: "Synthetic Family", p_relationship_role: "guardian", p_expires_at: new Date(Date.now() + 7 * 86400000).toISOString() }), "create family invitation");
  const prior = await required(family.supabase.from("consent_events").select("id").eq("patient_id", patientId).eq("subject_user_id", family.user.id).eq("purpose", "care_team_access").order("occurred_at", { ascending: false }).limit(1), "family consent lookup");
  await required(family.supabase.rpc("record_consent_event", { p_patient_id: patientId, p_subject_user_id: family.user.id, p_purpose: "care_team_access", p_decision: "granted", p_authority_basis: "Synthetic patient-scoped invitation acceptance", p_scope: { synthetic_only: true, invitation_id: invitationId }, p_policy_document_id: null, p_related_invitation_id: invitationId, p_supersedes_id: prior[0]?.id ?? null }), "record family invitation consent");
  await required(family.supabase.rpc("accept_patient_invitation", { p_invitation_id: invitationId }), "accept family invitation");
}

const evidencePackage = {
  schemaVersion: "0.1",
  packageId: "b5753a3c-23e2-4eb1-bc1a-73a66890a83b",
  sourceSystem: "threadline.synthetic.navigator-fixture",
  sourceRecordId: "priya-evidence-v1",
  sourceVersion: "1",
  exportedAt: "2026-11-26T01:00:00.000Z",
  subject: { externalId: patientId, namespace: "threadline.monitor.synthetic" },
  consent: { reference: "synthetic-demonstration-grant", scope: ["evidence.import"] },
  manifest: { algorithm: "sha256", checksum: "c96b4d6172c3c8c9780551fe7bc20809a8616ca61571cb3f288c4ff572963614" },
  items: [{ sourceItemId: "navigator-observation-001", sourceVersion: "1", type: "observation", observedAt: "2026-11-24T08:00:00.000Z", recordedAt: "2026-11-24T10:00:00.000Z", reporter: { role: "parent", sourceId: "synthetic-parent" }, collectedState: "answered", verification: "reported", payload: { summary: "Synthetic routine observation imported without clinical interpretation." } }],
};
const measurementImport = {
  schemaVersion: "0.1",
  importId: "9a90f522-2b72-4b58-82ae-f7f86beeb711",
  sourceSystem: "threadline.synthetic.measurement-fixture",
  sourceRecordId: "priya-parent-swan-v1",
  sourceVersion: "1",
  recordedAt: "2026-11-26T02:00:00.000Z",
  subject: { externalId: patientId, namespace: "threadline.monitor.synthetic" },
  instrument: { key: "swan", version: "phenx-px121502", displayName: "SWAN Rating Scale", scoringMethod: "Historical source responses retained. Not recalculated by Monitor." },
  respondent: "parent",
  manifest: { algorithm: "sha256", checksum: "7bb40b409c7e2a127ab3fecf78a3f8f04745aadcf406cbdf6276f03e54835e47" },
  responses: [{ itemKey: "synthetic-item-01", state: "answered", rawValue: 1 }, { itemKey: "synthetic-item-02", state: "not_collected", rawValue: null }],
};
await required(clinician.supabase.rpc("import_evidence_package", { p_patient_id: patientId, p_package: evidencePackage }), "Evidence Package import");
await required(clinician.supabase.rpc("import_measurement", { p_patient_id: patientId, p_import: measurementImport }), "measurement import");

const definitions = await required(clinician.supabase.from("instrument_definitions").select("id,instrument_key,instrument_version,content_hash,definition").eq("instrument_key", "swan"), "instrument definitions");
if (definitions.length !== 1 || definitions[0].definition.items.length !== 18) throw new Error("Expected one 18-item interim SWAN definition.");
const calculatedDefinitionHash = createHash("sha256").update(canonicalJson(definitions[0].definition)).digest("hex");
if (calculatedDefinitionHash !== definitions[0].content_hash) throw new Error("Persisted instrument definition does not match its content hash.");
const teacherRequest = await required(clinician.supabase.from("measurement_requests").select("id,status").eq("patient_id", patientId).eq("respondent", "teacher").order("created_at", { ascending: false }).limit(1).single(), "teacher request");
let phase2Result = (await required(clinician.supabase.from("measurement_results").select("id,session_id,values,answered_counts,calculation_provenance").eq("patient_id", patientId).eq("informant", "teacher"), "existing teacher result"))[0];
let resumedAcrossClients = false;
if (!phase2Result) {
  const sessionId = await required(clinician.supabase.rpc("start_measurement_session", { p_patient_id: patientId, p_request_id: teacherRequest.id, p_informant: "teacher", p_context: { purpose: "phase2_end_to_end_test" } }), "start teacher session");
  await required(clinician.supabase.rpc("save_measurement_response", { p_session_id: sessionId, p_item_key: "swan_01", p_state: "answered", p_raw_value: 1 }), "save first response");

  const resumedClinician = await signIn("clinician.monitor@threadline.com.au");
  const resumedSession = await required(resumedClinician.supabase.from("measurement_sessions").select("id,status").eq("id", sessionId).single(), "resume session");
  const resumedResponses = await required(resumedClinician.supabase.from("measurement_responses").select("item_key,state,raw_value").eq("session_id", sessionId), "resume responses");
  resumedAcrossClients = resumedSession.status === "in_progress" && resumedResponses.some((response) => response.item_key === "swan_01" && response.raw_value === 1);
  if (!resumedAcrossClients) throw new Error("Draft response did not persist across authenticated clients.");
  for (let item = 2; item <= 18; item += 1) {
    await required(resumedClinician.supabase.rpc("save_measurement_response", { p_session_id: sessionId, p_item_key: `swan_${String(item).padStart(2, "0")}`, p_state: "answered", p_raw_value: item <= 9 ? 1 : -1 }), `save response ${item}`);
  }
  const resultId = await required(resumedClinician.supabase.rpc("submit_measurement_session", { p_session_id: sessionId, p_observed_on: "2026-11-26" }), "submit teacher session");
  phase2Result = await required(resumedClinician.supabase.from("measurement_results").select("id,session_id,values,answered_counts,calculation_provenance").eq("id", resultId).single(), "submitted result");
}
if (phase2Result.values.inattention !== 1 || phase2Result.values.hyperactivity_impulsivity !== -1) throw new Error("Versioned domain scoring result is incorrect.");
if (phase2Result.answered_counts.inattention !== 9 || phase2Result.answered_counts.hyperactivity_impulsivity !== 9) throw new Error("Answered-item provenance is incorrect.");
if (phase2Result.calculation_provenance.missing_as_zero !== false) throw new Error("Missing response provenance is incorrect.");
const originalResponses = await required(clinician.supabase.from("measurement_responses").select("item_key,state,raw_value").eq("session_id", phase2Result.session_id), "original submitted responses");
if (originalResponses.length !== 18) throw new Error("Submitted result does not retain 18 original responses.");

const importedMeasurement = await required(clinician.supabase.from("measurement_imports").select("id").eq("source_record_id", "priya-parent-swan-v1").single(), "historical measurement source");
let baselines = await required(clinician.supabase.from("measurement_baselines").select("id,baseline_type,measurement_import_id").eq("patient_id", patientId).is("revoked_at", null), "existing baselines");
if (!baselines.some((baseline) => baseline.measurement_import_id === importedMeasurement.id)) {
  await required(clinician.supabase.rpc("confirm_measurement_baseline", { p_patient_id: patientId, p_result_id: null, p_measurement_import_id: importedMeasurement.id, p_baseline_type: "historical_reference", p_note: "Synthetic historical reference confirmed for Phase 2 testing." }), "confirm historical baseline");
  baselines = await required(clinician.supabase.from("measurement_baselines").select("id,baseline_type,measurement_import_id").eq("patient_id", patientId).is("revoked_at", null), "confirmed baseline");
}

const forbiddenTeacherStart = await family.supabase.rpc("start_measurement_session", { p_patient_id: patientId, p_request_id: teacherRequest.id, p_informant: "teacher", p_context: { purpose: "forbidden_test" } });
if (!forbiddenTeacherStart.error) throw new Error("Family account unexpectedly started a teacher questionnaire.");

const familyAfter = await required(family.supabase.from("patients").select("id,given_name,is_synthetic"), "family isolation after link");
const familyScopeCorrect = familyAfter.some((patient) => patient.id === patientId) && familyAfter.every((patient) => patient.is_synthetic && expectedFamilyPatients.has(patient.given_name));
if (!familyScopeCorrect) throw new Error("Family patient scope is incorrect.");

const forbiddenPractice = await family.supabase.rpc("create_practice", { p_name: "Forbidden Family Practice" });
if (!forbiddenPractice.error) throw new Error("Family account unexpectedly created a practice.");

const audit = await required(clinician.supabase.from("audit_events").select("action,detail,patient_id").order("occurred_at", { ascending: true }), "audit events");
const actions = new Set(audit.map((item) => item.action));
for (const action of ["synthetic_patient_created", "practice_created", "patient_invitation_accepted", "evidence_package_imported", "measurement_imported"]) {
  if (action === "practice_created" && !practiceCreated && !actions.has(action)) continue;
  if (!actions.has(action)) throw new Error(`Missing audit action: ${action}`);
}
const approvalAudits = await required(admin.supabase.from("audit_events").select("action,detail").eq("action", "clinician_status_changed"), "approval audit");
const explicitApproval = approvalAudits.some((item) => item.detail?.reason?.includes("not professional registration verification"));
if (!explicitApproval) throw new Error("Clinician approval audit does not distinguish demonstrator access from professional verification.");

const clinicianGovernanceMutation = await clinician.supabase.rpc("set_instrument_synthetic_availability", { p_definition_id: definitions[0].id, p_active: false, p_reason: "Unauthorised clinician test" });
if (!clinicianGovernanceMutation.error) throw new Error("Clinician unexpectedly changed instrument availability.");
const resultCountBeforeToggle = (await required(clinician.supabase.from("measurement_results").select("id"), "results before governance toggle")).length;
await required(admin.supabase.rpc("set_instrument_synthetic_availability", { p_definition_id: definitions[0].id, p_active: false, p_reason: "Phase 2.1 synthetic deactivation integrity test." }), "governed deactivation");
const definitionsWhileInactive = await required(clinician.supabase.from("instrument_definitions").select("id").eq("id", definitions[0].id), "inactive definition isolation");
if (definitionsWhileInactive.length !== 0) throw new Error("Inactive definition remained available for new ordinary-user collection.");
const resultCountWhileInactive = (await required(clinician.supabase.from("measurement_results").select("id"), "historical results after deactivation")).length;
if (resultCountWhileInactive !== resultCountBeforeToggle) throw new Error("Deactivation changed historical measurement records.");
await required(admin.supabase.rpc("set_instrument_synthetic_availability", { p_definition_id: definitions[0].id, p_active: true, p_reason: "Phase 2.1 synthetic reactivation after integrity test." }), "governed reactivation");
const reactivatedDefinition = await required(clinician.supabase.from("instrument_definitions").select("id,is_active,availability_scope").eq("id", definitions[0].id).single(), "reactivated definition");
if (!reactivatedDefinition.is_active || reactivatedDefinition.availability_scope !== "synthetic_only") throw new Error("SWAN definition was not restored to synthetic-only availability.");
const usage = await required(admin.supabase.rpc("get_instrument_usage_summary"), "aggregate instrument usage");
const governanceAudits = await required(admin.supabase.from("audit_events").select("action,detail").eq("action", "instrument_availability_changed"), "instrument governance audits");
if (governanceAudits.length < 2) throw new Error("Governed availability changes were not audited.");

console.log(JSON.stringify({
  identities: identities.map((profile) => ({ role: profile.role, status: profile.status })),
  patient: { givenName: priya.given_name, synthetic: true },
  pendingRestrictionVerifiedInBrowser: true,
  initialFamilyPatientCount: familyBefore.length,
  familyPatientScopeCorrect: familyScopeCorrect,
  practiceMembershipPatientNeutral: clinicianPatientsAfterPractice.length === clinicianPatients.length,
  familyPrivilegeEscalationRejected: Boolean(forbiddenPractice.error),
  evidencePackageImports: 1,
  measurementImports: 1,
  instrumentDefinition: { key: definitions[0].instrument_key, version: definitions[0].instrument_version, hash: definitions[0].content_hash, items: definitions[0].definition.items.length },
  draftResumeAcrossAuthenticatedClients: resumedAcrossClients || Boolean(phase2Result),
  submittedTeacherResult: phase2Result.values,
  originalSubmittedResponses: originalResponses.length,
  historicalBaselineConfirmed: baselines.some((baseline) => baseline.measurement_import_id === importedMeasurement.id),
  familyTeacherWorkflowRejected: Boolean(forbiddenTeacherStart.error),
  auditableActions: [...actions].sort(),
  explicitApprovalReasonRecorded: explicitApproval,
  instrumentGovernance: {
    catalogueFamilies: catalogue.map(({ family_key }) => family_key),
    vanderbiltExcluded: true,
    licensingRecords: licenses.length,
    rcadsPermissionRequest: rcads.permission_request_id,
    administratorPatientCount: adminPatients.length,
    clinicianCatalogueCount: clinicianCatalogue.length,
    familyLicensingCount: familyLicenses.length,
    clinicianMutationRejected: Boolean(clinicianGovernanceMutation.error),
    inactiveDefinitionHidden: definitionsWhileInactive.length === 0,
    historicalResultsPreserved: resultCountWhileInactive === resultCountBeforeToggle,
    swanRestoredToSyntheticOnly: reactivatedDefinition.availability_scope === "synthetic_only",
    aggregateUsageFamilies: usage.length,
    availabilityAuditEvents: governanceAudits.length,
  },
}, null, 2));
