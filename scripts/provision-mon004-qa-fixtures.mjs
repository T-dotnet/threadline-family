import { randomBytes } from "node:crypto";
import { chmod, readFile, writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const url=process.env.SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY,credentialPath=process.env.MON004_QA_CREDENTIAL_PATH;
if(!url||!serviceKey||!credentialPath)throw new Error("MON-004 QA fixture configuration is incomplete.");
const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const namespace="mon004-final-verification-v1";
let credentialDocument={schema:"threadline.monitor.mon004-technical-qa-credentials/1.0",syntheticOnly:true,distributionStatus:"not_distributed",accounts:[]};
try{credentialDocument=JSON.parse(await readFile(credentialPath,"utf8"));}catch{}

const definitions=[
  {key:"zero",email:"qa.mon004.zero@threadline.com.au",name:"MON-004 Zero Client",role:"clinician",status:"approved"},
  {key:"one",email:"qa.mon004.one@threadline.com.au",name:"MON-004 One Client",role:"clinician",status:"approved"},
  {key:"fifty",email:"qa.mon004.fifty@threadline.com.au",name:"MON-004 Fifty Clients",role:"clinician",status:"approved"},
  {key:"dynamic",email:"qa.mon004.dynamic@threadline.com.au",name:"MON-004 Dynamic Review",role:"clinician",status:"approved"},
  {key:"pending",email:"qa.mon004.pending@threadline.com.au",name:"MON-004 Pending Clinician",role:"clinician",status:"pending"},
  {key:"admin",email:"qa.mon004.admin@threadline.com.au",name:"MON-004 QA Administrator",role:"admin",status:"active"},
];

async function required(operation,label){const result=await operation;if(result.error)throw new Error(`${label}: ${result.error.message}`);return result.data;}
async function findUser(email){for(let page=1;page<=10;page+=1){const response=await admin.auth.admin.listUsers({page,perPage:100});if(response.error)throw response.error;const found=response.data.users.find((item)=>item.email?.toLowerCase()===email);if(found)return found;if(response.data.users.length<100)break;}return null;}
async function persist(){credentialDocument.updatedAt=new Date().toISOString();await writeFile(credentialPath,`${JSON.stringify(credentialDocument,null,2)}\n`,{encoding:"utf8",mode:0o600});await chmod(credentialPath,0o600).catch(()=>undefined);}
async function createAccount(definition,authoriserId){let user=await findUser(definition.email);let created=false;let stored=credentialDocument.accounts.find((item)=>item.email===definition.email);
  if(!user){
    await required(admin.from("registration_authorisations").insert({email:definition.email,account_role:"clinician",expires_at:new Date(Date.now()+7*86_400_000).toISOString(),authorised_by:authoriserId,reason:`${namespace}: dedicated synthetic technical QA account`}),`authorise ${definition.key}`);
    const password=`${randomBytes(24).toString("base64url")}!7a`;
    const response=await admin.auth.admin.createUser({email:definition.email,password,email_confirm:true,user_metadata:{display_name:definition.name,account_type:"clinician",professional_title:"Synthetic QA only",registration_authority:"Not verified",registration_number:`QA-${definition.key.toUpperCase()}`,synthetic_technical_qa:true}});
    if(response.error)throw response.error;user=response.data.user;created=true;stored={email:definition.email,password,displayName:definition.name,role:definition.role,syntheticOnly:true,createdAt:new Date().toISOString()};credentialDocument.accounts=[...credentialDocument.accounts.filter((item)=>item.email!==definition.email),stored];await persist();
  }
  if(!stored)throw new Error(`Credential for existing QA account ${definition.email} is unavailable.`);
  await required(admin.from("profiles").update({display_name:definition.name,role:definition.role,status:definition.status,status_reason:"Dedicated synthetic MON-004 technical QA fixture. Not professional registration verification."}).eq("id",user.id),`configure ${definition.key} profile`);
  if(created)await required(admin.from("audit_events").insert({actor_id:null,action:"mon004_technical_qa_account_provisioned",detail:{namespace,account_key:definition.key,user_id:user.id,role:definition.role,status:definition.status,synthetic_only:true,external_invitation_sent:false}}),`audit ${definition.key}`);
  return{...definition,id:user.id,password:stored.password,created};
}

const authoriser=await required(admin.from("profiles").select("id").eq("role","admin").eq("status","active").order("created_at").limit(1).maybeSingle(),"active administrator");
if(!authoriser)throw new Error("An active synthetic administrator is required.");
const accounts={};
for(const definition of definitions)accounts[definition.key]=await createAccount(definition,authoriser.id);

const patientRows=[];
patientRows.push({id:"e7100000-0000-4000-8000-000000000001",given_name:"QA One Client",birth_year:2017,date_of_birth:"2017-01-15",growth_reference_sex:"female",is_synthetic:true,tracking_mode:"clinician_connected",created_by:accounts.one.id});
for(let index=1;index<=50;index+=1)patientRows.push({id:`e7110000-0000-4000-8000-${String(index).padStart(12,"0")}`,given_name:`QA Fifty ${String(index).padStart(2,"0")}`,birth_year:2017,date_of_birth:`2017-02-${String((index%27)+1).padStart(2,"0")}`,growth_reference_sex:index%2?"female":"male",is_synthetic:true,tracking_mode:"clinician_connected",created_by:accounts.fifty.id});
const dynamicPatients=[
  {id:"e7120000-0000-4000-8000-000000000001",given_name:"QA Review Seven",config:"focused_follow_up"},
  {id:"e7120000-0000-4000-8000-000000000002",given_name:"QA Review Eight",config:"paediatric_adhd_review"},
  {id:"e7120000-0000-4000-8000-000000000003",given_name:"QA Review Unknown",config:"qa_mon004_unknown_section"},
];
for(const patient of dynamicPatients)patientRows.push({id:patient.id,given_name:patient.given_name,birth_year:2017,date_of_birth:"2017-03-10",growth_reference_sex:"female",is_synthetic:true,tracking_mode:"clinician_connected",created_by:accounts.dynamic.id});
await required(admin.from("patients").upsert(patientRows,{onConflict:"id"}),"QA patients");
const relationshipRows=patientRows.map((patient)=>({patient_id:patient.id,clinician_id:patient.created_by,care_role:"lead_clinician",status:"active",revoked_at:null}));
await required(admin.from("care_relationships").upsert(relationshipRows,{onConflict:"patient_id,clinician_id"}),"QA care relationships");

await required(admin.from("review_configurations").upsert({configuration_key:"qa_mon004_unknown_section",version:1,name:"Technical QA unknown-section review",provisional:true,sections:[
  {key:"preparation",label:"Review preparation"},{key:"symptoms",label:"Symptoms and functioning"},{key:"treatment",label:"Treatment and tolerability"},{key:"physical",label:"Physical health"},{key:"qa_unknown_section",label:"Technical QA additional section"},{key:"findings",label:"Clinical findings and decisions"},{key:"actions",label:"Agreed actions and next review"},{key:"report",label:"Review and approve report"}
],checklist:[],source_references:["Technical QA fixture only; no clinical methodology"],is_active:true,applicable_review_types:["continuing_care"]},{onConflict:"configuration_key,version"}),"unknown-section review configuration");

const browserClient=createClient(url,process.env.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
if(!process.env.SUPABASE_ANON_KEY)throw new Error("SUPABASE_ANON_KEY is required to create review fixtures through the clinician boundary.");
const signIn=await browserClient.auth.signInWithPassword({email:accounts.dynamic.email,password:accounts.dynamic.password});if(signIn.error)throw signIn.error;
const requiredPolicies=await required(admin.from("policy_documents").select("id,audience").eq("required_for_access",true).in("status",["active","demonstration_draft"]),"required policy documents");
for(const document of requiredPolicies.filter((item)=>item.audience.includes("all")||item.audience.includes("clinician")))await required(browserClient.rpc("accept_policy_version",{p_policy_document_id:document.id,p_context:{surface:"mon004_technical_qa",synthetic_only:true}}),"dynamic clinician policy acceptance");
for(const patient of dynamicPatients){const existing=await required(browserClient.from("review_instances").select("id").eq("patient_id",patient.id).eq("configuration_key",patient.config).limit(1),`existing ${patient.config} review`);if(!existing.length)await required(browserClient.rpc("start_clinical_review_with_configuration",{p_patient_id:patient.id,p_review_type:"continuing_care",p_configuration_key:patient.config,p_scheduled_on:"2026-11-30"}),`start ${patient.config} review`);}
await browserClient.auth.signOut();

const counts={
  zero:(await required(admin.from("care_relationships").select("id").eq("clinician_id",accounts.zero.id).eq("status","active"),"zero count")).length,
  one:(await required(admin.from("care_relationships").select("id").eq("clinician_id",accounts.one.id).eq("status","active"),"one count")).length,
  fifty:(await required(admin.from("care_relationships").select("id").eq("clinician_id",accounts.fifty.id).eq("status","active"),"fifty count")).length,
  dynamic:(await required(admin.from("care_relationships").select("id").eq("clinician_id",accounts.dynamic.id).eq("status","active"),"dynamic count")).length,
};
const result={schema:"threadline.monitor.mon004-qa-fixtures/1.0",generatedAt:new Date().toISOString(),namespace,syntheticOnly:true,externalInvitationSent:false,communicationsSent:false,accounts:Object.fromEntries(Object.entries(accounts).map(([key,value])=>[key,{id:value.id,email:value.email,role:value.role,status:value.status,created:value.created}])),patientCounts:counts,dynamicReviewConfigurations:dynamicPatients.map((item)=>item.config),passed:counts.zero===0&&counts.one===1&&counts.fifty===50&&counts.dynamic===3};
if(process.env.MON004_QA_FIXTURE_OUTPUT)await writeFile(process.env.MON004_QA_FIXTURE_OUTPUT,`${JSON.stringify(result,null,2)}\n`);
console.log(JSON.stringify(result,null,2));
if(!result.passed)process.exitCode=1;
