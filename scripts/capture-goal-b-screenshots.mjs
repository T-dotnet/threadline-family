import { execFile } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { createServer } from "vite";

const run = promisify(execFile);
const repository = resolve(import.meta.dirname, "..");
const preview = resolve(repository, "tmp", "goal-b-ui-preview");
const output = resolve(repository, "docs", "screenshots", "goal-b");
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 4180;

await rm(preview, { recursive: true, force: true });
await mkdir(preview, { recursive: true });
await mkdir(output, { recursive: true });
await writeFile(resolve(preview, "index.html"), '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Goal B local preview</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
await writeFile(resolve(preview, "styles.css"), '@import "../../src/styles.css";\n@source "../../src";\n');
await writeFile(resolve(preview, "main.tsx"), `
import React from "react";
import { createRoot } from "react-dom/client";
import "/styles.css";
import { FamilyClinicianPanels } from "${slash(resolve(repository, "src", "app", "FamilyClinicianPanels.tsx"))}";
import { ExternalCollection } from "${slash(resolve(repository, "src", "app", "ExternalCollection.tsx"))}";
import { ThreadlineLogo } from "${slash(resolve(repository, "src", "ui", "brand.tsx"))}";
function Preview(){
  const view=new URLSearchParams(location.search).get("view")??"clinician";
  if(view==="teacher") return <ExternalCollection token="synthetic-teacher-invitation"/>;
  const family=view==="family";
  return <main className="min-h-screen bg-workspace-bg text-heading"><header className="border-b border-divider bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4"><ThreadlineLogo className="h-8 w-auto"/><span className="rounded-full bg-warning-light px-3 py-1 text-xs font-semibold text-warning">Local synthetic preview</span></div></header><div className="mx-auto max-w-6xl px-5 py-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Care</p><h1 className="mt-2 font-serif text-4xl font-light">Priya</h1><p className="mt-2 text-sm text-text-secondary">Synthetic patient · {family?"Family view":"Clinician view"}</p><FamilyClinicianPanels patientId="patient-priya"/></div></main>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
`);

const mockDemo = `
import { initialDemoState } from "${slash(resolve(repository, "src", "data", "fixtures.ts"))}";
const family=new URLSearchParams(location.search).get("view")==="family";
const user=family?{id:"family-asha",displayName:"Asha Kumar",role:"family",status:"active"}:{id:"clinician-maya",displayName:"Dr Maya Chen",role:"clinician",status:"approved"};
const resources=[
 {id:"resource-1",key:"healthdirect-adhd-overview",version:1,title:"ADHD overview",description:"Plain-language general information about ADHD and available support.",audience:["family","clinician"],authoritativeSource:"Healthdirect Australia",authoritativeUrl:"https://www.healthdirect.gov.au/conditions/disability-and-developmental-disorders/attention-deficit-disorder-add-or-adhd",applicability:"General Australian health information. It is not a patient-specific recommendation.",sharingPermission:"link_only",evidenceReferenceIds:["healthdirect-adhd-overview"],reviewStatus:"in_review",reviewDueOn:"2027-05-27",provisional:true,isActive:true},
 {id:"resource-2",key:"healthdirect-adhd-medicines",version:1,title:"Understanding ADHD medicines",description:"General information about ADHD medicines and consumer medicine information.",audience:["family","clinician"],authoritativeSource:"Healthdirect Australia",authoritativeUrl:"https://www.healthdirect.gov.au/medicines/adhd-medicine",applicability:"General medicines literacy only. It does not advise whether a person should start, stop or change a medicine.",sharingPermission:"link_only",evidenceReferenceIds:["healthdirect-adhd-medicines"],reviewStatus:"in_review",reviewDueOn:"2027-05-27",provisional:true,isActive:true}
];
const state={...initialDemoState,users:[user],currentUserId:user.id,clinicalResources:resources,resourceShares:[{id:"share-1",patientId:"patient-priya",resourceId:"resource-1",sharedBy:"clinician-maya",note:"General background requested during the review.",status:"shared",sharedAt:"2026-11-27T03:00:00Z",withdrawnAt:null}],careCommunicationThreads:[{id:"thread-1",patientId:"patient-priya",subject:"Clarify the next parent questionnaire",communicationType:"information_request",status:"open",createdBy:"family-asha",closedBy:null,closedAt:null,createdAt:"2026-11-27T01:00:00Z",updatedAt:"2026-11-27T02:00:00Z"}],careCommunicationEntries:[{id:"entry-1",threadId:"thread-1",patientId:"patient-priya",authorId:"family-asha",authorRole:"family",body:"Can you confirm when the next parent questionnaire is due?",createdAt:"2026-11-27T01:00:00Z"},{id:"entry-2",threadId:"thread-1",patientId:"patient-priya",authorId:"clinician-maya",authorRole:"clinician",body:"The current request is due next Tuesday. The date is also shown in Measures.",createdAt:"2026-11-27T02:00:00Z"}],contextualExplanations:[{key:"uc-05-parent-and-teacher-comparisons",title:"Parent and teacher perspectives",rationale:"Different reports remain separate.",plainLanguageRationale:"Parents, teachers and young people may notice different things in different settings. Their responses stay separate.",featureKey:"multi-informant-monitoring",referenceIds:[],audiences:["clinician","family"],version:1,reviewStatus:"in_review",provenance:{},useCaseId:"UC-05",contextualQuestion:"",detailedRationale:"",evidenceStatus:["evidence-informed design"],limitations:[],designDecisions:[],mustNotSay:[],interfaceLocations:[],demoVisible:true},{key:"uc-12-personalised-goals",title:"Personalised goals",rationale:"Goals remain distinct from instrument scores.",plainLanguageRationale:"Goals record what matters to the child and family. Progress notes do not prove that treatment caused a change.",featureKey:"personalised-goals",referenceIds:[],audiences:["clinician","family"],version:1,reviewStatus:"in_review",provenance:{},useCaseId:"UC-12",contextualQuestion:"",detailedRationale:"",evidenceStatus:["proposed configuration"],limitations:[],designDecisions:[],mustNotSay:[],interfaceLocations:[],demoVisible:true}]};
const noop=async()=>undefined;
export function useDemo(){return {state,user,createCareCommunication:noop,replyCareCommunication:noop,closeCareCommunication:noop,shareClinicalResource:noop,withdrawClinicalResource:noop};}
`;

const invitation = `{
 patientGivenName:"Priya",requestedBy:"Dr Maya Chen",recipientRole:"teacher",recipientDescription:"The requesting clinician and authorised care team",expiresAt:"2026-12-10T10:00:00.000Z",status:"pending",sessionId:null,sessionStatus:null,savedAt:null,responses:[],participationNotice:{key:"teacher_participation",version:1,content:"Taking part is voluntary. Your response is shared only with the requesting clinician and authorised care team for this synthetic demonstration.",contentHash:"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},definition:{key:"swan",version:"synthetic-v1",displayName:"Synthetic questionnaire",description:"Synthetic test definition",instructions:["Choose one response."],completionText:[],eligibleInformants:["teacher"],items:[{key:"item-1",prompt:"Completes a familiar task",responseType:"single_choice",required:true,domainKey:"attention",options:[{value:0,label:"Example"}]}],domains:[{key:"attention",label:"Attention"}],scoring:{key:"mean",version:"1",method:"domain_mean"}}
}`;
const mockSupabase = `export const supabase={rpc:async(name)=>name==="get_collection_invitation"?{data:${invitation},error:null}:{data:"session",error:null}};`;

const server = await createServer({ root: preview, configFile: resolve(repository, "vite.config.ts"), publicDir: resolve(repository, "public"), logLevel: "error", server: { host: "127.0.0.1", port, strictPort: true }, plugins: [{ name: "goal-b-mocks", enforce: "pre", resolveId(source, importer){ const path=importer?.replaceAll("\\","/")??""; if((source==="./use-demo"&&path.endsWith("/src/app/FamilyClinicianPanels.tsx"))||(source==="../app/use-demo"&&path.endsWith("/src/ui/evidence-info.tsx"))) return "\0goal-b-use-demo"; if(source==="../lib/supabase"&&path.endsWith("/src/app/ExternalCollection.tsx")) return "\0goal-b-supabase"; return null; }, load(id){ if(id==="\0goal-b-use-demo") return mockDemo; if(id==="\0goal-b-supabase") return mockSupabase; return null; } }] });

try { await server.listen(); await capture("clinician-care-communication.png","?view=clinician","1440,1400"); await capture("family-resources-mobile.png","?view=family","820,1350"); await capture("teacher-participation.png","?view=teacher","1100,1250"); } finally { await server.close(); await rm(preview,{recursive:true,force:true}); }

async function capture(file,query,size){ await run(chrome,["--headless=new","--disable-gpu","--no-sandbox","--hide-scrollbars",`--window-size=${size}`,"--virtual-time-budget=2500",`--screenshot=${resolve(output,file)}`,`http://127.0.0.1:${port}/${query}`]); }
function slash(value){ return `/@fs/${value.replaceAll("\\","/")}`; }
