import { readFileSync, writeFileSync } from "node:fs";

const registerPath="docs/strategy/FEATURE_RECONCILIATION.csv";
const rows=parseCsv(readFileSync(registerPath,"utf8"));
const headers=Object.keys(rows[0]);
for(const header of ["Phase 7.5F classification","Phase 7.5F rationale","Phase 7.5F evidence"])if(!headers.includes(header))headers.push(header);

const completed=new Map([
  ["01.11",["Synthetic PDF and text originals are preserved immutably with checksum, source date, provenance, duplicate prevention, clinician-only retrieval and a 2 MB boundary.","supabase/migrations/20261127000800_phase75f_integrity_and_mbc.sql; src/app/PatientWorkspace.tsx; supabase/tests/phase75f_integrity_and_mbc.sql"]],
  ["02.09",["The existing care view now records and displays other services involved with status, date, source and factual detail.","supabase/migrations/20261127000800_phase75f_integrity_and_mbc.sql; src/app/LongitudinalPanels.tsx; src/domain/review.ts"]],
  ["04.12",["School-holiday and literacy-support context is recorded in the existing care workflow. Existing request rescheduling and assisted child completion cover the operational journey without a new module.","src/app/LongitudinalPanels.tsx; src/app/MeasurementPlanPanel.tsx; src/app/ExternalCollection.tsx; supabase/tests/phase75f_integrity_and_mbc.sql"]],
  ["05.05",["A clinician can record a dated stopped medication event with reason and source provenance. Historical events remain visible and no stop recommendation is generated.","src/app/LongitudinalPanels.tsx; supabase/migrations/20261126000500_phase4_longitudinal_care.sql; supabase/tests/phase75f_integrity_and_mbc.sql"]],
  ["05.10",["Clinician-reported or family-reported psychoeducation activity can be recorded with date, status and source without generating advice.","supabase/migrations/20261127000800_phase75f_integrity_and_mbc.sql; src/app/LongitudinalPanels.tsx; supabase/tests/phase75f_integrity_and_mbc.sql"]],
  ["05.11",["Parent training offered, planned, completed, declined or not applicable can be recorded with date and source without delivering a programme.","supabase/migrations/20261127000800_phase75f_integrity_and_mbc.sql; src/app/LongitudinalPanels.tsx; supabase/tests/phase75f_integrity_and_mbc.sql"]],
  ["05.15",["Compatible clinician-confirmed ADHD baselines are labelled in ordinary trajectories and compared only across exact instrument, version, scoring, informant and individual-rater identity.","src/domain/longitudinal.ts; src/app/LongitudinalPanels.tsx; test/longitudinal.test.ts"]],
  ["05.16",["Pre-treatment tolerability observations are explicitly labelled and remain distinct from during-treatment observations without causal inference.","src/app/LongitudinalPanels.tsx; src/domain/professional-report.ts; test/longitudinal.test.ts"]],
  ["05.17",["Dated raw vital signs captured before the first recorded medication start are identified as pre-treatment physical records with provenance retained.","src/app/LongitudinalPanels.tsx; src/domain/professional-report.ts; test/professional-report.test.ts"]],
  ["06.16",["Repeated compatible tolerability observations are displayed by symptom and informant, with not-known observations retained but never scored as zero.","src/domain/longitudinal.ts; src/app/LongitudinalPanels.tsx; src/domain/professional-report.ts; test/longitudinal.test.ts"]],
  ["07.05",["Every plotted measurement point exposes the factual medication state and latest dose-change context at its observation date, with explicit non-causality wording.","src/domain/longitudinal.ts; src/app/LongitudinalPanels.tsx; test/longitudinal.test.ts"]],
  ["07.08",["Raw systolic and diastolic measurements render as separate factual longitudinal series without thresholds or interpretation.","src/domain/longitudinal.ts; src/app/LongitudinalPanels.tsx; src/domain/professional-report.ts; test/longitudinal.test.ts"]],
  ["07.09",["Tolerability has a compact categorical visual history with dates, informant separation, individual observations and explicit missing-data handling.","src/domain/longitudinal.ts; src/app/LongitudinalPanels.tsx; src/domain/professional-report.ts; test/longitudinal.test.ts"]],
  ["07.16",["Latest values are compared with the exact compatible clinician-confirmed baseline and show date and numeric difference without combining incompatible series.","src/domain/longitudinal.ts; src/app/LongitudinalPanels.tsx; test/longitudinal.test.ts"]],
  ["12.14",["Preserved originals require a bounded category and retain source filename, date, checksum, provenance and clinician-only download controls.","supabase/migrations/20261127000800_phase75f_integrity_and_mbc.sql; src/app/PatientWorkspace.tsx; supabase/tests/phase75f_integrity_and_mbc.sql"]],
  ["13.07",["Account closure preserves record custody for every patient relationship, revokes recipient grants, and records retention or administrative-hold disposition without silent deletion.","supabase/migrations/20261127000800_phase75f_integrity_and_mbc.sql; supabase/tests/phase75f_integrity_and_mbc.sql; docs/operations/PHASE_7_5_BACKUP_AND_RESTORATION_PLAN.md"]],
  ["14.02",["Clinician-configured height, weight, blood-pressure and heart-rate requirements show recorded, outstanding or not-scheduled status using persisted requirements.","supabase/migrations/20261127000800_phase75f_integrity_and_mbc.sql; src/app/LongitudinalPanels.tsx; supabase/tests/phase75f_integrity_and_mbc.sql"]],
  ["14.07",["Scoped teacher links open only the requested form without a portal. Child assent, sharing acknowledgement and assisted completion are recorded, while family users retain authenticated patient-scoped access.","src/app/ExternalCollection.tsx; supabase/migrations/20261127000800_phase75f_integrity_and_mbc.sql; test/external-collection.test.tsx; supabase/tests/phase75f_integrity_and_mbc.sql"]],
]);

for(const row of rows){
  if(completed.has(row.ID)){
    const [rationale,evidence]=completed.get(row.ID);
    row["Reconciled status"]="Verified";
    row["Phase 7.5F classification"]="Implemented and behaviourally verified within the synthetic demonstrator boundary";
    row["Phase 7.5F rationale"]=rationale;
    row["Phase 7.5F evidence"]=evidence;
    row["Repository evidence"]=append(row["Repository evidence"],evidence);
    row["Outstanding dependency"]="No remaining engineering dependency for the stated synthetic-demonstrator acceptance criterion. Production clinical, legal, licensing and release approvals remain separate gates where applicable.";
  }else{
    row["Phase 7.5F classification"]="Existing governed disposition retained";
    row["Phase 7.5F rationale"]="Phase 7.5F found no new executed evidence supporting a status change for this requirement.";
    row["Phase 7.5F evidence"]=row["Phase 7.5D evidence"]||row["Repository evidence"];
  }
  row["Reconciled on"]="2026-11-27";
}

writeFileSync(registerPath,formatCsv(headers,rows));
const deltaHeaders=["ID","Feature","Previous status","Phase 7.5F status","Disposition","Evidence"];
const delta=[...completed].map(([id,[rationale,evidence]])=>{const row=rows.find((item)=>item.ID===id);return {ID:id,Feature:row.Feature,"Previous status":id==="01.11"||id==="04.12"||id==="05.10"||id==="05.11"?"Not started":"Partial","Phase 7.5F status":"Verified",Disposition:rationale,Evidence:evidence};});
writeFileSync("docs/reports/PHASE_7_5F_BENCHMARK_DELTA.csv",formatCsv(deltaHeaders,delta));
const counts=Object.fromEntries([...new Set(rows.map((row)=>row["Reconciled status"]))].sort().map((status)=>[status,rows.filter((row)=>row["Reconciled status"]===status).length]));
console.log(JSON.stringify({rows:rows.length,counts,updated:completed.size},null,2));

function append(left,right){return left?.includes(right)?left:[left,right].filter(Boolean).join("; ");}
function parseCsv(text){const records=[];let row=[],field="",quote=false;for(let index=0;index<text.length;index+=1){const char=text[index];if(quote){if(char==='"'&&text[index+1]==='"'){field+='"';index+=1;}else if(char==='"')quote=false;else field+=char;}else if(char==='"')quote=true;else if(char===','){row.push(field);field="";}else if(char==='\n'){row.push(field.replace(/\r$/, ""));records.push(row);row=[];field="";}else field+=char;}if(field||row.length){row.push(field);records.push(row);}const [headers,...data]=records.filter((record)=>record.some(Boolean));return data.map((record)=>Object.fromEntries(headers.map((header,index)=>[header,record[index]??""])));}
function formatCsv(headers,items){return `${headers.map(escape).join(",")}\n${items.map((item)=>headers.map((header)=>escape(item[header]??"")).join(",")).join("\n")}\n`;}
function escape(value){const text=String(value);return /[",\n\r]/.test(text)?`"${text.replaceAll('"','""')}"`:text;}
