import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createClient } from "@supabase/supabase-js";

const projectUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const credentialPath = process.env.MONITOR_EVALUATION_CREDENTIAL_PATH;
const secretPath = process.env.MONITOR_TEACHER_INVITATION_PATH;
const familyEmail = process.env.MONITOR_TEACHER_FAMILY_EMAIL ?? "meera.review.monitor@threadline.com.au";
if (!projectUrl || !anonKey || !credentialPath || !secretPath) throw new Error("Teacher acceptance fixture configuration is incomplete.");

const credentials = JSON.parse(await readFile(credentialPath, "utf8"));
const clinician = credentials.accounts.find((item) => item.email === "dr.lin.review.monitor@threadline.com.au");
if (!clinician?.password) throw new Error("Approved synthetic clinician credential is unavailable.");
const family = credentials.accounts.find((item) => item.email === familyEmail);
if (!family?.password) throw new Error("Approved synthetic family credential is unavailable.");
const db = createClient(projectUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const auth = await db.auth.signInWithPassword({ email: clinician.email, password: clinician.password });
if (auth.error) throw auth.error;
const familyDb = createClient(projectUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const familyAuth = await familyDb.auth.signInWithPassword({ email: family.email, password: family.password });
if (familyAuth.error || !familyAuth.data.user) throw familyAuth.error ?? new Error("Dedicated synthetic family authentication failed.");

const required = async (promise, label) => {
  const result = await promise;
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return result.data;
};

const patientName = `Teacher Journey QA ${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}Z`;
const existingPatients = await required(db.from("patients").select("id").eq("given_name", patientName).order("created_at", { ascending: true }).limit(1), "find dedicated teacher QA patient");
const patientId = existingPatients[0]?.id ?? await required(db.rpc("create_synthetic_patient", { p_given_name: patientName, p_age: 10 }), "create dedicated teacher QA patient");
const policyDocuments = await required(familyDb.from("policy_documents").select("id,audience").eq("required_for_access", true).in("status", ["demonstration_draft", "approved"]), "load current family policies");
for (const policy of policyDocuments.filter((item) => item.audience.includes("all") || item.audience.includes("family"))) {
  await required(familyDb.rpc("accept_policy_version", { p_policy_document_id: policy.id, p_context: { purpose: "teacher-acceptance-qa", syntheticOnly: true } }), "accept current family policy");
}
const familyVisibility = await required(familyDb.from("patients").select("id").eq("id", patientId), "check dedicated family scope");
if (!familyVisibility.length) {
  const invitationId = await required(db.rpc("create_patient_invitation", {
    p_patient_id: patientId,
    p_email: family.email,
    p_display_name: family.displayName ?? "Synthetic Family Reviewer",
    p_relationship_role: "guardian",
    p_expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  }), "create dedicated family authority invitation");
  const priorCareConsent = await required(familyDb.from("consent_events").select("id").eq("patient_id", patientId).eq("subject_user_id", familyAuth.data.user.id).eq("purpose", "care_team_access").order("occurred_at", { ascending: false }).limit(1), "find prior dedicated family consent");
  await required(familyDb.rpc("record_consent_event", {
    p_patient_id: patientId,
    p_subject_user_id: familyAuth.data.user.id,
    p_purpose: "care_team_access",
    p_decision: "granted",
    p_authority_basis: "Dedicated synthetic teacher acceptance patient invitation",
    p_scope: { syntheticOnly: true, purpose: "teacher_acceptance" },
    p_policy_document_id: null,
    p_related_invitation_id: invitationId,
    p_supersedes_id: priorCareConsent[0]?.id ?? null,
  }), "record dedicated family care authority");
  await required(familyDb.rpc("accept_patient_invitation", { p_invitation_id: invitationId }), "accept dedicated family authority invitation");
}
const priorSharing = await required(familyDb.from("consent_events").select("id,decision").eq("patient_id", patientId).eq("subject_user_id", familyAuth.data.user.id).eq("purpose", "questionnaire_sharing").order("occurred_at", { ascending: false }).limit(1), "find prior questionnaire sharing decision");
if (priorSharing[0]?.decision !== "granted") await required(familyDb.rpc("record_consent_event", {
  p_patient_id: patientId,
  p_subject_user_id: familyAuth.data.user.id,
  p_purpose: "questionnaire_sharing",
  p_decision: "granted",
  p_authority_basis: "Dedicated synthetic family authorisation for teacher acceptance testing",
  p_scope: { teacher: true, syntheticOnly: true, purpose: "teacher_acceptance" },
  p_policy_document_id: null,
  p_related_invitation_id: null,
  p_supersedes_id: priorSharing[0]?.id ?? null,
}), "record dedicated teacher questionnaire sharing authorisation");
const definitions = await required(db.from("instrument_definitions").select("id,instrument_key,instrument_version,status,is_active").eq("instrument_key", "swan").eq("is_active", true).order("created_at", { ascending: false }).limit(1), "find active SWAN definition");
if (definitions.length !== 1) throw new Error("One active SWAN definition is required.");
const dueDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
const existingRequests = await required(db.from("measurement_requests").select("id").eq("patient_id", patientId).eq("instrument_definition_id", definitions[0].id).eq("respondent", "teacher").in("status", ["requested", "issued", "pending", "in_progress", "overdue"]).order("created_at", { ascending: true }).limit(1), "find dedicated teacher request");
const requestId = existingRequests[0]?.id ?? await required(db.rpc("issue_measurement_request", {
  p_patient_id: patientId,
  p_instrument_definition_id: definitions[0].id,
  p_informant: "teacher",
  p_due_date: dueDate,
  p_request_kind: "ad_hoc",
  p_plan_version_id: null,
  p_issue: true,
}), "issue dedicated teacher request");
const token = await required(db.rpc("create_collection_invitation", {
  p_request_id: requestId,
  p_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  p_informant_email: "teacher.acceptance@example.test",
  p_informant_label: "Synthetic Teacher Acceptance",
}), "create dedicated teacher invitation");

await mkdir(dirname(secretPath), { recursive: true });
await writeFile(secretPath, `${JSON.stringify({
  schema: "threadline.monitor.teacher-acceptance-secret.v1",
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  syntheticOnly: true,
  patientId,
  requestId,
  invitationToken: token,
}, null, 2)}\n`, { mode: 0o600 });

const evidence = {
  schema: "threadline.monitor.teacher-acceptance-fixture.v1",
  generatedAt: new Date().toISOString(),
  syntheticOnly: true,
  patientRef: createHash("sha256").update(patientId).digest("hex").slice(0, 16),
  requestRef: createHash("sha256").update(requestId).digest("hex").slice(0, 16),
  informant: "teacher",
  instrument: { key: definitions[0].instrument_key, version: definitions[0].instrument_version },
  dueDate,
  curatedRecordsChanged: false,
};
await mkdir(new URL("../output/expert-presentation/", import.meta.url), { recursive: true });
await writeFile(new URL("../output/expert-presentation/teacher-fixture.json", import.meta.url), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(JSON.stringify(evidence, null, 2));
