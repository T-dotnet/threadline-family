import { readFileSync, writeFileSync } from "node:fs";

const registerPath="docs/strategy/FEATURE_RECONCILIATION.csv";
const rows=parseCsv(readFileSync(registerPath,"utf8"));
const headers=Object.keys(rows[0]);
for(const header of ["Goal A classification","Goal A rationale","Goal A evidence"])if(!headers.includes(header))headers.push(header);

const sharedClinicalEvidence="supabase/migrations/20261127001100_goal_a_clinical_functionality.sql; src/app/LongitudinalPanels.tsx; src/domain/review.ts; src/domain/professional-report.ts; test/goal-a-clinical.test.ts; supabase/tests/goal_a_clinical_functionality.sql";
const measurementEvidence="src/domain/instrument.ts; src/app/ExternalCollection.tsx; src/app/MeasurementSession.tsx; test/measurement-engine.test.ts; test/collection.test.ts; test/goal-a-clinical.test.ts";
const growthEvidence="src/domain/growth.ts; worker/growth.ts; supabase/migrations/20261127001100_goal_a_clinical_functionality.sql; test/growth.test.ts; test/goal-a-clinical.test.ts; supabase/tests/goal_a_clinical_functionality.sql";
const tolerabilityEvidence="src/domain/tolerability.ts; src/app/LongitudinalPanels.tsx; src/domain/longitudinal.ts; src/domain/review.ts; src/domain/professional-report.ts; supabase/migrations/20261127001100_goal_a_clinical_functionality.sql; test/goal-a-clinical.test.ts; supabase/tests/goal_a_clinical_functionality.sql";

const dispositions=new Map([
  ["01.12",entry("Verified","The care view now shows explicit recorded and not-recorded coverage for bounded clinical information types and states that this is not diagnostic-criteria coverage.",sharedClinicalEvidence,none())],
  ["02.04",entry("Verified","Approved clinicians can append a confirmed, reported or unknown diagnosis-history fact with date, source snapshot and audit provenance. Monitor does not diagnose.",sharedClinicalEvidence,none())],
  ["02.06",entry("Verified","Compatible scores continue to provide the latest dated symptom result by informant, and clinicians can add a factual structured symptom summary without automated interpretation.",sharedClinicalEvidence,none())],
  ["03.05",entry("Partial","The governed engine and remote collection journey support child informants and versioned scoring, but no authorised youth ADHD definition is activated.",measurementEvidence,"Authoritative youth ADHD content, scoring permission, age rules, assent policy and clinical release approval are required.")],
  ["03.06",entry("Partial","Configured aggregate scoring can produce an ADHD total only when a governed definition explicitly supplies the output. A synthetic technical fixture verifies the workflow.",measurementEvidence,"An authorised instrument definition and approved total-score methodology are required before product activation.")],
  ["03.09",entry("Partial","Configured aggregate scoring can preserve a separate oppositional domain only when a governed definition supplies it. No SNAP-5 or other instrument coverage is inferred.",measurementEvidence,"Authoritative content, applicable rights and an approved scoring methodology are required.")],
  ["03.12",entry("Partial","RCADS-25 remains a governed metadata-only family. The generic engine is technically ready, but questionnaire content and scoring are unavailable in Monitor.",measurementEvidence,"UCLA permission scope, authoritative digital definition, clinical review and release approval remain required.")],
  ["03.13",entry("Partial","SDQ remains a governed metadata-only family. Generic versioned collection, missingness and scoring infrastructure is ready without reproducing restricted content.",measurementEvidence,"Authoritative digital definition, reproduction and scoring rights, clinical review and release approval remain required.")],
  ["03.15",entry("Partial","Threadline structured tolerability is implemented as a versioned factual record and is explicitly not presented as a validated side-effect instrument.",tolerabilityEvidence,"A validated side-effect instrument still requires authoritative content, applicable rights, scoring methodology and clinical approval.")],
  ["04.05",entry("Partial","Remote child contribution, assent acknowledgement, support context and contributor provenance remain implemented through the instrument-independent collection flow.",measurementEvidence,"Activation depends on an authorised age-appropriate definition and approved assent and sharing policy.")],
  ["04.14",entry("Partial","Clinician-assisted collection records the contributor and assistance context through the existing measurement session model.",measurementEvidence,"Instrument-specific eligibility and approved consultation protocol remain required for clinical activation.")],
  ["05.01",entry("Verified","Clinicians can record a dated medication start event and a separate initiation-review fact. No prescription or treatment recommendation is generated.",sharedClinicalEvidence,none())],
  ["05.07",entry("Verified","Clinicians can record a dated medication response review, factual detail and status for later review and reporting without algorithmic recommendations.",sharedClinicalEvidence,none())],
  ["05.08",entry("Verified","The structured review records confirmed, reported or unknown diagnosis status without evaluating diagnostic criteria.",sharedClinicalEvidence,none())],
  ["05.09",entry("Verified","The structured review requires an explicit setting for each impairment record and preserves the factual source without automated diagnostic determination.",sharedClinicalEvidence,none())],
  ["05.12",entry("Partial","A clinician can neutrally record misuse or diversion review completion and factual notes. No risk score, escalation or recommendation is implemented.",sharedClinicalEvidence,"Clinical content, escalation policy, safety review and regulatory assessment remain required.")],
  ["05.13",entry("Partial","A clinician can record cardiac history review status and factual detail. Monitor does not calculate risk or route care.",sharedClinicalEvidence,"Approved cardiac screening content, follow-up policy and clinical safety review remain required.")],
  ["05.14",entry("Partial","A clinician can record that an external cardiovascular examination or related review occurred, with date and provenance.",sharedClinicalEvidence,"Approved examination fields, referral policy and clinical safety review remain required.")],
  ["05.19",entry("Partial","A clinician can confirm the status of an external medication-consent process. The record is not a substitute for prescribing consent.",sharedClinicalEvidence,"The lawful consent workflow, required content, responsible roles and clinical governance require owner and specialist approval.")],
  ["06.07",entry("Partial","A Worker-controlled calculation path now persists height centiles with raw values, pinned dataset checksum, method and provisional configuration provenance.",growthEvidence,"Australian clinical suitability, independent specialist validation and clinical release approval remain required.")],
  ["06.08",entry("Partial","A Worker-controlled calculation path now persists weight centiles with raw values, pinned dataset checksum, method and provisional configuration provenance.",growthEvidence,"Australian clinical suitability, independent specialist validation and clinical release approval remain required.")],
  ["06.09",entry("Decision required","Raw systolic and diastolic values and longitudinal charts remain available. No blood-pressure centile calculation was introduced.",growthEvidence,"An authoritative reference, permitted dataset, required inputs, validated implementation and clinical approval are required.")],
  ["06.10",entry("Decision required","Raw heart-rate values remain available. No age-adjusted reference or threshold was introduced.",growthEvidence,"An authoritative paediatric reference, permitted implementation method and clinical approval are required.")],
  ["06.11",entry("Decision required","The system preserves raw physical values and factual missingness. It does not flag abnormal values.",growthEvidence,"Threshold selection, clinical safety policy, regulatory assessment and approval remain required.")],
  ["06.12",entry("Verified","The versioned Threadline structured tolerability record captures dated observations, explicit response state, severity, impact, context, informant and baseline status.",tolerabilityEvidence,none())],
  ["06.13",entry("Verified","Sleep observations can be recorded and reviewed longitudinally without medication-causality inference.",tolerabilityEvidence,none())],
  ["06.14",entry("Verified","Appetite and gastrointestinal observations remain distinct, dated, source-attributed records with explicit missingness.",tolerabilityEvidence,none())],
  ["06.15",entry("Partial","Headache and chest-symptom observations can be recorded and presented factually. No triage or urgency rule is implemented.",tolerabilityEvidence,"Clinical safety and escalation policy require specialist approval before any alerting or routing behaviour.")],
  ["06.17",entry("Verified","Reported impact is recorded separately from severity and attribution, including explicit not-known states.",tolerabilityEvidence,none())],
  ["07.04",entry("Decision required","No clinical reference line or unapproved threshold is shown.",growthEvidence,"Each reference line requires validated instrument-specific evidence, clinical approval and regulatory review.")],
  ["07.07",entry("Partial","Existing raw growth trajectories now accept only verified Worker-controlled centiles. The active calculation configuration is versioned, reversible and marked provisional.",growthEvidence,"Australian clinical suitability, specialist validation and clinical release approval remain required.")],
  ["07.10",entry("Verified","Clinicians can add dated school-performance observations, while authorised comparable measures and goals remain separate.",sharedClinicalEvidence,none())],
  ["07.11",entry("Verified","Clinicians can add dated peer-relationship observations and retain parent, teacher and child contributions as separate sources.",sharedClinicalEvidence,none())],
  ["07.12",entry("Partial","Clinicians can add factual mood and anxiety observations for longitudinal review. No emotional-wellbeing instrument is activated.",sharedClinicalEvidence,"Authorised instrument content, safeguarding policy, clinical review and release approval remain required for questionnaire activation.")],
  ["07.13",entry("Verified","Clinicians can add dated daily-functioning observations alongside personalised goals and validated scores without combining their meanings.",sharedClinicalEvidence,none())],
  ["08.07",entry("Partial","A clinician can record completion and factual notes for poor-response considerations. No diagnostic or treatment inference is generated.",sharedClinicalEvidence,"Approved checklist content, safety policy and clinical governance remain required.")],
  ["08.10",entry("Verified","Clinicians can record known co-occurring conditions and associated factual information without diagnosis or automated service routing.",sharedClinicalEvidence,none())],
]);

for(const row of rows){
  const item=dispositions.get(row.ID);
  if(item){
    row["Reconciled status"]=item.status;
    row["Repository evidence"]=append(row["Repository evidence"],item.evidence);
    row["Outstanding dependency"]=item.dependency;
    row["Proposed sequencing"]=item.dependency===none()?"Implemented and behaviourally verified within the synthetic development boundary.":"Retain the implemented technical foundation and resolve the stated governance dependency before activation.";
    row["Goal A classification"]=item.status;
    row["Goal A rationale"]=item.rationale;
    row["Goal A evidence"]=item.evidence;
  }else{
    row["Goal A classification"]="Out of Goal A scope, governed disposition retained";
    row["Goal A rationale"]="Goal A introduced no new evidence requiring a status change for this requirement.";
    row["Goal A evidence"]=row["Phase 7.5G evidence"]||row["Repository evidence"];
  }
  row["Reconciled on"]="2026-11-27";
  row["Code baseline commit"]="d389825";
}

writeFileSync(registerPath,formatCsv(headers,rows));
const deltaHeaders=["ID","Feature","Previous status","Goal A status","Implemented disposition","Remaining dependency","Evidence"];
const delta=[...dispositions].map(([id,item])=>{const row=rows.find((candidate)=>candidate.ID===id);return {ID:id,Feature:row.Feature,"Previous status":previousStatus(id),"Goal A status":item.status,"Implemented disposition":item.rationale,"Remaining dependency":item.dependency,Evidence:item.evidence};});
writeFileSync("docs/reports/GOAL_A_BENCHMARK_DELTA.csv",formatCsv(deltaHeaders,delta));
const counts=Object.fromEntries([...new Set(rows.map((row)=>row["Reconciled status"]))].sort().map((status)=>[status,rows.filter((row)=>row["Reconciled status"]===status).length]));
if(rows.length!==269)throw new Error(`Expected 269 requirements, found ${rows.length}.`);
if(new Set(rows.map((row)=>row.ID)).size!==269)throw new Error("Canonical requirement identifiers are not unique.");
console.log(JSON.stringify({rows:rows.length,counts,goalARows:dispositions.size},null,2));

function entry(status,rationale,evidence,dependency){return {status,rationale,evidence,dependency};}
function none(){return "No remaining engineering dependency for the stated synthetic-evaluation acceptance criterion. Clinical, legal, regulatory and commercial release gates remain separate where applicable.";}
function previousStatus(id){const verifiedFromPartial=new Set(["01.12","02.06","05.01","06.12","06.13","06.14","06.17","07.10","07.11","07.13"]);const verifiedFromNotStarted=new Set(["02.04","05.07","05.08","05.09","08.10"]);const partialFromNotStarted=new Set(["03.06","03.09","03.13"]);const partialFromDecision=new Set(["05.12","05.13","05.14","05.19","08.07"]);if(verifiedFromPartial.has(id))return "Partial";if(verifiedFromNotStarted.has(id)||partialFromNotStarted.has(id))return "Not started";if(partialFromDecision.has(id))return "Decision required";return rows.find((row)=>row.ID===id)?.["Reconciled status"]??"";}
function append(left,right){return left?.includes(right)?left:[left,right].filter(Boolean).join("; ");}
function parseCsv(text){const records=[];let row=[],field="",quote=false;for(let index=0;index<text.length;index+=1){const char=text[index];if(quote){if(char==='"'&&text[index+1]==='"'){field+='"';index+=1;}else if(char==='"')quote=false;else field+=char;}else if(char==='"')quote=true;else if(char===','){row.push(field);field="";}else if(char==='\n'){row.push(field.replace(/\r$/, ""));records.push(row);row=[];field="";}else field+=char;}if(field||row.length){row.push(field);records.push(row);}const [csvHeaders,...data]=records.filter((record)=>record.some(Boolean));return data.map((record)=>Object.fromEntries(csvHeaders.map((header,index)=>[header,record[index]??""])));}
function formatCsv(csvHeaders,items){return `${csvHeaders.map(escape).join(",")}\n${items.map((item)=>csvHeaders.map((header)=>escape(item[header]??"")).join(",")).join("\n")}\n`;}
function escape(value){const text=String(value);return /[",\n\r]/.test(text)?`"${text.replaceAll('"','""')}"`:text;}
