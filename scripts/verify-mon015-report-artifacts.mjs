import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const root=process.cwd();
const projectUrl=process.env.SUPABASE_URL,anonKey=process.env.SUPABASE_ANON_KEY,credentialPath=process.env.MONITOR_EVALUATION_CREDENTIAL_PATH;
if(!projectUrl||!anonKey||!credentialPath)throw new Error("SUPABASE_URL, SUPABASE_ANON_KEY and MONITOR_EVALUATION_CREDENTIAL_PATH are required.");
const directory=resolve(root,process.env.MON015_ARTIFACT_DIRECTORY||"docs/reports/artifacts/mon015-report-design-v2-corrected");
const manifest=JSON.parse(await readFile(resolve(directory,"manifest.json"),"utf8"));
const credentials=JSON.parse(await readFile(credentialPath,"utf8"));
const account=credentials.accounts.find((item)=>item.email==="lin.mon004@threadline.com.au");
if(!account?.password)throw new Error("Approved local clinician credential is unavailable.");
const client=createClient(projectUrl,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
const auth=await client.auth.signInWithPassword({email:account.email,password:account.password});
if(auth.error)throw auth.error;
const checks=[];
for(const report of manifest.reports){
  const result=await client.rpc("get_approved_report_artifact",{p_report_id:report.reportId});
  if(result.error)throw result.error;
  if(!result.data?.available||!result.data.pdfBase64)throw new Error(`Approved artifact unavailable for ${report.file}.`);
  const hosted=Buffer.from(result.data.pdfBase64,"base64"),local=await readFile(resolve(directory,report.file));
  const hostedSha=createHash("sha256").update(hosted).digest("hex"),localSha=createHash("sha256").update(local).digest("hex");
  if(hostedSha!==report.sha256||localSha!==report.sha256||!hosted.equals(local))throw new Error(`Artifact checksum mismatch for ${report.file}.`);
  checks.push({file:report.file,reportId:report.reportId,sha256:report.sha256,bytes:local.length,hostedBytesMatch:true});
}
const output={schema:"threadline.monitor.mon015-approved-artifact-verification.v1",generatedAt:new Date().toISOString(),designVersion:"2.0",checks,passed:true,syntheticOnly:true};
await writeFile(resolve(directory,"artifact-verification.json"),`${JSON.stringify(output,null,2)}\n`);
console.log(JSON.stringify(output,null,2));
