import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "vite";

const repository = resolve(import.meta.dirname, "..");
const pack = JSON.parse(await readFile(resolve(repository, "test", "fixtures", "goal-e-v1.1", "data", "goal-e-synthetic-patients-v1.1.json"), "utf8"));
const preview = resolve(repository, "tmp", "goal-e1-preview");
const output = resolve(repository, "output", "goal-e1");
const screenshots = resolve(repository, "docs", "screenshots", "goal-e1");
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const serverPort = 4192;
const debugPort = 9800 + Math.floor(Math.random() * 100);
const profile = await mkdtemp(join(tmpdir(), "threadline-monitor-e1-chrome-"));

await rm(preview, { recursive: true, force: true });
await mkdir(preview, { recursive: true });
await mkdir(output, { recursive: true });
await mkdir(screenshots, { recursive: true });
await writeFile(resolve(preview, "index.html"), '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Goal E1 acceptance</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
await writeFile(resolve(preview, "styles.css"), '@import "../../src/styles.css";\n@source "../../src";\n');
await writeFile(resolve(preview, "main.tsx"), mainSource());

const server = await createServer({
  root: preview,
  configFile: resolve(repository, "vite.config.ts"),
  publicDir: resolve(repository, "public"),
  logLevel: "error",
  server: { host: "127.0.0.1", port: serverPort, strictPort: true },
  plugins: [{
    name: "goal-e1-mock",
    enforce: "pre",
    resolveId(source, importer) {
      const path = importer?.replaceAll("\\", "/") ?? "";
      if (source === "./use-demo" && path.includes("/src/app/")) return "\0goal-e1-use-demo";
      if (source === "../app/use-demo" && path.includes("/src/ui/")) return "\0goal-e1-use-demo";
      return null;
    },
    load(id) { return id === "\0goal-e1-use-demo" ? mockSource() : null; },
  }],
});

const chromeProcess = spawn(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox", `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });

try {
  await server.listen();
  await waitForChrome();
  const cases = [
    { name: "clinician-home-desktop", role: "clinician", caseId: "C5", view: "home", width: 1440, height: 1000, expected: ["What needs your attention", "Noah"] },
    { name: "noah-story-desktop", role: "clinician", caseId: "C5", view: "story", width: 1440, height: 1000, expected: ["Now", "What changed", "Noah"] },
    { name: "noah-measurements-desktop", role: "clinician", caseId: "C5", view: "evidence", width: 1440, height: 1000, expected: ["Measurements", "Parent", "Teacher"] },
    { name: "priya-story-desktop", role: "clinician", caseId: "C2", view: "story", width: 1440, height: 1000, expected: ["Priya", "What needs attention"] },
    { name: "kai-story-desktop", role: "clinician", caseId: "C7", view: "story", width: 1440, height: 1000, expected: ["Kai", "working towards"] },
    { name: "anika-family-home-mobile", role: "family", caseId: "C3", view: "home", width: 390, height: 844, expected: ["Anika's Story", "Nothing to do today"] },
    { name: "anika-family-story-mobile", role: "family", caseId: "C3", view: "story", width: 390, height: 844, expected: ["Anika", "What is happening now"] },
    { name: "anika-family-sharing-mobile", role: "family", caseId: "C3", view: "sharing", width: 390, height: 844, expected: ["Connected products", "Care team"] },
    { name: "administrator-home-desktop", role: "admin", caseId: "C2", view: "admin", width: 1440, height: 1000, expected: ["Clinician access", "Administrative approval"] },
    { name: "instrument-library-desktop", role: "admin", caseId: "C2", view: "instruments", width: 1440, height: 1000, expected: ["Instrument Library", "Measurement governance"] },
    { name: "communications-desktop", role: "admin", caseId: "C2", view: "communications", width: 1440, height: 1000, expected: ["Communications", "Synthetic delivery"] },
  ];
  const results = [];
  for (const testCase of cases) results.push(await auditCase(testCase));
  const record = {
    schema: "threadline.monitor.goal-e1.browser-acceptance.v1",
    generatedAt: new Date().toISOString(),
    browser: "Local Google Chrome headless through DevTools Protocol",
    fixtureNamespace: pack.namespace,
    humanUsabilityClaim: false,
    formalAccessibilityConformanceClaim: false,
    cases: results,
    passed: results.every((item) => item.expectedTextPresent && !item.horizontalOverflow && item.seriousViolations.length === 0 && item.keyboardFocusCount > 0 && item.consoleErrors.length === 0),
  };
  await writeFile(resolve(output, "browser-acceptance.json"), `${JSON.stringify(record, null, 2)}\n`);
  console.log(JSON.stringify(record, null, 2));
  if (!record.passed) process.exitCode = 1;
} finally {
  chromeProcess.kill();
  await server.close();
  await rm(preview, { recursive: true, force: true });
  try { await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
}

async function auditCase(testCase) {
  const url = `http://127.0.0.1:${serverPort}/?role=${testCase.role}&case=${testCase.caseId}&view=${testCase.view}`;
  const created = await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(url)}`, { method: "PUT" }).then((response) => response.json());
  const socket = new WebSocket(created.webSocketDebuggerUrl);
  await new Promise((done, reject) => { socket.addEventListener("open", done, { once: true }); socket.addEventListener("error", reject, { once: true }); });
  let sequence = 0;
  const pending = new Map();
  const consoleErrors = [];
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(" "));
    if (message.method === "Runtime.exceptionThrown") consoleErrors.push(message.params.exceptionDetails.text);
    if (message.id && pending.has(message.id)) {
      const task = pending.get(message.id);
      pending.delete(message.id);
      message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result);
    }
  });
  const send = (method, params = {}) => new Promise((done, reject) => { const id = ++sequence; pending.set(id, { resolve: done, reject }); socket.send(JSON.stringify({ id, method, params })); });
  await send("Emulation.setDeviceMetricsOverride", { width: testCase.width, height: testCase.height, deviceScaleFactor: 1, mobile: testCase.width <= 640 });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url });
  await new Promise((done) => setTimeout(done, 1300));
  if (["instruments", "communications"].includes(testCase.view)) {
    const label = testCase.view === "instruments" ? "Instrument Library" : "Communications";
    await send("Runtime.evaluate", { expression: `(()=>{const target=[...document.querySelectorAll('button')].find((item)=>item.textContent.includes(${JSON.stringify(label)}));if(target)target.click()})()` });
    await new Promise((done) => setTimeout(done, 400));
  }
  if (testCase.view === "evidence") {
    await send("Runtime.evaluate", { expression: `(()=>{for(const item of document.querySelectorAll('summary'))if(item.textContent.includes('Show trajectories'))item.click()})()` });
    await new Promise((done) => setTimeout(done, 300));
  }
  const audit = await send("Runtime.evaluate", { awaitPromise: true, returnByValue: true, expression: `(async()=>{const axe=(await import('/@fs/${slash(resolve(repository, "node_modules", "axe-core", "axe.min.js"))}')).default??window.axe;const result=await axe.run(document,{resultTypes:['violations']});const focusable=[...document.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')].filter(e=>e.getClientRects().length&&!e.disabled&&e.tabIndex>=0);return{bodyText:document.body.innerText,horizontalOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,focusableCount:focusable.length,violations:result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length,help:v.help,targets:v.nodes.map(n=>n.target),html:v.nodes.map(n=>n.html)}))}})()` });
  const keyboard = [];
  await send("Runtime.evaluate", { expression: "document.body.focus()" });
  for (let index = 0; index < Math.min(8, audit.result.value.focusableCount); index += 1) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    const focused = await send("Runtime.evaluate", { returnByValue: true, expression: "(()=>{const e=document.activeElement;return e&&e!==document.body&&e.getClientRects().length?e.tagName:null})()" });
    if (focused.result.value) keyboard.push(focused.result.value);
  }
  const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  const screenshot = `docs/screenshots/goal-e1/${testCase.name}.png`;
  await writeFile(resolve(repository, screenshot), Buffer.from(image.data, "base64"));
  await send("Page.close");
  socket.close();
  const bodyText = audit.result.value.bodyText;
  return {
    ...testCase,
    screenshot,
    expectedTextPresent: testCase.expected.every((value) => bodyText.toLowerCase().includes(value.toLowerCase())),
    seriousViolations: audit.result.value.violations.filter((item) => ["critical", "serious"].includes(item.impact)),
    allViolations: audit.result.value.violations,
    horizontalOverflow: audit.result.value.horizontalOverflow,
    keyboardFocusCount: keyboard.length,
    consoleErrors,
  };
}

async function waitForChrome() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try { if ((await fetch(`http://127.0.0.1:${debugPort}/json/version`)).ok) return; } catch {}
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error("Chrome DevTools endpoint did not start.");
}

function slash(value) { return value.replaceAll("\\", "/"); }

function mainSource() { return `
import React from "react";import{createRoot}from"react-dom/client";import"/styles.css";
import{ClinicianHome}from"/@fs/${slash(resolve(repository, "src/app/ClinicianHome.tsx"))}";
import{FamilyHome}from"/@fs/${slash(resolve(repository, "src/app/FamilyHome.tsx"))}";
import{PatientWorkspace}from"/@fs/${slash(resolve(repository, "src/app/PatientWorkspace.tsx"))}";
import{AdminHome}from"/@fs/${slash(resolve(repository, "src/app/AdminHome.tsx"))}";
import{ThreadlineLogo}from"/@fs/${slash(resolve(repository, "src/ui/brand.tsx"))}";
const query=new URLSearchParams(location.search);const role=query.get('role')??'clinician';const view=query.get('view')??'home';const caseId=query.get('case')??'C5';
function Shell({children}){return role==='admin'?children:<div className="min-h-screen bg-workspace-bg"><header className="border-b border-divider bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><ThreadlineLogo className="h-8 w-auto"/><span className="rounded-full bg-warning-light px-3 py-1 text-xs font-semibold text-warning">Goal E isolated synthetic acceptance</span></div></header>{children}</div>}
function Preview(){if(role==='admin')return <AdminHome/>;if(view==='home')return <Shell>{role==='family'?<FamilyHome onOpenPatient={()=>{}}/>:<ClinicianHome onOpenPatient={()=>{}}/>}</Shell>;return <Shell><PatientWorkspace patientId={'goal-e-v1.1:'+caseId} initialPanel={view} onBack={()=>{}}/></Shell>}
class Boundary extends React.Component{constructor(props){super(props);this.state={error:null}}static getDerivedStateFromError(error){return{error}}render(){return this.state.error?<main><h1>Browser verification error</h1><pre>{String(this.state.error?.stack||this.state.error)}</pre></main>:this.props.children}}
createRoot(document.getElementById('root')).render(<Boundary><Preview/></Boundary>);`; }

function mockSource() { return `
import{initialDemoState}from"/@fs/${slash(resolve(repository, "src/data/fixtures.ts"))}";
const pack=${JSON.stringify({ namespace: pack.namespace, cases: pack.cases })};const query=new URLSearchParams(location.search);const role=query.get('role')??'clinician';const user={...initialDemoState.users.find(item=>item.role===role),id:role+'-goal-e',displayName:role==='family'?'Goal E Synthetic Parent':role==='admin'?'Goal E Administrator':'Dr Goal E Clinician',role,status:role==='clinician'?'approved':'active'};
function visit(value,found=[]){if(!value||typeof value!=='object')return found;if(!Array.isArray(value)&&value.instrument==='swan'&&value.fixtureExpected?.submissionAccepted)found.push(value);if(Array.isArray(value))value.forEach(item=>visit(item,found));else Object.values(value).forEach(item=>visit(item,found));return found}
const patients=pack.cases.map((item,index)=>({...initialDemoState.patients[0],id:item.externalId,givenName:item.child.name.replace(/\\s+[A-Z]\\. \\(synthetic, Goal E\\)$/,''),age:item.child.ageYears,createdAt:'2026-01-01T00:00:00Z',nextReviewDate:index%2?'2026-12-15':'2026-11-20'}));
const measurementResults=pack.cases.flatMap(item=>visit(item).map((record,index)=>({id:record.recordId,sessionId:record.recordId,patientId:item.externalId,instrumentKey:'swan',instrumentVersion:record.version,informant:record.informant,raterKey:record.rater??record.informant,raterLabel:record.informant==='teacher'?'Teacher':'Parent',observedOn:record.measuredAt,scoringKey:record.scoring.key,scoringVersion:record.scoring.version,values:record.fixtureExpected.scores,answeredCounts:record.fixtureExpected.answeredCounts,calculationProvenance:{missingTreatedAsZero:false},sourceKind:'collected'})));
const relationships=patients.map((patient,index)=>({id:'goal-e-relationship-'+index,patientId:patient.id,userId:user.id,displayName:user.displayName,role:role==='family'?'guardian':'lead_clinician',status:'active',createdAt:'2026-01-01'}));
const measurementRequests=patients.map((patient,index)=>({...initialDemoState.measurementRequests[0],id:'goal-e-request-'+index,patientId:patient.id,respondent:index%2?'parent':'teacher',status:index%2?'requested':'overdue',displayName:'Interim synthetic check-in',dueLabel:index%2?'Due in 5 days':'Overdue'}));
const actions=patients.slice(0,3).map((patient,index)=>({id:'goal-e-action-'+index,patientId:patient.id,title:index===0?'Review newly shared information':'Prepare for planned review',detail:'Synthetic Goal E workflow item.',dueLabel:'Due today',status:'open',audience:'clinician'}));
const everydayObservations=patients.map((patient,index)=>({id:'goal-e-observation-'+index,patientId:patient.id,category:'everyday',observationDate:'2026-11-20',observation:'A synthetic everyday observation retained without clinical interpretation.',informant:'parent',sourceKind:'family_recorded',sourceRecordKey:'goal-e-observation-'+index}));
const personalisedGoals=patients.map((patient,index)=>({id:'goal-e-goal-'+index,patientId:patient.id,title:pack.cases[index].familyPriorities?.[0]??'Make everyday routines easier',description:'Family-defined synthetic Goal E priority.',status:'active',ownerType:'family_defined',createdBy:user.id,createdAt:'2026-01-01',measurementType:'qualitative',unit:'',targetDate:null}));
const familyKeys=['swan','wfirs-p','rcads-25','promis','sdq','cgi','snap-5'];const instrumentCatalogue=familyKeys.map((key,index)=>({familyKey:key,fullName:key==='swan'?'SWAN Rating Scale':'Governed '+key.toUpperCase()+' family',abbreviatedName:key.toUpperCase(),measurementDomain:index<2?'ADHD and functioning':'Governed measurement',purpose:'Controlled metadata for synthetic acceptance.',description:'Availability remains governed by technical, licensing and clinical status.',eligibleInformants:['parent'],ageGroups:['child and adolescent'],intendedUses:['synthetic evaluation'],technicalStatus:index<2?'validated':'planned',licensingStatus:index<2?'approved_with_limits':'not_reviewed',clinicalStatus:'pending',lifecycleStatus:index<2?'synthetic_testing':'planned',availability:index<2?'synthetic_only':'unavailable',currentDefinitionVersion:index<2?'1.0':null,authoritativeSourceUrl:null,outstandingIssues:index<2?[]:['Permission and clinical review required'],updatedAt:'2026-11-28'}));
const communicationSettings={provider:'smtp2go',environmentMode:'synthetic',productionDeliveryEnabled:false,emailProviderStatus:'configured',smsProviderStatus:'configured',australianProcessingStatus:'unconfirmed',senderDomain:'monitor.threadline.com.au',smsSenderId:'THREADLINE',approvedRecipientAllowlist:[],dailySendLimit:25,emailDailyLimit:25,smsDailyLimit:5,retryLimit:3,timezone:'Australia/Sydney',updatedAt:'2026-11-28T00:00:00Z'};const communicationTemplates=[{id:'goal-e-email',key:'measurement_request',channel:'email',version:1,displayName:'Measurement request',purpose:'Synthetic reminder',subjectTemplate:'A check-in is ready',bodyTemplate:'A synthetic check-in is ready.',htmlTemplate:'<p>A synthetic check-in is ready.</p>',mandatory:false,active:true,contentPolicy:{}}];
const state={...initialDemoState,currentUserId:user.id,users:[user],patients,relationships,actions,measurementRequests,measurementResults,everydayObservations,personalisedGoals,instrumentCatalogue,communicationSettings,communicationTemplates,goalProgress:[],receivedThreadItems:[],threadActivity:[],productConnections:[],threadConnectionRequests:[]};
const store={accessiblePatients:()=>role==='family'?patients.filter(item=>item.id==='goal-e-v1.1:C3'):patients,patientForUser:(_,patientId)=>patients.find(item=>item.id===patientId)};const noop=async()=>undefined;const base={state,user,store};export function useDemo(){return new Proxy(base,{get(target,key){if(key in target)return target[key];return noop;}})};`; }
