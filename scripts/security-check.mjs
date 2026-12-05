import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const sourceFiles = files.filter((file) => /^(?:src|worker)\/.*\.(?:ts|tsx)$/.test(file.replaceAll("\\", "/")));
const findings = [];
const forbidden = [
  { label: "dynamic HTML injection", pattern: /dangerouslySetInnerHTML/ },
  { label: "dynamic code execution", pattern: /\beval\s*\(|new\s+Function\s*\(/ },
  { label: "wildcard cross-origin access", pattern: /Access-Control-Allow-Origin[^\n]*\*/i },
  { label: "service credential in client source", pattern: /service[_-]?role(?:[_-]?key)?/i },
];

for (const file of sourceFiles) {
  const content = readFileSync(file, "utf8");
  for (const rule of forbidden) {
    if (rule.label === "service credential in client source" && file.replaceAll("\\", "/").startsWith("worker/")) continue;
    if (rule.pattern.test(content)) findings.push(`${file}: ${rule.label}`);
  }
}

for (const file of files.filter((file) => !file.startsWith("output/") && !file.endsWith("reports.zip"))) {
  const content = readFileSync(file, "utf8");
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(content)) findings.push(`${file}: embedded private key`);
  if (/\bsb_secret_[A-Za-z0-9_-]{20,}\b/.test(content)) findings.push(`${file}: embedded Supabase secret key`);
}

const worker = readFileSync("worker/index.ts", "utf8");
for (const header of ["Content-Security-Policy", "Strict-Transport-Security", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]) {
  if (!worker.includes(header)) findings.push(`worker/index.ts: missing ${header}`);
}

const migration = readFileSync("supabase/migrations/20261127001400_goal_d_platform_operations.sql", "utf8");
for (const table of ["organisation_invitations", "app_session_controls", "identity_provider_configurations", "operational_events", "operational_health_snapshots", "operational_incidents", "support_requests", "data_governance_configuration", "data_correction_requests", "platform_entitlements", "recovery_verification_records"]) {
  if (!migration.includes(`alter table public.${table} enable row level security`)) findings.push(`${table}: RLS declaration missing`);
}
if (!migration.includes("automatic_deletion_enabled boolean not null default false check (not automatic_deletion_enabled)")) findings.push("data governance: automatic deletion safety constraint missing");
if (!migration.includes("payment_collection_enabled boolean not null default false check (not payment_collection_enabled)")) findings.push("entitlements: payment collection safety constraint missing");

const threadMigration = readFileSync("supabase/migrations/20261127001700_goal_d3_thread.sql", "utf8");
for (const table of ["thread_connection_requests", "external_subject_links", "product_connections", "connection_grants", "partner_request_nonces", "sync_inbox", "received_item_versions", "received_documents", "identity_resolutions", "connection_activity", "integration_export_permissions"]) {
  if (!threadMigration.includes(`alter table public.${table} enable row level security`)) findings.push(`${table}: D3 RLS declaration missing`);
}

if (findings.length) {
  console.error("Security check failed:\n" + findings.map((finding) => `- ${finding}`).join("\n"));
  process.exit(1);
}
console.log(`Security check passed for ${sourceFiles.length} source files, tracked-secret patterns, 11 Goal D tables and 11 Goal D3 tables.`);
