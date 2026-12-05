import { calculatePhysicalGrowth } from "../src/domain/growth";
import { compareBloodPressure, compareHeartRate } from "../src/domain/clinical-references";

export interface GrowthEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

interface GrowthRequest {
  patientId: string;
  observedOn: string;
  heightCm?: number | null;
  weightKg?: number | null;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  heartRate?: number | null;
  context?: string;
}

interface GrowthReferenceConfiguration {
  configurationKey: string;
  version: string;
  lifecycleStatus: "provisional_evaluation" | "clinically_approved" | "inactive";
  datasetManifest: { stature?: { checksum?: string }; weight?: { checksum?: string }; bmi?: { checksum?: string } };
  limitation?: string;
}

const supportedConfiguration={
  key:"cdc-child-growth-provisional",
  stature:"45130d2a9d7c50c54a47e7ba626b66c61d4554bc2d901198cedd9419a53f7251",
  weight:"3406c9d125bcb69c062a9e84eb8c0209bfe9346542bdc1d308643750dcc241b7",
  bmi:"7f416a213157a5209bb6cbfd1b19292510248f3f31fe43c9ff63f6d8e39f7890",
} as const;

export async function handleGrowthRecord(request: Request, env: GrowthEnv): Promise<Response> {
  if (request.method !== "POST") return json({ code: "method_not_allowed" }, 405);
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) return json({ code: "growth_service_not_configured" }, 503);
  const authorization=request.headers.get("Authorization")??"";
  if(!authorization.startsWith("Bearer ")) return json({code:"application_authentication_required"},401);
  const userResponse=await fetch(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:authorization}});
  if(!userResponse.ok) return json({code:"application_authentication_required"},401);
  const user=await userResponse.json() as {id?:string};
  if(!user.id) return json({code:"application_authentication_required"},401);
  let input:GrowthRequest;
  try{input=await request.json() as GrowthRequest;}catch{return json({code:"invalid_json"},400);}
  const validation=validate(input);
  if(validation) return json({code:validation},400);
  const contextResponse=await serviceRpc(env,"get_growth_patient_context",{p_actor_id:user.id,p_patient_id:input.patientId});
  if(!contextResponse.ok) return json({code:contextResponse.status===403?"patient_access_denied":"growth_context_unavailable"},contextResponse.status===403?403:502);
  const contexts=await contextResponse.json() as Array<{date_of_birth:string|null;growth_reference_sex:"male"|"female"|null;reference_configuration:GrowthReferenceConfiguration|null}>;
  const patient=contexts[0];
  if(!patient) return json({code:"patient_not_found"},404);
  let physicalReferences:Record<string,unknown>={status:"reference_not_eligible",reason:"date_of_birth_or_reference_sex_unavailable"};
  if(patient.date_of_birth&&patient.growth_reference_sex){
    const ageYears=ageInYears(patient.date_of_birth,input.observedOn);
    try{
      physicalReferences={status:"server_calculated",authority:"cloudflare_worker",clinicalApproval:"provisional_not_approved",interpretation:"descriptive_only",
        bloodPressure:input.systolicBp!=null&&input.diastolicBp!=null?compareBloodPressure({ageYears,sex:patient.growth_reference_sex,systolic:input.systolicBp,diastolic:input.diastolicBp}):null,
        heartRate:input.heartRate!=null?compareHeartRate({ageYears,sex:patient.growth_reference_sex,beatsPerMinute:input.heartRate}):null};
    }catch(error){physicalReferences={status:"reference_not_eligible",reason:error instanceof Error?error.message:"physical_reference_unavailable"};}
  }
  let growth:Record<string,unknown>={status:"reference_not_eligible",reason:"date_of_birth_or_reference_sex_unavailable",physicalReferences};
  const configuration=patient.reference_configuration;
  if(patient.date_of_birth&&patient.growth_reference_sex&&configurationSupported(configuration)){
    try{growth={status:"server_calculated",authority:"cloudflare_worker",configurationKey:configuration.configurationKey,configurationVersion:configuration.version,configurationLifecycleStatus:configuration.lifecycleStatus,clinicalApproval:configuration.lifecycleStatus==="clinically_approved"?"approved":"provisional_not_approved",limitation:configuration.limitation??"",...calculatePhysicalGrowth({dateOfBirth:patient.date_of_birth,observedOn:input.observedOn,sex:patient.growth_reference_sex,heightCm:input.heightCm,weightKg:input.weightKg}),physicalReferences};}
    catch(error){growth={status:"reference_not_eligible",reason:error instanceof Error?error.message:"growth_reference_unavailable"};}
  }else if(configuration&&!configurationSupported(configuration)){
    growth={status:"reference_not_eligible",reason:"active_reference_configuration_is_not_supported_by_this_worker"};
  }
  const recordResponse=await serviceRpc(env,"record_physical_health_server",{
    p_actor_id:user.id,p_patient_id:input.patientId,p_observed_on:input.observedOn,p_height_cm:input.heightCm??null,
    p_weight_kg:input.weightKg??null,p_systolic_bp:input.systolicBp??null,p_diastolic_bp:input.diastolicBp??null,
    p_heart_rate:input.heartRate??null,p_context:input.context??"",p_growth:growth,
  });
  if(!recordResponse.ok) return json({code:recordResponse.status===403?"patient_access_denied":"physical_record_failed"},recordResponse.status===403?403:502);
  return json({recordId:await recordResponse.json(),growth},201);
}

function configurationSupported(value:GrowthReferenceConfiguration|null):value is GrowthReferenceConfiguration{
  return Boolean(value&&value.lifecycleStatus!=="inactive"&&value.configurationKey===supportedConfiguration.key&&
    value.datasetManifest?.stature?.checksum===supportedConfiguration.stature&&value.datasetManifest?.weight?.checksum===supportedConfiguration.weight&&
    value.datasetManifest?.bmi?.checksum===supportedConfiguration.bmi);
}

function validate(input:GrowthRequest):string|null{
  if(!input||!validUuid(input.patientId)||!/^\d{4}-\d{2}-\d{2}$/.test(input.observedOn??"")) return "invalid_identity_or_date";
  const numeric:[[keyof GrowthRequest,number,number],...(readonly [keyof GrowthRequest,number,number])[]]=[
    ["heightCm",30,250],["weightKg",1,350],["systolicBp",40,260],["diastolicBp",20,180],["heartRate",20,250],
  ];
  for(const [key,min,max] of numeric){const value=input[key];if(value!==null&&value!==undefined&&(typeof value!=="number"||!Number.isFinite(value)||value<min||value>max))return `invalid_${key}`;}
  if((input.systolicBp===null||input.systolicBp===undefined)!==(input.diastolicBp===null||input.diastolicBp===undefined))return "blood_pressure_requires_both_values";
  if((input.context??"").length>1000)return "context_too_long";
  return null;
}
function validUuid(value:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
function ageInYears(dateOfBirth:string,observedOn:string){return (Date.parse(`${observedOn}T00:00:00Z`)-Date.parse(`${dateOfBirth}T00:00:00Z`))/(365.2425*86_400_000);}
function serviceRpc(env:GrowthEnv,name:string,body:Record<string,unknown>){return fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`,{method:"POST",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY??"",Authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,"Content-Type":"application/json"},body:JSON.stringify(body)});}
function json(body:unknown,status:number){return Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});}
