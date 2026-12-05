import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const path = "docs/strategy/FEATURE_RECONCILIATION.csv";
const baseline = execFileSync("git", ["show", `HEAD:${path}`], { encoding: "utf8" });
const rows = parseCsv(baseline);
if (rows.length !== 269) throw new Error(`Expected 269 baseline requirements, found ${rows.length}`);

const evidence = "supabase/migrations/20261126001400_phase53_communications.sql; worker/communications.ts; src/app/CommunicationsAdmin.tsx; test/communications.test.ts; supabase/tests/phase53_communications.sql; docs/reports/PHASE_5_3_COMPLETION_REPORT.md";
const updates = {
  "04.09": ["Verified", "Repeat-safe email and SMS event scheduling, preferences, cancellation, deduplication, attempts and restricted delivery adapter are implemented. Production delivery remains locked.", "Retain Phase 5.3 scheduling and validate production operations only after release approval."],
  "10.13": ["Partial", "Accessible communication templates and improved searchable report output are implemented. Formal whole-product accessibility and digital-exclusion validation remain outstanding.", "Complete formal accessibility review during production readiness."],
  "12.11": ["Partial", "SMS templates, preferences, consent fields, scheduling, limits and the SMTP2GO AU adapter are implemented. External SMS remains disabled pending sender registration and restricted-recipient acceptance.", "Complete Australian sender identification and restricted synthetic-recipient validation before activation."],
  "12.12": ["Partial", "Versioned email templates, provider adapter, delivery attempts and failure history are implemented. Monitor-specific credentials and restricted-recipient verification remain required.", "Complete restricted test sending before considering production authorisation."],
  "13.11": ["Partial", "Provider location, entitlement, cost, retention and failure interfaces are documented. Formal supplier assurance remains a production-readiness gate.", "Complete privacy, security and supplier due diligence before clinical release."],
  "13.17": ["Partial", "Reports are searchable with logical draw order, contrast, data tables, draft labelling and accessible communication alternatives. Formal PDF/UA and whole-product audits remain outstanding.", "Complete independent accessibility and assistive-technology validation during production readiness."],
  "15.16": ["Partial", "Provider-independent communication and report-delivery lifecycle now records scheduling, attempts, outcomes and explicit sharing. Partner delivery interfaces remain gated.", "Retain standalone operation and add supported partner delivery only under an approved interface agreement."],
};

for (const row of rows) {
  const update = updates[row.ID];
  if (!update) continue;
  row["Reconciled status"] = update[0];
  row["Repository evidence"] = evidence;
  row["Outstanding dependency"] = update[1];
  row["Proposed sequencing"] = update[2];
  row["Reconciled on"] = "2026-11-26";
  row["Code baseline commit"] = "phase-5.3";
}

writeFileSync(path, toCsv(rows), "utf8");
const counts = Object.groupBy(rows, (row) => row["Reconciled status"]);
console.log(JSON.stringify(Object.fromEntries(Object.entries(counts).map(([key, values]) => [key, values.length])), null, 2));

function parseCsv(text) {
  const records = []; let row = []; let field = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted && char === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(field); field = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) { if (char === "\r" && text[index + 1] === "\n") index += 1; row.push(field); if (row.some(Boolean)) records.push(row); row = []; field = ""; }
    else field += char;
  }
  if (field || row.length) { row.push(field); records.push(row); }
  const [headers, ...values] = records;
  return values.map((items) => Object.fromEntries(headers.map((header, index) => [header.replace(/^\uFEFF/, ""), items[index] ?? ""])));
}

function toCsv(records) {
  const headers = Object.keys(records[0]); const quote = (value) => { const text = String(value ?? ""); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
  return [headers.map(quote).join(","), ...records.map((record) => headers.map((header) => quote(record[header])).join(","))].join("\n") + "\n";
}
