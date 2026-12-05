import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createProfessionalReportPdf } from "../src/domain/professional-report";

const root=process.cwd();
const input=JSON.parse(readFileSync(resolve(root,"output/phase75b/report-render-input.json"),"utf8"));
const logoPng=readFileSync(resolve(root,"public/logo/threadline-logo.png"));
const nativeFetch=globalThis.fetch;
globalThis.fetch=(async (path: string | URL | Request,init?: RequestInit)=>{
  if (typeof path==="string" && path.startsWith("/")) return new Response(readFileSync(resolve(root,"public",path.slice(1))));
  return nativeFetch(path,init);
}) as typeof fetch;
(globalThis as any).Image=class { src=""; async decode(){} };
(globalThis as any).document={createElement:(name:string)=>{if(name!=="canvas")throw new Error(`Unsupported element ${name}`);return {width:0,height:0,getContext:()=>({drawImage:()=>{}}),toBlob:(callback:(value:Blob)=>void)=>callback(new Blob([logoPng],{type:"image/png"}))};}};
URL.createObjectURL=()=>"blob:threadline-logo";
URL.revokeObjectURL=()=>{};

const destination=resolve(root,"docs/reports/artifacts/phase-7-5b");
mkdirSync(destination,{recursive:true});
const manifest=[];
for(const report of input.reports){
  const bytes=await createProfessionalReportPdf(report,input.patient,input.reviewerName);
  const name=report.audience==="family"?`PRIYA_FAMILY_REVIEW_SUMMARY_V${report.version}.pdf`:`PRIYA_CLINICAL_REVIEW_REPORT_V${report.version}.pdf`;
  writeFileSync(resolve(destination,name),bytes);
  manifest.push({file:name,audience:report.audience,version:report.version,reportId:report.id,approvedAt:report.approvedAt,bytes:bytes.length});
}
writeFileSync(resolve(destination,"manifest.json"),`${JSON.stringify({syntheticOnly:true,rendererVersion:"phase75b-v2",generatedAt:new Date().toISOString(),artifacts:manifest},null,2)}\n`);
console.log(JSON.stringify(manifest,null,2));
