import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");

const env = Object.fromEntries(
  readFileSync(resolve(process.cwd(), ".env.local"), "utf8")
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

async function login(email) {
  const db = client();
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw error ?? new Error(`Sign-in failed: ${email}`);
  return { db, user: data.user };
}

async function required(promise, label) {
  const { data, error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
}

const clinician = await login("clinician.monitor@threadline.com.au");
const family = await login("family.monitor@threadline.com.au");
const admin = await login("admin.monitor@threadline.com.au");
const qa = await required(
  clinician.db.from("patients").select("id,given_name,is_synthetic,date_of_birth").eq("given_name", "QA Regression").single(),
  "QA Regression lookup",
);
if (!qa.is_synthetic || qa.given_name !== "QA Regression") throw new Error("Goal D2 live writes are restricted to QA Regression.");

const marker = "goal-d2-live-verification-v1";
let observation = await required(
  clinician.db.from("sleep_observations").select("id").eq("patient_id", qa.id).eq("context", marker).maybeSingle(),
  "existing sleep observation",
);
if (!observation) {
  const id = await required(
    clinician.db.rpc("record_sleep_observation", {
      p_patient_id: qa.id,
      p_observed_on: "2026-11-27",
      p_informant: "parent",
      p_response_state: "answered",
      p_sleep_latency_band: "15_to_30_minutes",
      p_bedtime: "20:30",
      p_wake_time: "06:45",
      p_context: marker,
      p_stage_key: "stable_monitoring",
      p_linked_medication_event_id: null,
      p_baseline_status: "not_baseline",
    }),
    "record QA sleep observation",
  );
  observation = { id };
}

let activation = await required(
  clinician.db.from("sleep_layer_activations").select("id").eq("patient_id", qa.id).eq("layer_key", "seven_night_diary").eq("rationale", marker).maybeSingle(),
  "existing sleep diary activation",
);
if (!activation) {
  const id = await required(
    clinician.db.rpc("activate_sleep_layer", {
      p_patient_id: qa.id,
      p_layer_key: "seven_night_diary",
      p_activated_on: "2026-11-27",
      p_due_on: "2026-12-03",
      p_rationale: marker,
    }),
    "activate QA sleep diary",
  );
  activation = { id };
}

let diary = await required(
  clinician.db.from("sleep_diary_entries").select("id").eq("activation_id", activation.id).eq("diary_date", "2026-11-27").maybeSingle(),
  "existing sleep diary entry",
);
if (!diary) {
  const id = await required(
    clinician.db.rpc("record_sleep_diary_entry", {
      p_activation_id: activation.id,
      p_diary_date: "2026-11-27",
      p_response_state: "answered",
      p_bedtime: "20:30",
      p_sleep_onset_time: "20:50",
      p_wake_time: "06:45",
      p_night_wakings: 1,
      p_daytime_impact: marker,
      p_informant: "parent",
    }),
    "record QA sleep diary entry",
  );
  diary = { id };
}

const age = (Date.parse("2026-11-27") - Date.parse(qa.date_of_birth)) / (365.2425 * 24 * 60 * 60 * 1000);
let childProfile = null;
let childContribution = null;
if (age >= 0 && age < 18) {
  const profileId = await required(
    clinician.db.rpc("configure_child_participation", {
      p_patient_id: qa.id,
      p_status: "enabled",
      p_participation_mode: "clinician_facilitated",
      p_guardian_authority: "confirmed",
      p_assent_status: "agreed",
      p_confidentiality_scope: "shared_with_care_team",
    }),
    "configure QA child participation",
  );
  childProfile = { id: profileId };
  childContribution = await required(
    clinician.db.from("child_structured_contributions").select("id").eq("patient_id", qa.id).contains("response_value", { marker }).maybeSingle(),
    "existing child contribution",
  );
  if (!childContribution) {
    const id = await required(
      clinician.db.rpc("record_child_structured_contribution", {
        p_patient_id: qa.id,
        p_observed_on: "2026-11-27",
        p_category: "what_helps",
        p_response_kind: "choice",
        p_response_value: { marker, choice: "quiet_evening_routine" },
      }),
      "record QA child contribution",
    );
    childContribution = { id };
  }
}

const [observations, diaries, contributions, profile, sleepShells, reportTemplates, communicationSettings, adminPatients, familyQa] = await Promise.all([
  required(clinician.db.from("sleep_observations").select("id,response_state,source_kind,source_snapshot").eq("id", observation.id).single(), "persisted observation"),
  required(clinician.db.from("sleep_diary_entries").select("id,response_state,source_snapshot").eq("id", diary.id).single(), "persisted diary"),
  childContribution ? required(clinician.db.from("child_structured_contributions").select("id,source_snapshot").eq("id", childContribution.id).single(), "persisted child contribution") : Promise.resolve(null),
  required(clinician.db.from("measurement_profiles").select("version,provisional,definition").eq("profile_key", "paediatric_adhd_demo").eq("is_active", true).single(), "active monitoring profile"),
  required(admin.db.from("instrument_catalogue").select("family_key,technical_status,licensing_status,clinical_status,availability").in("family_key", ["promis_sleep_disturbance", "promis_sleep_impairment", "cshq"]).order("family_key"), "sleep instrument shells"),
  required(admin.db.from("report_templates").select("template_key,version,report_type,is_active,provisional").eq("version", 2).eq("is_active", true).order("template_key"), "report templates"),
  required(admin.db.from("communication_settings").select("environment_mode,production_delivery_enabled,email_provider_status,sms_provider_status").limit(1).single(), "communication controls"),
  required(admin.db.from("patients").select("id").eq("id", qa.id), "administrator patient boundary"),
  required(family.db.from("patients").select("id").eq("id", qa.id), "family patient boundary"),
]);

const fresh = await login("clinician.monitor@threadline.com.au");
const persistedAfterFreshSignIn = await required(
  fresh.db.from("sleep_observations").select("id").eq("id", observation.id).single(),
  "fresh-session persistence",
);

const stages = Array.isArray(profile.definition?.stages) ? profile.definition.stages : [];
const checks = {
  qaOnly: qa.given_name === "QA Regression" && qa.is_synthetic === true,
  sleepObservationPersisted: observations.id === observation.id && observations.response_state === "answered" && observations.source_snapshot?.context === marker,
  sleepDiaryPersisted: diaries.id === diary.id && diaries.response_state === "answered" && diaries.source_snapshot?.daytimeImpact === marker,
  childContributionPersisted: childContribution === null || (contributions?.id === childContribution.id && contributions?.source_snapshot?.responseValue?.marker === marker),
  freshSessionPersistence: persistedAfterFreshSignIn.id === observation.id,
  monitoringProfileV3: profile.version === 3 && profile.provisional === true && stages.length === 7,
  sleepShellsUnavailable: sleepShells.length === 3 && sleepShells.every((item) => item.availability === "unavailable" && item.licensing_status === "pending" && item.clinical_status === "not_reviewed"),
  fiveReportTemplatesV2: reportTemplates.length === 5 && reportTemplates.every((item) => item.version === 2 && item.provisional === true),
  administratorHasNoPatientAccess: adminPatients.length === 0,
  unrelatedFamilyHasNoQaAccess: familyQa.length === 0,
  productionCommunicationsLocked: communicationSettings.environment_mode === "synthetic" && communicationSettings.production_delivery_enabled === false,
};
const passed = Object.values(checks).every(Boolean);
const output = {
  schema: "threadline.monitor.goal-d2-live-verification.v1",
  generatedAt: new Date().toISOString(),
  syntheticOnly: true,
  writeBoundary: "QA Regression only",
  passed,
  deployment: { workerVersion: "87be4948-9efc-470b-91fa-ae325624c34b" },
  records: { observationId: observation.id, activationId: activation.id, diaryEntryId: diary.id, childProfileId: childProfile?.id ?? null, childContributionId: childContribution?.id ?? null },
  checks,
  governance: { profileVersion: profile.version, stageCount: stages.length, sleepShells, reportTemplates, communicationSettings },
};

mkdirSync(resolve(process.cwd(), "output/goal-d2"), { recursive: true });
writeFileSync(resolve(process.cwd(), "output/goal-d2/live-verification.json"), `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify(output, null, 2));
if (!passed) process.exitCode = 1;
