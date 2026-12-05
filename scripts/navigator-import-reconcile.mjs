import { createHash } from "node:crypto";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
const headers = key.startsWith("sb_secret_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };

const attemptsResponse = await fetch(`${url}/rest/v1/navigator_import_attempts?select=id,state,storage_path,pdf_sha256,pdf_size,evidence_import_id`, { headers });
if (!attemptsResponse.ok) throw new Error(`Could not read import attempts: ${attemptsResponse.status}`);
const attempts = await attemptsResponse.json();
const issues = [];

for (const attempt of attempts) {
  const object = await fetch(`${url}/storage/v1/object/navigator-evidence-reports/${attempt.storage_path}`, { headers });
  if (!object.ok) {
    if (["staged", "committed"].includes(attempt.state)) {
      issues.push({ attemptId: attempt.id, issue: "object_missing", state: attempt.state });
    }
    continue;
  }
  if (["failed", "discarded"].includes(attempt.state)) {
    issues.push({ attemptId: attempt.id, issue: "compensated_object_still_present", state: attempt.state });
    continue;
  }
  const bytes = new Uint8Array(await object.arrayBuffer());
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (bytes.byteLength !== attempt.pdf_size || hash !== attempt.pdf_sha256) {
    issues.push({ attemptId: attempt.id, issue: "object_integrity_mismatch", state: attempt.state });
  }
  if (attempt.state === "committed" && !attempt.evidence_import_id) {
    issues.push({ attemptId: attempt.id, issue: "committed_without_import" });
  }
  if (attempt.state !== "committed" && attempt.storage_path.startsWith("committed/")) {
    issues.push({ attemptId: attempt.id, issue: "uncommitted_object_in_committed_prefix" });
  }
}

console.log(JSON.stringify({ checkedAt: new Date().toISOString(), attemptCount: attempts.length, issues, passed: issues.length === 0 }, null, 2));
if (issues.length) process.exitCode = 1;
