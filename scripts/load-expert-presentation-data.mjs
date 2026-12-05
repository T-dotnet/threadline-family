import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const fixturePath = new URL("../test/fixtures/goal-e-v1.1/data/goal-e-synthetic-patients-v1.1.json", import.meta.url);
const credentialPath = process.env.MONITOR_EVALUATION_CREDENTIAL_PATH;
const outputPath = process.env.MONITOR_PRESENTATION_SQL_PATH;
if (!credentialPath || !outputPath) throw new Error("MONITOR_EVALUATION_CREDENTIAL_PATH and MONITOR_PRESENTATION_SQL_PATH are required.");

const fixture = JSON.parse(await readFile(fixturePath, "utf8"));
const credentials = JSON.parse(await readFile(credentialPath, "utf8"));
const accountId = (email) => {
  const account = credentials.accounts.find((item) => item.email === email);
  if (!account?.userId) throw new Error(`Missing authorised synthetic account ${email}.`);
  return account.userId;
};
const ids = {
  lin: accountId("dr.lin.review.monitor@threadline.com.au"), rossi: accountId("dr.rossi.review.monitor@threadline.com.au"),
  sam: accountId("sam.review.monitor@threadline.com.au"), grace: accountId("grace.review.monitor@threadline.com.au"), meera: accountId("meera.review.monitor@threadline.com.au"),
};
const uuid = (key) => {
  const bytes = createHash("sha256").update(`threadline-monitor-goal-e1b:${key}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const value = bytes.toString("hex");
  return `${value.slice(0,8)}-${value.slice(8,12)}-${value.slice(12,16)}-${value.slice(16,20)}-${value.slice(20)}`;
};
const q = (value) => `'${String(value).replaceAll("'", "''")}'`;
const json = (value) => `${q(JSON.stringify(value))}::jsonb`;
const dateTime = (date, time = "12:00:00") => `${date}T${time}.000Z`;
const sql = [];
const insert = (table, columns, rows, conflict = null) => {
  if (!rows.length) return;
  const conflictClause = conflict ? `on conflict (${conflict}) do nothing` : "on conflict do nothing";
  sql.push(`insert into public.${table} (${columns.join(",")}) values\n${rows.map((row) => `(${row.join(",")})`).join(",\n")}\n${conflictClause};`);
};

const patients = new Map(fixture.cases.map((item) => [item.caseId, { ...item, id: uuid(`patient:${item.externalId}`), givenName: item.child.name.split(" ")[0] }]));
for (const item of [
  { caseId: "WREN", externalId: "goal-e-v1.1:WREN", givenName: "WREN", child: { name: "WREN (synthetic reference)", dateOfBirth: "2014-04-11" } },
  { caseId: "ESTUARY", externalId: "goal-e-v1.1:ESTUARY", givenName: "ESTUARY", child: { name: "ESTUARY (synthetic reference)", dateOfBirth: "2013-08-17" } },
]) patients.set(item.caseId, { ...item, id: uuid(`patient:${item.externalId}`) });
const owner = (caseId) => caseId === "C8" ? ids.rossi : ids.lin;
const family = (caseId) => caseId === "C2" ? ids.sam : caseId === "C3" ? ids.meera : caseId === "C5" ? ids.grace : owner(caseId);

insert("patients", ["id","given_name","birth_year","date_of_birth","growth_reference_sex","is_synthetic","tracking_mode","next_review_date","created_by","created_at"], [...patients.values()].map((item) => [q(item.id),q(item.givenName),item.child.dateOfBirth.slice(0,4),q(item.child.dateOfBirth),q(["C1","C4","C5","C7"].includes(item.caseId)?"male":"female"),"true",q(item.caseId==="C3"?"family_independent":"clinician_connected"),item.caseId==="C5"?q("2026-12-02"):"null",q(owner(item.caseId)),q("2026-06-01T00:00:00.000Z")]));
insert("care_relationships", ["id","patient_id","clinician_id","care_role","status","created_at","revoked_at"], [...["C1","C2","C3","C4","C5","C6","C7","WREN","ESTUARY"].map((caseId)=>[q(uuid(`care:lin:${caseId}`)),q(patients.get(caseId).id),q(ids.lin),q("lead_clinician"),q("active"),q(caseId==="C3"?"2026-10-20T00:00:00.000Z":"2026-08-27T00:00:00.000Z"),"null"]), [q(uuid("care:rossi:C8")),q(patients.get("C8").id),q(ids.rossi),q("lead_clinician"),q("active"),q("2026-08-25T00:00:00.000Z"),"null"], [q(uuid("care:lin:C8:ended")),q(patients.get("C8").id),q(ids.lin),q("clinician"),q("revoked"),q("2025-06-10T00:00:00.000Z"),q("2025-07-01T00:00:00.000Z")]], null);
insert("guardian_relationships", ["id","patient_id","guardian_id","authority","status","created_at"], [["C2",ids.sam],["C3",ids.meera],["C5",ids.grace]].map(([caseId,userId])=>[q(uuid(`guardian:${caseId}`)),q(patients.get(caseId).id),q(userId),q("guardian"),q("active"),q("2026-06-29T00:00:00.000Z")]), null);

const records = [];
const visit = (value, caseId) => {
  if (!value || typeof value !== "object") return;
  if (value.recordId && value.instrument && value.responses && value.measuredAt) records.push({ ...value, caseId });
  for (const child of Object.values(value)) visit(child, caseId);
};
for (const item of fixture.cases) visit(item, item.caseId);

for (const record of records.filter((item) => ["swan","wfirs-p"].includes(item.instrument))) {
  const patient = patients.get(record.caseId); const accepted = record.fixtureExpected?.submissionAccepted !== false;
  const sessionId = uuid(`session:${record.recordId}`); const resultId = uuid(`result:${record.recordId}`);
  const rater = record.rater?.split(":").slice(1).join(":") || record.informant;
  const contributor = record.informant === "teacher" ? "null" : q(record.informant === "clinician" ? owner(record.caseId) : family(record.caseId));
  const invitationId = record.informant === "teacher" ? uuid(`invitation:${record.recordId}`) : null;
  if (invitationId) {
    const requestId = uuid(`request:${record.recordId}`);
    sql.push(`insert into public.measurement_requests (id,patient_id,instrument_key,instrument_version,display_name,respondent,status,due_date,instrument_definition_id,request_kind,issued_at,completed_at,created_by,created_at)
select ${q(requestId)},${q(patient.id)},definition.instrument_key,definition.instrument_version,'Historical teacher questionnaire','teacher','completed',${q(record.measuredAt)},definition.id,'review',${q(dateTime(record.measuredAt,"08:00:00"))},${q(dateTime(record.measuredAt,"09:10:00"))},${q(owner(record.caseId))},${q(dateTime(record.measuredAt,"08:00:00"))}
from public.instrument_definitions definition where definition.instrument_key=${q(record.instrument)} and definition.instrument_version=${q(record.version)} on conflict do nothing;`);
    insert("collection_invitations", ["id","request_id","patient_id","recipient_role","token_hash","token_hint","expires_at","used_at","use_count","last_accessed_at","created_by","created_at"], [[q(invitationId),q(requestId),q(patient.id),q("teacher"),q(createHash("sha256").update(`expert-presentation:${record.recordId}`).digest("hex")),q(createHash("sha256").update(record.recordId).digest("hex").slice(0,8)),q(dateTime(record.measuredAt,"23:59:59")),q(dateTime(record.measuredAt,"09:10:00")),"1",q(dateTime(record.measuredAt,"09:10:00")),q(owner(record.caseId)),q(dateTime(record.measuredAt,"08:00:00"))]]);
  }
  sql.push(`insert into public.measurement_sessions (id,patient_id,request_id,instrument_key,instrument_version,definition_hash,definition_snapshot,informant,contributor_id,invitation_id,contributor_label,status,context,started_at,saved_at,submitted_at,assistance) select ${q(sessionId)},${q(patient.id)},null,definition.instrument_key,definition.instrument_version,definition.content_hash,definition.definition,${q(record.informant)},${contributor},${invitationId?q(invitationId):"null"},${q(rater)},${q(accepted?"submitted":"in_progress")},${json({ purpose:"expert-presentation", fixtureRecordId:record.recordId, raterKey:createHash("sha256").update(`${record.caseId}:${record.informant}:${rater}`).digest("hex"), syntheticOnly:true })},${q(dateTime(record.measuredAt,"09:00:00"))},${q(dateTime(record.measuredAt,"09:10:00"))},${accepted?q(dateTime(record.measuredAt,"09:10:00")):"null"},'{}'::jsonb from public.instrument_definitions definition where definition.instrument_key=${q(record.instrument)} and definition.instrument_version=${q(record.version)} on conflict do nothing;`);
  insert("measurement_responses", ["id","session_id","item_key","state","raw_value","saved_at"], Object.entries(record.responses).map(([key,value]) => [q(uuid(`response:${record.recordId}:${key}`)),q(sessionId),q(key),q(value===null?"not_collected":value==="na"?"not_applicable":"answered"),value===null||value==="na"?"null":json(value),q(dateTime(record.measuredAt,"09:10:00"))]));
  if (accepted) {
    const rawValues = record.instrument === "wfirs-p" ? record.fixtureExpected.outputs : record.fixtureExpected.scores;
    const values = record.instrument === "wfirs-p" ? Object.fromEntries(Object.entries(rawValues).filter(([,v])=>typeof v?.mean==="number").map(([key,v])=>[key,v.mean])) : rawValues;
    const counts = record.instrument === "wfirs-p" ? Object.fromEntries(Object.entries(rawValues).filter(([,v])=>typeof v?.answeredNumeric==="number").map(([key,v])=>[key,v.answeredNumeric])) : record.fixtureExpected.answeredCounts;
    insert("measurement_results", ["id","session_id","patient_id","instrument_key","instrument_version","informant","observed_on","scoring_key","scoring_version","values","answered_counts","calculation_provenance","created_at"], [[q(resultId),q(sessionId),q(patient.id),q(record.instrument),q(record.version),q(record.informant),q(record.measuredAt),q(record.scoring.key),q(record.scoring.version),json(values),json(counts),json({ fixtureRecordId:record.recordId, completeResponse:true, missingAsZero:false, syntheticOnly:true }),q(dateTime(record.measuredAt,"09:10:00"))]]);
  }
}

// Treatment baselines remain explicit clinician confirmations. The chosen
// result is the earliest complete parent SWAN record for each applicable case.
for (const caseId of ["C2", "C3", "C5", "C8"]) {
  const baselineRecord = records
    .filter((item) => item.caseId === caseId && item.instrument === "swan" && item.informant === "parent" && item.fixtureExpected?.submissionAccepted !== false)
    .sort((left, right) => left.measuredAt.localeCompare(right.measuredAt))[0];
  if (!baselineRecord) continue;
  insert("measurement_baselines", ["id","patient_id","result_id","baseline_type","confirmed_by","confirmed_at","note"], [[
    q(uuid(`baseline:${caseId}:${baselineRecord.recordId}`)), q(patients.get(caseId).id), q(uuid(`result:${baselineRecord.recordId}`)),
    q("treatment_baseline"), q(owner(caseId)), q(dateTime(baselineRecord.measuredAt, "10:30:00")),
    q("Clinician-confirmed synthetic treatment baseline for expert evaluation. Historical evidence remains separately identified.")
  ]], null);
}

for (const item of fixture.cases) {
  const patient = patients.get(item.caseId); const events = item.timeline || [];
  insert("timeline_events", ["id","patient_id","occurred_at","title","detail","source_label","created_at"], events.map((event,index)=>[q(uuid(`timeline:${item.caseId}:${index}:${event.date}:${event.event}`)),q(patient.id),q(dateTime(event.date)),q(event.event),q(`Synthetic presentation history. ${event.product?`Source product: ${event.product}.`:""}`),q(event.product||"Monitor"),q(dateTime(event.date))]));
  insert("strength_reflections", ["id","patient_id","category","reflection","observed_on","informant","contributor_id","source_kind","source_record_key","source_snapshot","created_at"], (item.strengths||[]).map((reflection,index)=>[q(uuid(`strength:${item.caseId}:${index}`)),q(patient.id),q("strength"),q(reflection),q("2026-09-01"),q("parent"),q(family(item.caseId)),q("expert_presentation_fixture"),q(`${item.externalId}:strength:${index}`),json({reflection,syntheticOnly:true}),q("2026-09-01T00:00:00.000Z")]));
  const priorities = Array.isArray(item.familyPriorities) ? item.familyPriorities : Object.values(item.familyPriorities || {});
  const goalText = [...new Set([...priorities,...events.flatMap((event)=>(event.goals||[]).map((goal)=>goal.goal))])].slice(0,2);
  insert("personalised_goals", ["id","patient_id","title","description","owner_type","measurement_type","unit","baseline_value","desired_outcome","target_date","status","created_by","source_kind","source_record_key","created_at"], goalText.map((title,index)=>[q(uuid(`goal:${item.caseId}:${index}`)),q(patient.id),q(title),q("Synthetic family priority retained as a factual goal."),q("family_defined"),q("qualitative"),q(""),json({state:"recorded"}),json({state:"review together"}),"null",q("active"),q(family(item.caseId)),q("expert_presentation_fixture"),q(`${item.externalId}:goal:${index}`),q("2026-09-01T00:00:00.000Z")]));
}

const physicalRecords=[]; const tolerabilityRecords=[]; const collectClinical=(value,caseId)=>{ if(!value||typeof value!=="object")return; if(value.recordId?.includes(":physical:"))physicalRecords.push({...value,caseId}); if(value.recordId?.includes(":tolerability:"))tolerabilityRecords.push({...value,caseId}); for(const child of Object.values(value))collectClinical(child,caseId); };
for(const item of fixture.cases) collectClinical(item,item.caseId);
insert("physical_health_measurements", ["id","patient_id","observed_on","height_cm","weight_kg","systolic_bp","diastolic_bp","heart_rate","bmi","calculation_provenance","growth_reference","context","contributor_id","source_kind","source_record_key","source_snapshot","record_status","created_at"], physicalRecords.map((item)=>[q(uuid(`physical:${item.recordId}`)),q(patients.get(item.caseId).id),q(item.measuredAt),item.heightCm??"null",item.weightKg??"null",item.systolic??"null",item.diastolic??"null",item.restingPulse??"null",item.heightCm&&item.weightKg?Number((item.weightKg/((item.heightCm/100)**2)).toFixed(2)):"null",json({method:"weight_kg / height_m^2",interpretation:"none",syntheticOnly:true}),json({status:"server_recalculation_required"}),q(item.note||"Synthetic monitoring record"),q(owner(item.caseId)),q("expert_presentation_fixture"),q(item.recordId),json(item),q("active"),q(dateTime(item.measuredAt))]));
const severity=["none","mild","moderate","marked"];
const observationKey=(symptom)=>symptom.includes("appetite")?"appetite":symptom.includes("stomach")?"gastrointestinal":symptom.includes("headache")?"headache":symptom.includes("mood")||symptom.includes("irritability")?"mood":"other";
insert("tolerability_observations", ["id","patient_id","observation_key","response_state","symptom","severity","impact","notes","observed_on","informant","treatment_context","is_baseline","original_response","contributor_id","source_kind","source_record_key","created_at"], tolerabilityRecords.flatMap((item)=>Object.entries(item.items).filter(([symptom])=>!symptom.includes("sleep")).map(([symptom,value],index)=>[q(uuid(`tolerability:${item.recordId}:${symptom}`)),q(patients.get(item.caseId).id),q(observationKey(symptom)),q("answered"),q(symptom.replaceAll("_"," ")),q(severity[value]||"not_known"),q("not_known"),q(""),q(item.observedAt),q("parent"),q("Recorded observation only. No causal attribution."),item.caseId==="C4"?"true":"false",json({rawValue:value,scale:item.scale}),q(family(item.caseId)),q("expert_presentation_fixture"),q(`${item.recordId}:${index}`),q(dateTime(item.observedAt))])));
for (const item of tolerabilityRecords.filter((record)=>Object.keys(record.items).some((symptom)=>symptom.includes("sleep")))) {
  const sleepRecordId=uuid(`sleep:${item.caseId}:record`);
  insert("sleep_records",["id","patient_id","status","created_by","created_at"],[[q(sleepRecordId),q(patients.get(item.caseId).id),q("active"),q(family(item.caseId)),q(dateTime(item.observedAt))]]);
  for (const [symptom,value] of Object.entries(item.items).filter(([key])=>key.includes("sleep"))) insert("sleep_observations",["id","sleep_record_id","patient_id","observed_on","informant","response_state","context","baseline_status","source_kind","source_record_key","source_snapshot","contributor_id","created_at"],[[q(uuid(`sleep-observation:${item.recordId}:${symptom}`)),q(sleepRecordId),q(patients.get(item.caseId).id),q(item.observedAt),q("parent"),q("answered"),q(`${symptom.replaceAll("_"," ")}: ${severity[value]||"not known"}. Recorded observation only; no causal attribution.`),q(item.caseId==="C4"?"historical_unconfirmed":"not_baseline"),q("expert_presentation_fixture"),q(`${item.recordId}:${symptom}`),json({rawValue:value,scale:item.scale,syntheticOnly:true}),q(family(item.caseId)),q(dateTime(item.observedAt))]]);
}

const noah=patients.get("C5");
insert("physical_health_measurements", ["id","patient_id","observed_on","height_cm","weight_kg","systolic_bp","diastolic_bp","heart_rate","bmi","calculation_provenance","growth_reference","context","contributor_id","source_kind","source_record_key","source_snapshot","record_status","correction_reason","corrected_at","corrected_by","created_at"], [[q(uuid("physical:noah:2026-08-12:entered-in-error")),q(noah.id),q("2026-08-12"),"134.8","24.9","108","68","96","13.7",json({method:"weight_kg / height_m^2",syntheticOnly:true}),json({status:"not_calculated"}),q("Original erroneous entry retained for correction provenance"),q(ids.lin),q("expert_presentation_fixture"),q("goal-e-v1.1:C5:physical:2026-08-12:entered-in-error"),json({originalWeightKg:24.9,correctedWeightKg:29.4}),q("entered_in_error"),q("Entered in wrong unit field; corrected by clinician, original retained"),q("2026-08-13T09:00:00.000Z"),q(ids.lin),q("2026-08-12T12:00:00.000Z")]]);
insert("medication_events", ["id","patient_id","event_type","medication_name","formulation","dose_value","dose_unit","schedule","adherence","reason","occurred_on","contributor_id","source_kind","source_record_key","source_snapshot","created_at"], (patients.get("C5").titration||[]).map((point,index)=>[q(uuid(`medication:C5:${point.date}`)),q(noah.id),q(index===0?"started":"dose_changed"),q("Synthetic treatment A"),q("Demonstration placeholder"),point.doseLevel,q("mg"),q("Synthetic monitoring schedule"),q("not assessed"),q(point.date==="2026-09-23"?"Dose reduced after clinician review because appetite and physical measures required further observation.":"Synthetic dose level recorded for the demonstration timeline."),q(point.date),q(ids.lin),q("expert_presentation_fixture"),q(`goal-e-v1.1:C5:medication:${point.date}`),json({doseLevel:point.doseLevel,syntheticOnly:true}),q(dateTime(point.date))]));

const anika=patients.get("C3"); const diary=patients.get("C3").timeline.find((event)=>event.sleepDiary)?.sleepDiary;
if(diary){ const activation=uuid("sleep:C3:activation"), sleepRecord=uuid("sleep:C3:record"); insert("sleep_records",["id","patient_id","status","created_by","created_at"],[[q(sleepRecord),q(anika.id),q("active"),q(ids.meera),q("2026-07-06T00:00:00.000Z")]]); insert("sleep_layer_activations",["id","patient_id","layer_key","status","activated_on","due_on","rationale","governance_snapshot","activated_by","completed_at","created_at"],[[q(activation),q(anika.id),q("seven_night_diary"),q("completed"),q("2026-07-06"),q("2026-07-12"),q("Synthetic seven-night family diary"),json({provisional:true,syntheticOnly:true}),q(ids.meera),q("2026-07-12T22:00:00.000Z"),q("2026-07-06T00:00:00.000Z")]]); insert("sleep_diary_entries",["id","activation_id","patient_id","diary_date","response_state","bedtime","sleep_onset_time","wake_time","night_wakings","daytime_impact","informant","contributor_id","source_snapshot","created_at"],diary.nights.map((night,index)=>{const answered=night.state==="recorded"; const onset=answered?new Date(`2000-01-01T${night.bedtime}:00Z`).getTime()+night.minutesToFallAsleep*60000:null; return [q(uuid(`sleep:C3:${night.night}`)),q(activation),q(anika.id),q(night.night),q(answered?"answered":"not_observed"),answered?q(night.bedtime):"null",answered?q(new Date(onset).toISOString().slice(11,19)):"null",answered?q(night.wakeTime):"null",answered?night.nightWakings:"null",q(""),q("parent"),q(ids.meera),json({...night,fixtureRecordId:diary.recordId}),q(dateTime(night.night))];})); }

const cgi=[]; for(const item of fixture.cases){ const walkCgi=(value)=>{if(!value||typeof value!=="object")return;if(value.recordId&&["cgi-s","cgi-i"].includes(value.instrument))cgi.push({...value,caseId:item.caseId,measuredAt:value.measuredAt||value.recordId.match(/\d{4}-\d{2}-\d{2}/)?.[0]});for(const child of Object.values(value))walkCgi(child);};walkCgi(item); } for(const review of patients.get("C5").clinicianReviews||[])cgi.push({caseId:"C5",recordId:`goal-e-v1.1:C5:cgi-i:${review.date}`,instrument:"cgi-i",version:"guy-1976",value:review.cgiI,measuredAt:review.date});
for(const record of cgi){const session=uuid(`session:${record.recordId}`),result=uuid(`result:${record.recordId}`),key=record.instrument.replace("-","_"); sql.push(`insert into public.measurement_sessions (id,patient_id,instrument_key,instrument_version,definition_hash,definition_snapshot,informant,contributor_id,contributor_label,status,context,started_at,saved_at,submitted_at,assistance) select ${q(session)},${q(patients.get(record.caseId).id)},definition.instrument_key,definition.instrument_version,definition.content_hash,definition.definition,'clinician',${q(owner(record.caseId))},'Clinician','submitted',${json({purpose:"expert-presentation",fixtureRecordId:record.recordId,syntheticOnly:true})},${q(dateTime(record.measuredAt,"10:00:00"))},${q(dateTime(record.measuredAt,"10:05:00"))},${q(dateTime(record.measuredAt,"10:05:00"))},'{}'::jsonb from public.instrument_definitions definition where definition.instrument_key=${q(record.instrument)} and definition.instrument_version=${q(record.version)} on conflict do nothing;`); insert("measurement_responses",["id","session_id","item_key","state","raw_value","saved_at"],[[q(uuid(`response:${record.recordId}`)),q(session),q(key),q("answered"),json(record.value),q(dateTime(record.measuredAt,"10:05:00"))]]); insert("measurement_results",["id","session_id","patient_id","instrument_key","instrument_version","informant","observed_on","scoring_key","scoring_version","values","answered_counts","calculation_provenance","created_at"],[[q(result),q(session),q(patients.get(record.caseId).id),q(record.instrument),q(record.version),q("clinician"),q(record.measuredAt),q("clinician_entered_rating"),q("guy-1976-v1"),json({[key]:record.value}),json({[key]:1}),json({method:"clinician_entered",automatedInterpretation:false,syntheticOnly:true}),q(dateTime(record.measuredAt,"10:05:00"))]]);}

insert("patient_actions",["id","patient_id","title","detail","due_date","status","audience","created_at"],[[q(uuid("action:C2:teacher-outstanding")),q(patients.get("C2").id),q("Teacher contribution is outstanding"),q("The parent contribution was completed on 25 November 2026. Missing information is not treated as zero."),q("2026-11-27"),q("open"),q("clinician"),q("2026-11-25T12:00:00.000Z")],[q(uuid("action:C3:family-check-in")),q(anika.id),q("Add this week's family check-in"),q("A short family update is due."),q("2026-11-28"),q("open"),q("family"),q("2026-11-27T12:00:00.000Z")]]);
sql.push(`insert into public.measurement_requests (id,patient_id,instrument_key,instrument_version,display_name,respondent,status,due_date,instrument_definition_id,request_kind,issued_at,created_by,created_at)
select ${q(uuid("request:C2:teacher:2026-11-25"))},${q(patients.get("C2").id)},definition.instrument_key,definition.instrument_version,'Teacher questionnaire','teacher','overdue','2026-11-27',definition.id,'review','2026-11-25T12:00:00.000Z',${q(ids.lin)},'2026-11-25T12:00:00.000Z'
from public.instrument_definitions definition where definition.instrument_key='swan' and definition.instrument_version='phenx-px121502'
on conflict do nothing;`);
sql.push(`update public.instrument_catalogue set technical_status='validated', lifecycle_status='synthetic_testing', availability='synthetic_only', current_definition_version='guy-1976', updated_at=now(), outstanding_issues='["Clinical release remains provisional pending formal review."]'::jsonb where family_key='cgi';`);
insert("audit_events",["id","actor_id","patient_id","action","detail"],[...patients.values()].map((item)=>[q(uuid(`audit:presentation:${item.caseId}`)),"null",q(item.id),q("expert_presentation_record_loaded"),json({fixtureNamespace:fixture.namespace,fixtureVersion:fixture.version,syntheticOnly:true,frozenShowcaseRecordModified:false})]));

sql.unshift(`-- Isolated expert presentation dataset. Synthetic records only.
-- Generated by scripts/load-expert-presentation-data.mjs from the approved Goal E fixture.
-- Curated showcase records are not deleted, reset or updated.
do $presentation$
begin
  if (select count(*) from public.profiles where id in (${[ids.lin,ids.rossi,ids.sam,ids.grace,ids.meera].map(q).join(",")})) <> 5 then
    raise notice 'Expert presentation records skipped because the approved hosted synthetic accounts are absent';
    return;
  end if;
`);
sql.push("end;\n$presentation$;");
await writeFile(outputPath, `${sql.join("\n\n")}\n`, "utf8");
console.log(JSON.stringify({ outputPath, patients:patients.size, measurementRecords:records.length, cgiRecords:cgi.length, physicalRecords:physicalRecords.length, tolerabilityRecords:tolerabilityRecords.length, syntheticOnly:true, destructiveReset:false, frozenShowcaseRecordsModified:false }));
