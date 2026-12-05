import { execFile } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { createServer } from "vite";

const run = promisify(execFile);
const repository = resolve(import.meta.dirname, "..");
const preview = resolve(repository, "tmp", "goal-d2-ui-preview");
const output = resolve(repository, "docs", "screenshots", "goal-d2");
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 4183;

await rm(preview, { recursive: true, force: true });
await mkdir(preview, { recursive: true });
await mkdir(output, { recursive: true });
await writeFile(resolve(preview, "index.html"), '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Goal D2 local preview</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
await writeFile(resolve(preview, "styles.css"), '@import "../../src/styles.css";\n@source "../../src";\n');
await writeFile(resolve(preview, "main.tsx"), `
import React from "react";
import { createRoot } from "react-dom/client";
import "/styles.css";
import { SleepMonitoringPanel, CheckInBurdenPanel, ChildParticipationPanel, CareModeTransitionPanel } from "${slash(resolve(repository, "src", "app", "GoalD2Panels.tsx"))}";
import { ThreadlineLogo } from "${slash(resolve(repository, "src", "ui", "brand.tsx"))}";
function Preview(){const view=new URLSearchParams(location.search).get("view")??"care";return <main className="min-h-screen bg-workspace-bg text-heading"><header className="border-b border-divider bg-white"><div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4"><ThreadlineLogo className="h-8 w-auto"/><span className="rounded-full bg-warning-light px-3 py-1 text-xs font-semibold text-warning">Local synthetic preview</span></div></header><div className="mx-auto max-w-5xl px-4 py-7"><p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">Priya · Synthetic patient</p><h1 className="mt-2 font-serif text-4xl font-light">{view==="family"?"Measures":"Care"}</h1><div className="mt-6 grid gap-6">{view==="care"?<><SleepMonitoringPanel patientId="patient-priya"/><ChildParticipationPanel patientId="patient-priya"/></>:view==="family"?<><CheckInBurdenPanel patientId="patient-priya"/><CareModeTransitionPanel patientId="patient-priya"/></>:<ChildParticipationPanel patientId="patient-priya"/>}</div></div></main>}
createRoot(document.getElementById("root")!).render(<Preview/>);
`);

const mockDemo = `
import { initialDemoState } from "${slash(resolve(repository, "src", "data", "fixtures.ts"))}";
const query=new URLSearchParams(location.search); const role=query.get("view")==="family"?"family":"clinician";
const user={id:role==="family"?"family-goald2":"clinician-goald2",displayName:role==="family"?"Synthetic Parent":"Dr Maya Chen",role,status:"approved",subtitle:"Synthetic account",email:role==="family"?"family.monitor@threadline.com.au":"clinician.monitor@threadline.com.au"};
const state={...initialDemoState,currentUserId:user.id,users:[user],patients:initialDemoState.patients.map((patient)=>patient.id==="patient-priya"?{...patient,mode:role==="family"?"family_independent":"clinician_connected"}:patient),sleepObservations:[{id:"sleep-1",sleepRecordId:"record-1",patientId:"patient-priya",observedOn:"2026-11-20",informant:"parent",responseState:"answered",sleepLatencyBand:"31_to_60_minutes",bedtime:"20:30",wakeTime:"07:00",context:"Settling took longer on two school nights.",stageKey:"stable_care",linkedMedicationEventId:null,baselineStatus:"provisional_baseline",sourceKind:"structured_observation",sourceRecordKey:"sleep-1",createdAt:"2026-11-20"}],sleepLayerActivations:[{id:"activation-1",patientId:"patient-priya",layerKey:"seven_night_diary",status:"active",activatedOn:"2026-11-21",dueOn:"2026-11-28",rationale:"Clarify the reported pattern",governanceSnapshot:{},createdAt:"2026-11-21"}],sleepDiaryEntries:[{id:"diary-1",activationId:"activation-1",patientId:"patient-priya",diaryDate:"2026-11-21",responseState:"answered",bedtime:"20:35",sleepOnsetTime:"21:15",wakeTime:"07:00",nightWakings:0,daytimeImpact:"No impact reported",informant:"parent",createdAt:"2026-11-21"},{id:"diary-2",activationId:"activation-1",patientId:"patient-priya",diaryDate:"2026-11-22",responseState:"not_sure",bedtime:null,sleepOnsetTime:null,wakeTime:null,nightWakings:null,daytimeImpact:"",informant:"parent",createdAt:"2026-11-22"}],checkInBudgetConfigurations:[{audience:"parent",targetSeconds:300,ceilingSeconds:600,maximumOptionalInstruments:1,version:1,clinicalStatus:"provisional"},{audience:"child",targetSeconds:180,ceilingSeconds:300,maximumOptionalInstruments:1,version:1,clinicalStatus:"provisional"}],measurementRequests:[{id:"request-1",patientId:"patient-priya",displayName:"SWAN parent check-in",respondent:"parent",status:"in_progress"}],childParticipationProfiles:[{id:"profile-1",patientId:"patient-priya",status:"enabled",participationMode:"clinician_facilitated",remoteCollectionEnabled:false,guardianAuthority:"confirmed",assentStatus:"agreed",confidentialityScope:"shared_with_care_team",updatedAt:"2026-11-27"}],childStructuredContributions:[{id:"child-1",patientId:"patient-priya",profileId:"profile-1",observedOn:"2026-11-27",category:"what_helps",responseKind:"short_text",responseValue:{text:"A quiet first step helps me start homework."},ageAtContribution:9,createdAt:"2026-11-27"}],careModeTransitions:role==="family"?[{id:"transition-1",patientId:"patient-priya",fromMode:"family_independent",toMode:"clinician_connected",status:"requested",requestedClinicianEmail:"clinician.monitor@threadline.com.au",sharingScope:{measurements:true,sleep:true,goals:true,documents:false},preservationSnapshot:{},requestedAt:"2026-11-27",resolvedAt:null,resolutionNote:""}]:[]};
const noop=async()=>undefined; const id=async()=>"synthetic-id";
export function useDemo(){return {state,user,recordSleepObservation:id,activateSleepLayer:id,recordSleepDiaryEntry:id,configureChildParticipation:id,recordChildContribution:id,requestClinicianConnection:id,confirmCareModeTransition:id,refresh:noop};}
`;

const server = await createServer({ root: preview, configFile: resolve(repository, "vite.config.ts"), publicDir: resolve(repository, "public"), logLevel: "error", server: { host: "127.0.0.1", port, strictPort: true }, plugins: [{ name: "goal-d2-mocks", enforce: "pre", resolveId(source, importer){ const path=importer?.replaceAll("\\","/")??""; if(source==="./use-demo"&&path.includes("/src/app/")) return "\0goal-d2-use-demo"; return null; }, load(id){ if(id==="\0goal-d2-use-demo") return mockDemo; return null; } }] });
try { await server.listen(); await capture("clinician-sleep-and-child.png", "?view=care", "1440,3000"); await capture("family-burden-and-transition-mobile.png", "?view=family", "500,2200"); } finally { await server.close(); await rm(preview, { recursive: true, force: true }); }

async function capture(file, query, size){ await run(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", `--window-size=${size}`, "--virtual-time-budget=3000", `--screenshot=${resolve(output, file)}`, `http://127.0.0.1:${port}/${query}`]); }
function slash(value){ return `/@fs/${value.replaceAll("\\", "/")}`; }
