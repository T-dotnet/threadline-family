import { execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { createServer } from "vite";

const run = promisify(execFile);
const repository = resolve(import.meta.dirname, "..");
const preview = resolve(repository, "tmp", "goal-d4c-accessibility-preview");
const output = resolve(repository, "output", "goal-d4c");
const screenshots = resolve(repository, "docs", "screenshots", "goal-d4c");
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const serverPort = 4187;
const debugPort = 9300 + Math.floor(Math.random() * 300);
const chromeProfile = await mkdtemp(join(tmpdir(), "threadline-monitor-d4c-chrome-"));

await rm(preview, { recursive: true, force: true });
await mkdir(preview, { recursive: true });
await mkdir(output, { recursive: true });
await mkdir(screenshots, { recursive: true });
await writeFile(resolve(preview, "index.html"), '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Goal D4C accessibility verification</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
await writeFile(resolve(preview, "styles.css"), '@import "../../src/styles.css";\n@source "../../src";\n');
await writeFile(resolve(preview, "main.tsx"), mainSource());

const mockDemo = mockDemoSource();
const mockSupabase = mockSupabaseSource();
const server = await createServer({
  root: preview, configFile: resolve(repository, "vite.config.ts"), publicDir: resolve(repository, "public"), logLevel: "error",
  server: { host: "127.0.0.1", port: serverPort, strictPort: true },
  plugins: [{ name: "goal-d4c-mocks", enforce: "pre", resolveId(source, importer) {
    const path = importer?.replaceAll("\\", "/") ?? "";
    if (source === "./use-demo" && path.includes("/src/app/")) return "\0goal-d4c-use-demo";
    if (source === "../lib/supabase" && path.includes("/src/app/ExternalCollection")) return "\0goal-d4c-supabase";
    return null;
  }, load(id) { if (id === "\0goal-d4c-use-demo") return mockDemo; if (id === "\0goal-d4c-supabase") return mockSupabase; return null; } }],
});

const chromeProcess = spawn(chrome, [`--headless=new`, `--disable-gpu`, `--no-sandbox`, `--remote-debugging-port=${debugPort}`, `--user-data-dir=${chromeProfile}`, "about:blank"], { stdio: "ignore" });
try {
  await server.listen();
  await waitForChrome();
  const cases = [
    ["family-measures-mobile", "family", 390, 844],
    ["clinician-patient-desktop", "clinician", 1440, 1000],
    ["teacher-questionnaire-mobile", "teacher", 390, 844],
    ["administrator-desktop", "admin", 1440, 1000],
    ["review-preparation-desktop", "review", 1440, 1000],
    ["report-history-desktop", "reports", 1440, 1000],
    ["thread-desktop", "thread", 1440, 1000],
    ["measurement-presentation-200-percent", "measures", 640, 900],
  ];
  const results = [];
  for (const [name, view, width, height] of cases) results.push(await auditCase(name, view, width, height));
  const record = {
    schema: "threadline.monitor.goal-d4c.accessibility-browser-verification.v1",
    generatedAt: new Date().toISOString(),
    browser: "Local Google Chrome headless via DevTools Protocol",
    scope: "Representative synthetic clinician, family, teacher, administrator, review, report, measurement and Thread surfaces",
    formalConformanceClaim: false,
    cases: results,
    passed: results.every((item) => item.seriousViolations.length === 0 && !item.horizontalOverflow && (item.focusableCount === 0 || item.keyboardFocusCount > 0) && item.focusIndicatorFailures.length === 0),
  };
  await writeFile(resolve(output, "accessibility-browser-verification.json"), JSON.stringify(record, null, 2) + "\n");
  console.log(JSON.stringify(record, null, 2));
  if (!record.passed) process.exitCode = 1;
} finally {
  chromeProcess.kill();
  await server.close();
  await rm(preview, { recursive: true, force: true });
  await rm(chromeProfile, { recursive: true, force: true });
}

async function auditCase(name, view, width, height) {
  const created = await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(`http://127.0.0.1:${serverPort}/?view=${view}`)}`, { method: "PUT" }).then((response) => response.json());
  const socket = new WebSocket(created.webSocketDebuggerUrl);
  await new Promise((resolvePromise, reject) => { socket.addEventListener("open", resolvePromise, { once: true }); socket.addEventListener("error", reject, { once: true }); });
  let sequence = 0; const pending = new Map();
  socket.addEventListener("message", (event) => { const message = JSON.parse(String(event.data)); if (message.id && pending.has(message.id)) { const { resolve: done, reject } = pending.get(message.id); pending.delete(message.id); message.error ? reject(new Error(message.error.message)) : done(message.result); } });
  const send = (method, params = {}) => new Promise((done, reject) => { const id = ++sequence; pending.set(id, { resolve: done, reject }); socket.send(JSON.stringify({ id, method, params })); });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width <= 640 });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.navigate", { url: `http://127.0.0.1:${serverPort}/?view=${view}` });
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 1600));
  const audit = await send("Runtime.evaluate", { awaitPromise: true, returnByValue: true, expression: `(async()=>{const axe=(await import('/@fs/${slash(resolve(repository, "node_modules", "axe-core", "axe.min.js"))}')).default??window.axe;const result=await axe.run(document,{resultTypes:['violations']});const visible=[...document.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')].filter(e=>e.getClientRects().length&&!e.disabled&&e.tabIndex>=0);return{violations:result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length,help:v.help,details:v.nodes.slice(0,5).map(n=>({target:n.target,html:n.html,failureSummary:n.failureSummary}))})),horizontalOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,focusableCount:visible.length,viewport:{width:innerWidth,height:innerHeight,devicePixelRatio}}})()` });
  const keyboard = [];
  await send("Runtime.evaluate", { expression: "document.body.focus()" });
  for (let index = 0; index < Math.min(12, audit.result.value.focusableCount); index += 1) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    const focused = await send("Runtime.evaluate", { returnByValue: true, expression: "(()=>{const e=document.activeElement;if(!e||e===document.body)return null;const s=getComputedStyle(e);return{tag:e.tagName,name:(e.getAttribute('aria-label')||e.textContent||e.getAttribute('name')||'').trim().slice(0,80),visible:e.getClientRects().length>0,outlineStyle:s.outlineStyle,outlineWidth:s.outlineWidth}})()" });
    if (focused.result.value?.visible) keyboard.push(focused.result.value);
  }
  const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(resolve(screenshots, `${name}.png`), Buffer.from(image.data, "base64"));
  await send("Page.close"); socket.close();
  return {
    name, view, viewport: audit.result.value.viewport,
    seriousViolations: audit.result.value.violations.filter((item) => ["critical", "serious"].includes(item.impact)),
    allViolations: audit.result.value.violations,
    horizontalOverflow: audit.result.value.horizontalOverflow,
    focusableCount: audit.result.value.focusableCount,
    keyboardFocusCount: keyboard.length,
    keyboardFocusSequence: keyboard,
    focusIndicatorFailures: keyboard.filter((item) => item.outlineStyle === "none" || parseFloat(item.outlineWidth) === 0).map((item) => `${item.tag}: ${item.name}`),
    screenshot: `docs/screenshots/goal-d4c/${name}.png`,
  };
}

async function waitForChrome() { for (let attempt = 0; attempt < 40; attempt += 1) { try { if ((await fetch(`http://127.0.0.1:${debugPort}/json/version`)).ok) return; } catch {} await new Promise((resolvePromise) => setTimeout(resolvePromise, 250)); } throw new Error("Chrome DevTools endpoint did not start."); }
function slash(value) { return value.replaceAll("\\", "/"); }

function mainSource() { return `
import React from "react"; import {createRoot} from "react-dom/client"; import "/styles.css";
import {FamilyHome} from "/@fs/${slash(resolve(repository,"src/app/FamilyHome.tsx"))}";
import {ClinicianHome} from "/@fs/${slash(resolve(repository,"src/app/ClinicianHome.tsx"))}";
import {AdminHome} from "/@fs/${slash(resolve(repository,"src/app/AdminHome.tsx"))}";
import {ExternalCollection} from "/@fs/${slash(resolve(repository,"src/app/ExternalCollection.tsx"))}";
import {ClinicalReviewWorkflow,ReviewHistory} from "/@fs/${slash(resolve(repository,"src/app/ClinicalReviewWorkflow.tsx"))}";
import {ConnectedProductsPanel} from "/@fs/${slash(resolve(repository,"src/app/ConnectedProductsPanel.tsx"))}";
import {MeasurementPanel} from "/@fs/${slash(resolve(repository,"src/app/MeasurementPanel.tsx"))}";
import {ThreadlineLogo} from "/@fs/${slash(resolve(repository,"src/ui/brand.tsx"))}";
const view=new URLSearchParams(location.search).get('view')??'family';
function Shell({children}){return <div className="min-h-screen bg-workspace-bg"><header className="border-b border-divider bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><ThreadlineLogo className="h-8 w-auto"/><span className="rounded-full bg-warning-light px-3 py-1 text-xs font-semibold text-warning">Synthetic data only</span></div></header>{children}</div>}
function Preview(){if(view==='teacher')return <ExternalCollection token="synthetic-teacher-token"/>;if(view==='family'||view==='measures')return <Shell><FamilyHome onOpenPatient={()=>{}} onOpenThread={()=>{}}/></Shell>;if(view==='clinician')return <Shell><ClinicianHome onOpenPatient={()=>{}} onOpenThread={()=>{}}/></Shell>;if(view==='admin')return <Shell><AdminHome/></Shell>;if(view==='review')return <Shell><ClinicalReviewWorkflow patientId="patient-priya" onClose={()=>{}}/></Shell>;if(view==='reports')return <Shell><main className="mx-auto max-w-6xl p-5 md:p-8"><h1 className="font-serif text-4xl text-heading">Reports</h1><ReviewHistory patientId="patient-priya"/></main></Shell>;return <Shell><main className="mx-auto max-w-4xl p-5 md:p-8"><h1 className="sr-only">Connected products</h1><ConnectedProductsPanel/></main></Shell>}
createRoot(document.getElementById('root')).render(<Preview/>);` }

function mockDemoSource() { return `
import {initialDemoState} from "/@fs/${slash(resolve(repository,"src/data/fixtures.ts"))}";
const query=new URLSearchParams(location.search);const view=query.get('view');const role=view==='family'?'family':view==='admin'?'admin':'clinician';
const user={...(initialDemoState.users.find(item=>item.role===role)||initialDemoState.users[0]),id:role+'-d4c',displayName:role==='family'?'Synthetic parent':role==='admin'?'Synthetic administrator':'Dr Maya Chen',role,status:role==='clinician'?'approved':'active',email:role+'.monitor@example.invalid'};
const patient={...initialDemoState.patients[0],id:'patient-priya',givenName:'Priya'};
const state={...initialDemoState,currentUserId:user.id,users:[user],patients:[patient],relationships:[{id:'relationship-d4c',patientId:patient.id,userId:user.id,displayName:user.displayName,role:role==='family'?'guardian':'lead_clinician',status:'active',createdAt:'2026-11-20'}],actions:initialDemoState.actions.map(item=>({...item,patientId:patient.id,audience:role==='family'?'family':'clinician'})),measurementRequests:initialDemoState.measurementRequests.map(item=>({...item,patientId:patient.id})),measurementSessions:initialDemoState.measurementSessions.map(item=>({...item,patientId:patient.id})),measurementResults:initialDemoState.measurementResults.map(item=>({...item,patientId:patient.id})),reviewReports:[{id:'report-d4c',reviewId:'review-d4c',patientId:patient.id,audience:'clinician',version:1,status:'approved',title:'School Progress Summary',documentType:'school_monitoring_summary',templateKey:'school-monitoring-summary',templateVersion:3,content:{summary:'Synthetic factual progress summary.'},sourceSnapshot:{},generationProvenance:{},reviewerId:user.id,authorId:user.id,approvedBy:user.id,evidenceSnapshot:[],approvedAt:'2026-11-28T00:00:00Z',supersedesId:null,revokedAt:null,revocationReason:'',sharingStatus:'withheld',sharedAt:null,sharedBy:null,createdAt:'2026-11-28T00:00:00Z'}],reviewInstances:[{id:'review-d4c',patientId:patient.id,reviewerId:user.id,reviewType:'continuing_care',status:'approved',configurationKey:'paediatric_adhd_review',configurationVersion:1,scheduledOn:'2026-11-28',startedAt:'2026-11-28T00:00:00Z',approvedAt:'2026-11-28T01:00:00Z',previousReviewId:null,preparationSnapshot:{},createdAt:'2026-11-28T00:00:00Z'}],productConnections:[],receivedThreadItems:[],threadConnectionRequests:[],threadActivity:[],platformOperations:{...initialDemoState.platformOperations,availabilityAlerts:[{id:'alert-d4c',component:'application',status:'resolved',safeReason:'runtime_healthy',transportMode:'synthetic',deliveryStatus:'recorded',openedAt:'2026-11-28T00:00:00Z',lastDetectedAt:'2026-11-28T00:05:00Z',resolvedAt:'2026-11-28T00:06:00Z'}]}};
const store={accessiblePatients:()=>state.patients,patientForUser:()=>patient};const noop=async()=>undefined;const base={state,user,store};
export function useDemo(){return new Proxy(base,{get(target,key){if(key in target)return target[key];return noop;}})};` }

function mockSupabaseSource() { return `
const definition={key:'swan',version:'synthetic-v1',displayName:'Synthetic teacher questionnaire',description:'Synthetic test definition',instructions:['Choose one response.'],completionText:['Review before submitting.'],eligibleInformants:['teacher'],items:[{key:'item-1',prompt:'Completes a familiar task',responseType:'single_choice',required:true,domainKey:'attention',options:[{value:-1,label:'Below'},{value:0,label:'Average'},{value:1,label:'Above'}]}],domains:[{key:'attention',label:'Attention'}],scoring:{key:'mean',version:'1',method:'domain_mean'}};
export const supabase={rpc:async(name)=>name==='get_collection_invitation'?{data:{patientGivenName:'Priya',requestedBy:'Dr Maya Chen',recipientRole:'teacher',recipientDescription:'The requesting clinician and authorised care team',expiresAt:'2026-12-10T10:00:00Z',status:'in_progress',definition,sessionId:'teacher-session',sessionStatus:'in_progress',savedAt:'2026-11-28T00:00:00Z',responses:[],participationNotice:{key:'teacher_participation',version:1,content:'Synthetic teacher participation notice.',contentHash:'a'.repeat(64)}},error:null}:{data:null,error:null}};` }
