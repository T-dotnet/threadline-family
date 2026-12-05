import { readFileSync, writeFileSync } from "node:fs";

const registerPath = "docs/strategy/FEATURE_RECONCILIATION.csv";
const rows = parseCsv(readFileSync(registerPath, "utf8"));
const headers = Object.keys(rows[0]);
for (const header of ["Phase 7.5G classification", "Phase 7.5G rationale", "Phase 7.5G evidence"]) if (!headers.includes(header)) headers.push(header);

const dispositions = new Map([
  ["04.12", {
    status: "Partial",
    classification: "Bounded support verified; broader requirement remains partial",
    rationale: "School-holiday and literacy-support context, request rescheduling and assisted completion are available. The broader production requirement still needs validated accessibility, burden and school-transition handling evidence, so the prior Phase 7.5F Verified disposition was too broad.",
    evidence: "src/app/LongitudinalPanels.tsx; src/app/MeasurementPlanPanel.tsx; src/app/ExternalCollection.tsx; supabase/tests/phase75f_integrity_and_mbc.sql",
    dependency: "Production accessibility, usability and school-transition evidence remains required.",
  }],
  ["07.16", {
    status: "Verified",
    classification: "Implemented and behaviourally verified within the synthetic demonstrator boundary",
    rationale: "Each comparison selects the latest eligible clinician-confirmed treatment baseline at or before the result date and requires exact instrument, instrument version, scoring key, scoring version, subscale, informant and individual-rater identity. Multiple, revoked, future-dated and incompatible baselines are covered without automatic baseline creation.",
    evidence: "src/domain/longitudinal.ts; test/longitudinal.test.ts; supabase/tests/phase75g_final_corrections.sql",
    dependency: "No remaining engineering dependency for the stated synthetic-demonstrator acceptance criterion. Clinical method and production release approval remain separate gates.",
  }],
  ["10.07", {
    status: "Verified",
    classification: "Implemented and behaviourally verified within the synthetic demonstrator boundary",
    rationale: "A verified family account now accepts a patient-scoped invitation after consent, can withdraw its own care-team access, loses patient access immediately, and leaves the accepted invitation, consent lineage, audit history and unrelated guardian relationships intact.",
    evidence: "supabase/migrations/20261127000900_phase75g_final_corrections.sql; supabase/tests/phase75g_final_corrections.sql; output/phase75g/database-tests.json",
    dependency: "No remaining engineering dependency for the stated synthetic-demonstrator acceptance criterion. Production legal wording and release approval remain separate gates.",
  }],
]);

const delta = [];
for (const row of rows) {
  const prior = row["Reconciled status"];
  const disposition = dispositions.get(row.ID);
  if (disposition) {
    row["Reconciled status"] = disposition.status;
    row["Phase 7.5G classification"] = disposition.classification;
    row["Phase 7.5G rationale"] = disposition.rationale;
    row["Phase 7.5G evidence"] = disposition.evidence;
    row["Repository evidence"] = append(row["Repository evidence"], disposition.evidence);
    row["Outstanding dependency"] = disposition.dependency;
    delta.push({ ID:row.ID, Feature:row.Feature, "Previous status":prior, "Phase 7.5G status":disposition.status, Disposition:disposition.rationale, Evidence:disposition.evidence });
  } else {
    row["Phase 7.5G classification"] = "Existing governed disposition retained";
    row["Phase 7.5G rationale"] = "Phase 7.5G identified no new executed evidence supporting a status change for this requirement.";
    row["Phase 7.5G evidence"] = row["Phase 7.5F evidence"] || row["Repository evidence"];
  }
  row["Reconciled on"] = "2026-11-27";
  row["Code baseline commit"] = "phase-7.5g";
}

writeFileSync(registerPath, formatCsv(headers, rows));
writeFileSync("docs/reports/PHASE_7_5G_BENCHMARK_DELTA.csv", formatCsv(["ID","Feature","Previous status","Phase 7.5G status","Disposition","Evidence"], delta));
const counts = Object.fromEntries([...new Set(rows.map((row)=>row["Reconciled status"]))].sort().map((status)=>[status,rows.filter((row)=>row["Reconciled status"]===status).length]));
if (rows.length !== 269 || counts.Verified !== 140 || counts.Partial !== 47) throw new Error(`Unexpected benchmark reconciliation: ${JSON.stringify({rows:rows.length,counts})}`);
console.log(JSON.stringify({ rows:rows.length, counts, updated:delta.length }, null, 2));

function append(left,right){return left?.includes(right)?left:[left,right].filter(Boolean).join("; ");}
function parseCsv(text){const records=[];let row=[],field="",quote=false;for(let index=0;index<text.length;index+=1){const char=text[index];if(quote){if(char==='"'&&text[index+1]==='"'){field+='"';index+=1;}else if(char==='"')quote=false;else field+=char;}else if(char==='"')quote=true;else if(char===','){row.push(field);field="";}else if(char==='\n'){row.push(field.replace(/\r$/, ""));records.push(row);row=[];field="";}else field+=char;}if(field||row.length){row.push(field);records.push(row);}const [headers,...data]=records.filter((record)=>record.some(Boolean));return data.map((record)=>Object.fromEntries(headers.map((header,index)=>[header,record[index]??""])));}
function formatCsv(headers,items){return `${headers.map(escape).join(",")}\n${items.map((item)=>headers.map((header)=>escape(item[header]??"")).join(",")).join("\n")}\n`;}
function escape(value){const text=String(value);return /[",\n\r]/.test(text)?`"${text.replaceAll('"','""')}"`:text;}
