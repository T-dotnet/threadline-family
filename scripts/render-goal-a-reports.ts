import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createProfessionalReportPdf, REPORT_RENDERER_VERSION } from "../src/domain/professional-report.ts";

const root=process.cwd();
const input=JSON.parse(readFileSync(resolve(root,"output/phase75b/report-render-input.json"),"utf8"));
const logoPng=readFileSync(resolve(root,"public/logo/threadline-logo.png"));
const nativeFetch=globalThis.fetch;
globalThis.fetch=(async(path:string|URL|Request,init?:RequestInit)=>typeof path==="string"&&path.startsWith("/")?new Response(readFileSync(resolve(root,"public",path.slice(1)))):nativeFetch(path,init)) as typeof fetch;
(globalThis as any).Image=class{src="";async decode(){}};
(globalThis as any).document={createElement:(name:string)=>{if(name!=="canvas")throw new Error(`Unsupported element ${name}`);return{width:0,height:0,getContext:()=>({drawImage:()=>{}}),toBlob:(callback:(value:Blob)=>void)=>callback(new Blob([logoPng],{type:"image/png"}))};}};
URL.createObjectURL=()=>"blob:threadline-logo";
URL.revokeObjectURL=()=>{};

const clinicalInformation=[
  {id:"goal-a-diagnosis",recordType:"diagnosis_history",status:"confirmed",title:"Existing diagnosis confirmed from synthetic source record",detail:"Recorded by the synthetic clinician. Monitor did not determine the diagnosis.",observedOn:"2026-11-27",setting:""},
  {id:"goal-a-school",recordType:"school_performance",status:"reported",title:"School participation observation",detail:"The synthetic review recorded improved task completion in a supported classroom period.",observedOn:"2026-11-27",setting:"school"},
  {id:"goal-a-review",recordType:"medication_response_review",status:"reviewed",title:"Medication response reviewed",detail:"The synthetic clinician reviewed measurement, physical-health and tolerability records and entered the agreed actions separately.",observedOn:"2026-11-27",setting:"consultation"},
];
const structuredTolerability=[
  {id:"goal-a-tolerability-1",symptom:"Difficulty settling to sleep",observationKey:"sleep",responseState:"answered",severity:"mild",impact:"mild",notes:"Reported by the parent in this synthetic record.",informant:"parent",isBaseline:false,observedOn:"2026-11-20",treatmentContext:"Current synthetic treatment period"},
  {id:"goal-a-tolerability-2",symptom:"Appetite observation",observationKey:"appetite",responseState:"not_collected",severity:"not_known",impact:"not_known",notes:"No response was collected for this observation date.",informant:"parent",isBaseline:false,observedOn:"2026-11-27",treatmentContext:"Current synthetic treatment period"},
];

const destination=resolve(root,"docs/reports/artifacts/goal-a");
mkdirSync(destination,{recursive:true});
const artifacts=[];
for(const source of input.reports){
  const report=structuredClone(source);
  report.id=`goal-a-${source.audience}-report`;
  report.version=1;
  report.supersedesId=null;
  report.status="draft";
  report.approvedAt=null;
  report.title=source.audience==="family"?"Goal A synthetic family review summary":"Goal A synthetic clinical review report";
  report.content={...report.content,reportData:{...report.content.reportData,physicalHealth:report.content.reportData.physicalHealth.filter((item:any)=>item.weightKg===null||item.weightKg<60),tolerability:structuredTolerability,clinicalInformation:source.audience==="clinician"?clinicalInformation:[]},limitations:[...(report.content.limitations??[]),"Goal A provisional configurations are for synthetic evaluation only and are not clinically approved."]};
  const bytes=await createProfessionalReportPdf(report,input.patient,input.reviewerName);
  const name=source.audience==="family"?"PRIYA_GOAL_A_FAMILY_REVIEW_SUMMARY_DRAFT.pdf":"PRIYA_GOAL_A_CLINICAL_REVIEW_REPORT_DRAFT.pdf";
  writeFileSync(resolve(destination,name),bytes);
  artifacts.push({file:name,audience:source.audience,status:"draft",syntheticOnly:true,rendererVersion:REPORT_RENDERER_VERSION,bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")});
}
writeFileSync(resolve(destination,"manifest.json"),`${JSON.stringify({schema:"threadline.monitor.goal-a-report-examples.v1",generatedAt:new Date().toISOString(),syntheticOnly:true,approvalStatus:"draft_examples_not_approved_artifacts",source:"Existing synthetic Priya report snapshot with Goal A factual records added only for local rendering.",artifacts},null,2)}\n`);
console.log(JSON.stringify(artifacts,null,2));
