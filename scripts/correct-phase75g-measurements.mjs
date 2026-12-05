import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const password=process.argv[2];
if(!password||password.length<16)throw new Error("Synthetic test password is required.");
const env=Object.fromEntries(readFileSync(resolve(process.cwd(),".env.local"),"utf8").split(/\r?\n/).filter(Boolean).map((line)=>{const split=line.indexOf("=");return [line.slice(0,split),line.slice(split+1)];}));
const db=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const {data:auth,error:authError}=await db.auth.signInWithPassword({email:"clinician.monitor@threadline.com.au",password});
if(authError||!auth.user)throw authError??new Error("Synthetic clinician sign-in failed.");
async function required(promise,label){const {data,error}=await promise;if(error)throw new Error(`${label}: ${error.message}`);return data;}
const patient=await required(db.from("patients").select("id,is_synthetic").eq("given_name","Priya").single(),"Priya lookup");
if(!patient.is_synthetic)throw new Error("Correction is restricted to the synthetic showcase patient.");
const [sessions,results,corrections]=await Promise.all([
  required(db.from("measurement_sessions").select("id,contributor_id,external_informant_id,invitation_id,contributor_label").eq("patient_id",patient.id),"sessions"),
  required(db.from("measurement_results").select("id,session_id,instrument_key,instrument_version,informant,observed_on,scoring_key,scoring_version,values,created_at").eq("patient_id",patient.id).order("created_at"),"results"),
  required(db.from("measurement_result_corrections").select("result_id").eq("patient_id",patient.id),"existing corrections"),
]);
const corrected=new Set(corrections.map((item)=>item.result_id));
const artifactChanges=[];
for(const result of results.filter((item)=>!corrected.has(item.id))){
  const session=sessions.find((item)=>item.id===result.session_id);
  const invitedTeacherRegression=result.observed_on==="2026-11-26"&&result.instrument_key==="swan"&&result.informant==="teacher"&&(Boolean(session?.external_informant_id)||session?.contributor_label==="Invited teacher");
  const allZeroFunctionalRegression=result.observed_on==="2026-11-26"&&result.instrument_key==="wfirs-p"&&Object.values(result.values??{}).every((value)=>Number(value)===0);
  if(!invitedTeacherRegression&&!allZeroFunctionalRegression)continue;
  const reason=invitedTeacherRegression?"Phase 7.5G: synthetic invited-teacher boundary-test result excluded from the flagship showcase; source and individual rater identity retained.":"Phase 7.5G: synthetic all-zero functional regression result excluded from the flagship showcase; source record retained.";
  const correctionId=await required(db.rpc("mark_synthetic_measurement_test_artifact",{p_result_id:result.id,p_reason:reason}),`mark test artifact ${result.id}`);
  corrected.add(result.id);
  artifactChanges.push({correctionId,resultId:result.id,observedOn:result.observed_on,informant:result.informant,instrumentKey:result.instrument_key,raterKey:session?.external_informant_id??session?.contributor_id??session?.invitation_id});
}
const groups=new Map();
for(const result of results.filter((item)=>!corrected.has(item.id))){
  const session=sessions.find((item)=>item.id===result.session_id);
  const rater=session?.contributor_id??session?.external_informant_id??session?.invitation_id??`${result.informant}:unidentified`;
  const key=JSON.stringify([result.instrument_key,result.instrument_version,result.informant,result.observed_on,result.scoring_key,result.scoring_version,result.values,rater]);
  groups.set(key,[...(groups.get(key)??[]),result]);
}
const changes=[];
for(const group of groups.values()){
  if(group.length<2)continue;
  const canonical=group[0];
  for(const duplicate of group.slice(1)){
    const correctionId=await required(db.rpc("correct_duplicate_measurement_result",{p_result_id:duplicate.id,p_canonical_result_id:canonical.id,p_reason:"Phase 7.5G: exact synthetic regression duplicate removed from the current showcase view; source result retained."}),`correct duplicate ${duplicate.id}`);
    changes.push({correctionId,resultId:duplicate.id,canonicalResultId:canonical.id,observedOn:duplicate.observed_on,informant:duplicate.informant,instrumentKey:duplicate.instrument_key});
  }
}
const allCorrected=new Set([...corrected,...changes.map((item)=>item.resultId)]);
const currentResults=results.filter((item)=>!allCorrected.has(item.id)).map((result)=>{const session=sessions.find((item)=>item.id===result.session_id);return {id:result.id,observedOn:result.observed_on,instrumentKey:result.instrument_key,instrumentVersion:result.instrument_version,informant:result.informant,raterKey:session?.contributor_id??session?.external_informant_id??session?.invitation_id??`${result.informant}:unidentified`,raterLabel:session?.contributor_label??result.informant,values:result.values};});
const output={schema:"threadline.monitor.phase75g-measurement-corrections.v1",generatedAt:new Date().toISOString(),syntheticOnly:true,originalResultCount:results.length,previousCorrectionCount:corrections.length,newDuplicateCorrectionCount:changes.length,newTestArtifactCorrectionCount:artifactChanges.length,remainingCurrentResultCount:currentResults.length,duplicateChanges:changes,testArtifactChanges:artifactChanges,currentResults};
mkdirSync(resolve(process.cwd(),"output/phase75g"),{recursive:true});
writeFileSync(resolve(process.cwd(),"output/phase75g/measurement-corrections.json"),`${JSON.stringify(output,null,2)}\n`);
console.log(JSON.stringify(output,null,2));
