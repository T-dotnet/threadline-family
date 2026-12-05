import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const source = resolve("docs/reports/mon011/MON_011_UPDATED_269_REQUIREMENT_BENCHMARK.csv");
const output = resolve("docs/reports/mon012/MON_012_UPDATED_269_REQUIREMENT_BENCHMARK.csv");
const summaryOutput = resolve("docs/reports/mon012/MON_012_DEMONSTRATOR_STATUS.json");

const clinicalDecisionBoundary = new Set(["03.05", "03.06", "03.09", "03.11", "03.13", "03.15", "05.18", "06.09", "06.11", "07.04"]);
const productionAssuranceBoundary = new Set(["10.11", "10.12", "10.13", "10.14", "12.11", "13.09", "13.10", "13.11", "13.12", "13.13", "13.16", "14.01", "14.04", "15.02", "15.09", "15.19"]);

const rows = parseCsv(await readFile(source, "utf8"));
if (rows.length !== 269) throw new Error(`Expected 269 canonical requirements, received ${rows.length}.`);
for (const row of rows) {
  const id = row.requirement_id;
  if (row.reconciled_status === "Verified") {
    Object.assign(row, {
      demonstrator_applicability: "Applicable authorised demonstrator function",
      demonstrator_functional_status: "Functionally complete and verified",
      mon012_evidence: "Canonical executed evidence retained; cumulative application, database, security and hosted regression rerun for MON-012.",
      remaining_demonstrator_action: "None. Preserve the release boundary and reverify after material change.",
    });
  } else if (id === "04.05") {
    Object.assign(row, {
      demonstrator_applicability: "Applicable authorised demonstrator function",
      demonstrator_functional_status: "Functionally complete and hosted-verified",
      mon012_evidence: "Hosted synthetic RCADS-25 Youth invitation enforced guardian authority, assent, sharing acknowledgement, autosave, resume, one-use submission, 25 explicit responses, clinician-only visibility and raw/T-score provenance.",
      remaining_demonstrator_action: "No technical demonstrator action. Canonical status remains Partial pending qualified clinical acceptance of youth participation and safeguarding.",
    });
  } else if (row.reconciled_status === "Excluded") {
    Object.assign(row, {
      demonstrator_applicability: "Approved exclusion",
      demonstrator_functional_status: "Outside the authorised denominator",
      mon012_evidence: "Approved canonical exclusion preserved.",
      remaining_demonstrator_action: "None while the exclusion remains approved.",
    });
  } else if (row.reconciled_status === "Deferred") {
    Object.assign(row, {
      demonstrator_applicability: "Approved deferral",
      demonstrator_functional_status: "Outside the authorised denominator",
      mon012_evidence: "Approved deferral and existing technical foundation preserved.",
      remaining_demonstrator_action: "Resume only through a separately authorised future assignment.",
    });
  } else if (clinicalDecisionBoundary.has(id)) {
    Object.assign(row, {
      demonstrator_applicability: "Clinical decision boundary",
      demonstrator_functional_status: "Not counted as an authorised demonstrator function",
      mon012_evidence: "Existing factual pathways remain available without invented thresholds, scoring, clinical interpretation or unlicensed content.",
      remaining_demonstrator_action: "Qualified clinical and product-owner decision required before implementation or formal disposition.",
    });
  } else if (productionAssuranceBoundary.has(id)) {
    Object.assign(row, {
      demonstrator_applicability: "Production, human-assurance or external dependency boundary",
      demonstrator_functional_status: "Not counted as an authorised demonstrator function",
      mon012_evidence: "Technical preparation retained. Private synthetic evaluation does not substitute for qualified review, participant evidence, supplier approval or production assurance.",
      remaining_demonstrator_action: "Complete the named human, external or production release gate before real-patient or commercial use.",
    });
  } else {
    throw new Error(`Unclassified unresolved requirement ${id}.`);
  }
  row.mon012_assessed_on = "2026-12-01";
}

const canonicalCounts = Object.fromEntries([...new Set(rows.map((row) => row.reconciled_status))].sort().map((status) => [status, rows.filter((row) => row.reconciled_status === status).length]));
const applicable = rows.filter((row) => row.demonstrator_applicability === "Applicable authorised demonstrator function");
const complete = applicable.filter((row) => row.demonstrator_functional_status.includes("Functionally complete"));
const summary = {
  schema: "threadline.monitor.mon012.demonstrator-status/1.0",
  assessedOn: "2026-12-01",
  canonical: { rowCount: rows.length, counts: canonicalCounts, statusDefinitionsChanged: false, scopeChanged: false },
  demonstrator: {
    applicableAuthorisedFunctions: applicable.length,
    functionallyCompleteAndVerified: complete.length,
    completionPercent: Number(((complete.length / applicable.length) * 100).toFixed(2)),
    clinicalDecisionBoundary: rows.filter((row) => row.demonstrator_applicability === "Clinical decision boundary").length,
    productionHumanOrExternalBoundary: rows.filter((row) => row.demonstrator_applicability === "Production, human-assurance or external dependency boundary").length,
    approvedDeferrals: rows.filter((row) => row.demonstrator_applicability === "Approved deferral").length,
    approvedExclusions: rows.filter((row) => row.demonstrator_applicability === "Approved exclusion").length,
  },
  statement: "The authorised private synthetic demonstrator is functionally complete for all applicable functions. Canonical commercial and clinical release gates remain unchanged.",
};
if (applicable.length !== 204 || complete.length !== 204) throw new Error(`Expected 204 of 204 applicable functions, received ${complete.length} of ${applicable.length}.`);
await mkdir(dirname(output), { recursive: true });
await writeFile(output, toCsv(rows));
await writeFile(summaryOutput, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ rows: rows.length, canonicalCounts, demonstrator: summary.demonstrator }));

function parseCsv(text) {
  const records = [];
  let field = "", record = [], quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"') quoted = true;
    else if (character === ",") { record.push(field); field = ""; }
    else if (character === "\n") { record.push(field.replace(/\r$/, "")); records.push(record); record = []; field = ""; }
    else field += character;
  }
  if (field.length || record.length) { record.push(field.replace(/\r$/, "")); records.push(record); }
  const headers = records.shift();
  return records.filter((item) => item.some(Boolean)).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

function toCsv(items) {
  const headers = Object.keys(items[0]);
  const escape = (value) => { const text = String(value ?? ""); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
  return `${[headers, ...items.map((item) => headers.map((header) => item[header]))].map((record) => record.map(escape).join(",")).join("\r\n")}\r\n`;
}
