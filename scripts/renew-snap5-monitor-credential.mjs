import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const credentialPath = process.env.MONITOR_EVALUATION_CREDENTIAL_PATH;
const projectUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const credentialId = process.env.SNAP5_MONITOR_CREDENTIAL_ID;
const expiresAt = process.env.SNAP5_MONITOR_CREDENTIAL_EXPIRES_AT;
if (!credentialPath || !projectUrl || !anonKey || !credentialId || !expiresAt) throw new Error("Credential renewal configuration is incomplete.");
if (new Date(expiresAt).getTime() <= Date.now() + 7 * 86_400_000) throw new Error("A renewal expiry more than seven days in the future is required.");

const credentials = JSON.parse(await readFile(credentialPath, "utf8"));
const account = credentials.accounts.find((item) => item.role === "admin" || item.email === "admin.monitor@threadline.com.au");
if (!account?.email || !account?.password) throw new Error("The approved synthetic administrator credential is unavailable.");
const client = createClient(projectUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const signIn = await client.auth.signInWithPassword({ email: account.email, password: account.password });
if (signIn.error) throw signIn.error;

if (credentialId === "discover") {
  const inventory = await client.from("integration_credentials").select("id,status,valid_from,expires_at,credential_key").order("created_at");
  if (inventory.error) throw inventory.error;
  console.log(JSON.stringify({ schema: "threadline.monitor.integration-credential-inventory/1.0", credentials: inventory.data, secretsIncluded: false }, null, 2));
  process.exit(0);
}
const before = await client.from("integration_credentials").select("id,status,valid_from,expires_at,credential_key").eq("id", credentialId).maybeSingle();
if (before.error || !before.data) throw before.error ?? new Error("Registered SNAP-5 credential not found.");
const renewal = await client.rpc("renew_synthetic_integration_credential", {
  p_credential_id: credentialId,
  p_expires_at: expiresAt,
  p_reason: "Maintain the private synthetic SNAP-5 integration through expert evaluation",
});
if (renewal.error) throw renewal.error;
const after = await client.from("integration_credentials").select("id,status,valid_from,expires_at,credential_key").eq("id", credentialId).single();
if (after.error) throw after.error;
const audit = await client.from("audit_events").select("id,occurred_at,action,detail").eq("action", "synthetic_integration_credential_renewed").contains("detail", { credential_id: credentialId }).order("occurred_at", { ascending: false }).limit(1).maybeSingle();
if (audit.error || !audit.data) throw audit.error ?? new Error("Credential renewal audit record was not found.");

console.log(JSON.stringify({
  schema: "threadline.monitor.snap5-credential-continuity/1.0",
  syntheticOnly: true,
  credential: { id: after.data.id, key: after.data.credential_key, status: after.data.status, priorExpiresAt: before.data.expires_at, expiresAt: after.data.expires_at },
  secretRotated: false,
  audit: { id: audit.data.id, occurredAt: audit.data.occurred_at, action: audit.data.action },
}, null, 2));
