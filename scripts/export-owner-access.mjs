import { chmod, readFile, writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const projectUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const gatePath = process.env.MONITOR_GATE_CREDENTIAL_PATH;
const accountsPath = process.env.MONITOR_EVALUATION_CREDENTIAL_PATH;
const outputPath = process.env.MONITOR_OWNER_ACCESS_PATH;
if (!projectUrl || !anonKey || !gatePath || !accountsPath || !outputPath) throw new Error("Owner access export configuration is incomplete.");

const gate = JSON.parse(await readFile(gatePath, "utf8"));
const credentials = JSON.parse(await readFile(accountsPath, "utf8"));
if (!gate.monitorDemoPassword) throw new Error("Private gate credential is unavailable.");
const selected = {
  clinician: "dr.lin.review.monitor@threadline.com.au",
  family: "meera.review.monitor@threadline.com.au",
  administrator: "admin.monitor@threadline.com.au",
};
const verified = [];
for (const [accessType, email] of Object.entries(selected)) {
  const account = credentials.accounts.find((item) => item.email === email);
  if (!account?.password) throw new Error(`Stored password is unavailable for ${email}.`);
  const client = createClient(projectUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signIn = await client.auth.signInWithPassword({ email, password: account.password });
  if (signIn.error) throw signIn.error;
  const profile = await client.from("profiles").select("id,display_name,role,status").eq("id", signIn.data.user.id).single();
  if (profile.error) throw profile.error;
  const patients = await client.from("patients").select("id,given_name,tracking_mode,is_synthetic").order("given_name");
  if (patients.error) throw patients.error;
  if (patients.data.some((patient) => patient.is_synthetic !== true)) throw new Error("A non-synthetic record was returned. Export stopped.");
  verified.push({
    accessType,
    email,
    password: account.password,
    displayName: profile.data.display_name,
    role: profile.data.role,
    accountStatus: profile.data.status,
    authenticationVerifiedAt: new Date().toISOString(),
    accessiblePatients: patients.data.map((patient) => ({ id: patient.id, name: patient.given_name, trackingMode: patient.tracking_mode, synthetic: patient.is_synthetic })),
  });
  await client.auth.signOut();
}

const document = {
  schema: "threadline.monitor.owner-access/1.0",
  generatedAt: new Date().toISOString(),
  classification: "CONFIDENTIAL - LOCAL ACCESS CREDENTIALS",
  applicationUrl: "https://monitor.threadline.com.au",
  syntheticOnly: true,
  privateGate: { password: gate.monitorDemoPassword, verifiedFromSecureStore: true },
  accounts: verified,
  instructions: [
    "Open https://monitor.threadline.com.au.",
    "Enter the private gate password first.",
    "At the Threadline sign-in screen, use one account email and password below.",
    "Use the clinician account for the full curated clinician presentation, the family account for Anika's family experience, and the administrator account for governance and administration.",
    "All records are synthetic. Do not distribute this file or commit it to Git.",
  ],
};
await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
await chmod(outputPath, 0o600).catch(() => undefined);
console.log(JSON.stringify({ schema: document.schema, outputPath, accountsVerified: verified.length, patientCounts: Object.fromEntries(verified.map((item) => [item.accessType, item.accessiblePatients.length])), passwordsPrinted: false }, null, 2));
