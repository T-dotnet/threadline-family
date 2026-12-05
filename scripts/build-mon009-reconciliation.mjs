import fs from "node:fs/promises";
import path from "node:path";

const source = process.argv[2];
const outputDirectory = process.argv[3];
if (!source || !outputDirectory) throw new Error("Use: node scripts/build-mon009-reconciliation.mjs <benchmark.csv> <output-directory>");

function parseCsv(text) {
  const rows = []; let row = []; let field = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"') quoted = true;
    else if (character === ",") { row.push(field); field = ""; }
    else if (character === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += character;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  const headers = rows.shift().map((value) => value.replace(/^\uFEFF/, ""));
  return { headers, rows: rows.filter((values) => values.some(Boolean)).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]))) };
}

function csvValue(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function serialise(rows, headers) {
  return `${[headers.join(","), ...rows.map((row) => headers.map((header) => csvValue(row[header])).join(","))].join("\r\n")}\r\n`;
}

const input = parseCsv(await fs.readFile(source, "utf8"));
const updates = {
  "01.06": {
    implementation_status: "The direct SNAP-5 ecosystem connection, consent, provenance and response-only transfer are implemented. Six current SNAP-5 form definitions were inspected read-only and remain provisional without scoring methodologies.",
    verification_status: "The genuine hosted 32-check integration previously passed. MON-009 independently verified six provisional definitions, 132 total items and no scoring block in the source definitions. This does not verify the SNAP-5 clinical instrument for Monitor scoring.",
    remaining_work: "Obtain the authoritative signed SNAP-5 instrument versions, scoring methodology, thresholds if any, evaluation-use permission and clinical approval. Re-run definition and integration acceptance without combining SNAP-5 with SWAN.",
    dependencies: "SNAP-5 scientific owner, rights holder, clinical review and authoritative versioned scoring source.",
    recommended_next_action: "Keep the existing response-only integration available. Activate SNAP-5 measurement scoring only after authoritative methodology and evaluation-use approval are recorded.",
    supporting_evidence: "docs/governance/SNAP5_READINESS_MANIFEST.json; Goal D3B hosted acceptance evidence; scripts/inspect-snap5-readiness.mjs"
  },
  "03.12": {
    implementation_status: "RCADS-25 Youth and Caregiver definitions can now be built from UCLA authoritative FHIR sources outside Git. The instrument-independent engine supports explicit missingness, UCLA proration limits, separate raw and T-scores, explicit US grade-band and published norm-group selection, persistent provenance and separate child and parent trajectories.",
    verification_status: "Eight focused TypeScript tests passed. Ten database privilege and scoring assertions passed. The restricted package validated 25 items per form, 20 norm tables and six reference checks including UCLA's published Youth boys grades 7-8 depression example. No hosted activation has occurred.",
    remaining_work: "Record the final evaluation-use and safeguarding approval, review restricted package custody, apply the additive migration in a future isolated candidate, load the two inactive definitions, activate only for synthetic evaluation and run authenticated youth and caregiver journeys.",
    dependencies: "Product-owner scope confirmation under UCLA request 810, clinical safeguarding review, restricted-content deployment control and hosted acceptance.",
    recommended_next_action: "Use the MON-009 branch in the final integration candidate after Dan and Ken feedback. Run a controlled isolated activation and authenticated acceptance before any primary promotion.",
    supporting_evidence: "src/domain/rcads25.ts; supabase/migrations/20261201000100_mon009_rcads25_scoring.sql; test/rcads25.test.ts; supabase/tests/mon009_rcads25.sql; MON_009_INSTRUMENT_IMPLEMENTATION_EVIDENCE.md"
  },
  "07.12": {
    implementation_status: "RCADS-25 Youth and Caregiver technical support is implemented locally with separate informants, raw scores, T-scores and calculation provenance. No automated clinical interpretation, threshold, alert or diagnosis is generated.",
    verification_status: "Local scoring, missingness, norm selection and database privilege checks passed. Clinical interpretation and safeguarding remain unapproved, and the instrument is not hosted or active.",
    remaining_work: "Clinical review must approve use, response pathways and safeguarding before activation. Hosted synthetic acceptance remains required.",
    dependencies: "Clinical owner, safeguarding pathway, UCLA evaluation-use scope and hosted acceptance.",
    recommended_next_action: "Retain neutral longitudinal presentation and require clinician review of responses. Do not add automated risk interpretation.",
    supporting_evidence: "MON_009_CLINICAL_DESIGN_DECISIONS_FOR_DAVE.md; MON_009_INSTRUMENT_IMPLEMENTATION_EVIDENCE.md"
  },
  "13.10": {
    remaining_work: "Execute the already prepared controlled alert and recovery test only after confirming a non-disruptive window and approved support-inbox observation. Preserve the MON-004 evaluation candidate.",
    recommended_next_action: "Run one controlled dependency-aware health alert and recovery test after Dan and Ken finish their current sessions, without changing the application deployment.",
    supporting_evidence: "MON_008_UPTIME_MONITORING_EVIDENCE.md; MON_009_OPERATIONAL_READINESS_UPDATE.md"
  },
  "14.13": {
    implementation_status: "UCLA request 810 and the authoritative FHIR and scoring sources support a controlled restricted-content implementation for private synthetic evaluation. Content and norm values remain outside Git. Commercial distribution remains prohibited under UCLA's published terms.",
    verification_status: "Source hashes, structure, item counts, norm table dimensions and six reference values were independently checked. Permission scope for external expert access, longitudinal product use and any later commercial supply remains a human licensing determination.",
    remaining_work: "Record a concise owner or legal determination that the intended private expert evaluation is within request 810. Obtain separate permission before any use outside that boundary.",
    dependencies: "UCLA permission correspondence, product owner or legal review and future commercial permission.",
    recommended_next_action: "Approve private synthetic expert evaluation only if the retained request 810 correspondence clearly covers the planned reviewer access. Otherwise seek UCLA clarification before activation.",
    supporting_evidence: "docs/governance/INSTRUMENT_PROVENANCE_AND_LICENSING_AUDIT.md; MON_009_INSTRUMENT_IMPLEMENTATION_EVIDENCE.md; UCLA official permissions and scoring pages"
  }
};

for (const row of input.rows) {
  if (updates[row.requirement_id]) Object.assign(row, updates[row.requirement_id], { reconciled_as_of: "2026-12-01" });
}
const outstanding = input.rows.filter(({ reconciled_status }) => !["Verified", "Excluded"].includes(reconciled_status));
const counts = Object.fromEntries([...new Set(input.rows.map(({ reconciled_status }) => reconciled_status))].map((status) => [status, input.rows.filter((row) => row.reconciled_status === status).length]));
await fs.mkdir(outputDirectory, { recursive: true });
await fs.writeFile(path.join(outputDirectory, "MON_009_UPDATED_269_REQUIREMENT_BENCHMARK.csv"), serialise(input.rows, input.headers));
await fs.writeFile(path.join(outputDirectory, "MON_009_OUTSTANDING_WORK_REGISTER.csv"), serialise(outstanding, input.headers));
await fs.writeFile(path.join(outputDirectory, "MON_009_BENCHMARK_SUMMARY.json"), `${JSON.stringify({ reconciledAsOf: "2026-12-01", rowCount: input.rows.length, outstandingCount: outstanding.length, counts, statusChanges: 0 }, null, 2)}\n`);
console.log(JSON.stringify({ rowCount: input.rows.length, outstandingCount: outstanding.length, counts }));
