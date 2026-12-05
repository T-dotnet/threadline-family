import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { createServer } from "vite";

const projectUrl=process.env.SUPABASE_URL;
const anonKey=process.env.SUPABASE_ANON_KEY;
const credentialPath=process.env.MONITOR_EVALUATION_CREDENTIAL_PATH;
if(!projectUrl||!anonKey||!credentialPath)throw new Error("SUPABASE_URL, SUPABASE_ANON_KEY and MONITOR_EVALUATION_CREDENTIAL_PATH are required.");
const credentials=JSON.parse(await readFile(credentialPath,"utf8"));
const root=process.cwd();
const gpCorrectionOnly=process.env.MON015_GP_CORRECTION_ONLY==="true";
const destination=resolve(root,gpCorrectionOnly?"docs/reports/artifacts/mon015-final-gp-correction":"docs/reports/artifacts/mon015-report-design-v2-corrected");
await mkdir(destination,{recursive:true});
const logoPng=await readFile(resolve(root,"public/logo/threadline-logo.png"));
const nativeFetch=globalThis.fetch;
globalThis.fetch=async(path,init)=>typeof path==="string"&&path.startsWith("/")?new Response(await readFile(resolve(root,"public",path.slice(1)))):nativeFetch(path,init);
globalThis.Image=class{src="";async decode(){}};
globalThis.document={createElement:(name)=>{if(name!=="canvas")throw new Error(`Unsupported element ${name}`);return{width:0,height:0,getContext:()=>({drawImage:()=>{}}),toBlob:(callback)=>callback(new Blob([logoPng],{type:"image/png"}))};}};
URL.createObjectURL=()=>"blob:threadline-logo";URL.revokeObjectURL=()=>{};
const vite=await createServer({root,configFile:false,appType:"custom",server:{middlewareMode:true},logLevel:"error"});
const {createApprovedReportPdfBase64,REPORT_RENDERER_VERSION}=await vite.ssrLoadModule("/src/domain/professional-report.ts");

const account=(email)=>{const value=credentials.accounts.find((item)=>item.email===email);if(!value?.password)throw new Error(`Approved local password unavailable for ${email}.`);return value;};
async function signedIn(email){const value=account(email);const client=createClient(projectUrl,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});const auth=await client.auth.signInWithPassword({email,password:value.password});if(auth.error)throw auth.error;return{client,user:auth.data.user};}
const required=async(promise,label)=>{const result=await promise;if(result.error)throw new Error(`${label}: ${result.error.message}`);return result.data;};
const camel=(row)=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key.replace(/_([a-z])/g,(_,letter)=>letter.toUpperCase()),value]));
const formatDateAu=(value)=>new Intl.DateTimeFormat("en-AU",{day:"numeric",month:"short",year:"numeric",timeZone:"Australia/Sydney"}).format(new Date(`${value}T00:00:00+11:00`));
const reportModel=(row)=>({id:row.id,reviewId:row.review_id,patientId:row.patient_id,audience:row.audience,version:row.version,status:row.status,title:row.title,documentType:row.document_type,templateKey:row.template_key,templateVersion:row.template_version,content:row.content,sourceSnapshot:row.source_snapshot,generationProvenance:row.generation_provenance,reviewerId:row.reviewer_id,authorId:row.author_id,approvedBy:row.approved_by,evidenceSnapshot:row.evidence_snapshot??[],approvedAt:row.approved_at,supersedesId:row.supersedes_id,revokedAt:row.revoked_at,revocationReason:row.revocation_reason??"",sharingStatus:row.sharing_status??"withheld",sharedAt:row.shared_at,sharedBy:row.shared_by,createdAt:row.created_at});
const reportColumns="id,review_id,patient_id,audience,version,status,title,document_type,template_key,template_version,content,source_snapshot,generation_provenance,reviewer_id,author_id,approved_by,evidence_snapshot,approved_at,supersedes_id,revoked_at,revocation_reason,sharing_status,shared_at,shared_by,created_at";
const patientModel=(row)=>({id:row.id,givenName:row.given_name,age:Math.floor((Date.parse("2026-11-28T00:00:00Z")-Date.parse(`${row.date_of_birth}T00:00:00Z`))/(365.2425*86400000)),dateOfBirth:row.date_of_birth,growthReferenceSex:row.growth_reference_sex,label:"Synthetic patient",mode:row.tracking_mode,nextReviewDate:row.next_review_date,createdAt:row.created_at});

async function assemble(client,patient,reviewerId,reviewerName){
  const [results,sessions,baselines,medication,tolerability,physical,goals,strengths,sleep,sleepDiary,requests]=await Promise.all([
    required(client.from("measurement_results").select("id,session_id,patient_id,instrument_key,instrument_version,informant,observed_on,scoring_key,scoring_version,values,answered_counts,calculation_provenance").eq("patient_id",patient.id).order("observed_on"),"measurement results"),
    required(client.from("measurement_sessions").select("id,contributor_id,invitation_id,contributor_label,context").eq("patient_id",patient.id),"measurement sessions"),
    required(client.from("measurement_baselines").select("id,result_id,baseline_type,confirmed_at,note").eq("patient_id",patient.id).is("revoked_at",null),"measurement baselines"),
    required(client.from("current_medication_events").select("id,event_type,medication_name,formulation,dose_value,dose_unit,schedule,adherence,reason,occurred_on,source_kind,source_record_key").eq("patient_id",patient.id).order("occurred_on"),"medication history"),
    required(client.from("tolerability_observations").select("id,observation_key,response_state,symptom,severity,impact,notes,observed_on,informant,treatment_context,is_baseline,original_response,source_kind,source_record_key").eq("patient_id",patient.id).order("observed_on"),"tolerability history"),
    required(client.from("current_physical_health_measurements").select("id,observed_on,height_cm,weight_kg,systolic_bp,diastolic_bp,heart_rate,bmi,calculation_provenance,growth_reference,context,source_kind,source_record_key,record_status").eq("patient_id",patient.id).eq("record_status","active").order("observed_on"),"physical health"),
    required(client.from("personalised_goals").select("id,title,description,owner_type,measurement_type,unit,target_date,status,source_kind,source_record_key").eq("patient_id",patient.id),"goals"),
    required(client.from("strength_reflections").select("id,category,reflection,observed_on,informant,source_kind,source_record_key").eq("patient_id",patient.id),"strengths"),
    required(client.from("sleep_observations").select("id,observed_on,informant,response_state,sleep_latency_band,bedtime,wake_time,context,baseline_status,source_snapshot").eq("patient_id",patient.id).order("observed_on"),"sleep observations"),
    required(client.from("sleep_diary_entries").select("id,diary_date,response_state,bedtime,sleep_onset_time,wake_time,night_wakings,daytime_impact,informant").eq("patient_id",patient.id).order("diary_date"),"sleep diary"),
    required(client.from("measurement_requests").select("id,respondent,status,due_date,display_name").eq("patient_id",patient.id).in("status",["issued","pending","in_progress","overdue"]),"outstanding requests"),
  ]);
  const bySession=new Map(sessions.map((item)=>[item.id,item]));
  const measurements=results.map((row)=>{const session=bySession.get(row.session_id);return{id:row.id,sessionId:row.session_id,patientId:row.patient_id,instrumentKey:row.instrument_key,instrumentVersion:row.instrument_version,informant:row.informant,observedOn:row.observed_on,scoringKey:row.scoring_key,scoringVersion:row.scoring_version,values:row.values,answeredCounts:row.answered_counts,calculationProvenance:row.calculation_provenance,sourceKind:"collected",raterKey:session?.context?.raterKey??session?.contributor_id??session?.invitation_id??`${row.informant}:unidentified`,raterName:session?.contributor_label??row.informant};});
  return{reviewDate:"2026-11-28",nextReviewDate:"2027-02-28",roles:{reviewingClinician:{id:reviewerId,name:reviewerName},author:{id:reviewerId,name:reviewerName},approver:{id:reviewerId,name:reviewerName}},measurements,measurementBaselines:baselines.map(camel),medicationHistory:medication.map(camel),interventionHistory:[],tolerability:tolerability.map(camel),physicalHealth:physical.map(camel),goals:goals.map(camel),strengths:strengths.map(camel),observations:[],sleepObservations:sleep.map(camel),sleepDiary:sleepDiary.map(camel),missingInformation:requests.map((item)=>`${item.display_name}: ${item.respondent} contribution ${item.status}${item.due_date?` (due ${formatDateAu(item.due_date)})`:""}.`),clinicalInformation:[],careActivities:[],physicalMonitoringRequirements:[]};
}

function contentFor(patientName,data,kind="clinical"){
  const summary=`A factual measurement-based care review for ${patientName}. Parent, teacher, child and clinician contributions remain distinct.`;
  if(kind==="family")return{presentationRelease:"goal-e1b-v1",reviewType:"continuing_care",whatWasDiscussed:`We reviewed ${patientName}'s recent progress, priorities and agreed next steps.`,familyNarrative:"",progress:["The care team reviewed the information available for this review."],outstanding:`We are still waiting for ${patientName}'s teacher's questionnaire.`,agreedGoals:data.goals.map((item)=>item.title),treatmentDecisions:"",actions:"Continue the agreed monitoring plan and contact the care team if circumstances change.",familyNextSteps:"Complete any requested check-ins before the next review.",reportData:{...data,measurements:data.measurements.filter((item)=>item.informant==="parent")},limitations:[],missingInformation:data.missingInformation,sourceReferences:[]};
  return{presentationRelease:"goal-e1b-v1",reviewType:"continuing_care",summary,sections:{preparation:{summary:"Available longitudinal measurements, physical health, tolerability, goals and source provenance were reviewed."},symptoms:{findings:"Compatible measures are shown by date and informant without combining distinct raters."},treatment:{findings:"Medication, physical health and tolerability records are presented factually without automated recommendation."},goals:{findings:data.goals.map((item)=>item.title).join("; ")},findings:{findings:"The clinician reviewed the complete record.",decisions:"Clinical decisions remain clinician-authored."},actions:{actions:"Continue the agreed monitoring schedule.",supportStrategies:"Review missing information when available.",responsibilities:"Clinician and family responsibilities remain explicit."}},reportData:data,limitations:["Recorded changes do not establish treatment effect."],missingInformation:data.missingInformation,evidenceSnapshot:[]};
}

function purposeContent(patientName,data,reportType,authorisation=null){
  const base=contentFor(patientName,data,reportType==="family_summary"?"family":"clinical");
  if(reportType==="primary_care_update")return{...base,designVersion:"2.0",practice:{name:"Harbour Paediatrics",address:"18 Harbour Street, Melbourne VIC 3000",phone:"03 9000 0100",secureMessagingId:""},gp:{name:"Dr Emma Taylor",practice:"Riverside Family Practice",address:"42 Riverside Road, Melbourne VIC 3000",salutation:"Dr Taylor"},clinician:{role:"Clinician",providerNumber:"Not applicable in synthetic evaluation"},gpSummary:`${patientName}'s longitudinal parent and teacher measurements, physical health observations and treatment record were reviewed with the family. The monitoring plan and next review arrangements remain as recorded in the approved clinical review.`,plan:"Continue the agreed measurement schedule. Review outstanding teacher information and the next recorded physical health check at the planned follow-up."};
  if(reportType==="discharge_summary"){const hasPhysical=data.physicalHealth.length>0;return{...base,designVersion:"2.0",transfer:{kind:"transfer",receivingClinician:"Dr Samuel Rossi",receivingService:"Community Child Health Service",fromService:"Harbour Paediatrics",date:"2026-11-28",reason:"The family is moving care to a new service.",summary:`Care for ${patientName} included longitudinal measurement, family goals and clinician-authored review decisions${hasPhysical?", together with recorded physical health monitoring":""}. Original informant contributions remain separate in the transferred record.`,handover:"Continue compatible measurement series, preserve each informant identity and review the outstanding actions with the family."},openActions:[{what:"Confirm the next measurement schedule with the family."},...(hasPhysical?[{what:"Review the latest physical health record at the first appointment."}]:[])]};}
  if(reportType==="school_monitoring_summary")return{...base,designVersion:"2.0",reportData:{...base.reportData,goals:base.reportData.goals.map((item)=>({...item,shareSchool:true})),strengths:base.reportData.strengths.map((item)=>({...item,shareSchool:true}))},school:{schoolName:"Rivergum Primary School",yearLevel:"Year 6",clinicianNote:`Please continue the classroom supports already agreed with ${patientName}'s family.`,supports:["Predictable written instructions","A quiet place for independent work"],requests:[`Complete the next teacher questionnaire about ${patientName}.`,`Tell the family and care team what is working at school.`]},schoolConsent:{valid:true,authorisationId:authorisation,grantedBy:`${patientName}'s parent`,grantedAt:"2026-11-28T09:00:00.000Z",scope:["school_progress_summary"],includeSocialFunctioning:false}};
  return{...base,designVersion:"2.0"};
}

async function renderAndApprove(client,row,patient,reviewerName,nextReviewDate,saveAs){
  const report=reportModel(row);const base64=await createApprovedReportPdfBase64(report,patient,reviewerName);const approval=await required(client.rpc("approve_review_report_with_artifact",{p_report_id:row.id,p_next_review_date:nextReviewDate,p_pdf_base64:base64,p_renderer_version:REPORT_RENDERER_VERSION}),`approve ${row.title}`);if(saveAs)await writeFile(resolve(destination,saveAs),Buffer.from(base64,"base64"));return{reportId:row.id,title:row.title,documentType:row.document_type,version:row.version,sha256:approval,bytes:Buffer.byteLength(base64,"base64"),file:saveAs??null};
}

async function runCase({email,patientName,additionalTypes=[],save}){
  const {client,user}=await signedIn(email);const profile=await required(client.from("profiles").select("display_name").eq("id",user.id).single(),"profile");const patientRow=await required(client.from("patients").select("id,given_name,date_of_birth,growth_reference_sex,tracking_mode,next_review_date,created_at").eq("given_name",patientName).single(),`${patientName} patient`);const patient=patientModel(patientRow);const data=await assemble(client,patient,user.id,profile.display_name);
  const resumable=await required(client.from("review_instances").select("id,status").eq("patient_id",patient.id).eq("reviewer_id",user.id).in("status",["preparing","in_progress","draft_completed"]).order("created_at",{ascending:false}).limit(1),`load resumable ${patientName} review`);
  const reviewId=resumable[0]?.id??await required(client.rpc("start_clinical_review_with_configuration",{p_patient_id:patient.id,p_review_type:"continuing_care",p_configuration_key:"focused_follow_up",p_scheduled_on:"2026-11-28"}),`start ${patientName} review`);
  let existingDrafts=await required(client.from("review_reports").select("id,document_type").eq("review_id",reviewId).eq("status","draft"),`load existing ${patientName} drafts`);
  if(existingDrafts.length===0){
    for(const [key,value] of Object.entries(contentFor(patientName,data).sections))await required(client.rpc("save_review_section",{p_review_id:reviewId,p_section_key:key,p_status:"reviewed",p_content:value,p_source_references:[],p_status_reason:""}),`save ${patientName} ${key}`);
    await required(client.rpc("generate_review_outputs",{p_review_id:reviewId,p_next_review_date:"2027-02-28",p_care_plan:{presentationRelease:"goal-e1b-v1",goals:data.goals,actions:["Continue agreed monitoring"],nextReviewDate:"2027-02-28"},p_clinician_report:contentFor(patientName,data),p_family_summary:contentFor(patientName,data,"family")}),`generate ${patientName} reports`);
    existingDrafts=await required(client.from("review_reports").select("id,document_type").eq("review_id",reviewId).eq("status","draft"),`reload ${patientName} drafts`);
  }
  const desired=Object.fromEntries(existingDrafts.map((row)=>[row.document_type,row.id]));
  for(const type of additionalTypes)if(!desired[type])desired[type]=await required(client.rpc("prepare_additional_review_report",{p_review_id:reviewId,p_report_type:type}),`prepare ${patientName} ${type}`);
  const draftRows=await required(client.from("review_reports").select(reportColumns).eq("review_id",reviewId).eq("status","draft").order("created_at"),`load ${patientName} drafts`);
  const artifacts=[];
  let schoolAuthorisation=null;
  if(additionalTypes.includes("school_monitoring_summary"))schoolAuthorisation=await required(client.rpc("record_school_report_authorisation",{p_patient_id:patient.id,p_recipient_name:"Rivergum Primary School",p_granted_by_name:`${patientName}'s parent`,p_include_social_functioning:false,p_expires_at:null,p_reason:"Purpose-specific authority for the private MON-015 school report evaluation artifact."}),`record ${patientName} school report authority`);
  for(const row of draftRows){const replacement=purposeContent(patientName,data,row.document_type,schoolAuthorisation);await required(client.rpc("update_draft_report_assurance_snapshot",{p_report_id:row.id,p_content:replacement,p_source_snapshot:{presentationRelease:"mon015-report-design-v2",patientId:patient.id,measurementResultIds:data.measurements.map((item)=>item.id),syntheticOnly:true,schoolAuthorisationId:row.document_type==="school_monitoring_summary"?schoolAuthorisation:null}}),`bind ${patientName} report content`);row.content=replacement;row.source_snapshot={presentationRelease:"mon015-report-design-v2",patientId:patient.id,measurementResultIds:data.measurements.map((item)=>item.id),syntheticOnly:true};const filename=Object.entries(save).find(([type])=>desired[type]===row.id)?.[1];artifacts.push(await renderAndApprove(client,row,patient,profile.display_name,"2027-02-28",filename));}
  if(patientName==="Priya"){const share=await required(client.rpc("share_family_review_report",{p_report_id:desired.family_summary,p_notify:false}),"share Priya family summary");if(share.recipientCount!==1)throw new Error("Priya family summary recipient authorisation is incomplete.");}
  return{patient:patientName,reviewId,artifacts};
}

async function runGpCorrection(){
  const {client,user}=await signedIn("lin.mon004@threadline.com.au");
  const profile=await required(client.from("profiles").select("display_name").eq("id",user.id).single(),"profile");
  const patientRow=await required(client.from("patients").select("id,given_name,date_of_birth,growth_reference_sex,tracking_mode,next_review_date,created_at").eq("given_name","Noah").single(),"Noah patient");
  const patient=patientModel(patientRow);
  const priorRows=await required(client.from("review_reports").select("id,review_id").eq("patient_id",patient.id).eq("document_type","primary_care_update").eq("status","approved").order("approved_at",{ascending:false}).limit(1),"latest approved GP report");
  const prior=priorRows[0];if(!prior)throw new Error("An approved GP report is required for the governed correction.");
  const existingDrafts=await required(client.from("review_reports").select("id").eq("supersedes_id",prior.id).eq("status","draft").limit(1),"existing GP amendment");
  const draftId=existingDrafts[0]?.id??await required(client.rpc("create_report_amendment",{p_report_id:prior.id}),"create GP report amendment");
  const row=await required(client.from("review_reports").select(reportColumns).eq("id",draftId).single(),"load GP report amendment");
  const data=await assemble(client,patient,user.id,profile.display_name);
  const replacement=purposeContent("Noah",data,"primary_care_update");
  const sourceSnapshot={presentationRelease:"mon015-final-gp-correction",patientId:patient.id,measurementResultIds:data.measurements.map((item)=>item.id),syntheticOnly:true,supersedesReportId:prior.id};
  await required(client.rpc("update_draft_report_assurance_snapshot",{p_report_id:row.id,p_content:replacement,p_source_snapshot:sourceSnapshot}),"bind corrected GP report content");
  row.content=replacement;row.source_snapshot=sourceSnapshot;
  const artifact=await renderAndApprove(client,row,patient,profile.display_name,"2027-02-28","03_GP_Progress_Letter_Noah_Final.pdf");
  return{patient:"Noah",reviewId:prior.review_id,artifacts:[artifact]};
}

const results=[];
if(gpCorrectionOnly)results.push(await runGpCorrection());
else{
  results.push(await runCase({email:"lin.mon004@threadline.com.au",patientName:"Noah",additionalTypes:["primary_care_update"],save:{clinical_review:"01_Clinical_Review_Report_Noah.pdf",primary_care_update:"03_GP_Progress_Letter_Noah.pdf"}}));
  results.push(await runCase({email:"lin.mon004@threadline.com.au",patientName:"Priya",additionalTypes:[],save:{family_summary:"02_Family_Review_Summary_Priya.pdf"}}));
  results.push(await runCase({email:"lin.mon004@threadline.com.au",patientName:"Kai",additionalTypes:["discharge_summary"],save:{discharge_summary:"04_Transfer_of_Care_Summary_Kai.pdf"}}));
  results.push(await runCase({email:"lin.mon004@threadline.com.au",patientName:"Zoe",additionalTypes:["school_monitoring_summary"],save:{school_monitoring_summary:"05_School_Progress_Summary_Zoe.pdf"}}));
}
const requiredFiles=results.flatMap((item)=>item.artifacts).filter((item)=>item.file);const expectedCount=gpCorrectionOnly?1:5;if(requiredFiles.length!==expectedCount)throw new Error(`Expected ${expectedCount} required report artifacts, received ${requiredFiles.length}.`);
const manifest={schema:gpCorrectionOnly?"threadline.monitor.mon015-final-gp-correction.v1":"threadline.monitor.approved-report-design.v2",generatedAt:new Date().toISOString(),designVersion:"2.0",rendererVersion:REPORT_RENDERER_VERSION,normalWorkflow:true,approvedArtifactsPersisted:true,externalDelivery:false,syntheticOnly:true,reports:requiredFiles};
await writeFile(resolve(destination,"manifest.json"),`${JSON.stringify(manifest,null,2)}\n`);console.log(JSON.stringify(manifest,null,2));await vite.close();
