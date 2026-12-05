import { execFile } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { createServer } from "vite";

const run = promisify(execFile);
const repository = resolve(import.meta.dirname, "..");
const preview = resolve(repository, "tmp", "goal-d-ui-preview");
const output = resolve(repository, "docs", "screenshots", "goal-d");
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 4182;

await rm(preview, { recursive: true, force: true });
await mkdir(preview, { recursive: true });
await mkdir(output, { recursive: true });
await writeFile(resolve(preview, "index.html"), '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Goal D local preview</title></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
await writeFile(resolve(preview, "styles.css"), '@import "../../src/styles.css";\n@source "../../src";\n');
await writeFile(resolve(preview, "main.tsx"), `
import React from "react";
import { createRoot } from "react-dom/client";
import "/styles.css";
import { PlatformOperationsPanel } from "${slash(resolve(repository, "src", "app", "PlatformOperationsPanel.tsx"))}";
import { AccountOperationsPanel } from "${slash(resolve(repository, "src", "app", "AccountOperationsPanel.tsx"))}";
import { ThreadlineLogo } from "${slash(resolve(repository, "src", "ui", "brand.tsx"))}";
function Preview(){const view=new URLSearchParams(location.search).get("view")??"admin";return <main className="min-h-screen overflow-x-hidden bg-workspace-bg text-heading"><header className="border-b border-divider bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4"><ThreadlineLogo className="h-8 w-auto"/><span className="hidden rounded-full bg-warning-light px-3 py-1 text-xs font-semibold text-warning sm:inline-flex">Local synthetic preview</span></div></header><div className={view==="admin"?"mx-auto max-w-6xl px-5 py-8":"mx-auto max-w-4xl px-4 py-6"}>{view==="admin"?<PlatformOperationsPanel/>:<><p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">Settings</p><h1 className="mt-2 font-serif text-4xl font-light">Your account</h1><div className="mt-7 grid gap-6"><AccountOperationsPanel onNotice={()=>undefined}/></div></>}</div></main>}
createRoot(document.getElementById("root")!).render(<Preview/>);
`);

const mockDemo = `
import { initialDemoState } from "${slash(resolve(repository, "src", "data", "fixtures.ts"))}";
const clinician={id:"clinician-goald",displayName:"Dr Maya Chen",role:"clinician",status:"approved",subtitle:"Approved synthetic clinician",email:"clinician.monitor@threadline.com.au"};
const practice={id:"membership-goald",practiceId:"practice-goald",practiceName:"Synthetic Harbour Practice",clinicianId:clinician.id,clinicianName:clinician.displayName,role:"owner",status:"active",organisationStatus:"active",configuration:{defaultTimezone:"Australia/Sydney",patientAccessModel:"explicit_relationship_only"}};
const operations={organisationInvitations:[],sessions:[{sessionId:"session-goald",userId:clinician.id,deviceLabel:"Monitor web application",createdAt:"2026-11-27T07:30:00Z",lastSeenAt:"2026-11-27T08:00:00Z",revokedAt:null}],metrics:[{eventKey:"onboarding.complete",completedCount:12,failedCount:1,medianDurationMs:184000,lastSeenAt:"2026-11-27T08:00:00Z"},{eventKey:"measurement.complete",completedCount:41,failedCount:2,medianDurationMs:96000,lastSeenAt:"2026-11-27T08:00:00Z"},{eventKey:"review.workflow",completedCount:8,failedCount:0,medianDurationMs:412000,lastSeenAt:"2026-11-27T08:00:00Z"}],health:[{id:"health-db",component:"database",status:"healthy",checkKind:"isolated_local",safeDetail:{migrationCount:44},checkedAt:"2026-11-27T08:00:00Z"},{id:"health-comms",component:"communications",status:"not_verified",checkKind:"configuration",safeDetail:{externalDelivery:false},checkedAt:"2026-11-27T08:00:00Z"},{id:"health-integration",component:"integrations",status:"not_configured",checkKind:"configuration",safeDetail:{externalConnectivity:false},checkedAt:"2026-11-27T08:00:00Z"}],supportRequests:[{id:"support-1",createdBy:clinician.id,category:"technical",urgency:"routine",subject:"Synthetic sign-in question",description:"No patient-specific information supplied.",status:"open",assignedOwner:"Unassigned",resolutionNote:"",createdAt:"2026-11-27T07:00:00Z",updatedAt:"2026-11-27T07:00:00Z"}],governanceConfiguration:{retentionMode:"configured_no_automatic_deletion",retentionRules:{policyStatus:"not_approved"},processorLocations:[{component:"Supabase database, authentication and storage",configuredRegion:"Sydney, Australia",assurance:"Provider configuration requires contract review"},{component:"Cloudflare Worker and edge delivery",configuredRegion:"Global edge network",assurance:"Not Australian-only processing"}],automaticDeletionEnabled:false,updatedAt:"2026-11-27T08:00:00Z"},entitlements:[{id:"entitlement-1",subjectType:"account",userId:clinician.id,practiceId:null,status:"evaluation",featureKeys:["core_monitoring"],startsAt:"2026-11-27T00:00:00Z",endsAt:"2026-12-27T00:00:00Z",commercialModel:"evaluation",paymentCollectionEnabled:false}],identityProviders:[{id:"oidc-1",providerKey:"standards_oidc",displayName:"Standards-compatible OpenID Connect",status:"disabled",pkceRequired:true,secretStorageStatus:"external_secret_required",lastValidatedAt:null}],incidents:[],recoveryVerifications:[{id:"recovery-1",verificationKey:"goal-d-local",environment:"isolated_local",backupSha256:"8c1c6378",migrationCount:44,tableCount:100,auditCount:2,artifactCount:1,assertionsPassed:15,verifiedAt:"2026-11-27T08:06:11Z"}],correctionRequests:[]};
const state={...initialDemoState,currentUserId:clinician.id,users:[clinician],practices:[practice],pendingClinicians:[clinician],platformOperations:operations};
const noop=async()=>undefined; const id=async()=>"synthetic-id";
export function useDemo(){return {state,user:clinician,inviteOrganisationMember:id,setOrganisationMembership:noop,offboardOrganisation:noop,updateSupportRequest:noop,setPlatformEntitlement:id,revokeAppSession:noop,createSupportRequest:id,requestDataCorrection:id,recordOperationalEvent:noop,respondToOrganisationInvitation:noop,withdrawOrganisationMembership:noop,updateOrganisationConfiguration:noop};}
`;

const server = await createServer({ root: preview, configFile: resolve(repository, "vite.config.ts"), publicDir: resolve(repository, "public"), logLevel: "error", server: { host: "127.0.0.1", port, strictPort: true }, plugins: [{ name: "goal-d-mocks", enforce: "pre", resolveId(source, importer){ const path=importer?.replaceAll("\\","/")??""; if(source==="./use-demo"&&path.includes("/src/app/")) return "\0goal-d-use-demo"; return null; }, load(id){ if(id==="\0goal-d-use-demo") return mockDemo; return null; } }] });
try { await server.listen(); await capture("platform-operations.png","?view=admin","1440,2800"); await capture("account-operations-mobile.png","?view=account","500,2400"); } finally { await server.close(); await rm(preview,{recursive:true,force:true}); }

async function capture(file,query,size){ await run(chrome,["--headless=new","--disable-gpu","--no-sandbox","--hide-scrollbars",`--window-size=${size}`,"--virtual-time-budget=3000",`--screenshot=${resolve(output,file)}`,`http://127.0.0.1:${port}/${query}`]); }
function slash(value){ return `/@fs/${value.replaceAll("\\","/")}`; }
