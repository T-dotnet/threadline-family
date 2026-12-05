import { readFileSync, writeFileSync } from "node:fs";

const path = "docs/strategy/FEATURE_RECONCILIATION.csv";
const source = readFileSync(path, "utf8");
const rows = parseCsv(source);
const headers = Object.keys(rows[0]);
for (const header of ["Phase 7.5D classification", "Phase 7.5D rationale", "Phase 7.5D evidence"]) if (!headers.includes(header)) headers.push(header);

const verified = new Map([
  ["03.04", ["Persistent patient-scoped external-informant identity now joins repeated ratings from the same teacher while separating different teachers. Versioned notice acknowledgement, expiry, revocation and clinician-only raw access execute at the database boundary.", "supabase/migrations/20261127000700_phase75d_final_assurance.sql; supabase/tests/phase75d_behavioral.sql; test/professional-report.test.ts"]],
  ["03.20", ["Instrument, definition, scoring, informant and persistent individual-rater identity are separate compatibility dimensions in application and report series.", "src/app/use-demo.tsx; src/domain/review.ts; src/domain/professional-report.ts; supabase/tests/phase75d_behavioral.sql"]],
  ["04.04", ["A scoped remote teacher workflow persists responses and resumption, requires the current participation notice, and rejects expired or revoked links. External delivery remains disabled without affecting the verified link workflow.", "src/app/ExternalCollection.tsx; supabase/migrations/20261127000700_phase75d_final_assurance.sql; supabase/tests/phase75d_behavioral.sql"]],
  ["07.03", ["Longitudinal series remain separate by instrument, version, scorer, subscale, informant and persistent rater identity. Same-label teachers remain separate and label changes do not split one teacher.", "src/domain/review.ts; src/domain/professional-report.ts; test/professional-report.test.ts; supabase/tests/phase75d_behavioral.sql"]],
  ["09.06", ["Approval now atomically binds the exact PDF bytes, hash and renderer version to the immutable report and approval snapshot. Historical approvals without an artifact are not silently regenerated, and family sharing requires a bound artifact.", "supabase/migrations/20261127000700_phase75d_final_assurance.sql; src/domain/professional-report.ts; src/app/ClinicalReviewWorkflow.tsx; supabase/tests/phase75d_behavioral.sql"]],
  ["09.16", ["Structured export requires a current requester-specific grant, denies another guardian, filters raw teacher content, and retains a versioned checksum and provenance manifest.", "supabase/migrations/20261127000700_phase75d_final_assurance.sql; supabase/tests/phase75d_behavioral.sql"]],
  ["10.07", ["Only the subject records consent, administrators cannot impersonate a consent actor, missing care-team consent fails closed, and withdrawal controls applicable future questionnaire-sharing and export operations.", "supabase/migrations/20261127000700_phase75d_final_assurance.sql; supabase/tests/phase75d_behavioral.sql"]],
  ["12.03", ["The clinician home derives reviews past their persisted planned date and provides a direct patient action without presenting a clinical alert.", "src/app/ClinicianHome.tsx; src/domain/model.ts"]],
  ["14.03", ["The clinician home reports completed eligible requests over all issued eligible requests, excludes drafts, cancellations and expiry, and verifies the denominator in automated tests.", "src/domain/collection.ts; src/app/ClinicianHome.tsx; test/collection.test.ts"]],
]);

for (const row of rows) {
  const prior = row["Reconciled status"];
  const current = verified.has(row.ID) ? "Verified" : prior;
  row["Reconciled status"] = current;
  if (verified.has(row.ID)) {
    const [rationale, evidence] = verified.get(row.ID);
    row["Phase 7.5D classification"] = "Fully implemented and behaviourally verified";
    row["Phase 7.5D rationale"] = rationale;
    row["Phase 7.5D evidence"] = evidence;
    row["Repository evidence"] = append(row["Repository evidence"], evidence);
    row["Outstanding dependency"] = row.ID === "03.04" ? "Clinical release and interim SWAN licensing remain separate gates; no engineering dependency remains in the synthetic demonstrator." : "No engineering dependency remains inside the synthetic demonstrator boundary; applicable clinical, licensing and production release gates remain separate.";
    continue;
  }
  if (!["Partial", "Not started"].includes(current)) {
    row["Phase 7.5D classification"] ||= "Existing governed disposition retained";
    row["Phase 7.5D rationale"] ||= "Phase 7.5D found no evidence supporting a status change.";
    row["Phase 7.5D evidence"] ||= row["Repository evidence"];
    continue;
  }
  row["Phase 7.5D classification"] = classify(row.ID, row["Phase 7.5 classification"], row["Phase 7.2 classification"]);
  row["Phase 7.5D rationale"] = `The ${current.toLowerCase()} status is retained. ${row["Phase 7.5 rationale"] || row["Phase 7.2 rationale"] || "No complete behavioural evidence establishes the whole requirement."}`;
  row["Phase 7.5D evidence"] = row["Repository evidence"];
}

writeFileSync(path, formatCsv(headers, rows));

function classify(id, value, fallback) {
  const explicit = new Map([
    ["01.11", "Regulatory dependency"],
    ["04.12", "Clinical or scientific approval dependency"],
    ["06.07", "Clinical or scientific approval dependency"],
    ["06.08", "Clinical or scientific approval dependency"],
    ["06.16", "Clinical or scientific approval dependency"],
    ["06.17", "Clinical or scientific approval dependency"],
    ["07.05", "Clinical or scientific approval dependency"],
    ["07.07", "Clinical or scientific approval dependency"],
    ["07.08", "Clinical or scientific approval dependency"],
    ["07.09", "Clinical or scientific approval dependency"],
    ["07.10", "Clinical or scientific approval dependency"],
    ["07.11", "Clinical or scientific approval dependency"],
    ["07.12", "Clinical or scientific approval dependency"],
    ["07.13", "Clinical or scientific approval dependency"],
    ["07.16", "Clinical or scientific approval dependency"],
    ["09.12", "External integration dependency"],
    ["10.02", "Infrastructure dependency"],
    ["10.12", "Infrastructure dependency"],
    ["10.13", "Independent evaluation dependency"],
    ["13.07", "Regulatory dependency"],
    ["13.08", "Infrastructure dependency"],
    ["13.10", "Infrastructure dependency"],
    ["13.16", "Regulatory dependency"],
    ["13.17", "Independent evaluation dependency"],
    ["14.01", "Independent evaluation dependency"],
    ["14.04", "Independent evaluation dependency"],
    ["14.07", "Regulatory dependency"],
    ["15.02", "Independent evaluation dependency"],
  ]);
  if (explicit.has(id)) return explicit.get(id);
  const text = `${value} ${fallback}`.toLowerCase();
  if (text.includes("licens")) return "Licensing dependency";
  if (text.includes("external integration")) return "External integration dependency";
  if (text.includes("infrastructure")) return "Infrastructure dependency";
  if (text.includes("regulatory") || text.includes("governance")) return "Regulatory dependency";
  if (text.includes("clinical") || text.includes("scientific")) return "Clinical or scientific approval dependency";
  if (text.includes("deferred")) return "Deliberately deferred";
  if (text.includes("excluded")) return "Deliberately excluded";
  if (text.includes("user journey") || text.includes("usability")) return "Incomplete user experience";
  return "Independently achievable engineering work";
}
function append(left, right) { return left.includes(right) ? left : `${left}; ${right}`; }
function parseCsv(text) {
  const records = []; let row = [], field = "", quote = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quote) { if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; } else if (char === '"') quote = false; else field += char; }
    else if (char === '"') quote = true;
    else if (char === ',') { row.push(field); field = ""; }
    else if (char === '\n') { row.push(field.replace(/\r$/, "")); records.push(row); row = []; field = ""; }
    else field += char;
  }
  if (field || row.length) { row.push(field); records.push(row); }
  const [headers, ...data] = records.filter((record) => record.some(Boolean));
  return data.map((record) => Object.fromEntries(headers.map((header, index) => [header, record[index] ?? ""])));
}
function formatCsv(headers, rows) { return `${headers.map(escape).join(",")}\n${rows.map((row) => headers.map((header) => escape(row[header] ?? "")).join(",")).join("\n")}\n`; }
function escape(value) { const text = String(value); return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
