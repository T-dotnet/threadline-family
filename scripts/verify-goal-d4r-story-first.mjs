import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "vite";

const repository = resolve(import.meta.dirname, "..");
const runKey = process.env.MONITOR_BROWSER_RUN_KEY ?? "goal-d4r";
const preview = resolve(repository, "tmp", `${runKey}-story-first-preview`);
const output = resolve(repository, "output", runKey);
const screenshots = resolve(repository, "docs", "screenshots", runKey);
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const serverPort = 4191;
const debugPort = 9600 + Math.floor(Math.random() * 200);
const profile = await mkdtemp(join(tmpdir(), "threadline-monitor-d4r-chrome-"));

await rm(preview, { recursive: true, force: true });
await mkdir(preview, { recursive: true });
await mkdir(output, { recursive: true });
await mkdir(screenshots, { recursive: true });
await writeFile(resolve(preview, "index.html"), '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Goal D4R Story First verification</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
await writeFile(resolve(preview, "styles.css"), '@import "../../src/styles.css";\n@source "../../src";\n');
await writeFile(resolve(preview, "main.tsx"), mainSource());

const server = await createServer({
  root: preview,
  configFile: resolve(repository, "vite.config.ts"),
  publicDir: resolve(repository, "public"),
  logLevel: "error",
  server: { host: "127.0.0.1", port: serverPort, strictPort: true },
  plugins: [{
    name: "goal-d4r-mock",
    enforce: "pre",
    resolveId(source, importer) {
      const path = importer?.replaceAll("\\", "/") ?? "";
      if (source === "./use-demo" && path.includes("/src/app/")) return "\0goal-d4r-use-demo";
      if (source === "../app/use-demo" && path.includes("/src/ui/")) return "\0goal-d4r-use-demo";
      return null;
    },
    load(id) { return id === "\0goal-d4r-use-demo" ? mockSource() : null; },
  }],
});

const chromeProcess = spawn(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox", `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
try {
  await server.listen();
  await waitForChrome();
  const cases = [];
  for (const fixture of ["wren", "estuary"]) {
    for (const history of ["3m", "1y", "3y"]) {
      cases.push([`${fixture}-${history}-clinician-desktop`, "clinician", fixture, history, 1440, 1000]);
      cases.push([`${fixture}-${history}-family-mobile`, "family", fixture, history, 390, 844]);
    }
  }
  if (runKey === "mon-004") cases.push(["clinician-home-desktop", "home", "estuary", "3y", 1440, 900]);
  cases.push(["estuary-3y-evidence-desktop", "evidence", "estuary", "3y", 1440, 1000]);
  const results = [];
  for (const item of cases) results.push(await auditCase(...item));
  const record = {
    schema: "threadline.monitor.goal-d4r.story-first-browser-verification.v1",
    generatedAt: new Date().toISOString(),
    browser: "Local Google Chrome headless via DevTools Protocol",
    scope: "WREN and ESTUARY isolated synthetic reference histories at three months, one year and three years",
    formalConformanceClaim: false,
    humanUsabilityClaim: false,
    cases: results,
    passed: results.every((item) => item.seriousViolations.length === 0 && !item.horizontalOverflow && item.keyboardFocusCount > 0 && item.headingOutline.present),
  };
  await writeFile(resolve(output, "story-first-browser-verification.json"), `${JSON.stringify(record, null, 2)}\n`);
  console.log(JSON.stringify(record, null, 2));
  if (!record.passed) process.exitCode = 1;
} finally {
  chromeProcess.kill();
  await server.close();
  await rm(preview, { recursive: true, force: true });
  try { await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
}

async function auditCase(name, role, fixture, history, width, height) {
  const url = `http://127.0.0.1:${serverPort}/?role=${role}&fixture=${fixture}&history=${history}`;
  const created = await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(url)}`, { method: "PUT" }).then((response) => response.json());
  const socket = new WebSocket(created.webSocketDebuggerUrl);
  await new Promise((done, reject) => { socket.addEventListener("open", done, { once: true }); socket.addEventListener("error", reject, { once: true }); });
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => { const message = JSON.parse(String(event.data)); if (message.id && pending.has(message.id)) { const task = pending.get(message.id); pending.delete(message.id); message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result); } });
  const send = (method, params = {}) => new Promise((done, reject) => { const id = ++sequence; pending.set(id, { resolve: done, reject }); socket.send(JSON.stringify({ id, method, params })); });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width <= 640 });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url });
  await new Promise((done) => setTimeout(done, runKey === "mon-004" ? 2500 : 1200));
  if (role === "evidence") {
    await send("Runtime.evaluate", { expression: `(()=>{for(const item of document.querySelectorAll('summary'))if(item.textContent.includes('Show trajectories'))item.click()})()` });
    await new Promise((done) => setTimeout(done, 300));
    await send("Runtime.evaluate", { expression: `(()=>{for(const item of document.querySelectorAll('summary'))if(item.textContent.includes('View accessible data table'))item.click()})()` });
  }
  const audit = await send("Runtime.evaluate", { awaitPromise: true, returnByValue: true, expression: `(async()=>{const axe=(await import('/@fs/${slash(resolve(repository, "node_modules", "axe-core", "axe.min.js"))}')).default??window.axe;const result=await axe.run(document,{resultTypes:['violations']});const focusable=[...document.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')].filter(e=>e.getClientRects().length&&!e.disabled&&e.tabIndex>=0);const headings=[...document.querySelectorAll('h1,h2,h3')].map(e=>({level:Number(e.tagName.slice(1)),text:e.textContent.trim()}));return{violations:result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length,help:v.help,targets:v.nodes.map(n=>n.target),html:v.nodes.map(n=>n.html)})),horizontalOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,focusableCount:focusable.length,headings,hasTabs:document.querySelectorAll('[role=tab]').length>0,bodyText:document.body.innerText.slice(0,1000)}})()` });
  const keyboard = [];
  await send("Runtime.evaluate", { expression: "document.body.focus()" });
  for (let index = 0; index < Math.min(10, audit.result.value.focusableCount); index += 1) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    const focused = await send("Runtime.evaluate", { returnByValue: true, expression: "(()=>{const e=document.activeElement;if(!e||e===document.body)return null;return{tag:e.tagName,name:(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,70),visible:e.getClientRects().length>0}})()" });
    if (focused.result.value?.visible) keyboard.push(focused.result.value);
  }
  await send("Runtime.evaluate", { expression: "document.activeElement?.blur(); window.scrollTo(0,0)" });
  const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  const screenshot = `docs/screenshots/${runKey}/${name}.png`;
  await writeFile(resolve(repository, screenshot), Buffer.from(image.data, "base64"));
  await send("Page.close");
  socket.close();
  const headings = audit.result.value.headings;
  return {
    name, role, fixture: fixture.toUpperCase(), history, viewport: { width, height }, screenshot,
    seriousViolations: audit.result.value.violations.filter((item) => ["critical", "serious"].includes(item.impact)),
    allViolations: audit.result.value.violations,
    horizontalOverflow: audit.result.value.horizontalOverflow,
    keyboardFocusCount: keyboard.length,
    headingOutline: { present: headings.length > 0, headings },
    formerTabPatternPresent: audit.result.value.hasTabs,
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
import{FamilyHome}from"/@fs/${slash(resolve(repository, "src/app/FamilyHome.tsx"))}";
import{PatientWorkspace}from"/@fs/${slash(resolve(repository, "src/app/PatientWorkspace.tsx"))}";
import{ClinicianHome}from"/@fs/${slash(resolve(repository, "src/app/ClinicianHome.tsx"))}";
import{ThreadlineLogo}from"/@fs/${slash(resolve(repository, "src/ui/brand.tsx"))}";
const role=new URLSearchParams(location.search).get('role')??'clinician';
function Shell({children}){return <div className="min-h-screen bg-workspace-bg"><header className="border-b border-divider bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><ThreadlineLogo className="h-8 w-auto"/><span className="rounded-full bg-warning-light px-3 py-1 text-xs font-semibold text-warning">Isolated synthetic reference</span></div></header>{children}</div>}
function Preview(){return <Shell>{role==='family'?<FamilyHome onOpenPatient={()=>{}} onOpenThread={()=>{}}/>:role==='home'?<ClinicianHome onOpenPatient={()=>{}}/>:<PatientWorkspace patientId="reference-child" initialPanel={role==='evidence'?'evidence':'story'} onBack={()=>{}}/>}</Shell>}
class Boundary extends React.Component{constructor(props){super(props);this.state={error:null}}static getDerivedStateFromError(error){return{error}}render(){return this.state.error?<main><h1>Browser verification error</h1><pre>{String(this.state.error?.stack||this.state.error)}</pre></main>:this.props.children}}
createRoot(document.getElementById('root')).render(<Boundary><Preview/></Boundary>);`; }

function mockSource() { return `
import{initialDemoState}from"/@fs/${slash(resolve(repository, "src/data/fixtures.ts"))}";
const query=new URLSearchParams(location.search);const view=query.get('role')??'clinician';const role=view==='family'?'family':'clinician';const fixture=query.get('fixture')??'wren';const history=query.get('history')??'3m';const name=fixture==='wren'?'Wren':'Estuary';const user={...initialDemoState.users.find(item=>item.role===role),id:role+'-reference',displayName:role==='family'?'Synthetic parent':'Dr Synthetic Clinician',role,status:role==='clinician'?'approved':'active'};const patient={...initialDemoState.patients[0],id:'reference-child',givenName:name,createdAt:'2023-01-01T00:00:00Z',nextReviewDate:'2026-12-10'};
const dates=history==='3m'?['2026-08-20','2026-10-01','2026-11-20']:history==='1y'?['2025-12-01','2026-03-01','2026-07-01','2026-11-20']:['2024-02-01','2024-10-01','2025-06-01','2026-01-01','2026-11-20'];
const results=dates.flatMap((date,index)=>{const base={sessionId:'s'+index,patientId:patient.id,instrumentKey:'swan',instrumentVersion:'interim-1',observedOn:date,scoringKey:'domain-mean',scoringVersion:'1',answeredCounts:{attention:9},calculationProvenance:{missingTreatedAsZero:false},sourceKind:'collected'};const parent={...base,id:'parent-'+index,informant:'parent',raterKey:'parent:one',raterLabel:'Parent',values:{attention:-1.8+index*.35}};return fixture==='estuary'?[parent,{...base,id:'teacher-'+index,informant:'teacher',raterKey:'teacher:one',raterLabel:'Teacher',values:{attention:-.6+index*.25}}]:[parent]});
const observations=dates.map((date,index)=>({id:'observation-'+index,patientId:patient.id,category:'everyday',observationDate:date,observation:index%2?'A calmer transition was noticed in the synthetic routine.':'A difficult homework transition was recorded without interpretation.',informant:'parent',sourceKind:'family_recorded',sourceRecordKey:'observation-'+index}));
const reviewDate=history==='3m'?'2026-09-01':history==='1y'?'2026-08-01':'2026-06-01';
const request={...initialDemoState.measurementRequests[0],id:'request-reference',patientId:patient.id,respondent:'parent',status:'requested',displayName:'Interim family check-in',dueLabel:'Due in 5 days'};
const state={...initialDemoState,currentUserId:user.id,users:[user],patients:[patient],relationships:[{id:'relationship-reference',patientId:patient.id,userId:user.id,displayName:user.displayName,role:role==='family'?'guardian':'lead_clinician',status:'active',createdAt:'2026-01-01'}],actions:[{id:'family-action',patientId:patient.id,title:'Confirm the next appointment',detail:'Check the synthetic appointment date.',dueLabel:'Due in 5 days',status:'open',audience:'family'},{id:'clinician-action',patientId:patient.id,title:'Review newly shared information',detail:'One synthetic source item is ready.',dueLabel:'Due today',status:'open',audience:'clinician'}],measurementRequests:[request],measurementResults:results,clinicalReviews:[{id:'review-reference',patientId:patient.id,reviewedOn:reviewDate,summary:'Synthetic review recorded',sourceKind:'clinician_recorded'}],medicationEvents:[{id:'med-reference',patientId:patient.id,eventType:'started',medicationName:'Synthetic medicine',formulation:'tablet',doseValue:5,doseUnit:'mg',schedule:'morning',adherence:null,reason:'Synthetic context only',occurredOn:dates[1]??dates[0],sourceKind:'clinician_recorded',sourceRecordKey:'med-reference'}],everydayObservations:observations,strengthReflections:[{id:'strength-reference',patientId:patient.id,category:'strength',reflection:'Enjoyed building a complex model.',observedOn:dates.at(-1),informant:'parent',sourceKind:'family_recorded',sourceRecordKey:'strength-reference'}],personalisedGoals:[{id:'goal-reference',patientId:patient.id,title:'Make the morning routine easier',description:'A family-defined synthetic goal.',status:'active',ownerType:'family_defined',createdBy:user.id,createdAt:'2026-01-01',measurementType:'qualitative',unit:'',targetDate:null}],goalProgress:[],receivedThreadItems:[],threadActivity:[],productConnections:[],threadConnectionRequests:[]};
const store={accessiblePatients:()=>state.patients,patientForUser:()=>patient};const noop=async()=>undefined;const base={state,user,store};export function useDemo(){return new Proxy(base,{get(target,key){if(key in target)return target[key];return noop;}})};`; }
