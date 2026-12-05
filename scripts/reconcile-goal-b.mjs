import { readFileSync, writeFileSync } from "node:fs";

const sourcePath = new URL("../docs/strategy/FEATURE_RECONCILIATION.csv", import.meta.url);
const deltaPath = new URL("../docs/reports/GOAL_B_BENCHMARK_DELTA.csv", import.meta.url);

function parseCsv(text) {
  const rows = []; let row = []; let field = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += char;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  const headers = rows.shift();
  return { headers, records: rows.filter((values) => values.some(Boolean)).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]))) };
}

function csvCell(value) { const text = String(value ?? ""); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
function serialize(headers, records) { return `${headers.map(csvCell).join(",")}\r\n${records.map((record) => headers.map((header) => csvCell(record[header])).join(",")).join("\r\n")}\r\n`; }

const evidence = "supabase/migrations/20261127001200_goal_b_family_clinician_experience.sql; src/app/FamilyClinicianPanels.tsx; src/app/ExternalCollection.tsx; src/app/ClinicalReviewWorkflow.tsx; test/goal-b-family-clinician.test.ts; test/external-collection.test.tsx";
const dispositions = {
  "04.05": ["Partial", "Remote child collection remains disabled pending specialist approval. The generic participation contract now records independent or assisted completion, respondent and assistant attribution, help type and unchanged wording.", "Authorised youth instrument content, age and eligibility rules, assent policy and specialist approval remain required."],
  "04.12": ["Verified", "School holiday and literacy-support context can be recorded, requests can be rescheduled, and assisted completion now preserves the respondent, helper, help type and unchanged wording.", "No remaining engineering dependency for the bounded synthetic-demonstrator criterion."],
  "04.14": ["Partial", "The instrument-independent workflow supports completion during a consultation and now records meaningful assistance context, but instrument-specific approval remains open.", "Approved instrument eligibility and clinical workflow policy remain required."],
  "04.17": ["Verified", "Patient-scoped two-way in-app communication supports bounded information requests, clarifications, administration and care coordination with closure and audit records.", "The feature remains intentionally non-urgent, not continuously monitored and without external delivery or triage."],
  "05.18": ["Partial", "A governed, versioned source-linked ADHD medicines resource can be shared with family without reproducing restricted content or making a recommendation.", "Clinical content review and approval of the provisional resource remain required."],
  "09.02": ["Partial", "A controlled primary care update template now prepares a factual clinician-authored draft through the existing approval and immutable artifact architecture.", "Live delivery and specialist approval of the template remain outside the current boundary."],
  "09.03": ["Verified", "Code-controlled versioned templates define included sections and optional appendices without exposing an unrestricted report builder. Existing approval, provenance and immutable artifact controls are retained.", "Clinical approval remains a release gate for each provisional template, not an engineering gap in template control."],
  "09.08": ["Partial", "A controlled discharge summary template can prepare, edit, approve, version and download a factual draft from a clinical review.", "Clinical and legal approval of the provisional discharge content remains required."],
  "09.09": ["Partial", "Clinicians can share governed links to authoritative ADHD, medicines and mental health resources with source, version, review status, applicability and sharing permissions.", "The seeded resources remain provisional pending clinical review."],
  "11.06": ["Partial", "A controlled school monitoring summary can organise teacher contributions, school context, reported functioning and agreed supports within the MBC scope.", "A full school assessment remains outside Monitor's scope and no diagnostic or educational classification is produced."],
  "11.10": ["Verified", "A controlled diagnostic background summary prepares clinician-authored reported history, assessment coverage, diagnosis history, co-occurring information and source limitations without performing diagnosis.", "Clinical approval of the provisional template remains a release gate."],
  "11.15": ["Partial", "Controlled school monitoring and primary care update documents now use the existing approval, provenance and access architecture.", "Live external delivery and final audience-specific clinical approval remain outstanding."],
  "12.07": ["Verified", "Clinicians can choose between versioned standard and focused follow-up workflows, with review-type applicability and provisional status retained in audit provenance.", "Clinical approval of schedule content remains separate from the implemented reusable workflow capability."],
  "12.11": ["Partial", "Existing SMS preferences, scheduling, suppression, retry, limits and audit controls remain intact and production delivery remains locked.", "Specific external test recipients and delivery authorisation have not been provided."],
  "12.12": ["Partial", "Existing email templates, scheduling, suppression, retries, history, application limits and provider evidence remain intact and production delivery remains locked.", "Specific external test recipients and delivery authorisation have not been provided."],
  "12.13": ["Verified", "The resource library persists title, description, audience, authoritative source and URL, version, review date and status, applicability, sharing permission, evidence links and audited patient shares.", "Seeded content remains provisional pending clinical review, which is represented explicitly rather than treated as an engineering gap."],
};

const parsed = parseCsv(readFileSync(sourcePath, "utf8"));
for (const header of ["Goal B classification", "Goal B rationale", "Goal B evidence"]) if (!parsed.headers.includes(header)) parsed.headers.push(header);
const delta = [];
for (const record of parsed.records) {
  const disposition = dispositions[record.ID];
  if (disposition) {
    const previous = record["Reconciled status"];
    record["Reconciled status"] = disposition[0];
    record["Goal B classification"] = disposition[0];
    record["Goal B rationale"] = `${disposition[1]} Remaining dependency: ${disposition[2]}`;
    record["Goal B evidence"] = evidence;
    delta.push({ ID: record.ID, Feature: record.Feature, "Previous status": previous, "Goal B status": disposition[0], "Implemented disposition": disposition[1], "Remaining dependency": disposition[2], Evidence: evidence });
  } else {
    record["Goal B classification"] = "Out of Goal B scope, governed disposition retained";
    record["Goal B rationale"] = "Goal B introduced no new executed evidence requiring a status change for this requirement.";
    record["Goal B evidence"] = record["Goal A evidence"] || record["Phase 7.5G evidence"] || record["Repository evidence"];
  }
}
if (parsed.records.length !== 269) throw new Error(`Expected 269 benchmark rows, found ${parsed.records.length}`);
writeFileSync(sourcePath, serialize(parsed.headers, parsed.records));
const deltaHeaders = ["ID","Feature","Previous status","Goal B status","Implemented disposition","Remaining dependency","Evidence"];
writeFileSync(deltaPath, serialize(deltaHeaders, delta));
console.log(JSON.stringify({ rows: parsed.records.length, changed: delta.length }));
