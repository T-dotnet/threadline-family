import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const sourcePath = resolve(root, "docs/reports/mon009/MON_009_UPDATED_269_REQUIREMENT_BENCHMARK.csv");
const outputPath = resolve(root, "docs/reports/mon010/MON_010_UPDATED_269_REQUIREMENT_BENCHMARK.csv");
const outstandingPath = resolve(root, "docs/reports/mon010/MON_010_OUTSTANDING_WORK_REGISTER.csv");
const summaryPath = resolve(root, "docs/reports/mon010/MON_010_BENCHMARK_SUMMARY.json");

function parseCsv(text) {
  const records = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      records.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ""));
    records.push(row);
  }
  const [headers, ...body] = records;
  return body.filter((values) => values.some(Boolean)).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

function cell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function serialise(rows, headers) {
  return `${headers.map(cell).join(",")}\n${rows.map((row) => headers.map((header) => cell(row[header])).join(",")).join("\n")}\n`;
}

const changes = {
  "03.12": {
    implementation_status: "RCADS-25 Youth and Caregiver are fully implemented for bounded private synthetic evaluation: governed plans and requests, autosave and resumption, explicit missingness, authoritative raw and T-score calculation, grade-band norm provenance, separate informant trajectories, clinical review and report facts, audit history and controlled youth participation.",
    verification_status: "Local application, scoring and database tests passed. The disposable end-to-end suite applied all 86 migrations, loaded authoritative restricted definitions outside Git, created two reference children with 12 longitudinal results, exercised actual Youth and Caregiver submissions, and verified family RLS. Hosted integration acceptance remains pending.",
    remaining_work: "Integrate into the final candidate after independent-review findings, apply the additive migration in an isolated synthetic database, load the restricted definitions, activate the synthetic-only catalogue entries, run authenticated hosted journeys and complete clinical expert review before any real-patient use.",
    dependency_category: "Engineering; Independent QA; Clinical",
    responsible_owner: "Codex for final integration, then Ken and clinical experts",
    release_dependency: "Clinical expert evaluation candidate",
    before_private_expert_evaluation: "Essential for the complete demonstrator",
    dependencies: "Final candidate integration, hosted authenticated acceptance and clinical expert evaluation. Licensing is confirmed for the authorised implementation boundary.",
    recommended_next_action: "Integrate the reviewed MON-010 commits into the final candidate, activate only in its isolated synthetic environment and execute the recorded RCADS-25 hosted acceptance plan.",
    supporting_evidence: "src/domain/rcads25.ts; supabase/migrations/20261201000100_mon009_rcads25_scoring.sql; supabase/migrations/20261201000200_mon010_rcads25_complete_evaluation.sql; scripts/verify-rcads25-evaluation-package.mjs; output/mon010/rcads25-end-to-end.json; MON_010_RCADS25_IMPLEMENTATION_AND_VERIFICATION.md",
    demonstrator_readiness: "Implemented and locally verified; pending final-candidate hosted acceptance"
  },
  "04.05": {
    implementation_status: "A governed synthetic youth contribution pathway is implemented for eligible active definitions. It requires current guardian sharing authority, a clinician-issued short-lived single-use link, an immutable child notice, recorded assent, sharing acknowledgement and explicit norm context. Youth responses remain hidden from family accounts and available to the authorised clinical team.",
    verification_status: "Disposable end-to-end and cumulative database tests passed, including notice scope, token use, server scoring, audit and family RLS denial. Hosted authenticated acceptance and clinical safeguarding review remain open.",
    remaining_work: "Complete hosted synthetic acceptance and obtain clinical safeguarding review before any use beyond private synthetic evaluation.",
    dependency_category: "Independent QA; Clinical",
    responsible_owner: "Ken and the appointed clinical safety owner",
    release_dependency: "Clinical expert evaluation candidate",
    before_private_expert_evaluation: "Essential for the complete demonstrator",
    dependencies: "Final candidate integration, hosted acceptance and clinical safeguarding review.",
    recommended_next_action: "Exercise a dedicated youth link in the final isolated candidate and retain the fail-closed synthetic-only and active-definition checks.",
    supporting_evidence: "src/app/ExternalCollection.tsx; src/app/MeasurementPlanPanel.tsx; supabase/migrations/20261201000200_mon010_rcads25_complete_evaluation.sql; output/mon010/rcads25-end-to-end.json",
    demonstrator_readiness: "Implemented and locally verified; pending hosted and clinical review"
  },
  "07.12": {
    implementation_status: "RCADS-25 now provides factual longitudinal mood and anxiety measurement for Youth and Caregiver informants, with raw and T-scores labelled separately, original responses traceable, norm provenance retained and no automated diagnosis, risk threshold or treatment recommendation.",
    verification_status: "Scoring, missingness, informant separation, longitudinal axis configuration, family visibility and clinical review facts passed local tests. Hosted acceptance and clinical review remain open.",
    remaining_work: "Complete hosted synthetic acceptance and clinical review of presentation and response pathways. Do not introduce automated patient-specific interpretation without a separate approved clinical and regulatory change.",
    dependency_category: "Independent QA; Clinical",
    responsible_owner: "Ken and clinical experts",
    release_dependency: "Clinical expert evaluation candidate",
    before_private_expert_evaluation: "Essential for the complete demonstrator",
    dependencies: "Final candidate integration and hosted acceptance.",
    recommended_next_action: "Verify separate Youth and Caregiver histories across trajectories, review and reports in the final isolated candidate.",
    supporting_evidence: "src/domain/longitudinal.ts; src/domain/review.ts; test/longitudinal.test.ts; test/review.test.ts; output/mon010/rcads25-end-to-end.json",
    demonstrator_readiness: "Implemented and locally verified; pending hosted and clinical review"
  },
  "09.13": {
    reconciled_status: "Deferred",
    status_change_from_v1_3: "Partial to Deferred by explicit product-owner sequencing decision",
    remaining_work: "Re-engage HealthLink only during authorised commercial launch preparation, confirm specifications and pricing, establish UAT and complete formal compliance testing.",
    dependency_category: "Commercial; External integration",
    responsible_owner: "Oli",
    release_dependency: "Later commercial launch workstream",
    recommended_next_action: "Retain the tested synthetic secure-messaging adapter and do not activate external transmission.",
    demonstrator_readiness: "Synthetic experience complete; live integration formally deferred"
  },
  "09.14": {
    reconciled_status: "Deferred",
    status_change_from_v1_3: "Partial to Deferred by explicit product-owner sequencing decision",
    remaining_work: "Reopen only when a supported partner interface, agreement, security review and explicit owner approval exist.",
    dependency_category: "Commercial; External integration",
    responsible_owner: "Oli",
    release_dependency: "Later release",
    recommended_next_action: "Preserve the versioned contribution contracts without claiming a live SmartForms integration.",
    demonstrator_readiness: "Formally deferred"
  },
  "10.15": {
    reconciled_status: "Verified",
    status_change_from_v1_3: "Decision required to Verified after product-owner decision",
    implementation_status: "The permanent product policy is recorded: Monitor makes no clinical outcome or effectiveness claim until formal evaluation supports it. Demonstrator evidence distinguishes technical verification from human clinical or usability acceptance.",
    verification_status: "Product-owner decision confirmed in the MON-010 mandate and recorded in the Decision Log and completion evidence.",
    remaining_work: "Apply the policy to every future claim review and obtain qualified clinical and regulatory review before changing it.",
    dependency_category: "None for the current policy",
    responsible_owner: "Oli",
    release_dependency: "Ongoing governance control",
    recommended_next_action: "Retain the no-outcome-claims policy through expert evaluation.",
    supporting_evidence: "docs/governance/DECISION_LOG.md; MON_010_COMPLETION_REPORT.md",
    demonstrator_readiness: "Verified"
  },
  "13.01": {
    reconciled_status: "Deferred",
    status_change_from_v1_3: "Partial to Deferred by explicit product-owner decision",
    remaining_work: "Assess federation only after a validated institutional customer need and separate authorisation.",
    dependency_category: "Commercial",
    responsible_owner: "Oli",
    release_dependency: "Later release",
    recommended_next_action: "Keep genuine independent Supabase authentication and role permissions.",
    demonstrator_readiness: "Formally deferred"
  },
  "13.02": {
    reconciled_status: "Deferred",
    status_change_from_v1_3: "Partial to Deferred by explicit product-owner decision",
    remaining_work: "Investigate licensed external terminology mapping only after a validated integration need and separate authorisation.",
    dependency_category: "Commercial; Licensing",
    responsible_owner: "Oli",
    release_dependency: "Later release",
    recommended_next_action: "Retain versioned internal codes and contracts without claiming external terminology conformance.",
    demonstrator_readiness: "Formally deferred"
  },
  "13.16": {
    implementation_status: "Evaluation support and incident runbooks exist, support@threadline.com.au is monitored and Oliver is the named support and incident owner for private expert evaluation. No deputy is assigned.",
    verification_status: "Owner appointment and the no-deputy boundary are confirmed in the MON-010 mandate. Commercial support hours, escalation staffing and service levels remain unapproved.",
    remaining_work: "Before commercial release, approve operating hours, escalation contacts, cover arrangements and response commitments.",
    dependency_category: "Operational; Commercial",
    responsible_owner: "Oliver for private evaluation; commercial owner unassigned",
    release_dependency: "Partial for expert evaluation; essential for commercial release",
    recommended_next_action: "Use the existing evaluation runbook with Oliver as the sole owner and avoid promising a commercial SLA.",
    demonstrator_readiness: "Ready for private evaluation within the stated single-owner boundary"
  },
  "14.13": {
    reconciled_status: "Verified",
    status_change_from_v1_3: "Partial to Verified after product-owner permission confirmation",
    implementation_status: "The product owner confirms that the necessary RCADS-25 permission has been obtained for the authorised private synthetic implementation. Protected item wording and norm tables remain outside Git and activation remains controlled.",
    verification_status: "Permission confirmation is recorded in the MON-010 mandate. Source hashes, item counts, scoring structure, norm-table dimensions and authoritative examples were independently checked. This does not assert permission for real-patient or commercial distribution beyond the confirmed scope.",
    remaining_work: "Retain the permission evidence and obtain any broader permission required before expanding the authorised use boundary.",
    dependency_category: "None for authorised private synthetic evaluation",
    responsible_owner: "Oli",
    release_dependency: "Verified for private synthetic expert evaluation; broader release remains governed",
    before_private_expert_evaluation: "Satisfied",
    dependencies: "No separate licensing blocker for the authorised implementation. General clinical, security and release gates remain.",
    recommended_next_action: "Maintain restricted-content custody and controlled activation; do not reopen licensing as an implementation blocker.",
    supporting_evidence: "MON-010 product-owner direction; docs/governance/INSTRUMENT_PROVENANCE_AND_LICENSING_AUDIT.md; MON_010_RCADS25_IMPLEMENTATION_AND_VERIFICATION.md",
    demonstrator_readiness: "Verified for the authorised scope"
  }
};

const rows = parseCsv(await readFile(sourcePath, "utf8"));
if (rows.length !== 269) throw new Error(`Expected 269 rows, found ${rows.length}`);
for (const row of rows) {
  Object.assign(row, changes[row.requirement_id] ?? {});
  row.reconciled_as_of = "2026-12-01";
  row.demonstrator_readiness ||= row.reconciled_status === "Verified"
    ? "Existing verified capability retained"
    : row.reconciled_status === "Excluded"
      ? "Outside approved product scope"
      : row.reconciled_status === "Deferred"
        ? "Formally deferred"
        : "Outstanding or governed dependency remains";
}

const headers = [...Object.keys(rows[0]), "demonstrator_readiness"].filter((value, index, all) => all.indexOf(value) === index);
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, serialise(rows, headers), "utf8");

const outstandingHeaders = [
  "requirement_id", "domain", "requirement", "reconciled_status", "demonstrator_readiness", "implementation_status",
  "verification_status", "remaining_work", "dependency_category", "responsible_owner", "release_dependency",
  "dependencies", "recommended_next_action", "supporting_evidence"
];
const outstanding = rows.filter((row) => !["Verified", "Excluded"].includes(row.reconciled_status));
await writeFile(outstandingPath, serialise(outstanding, outstandingHeaders), "utf8");

const counts = Object.fromEntries([...new Set(rows.map((row) => row.reconciled_status))].sort().map((status) => [status, rows.filter((row) => row.reconciled_status === status).length]));
const changed = rows.filter((row) => row.status_change_from_v1_3 !== "None").map((row) => ({ id: row.requirement_id, status: row.reconciled_status, change: row.status_change_from_v1_3 }));
await writeFile(summaryPath, `${JSON.stringify({ reconciledAsOf: "2026-12-01", rowCount: rows.length, outstandingCount: outstanding.length, counts, changed }, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ rowCount: rows.length, outstandingCount: outstanding.length, counts, changed }, null, 2));
