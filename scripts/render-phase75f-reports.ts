import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createProfessionalReportPdf, REPORT_RENDERER_VERSION } from "../src/domain/professional-report.ts";

const root=process.cwd();
const input=JSON.parse(readFileSync(resolve(root,"output/phase75b/report-render-input.json"),"utf8"));
const logoPng=readFileSync(resolve(root,"public/logo/threadline-logo.png"));
const nativeFetch=globalThis.fetch;
globalThis.fetch=(async (path:string|URL|Request,init?:RequestInit)=>typeof path==="string"&&path.startsWith("/")?new Response(readFileSync(resolve(root,"public",path.slice(1)))):nativeFetch(path,init)) as typeof fetch;
(globalThis as any).Image=class { src=""; async decode(){} };
(globalThis as any).document={createElement:(name:string)=>{if(name!=="canvas")throw new Error(`Unsupported element ${name}`);return {width:0,height:0,getContext:()=>({drawImage:()=>{}}),toBlob:(callback:(value:Blob)=>void)=>callback(new Blob([logoPng],{type:"image/png"}))};}};
URL.createObjectURL=()=>"blob:threadline-logo";
URL.revokeObjectURL=()=>{};

const evidenceSnapshot=[
  {id:"aadpa-2022",fullCitation:"Australian ADHD Professionals Association. Australian evidence-based clinical practice guideline for attention deficit hyperactivity disorder. 2022.",sourceVersion:"2022",reviewStatus:"in_review",reviewedOn:null,featureKeys:["measurement-based-care","physical-health-cardiovascular"]},
  {id:"admire-2026",fullCitation:"ADMiRE. Functional benchmark for measurement-based ADHD care. 2026 reference edition.",sourceVersion:"2026",reviewStatus:"in_review",reviewedOn:null,featureKeys:["structured-clinical-reviews","longitudinal-outcomes"]},
  {id:"dundee-2015",fullCitation:"Coghill D, Seth S. Effective management of attention-deficit/hyperactivity disorder through structured re-assessment: the Dundee ADHD Clinical Care Pathway. 2015.",sourceVersion:"2015",reviewStatus:"in_review",reviewedOn:null,featureKeys:["measurement-based-care","measurement-scheduling"]},
];

const complex=input.reports.map((report:any)=>({
  ...report,
  content:{...report.content,evidenceSnapshot,reportData:{...report.content.reportData,evidenceSnapshot}},
  evidenceSnapshot,
}));
const short=complex.map((report:any)=>({
  ...structuredClone(report),
  id:`${report.id}-short`,
  version:1,
  supersedesId:null,
  title:report.audience==="family"?"Concise family review summary":"Concise clinical review report",
  content:{...structuredClone(report.content),reportData:{...structuredClone(report.content.reportData),measurements:report.content.reportData.measurements.slice(-4),physicalHealth:report.content.reportData.physicalHealth.slice(-2),tolerability:report.content.reportData.tolerability.slice(-2),medicationHistory:report.content.reportData.medicationHistory.slice(-2),careActivities:[]},evidenceSnapshot:evidenceSnapshot.slice(0,2)},
  evidenceSnapshot:evidenceSnapshot.slice(0,2),
}));

const destination=resolve(root,"docs/reports/artifacts/phase-7-5f");
mkdirSync(destination,{recursive:true});
const artifacts=[];
for(const [kind,reports] of [["COMPLEX",complex],["SHORT",short]] as const){
  for(const report of reports){
    const bytes=await createProfessionalReportPdf(report,input.patient,input.reviewerName);
    const audience=report.audience==="family"?"FAMILY_REVIEW_SUMMARY":"CLINICAL_REVIEW_REPORT";
    const name=`PRIYA_${audience}_${kind}.pdf`;
    writeFileSync(resolve(destination,name),bytes);
    artifacts.push({file:name,kind:kind.toLowerCase(),audience:report.audience,sourceReportId:report.id.replace(/-short$/,""),sourceApprovedAt:report.approvedAt,rendererVersion:REPORT_RENDERER_VERSION,bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")});
  }
}
writeFileSync(resolve(destination,"manifest.json"),`${JSON.stringify({schema:"threadline.monitor.phase75f-report-showcase.v1",syntheticOnly:true,source:"Persisted Priya report snapshot captured from the independent Monitor Supabase project, with governed scientific-reference snapshots added for this showcase render.",rendererVersion:REPORT_RENDERER_VERSION,generatedAt:new Date().toISOString(),artifacts},null,2)}\n`);
console.log(JSON.stringify(artifacts,null,2));
