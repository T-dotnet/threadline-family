import { execFile } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { createServer } from "vite";

const run = promisify(execFile);
const repository = resolve(import.meta.dirname, "..");
const preview = resolve(repository, "tmp", "goal-a-ui-preview");
const output = resolve(repository, "docs", "screenshots", "goal-a");
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 4179;

await rm(preview, { recursive: true, force: true });
await mkdir(preview, { recursive: true });
await mkdir(output, { recursive: true });
await writeFile(resolve(preview, "index.html"), '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Goal A local preview</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
await writeFile(resolve(preview, "styles.css"), '@import "../../src/styles.css";\n@source "../../src";\n');
await writeFile(resolve(preview, "main.tsx"), `
import React from "react";
import { createRoot } from "react-dom/client";
import "/styles.css";
import { LongitudinalCare } from "${slash(resolve(repository, "src", "app", "LongitudinalPanels.tsx"))}";
import { ThreadlineLogo } from "${slash(resolve(repository, "src", "ui", "brand.tsx"))}";

function Preview(){
  const family=new URLSearchParams(location.search).get("role")==="family";
  return <main className="min-h-screen bg-workspace-bg text-heading">
    <header className="border-b border-divider bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4"><ThreadlineLogo className="h-8 w-auto"/><span className="rounded-full bg-warning-light px-3 py-1 text-xs font-semibold text-warning">Local synthetic preview</span></div></header>
    <div className="mx-auto max-w-6xl px-5 py-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Patient care</p><h1 className="mt-2 font-serif text-4xl font-light">Priya</h1><p className="mt-2 text-sm text-text-secondary">Synthetic patient · {family ? "Family view" : "Clinician view"}</p><div className="mt-8"><LongitudinalCare patientId="patient-priya"/></div></div>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
`);

const mockModule = `
import { initialDemoState } from "${slash(resolve(repository, "src", "data", "fixtures.ts"))}";
const family=new URLSearchParams(location.search).get("role")==="family";
const user=family?{id:"family-asha",displayName:"Asha Kumar",role:"family",status:"active"}:{id:"clinician-maya",displayName:"Dr Maya Chen",role:"clinician",status:"approved"};
const state={...initialDemoState,
  clinicalInformationRecords:family?[]:[
    {id:"ga-c1",patientId:"patient-priya",recordType:"diagnosis_history",status:"confirmed",title:"Existing diagnosis confirmed",detail:"Synthetic source record reviewed by the clinician.",observedOn:"2026-11-20",setting:"",structuredData:{interpretation:"none"},clinicianId:"clinician-maya",sourceKind:"clinician_record",sourceRecordKey:"ga-c1",createdAt:"2026-11-20"},
    {id:"ga-c2",patientId:"patient-priya",recordType:"impairment_setting",status:"reported",title:"School participation",detail:"Synthetic report of variable task completion during independent classroom work.",observedOn:"2026-11-21",setting:"school",structuredData:{interpretation:"none"},clinicianId:"clinician-maya",sourceKind:"clinician_record",sourceRecordKey:"ga-c2",createdAt:"2026-11-21"},
    {id:"ga-c3",patientId:"patient-priya",recordType:"medication_response_review",status:"reviewed",title:"Medication response reviewed",detail:"Factual clinician review recorded. No automated treatment recommendation.",observedOn:"2026-11-24",setting:"",structuredData:{interpretation:"none"},clinicianId:"clinician-maya",sourceKind:"clinician_record",sourceRecordKey:"ga-c3",createdAt:"2026-11-24"}
  ],
  tolerabilityObservations:[
    {id:"ga-t1",patientId:"patient-priya",symptom:"Settling to sleep",observationKey:"sleep",responseState:"answered",severity:"mild",impact:"mild",notes:"Parent-reported synthetic observation.",observedOn:"2026-11-10",informant:"parent",treatmentContext:"Current treatment period",isBaseline:false,originalResponse:{},sourceKind:"threadline_structured_tolerability_v1",sourceRecordKey:"ga-t1"},
    {id:"ga-t2",patientId:"patient-priya",symptom:"Settling to sleep",observationKey:"sleep",responseState:"answered",severity:"none",impact:"none",notes:"Later parent-reported synthetic observation.",observedOn:"2026-11-24",informant:"parent",treatmentContext:"Current treatment period",isBaseline:false,originalResponse:{},sourceKind:"threadline_structured_tolerability_v1",sourceRecordKey:"ga-t2"},
    {id:"ga-t3",patientId:"patient-priya",symptom:"Appetite observation",observationKey:"appetite",responseState:"not_collected",severity:"not_known",impact:"not_known",notes:"No response collected for this observation.",observedOn:"2026-11-24",informant:"parent",treatmentContext:"",isBaseline:false,originalResponse:{},sourceKind:"threadline_structured_tolerability_v1",sourceRecordKey:"ga-t3"}
  ],
  physicalHealthMeasurements:[
    {id:"ga-p1",patientId:"patient-priya",observedOn:"2026-11-24",heightCm:135.4,weightKg:31.5,systolicBp:108,diastolicBp:68,heartRate:80,bmi:17.18,ageMonths:115.2,heightZ:0,heightPercentile:50,weightZ:0.1,weightPercentile:54,bmiZ:0.2,bmiPercentile:58,calculationProvenance:{serverControlled:true},growthReference:{status:"verified",clinicalApproval:"provisional_not_approved"},context:"Synthetic review",sourceKind:"server_calculated",sourceRecordKey:"ga-p1"}
  ]
};
const noop=async()=>undefined;
export function useDemo(){return {state,user,recordMedicationEvent:noop,recordInterventionEvent:noop,recordClinicalReview:noop,recordTolerability:noop,recordPhysicalHealth:noop,recordClinicalInformation:noop,recordCareActivity:noop,configurePhysicalMonitoring:noop,recordGoalProgress:noop};}
`;

const server = await createServer({
  root: preview,
  configFile: resolve(repository, "vite.config.ts"),
  publicDir: resolve(repository, "public"),
  logLevel: "error",
  server: { host: "127.0.0.1", port, strictPort: true },
  plugins: [{
    name: "goal-a-use-demo",
    enforce: "pre",
    resolveId(source, importer){
      if(source==="./use-demo" && importer?.replaceAll("\\","/").endsWith("/src/app/LongitudinalPanels.tsx")) return "\0goal-a-use-demo";
      if(source==="../app/use-demo" && importer?.replaceAll("\\","/").endsWith("/src/ui/evidence-info.tsx")) return "\0goal-a-use-demo";
      return null;
    },
    load(id){ return id==="\0goal-a-use-demo" ? mockModule : null; }
  }]
});

try {
  await server.listen();
  await capture("clinician-care.png", "", "1440,1350");
  await capture("family-care.png", "?role=family", "820,1250");
} finally {
  await server.close();
  await rm(preview, { recursive: true, force: true });
}

async function capture(file, query, size){
  await run(chrome, ["--headless=new","--disable-gpu","--no-sandbox","--hide-scrollbars",`--window-size=${size}`,"--virtual-time-budget=2500",`--screenshot=${resolve(output,file)}`,`http://127.0.0.1:${port}/${query}`]);
}

function slash(value){ return `/@fs/${value.replaceAll("\\","/")}`; }
