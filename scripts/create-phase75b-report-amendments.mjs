import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
const refresh = process.argv.includes("--refresh");
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split=line.indexOf("="); return [line.slice(0,split),line.slice(split+1)]; }));
const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth:{ persistSession:false, autoRefreshToken:false } });
const { data:auth, error:authError } = await db.auth.signInWithPassword({ email:"clinician.monitor@threadline.com.au", password });
if (authError || !auth.user) throw authError ?? new Error("Synthetic clinician sign-in failed.");
async function required(promise,label){const {data,error}=await promise;if(error)throw new Error(`${label}: ${error.message}`);return data;}
const verificationPdfBase64=Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n").toString("base64");

const patient = await required(db.from("patients").select("id,given_name,birth_year,date_of_birth,growth_reference_sex,tracking_mode,next_review_date,created_at,is_synthetic").eq("given_name","Priya").single(),"Priya patient");
if (!patient.is_synthetic) throw new Error("Report amendment script refuses non-synthetic data.");
const approved = await required(db.from("review_reports").select("id,review_id,audience,version,content,approved_at").eq("patient_id",patient.id).eq("status","approved").order("version",{ascending:false}),"approved reports");
const existingDrafts = await required(db.from("review_reports").select("id,review_id,audience,version,content").eq("patient_id",patient.id).eq("status","draft").order("version",{ascending:false}),"existing report drafts");
const v2Snapshots = await required(db.from("review_report_approval_snapshots").select("report_id").eq("renderer_version","phase75b-v2"),"existing Phase 7.5B snapshots");
const selected = ["clinician","family"].map((audience)=>approved.find((report)=>report.audience===audience)).filter(Boolean);
if (selected.length!==2) throw new Error("Approved clinician and family reports are required.");
const sessions = await required(db.from("measurement_sessions").select("id,contributor_id,contributor_label,invitation_id,informant").eq("patient_id",patient.id),"measurement sessions");
const profile = await required(db.from("profiles").select("display_name").eq("id",auth.user.id).single(),"clinician profile");
const measurementRows = await required(db.from("measurement_results").select("id,session_id,patient_id,instrument_key,instrument_version,informant,observed_on,scoring_key,scoring_version,values,answered_counts,calculation_provenance").eq("patient_id",patient.id).order("observed_on"),"measurement results");
const medicationRows = await required(db.from("medication_events").select("id,event_type,medication_name,formulation,dose_value,dose_unit,schedule,adherence,reason,occurred_on,source_kind,source_record_key").eq("patient_id",patient.id).order("occurred_on"),"medication history");
const interventionRows = await required(db.from("intervention_events").select("id,intervention_type,title,detail,occurred_on,ended_on,source_kind,source_record_key").eq("patient_id",patient.id).order("occurred_on"),"intervention history");
const tolerabilityRows = await required(db.from("tolerability_observations").select("id,symptom,severity,observed_on,informant,treatment_context,is_baseline,original_response,source_kind,source_record_key").eq("patient_id",patient.id).order("observed_on"),"tolerability history");
const physicalRows = await required(db.from("physical_health_measurements").select("id,observed_on,height_cm,weight_kg,systolic_bp,diastolic_bp,heart_rate,bmi,age_months,height_z,height_percentile,weight_z,weight_percentile,bmi_z,bmi_percentile,calculation_provenance,growth_reference,context,source_kind,source_record_key").eq("patient_id",patient.id).order("observed_on"),"physical health history");
const goalRows = await required(db.from("personalised_goals").select("id,title,description,owner_type,measurement_type,unit,target_date,status,source_kind,source_record_key").eq("patient_id",patient.id),"goals");
const strengthRows = await required(db.from("strength_reflections").select("id,category,reflection,observed_on,informant,source_kind,source_record_key").eq("patient_id",patient.id),"strengths");
const observationRows = await required(db.from("everyday_observations").select("id,category,observation_date,observation,informant,version,source_kind,source_record_key").eq("patient_id",patient.id),"observations");

const measurementData=measurementRows.map((row)=>{const session=sessions.find((item)=>item.id===row.session_id);return {id:row.id,sessionId:row.session_id,patientId:row.patient_id,instrumentKey:row.instrument_key,instrumentVersion:row.instrument_version,informant:row.informant,observedOn:row.observed_on,scoringKey:row.scoring_key,scoringVersion:row.scoring_version,values:row.values,answeredCounts:row.answered_counts,calculationProvenance:row.calculation_provenance,sourceKind:"collected",raterKey:session?.contributor_id??session?.invitation_id??`${row.informant}:unidentified`,raterName:session?.contributor_label??title(row.informant)};});
const medicationData=medicationRows.map((row)=>camel(row));
const interventionData=interventionRows.map((row)=>camel(row));
const tolerabilityData=tolerabilityRows.map((row)=>camel(row));
const physicalData=physicalRows.map((row)=>camel(row));
const goalData=goalRows.map((row)=>camel(row));
const strengthData=strengthRows.map((row)=>camel(row));
const observationData=observationRows.map((row)=>camel(row));

const drafts=[];
for (const prior of selected) {
  if (!refresh && v2Snapshots.some((snapshot)=>snapshot.report_id===prior.id)) continue;
  let draft = refresh ? null : existingDrafts.find((item)=>item.audience===prior.audience && item.content?.assuranceAmendment?.phase==="7.5B");
  if (!draft) {
    const draftId = await required(db.rpc("create_report_amendment",{p_report_id:prior.id}),`create ${prior.audience} amendment`);
    draft = await required(db.from("review_reports").select("id,review_id,audience,version,content").eq("id",draftId).single(),`load ${prior.audience} amendment`);
  }
  const content = structuredClone(draft.content);
  const reportData = content.reportData ?? {};
  reportData.measurements = prior.audience==="family" ? measurementData.filter((item)=>item.informant==="parent") : measurementData;
  reportData.medicationHistory=medicationData;
  reportData.interventionHistory=interventionData;
  reportData.tolerability=tolerabilityData;
  reportData.physicalHealth=physicalData;
  reportData.goals=goalData;
  reportData.strengths=prior.audience==="family"?strengthData.filter((item)=>item.informant==="parent"):strengthData;
  reportData.observations=prior.audience==="family"?observationData.filter((item)=>item.informant==="parent"):observationData;
  reportData.roles = {
    ...(reportData.roles ?? {}),
    reviewingClinician:{id:auth.user.id,name:profile.display_name},
    author:{id:auth.user.id,name:profile.display_name},
    approver:{id:auth.user.id,name:profile.display_name},
  };
  content.reportData=reportData;
  content.assuranceAmendment={phase:"7.5B",reason:"Independent assurance correction of report attribution, rater separation, chart ranges, elapsed dates, medication detail and source snapshot completeness.",syntheticOnly:true};
  const sourceSnapshot={phase:"7.5B",syntheticOnly:true,capturedAt:new Date().toISOString(),patientId:patient.id,measurementResultIds:measurementRows.map((item)=>item.id),medicationEventIds:medicationRows.map((item)=>item.id),interventionEventIds:interventionRows.map((item)=>item.id),tolerabilityObservationIds:tolerabilityRows.map((item)=>item.id),physicalHealthMeasurementIds:physicalRows.map((item)=>item.id),goalIds:goalRows.map((item)=>item.id),strengthReflectionIds:strengthRows.map((item)=>item.id),everydayObservationIds:observationRows.map((item)=>item.id),reportData};
  await required(db.rpc("update_draft_report_assurance_snapshot",{p_report_id:draft.id,p_content:content,p_source_snapshot:sourceSnapshot}),`update ${draft.audience} amendment`);
  drafts.push(draft);
}
for (const draft of drafts) await required(db.rpc("approve_review_report_with_artifact",{p_report_id:draft.id,p_next_review_date:null,p_pdf_base64:verificationPdfBase64,p_renderer_version:"phase75f-v1"}),`approve ${draft.audience} amendment`);
const latestApproved = await required(db.from("review_reports").select("id,review_id,patient_id,audience,version,status,title,content,source_snapshot,generation_provenance,reviewer_id,author_id,approved_by,evidence_snapshot,approved_at,supersedes_id,revoked_at,revocation_reason,sharing_status,shared_at,shared_by,created_at").eq("patient_id",patient.id).eq("status","approved").order("version",{ascending:false}),"corrected approved reports");
const corrected = ["clinician","family"].map((audience)=>latestApproved.find((report)=>report.audience===audience));
const snapshots = await required(db.from("review_report_approval_snapshots").select("report_id,approver_id,approver_name,approved_at,renderer_version,content_sha256,source_snapshot_sha256").in("report_id",corrected.map((report)=>report.id)),"approval snapshots");
if (snapshots.length!==2 || snapshots.some((item)=>item.approver_id!==auth.user.id || item.renderer_version!=="phase75b-v2")) throw new Error("Phase 7.5B report approval snapshots are incomplete.");
const output={phase:"7.5B",syntheticOnly:true,patient:patient.given_name,reports:corrected.map((report)=>({id:report.id,audience:report.audience,version:report.version})),snapshots:snapshots.map((item)=>({reportId:item.report_id,approverName:item.approver_name,approvedAt:item.approved_at,rendererVersion:item.renderer_version,contentSha256:item.content_sha256,sourceSnapshotSha256:item.source_snapshot_sha256})),externalDelivery:false};
mkdirSync(new URL("../output/phase75b/",import.meta.url),{recursive:true});
writeFileSync(new URL("../output/phase75b/report-amendments.json",import.meta.url),`${JSON.stringify(output,null,2)}\n`);
const age = patient.date_of_birth ? Math.floor((Date.now()-Date.parse(`${patient.date_of_birth}T00:00:00Z`))/(365.2425*86400000)) : new Date().getUTCFullYear()-patient.birth_year;
const renderInput={patient:{id:patient.id,givenName:patient.given_name,age,dateOfBirth:patient.date_of_birth,growthReferenceSex:patient.growth_reference_sex,label:"Synthetic patient",mode:patient.tracking_mode,nextReviewDate:patient.next_review_date,createdAt:patient.created_at},reviewerName:profile.display_name,reports:corrected.map((row)=>({id:row.id,reviewId:row.review_id,patientId:row.patient_id,audience:row.audience,version:row.version,status:row.status,title:row.title,content:row.content,sourceSnapshot:row.source_snapshot,generationProvenance:row.generation_provenance,reviewerId:row.reviewer_id,authorId:row.author_id,approvedBy:row.approved_by,evidenceSnapshot:row.evidence_snapshot??[],approvedAt:row.approved_at,supersedesId:row.supersedes_id,revokedAt:row.revoked_at,revocationReason:row.revocation_reason??"",sharingStatus:row.sharing_status??"withheld",sharedAt:row.shared_at,sharedBy:row.shared_by,createdAt:row.created_at}))};
writeFileSync(new URL("../output/phase75b/report-render-input.json",import.meta.url),`${JSON.stringify(renderInput,null,2)}\n`);
console.log(JSON.stringify(output,null,2));

function title(value){const text=String(value??"");return text.charAt(0).toUpperCase()+text.slice(1).replaceAll("_"," ");}
function camel(value){return Object.fromEntries(Object.entries(value).map(([key,item])=>[key.replace(/_([a-z])/g,(_,letter)=>letter.toUpperCase()),item]));}
