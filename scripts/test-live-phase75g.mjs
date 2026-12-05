import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(resolve(process.cwd(), ".env.local"), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split=line.indexOf("="); return [line.slice(0,split),line.slice(split+1)]; }));
function client(){return createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});}
async function login(email){const db=client();const {data,error}=await db.auth.signInWithPassword({email,password});if(error||!data.user)throw error??new Error(`Sign-in failed: ${email}`);return {db,user:data.user};}
async function required(promise,label){const {data,error}=await promise;if(error)throw new Error(`${label}: ${error.message}`);return data;}

const clinician=await login("clinician.monitor@threadline.com.au");
const family=await login("family.monitor@threadline.com.au");
const admin=await login("admin.monitor@threadline.com.au");
const [clinicianProfile,familyProfile,adminProfile]=await Promise.all([
  required(clinician.db.from("profiles").select("role,status").eq("id",clinician.user.id).single(),"clinician profile"),
  required(family.db.from("profiles").select("role,status").eq("id",family.user.id).single(),"family profile"),
  required(admin.db.from("profiles").select("role,status").eq("id",admin.user.id).single(),"administrator profile"),
]);
const [communicationSettings,instrumentDefinitions,instrumentCatalogue]=await Promise.all([
  required(admin.db.from("communication_settings").select("environment_mode,production_delivery_enabled,email_provider_status,sms_provider_status,daily_send_limit,email_daily_limit,sms_daily_limit").limit(1).single(),"communication delivery controls"),
  required(admin.db.from("instrument_definitions").select("instrument_key,instrument_version,technical_status,availability_scope,is_active").eq("is_active",true).order("instrument_key"),"active instrument definitions"),
  required(admin.db.from("instrument_catalogue").select("family_key,technical_status,licensing_status,clinical_status,lifecycle_status,availability").order("display_order"),"instrument catalogue gates"),
]);
const patient=await required(clinician.db.from("patients").select("id,is_synthetic").eq("given_name","Priya").single(),"Priya lookup");
if(!patient.is_synthetic)throw new Error("Live verification is restricted to synthetic data.");
const [physical,physicalErrors,results,corrections,reports,qa]=await Promise.all([
  required(clinician.db.from("physical_health_measurements").select("id,observed_on,height_cm,weight_kg,systolic_bp,diastolic_bp,heart_rate,record_status").eq("patient_id",patient.id).eq("record_status","active").order("observed_on"),"active physical records"),
  required(clinician.db.from("physical_health_measurements").select("id,observed_on,weight_kg,record_status,correction_reason,corrected_at,corrected_by").eq("patient_id",patient.id).eq("record_status","entered_in_error").eq("weight_kg",90),"corrected physical records"),
  required(clinician.db.from("measurement_results").select("id,observed_on,instrument_key,instrument_version,informant,scoring_key,scoring_version,values").eq("patient_id",patient.id).order("observed_on"),"measurement results"),
  required(clinician.db.from("measurement_result_corrections").select("result_id,canonical_result_id,correction_type,reason,corrected_at,corrected_by").eq("patient_id",patient.id),"measurement corrections"),
  required(clinician.db.from("review_reports").select("id,audience,version,status,sharing_status,approved_at,approved_by,shared_at,shared_by,revoked_at").eq("patient_id",patient.id).eq("status","approved").is("revoked_at",null).contains("content",{assurance:{phase:"7.5G-final"}}),"final reports"),
  required(clinician.db.from("patients").select("id,is_synthetic").eq("given_name","QA Regression").limit(1),"QA patient"),
]);
const correctedIds=new Set(corrections.map((item)=>item.result_id));
const currentResults=results.filter((item)=>!correctedIds.has(item.id));
const familyReport=reports.find((item)=>item.audience==="family");
const clinicianReport=reports.find((item)=>item.audience==="clinician");
if(!familyReport||!clinicianReport)throw new Error("Final approved report bundle is incomplete.");
const familyVisible=await required(family.db.from("review_reports").select("id,audience").in("id",[familyReport.id,clinicianReport.id]),"family report visibility");
const {data:familyArtifact,error:familyArtifactError}=await family.db.rpc("get_approved_report_artifact",{p_report_id:familyReport.id});
const {error:clinicianArtifactDenial}=await family.db.rpc("get_approved_report_artifact",{p_report_id:clinicianReport.id});
const [clinicianArtifact,familyArtifactForClinician]=await Promise.all([
  required(clinician.db.rpc("get_approved_report_artifact",{p_report_id:clinicianReport.id}),"clinician artifact retrieval"),
  required(clinician.db.rpc("get_approved_report_artifact",{p_report_id:familyReport.id}),"family artifact retrieval as clinician"),
]);
const recorded=JSON.parse(readFileSync(resolve(process.cwd(),"output/phase75g/showcase-verification.json"),"utf8"));
const artifactChecks=[
  verifyArtifact("clinician",clinicianReport,clinicianArtifact,"output/pdf/priya-phase75g-clinical-review-report.pdf",recorded),
  verifyArtifact("family",familyReport,familyArtifactForClinician,"output/pdf/priya-phase75g-family-review-summary.pdf",recorded),
];
const correctionTypes=Object.fromEntries(["duplicate","test_artifact"].map((type)=>[type,corrections.filter((item)=>item.correction_type===type).length]));
const longitudinalSummary=currentResults.map(({observed_on,instrument_key,instrument_version,informant,scoring_key,scoring_version,values})=>({observedOn:observed_on,instrumentKey:instrument_key,instrumentVersion:instrument_version,informant,scoringKey:scoring_key,scoringVersion:scoring_version,values}));
const checks={
  threeSyntheticIdentities:clinicianProfile.role==="clinician"&&familyProfile.role==="family"&&adminProfile.role==="admin",
  priyaSynthetic:patient.is_synthetic===true,
  activePhysicalRecordCount:physical.length,
  corrected90KgRecordCount:physicalErrors.length,
  currentMeasurementResultCount:currentResults.length,
  correctedMeasurementResultCount:corrections.length,
  duplicateCorrectionCount:correctionTypes.duplicate,
  testArtifactCorrectionCount:correctionTypes.test_artifact,
  correctionProvenanceComplete:corrections.every((item)=>item.reason&&item.corrected_at&&item.corrected_by&&(item.correction_type==="test_artifact"?!item.canonical_result_id:Boolean(item.canonical_result_id))),
  physicalCorrectionProvenanceComplete:physicalErrors.every((item)=>item.correction_reason&&item.corrected_at&&item.record_status==="entered_in_error"),
  physicalCorrectionActorRecorded:physicalErrors.every((item)=>Boolean(item.corrected_by)),
  activePhysicalHistoryPlausible:physical.length===3&&physical.every((item)=>Number(item.weight_kg)<90),
  qaPatientAvailable:qa.length===1&&qa[0].is_synthetic===true,
  approvedFinalReportCount:reports.length,
  approvalRecordsComplete:reports.every((item)=>item.status==="approved"&&item.approved_at&&item.approved_by&&!item.revoked_at),
  familySharingRecordComplete:familyReport.sharing_status==="shared"&&Boolean(familyReport.shared_at)&&Boolean(familyReport.shared_by)&&clinicianReport.sharing_status==="withheld",
  familySeesOnlyFamilyReport:familyVisible.length===1&&familyVisible[0].id===familyReport.id,
  familyArtifactAvailable:!familyArtifactError&&familyArtifact?.available===true,
  familyDeniedClinicianArtifact:Boolean(clinicianArtifactDenial),
  approvedArtifactChecksumsMatch:artifactChecks.every((item)=>item.passed),
  productionCommunicationsLocked:communicationSettings.environment_mode==="synthetic"&&communicationSettings.production_delivery_enabled===false,
  instrumentDefinitionsSyntheticOnly:instrumentDefinitions.every((item)=>item.availability_scope==="synthetic_only"),
};
const passed=checks.threeSyntheticIdentities&&checks.priyaSynthetic&&checks.activePhysicalRecordCount===3&&checks.corrected90KgRecordCount===4&&checks.currentMeasurementResultCount===7&&checks.correctedMeasurementResultCount===13&&checks.duplicateCorrectionCount===6&&checks.testArtifactCorrectionCount===7&&checks.correctionProvenanceComplete&&checks.physicalCorrectionProvenanceComplete&&checks.activePhysicalHistoryPlausible&&checks.qaPatientAvailable&&checks.approvedFinalReportCount===2&&checks.approvalRecordsComplete&&checks.familySharingRecordComplete&&checks.familySeesOnlyFamilyReport&&checks.familyArtifactAvailable&&checks.familyDeniedClinicianArtifact&&checks.approvedArtifactChecksumsMatch&&checks.productionCommunicationsLocked&&checks.instrumentDefinitionsSyntheticOnly;
const output={schema:"threadline.monitor.phase75g-live-verification.v2",generatedAt:new Date().toISOString(),syntheticOnly:true,readOnly:true,passed,acceptedRelease:{commit:"48a69a62ebebb052967ec58f8bfffa90e8f7208d",workerVersion:"958433b6-b226-4d52-9948-0e574a3c2c39"},checks,longitudinalSummary,physicalHistory:physical,correctionStatus:{physical:physicalErrors,measurementTypes:correctionTypes},reportApprovalAndSharing:reports,artifactChecks,freezeControls:{communicationSettings,instrumentDefinitions,instrumentCatalogue}};
mkdirSync(resolve(process.cwd(),"output/phase75g"),{recursive:true});
writeFileSync(resolve(process.cwd(),"output/phase75g/live-verification.json"),`${JSON.stringify(output,null,2)}\n`);
console.log(JSON.stringify(output,null,2));
if(!passed)process.exitCode=1;

function verifyArtifact(audience,report,artifact,localPath,record){
  const bytes=Buffer.from(artifact.pdfBase64,"base64");
  const downloadedSha256=createHash("sha256").update(bytes).digest("hex");
  const localSha256=createHash("sha256").update(readFileSync(resolve(process.cwd(),localPath))).digest("hex");
  const recordedArtifact=record.reports.find((item)=>item.audience===audience);
  const passed=artifact.available===true&&report.id===recordedArtifact?.reportId&&downloadedSha256===artifact.pdfSha256&&downloadedSha256===recordedArtifact?.sha256&&downloadedSha256===localSha256;
  return {audience,reportId:report.id,version:report.version,rendererVersion:artifact.rendererVersion,recordedSha256:artifact.pdfSha256,downloadedSha256,localSha256,byteLength:bytes.length,passed};
}
