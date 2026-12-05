import { readFileSync, writeFileSync } from "node:fs";

const sourcePath = new URL("../docs/strategy/FEATURE_RECONCILIATION.csv", import.meta.url);
const deltaPath = new URL("../docs/reports/GOAL_D_BENCHMARK_DELTA.csv", import.meta.url);
const backlogPath = new URL("../docs/reports/GOAL_D_REMAINING_REQUIREMENT_BACKLOG.csv", import.meta.url);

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

const evidence = "supabase/migrations/20261127001400_goal_d_platform_operations.sql; supabase/tests/goal_d_platform_operations.sql; src/domain/platform-operations.ts; src/app/PlatformOperationsPanel.tsx; src/app/AccountOperationsPanel.tsx; worker/health.ts; scripts/security-check.mjs; scripts/verify-backup-restore.ps1; test/goal-d-platform-operations.test.ts; test/goal-d-accessibility.test.tsx; output/goal-d/database-tests.json; output/goal-d/backup-restoration.json";
const dispositions = {
  "10.02": ["Partial", "Application-level access, secret, session, document, RLS, audit and recovery controls are strengthened and locally verified.", "Supabase and Cloudflare encryption-at-rest evidence, contractual assurance and independent penetration testing remain external."],
  "10.10": ["Verified", "Privacy-preserving service analytics now aggregate onboarding, workflow completion, failure and duration without patient identifiers or clinical interpretation.", "No third-party analytics transmission is enabled."],
  "10.11": ["Partial", "Retention, correction, processor-location, offboarding and access-revocation controls now provide implementable privacy assessment evidence.", "The entity map, lawful bases, final notices, contracts and specialist privacy sign-off remain unresolved."],
  "10.12": ["Partial", "Restricted views now state component processing locations and explicitly distinguish Sydney database configuration from end-to-end residency.", "Provider contractual verification and final data-flow assessment remain required."],
  "10.13": ["Partial", "Keyboard, landmark, label, table, status, progressive disclosure and responsive administration improvements have automated axe and behavioural coverage.", "A formal whole-product audit with representative users and assistive technologies remains outstanding."],
  "10.14": ["Partial", "Clinician and organisation quick-start guidance, approval states, initial configuration and support handoff are implemented.", "Clinically governed training content, named training owner and production rollout validation remain external."],
  "13.01": ["Partial", "OIDC discovery metadata, HTTPS, openid scope, required PKCE, session registration and application-session revocation foundations are implemented locally.", "A selected identity provider, credentials, tenant configuration, sandbox and provider conformance testing are not authorised."],
  "13.08": ["Verified", "An executable isolated backup and restore verifies schema, row counts, RLS, policies, foreign keys, synthetic constraints, report artifacts, audit history, retention and payment locks.", "Hosting-provider point-in-time recovery assurance remains a separate production supplier gate."],
  "13.09": ["Partial", "Executable recovery procedures, incident records, safe retry foundations, immutable audit history and isolated restoration evidence now exist.", "Named incident owners, approved RPO and RTO values, contact paths and tabletop exercise evidence remain outstanding."],
  "13.10": ["Partial", "Safe health output, database connectivity verification, background and delivery status, integration readiness, configuration validation and restricted operational views are implemented.", "Continuous hosted probes, provider alert routing, uptime history and approved escalation thresholds remain external."],
  "13.11": ["Partial", "The repository security gate now checks unsafe HTML, dynamic execution, wildcard CORS, client credential references, Worker headers, RLS declarations, retention locks and payment locks.", "Supplier assurance, independent penetration testing and production security certification remain external."],
  "13.16": ["Partial", "Scoped support requests, restricted administration, status history, priority routing, safety wording and privacy-minimised support content are implemented.", "Named support, privacy, safety and incident owners plus approved service levels remain required."],
  "13.17": ["Partial", "Goal D adds local axe testing and accessible operational workflows while preserving existing accessible report and questionnaire foundations.", "Formal PDF/UA testing, whole-product specialist audit and representative-user validation remain outstanding."],
  "13.18": ["Verified", "Operational analytics are persistent, RLS-restricted, non-clinical, free of patient identifiers and presented in a restricted administration table.", "Clinical effectiveness claims remain prohibited."],
  "13.19": ["Verified", "Independent clinicians and optional organisations now have configuration, invitation, acceptance, membership role, withdrawal, offboarding and audit workflows without organisation-wide patient access.", "Advanced enterprise administration remains deliberately outside scope."],
  "13.20": ["Verified", "Self-service quick start, account approval visibility, organisation onboarding, support handoff and non-billing evaluation entitlements are implemented.", "Pricing and payment collection remain unapproved and disabled."],
  "14.01": ["Partial", "Operational duration metrics can now capture review workflow preparation time without clinical data.", "Representative task execution and an approved target threshold are still required."],
  "14.04": ["Partial", "Automated accessibility and behavioural tests cover the new administration and support tasks, with privacy-preserving operational event foundations for task outcomes.", "Representative clinician and family usability sessions against approved success criteria remain outstanding."],
  "15.02": ["Partial", "Non-identifying duration and completion events now support future burden measurement without adding patient analytics.", "A representative baseline cohort, approved measures and product-owner acceptance thresholds remain outstanding."],
};

const parsed = parseCsv(readFileSync(sourcePath, "utf8"));
for (const header of ["Goal D classification", "Goal D rationale", "Goal D evidence"]) if (!parsed.headers.includes(header)) parsed.headers.push(header);
const delta = [];
for (const record of parsed.records) {
  const disposition = dispositions[record.ID];
  if (disposition) {
    const previous = record["Reconciled status"];
    record["Reconciled status"] = disposition[0];
    record["Goal D classification"] = disposition[0];
    record["Goal D rationale"] = `${disposition[1]} Remaining dependency: ${disposition[2]}`;
    record["Goal D evidence"] = evidence;
    delta.push({ ID: record.ID, Feature: record.Feature, "Previous status": previous, "Goal D status": disposition[0], "Implemented disposition": disposition[1], "Remaining dependency": disposition[2], Evidence: evidence });
  } else {
    record["Goal D classification"] = "Out of Goal D scope, governed disposition retained";
    record["Goal D rationale"] = "Goal D introduced no executed evidence requiring a status change for this requirement.";
    record["Goal D evidence"] = record["Goal C evidence"] || record["Goal B evidence"] || record["Goal A evidence"] || record["Repository evidence"];
  }
}
if (parsed.records.length !== 269) throw new Error(`Expected 269 benchmark rows, found ${parsed.records.length}`);

const open = parsed.records.filter((record) => !["Verified", "Excluded"].includes(record["Reconciled status"]));
const backlog = open.map((record) => ({
  ID: record.ID,
  Domain: record.Domain,
  Feature: record.Feature,
  Status: record["Reconciled status"],
  "Exact missing acceptance criteria": exactMissing(record),
  "Further engineering independently achievable": independentEngineering(record),
  "Specific external or specialist dependency": record["Outstanding dependency"] || "The recorded requirement-specific approval or evidence is not yet available.",
  "Evidence supporting dependency": record["Goal D evidence"] || record["Goal C evidence"] || record["Repository evidence"],
  "Required product owner action": ownerAction(record),
  "Recommended sequence": sequence(record),
}));

writeFileSync(sourcePath, serialize(parsed.headers, parsed.records));
writeFileSync(deltaPath, serialize(["ID","Feature","Previous status","Goal D status","Implemented disposition","Remaining dependency","Evidence"], delta));
writeFileSync(backlogPath, serialize(["ID","Domain","Feature","Status","Exact missing acceptance criteria","Further engineering independently achievable","Specific external or specialist dependency","Evidence supporting dependency","Required product owner action","Recommended sequence"], backlog));
const counts = Object.fromEntries(Object.entries(Object.groupBy(parsed.records, (record) => record["Reconciled status"])).map(([status, rows]) => [status, rows.length]));
console.log(JSON.stringify({ rows: parsed.records.length, changed: delta.length, remaining: backlog.length, counts }, null, 2));

function exactMissing(record) {
  const dependency = record["Outstanding dependency"] || "Requirement-specific approval and acceptance evidence";
  if (record["Reconciled status"] === "Decision required") return `A product or specialist decision must select and document the accepted implementation boundary for ${record.Feature}. Current unresolved inputs: ${dependency}`;
  if (record["Reconciled status"] === "Blocked") return `The implemented product cannot complete ${record.Feature} until the named access or authority blocker is removed. Blocker: ${dependency}`;
  if (record["Reconciled status"] === "Deferred") return `Implementation remains intentionally unauthorised. Completion requires explicit authorisation, an approved user need and acceptance criteria for ${record.Feature}. Current dependency: ${dependency}`;
  return `Acceptance remains incomplete until the following feature-specific evidence or capability is present: ${dependency}`;
}
function independentEngineering(record) {
  if (["Decision required", "Blocked", "Deferred"].includes(record["Reconciled status"])) return "No. Engineering must wait for the recorded decision, access grant or explicit authorisation.";
  if (/authoritative|licen|rights|clinical approval|specialist|partner|HealthLink|provider|legal|privacy|regulatory|sender|recipient|Cloudflare|owner/i.test(record["Outstanding dependency"] ?? "")) return "No further safe independent implementation closes acceptance. Existing foundations can be extended after the named external input is supplied.";
  return "Yes, after the specific acceptance input is approved. Remaining work is bounded and should be verified in an isolated synthetic environment.";
}
function ownerAction(record) {
  const feature = record.Feature;
  const dependency = record["Outstanding dependency"] || "recorded acceptance dependency";
  if (record.ID === "10.18") return "Grant or arrange Cloudflare DNS zone authority for monitor.threadline.com.au, then authorise domain verification without changing the frozen Worker.";
  if (/instrument|RCADS|SDQ|ADHD|side-effect|questionnaire|centile|reference|mood|anxiety|cardiac|cardiovascular|symptom|response considerations/i.test(feature)) return `Appoint the appropriate clinical or psychometric reviewer and secure the authoritative content, method and rights described here: ${dependency}`;
  if (/HealthLink|SmartForms|FHIR|SNAP|messag|integration|terminology|Contribute|Interact|Inform/i.test(feature)) return `Provide or authorise the named partner agreement, specification, terminology access or sandbox: ${dependency}`;
  if (/privacy|residency|encrypted|regulatory|safety|consent/i.test(feature)) return `Appoint the accountable specialist and approve the documented legal, privacy, regulatory or safety determination: ${dependency}`;
  if (/accessibility|usability|task|burden|time to prepare/i.test(feature)) return `Approve representative evaluation participants, success thresholds and specialist validation for ${feature}.`;
  if (/SMS|email delivery/i.test(feature)) return `Authorise named synthetic test recipients and complete the provider configuration or sender verification described here: ${dependency}`;
  if (record["Reconciled status"] === "Deferred") return `Explicitly authorise ${feature} only if the product need remains valid, then approve bounded acceptance criteria.`;
  return `Resolve and approve the feature-specific dependency for ${feature}: ${dependency}`;
}
function sequence(record) {
  if (/safety|privacy|regulatory|consent|encrypted|residency/i.test(`${record.Feature} ${record.Domain}`)) return "1. Governance and release-critical decisions";
  if (/instrument|ADHD|RCADS|SDQ|centile|reference|clinical|mood|anxiety|cardiac|side-effect/i.test(record.Feature)) return "2. Clinical, psychometric and licensing completion";
  if (/accessibility|usability|task|burden|training|support|monitoring|continuity|analytics|email|SMS/i.test(record.Feature)) return "3. Operational and representative validation";
  if (/HealthLink|SmartForms|FHIR|SNAP|integration|messag|terminology|Contribute|Interact|Inform/i.test(record.Feature)) return "4. Authorised partner validation";
  return "5. Explicitly authorised deferred or commercial work";
}
