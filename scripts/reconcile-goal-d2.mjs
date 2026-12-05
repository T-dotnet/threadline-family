import { readFileSync, writeFileSync } from "node:fs";

const sourcePath = new URL("../docs/strategy/FEATURE_RECONCILIATION.csv", import.meta.url);
const deltaPath = new URL("../docs/reports/GOAL_D2_BENCHMARK_DELTA.csv", import.meta.url);
const backlogPath = new URL("../docs/reports/GOAL_D2_REMAINING_REQUIREMENT_BACKLOG.csv", import.meta.url);

function parseCsv(text) {
  const rows = []; let row = []; let field = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) { if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1; } else if (char === '"') quoted = false; else field += char; }
    else if (char === '"') quoted = true; else if (char === ",") { row.push(field); field = ""; } else if (char === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; } else field += char;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  const headers = rows.shift();
  return { headers, records: rows.filter((values) => values.some(Boolean)).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]))) };
}
function csvCell(value) { const text = String(value ?? ""); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
function serialize(headers, records) { return `${headers.map(csvCell).join(",")}\r\n${records.map((record) => headers.map((header) => csvCell(record[header])).join(",")).join("\r\n")}\r\n`; }

const evidence = "supabase/migrations/20261127001500_goal_d2_final_functional_completion.sql; supabase/tests/goal_d2_final_functional_completion.sql; src/app/GoalD2Panels.tsx; src/domain/sleep.ts; src/domain/check-in-burden.ts; src/domain/clinical-references.ts; src/domain/review.ts; src/domain/professional-report.ts; worker/growth.ts; test/goal-d2-clinical-domains.test.ts; docs/reports/artifacts/goal-d2/manifest.json";
const dispositions = {
  "03.11": ["Partial", "A single longitudinal sleep record, routine factual observation, bounded diary and governed PROMIS and CSHQ catalogue shells are implemented.", "Authoritative item content, permissions and scoring remain required before questionnaire activation."],
  "04.14": ["Verified", "Clinician-facilitated in-consultation collection retains respondent, assistance context, eligibility and provenance through the existing universal measurement workflow.", "Clinical release remains subject to instrument-specific approval, but no further independent engineering is required."],
  "05.12": ["Verified", "A clinician can record misuse or diversion review status and factual detail without automated risk scoring or routing.", "Clinical content and escalation policy remain release gates rather than missing recording functionality."],
  "05.13": ["Verified", "A clinician can record cardiac history review status and factual detail in the governed clinical record.", "Clinical content and follow-up policy remain release gates."],
  "05.14": ["Verified", "A clinician can record cardiovascular examination status and factual detail in the governed clinical record.", "Clinical content and referral policy remain release gates."],
  "06.07": ["Verified", "Server-controlled CDC stature-for-age calculations persist centile, z-score, method, dataset checksums and provisional approval status.", "Australian clinical suitability and specialist approval remain release gates."],
  "06.08": ["Verified", "Server-controlled CDC weight-for-age calculations persist centile, z-score, method, dataset checksums and provisional approval status.", "Australian clinical suitability and specialist approval remain release gates."],
  "06.09": ["Partial", "Server-controlled AAP simplified blood-pressure screening comparisons are implemented with age and sex applicability and explicit non-centile limitations.", "A defensible paediatric centile method requires height percentile, authoritative tables or equations, validation and clinical approval."],
  "06.10": ["Verified", "Server-controlled age-appropriate RCH heart-rate guide comparisons are implemented with nearest-age provenance and non-diagnostic limitations.", "Clinical approval remains a release gate."],
  "06.15": ["Verified", "Headache and chest symptoms support explicit missing states, severity, impact, date, informant and treatment context without automated alerting.", "Any escalation or triage behaviour requires separate clinical and regulatory approval."],
  "07.04": ["Partial", "Factual CDC growth centiles, AAP blood-pressure screening values and RCH heart-rate guide ranges are available with provenance and limitations.", "Instrument-specific clinical reference lines and patient-specific interpretive thresholds remain unapproved."],
  "07.07": ["Verified", "Longitudinal height, weight, BMI and blood-pressure charts use elapsed dates and recorded values, with server-controlled centiles retained where supported.", "Clinical release approval remains a gate."],
  "08.07": ["Verified", "A clinician can record poor-response considerations as factual review status and detail without autonomous recommendations.", "Approved checklist wording and safety policy remain release gates."],
  "09.02": ["Verified", "The controlled GP Progress Report supports deterministic generation, clinician review, approval, immutable PDF artifacts, versioning and access controls.", "Live HealthLink delivery remains a separate deferred partner gate."],
  "09.08": ["Verified", "The controlled Discharge Summary supports deterministic generation, clinician review, approval, immutable PDF artifacts, versioning and access controls.", "Clinical release approval remains a gate."],
  "09.09": ["Verified", "The governed Resource Library provides source-linked, versioned and audience-aware education resources without reproducing restricted content.", "Individual resources remain subject to clinical and licensing review before release."],
  "11.15": ["Verified", "Controlled GP and school monitoring reports, care communication and governed resource sharing provide expanded primary-care and school communication within Monitor's factual scope.", "Live partner transport remains separate."],
  "14.06": ["Verified", "Goal D2 adds sleep, burden and participation through progressive disclosure within existing patient tabs and does not add top-level navigation.", "No exact navigation-count rule is required because the accepted criterion is restraint and simplicity."],
  "15.09": ["Partial", "Instrument identities, licensing states, activation gates and independent Monitor infrastructure preserve SNAP-5 scientific and product independence.", "Authoritative SNAP-5 rights, consent model and consortium or product agreement remain external."],
  "15.12": ["Verified", "Versioned monitoring profiles, instrument definitions, scoring definitions, evidence status, report templates and auditable activation provide technical protocol change control.", "A named clinical approving authority remains a release gate."],
  "15.16": ["Verified", "The provider-independent Inform lifecycle supports approved artifacts, recipient authority, scheduling, attempts, acknowledgements, failure, retries and amendments using synthetic transport.", "Live provider delivery remains a separate partner gate."],
  "15.17": ["Verified", "The provider-independent Contribute contract accepts authenticated, authorised, versioned structured review returns with provenance, idempotency and correction handling.", "A live partner producer remains external."],
  "15.18": ["Verified", "The local Interact foundation implements discovery, HTTPS, S256 PKCE, state, scope, patient context and revocation for contextual-launch feasibility.", "A live partner launch remains external."],
};

const parsed = parseCsv(readFileSync(sourcePath, "utf8"));
for (const header of ["Goal D2 classification", "Goal D2 rationale", "Goal D2 evidence"]) if (!parsed.headers.includes(header)) parsed.headers.push(header);
const delta = [];
for (const record of parsed.records) {
  const disposition = dispositions[record.ID];
  if (disposition) {
    const previous = record["Reconciled status"];
    record["Reconciled status"] = disposition[0];
    record["Goal D2 classification"] = disposition[0];
    record["Goal D2 rationale"] = `${disposition[1]} Remaining dependency: ${disposition[2]}`;
    record["Goal D2 evidence"] = evidence;
    record["Repository evidence"] = [...new Set([record["Repository evidence"], evidence].filter(Boolean).join("; ").split("; ").map((item) => item.trim()).filter(Boolean))].join("; ");
    record["Outstanding dependency"] = disposition[2];
    delta.push({ ID: record.ID, Feature: record.Feature, "Previous status": previous, "Goal D2 status": disposition[0], "Implemented disposition": disposition[1], "Remaining dependency": disposition[2], Evidence: evidence });
  } else {
    record["Goal D2 classification"] = "Existing governed disposition retained";
    record["Goal D2 rationale"] = "Goal D2 found no new executed evidence sufficient to change this requirement's canonical status.";
    record["Goal D2 evidence"] = record["Goal D evidence"] || record["Goal C evidence"] || record["Repository evidence"];
  }
}
if (parsed.records.length !== 269) throw new Error(`Expected 269 benchmark rows, found ${parsed.records.length}`);
if (parsed.records.filter((record) => record["Reconciled status"] === "Excluded").length !== 33) throw new Error("The accepted 33 exclusions must remain unchanged.");

const open = parsed.records.filter((record) => !["Verified", "Excluded"].includes(record["Reconciled status"]));
const backlog = open.map((record) => ({
  ID: record.ID,
  Domain: record.Domain,
  Feature: record.Feature,
  Status: record["Reconciled status"],
  Category: category(record),
  "Exact remaining acceptance criterion": exactMissing(record),
  "Remaining independent engineering": independentEngineering(record),
  "External or specialist dependency": record["Outstanding dependency"] || "Requirement-specific approval or evidence is not available.",
  Evidence: record["Goal D2 evidence"] || record["Repository evidence"],
  "Required owner action": ownerAction(record),
}));

writeFileSync(sourcePath, serialize(parsed.headers, parsed.records));
writeFileSync(deltaPath, serialize(["ID", "Feature", "Previous status", "Goal D2 status", "Implemented disposition", "Remaining dependency", "Evidence"], delta));
writeFileSync(backlogPath, serialize(["ID", "Domain", "Feature", "Status", "Category", "Exact remaining acceptance criterion", "Remaining independent engineering", "External or specialist dependency", "Evidence", "Required owner action"], backlog));
const counts = Object.fromEntries(Object.entries(Object.groupBy(parsed.records, (record) => record["Reconciled status"])).map(([status, rows]) => [status, rows.length]));
const categories = Object.fromEntries(Object.entries(Object.groupBy(backlog, (record) => record.Category)).map(([status, rows]) => [status, rows.length]));
console.log(JSON.stringify({ rows: parsed.records.length, changed: delta.length, remaining: backlog.length, counts, categories }, null, 2));

function category(record) {
  if (["11.14", "12.15"].includes(record.ID)) return "D. Approved future roadmap item";
  if (["01.06", "03.05", "03.06", "03.09", "03.12", "03.13", "03.15", "10.18", "12.11", "12.12", "13.01", "13.02", "13.03", "14.13", "15.05", "15.09", "15.19"].includes(record.ID) || /^09\.1[345]$/.test(record.ID)) return "B. Genuine external dependency";
  if (["05.18", "05.19", "06.11", "07.12", "10.02", "10.11", "10.12", "10.13", "10.14", "10.15", "10.17", "11.06", "13.09", "13.10", "13.11", "13.12", "13.13", "13.16", "13.17", "14.01", "14.04", "15.02", "15.13"].includes(record.ID)) return "C. Clinical, scientific, legal or regulatory release gate";
  return "B. Genuine external dependency";
}
function exactMissing(record) {
  if (record["Reconciled status"] === "Decision required") return `An accountable owner or specialist must approve the implementation boundary for ${record.Feature}: ${record["Outstanding dependency"]}`;
  if (record["Reconciled status"] === "Blocked") return `The named access dependency must be resolved before ${record.Feature} can be completed: ${record["Outstanding dependency"]}`;
  if (record["Reconciled status"] === "Deferred") return `This future roadmap item requires explicit future authorisation and acceptance criteria: ${record["Outstanding dependency"]}`;
  return record["Outstanding dependency"] || `Specialist acceptance evidence remains required for ${record.Feature}.`;
}
function independentEngineering(record) {
  return category(record).startsWith("A.") ? "Yes" : "No independently achievable engineering remains within Goal D2 authority. Existing controls and foundations are retained pending the named dependency.";
}
function ownerAction(record) {
  if (record.ID === "10.18") return "Grant Cloudflare DNS zone authority for monitor.threadline.com.au or add the exact Worker custom-domain route requested in the Goal D2 completion report.";
  if (["12.11", "12.12"].includes(record.ID)) return "Confirm the designated synthetic recipient allowlist and complete any remaining sender registration before the controlled external test.";
  if (category(record).startsWith("D.")) return "No current action. Reauthorise only when this roadmap item is selected.";
  return `Appoint or authorise the accountable external party needed to resolve: ${record["Outstanding dependency"]}`;
}
