import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { initialDemoState } from "../src/data/fixtures.ts";
import { buildReviewOutputs, createReviewApprovalArtifact } from "../src/domain/review.ts";
import { REPORT_RENDERER_VERSION } from "../src/domain/professional-report.ts";
import type { DemoState, ReviewInstance, ReviewReport } from "../src/domain/model.ts";

const password = process.argv[2];
const SHOWCASE_PHASE = "7.5G-final";
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const networkFetch=globalThis.fetch;
globalThis.fetch=async (input:RequestInfo|URL,init?:RequestInit) => {
  const value=typeof input==="string"?input:input instanceof URL?input.href:input.url;
  if(value.startsWith("/")) return new Response(readFileSync(resolve(process.cwd(),"public",value.slice(1))),{status:200});
  return networkFetch(input,init);
};
const env = Object.fromEntries(readFileSync(resolve(process.cwd(),".env.local"), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split=line.indexOf("="); return [line.slice(0,split),line.slice(split+1)]; }));
const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth:{ persistSession:false, autoRefreshToken:false } });
const { data:auth, error:authError } = await db.auth.signInWithPassword({ email:"clinician.monitor@threadline.com.au", password });
if (authError || !auth.user) throw authError ?? new Error("Synthetic clinician sign-in failed.");
async function required<T>(promise: PromiseLike<{data:T|null,error:unknown}>, label:string): Promise<T> { const {data,error}=await promise; if(error) throw new Error(`${label}: ${message(error)}`); return data as T; }

const profile = await required(db.from("profiles").select("id,display_name").eq("id",auth.user.id).single(),"clinician profile") as any;
const patient = await required(db.from("patients").select("id,given_name,birth_year,date_of_birth,growth_reference_sex,tracking_mode,next_review_date,created_at,is_synthetic").eq("given_name","Priya").single(),"Priya patient") as any;
if (!patient.is_synthetic) throw new Error("Phase 7.5G workflow refuses non-synthetic data.");

let qa = (await required(db.from("patients").select("id,given_name,is_synthetic").eq("given_name","QA Regression").limit(1),"QA patient lookup") as any[])[0];
if (!qa) {
  const qaId = await required(db.rpc("create_synthetic_patient",{p_given_name:"QA Regression",p_age:10}),"create isolated QA patient") as string;
  qa = await required(db.from("patients").select("id,given_name,is_synthetic").eq("id",qaId).single(),"created QA patient") as any;
}
if (!qa.is_synthetic) throw new Error("QA patient must be synthetic.");

const [sessions, results, resultCorrections, baselines, medications, interventions, tolerability, physical, physicalAll, goals, goalProgress, strengths, observations, plans, evidenceReferences, evidenceMappings, physicalRequirements, careActivities] = await Promise.all([
  required(db.from("measurement_sessions").select("id,patient_id,contributor_id,contributor_label,invitation_id,external_informant_id,informant").eq("patient_id",patient.id),"measurement sessions"),
  required(db.from("measurement_results").select("id,session_id,patient_id,instrument_key,instrument_version,informant,observed_on,scoring_key,scoring_version,values,answered_counts,calculation_provenance").eq("patient_id",patient.id).order("observed_on"),"measurement results"),
  required(db.from("measurement_result_corrections").select("result_id,correction_type,reason,corrected_at").eq("patient_id",patient.id),"measurement corrections"),
  required(db.from("measurement_baselines").select("id,patient_id,result_id,measurement_import_id,baseline_type,confirmed_at,confirmed_by,note").eq("patient_id",patient.id).is("revoked_at",null),"active baselines"),
  required(db.from("medication_events").select("id,patient_id,event_type,medication_name,formulation,dose_value,dose_unit,schedule,adherence,reason,occurred_on,source_kind,source_record_key").eq("patient_id",patient.id).order("occurred_on"),"medication history"),
  required(db.from("intervention_events").select("id,patient_id,intervention_type,title,detail,occurred_on,ended_on,source_kind,source_record_key").eq("patient_id",patient.id).order("occurred_on"),"intervention history"),
  required(db.from("tolerability_observations").select("id,patient_id,symptom,severity,observed_on,informant,treatment_context,is_baseline,original_response,source_kind,source_record_key").eq("patient_id",patient.id).order("observed_on"),"tolerability history"),
  required(db.from("physical_health_measurements").select("id,patient_id,observed_on,height_cm,weight_kg,systolic_bp,diastolic_bp,heart_rate,bmi,age_months,height_z,height_percentile,weight_z,weight_percentile,bmi_z,bmi_percentile,calculation_provenance,growth_reference,context,source_kind,source_record_key").eq("patient_id",patient.id).eq("record_status","active").order("observed_on"),"active physical history"),
  required(db.from("physical_health_measurements").select("id,observed_on,weight_kg,record_status,correction_reason,corrected_at").eq("patient_id",patient.id).order("observed_on"),"physical correction evidence"),
  required(db.from("personalised_goals").select("id,patient_id,title,description,owner_type,measurement_type,unit,target_date,status,source_kind,source_record_key").eq("patient_id",patient.id),"goals"),
  required(db.from("goal_progress").select("id,goal_id,patient_id,observed_on,value,note,source_kind,source_record_key").eq("patient_id",patient.id).order("observed_on"),"goal progress"),
  required(db.from("strength_reflections").select("id,patient_id,category,reflection,observed_on,informant,source_kind,source_record_key").eq("patient_id",patient.id),"strengths"),
  required(db.from("everyday_observations").select("id,patient_id,category,observation_date,observation,informant,version,supersedes_id,correction_reason,source_kind,source_record_key,submitted_at").eq("patient_id",patient.id),"observations"),
  required(db.from("measurement_plans").select("id,patient_id,name,status,current_version,updated_at").eq("patient_id",patient.id),"measurement plans"),
  required(db.from("evidence_references").select("id,full_citation,publication_title,authors,publication_date,doi,authoritative_url,evidence_category,clinical_topics,relevant_findings,evidence_summary,product_rationale,applicability_limitations,source_version,review_status,reviewed_on,provenance,related_publication_ids,is_active,updated_at").eq("is_active",true),"evidence references"),
  required(db.from("evidence_feature_mappings").select("reference_id,feature_key,relationship_type,rationale,status,reviewed_on"),"evidence mappings"),
  required(db.from("physical_monitoring_requirements").select("id,patient_id,measurement_key,schedule_status,due_on,rationale,configured_at").eq("patient_id",patient.id).is("superseded_at",null),"physical requirements"),
  required(db.from("care_activity_records").select("id,patient_id,activity_type,title,status,occurred_on,ended_on,reported_by,detail,source_kind,source_record_key").eq("patient_id",patient.id),"care activities"),
]) as any[];
const correctedResultIds = new Set((resultCorrections as any[]).map((item)=>item.result_id));
const activeResults = (results as any[]).filter((item)=>!correctedResultIds.has(item.id));

const supersededShowcase = await required(db.from("review_reports").select("id,status,revoked_at").eq("patient_id",patient.id).eq("status","approved").contains("content",{assurance:{phase:"7.5G"}}),"superseded Phase 7.5G reports") as any[];
for (const report of supersededShowcase.filter((item)=>!item.revoked_at)) await required(db.rpc("revoke_review_report",{p_report_id:report.id,p_reason:"Superseded by the final Phase 7.5G report bundle after auditable synthetic QA artifact correction."}),`revoke superseded report ${report.id}`);
const priorShowcase = await required(db.from("review_reports").select("id,review_id,audience,version,status,content,patient_id,title,source_snapshot,generation_provenance,reviewer_id,author_id,approved_by,evidence_snapshot,approved_at,supersedes_id,revoked_at,revocation_reason,sharing_status,shared_at,shared_by,created_at").eq("patient_id",patient.id).eq("status","approved").is("revoked_at",null).contains("content",{assurance:{phase:SHOWCASE_PHASE}}).order("created_at",{ascending:false}),"existing final Phase 7.5G reports") as any[];
const priorDrafts = await required(db.from("review_reports").select("id,review_id,patient_id,audience,version,status,title,content,source_snapshot,generation_provenance,reviewer_id,author_id,approved_by,evidence_snapshot,approved_at,supersedes_id,revoked_at,revocation_reason,sharing_status,shared_at,shared_by,created_at").eq("patient_id",patient.id).eq("status","draft").contains("content",{assurance:{phase:SHOWCASE_PHASE}}).order("created_at",{ascending:false}),"existing final Phase 7.5G drafts") as any[];
let approvedRows: any[];

if (priorShowcase.length >= 2) {
  approvedRows = ["clinician","family"].map((audience)=>priorShowcase.find((item)=>item.audience===audience)).filter(Boolean);
} else {
  let drafts = ["clinician","family"].map((audience)=>priorDrafts.find((item)=>item.audience===audience)).filter(Boolean);
  let reviewId = drafts[0]?.review_id as string|undefined;
  if (drafts.length < 2) {
    reviewId = await required(db.rpc("start_clinical_review",{p_patient_id:patient.id,p_review_type:"continuing_care",p_scheduled_on:"2026-11-27"}),"start governed clinical review") as string;
    const sectionContent: Record<string,Record<string,unknown>> = {
    symptoms:{progress:"Priya's synthetic parent and teacher measurement series were reviewed separately, including the clinician-confirmed baseline and subsequent compatible results.",perspectives:"The synthetic family perspective described more consistent routines, while the teacher contribution remained separately attributed."},
    treatment:{treatmentDiscussion:"The recorded synthetic treatment and medication timeline, adherence context and tolerability observations were reviewed. No causal treatment effect was inferred."},
    physical:{physicalDiscussion:"Current synthetic height, weight, blood pressure and heart-rate records were reviewed. Entered-in-error QA records were excluded from the current view but retained for audit."},
    goals:{goalsDiscussion:"Priya's personalised goals, strengths and recorded progress were reviewed with the family-facing boundary preserved."},
    findings:{findings:"Longitudinal synthetic information shows descriptive change across compatible measures with parent and teacher contributions kept distinct.",decisions:"Continue the existing synthetic monitoring plan and retain clinician review of measurement, tolerability and physical-health context.",familyDiscussion:"Progress, strengths, tolerability, physical health and the next monitoring steps were discussed using synthetic information."},
    actions:{actions:"Continue the agreed synthetic monitoring schedule, obtain the next parent contribution and review the next physical-health record.",supportStrategies:"Maintain the agreed routine and school support strategies recorded in the care plan.",responsibilities:"Family completes the parent contribution; the clinician reviews results and physical-health context.",familyNextSteps:"Complete the next parent questionnaire and bring any new observations to the next review.",nextReviewDate:"2027-02-25"},
    };
    for (const [key,content] of Object.entries(sectionContent)) await required(db.rpc("save_review_section",{p_review_id:reviewId,p_section_key:key,p_status:"reviewed",p_content:content,p_source_references:[],p_status_reason:""}),`save ${key} review section`);
    const reviewRow = await required(db.from("review_instances").select("id,patient_id,reviewer_id,review_type,status,configuration_key,configuration_version,scheduled_on,started_at,approved_at,previous_review_id,preparation_snapshot,created_at").eq("id",reviewId).single(),"review instance") as any;
    const sectionRows = await required(db.from("review_sections").select("id,review_id,patient_id,section_key,status,content,source_references,status_reason,updated_at").eq("review_id",reviewId),"review sections") as any[];
    const state = makeState(reviewRow,sectionRows);
    const outputs = buildReviewOutputs(state, state.reviewInstances[0], state.reviewSections, "2027-02-25");
    const approver = { id:auth.user.id,name:profile.display_name };
    for (const report of [outputs.clinicianReport,outputs.familySummary]) {
      report.assurance={phase:SHOWCASE_PHASE,syntheticOnly:true,normalGovernedWorkflow:true};
      report.reportData.roles.approver=approver;
    }
    if (outputs.clinicianReport.evidenceSnapshot.some((item)=>item.id==="admire-2026")) throw new Error("ADMiRE competitive benchmark must not appear in scientific report references.");
    const generated = await required(db.rpc("generate_review_outputs",{p_review_id:reviewId,p_next_review_date:"2027-02-25",p_care_plan:outputs.carePlan,p_clinician_report:outputs.clinicianReport,p_family_summary:outputs.familySummary}),"generate governed review outputs") as any;
    drafts = await required(db.from("review_reports").select("id,review_id,patient_id,audience,version,status,title,content,source_snapshot,generation_provenance,reviewer_id,author_id,approved_by,evidence_snapshot,approved_at,supersedes_id,revoked_at,revocation_reason,sharing_status,shared_at,shared_by,created_at").in("id",[generated.clinicianReportId,generated.familyReportId]),"generated report drafts") as any[];
  }
  if (!reviewId) throw new Error("Governed review identifier is unavailable.");
  const patientModel = { id:patient.id,givenName:patient.given_name,age:age(patient.birth_year),dateOfBirth:patient.date_of_birth,growthReferenceSex:patient.growth_reference_sex,label:"Synthetic patient",mode:patient.tracking_mode,nextReviewDate:patient.next_review_date,createdAt:patient.created_at } as any;
  const clinicianDraft = mapReport(drafts.find((item)=>item.audience==="clinician"));
  const familyDraft = mapReport(drafts.find((item)=>item.audience==="family"));
  const clinicianPdf = await createReviewApprovalArtifact(clinicianDraft,patientModel,profile.display_name);
  const familyPdf = await createReviewApprovalArtifact(familyDraft,patientModel,profile.display_name);
  await required(db.rpc("approve_review_bundle_with_artifacts",{p_review_id:reviewId,p_approve_family:true,p_next_review_date:"2027-02-25",p_clinician_pdf_base64:clinicianPdf,p_family_pdf_base64:familyPdf,p_renderer_version:REPORT_RENDERER_VERSION}),"approve report bundle with immutable artifacts");
  await required(db.rpc("share_family_review_report",{p_report_id:familyDraft.id,p_notify:false}),"share approved family summary with individually authorised family account");
  approvedRows = await required(db.from("review_reports").select("id,review_id,audience,version,status,content,patient_id,title,source_snapshot,generation_provenance,reviewer_id,author_id,approved_by,evidence_snapshot,approved_at,supersedes_id,revoked_at,revocation_reason,sharing_status,shared_at,shared_by,created_at").in("id",[clinicianDraft.id,familyDraft.id]),"approved reports") as any[];
}

mkdirSync(resolve(process.cwd(),"output/pdf"),{recursive:true});
mkdirSync(resolve(process.cwd(),"output/phase75g"),{recursive:true});
const artifacts=[];
for (const report of approvedRows) {
  const artifact = await required(db.rpc("get_approved_report_artifact",{p_report_id:report.id}),`download ${report.audience} approved artifact`) as any;
  const bytes=Buffer.from(artifact.pdfBase64,"base64");
  const sha256=createHash("sha256").update(bytes).digest("hex");
  if (!artifact.available || sha256!==artifact.pdfSha256) throw new Error(`Approved ${report.audience} artifact checksum mismatch.`);
  const filename=report.audience==="clinician"?"priya-phase75g-clinical-review-report.pdf":"priya-phase75g-family-review-summary.pdf";
  writeFileSync(resolve(process.cwd(),`output/pdf/${filename}`),bytes);
  artifacts.push({reportId:report.id,audience:report.audience,version:report.version,status:report.status,sharingStatus:report.sharing_status,approvedAt:report.approved_at,reviewerId:report.reviewer_id,authorId:report.author_id,approverId:report.approved_by,evidenceReferenceIds:(report.evidence_snapshot??[]).map((item:any)=>item.id),rendererVersion:artifact.rendererVersion,sha256,byteLength:bytes.length,filename});
}
const familyDb=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const {data:familyAuth,error:familyAuthError}=await familyDb.auth.signInWithPassword({email:"family.monitor@threadline.com.au",password});
if(familyAuthError||!familyAuth.user) throw familyAuthError??new Error("Synthetic family sign-in failed.");
const clinicianArtifact=artifacts.find((item)=>item.audience==="clinician")!;
const familyArtifact=artifacts.find((item)=>item.audience==="family")!;
const familyVisibleReports=await required(familyDb.from("review_reports").select("id,audience,status,sharing_status").in("id",[clinicianArtifact.reportId,familyArtifact.reportId]),"family report visibility") as any[];
const familyDownload=await required(familyDb.rpc("get_approved_report_artifact",{p_report_id:familyArtifact.reportId}),"family approved artifact access") as any;
const {error:clinicianDenial}=await familyDb.rpc("get_approved_report_artifact",{p_report_id:clinicianArtifact.reportId});
if(familyVisibleReports.length!==1||familyVisibleReports[0].id!==familyArtifact.reportId||!familyDownload.available||!clinicianDenial) throw new Error("Family report access boundary verification failed.");
const corrected90=(physicalAll as any[]).filter((item)=>Number(item.weight_kg)===90 && item.record_status==="entered_in_error");
const record={schema:"threadline.monitor.phase75g-showcase-verification.v1",generatedAt:new Date().toISOString(),syntheticOnly:true,patient:{id:patient.id,givenName:patient.given_name},qaPatient:{id:qa.id,givenName:qa.given_name},corrections:{enteredInError90KgCount:corrected90.length,correctedMeasurementCount:resultCorrections.length,records:corrected90},activeHistory:{measurements:activeResults.length,physicalMeasurements:physical.length,medications:medications.length,tolerability:tolerability.length,goals:goals.length},reports:artifacts,accessBoundary:{clinicianDownloadedBothApprovedArtifacts:true,familyVisibleReportIds:familyVisibleReports.map((item)=>item.id),familyDownloadedApprovedFamilyArtifact:familyDownload.available===true,familyDeniedClinicianArtifact:Boolean(clinicianDenial)},normalGovernedWorkflow:true,externalDelivery:false};
writeFileSync(resolve(process.cwd(),"output/phase75g/showcase-verification.json"),`${JSON.stringify(record,null,2)}\n`);
console.log(JSON.stringify(record,null,2));

function makeState(reviewRow:any,sectionRows:any[]): DemoState {
  const sessionRows=sessions as any[];
  return { ...initialDemoState,currentUserId:auth.user!.id,users:[{id:auth.user!.id,displayName:profile.display_name,email:auth.user!.email!,role:"clinician",status:"approved",verificationState:"approved"}],
    patients:[{id:patient.id,givenName:patient.given_name,age:age(patient.birth_year),dateOfBirth:patient.date_of_birth,growthReferenceSex:patient.growth_reference_sex,label:"Synthetic patient",mode:patient.tracking_mode,nextReviewDate:patient.next_review_date,createdAt:patient.created_at}],
    measurementSessions:sessionRows.map((row)=>({id:row.id,patientId:row.patient_id,requestId:null,instrumentKey:"",instrumentVersion:"",definitionHash:"",informant:row.informant,status:"submitted",context:{},startedAt:"",savedAt:"",submittedAt:"",contributorId:row.contributor_id,invitationId:row.invitation_id,externalInformantId:row.external_informant_id,contributorLabel:row.contributor_label,responses:[]})),
    measurementResults:activeResults.map((row)=>{const session=sessionRows.find((item)=>item.id===row.session_id);return {id:row.id,sessionId:row.session_id,patientId:row.patient_id,instrumentKey:row.instrument_key,instrumentVersion:row.instrument_version,informant:row.informant,observedOn:row.observed_on,scoringKey:row.scoring_key,scoringVersion:row.scoring_version,values:row.values,answeredCounts:row.answered_counts,calculationProvenance:row.calculation_provenance,sourceKind:"collected",raterKey:session?.contributor_id??session?.external_informant_id??session?.invitation_id??`${row.informant}:unidentified`,raterLabel:session?.contributor_label??title(row.informant)};}),
    measurementBaselines:(baselines as any[]).map((row)=>({id:row.id,patientId:row.patient_id,resultId:row.result_id,measurementImportId:row.measurement_import_id,baselineType:row.baseline_type,confirmedAt:row.confirmed_at,confirmedBy:row.confirmed_by,note:row.note})),
    medicationEvents:(medications as any[]).map(camel) as any,interventionEvents:(interventions as any[]).map(camel) as any,tolerabilityObservations:(tolerability as any[]).map(camel) as any,physicalHealthMeasurements:(physical as any[]).map(camel) as any,personalisedGoals:(goals as any[]).map(camel) as any,goalProgress:(goalProgress as any[]).map(camel) as any,strengthReflections:(strengths as any[]).map(camel) as any,everydayObservations:(observations as any[]).map(camel) as any,measurementPlans:(plans as any[]).map(camel) as any,physicalMonitoringRequirements:(physicalRequirements as any[]).map(camel) as any,careActivityRecords:(careActivities as any[]).map(camel) as any,
    evidenceReferences:(evidenceReferences as any[]).map((row)=>({id:row.id,fullCitation:row.full_citation,publicationTitle:row.publication_title,authors:row.authors,publicationDate:row.publication_date,doi:row.doi,authoritativeUrl:row.authoritative_url,evidenceCategory:row.evidence_category,clinicalTopics:row.clinical_topics,relevantFindings:row.relevant_findings,evidenceSummary:row.evidence_summary,productRationale:row.product_rationale,applicabilityLimitations:row.applicability_limitations,sourceVersion:row.source_version,reviewStatus:row.review_status,reviewedOn:row.reviewed_on,provenance:row.provenance,relatedPublicationIds:row.related_publication_ids,isActive:row.is_active,updatedAt:row.updated_at})),
    evidenceMappings:(evidenceMappings as any[]).map((row)=>({referenceId:row.reference_id,featureKey:row.feature_key,relationshipType:row.relationship_type,rationale:row.rationale,status:row.status,reviewedOn:row.reviewed_on})),
    reviewInstances:[camel(reviewRow)] as any,reviewSections:sectionRows.map(camel) as any,
  };
}
function mapReport(row:any): ReviewReport { return {id:row.id,reviewId:row.review_id,patientId:row.patient_id,audience:row.audience,version:row.version,status:row.status,title:row.title,content:row.content,sourceSnapshot:row.source_snapshot,generationProvenance:row.generation_provenance,reviewerId:row.reviewer_id,authorId:row.author_id,approvedBy:row.approved_by,evidenceSnapshot:row.evidence_snapshot??[],approvedAt:row.approved_at,supersedesId:row.supersedes_id,revokedAt:row.revoked_at,revocationReason:row.revocation_reason??"",sharingStatus:row.sharing_status??"withheld",sharedAt:row.shared_at,sharedBy:row.shared_by,createdAt:row.created_at}; }
function camel(value:any){return Object.fromEntries(Object.entries(value).map(([key,item])=>[key.replace(/_([a-z])/g,(_,letter)=>letter.toUpperCase()),item]));}
function age(birthYear:number){return new Date().getUTCFullYear()-Number(birthYear);}
function title(value:string){return value.charAt(0).toUpperCase()+value.slice(1).replaceAll("_"," ");}
function message(error:unknown){return error instanceof Error?error.message:JSON.stringify(error);}
