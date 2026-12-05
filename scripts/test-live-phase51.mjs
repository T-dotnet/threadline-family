import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password=process.argv[2]; if(!password||password.length<16)throw new Error("Synthetic test password is required.");
const env=Object.fromEntries(readFileSync(new URL("../.env.local",import.meta.url),"utf8").split(/\r?\n/).filter(Boolean).map((line)=>{const i=line.indexOf("=");return[line.slice(0,i),line.slice(i+1)];}));
const client=()=>createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
async function signIn(email){const db=client();const{data,error}=await db.auth.signInWithPassword({email,password});if(error||!data.user)throw error??new Error("Sign-in failed");return db;}
async function required(promise,label){const{data,error}=await promise;if(error)throw new Error(`${label}: ${error.message}`);return data;}
const clinician=await signIn("clinician.monitor@threadline.com.au"); const family=await signIn("family.monitor@threadline.com.au"); const admin=await signIn("admin.monitor@threadline.com.au"); const anon=client();
const patient=await required(clinician.from("patients").select("id,given_name,is_synthetic,date_of_birth,growth_reference_sex").eq("given_name","Priya").single(),"Priya");
if(!patient.is_synthetic)throw new Error("Test refuses non-synthetic records.");
if(!patient.date_of_birth||patient.growth_reference_sex!=="female")throw new Error("Priya growth-reference demographics are missing.");
const definitions=await required(admin.from("instrument_definitions").select("id,instrument_key,instrument_version,is_active,definition,content_hash").in("instrument_key",["wfirs-p","cgi-s","cgi-i"]),"Phase 5.1 definitions");
for(const key of ["wfirs-p","cgi-s","cgi-i"])if(!definitions.some((item)=>item.instrument_key===key&&item.is_active))throw new Error(`${key} is not active for synthetic testing.`);

let wfirsResult=(await required(family.from("measurement_results").select("id,values,answered_counts,calculation_provenance").eq("patient_id",patient.id).eq("instrument_key","wfirs-p").limit(1),"WFIRS result"))[0];
if(!wfirsResult){
  const definition=definitions.find((item)=>item.instrument_key==="wfirs-p");
  const requestId=await required(family.rpc("family_start_measurement",{p_patient_id:patient.id,p_instrument_definition_id:definition.id}),"WFIRS request");
  const sessionId=await required(family.rpc("start_measurement_session",{p_patient_id:patient.id,p_request_id:requestId,p_informant:"parent",p_context:{purpose:"phase51_acceptance"}}),"WFIRS session");
  for(const [index,item] of definition.definition.items.entries()){const rawValue=index===0?"na":item.options.find((option)=>typeof option.value==="number")?.value;await required(family.rpc("save_measurement_response",{p_session_id:sessionId,p_item_key:item.key,p_state:"answered",p_raw_value:rawValue}),`WFIRS response ${item.key}`);}
  const id=await required(family.rpc("submit_measurement_session",{p_session_id:sessionId,p_observed_on:"2026-11-26"}),"WFIRS submit");
  wfirsResult=await required(family.from("measurement_results").select("id,values,answered_counts,calculation_provenance").eq("id",id).single(),"WFIRS persisted result");
}
if(wfirsResult.answered_counts.family_mean>=10)throw new Error("WFIRS not-applicable response was counted numerically.");

let cgiResult=(await required(clinician.from("measurement_results").select("id,values,calculation_provenance").eq("patient_id",patient.id).eq("instrument_key","cgi-s").limit(1),"CGI result"))[0];
if(!cgiResult){
  const definition=definitions.find((item)=>item.instrument_key==="cgi-s");
  const requestId=await required(clinician.rpc("issue_measurement_request",{p_patient_id:patient.id,p_instrument_definition_id:definition.id,p_informant:"clinician",p_due_date:"2026-12-03",p_request_kind:"review",p_plan_version_id:null,p_issue:true}),"CGI request");
  const sessionId=await required(clinician.rpc("start_measurement_session",{p_patient_id:patient.id,p_request_id:requestId,p_informant:"clinician",p_context:{purpose:"phase51_acceptance"}}),"CGI session");
  await required(clinician.rpc("save_measurement_response",{p_session_id:sessionId,p_item_key:definition.definition.items[0].key,p_state:"answered",p_raw_value:4}),"CGI response");
  const id=await required(clinician.rpc("submit_measurement_session",{p_session_id:sessionId,p_observed_on:"2026-11-26"}),"CGI submit");
  cgiResult=await required(clinician.from("measurement_results").select("id,values,calculation_provenance").eq("id",id).single(),"CGI persisted result");
}
if(cgiResult.values.score!==4||cgiResult.calculation_provenance.method!=="configured_aggregates")throw new Error("CGI configured scoring failed.");

let physical=(await required(clinician.from("physical_health_measurements").select("id,bmi,bmi_percentile,growth_reference").eq("patient_id",patient.id).not("bmi_percentile","is",null).limit(1),"growth record"))[0];
if(!physical){
  const growth={ageMonths:115.27,height:{z:0.1,percentile:53.98,referenceId:"cdc-2000",referenceVersion:"CDC 2000 LMS",referenceChecksum:"45130d2a9d7c50c54a47e7ba626b66c61d4554bc2d901198cedd9419a53f7251",method:"lms-linear-interpolation"},weight:{z:0.2,percentile:57.93,referenceId:"cdc-2000",referenceVersion:"CDC 2000 LMS",referenceChecksum:"3406c9d125bcb69c062a9e84eb8c0209bfe9346542bdc1d308643750dcc241b7",method:"lms-linear-interpolation"},bmi:{value:16.53,z:0.15,percentile:55.96,referenceId:"cdc-2022-extended-bmi",referenceVersion:"CDC 2000 LMS with December 2022 extended BMI",referenceChecksum:"7f416a213157a5209bb6cbfd1b19292510248f3f31fe43c9ff63f6d8e39f7890",method:"lms-linear-interpolation"}};
  const id=await required(clinician.rpc("record_physical_health",{p_patient_id:patient.id,p_observed_on:"2026-11-26",p_height_cm:138,p_weight_kg:31.48,p_systolic_bp:104,p_diastolic_bp:66,p_heart_rate:78,p_context:"Synthetic Phase 5.1 acceptance",p_growth:growth}),"physical health record");
  physical=await required(clinician.from("physical_health_measurements").select("id,bmi,bmi_percentile,growth_reference").eq("id",id).single(),"persisted physical health");
}
if(!physical.bmi_percentile||!physical.growth_reference.bmi?.referenceChecksum)throw new Error("Growth provenance did not persist.");

const plan=(await required(clinician.from("measurement_plans").select("id,current_version").eq("patient_id",patient.id).eq("status","active").limit(1),"active plan"))[0];
let stageVersion=null;
if(plan){const existing=(await required(clinician.from("measurement_plan_versions").select("id,stage_key,version").eq("plan_id",plan.id).eq("stage_key","S6").limit(1),"stage version"))[0]; stageVersion=existing??await required(clinician.rpc("apply_measurement_profile_stage",{p_plan_id:plan.id,p_stage_key:"S6",p_reason:"Synthetic Phase 5.1 acceptance"}),"apply S6 stage");}

const familyPhysical=await family.rpc("record_physical_health",{p_patient_id:patient.id,p_observed_on:"2026-11-26",p_height_cm:138,p_weight_kg:null,p_systolic_bp:null,p_diastolic_bp:null,p_heart_rate:null,p_context:"forbidden",p_growth:{}}); if(!familyPhysical.error)throw new Error("Family unexpectedly wrote clinician physical health data.");
const adminPatients=await required(admin.from("patients").select("id"),"admin patient isolation"); if(adminPatients.length)throw new Error("Administrator unexpectedly accessed patient records.");
const anonDefinitions=await anon.from("instrument_definitions").select("id"); if(!anonDefinitions.error)throw new Error("Anonymous user unexpectedly read instrument definitions.");
const fresh=await signIn("clinician.monitor@threadline.com.au"); const persisted=await required(fresh.from("physical_health_measurements").select("id").eq("id",physical.id).single(),"cross-session persistence");
const audits=await required(clinician.from("audit_events").select("action").eq("patient_id",patient.id),"Phase 5.1 audit"); for(const action of ["measurement_session_submitted","physical_health_recorded",...(plan?["measurement_plan_stage_applied"]:[])])if(!audits.some((item)=>item.action===action))throw new Error(`Missing audit action ${action}`);
console.log(JSON.stringify({patient:{name:patient.given_name,synthetic:true},definitions:definitions.map((item)=>`${item.instrument_key}@${item.instrument_version}`),scoring:{wfirs:true,cgi:true,missingAsZero:false},growth:{persisted:Boolean(persisted.id),bmiPercentile:Number(physical.bmi_percentile),provenance:true},monitoringProfile:{stageApplied:Boolean(stageVersion)},security:{familyPhysicalWriteRejected:Boolean(familyPhysical.error),adminPatientRows:adminPatients.length,anonymousDefinitionReadRejected:Boolean(anonDefinitions.error)},audit:{requiredActionsPresent:true}},null,2));
