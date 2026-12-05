import { afterEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { scoreResponses, instrumentDefinitionSchema } from "../src/domain/instrument";
import { tolerabilitySeries } from "../src/domain/longitudinal";
import { prepareReview } from "../src/domain/review";
import { handleGrowthRecord } from "../worker/growth";

afterEach(()=>vi.unstubAllGlobals());

describe("Goal A clinical functionality",()=>{
  it("presents clinician-confirmed information as factual review evidence and explicit coverage",()=>{
    const state={...initialDemoState,clinicalInformationRecords:[
      {id:"c1",patientId:"patient-priya",recordType:"diagnosis_history" as const,status:"confirmed" as const,title:"Existing diagnosis confirmed from source record",detail:"Recorded by the clinician.",observedOn:"2026-11-27",setting:"",structuredData:{interpretation:"none"},clinicianId:"clinician-maya",sourceKind:"clinician_record",sourceRecordKey:"c1",createdAt:"2026-11-27"},
      {id:"c2",patientId:"patient-priya",recordType:"impairment_setting" as const,status:"reported" as const,title:"School functioning",detail:"Factual school observation.",observedOn:"2026-11-27",setting:"school",structuredData:{interpretation:"none"},clinicianId:"clinician-maya",sourceKind:"clinician_record",sourceRecordKey:"c2",createdAt:"2026-11-27"},
    ]};
    const prepared=prepareReview(state,"patient-priya");
    expect(prepared.facts.filter((fact)=>fact.sourceType==="clinical_information_record")).toHaveLength(2);
    expect(prepared.missing).not.toContain("Clinician-confirmed or reported diagnosis history is not recorded.");
    expect(prepared.missing).not.toContain("Impairment across settings has not been recorded in the structured clinical section.");
  });

  it("keeps missing tolerability responses non-numeric and distinct from none",()=>{
    const series=tolerabilitySeries([
      {id:"a",patientId:"p",symptom:"Sleep",observationKey:"sleep",responseState:"answered",severity:"none",impact:"none",notes:"",observedOn:"2026-01-01",informant:"parent",treatmentContext:"",isBaseline:true,originalResponse:{},sourceKind:"threadline_structured_tolerability_v1",sourceRecordKey:"a"},
      {id:"b",patientId:"p",symptom:"Sleep",observationKey:"sleep",responseState:"not_collected",severity:"not_known",impact:"not_known",notes:"",observedOn:"2026-02-01",informant:"parent",treatmentContext:"",isBaseline:false,originalResponse:{},sourceKind:"threadline_structured_tolerability_v1",sourceRecordKey:"b"},
    ]);
    expect(series[0].points.map((point)=>point.value)).toEqual([0,null]);
  });

  it("supports total and oppositional outputs only when a governed definition supplies them",()=>{
    const definition=instrumentDefinitionSchema.parse({
      schemaVersion:"1.0",key:"synthetic-adhd-readiness",version:"test-1",status:"test",displayName:"Synthetic ADHD readiness fixture",
      description:"Technical workflow fixture only. Not a clinical instrument.",sourceCitation:"Threadline synthetic test fixture",rightsStatus:"approved",
      eligibleInformants:["parent","teacher","child"],instructions:["Synthetic test only"],domains:[{key:"adhd",label:"ADHD fixture"},{key:"oppositional",label:"Oppositional fixture"}],
      items:[{key:"a",domainKey:"adhd",prompt:"Synthetic item A",responseType:"number",required:true},{key:"b",domainKey:"oppositional",prompt:"Synthetic item B",responseType:"number",required:true}],
      scoring:{key:"synthetic-aggregate",version:"1",method:"configured_aggregates",decimals:0,outputs:[
        {key:"adhd_total",label:"Synthetic ADHD total",operation:"sum",itemKeys:["a","b"],minimumAnswered:2},
        {key:"oppositional",label:"Synthetic oppositional output",operation:"sum",itemKeys:["b"],minimumAnswered:1},
      ]},
    });
    const score=scoreResponses(definition,"a".repeat(64),[{itemKey:"a",state:"answered",rawValue:2},{itemKey:"b",state:"answered",rawValue:3}]);
    expect(score.values).toEqual({adhd_total:5,oppositional:3});
    expect(definition.status).toBe("test");
  });

  it("calculates eligible CDC references in the Worker before service-only persistence",async()=>{
    const calls:Array<{url:string;body?:Record<string,unknown>}>=[];
    const mock=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
      const url=String(input); calls.push({url,body:init?.body?JSON.parse(String(init.body)):undefined});
      if(url.endsWith("/auth/v1/user"))return Response.json({id:"11111111-1111-4111-8111-111111111111"});
      if(url.endsWith("/rpc/get_growth_patient_context"))return Response.json([{date_of_birth:"2017-04-18",growth_reference_sex:"female",reference_configuration:{configurationKey:"cdc-child-growth-provisional",version:"2026-11-27",lifecycleStatus:"provisional_evaluation",datasetManifest:{stature:{checksum:"45130d2a9d7c50c54a47e7ba626b66c61d4554bc2d901198cedd9419a53f7251"},weight:{checksum:"3406c9d125bcb69c062a9e84eb8c0209bfe9346542bdc1d308643750dcc241b7"},bmi:{checksum:"7f416a213157a5209bb6cbfd1b19292510248f3f31fe43c9ff63f6d8e39f7890"}}}}]);
      return Response.json("22222222-2222-4222-8222-222222222222");
    });
    vi.stubGlobal("fetch",mock);
    const response=await handleGrowthRecord(new Request("https://monitor.test/api/clinical/growth",{method:"POST",headers:{Authorization:"Bearer synthetic"},body:JSON.stringify({patientId:"33333333-3333-4333-8333-333333333333",observedOn:"2026-11-27",heightCm:135.4,weightKg:31.5})}),{SUPABASE_URL:"https://synthetic.supabase.co",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"service"});
    expect(response.status).toBe(201);
    const persisted=calls[2].body as Record<string,any>;
    expect(persisted.p_growth.status).toBe("server_calculated");
    expect(persisted.p_growth.authority).toBe("cloudflare_worker");
    expect(persisted.p_growth.configurationLifecycleStatus).toBe("provisional_evaluation");
    expect(persisted.p_growth.height.referenceChecksum).toBe("45130d2a9d7c50c54a47e7ba626b66c61d4554bc2d901198cedd9419a53f7251");
  });

  it("rejects incomplete blood pressure and unauthenticated growth requests",async()=>{
    vi.stubGlobal("fetch",vi.fn(async()=>Response.json({id:"11111111-1111-4111-8111-111111111111"})));
    const invalid=await handleGrowthRecord(new Request("https://monitor.test/api/clinical/growth",{method:"POST",headers:{Authorization:"Bearer synthetic"},body:JSON.stringify({patientId:"33333333-3333-4333-8333-333333333333",observedOn:"2026-11-27",systolicBp:110})}),{SUPABASE_URL:"https://synthetic.supabase.co",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"service"});
    expect(invalid.status).toBe(400);
    const unauthenticated=await handleGrowthRecord(new Request("https://monitor.test/api/clinical/growth",{method:"POST",body:"{}"}),{SUPABASE_URL:"https://synthetic.supabase.co",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"service"});
    expect(unauthenticated.status).toBe(401);
  });

  it("preserves raw values but withholds calculations for an unsupported active reference configuration",async()=>{
    const calls:Array<Record<string,any>>=[];
    vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
      const url=String(input); const body=init?.body?JSON.parse(String(init.body)):{}; calls.push({url,body});
      if(url.endsWith("/auth/v1/user"))return Response.json({id:"11111111-1111-4111-8111-111111111111"});
      if(url.endsWith("/rpc/get_growth_patient_context"))return Response.json([{date_of_birth:"2017-04-18",growth_reference_sex:"female",reference_configuration:{configurationKey:"unknown-reference",version:"1",lifecycleStatus:"provisional_evaluation",datasetManifest:{}}}]);
      return Response.json("22222222-2222-4222-8222-222222222222");
    }));
    const response=await handleGrowthRecord(new Request("https://monitor.test/api/clinical/growth",{method:"POST",headers:{Authorization:"Bearer synthetic"},body:JSON.stringify({patientId:"33333333-3333-4333-8333-333333333333",observedOn:"2026-11-27",heightCm:135.4,weightKg:31.5})}),{SUPABASE_URL:"https://synthetic.supabase.co",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"service"});
    expect(response.status).toBe(201);
    expect(calls[2].body.p_height_cm).toBe(135.4);
    expect(calls[2].body.p_growth).toEqual({status:"reference_not_eligible",reason:"active_reference_configuration_is_not_supported_by_this_worker"});
  });
});
