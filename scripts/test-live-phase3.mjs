import { readFileSync } from "node:fs";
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

async function completeAuthenticatedMeasurement(supabase, patientId, requestId, informant, values) {
  const sessionId = await required(supabase.rpc("start_measurement_session", {
    p_patient_id: patientId,
    p_request_id: requestId,
    p_informant: informant,
    p_context: { purpose: "phase3_acceptance_test", synthetic: true },
  }), `start ${informant} measurement`);
  await required(supabase.rpc("save_measurement_response", {
    p_session_id: sessionId,
    p_item_key: "swan_01",
    p_state: "answered",
    p_raw_value: values[0],
  }), `save first ${informant} response`);

  const resumedClient = await signIn("family.monitor@threadline.com.au");
  const resumed = await required(resumedClient.supabase.from("measurement_responses")
    .select("item_key,state,raw_value")
    .eq("session_id", sessionId), `resume ${informant} measurement`);
  if (!resumed.some((response) => response.item_key === "swan_01" && response.raw_value === values[0])) {
    throw new Error(`${informant} response did not persist across authenticated sessions.`);
  }

  for (let item = 2; item <= 18; item += 1) {
    await required(resumedClient.supabase.rpc("save_measurement_response", {
      p_session_id: sessionId,
      p_item_key: `swan_${String(item).padStart(2, "0")}`,
      p_state: "answered",
      p_raw_value: values[item - 1],
    }), `save ${informant} response ${item}`);
  }
  const resultId = await required(resumedClient.supabase.rpc("submit_measurement_session", {
    p_session_id: sessionId,
    p_observed_on: new Date().toISOString().slice(0, 10),
  }), `submit ${informant} measurement`);
  return { sessionId, resultId, resumed: true };
}

const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");
const admin = await signIn("admin.monitor@threadline.com.au");
const anon = client();

const patients = await required(clinician.supabase.from("patients").select("id,given_name,is_synthetic"), "clinician patient scope");
const priya = patients.find((patient) => patient.given_name === "Priya");
if (!priya?.is_synthetic || patients.some((patient) => !patient.is_synthetic)) {
  throw new Error("Phase 3 acceptance test requires synthetic Priya and a synthetic-only clinician scope.");
}
const patientId = priya.id;
const definition = await required(clinician.supabase.from("instrument_definitions")
  .select("id,instrument_key,instrument_version,definition")
  .eq("instrument_key", "swan")
  .eq("is_active", true)
  .single(), "active SWAN definition");

let plans = await required(clinician.supabase.from("measurement_plans")
  .select("id,status,current_version")
  .eq("patient_id", patientId)
  .eq("status", "active"), "active measurement plans");
if (plans.length === 0) {
  const planId = await required(clinician.supabase.rpc("create_measurement_plan", {
    p_patient_id: patientId,
    p_name: "Priya provisional monitoring plan",
    p_profile_key: "paediatric_adhd_demo",
    p_items: null,
    p_effective_from: new Date().toISOString().slice(0, 10),
    p_reason: "Synthetic Phase 3 acceptance test. Schedule remains provisional pending clinical review.",
  }), "create Priya measurement plan");
  plans = [{ id: planId, status: "active", current_version: 1 }];
}
if (plans.length !== 1) throw new Error("Expected exactly one active measurement plan for Priya.");
const plan = plans[0];

let version = await required(clinician.supabase.from("measurement_plan_versions")
  .select("id,version,status,profile_key")
  .eq("plan_id", plan.id)
  .eq("version", plan.current_version)
  .single(), "current measurement plan version");
const originalVersion = version.version;
await required(clinician.supabase.rpc("revise_measurement_plan_item", {
  p_plan_id: plan.id,
  p_instrument_definition_id: definition.id,
  p_informant: "parent",
  p_cadence: "monthly",
  p_interval_days: 30,
  p_due_offset_days: 7,
  p_reason: "Confirm monthly synthetic parent cadence for Phase 3 verification.",
}), "version measurement plan");
version = await required(clinician.supabase.from("measurement_plan_versions")
  .select("id,version,status,profile_key")
  .eq("plan_id", plan.id)
  .order("version", { ascending: false })
  .limit(1)
  .single(), "revised measurement plan version");
if (version.version <= originalVersion) throw new Error("Measurement plan revision was not versioned.");

const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const openStatuses = ["draft", "issued", "pending", "in_progress", "overdue"];
const existingParentRequests = await required(clinician.supabase.from("measurement_requests")
  .select("id")
  .eq("patient_id", patientId)
  .eq("instrument_definition_id", definition.id)
  .eq("respondent", "parent")
  .in("status", openStatuses), "existing parent request");
const parentRequestId = existingParentRequests[0]?.id ?? await required(clinician.supabase.rpc("issue_measurement_request", {
  p_patient_id: patientId,
  p_instrument_definition_id: definition.id,
  p_informant: "parent",
  p_due_date: dueDate,
  p_request_kind: "plan",
  p_plan_version_id: version.id,
  p_issue: true,
}), "issue parent request");
const duplicateParent = await clinician.supabase.rpc("issue_measurement_request", {
  p_patient_id: patientId,
  p_instrument_definition_id: definition.id,
  p_informant: "parent",
  p_due_date: dueDate,
  p_request_kind: "plan",
  p_plan_version_id: version.id,
  p_issue: true,
});
if (!duplicateParent.error) throw new Error("Duplicate open parent request was not rejected.");

const parentValues = Array.from({ length: 18 }, (_, index) => index < 9 ? 0 : -1);
const parentCompletion = await completeAuthenticatedMeasurement(family.supabase, patientId, parentRequestId, "parent", parentValues);

const existingTeacherRequests = await required(clinician.supabase.from("measurement_requests")
  .select("id")
  .eq("patient_id", patientId)
  .eq("instrument_definition_id", definition.id)
  .eq("respondent", "teacher")
  .in("status", openStatuses), "existing teacher request");
const teacherRequestId = existingTeacherRequests[0]?.id ?? await required(clinician.supabase.rpc("issue_measurement_request", {
  p_patient_id: patientId,
  p_instrument_definition_id: definition.id,
  p_informant: "teacher",
  p_due_date: dueDate,
  p_request_kind: "plan",
  p_plan_version_id: version.id,
  p_issue: true,
}), "issue teacher request");
const expiry = new Date(Date.now() + 7 * 86400000).toISOString();
const teacherToken = await required(clinician.supabase.rpc("create_collection_invitation", {
  p_request_id: teacherRequestId,
  p_expires_at: expiry,
  p_informant_email: "teacher.one@example.test",
  p_informant_label: "Synthetic Teacher One",
}), "create teacher invitation");
if (!/^[a-f0-9]{64}$/.test(teacherToken)) throw new Error("Teacher invitation token is not 256-bit hexadecimal material.");

const randomTokenAttempt = await anon.rpc("get_collection_invitation", { p_token: "0".repeat(64) });
if (!randomTokenAttempt.error) throw new Error("Random invitation token unexpectedly resolved.");
const projection = await required(anon.rpc("get_collection_invitation", { p_token: teacherToken }), "teacher invitation projection");
if (projection.patientGivenName !== "Priya" || projection.recipientRole !== "teacher" || !projection.requestedBy) {
  throw new Error("Teacher invitation projection is incomplete.");
}
const teacherSessionId = await required(anon.rpc("start_invited_measurement_session", {
  p_token: teacherToken,
  p_assistance: { participationNoticeAcknowledged: true, patientScoped: true, synthetic: true },
}), "start invited teacher measurement");
await required(anon.rpc("save_invited_measurement_response", {
  p_token: teacherToken,
  p_item_key: "swan_01",
  p_state: "answered",
  p_raw_value: 1,
}), "save invited teacher response");

const resumedAnon = client();
const resumedProjection = await required(resumedAnon.rpc("get_collection_invitation", { p_token: teacherToken }), "resume teacher invitation");
if (resumedProjection.sessionId !== teacherSessionId || resumedProjection.responses?.[0]?.itemKey !== "swan_01") {
  throw new Error("Account-free teacher response did not resume across clients.");
}
for (let item = 2; item <= 18; item += 1) {
  await required(resumedAnon.rpc("save_invited_measurement_response", {
    p_token: teacherToken,
    p_item_key: `swan_${String(item).padStart(2, "0")}`,
    p_state: "answered",
    p_raw_value: item <= 9 ? 1 : 0,
  }), `save invited teacher response ${item}`);
}
const teacherResultId = await required(resumedAnon.rpc("submit_invited_measurement_session", {
  p_token: teacherToken,
  p_observed_on: new Date().toISOString().slice(0, 10),
}), "submit invited teacher measurement");
const replayAttempt = await anon.rpc("get_collection_invitation", { p_token: teacherToken });
if (!replayAttempt.error) throw new Error("Used invitation token was replayable.");

const familyTeacherStart = await family.supabase.rpc("start_measurement_session", {
  p_patient_id: patientId,
  p_request_id: teacherRequestId,
  p_informant: "teacher",
  p_context: { purpose: "negative_phase3_test" },
});
if (!familyTeacherStart.error) throw new Error("Family account unexpectedly entered the teacher pathway.");
const directInvitationRead = await clinician.supabase.from("collection_invitations").select("id,token_hash");
if (!directInvitationRead.error) throw new Error("Authenticated clinician unexpectedly received direct invitation token storage access.");
const anonSessionRead = await anon.from("measurement_sessions").select("id");
if (!anonSessionRead.error) throw new Error("Anonymous contributor unexpectedly read measurement sessions directly.");
const adminPatients = await required(admin.supabase.from("patients").select("id"), "administrator patient isolation");
if (adminPatients.length !== 0) throw new Error("Administrator unexpectedly received patient access.");

const revokedRequestId = await required(clinician.supabase.rpc("issue_measurement_request", {
  p_patient_id: patientId,
  p_instrument_definition_id: definition.id,
  p_informant: "teacher",
  p_due_date: dueDate,
  p_request_kind: "ad_hoc",
  p_plan_version_id: null,
  p_issue: true,
}), "issue revocation test request");
const revokedToken = await required(clinician.supabase.rpc("create_collection_invitation", {
  p_request_id: revokedRequestId,
  p_expires_at: expiry,
  p_informant_email: "teacher.one@example.test",
  p_informant_label: "Synthetic Teacher One",
}), "create revocation test invitation");
const revokedProjection = await required(anon.rpc("get_collection_invitation", { p_token: revokedToken }), "revocation test projection");
await required(clinician.supabase.rpc("revoke_collection_invitation", {
  p_invitation_id: revokedProjection.invitationId,
  p_reason: "Synthetic Phase 3 revocation verification.",
}), "revoke invitation");
const revokedAttempt = await anon.rpc("get_collection_invitation", { p_token: revokedToken });
if (!revokedAttempt.error) throw new Error("Revoked invitation token remained usable.");
await required(clinician.supabase.rpc("cancel_measurement_request", {
  p_request_id: revokedRequestId,
  p_reason: "Close synthetic revocation verification request.",
}), "cancel revocation test request");

const invalidExpiryRequestId = await required(clinician.supabase.rpc("issue_measurement_request", {
  p_patient_id: patientId,
  p_instrument_definition_id: definition.id,
  p_informant: "teacher",
  p_due_date: dueDate,
  p_request_kind: "review",
  p_plan_version_id: null,
  p_issue: true,
}), "issue expiry validation request");
const expiredInvitation = await clinician.supabase.rpc("create_collection_invitation", {
  p_request_id: invalidExpiryRequestId,
  p_expires_at: new Date(Date.now() - 60000).toISOString(),
  p_informant_email: "teacher.two@example.test",
  p_informant_label: "Synthetic Teacher Two",
});
if (!expiredInvitation.error) throw new Error("Past invitation expiry was accepted.");
await required(clinician.supabase.rpc("cancel_measurement_request", {
  p_request_id: invalidExpiryRequestId,
  p_reason: "Close synthetic expiry validation request.",
}), "cancel expiry validation request");

const reminderRequestId = await required(clinician.supabase.rpc("issue_measurement_request", {
  p_patient_id: patientId,
  p_instrument_definition_id: definition.id,
  p_informant: "parent",
  p_due_date: dueDate,
  p_request_kind: "ad_hoc",
  p_plan_version_id: null,
  p_issue: true,
}), "issue reminder validation request");
const reminderOne = await required(clinician.supabase.rpc("queue_synthetic_reminder", {
  p_request_id: reminderRequestId,
  p_reminder_kind: "upcoming",
  p_channel: "in_app",
}), "record synthetic reminder");
const reminderTwo = await required(clinician.supabase.rpc("queue_synthetic_reminder", {
  p_request_id: reminderRequestId,
  p_reminder_kind: "upcoming",
  p_channel: "in_app",
}), "deduplicate synthetic reminder");
if (reminderOne !== reminderTwo) throw new Error("Duplicate reminder delivery was not deduplicated.");
await required(family.supabase.rpc("set_reminder_preference", {
  p_patient_id: patientId,
  p_channel: "in_app",
  p_enabled: true,
  p_upcoming_days: 3,
  p_overdue_enabled: true,
}), "save family reminder preference");
await required(clinician.supabase.rpc("reschedule_measurement_request", {
  p_request_id: reminderRequestId,
  p_due_date: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
  p_reason: "Synthetic Phase 3 rescheduling verification.",
}), "reschedule measurement request");

const parentResult = await required(clinician.supabase.from("measurement_results")
  .select("id,session_id,informant,values,calculation_provenance")
  .eq("id", parentCompletion.resultId)
  .single(), "parent result attribution");
const teacherResult = await required(clinician.supabase.from("measurement_results")
  .select("id,session_id,informant,values,calculation_provenance")
  .eq("id", teacherResultId)
  .single(), "teacher result attribution");
if (parentResult.informant !== "parent" || teacherResult.informant !== "teacher" || parentResult.id === teacherResult.id) {
  throw new Error("Parent and teacher contributions were not kept distinct.");
}
const requestStates = await required(clinician.supabase.from("measurement_requests")
  .select("id,status,respondent,issued_at,due_date,completed_at,request_kind")
  .in("id", [parentRequestId, teacherRequestId, reminderRequestId]), "persistent request states");
if (!requestStates.some((request) => request.id === parentRequestId && request.status === "completed")
  || !requestStates.some((request) => request.id === teacherRequestId && request.status === "completed")) {
  throw new Error("Completed request states did not persist.");
}
const audits = await required(clinician.supabase.from("audit_events")
  .select("action,detail,actor_id,patient_id")
  .eq("patient_id", patientId), "Phase 3 audit events");
const auditActions = new Set(audits.map(({ action }) => action));
for (const action of ["measurement_plan_created", "measurement_plan_item_revised", "measurement_request_created", "collection_invitation_created", "invited_measurement_started", "invited_measurement_submitted", "collection_invitation_revoked", "measurement_request_cancelled", "synthetic_reminder_recorded", "reminder_preference_changed", "measurement_request_rescheduled"]) {
  if (!auditActions.has(action)) throw new Error(`Missing Phase 3 audit action: ${action}`);
}

console.log(JSON.stringify({
  patient: { name: "Priya", synthetic: true },
  plan: { id: plan.id, currentVersion: version.version, versioned: version.version > originalVersion, profile: version.profile_key },
  parent: { requestId: parentRequestId, resultId: parentCompletion.resultId, resumedAcrossClients: parentCompletion.resumed, informant: parentResult.informant },
  teacher: { requestId: teacherRequestId, resultId: teacherResultId, resumedAcrossClients: true, informant: teacherResult.informant, scopedProjection: true },
  security: {
    randomTokenRejected: Boolean(randomTokenAttempt.error),
    tokenReplayRejected: Boolean(replayAttempt.error),
    revokedTokenRejected: Boolean(revokedAttempt.error),
    pastExpiryRejected: Boolean(expiredInvitation.error),
    familyTeacherPathRejected: Boolean(familyTeacherStart.error),
    directTokenTableReadRejected: Boolean(directInvitationRead.error),
    anonymousSessionReadRejected: Boolean(anonSessionRead.error),
    administratorPatientCount: adminPatients.length,
  },
  operations: {
    duplicateRequestRejected: Boolean(duplicateParent.error),
    reminderDeduplicated: reminderOne === reminderTwo,
    requestStates: requestStates.map(({ id, status, respondent, request_kind }) => ({ id, status, respondent, requestKind: request_kind })),
    auditedActions: [...auditActions].filter((action) => action.includes("measurement") || action.includes("invitation") || action.includes("reminder")).sort(),
  },
}, null, 2));
