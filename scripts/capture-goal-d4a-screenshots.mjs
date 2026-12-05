import { execFile } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { createServer } from "vite";

const run = promisify(execFile);
const repository = resolve(import.meta.dirname, "..");
const preview = resolve(repository, "tmp", "goal-d4a-ui-preview");
const output = resolve(repository, "docs", "screenshots", "goal-d4a");
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 4186;

await rm(preview, { recursive: true, force: true });
await mkdir(preview, { recursive: true });
await mkdir(output, { recursive: true });
await writeFile(resolve(preview, "index.html"), '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Goal D4A Thread preview</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
await writeFile(resolve(preview, "styles.css"), '@import "../../src/styles.css";\n@source "../../src";\n');
await writeFile(resolve(preview, "main.tsx"), `
import React from "react";
import { createRoot } from "react-dom/client";
import "/styles.css";
import { FamilyHome } from "${slash(resolve(repository, "src", "app", "FamilyHome.tsx"))}";
import { ClinicianHome } from "${slash(resolve(repository, "src", "app", "ClinicianHome.tsx"))}";
import { ConnectedProductsPanel } from "${slash(resolve(repository, "src", "app", "ConnectedProductsPanel.tsx"))}";
import { ThreadlineLogo } from "${slash(resolve(repository, "src", "ui", "brand.tsx"))}";
function Preview(){const view=new URLSearchParams(location.search).get("view")??"family";return <div className="min-h-screen bg-workspace-bg"><header className="border-b border-divider bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><ThreadlineLogo className="h-8 w-auto"/><span className="rounded-full bg-warning-light px-3 py-1 text-xs font-semibold text-warning">Synthetic data only</span></div></header>{view==="family"?<FamilyHome onOpenPatient={()=>{}} onOpenThread={()=>{}}/>:view==="clinician"?<ClinicianHome onOpenPatient={()=>{}} onOpenThread={()=>{}}/>:<main className="mx-auto max-w-4xl p-5 md:p-8"><ConnectedProductsPanel/></main>}</div>}
createRoot(document.getElementById("root")!).render(<Preview/>);
`);

const mockDemo = `
import { initialDemoState } from "${slash(resolve(repository, "src", "data", "fixtures.ts"))}";
const query=new URLSearchParams(location.search); const role=query.get("view")==="family"?"family":"clinician";
const user={...initialDemoState.users.find((item)=>item.role===role),id:role==="family"?"family-d4a":"clinician-d4a",displayName:role==="family"?"Synthetic parent":"Dr Maya Chen",role,status:role==="clinician"?"approved":"active",email:role+".monitor@threadline.com.au"};
const patient={...initialDemoState.patients[0],id:"patient-priya",givenName:"Priya",mode:role==="family"?"family_independent":"clinician_connected"};
const received={id:"received-d4a",patientId:patient.id,connectionId:"connection-d4a",itemKey:"screening-parent",itemVersion:1,contract:"measurement-exchange/1.1",category:"screening",instrumentKey:"provisional-screening",instrumentVersion:"0.1",originSystem:"snap5",originRecordId:"source-d4a",originVersion:1,currentStatus:"current",clinicalStatus:role==="family"?"family_provided_history":"awaiting_clinician_review",baselineStatus:"not_baseline",derivativeReviewRequired:false,provenanceRoutes:[],itemSnapshot:{payload:{instrument:{displayName:"Provisional screening response"},informant:{role:"parent",displayName:"Synthetic parent"},measuredAt:"2026-11-27T04:00:00.000Z",scoring:{available:false}}},receivedAt:"2026-11-27T04:01:00.000Z"};
const connection={id:"connection-d4a",patientId:patient.id,sourceSystem:"snap5",status:"active",currentGrantVersion:1,feedCursor:2,establishedAt:"2026-11-27T03:00:00.000Z",lastSuccessfulSyncAt:"2026-11-27T04:01:00.000Z",failureSince:null,disconnectedAt:null,disconnectReason:"",remoteRevokeStatus:"not_required",syncMode:"automatic",selectionMode:"all_eligible",pendingCount:0,deadLetterCount:0,currentItemCount:1};
const localSession={...initialDemoState.measurementSessions[0],id:"session-d4a",patientId:patient.id,status:"submitted",informant:"parent",instrumentKey:"swan-interim",submittedAt:"2026-11-26T03:00:00.000Z",savedAt:"2026-11-26T03:00:00.000Z"};
const state={...initialDemoState,currentUserId:user.id,users:[user],patients:[patient],relationships:role==="clinician"?[{id:"relationship-d4a",patientId:patient.id,userId:user.id,displayName:user.displayName,role:"lead_clinician",status:"active",createdAt:"2026-11-20"}]:[{id:"relationship-d4a",patientId:patient.id,userId:user.id,displayName:user.displayName,role:"guardian",status:"active",createdAt:"2026-11-20"}],actions:initialDemoState.actions.map((item)=>({...item,patientId:patient.id,audience:role})),measurementRequests:initialDemoState.measurementRequests.map((item)=>({...item,patientId:patient.id})),measurementSessions:[localSession],receivedThreadItems:[received],productConnections:[connection],threadConnectionRequests:[],threadActivity:[{id:"activity-d4a",patientId:patient.id,connectionId:connection.id,event:"sync.item_committed",actorType:"system",occurredAt:received.receivedAt,detail:{item_key:received.itemKey}}],patientInvitations:[],accountClosureRequests:[],notificationPreferences:[],reminderPreferences:[],reviewReports:[],clinicalReviews:[]};
const noop=async()=>undefined; const result=async()=>({requestId:"request-d4a",requestCode:"synthetic-request-code"});
export function useDemo(){return {state,user,store:{accessiblePatients:()=>state.patients,patientForUser:()=>patient},completeAction:noop,familyStartMeasurement:noop,setReminderPreference:noop,addPatient:noop,acceptPatientInvitation:noop,recordConsentEvent:noop,createThreadConnectionRequest:result,disconnectThreadConnection:noop,syncThreadConnection:async()=>({events:0,committed:0,failed:0}),previewThreadInvitation:async()=>({}),establishThreadInvitation:noop};}
`;

const server = await createServer({ root: preview, configFile: resolve(repository, "vite.config.ts"), publicDir: resolve(repository, "public"), logLevel: "error", server: { host: "127.0.0.1", port, strictPort: true }, plugins: [{ name: "goal-d4a-mocks", enforce: "pre", resolveId(source, importer){ const path=importer?.replaceAll("\\", "/")??""; if(source==="./use-demo"&&path.includes("/src/app/")) return "\0goal-d4a-use-demo"; return null; }, load(id){ if(id==="\0goal-d4a-use-demo") return mockDemo; return null; } }] });
try {
  await server.listen();
  await capture("family-home-mobile.png", "?view=family", "500,2400");
  await capture("clinician-home-desktop.png", "?view=clinician", "1440,2200");
  await capture("thread-settings-desktop.png", "?view=settings", "1440,2200");
} finally {
  await server.close();
  await rm(preview, { recursive: true, force: true });
}

async function capture(file, query, size) {
  await run(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", `--window-size=${size}`, "--virtual-time-budget=4000", `--screenshot=${resolve(output, file)}`, `http://127.0.0.1:${port}/${query}`]);
}
function slash(value){ return `/@fs/${value.replaceAll("\\", "/")}`; }
