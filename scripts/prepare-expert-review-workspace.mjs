import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const projectUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const credentialPath = process.env.MONITOR_EVALUATION_CREDENTIAL_PATH;
if (!projectUrl || !anonKey || !credentialPath) throw new Error("Hosted review workspace configuration is incomplete.");

const credentials = JSON.parse(await readFile(credentialPath, "utf8"));
const account = credentials.accounts.find((item) => item.email === "dr.lin.review.monitor@threadline.com.au");
if (!account?.password) throw new Error("The approved synthetic clinician credential is unavailable.");

const client = createClient(projectUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const authentication = await client.auth.signInWithPassword({ email: account.email, password: account.password });
if (authentication.error) throw authentication.error;
const patient = await client.from("patients").select("id,is_synthetic").eq("given_name", "Noah").single();
if (patient.error || !patient.data?.is_synthetic) throw patient.error ?? new Error("Synthetic Noah presentation record was not found.");
const existing = await client.from("review_instances").select("id,status").eq("patient_id", patient.data.id).in("status", ["planned","preparing","in_progress","draft_completed"]).limit(1);
if (existing.error) throw existing.error;

let reviewId = existing.data[0]?.id ?? null;
let outcome = "retained_existing";
if (!reviewId) {
  const started = await client.rpc("start_clinical_review_with_configuration", {
    p_patient_id: patient.data.id,
    p_review_type: "continuing_care",
    p_configuration_key: "focused_follow_up",
    p_scheduled_on: "2026-11-28",
  });
  if (started.error) throw started.error;
  reviewId = started.data;
  outcome = "started_new";
}

console.log(JSON.stringify({ syntheticOnly: true, patient: "Noah", outcome, reviewReference: String(reviewId).slice(0, 8) }, null, 2));
