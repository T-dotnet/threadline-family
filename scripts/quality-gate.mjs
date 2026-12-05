import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const textExtensions = /\.(?:c?js|mjs|ts|tsx|json|jsonc|md|sql|toml|ya?ml|html|css|env|txt|csv)$/i;
const excluded = /^(?:pnpm-lock\.yaml|test\/|tmp\/|references\/|docs\/foundations\/|docs\/specification\/)/;
const secretPatterns = [
  { label: "private key", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: "SMTP2GO credential", pattern: /smtp2go[_-]?(?:api[_-]?)?key\s*[:=]\s*["'][^"']{12,}["']/i },
  { label: "Supabase service role credential", pattern: /service[_-]?role(?:[_-]?key)?\s*[:=]\s*["']eyJ[A-Za-z0-9_-]{40,}/i },
  { label: "generic committed secret", pattern: /(?:password|client_secret|api_secret)\s*[:=]\s*["'][^"'\s]{16,}["']/i },
];

const findings = [];
for (const file of files) {
  if (!textExtensions.test(file) || excluded.test(file.replaceAll("\\", "/"))) continue;
  let content;
  try { content = readFileSync(file, "utf8"); } catch { continue; }
  for (const rule of secretPatterns) if (rule.pattern.test(content)) findings.push(`${file}: ${rule.label}`);
}

const required = [
  "supabase/migrations/20261126001400_phase53_communications.sql",
  "supabase/tests/phase53_communications.sql",
  "worker/communications.ts",
  "supabase/migrations/20261126002800_phase75_external_participation_enforcement.sql",
  "supabase/migrations/20261126002900_phase75_synthetic_patient_request_fix.sql",
  "docs/reports/PHASE_7_5_COMPLETION_REPORT.md",
  "docs/reports/PHASE_7_5_OUTSTANDING_REQUIREMENTS.csv",
  "docs/evaluation/PHASE_7_5_INDEPENDENT_EVALUATION_GUIDE.md",
];
for (const file of required) if (!files.includes(file)) findings.push(`${file}: required quality artifact is not tracked`);

if (findings.length) {
  console.error("Quality gate failed:\n" + findings.map((item) => `- ${item}`).join("\n"));
  process.exit(1);
}
console.log(`Quality gate passed for ${files.length} tracked files.`);
