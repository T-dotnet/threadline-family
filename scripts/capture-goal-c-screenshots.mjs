import { execFile } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { createServer } from "vite";

const run = promisify(execFile);
const repository = resolve(import.meta.dirname, "..");
const preview = resolve(repository, "tmp", "goal-c-ui-preview");
const output = resolve(repository, "docs", "screenshots", "goal-c");
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 4181;

await rm(preview, { recursive: true, force: true });
await mkdir(preview, { recursive: true });
await mkdir(output, { recursive: true });
await writeFile(resolve(preview, "index.html"), '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Goal C local preview</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
await writeFile(resolve(preview, "styles.css"), '@import "../../src/styles.css";\n@source "../../src";\n');
await writeFile(resolve(preview, "main.tsx"), `
import React, { useEffect } from "react";
import { createRoot } from "react-dom/client";
import "/styles.css";
import { initialDemoState } from "${slash(resolve(repository, "src", "data", "fixtures.ts"))}";
import { IntegrationReadinessPanel } from "${slash(resolve(repository, "src", "app", "IntegrationReadinessPanel.tsx"))}";
import { MeasurementPanel } from "${slash(resolve(repository, "src", "app", "MeasurementPanel.tsx"))}";
import { SecureReportSharing } from "${slash(resolve(repository, "src", "app", "SecureReportSharing.tsx"))}";
import { ThreadlineLogo } from "${slash(resolve(repository, "src", "ui", "brand.tsx"))}";
const report={id:"report-goalc",reviewId:"review-goalc",patientId:"patient-priya",audience:"clinician",version:2,status:"approved",title:"Synthetic primary care update",documentType:"primary_care_update",templateKey:"primary_care_update",templateVersion:1,content:{summary:"Synthetic factual monitoring update prepared for demonstration."},sourceSnapshot:{synthetic:true},generationProvenance:{method:"deterministic"},reviewerId:"clinician-maya",authorId:"clinician-maya",approvedBy:"clinician-maya",evidenceSnapshot:[],approvedAt:"2026-11-27T04:00:00Z",supersedesId:"report-goalc-v1",revokedAt:null,revocationReason:"",sharingStatus:"withheld",sharedAt:null,sharedBy:null,createdAt:"2026-11-27T04:00:00Z"};
function Preview(){
 const view=new URLSearchParams(location.search).get("view")??"readiness";
 useEffect(()=>{setTimeout(()=>{if(view==="import"){const button=[...document.querySelectorAll("button")].find((item)=>item.textContent?.includes("Preview Evidence Package"));button?.click();} if(view==="messaging")document.querySelector("details")?.setAttribute("open","");},50)},[view]);
 return <main className="min-h-screen bg-workspace-bg text-heading"><header className="border-b border-divider bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4"><ThreadlineLogo className="h-8 w-auto"/><span className="rounded-full bg-warning-light px-3 py-1 text-xs font-semibold text-warning">Local synthetic preview</span></div></header><div className="mx-auto max-w-6xl px-5 py-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Connected ecosystem</p><h1 className="mt-2 font-serif text-4xl font-light">{view==="readiness"?"Integration readiness":view==="import"?"Evidence continuity":"Secure report delivery"}</h1><p className="mt-2 mb-6 text-sm text-text-secondary">Synthetic development environment. No external system is connected.</p>{view==="readiness"?<IntegrationReadinessPanel/>:view==="import"?<MeasurementPanel patientId="patient-priya"/>:<div className="rounded-2xl bg-white p-6"><h2 className="font-serif text-2xl">Approved reports</h2><SecureReportSharing report={report as any}/></div>}</div></main>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
`);

const mockDemo = `
import { initialDemoState } from "${slash(resolve(repository, "src", "data", "fixtures.ts"))}";
const user={...initialDemoState.users.find((item)=>item.id==="clinician-maya"),status:"approved"};
const report={id:"report-goalc",patientId:"patient-priya",version:2};
const provider={id:"provider-goalc",clinicianName:"Dr Synthetic Recipient",practiceName:"Synthetic Primary Care",organisationIdentifier:"ORG-SYNTH",providerIdentifier:"PROVIDER-SYNTH",messagingAddress:"SYNTH001",capabilities:["REF_I12_PDF"],active:true,synthetic:true};
const message={id:"message-goalc",patientId:"patient-priya",reportId:report.id,reportVersion:2,supersedesReportId:"report-goalc-v1",recipientId:provider.id,recipientSnapshot:{},messageIdentifier:"MON-SYNTHETIC-GOALC",idempotencyKey:"goal-c",status:"import_confirmed",transportProvider:"synthetic",messageSnapshot:{},contentSha256:"a".repeat(64),pdfBytes:184320,encodedPayloadBytes:245760,messageBytes:247040,attemptCount:1,failureCode:"",failureDetail:"",preparedBy:user.id,preparedAt:"2026-11-27T04:00:00Z",submittedAt:"2026-11-27T04:01:00Z",acknowledgedAt:"2026-11-27T04:01:05Z",synthetic:true};
const state={...initialDemoState,currentUserId:user.id,users:[user,...initialDemoState.users.filter((item)=>item.id!==user.id)],syntheticProviderDirectory:[provider],secureMessages:[message],secureAcknowledgements:[{id:"ack-goalc",messageId:message.id,acknowledgementIdentifier:"ACK-GOALC",code:"AA",detail:"Synthetic receiving system accepted responsibility for import.",receivedAt:"2026-11-27T04:01:05Z",synthetic:true}]};
const noop=async()=>undefined;
export function useDemo(){return {state,user,refresh:noop,startMeasurementSession:noop,saveMeasurementResponse:noop,submitMeasurementSession:noop,confirmMeasurementBaseline:noop,importEvidencePackage:noop,importMeasurement:noop,reviewEvidenceImportItem:noop,prepareSyntheticSecureMessage:noop,submitSyntheticSecureMessage:noop,retrySyntheticSecureMessage:noop,cancelSyntheticSecureMessage:noop};}
`;

const server = await createServer({ root: preview, configFile: resolve(repository, "vite.config.ts"), publicDir: resolve(repository, "public"), logLevel: "error", server: { host: "127.0.0.1", port, strictPort: true }, plugins: [{ name: "goal-c-mocks", enforce: "pre", resolveId(source, importer){ const path=importer?.replaceAll("\\","/")??""; if(source==="./use-demo"&&path.includes("/src/app/")) return "\0goal-c-use-demo"; if(source==="../app/use-demo"&&path.includes("/src/ui/")) return "\0goal-c-use-demo"; return null; }, load(id){ if(id==="\0goal-c-use-demo") return mockDemo; return null; } }] });

try { await server.listen(); await capture("integration-readiness.png","?view=readiness","1440,1100"); await capture("evidence-package-preview.png","?view=import","1440,1800"); await capture("secure-messaging-acknowledgement.png","?view=messaging","1300,1200"); } finally { await server.close(); await rm(preview,{recursive:true,force:true}); }

async function capture(file,query,size){ await run(chrome,["--headless=new","--disable-gpu","--no-sandbox","--hide-scrollbars",`--window-size=${size}`,"--virtual-time-budget=3000",`--screenshot=${resolve(output,file)}`,`http://127.0.0.1:${port}/${query}`]); }
function slash(value){ return `/@fs/${value.replaceAll("\\","/")}`; }
