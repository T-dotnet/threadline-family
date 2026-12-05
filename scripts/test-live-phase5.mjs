import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split=line.indexOf("="); return [line.slice(0,split),line.slice(split+1)]; }));
const client = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth:{persistSession:false,autoRefreshToken:false} });
async function signIn(email){const supabase=client();const {data,error}=await supabase.auth.signInWithPassword({email,password});if(error||!data.user)throw error??new Error(`Unable to sign in ${email}`);return supabase;}
async function required(query,label){const {data,error}=await query;if(error)throw new Error(`${label}: ${error.message}`);return data;}
const verificationPdfBase64=Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n").toString("base64");

const clinician=await signIn("clinician.monitor@threadline.com.au");
const family=await signIn("family.monitor@threadline.com.au");
const admin=await signIn("admin.monitor@threadline.com.au");
const anon=client();
const patient=await required(clinician.from("patients").select("id,given_name,is_synthetic").eq("given_name","Priya").single(),"synthetic Priya");
if(!patient.is_synthetic)throw new Error("Phase 5 test refuses to use a non-synthetic patient.");
const patientId=patient.id;

const results=await required(clinician.from("measurement_results").select("id,patient_id,instrument_key,instrument_version,informant,observed_on,scoring_key,scoring_version,values").eq("patient_id",patientId).order("created_at"),"measurement results");
const corrections=await required(clinician.from("measurement_result_corrections").select("result_id,canonical_result_id").eq("patient_id",patientId),"measurement corrections");
if(!corrections.length){
  const pairs=[]; for(let i=0;i<results.length;i+=1)for(let j=i+1;j<results.length;j+=1){const a=results[i],b=results[j];if(a.instrument_key===b.instrument_key&&a.instrument_version===b.instrument_version&&a.informant===b.informant&&a.observed_on===b.observed_on&&a.scoring_key===b.scoring_key&&a.scoring_version===b.scoring_version&&JSON.stringify(a.values)===JSON.stringify(b.values))pairs.push([a,b]);}
  if(pairs[0])await required(clinician.rpc("correct_duplicate_measurement_result",{p_result_id:pairs[0][1].id,p_canonical_result_id:pairs[0][0].id,p_reason:"Controlled correction of duplicate created by interrupted synthetic Phase 4 verification."}),"controlled duplicate correction");
}

const sectionContent={
  preparation:{note:"Source-linked evidence reviewed."},
  symptoms:{progress:"Parent and teacher perspectives were reviewed separately.",perspectives:"Synthetic family perspective discussed."},
  treatment:{treatmentDiscussion:"Recorded treatment, adherence and tolerability were reviewed without automated recommendations."},
  physical:{physicalDiscussion:"Available raw physical health measurements were reviewed without thresholds or clinical interpretation."},
  goals:{goalsDiscussion:"Homework goal progress and strengths were discussed."},
  findings:{findings:"Synthetic clinical review finding recorded by the clinician.",decisions:"Continue the recorded care plan for demonstration and collect the next scheduled measurements.",familyDiscussion:"Progress, strengths, tolerability and next steps were discussed with the synthetic family."},
  actions:{actions:"Collect parent and teacher contributions before the next review.",supportStrategies:"Continue the recorded visual first-step routine.",responsibilities:"Family records observations; clinician reviews submitted measures.",familyNextSteps:"Complete the next parent measure and continue the agreed routine.",nextReviewDate:"2027-02-24"}
};
async function completeReview(reviewType,label){
  const reviewId=await required(clinician.rpc("start_clinical_review",{p_patient_id:patientId,p_review_type:reviewType,p_scheduled_on:"2026-11-26"}),`start ${label}`);
  for(const [key,content] of Object.entries(sectionContent))await required(clinician.rpc("save_review_section",{p_review_id:reviewId,p_section_key:key,p_status:"reviewed",p_content:content,p_source_references:[],p_status_reason:""}),`save ${label} ${key}`);
  const outputs={carePlan:{currentTreatment:"Synthetic medicine A",goals:["Start homework with one reminder"],agreedActions:sectionContent.actions.actions,nextReviewDate:"2027-02-24",sourceReferences:[]},clinicianReport:{summary:`${label} completed with deterministic factual synthesis.`,sections:sectionContent,factualSynthesis:["Parent and teacher reports remained separate."],missingInformation:["Child contribution not available."],limitations:["Synthetic demonstrator","Not clinically approved"],sourceReferences:[]},familySummary:{whatWasDiscussed:sectionContent.findings.familyDiscussion,progress:["Homework routine progress was discussed."],agreedGoals:["Start homework with one reminder"],treatmentDecisions:sectionContent.findings.decisions,actions:sectionContent.actions.actions,familyNextSteps:sectionContent.actions.familyNextSteps,nextReviewDate:"2027-02-24",sourceReferences:[]}};
  const generated=await required(clinician.rpc("generate_review_outputs",{p_review_id:reviewId,p_next_review_date:"2027-02-24",p_care_plan:outputs.carePlan,p_clinician_report:outputs.clinicianReport,p_family_summary:outputs.familySummary}),`generate ${label} outputs`);
  await required(clinician.rpc("approve_review_report_with_artifact",{p_report_id:generated.clinicianReportId,p_next_review_date:"2027-02-24",p_pdf_base64:verificationPdfBase64,p_renderer_version:"phase75f-v1"}),`approve ${label} clinician report`);
  await required(clinician.rpc("approve_review_report_with_artifact",{p_report_id:generated.familyReportId,p_next_review_date:"2027-02-24",p_pdf_base64:verificationPdfBase64,p_renderer_version:"phase75f-v1"}),`approve ${label} family summary`);
  return {reviewId,...generated};
}

let approved=await required(clinician.from("review_instances").select("id,review_type,status").eq("patient_id",patientId).eq("status","approved"),"approved review history");
if(!approved.some((item)=>item.review_type==="baseline"))await completeReview("baseline","Historical baseline review");
approved=await required(clinician.from("review_instances").select("id,review_type,status").eq("patient_id",patientId).eq("status","approved"),"approved review history refresh");
if(!approved.some((item)=>item.review_type==="treatment_optimisation"))await completeReview("treatment_optimisation","Previous treatment optimisation review");
approved=await required(clinician.from("review_instances").select("id,review_type,status,created_at").eq("patient_id",patientId).in("status",["approved","amended"]).eq("review_type","continuing_care").order("created_at",{ascending:false}),"continuing care review history");
const acceptance=approved[0]?{reviewId:approved[0].id}:await completeReview("continuing_care","Current continuing care review");
const staleContinuingIds=approved.slice(1).map((item)=>item.id);
const reports=await required(clinician.from("review_reports").select("id,audience,version,status,content,approved_at,supersedes_id").eq("review_id",acceptance.reviewId),"approved reports");
const approvedReports=reports.filter((item)=>item.status==="approved");
if(approvedReports.length!==2||!["clinician","family"].every((audience)=>approvedReports.some((item)=>item.audience===audience)))throw new Error("Both audience-specific reports were not approved.");
const immutableAttempt=await clinician.from("review_reports").update({title:"Forbidden change"}).eq("id",approvedReports[0].id);
if(!immutableAttempt.error)throw new Error("Approved report unexpectedly accepted an update.");
const clinicianReport=approvedReports.find((item)=>item.audience==="clinician");
const amendments=await required(clinician.from("review_reports").select("id").eq("supersedes_id",clinicianReport.id),"report amendments");
const amendmentId=amendments[0]?.id??await required(clinician.rpc("create_report_amendment",{p_report_id:clinicianReport.id}),"create report amendment");
const deliveries=await required(clinician.from("report_delivery_records").select("id").eq("idempotency_key",`phase5-${clinicianReport.id}`),"synthetic delivery history");
if(!deliveries.length)await required(clinician.rpc("record_synthetic_report_delivery",{p_report_id:clinicianReport.id,p_recipient:"Synthetic GP",p_organisation:"Synthetic Practice",p_status:"prepared",p_idempotency_key:`phase5-${clinicianReport.id}`}),"synthetic delivery record");
let revocationVerified=false;
if(staleContinuingIds.length){
  const staleReports=await required(clinician.from("review_reports").select("id,status").in("review_id",staleContinuingIds).eq("status","approved"),"stale continuing-care reports");
  for(const stale of staleReports)await required(clinician.rpc("revoke_review_report",{p_report_id:stale.id,p_reason:"Superseded duplicate continuing-care fixture from an interrupted synthetic acceptance run."}),"controlled report revocation");
  if(staleReports[0]){const revokedUpdate=await clinician.from("review_reports").update({title:"Forbidden revoked change"}).eq("id",staleReports[0].id);if(!revokedUpdate.error)throw new Error("Revoked report unexpectedly accepted an update.");revocationVerified=true;}
}
const readyReviews=await required(clinician.from("review_instances").select("id,status,created_at").eq("patient_id",patientId).eq("review_type","ad_hoc").in("status",["preparing","in_progress"]).order("created_at",{ascending:false}),"resumable review history");
const currentReady=readyReviews[0]?.id??await required(clinician.rpc("start_clinical_review",{p_patient_id:patientId,p_review_type:"ad_hoc",p_scheduled_on:"2027-02-24"}),"start next ready review");
if(!readyReviews.length)await required(clinician.rpc("save_review_section",{p_review_id:currentReady,p_section_key:"preparation",p_status:"in_progress",p_content:{note:"Ready to resume"},p_source_references:[],p_status_reason:""}),"save resumable review");

const familyReports=await required(family.from("review_reports").select("id,audience,status").eq("patient_id",patientId),"family report access");
if(familyReports.some((item)=>item.audience!=="family"||item.status!=="approved"))throw new Error("Family accessed a non-family or non-approved report.");
const familySections=await required(family.from("review_sections").select("id").eq("patient_id",patientId),"family section isolation");
if(familySections.length)throw new Error("Family unexpectedly accessed clinician review sections.");
const familyStart=await family.rpc("start_clinical_review",{p_patient_id:patientId,p_review_type:"ad_hoc",p_scheduled_on:"2027-03-01"});
if(!familyStart.error)throw new Error("Family unexpectedly started a clinical review.");
const adminReports=await required(admin.from("review_reports").select("id"),"administrator review isolation");
if(adminReports.length)throw new Error("Administrator unexpectedly accessed patient reports.");
const anonReports=await anon.from("review_reports").select("id");
if(!anonReports.error)throw new Error("Anonymous user unexpectedly read review reports.");
const fresh=await signIn("clinician.monitor@threadline.com.au");
const persisted=await required(fresh.from("review_instances").select("id,status").eq("id",currentReady).single(),"resumable review persistence");
const audits=await required(clinician.from("audit_events").select("action").eq("patient_id",patientId),"Phase 5 audit trail");
for(const action of ["measurement_result_corrected","clinical_review_started","review_outputs_generated","review_report_approved","clinical_review_approved","review_report_amendment_created","synthetic_report_delivery_recorded",...(revocationVerified?["review_report_revoked"]:[])])if(!audits.some((item)=>item.action===action))throw new Error(`Missing audit action: ${action}`);

console.log(JSON.stringify({patient:{name:patient.given_name,synthetic:patient.is_synthetic},correction:{count:(await required(clinician.from("measurement_result_corrections").select("id").eq("patient_id",patientId),"correction count")).length},reviews:{approved:(await required(clinician.from("review_instances").select("id").eq("patient_id",patientId).eq("status","approved"),"approved count")).length,resumableStatus:persisted.status},reports:{approved:approvedReports.length,familyVisible:familyReports.length,immutable:true,amendmentId,revocationVerified},security:{familyClinicalWriteRejected:Boolean(familyStart.error),administratorRows:adminReports.length,anonymousReadRejected:Boolean(anonReports.error)},audit:{requiredActionsPresent:true}},null,2));
