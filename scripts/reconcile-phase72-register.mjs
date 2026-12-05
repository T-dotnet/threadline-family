import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const registerPath = "docs/strategy/FEATURE_RECONCILIATION.csv";
const baseline = execFileSync("git", ["show", `HEAD:${registerPath}`], { encoding: "utf8" });
const rows = parseCsv(baseline);
if (rows.length !== 269) throw new Error(`Expected 269 requirements, found ${rows.length}`);

const categories = new Map();
assign("Engineering work that can be completed now", [
  "01.04","01.07","01.11","02.01","02.11","09.12","09.16","09.17","10.02","10.05","10.07","10.12",
  "12.03","12.04","12.06","12.10","13.05","13.06","13.07","13.08","13.09","13.10","13.14","13.15","13.16",
  "14.03","14.05","14.10","14.11","15.01","15.03","15.06","15.07","15.08","15.20","15.21",
]);
assign("UX refinement", ["04.12","06.16","06.17","07.05","07.08","07.09","07.10","07.11","07.12","07.13","07.16","10.13","14.01","14.04","14.06","14.07"]);
assign("Clinical or psychometric release dependency", [
  "01.12","02.04","02.06","02.09","05.01","05.05","05.07","05.08","05.09","05.10","05.11","05.15","05.16","05.17","05.18",
  "06.12","06.13","06.14","06.15","08.10","09.09","10.17","11.10","12.07","12.13","12.14","14.02","15.12","15.13",
]);
assign("Instrument licensing dependency", ["03.05","03.06","03.09","03.12","03.13","03.15","04.05","04.14","14.13"]);
assign("External integration dependency", ["01.06","09.02","09.13","09.14","09.15","11.15","12.11","12.12","13.03","13.04","14.14","15.05","15.09","15.16","15.17","15.18","15.19"]);
assign("Deliberately deferred functionality", ["10.14","13.11","13.12","13.13","13.18"]);
assign("Deliberately excluded functionality", ["04.17","11.06"]);
assign("Duplicate or overlapping requirement", ["13.17","14.15","15.02"]);

const updates = {
  "01.04": "Phase 7.1 now verifies persistent clinician-created and family-created synthetic child records.",
  "01.07": "Phase 7.1 lets a new family begin independent monitoring without Navigator or a confirmed diagnosis.",
  "02.01": "The action-oriented clinician home shows due reviews, pending requests, received measures and recent activity.",
  "02.11": "Patient-scoped clinician invitations now give an approved incoming clinician access to existing history and approved reports.",
  "09.16": "Phase 7.2 adds an authorised, versioned structured export with identity, provenance, original responses, reports and a manifest.",
  "09.17": "Phase 6 exact patient matching, preview snapshots and mismatch rejection satisfy the synthetic boundary.",
  "10.05": "Phase 7.1 adds multiple patient-scoped clinicians plus invitation acceptance, cancellation and relationship revocation.",
  "12.04": "Dated reviews, timeline events, request delivery, report delivery and communication attempts form a scoped contact history without a general inbox.",
  "12.06": "The integrated review bundle supports edit, preview and one approval action while preserving separate sharing.",
  "12.10": "Versioned monitoring profiles and plan versions provide ADHD defaults with recorded clinician overrides and no workflow designer.",
  "13.05": "Phase 7.2 structured export includes persistent records, provenance, reports, source identifiers and a document manifest with audited access.",
  "13.06": "Phase 6 imports verify preview, exact match, checksum, idempotency, rejection and audit without silent overwrite.",
  "13.09": "The Phase 7.2 continuity runbook records dependency failures, fallback, restoration, ownership gaps and a synthetic tabletop procedure.",
  "13.14": "The maintained residency inventory covers database, authentication, Worker, backups, communications, AI, logs and remaining approvals.",
  "13.15": "Phase 7.2 provides concise role-specific onboarding and synthetic walkthrough guidance.",
  "14.05": "The synthetic cycle reuses imported baseline evidence in review snapshots, reports and the next plan without re-entry; duplicate imports are idempotent.",
  "14.10": "The aggregated live journey verifies Priya from imported baseline through collection, treatment context, review, report and next requests across persistent roles.",
  "14.11": "The engine preserves instrument identity, definition hash, scoring version and compatibility boundaries without combining incompatible versions.",
  "14.14": "Phase 6 adapters fail independently, keep Monitor standalone and make every synthetic transport boundary explicit.",
  "14.15": "The patient-scoped export provides stable source IDs, original versions, sharing authority and separate infrastructure suitable for future family portability.",
  "15.01": "Phase 7.2 records affected navigation, added inputs, simpler alternatives and progressive-disclosure decisions.",
  "15.03": "Automated branding checks and refreshed desktop and mobile screenshots verify the official standalone logo and common icon treatment.",
  "15.06": "Measurement Exchange 1.0 verifies definition hash, scoring provenance and instrument identity while explicitly separating SWAN from SNAP-5.",
  "15.07": "Phase 6 rejects missing scope, invalid manifests, patient mismatch and unsupported versions, then audits successful previewed imports.",
  "15.08": "Phase 6 duplicate transfer is idempotent, corrected source items retain supersession lineage and historical baselines are separately confirmed.",
  "15.20": "Synthetic failure, acknowledgement, retry and duplicate tests show that unavailable external transport does not block standalone care or silently lose state.",
  "15.21": "Phase reports now map requirement evidence, simplicity, governance, dependencies and decisions to S, N, R and I.",
};

const evidence = "supabase/migrations/20261126002300_phase71_account_lifecycle.sql; supabase/migrations/20261126002400_phase72_structured_export.sql; scripts/test-live-phase71.mjs; docs/reports/PHASE_7_1_COMPLETION_REPORT.md; docs/reports/PHASE_7_2_COMPLETION_REPORT.md";
const auditRows = [];
for (const row of rows) {
  const startingStatus = row["Reconciled status"];
  if (!['Partial','Not started'].includes(startingStatus)) {
    row["Phase 7.2 classification"] ||= "Existing disposition retained";
    row["Phase 7.2 rationale"] ||= "No Partial or Not started classification was required at the Phase 7.2 baseline.";
    continue;
  }
  const classification = categories.get(row.ID);
  if (!classification) throw new Error(`Missing Phase 7.2 classification for ${row.ID} ${row.Feature}`);
  const completion = updates[row.ID];
  row["Phase 7.2 classification"] = classification;
  row["Phase 7.2 rationale"] = completion ?? rationale(classification, row);
  if (completion) {
    row["Reconciled status"] = "Verified";
    row["Repository evidence"] = `${row["Repository evidence"]}; ${evidence}`;
    row["Proposed sequencing"] = "Retain the verified synthetic-demonstrator capability and preserve its release gates.";
    row["Outstanding dependency"] = "No engineering dependency remains inside the synthetic-demonstrator boundary. Clinical release and external interfaces remain separately gated where applicable.";
    row["Reconciled on"] = "2026-11-26";
    row["Code baseline commit"] = "phase-7.2";
  }
  auditRows.push({ ID: row.ID, Domain: row.Domain, Feature: row.Feature, "Starting status": startingStatus, "Phase 7.2 classification": classification, "Updated status": row["Reconciled status"], "Row-level explanation": row["Phase 7.2 rationale"] });
}

if (auditRows.length !== 117) throw new Error(`Expected 117 Partial or Not started rows, classified ${auditRows.length}`);
writeFileSync(registerPath, toCsv(rows), "utf8");
writeFileSync("docs/reports/PHASE_7_2_REQUIREMENT_CLASSIFICATION.csv", toCsv(auditRows), "utf8");
const counts = Object.groupBy(rows, (row) => row["Reconciled status"]);
console.log(JSON.stringify({ classified: auditRows.length, statuses: Object.fromEntries(Object.entries(counts).map(([key, values]) => [key, values.length])), classifications: Object.fromEntries(Object.entries(Object.groupBy(auditRows, (row) => row["Phase 7.2 classification"])).map(([key, values]) => [key, values.length])) }, null, 2));

function assign(category, ids) {
  for (const id of ids) {
    if (categories.has(id) && categories.get(id) !== category) throw new Error(`Duplicate classification for ${id}: ${categories.get(id)} and ${category}`);
    categories.set(id, category);
  }
}
function rationale(category, row) {
  const dependency = row["Outstanding dependency"] || "The current acceptance boundary remains outstanding.";
  const lead = {
    "Engineering work that can be completed now": "A bounded engineering foundation or implementation task remains and can proceed without changing product scope.",
    "UX refinement": "The core data or workflow foundation exists, but usability, accessibility or visual presentation still needs evidence-backed refinement.",
    "Clinical or psychometric release dependency": "Further completion requires approved clinical ownership, protocol content, safety review or psychometric methodology and must not be inferred by engineering.",
    "Instrument licensing dependency": "Questionnaire content or scoring cannot progress until authoritative definitions and reproduction, scoring and commercial permissions are confirmed.",
    "External integration dependency": "The internal boundary is retained, but completion depends on an authorised external interface, partner agreement, directory, sender identity or compliance process.",
    "Deliberately deferred functionality": "This remains outside the authorised Phase 7.2 implementation sequence and is retained transparently for a later release gate.",
    "Deliberately excluded functionality": "This would broaden Monitor beyond focused measurement-based care or duplicate a broader assessment or inbox product, so the exclusion remains deliberate.",
    "Duplicate or overlapping requirement": "The acceptance intent overlaps a separately preserved requirement and should be verified through the same evidence without deleting either identifier.",
  }[category];
  return `${lead} ${dependency}`;
}
function parseCsv(text) {
  const records=[]; let row=[]; let field=""; let quoted=false;
  for(let i=0;i<text.length;i+=1){const char=text[i];if(quoted&&char==='"'&&text[i+1]==='"'){field+='"';i+=1;}else if(char==='"')quoted=!quoted;else if(char===','&&!quoted){row.push(field);field="";}else if((char==='\n'||char==='\r')&&!quoted){if(char==='\r'&&text[i+1]==='\n')i+=1;row.push(field);if(row.some(Boolean))records.push(row);row=[];field="";}else field+=char;}
  if(field||row.length){row.push(field);records.push(row);} const [headers,...values]=records; return values.map((items)=>Object.fromEntries(headers.map((header,index)=>[header.replace(/^\uFEFF/,""),items[index]??""])));
}
function toCsv(records) { const headers=Object.keys(records[0]); const quote=(value)=>{const text=String(value??"");return /[",\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;}; return [headers.map(quote).join(','),...records.map((record)=>headers.map((header)=>quote(record[header])).join(','))].join('\n')+'\n'; }
