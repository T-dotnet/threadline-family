import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic clinician password is required.");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(readFileSync(resolve(root, ".env.local"), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const index=line.indexOf("="); return [line.slice(0,index),line.slice(index+1)]; }));
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth:{persistSession:false,autoRefreshToken:false} });
const { error: signInError } = await supabase.auth.signInWithPassword({ email:"clinician.monitor@threadline.com.au", password });
if (signInError) throw signInError;
async function rows(table, patientId, order) { let query=supabase.from(table).select("*").eq("patient_id",patientId); if(order)query=query.order(order,{ascending:true}); const {data,error}=await query; if(error)throw new Error(`${table}: ${error.message}`); return data; }
const {data:patient,error:patientError}=await supabase.from("patients").select("id,given_name,date_of_birth,growth_reference_sex,is_synthetic,next_review_date").eq("given_name","Priya").single();
if(patientError)throw patientError;
if(!patient.is_synthetic)throw new Error("Export refused because the selected record is not synthetic.");
const [results,sessions,responses,medication,physical,tolerability,goals,goalProgress,observations,strengths,reviews,reviewSections,carePlans,reports,baselines] = await Promise.all([
  rows("measurement_results",patient.id,"observed_on"), rows("measurement_sessions",patient.id,"started_at"), supabase.from("measurement_responses").select("session_id,item_key,state,raw_value,saved_at").then(required("measurement_responses")),
  rows("medication_events",patient.id,"occurred_on"), rows("physical_health_measurements",patient.id,"observed_on"), rows("tolerability_observations",patient.id,"observed_on"), rows("personalised_goals",patient.id,"created_at"), rows("goal_progress",patient.id,"observed_on"), rows("everyday_observations",patient.id,"observation_date"), rows("strength_reflections",patient.id,"observed_on"), rows("review_instances",patient.id,"created_at"), rows("review_sections",patient.id,"updated_at"), rows("care_plan_versions",patient.id,"version"), rows("review_reports",patient.id,"version"), rows("measurement_baselines",patient.id,"confirmed_at")
]);
const sessionIds=new Set(sessions.map((item)=>item.id));
const review=reviews.filter((item)=>["approved","amended"].includes(item.status)).at(-1)??reviews.filter((item)=>["draft_completed","in_progress"].includes(item.status)).at(-1)??null;
const sections=reviewSections.filter((item)=>item.review_id===review?.id);
const actionSection=sections.find((item)=>item.section_key==="actions")?.content??{};
const findingSection=sections.find((item)=>item.section_key==="findings")?.content??{};
const snapshot={
  metadata:{schemaVersion:"threadline.monitor.clinical-review-snapshot.v1",generatedAt:new Date().toISOString(),dataClassification:"synthetic demonstration data",clinicalStatus:"Not clinically approved or suitable for patient care",subjectLabel:"Priya",exclusions:["credentials","authentication identifiers","deployment configuration","secrets"]},
  subject:{pseudonym:patient.given_name,dateOfBirth:patient.date_of_birth,growthReferenceSex:patient.growth_reference_sex,synthetic:true},
  review:review?{sourceId:review.id,type:review.review_type,status:review.status,scheduledOn:review.scheduled_on,startedAt:review.started_at,approvedAt:review.approved_at,configuration:{key:review.configuration_key,version:review.configuration_version},sections:sections.map((item)=>({key:item.section_key,status:item.status,content:item.content,sourceReferences:item.source_references,updatedAt:item.updated_at}))}:null,
  longitudinalMeasurements:results.map((item)=>({sourceId:item.id,sessionId:item.session_id,instrument:{key:item.instrument_key,version:item.instrument_version},informant:item.informant,observedOn:item.observed_on,scoring:{key:item.scoring_key,version:item.scoring_version,values:item.values,answeredCounts:item.answered_counts,provenance:item.calculation_provenance},originalResponses:responses.filter((response)=>response.session_id===item.session_id&&sessionIds.has(response.session_id)).map((response)=>({itemKey:response.item_key,state:response.state,rawValue:response.raw_value,savedAt:response.saved_at}))})),
  baselines:baselines.map((item)=>({sourceId:item.id,type:item.baseline_type,resultId:item.result_id,measurementImportId:item.measurement_import_id,confirmedAt:item.confirmed_at,note:item.note})),
  medicationHistory:medication.map((item)=>pick(item,["id","event_type","medication_name","formulation","dose_value","dose_unit","schedule","adherence","reason","occurred_on","source_kind","source_record_key"])),
  physicalHealth:physical.map((item)=>pick(item,["id","observed_on","height_cm","weight_kg","systolic_bp","diastolic_bp","heart_rate","bmi","age_months","height_z","height_percentile","weight_z","weight_percentile","bmi_z","bmi_percentile","growth_reference","calculation_provenance","context","source_kind","source_record_key"])),
  tolerability:tolerability.map((item)=>pick(item,["id","symptom","severity","observed_on","informant","treatment_context","is_baseline","original_response","source_kind","source_record_key"])),
  goals:goals.map((goal)=>({...pick(goal,["id","title","description","owner_type","measurement_type","unit","target_date","status","source_kind","source_record_key"]),progress:goalProgress.filter((item)=>item.goal_id===goal.id).map((item)=>pick(item,["id","observed_on","value","note","source_kind","source_record_key"]))})),
  observations:observations.map((item)=>pick(item,["id","category","observation_date","observation","informant","version","supersedes_id","correction_reason","source_kind","source_record_key"])),
  strengths:strengths.map((item)=>pick(item,["id","category","reflection","observed_on","informant","source_kind","source_record_key"])),
  clinicianFindings:{findings:findingSection.findings??null,decisions:findingSection.decisions??null,familyDiscussion:findingSection.familyDiscussion??null,sourceReviewId:review?.id??null},
  agreedActions:{actions:actionSection.actions??null,supportStrategies:actionSection.supportStrategies??null,responsibilities:actionSection.responsibilities??null,familyNextSteps:actionSection.familyNextSteps??null},
  nextReview:{date:actionSection.nextReviewDate??patient.next_review_date??null,arrangements:actionSection.responsibilities??null},
  carePlans:carePlans.map((item)=>({sourceId:item.id,reviewId:item.review_id,version:item.version,status:item.status,content:item.content,sourceSnapshot:item.source_snapshot,approvedAt:item.approved_at,supersedesId:item.supersedes_id})),
  reports:reports.map((item)=>({sourceId:item.id,reviewId:item.review_id,audience:item.audience,version:item.version,status:item.status,title:item.title,approvedAt:item.approved_at,supersedesId:item.supersedes_id,generationProvenance:item.generation_provenance}))
};
const output=resolve(root,"output/json/priya-clinical-review-snapshot-v1.json"); mkdirSync(dirname(output),{recursive:true}); writeFileSync(output,`${JSON.stringify(snapshot,null,2)}\n`); console.log(JSON.stringify({output,measurements:snapshot.longitudinalMeasurements.length,physical:snapshot.physicalHealth.length,reviews:reviews.length},null,2));
function required(label){return({data,error})=>{if(error)throw new Error(`${label}: ${error.message}`);return data??[];};}
function pick(object,keys){return Object.fromEntries(keys.map((key)=>[key==="id"?"sourceId":camel(key),object[key]]));}
function camel(value){return value.replace(/_([a-z])/g,(_,letter)=>letter.toUpperCase());}
