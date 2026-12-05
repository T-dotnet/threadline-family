import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const argumentsByName = new Map();
for (let index = 2; index < process.argv.length; index += 2) argumentsByName.set(process.argv[index], process.argv[index + 1]);
const definitionDirectory = argumentsByName.get("--definitions");
const outputDirectory = argumentsByName.get("--out");
const clinicianId = argumentsByName.get("--clinician-id");
const familyId = argumentsByName.get("--family-id");
if (!definitionDirectory || !outputDirectory) throw new Error("Use --definitions and --out. Use --clinician-id and --family-id when generating the optional synthetic history seed.");

const expected = [
  { file: "rcads-25-youth.json", key: "rcads-25-youth", informant: "child" },
  { file: "rcads-25-caregiver.json", key: "rcads-25-caregiver", informant: "parent" },
];
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const records = [];
const activation = ["begin;", "set local role postgres;"];
const containment = ["begin;", "set local role postgres;"];

for (const item of expected) {
  const sourcePath = path.resolve(definitionDirectory, item.file);
  const definition = JSON.parse(await readFile(sourcePath, "utf8"));
  if (definition.key !== item.key || definition.eligibleInformants?.[0] !== item.informant || definition.scoring?.method !== "rcads25_raw_tscore" || definition.items?.length !== 25) throw new Error(`Unexpected governed definition in ${sourcePath}.`);
  const json = JSON.stringify(definition);
  const contentHash = sha256(json);
  records.push({ key: item.key, version: definition.version, contentHash, itemCount: definition.items.length });
  activation.push(`
do $$
declare existing_hash text;
begin
  select content_hash into existing_hash from public.instrument_definitions where instrument_key=${quote(item.key)} and instrument_version=${quote(definition.version)};
  if existing_hash is not null and existing_hash<>${quote(contentHash)} then raise exception 'RCADS-25 definition identity already exists with a different content hash'; end if;
  if existing_hash is null then
    insert into public.instrument_definitions(instrument_key,instrument_version,display_name,content_hash,definition,status,rights_status,is_active,family_key,technical_status,availability_scope,source_references,activated_at)
    values(${quote(item.key)},${quote(definition.version)},${quote(definition.displayName)},${quote(contentHash)},${quote(json)}::jsonb,'interim','private_demo_authorised',true,'rcads25','validated','synthetic_only','[{"label":"UCLA digital administration resources","url":"https://rcads.ucla.edu/digitaladministrationresources"},{"label":"UCLA scoring resources","url":"https://rcads.ucla.edu/Scoring"}]'::jsonb,now());
  else
    update public.instrument_definitions set is_active=true,availability_scope='synthetic_only',technical_status='validated',activated_at=coalesce(activated_at,now()),deactivated_at=null where instrument_key=${quote(item.key)} and instrument_version=${quote(definition.version)};
  end if;
end $$;`);
  containment.push(`update public.instrument_definitions set is_active=false,availability_scope='unavailable',deactivated_at=now() where instrument_key=${quote(item.key)} and instrument_version=${quote(definition.version)};`);
}

activation.push(`update public.instrument_catalogue set technical_status='validated',licensing_status='approved_with_limits',clinical_status='restricted',lifecycle_status='synthetic_testing',availability='synthetic_only',current_definition_version=${quote(records[0].version)},updated_at=now() where family_key='rcads25';`);
activation.push("commit;", "");
containment.push("update public.instrument_catalogue set lifecycle_status='pending_clinical_review',availability='unavailable',current_definition_version=null,updated_at=now() where family_key='rcads25';", "commit;", "");

await mkdir(path.resolve(outputDirectory), { recursive: true });
const activationSql = activation.join("\n");
const containmentSql = containment.join("\n");
await writeFile(path.resolve(outputDirectory, "activate-private-synthetic.sql"), activationSql);
await writeFile(path.resolve(outputDirectory, "forward-containment.sql"), containmentSql);

let seedSql = null;
if (clinicianId || familyId) {
  if (!clinicianId || !familyId || !/^[0-9a-f-]{36}$/i.test(clinicianId) || !/^[0-9a-f-]{36}$/i.test(familyId)) throw new Error("Both valid --clinician-id and --family-id values are required for the synthetic history seed.");
  seedSql = buildSeed(clinicianId, familyId);
  await writeFile(path.resolve(outputDirectory, "seed-reference-histories.sql"), seedSql);
}

const manifest = {
  schema: "threadline.monitor.rcads25.private-synthetic-evaluation.v1",
  generatedAt: new Date().toISOString(),
  permittedEnvironment: "isolated_private_synthetic_evaluation_only",
  activationAuthorisedBy: "product_owner_mon_010",
  records,
  activationSqlSha256: sha256(activationSql),
  containmentSqlSha256: sha256(containmentSql),
  syntheticHistorySeedSha256: seedSql ? sha256(seedSql) : null,
  boundaries: [
    "No real-patient use.",
    "No automated interpretation, threshold or alert.",
    "Raw scores and T-scores remain distinct.",
    "Youth and caregiver informants remain distinct.",
    "Restricted questionnaire content must not be committed to Git or public evidence.",
  ],
};
await writeFile(path.resolve(outputDirectory, "evaluation-package-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest));

function buildSeed(leadClinicianId, guardianId) {
  return `begin;
set local role postgres;

do $$
declare
  clinician_id uuid := ${quote(leadClinicianId)}::uuid;
  family_id uuid := ${quote(guardianId)}::uuid;
  patient_id uuid;
  plan_id uuid;
  plan_version_id uuid;
  definition_row public.instrument_definitions%rowtype;
  request_id uuid;
  session_id uuid;
  score jsonb;
  result_id uuid;
  item jsonb;
  visit integer;
  observed date;
  informant_role text;
  child_record record;
begin
  if not exists(select 1 from public.profiles where id=clinician_id and role='clinician' and status='approved') then raise exception 'approved synthetic evaluation clinician profile required'; end if;
  if not exists(select 1 from public.profiles where id=family_id and role='family' and status='active') then raise exception 'active synthetic evaluation family profile required'; end if;
  if exists(select 1 from public.audit_events where action='rcads25_reference_history_seeded' and detail->>'seed_version'='mon010-v1') then raise exception 'MON-010 RCADS-25 reference histories are already present'; end if;

  for child_record in select * from (values
    ('Maya'::text, date '2014-03-12', 'female'::text, '5-6'::text, 'girls'::text, date '2026-02-10'),
    ('Noah'::text, date '2012-08-24', 'male'::text, '7-8'::text, 'boys'::text, date '2026-03-05')
  ) as fixtures(given_name,date_of_birth,growth_reference_sex,grade_band,norm_gender,first_observed) loop
    insert into public.patients(given_name,birth_year,is_synthetic,tracking_mode,next_review_date,created_by,date_of_birth,growth_reference_sex)
    values(child_record.given_name,extract(year from child_record.date_of_birth)::smallint,true,'clinician_connected',current_date+21,clinician_id,child_record.date_of_birth,child_record.growth_reference_sex)
    returning id into patient_id;
    insert into public.care_relationships(patient_id,clinician_id,care_role) values(patient_id,clinician_id,'lead_clinician');
    insert into public.guardian_relationships(patient_id,guardian_id,authority) values(patient_id,family_id,'guardian');
    insert into public.consent_events(patient_id,actor_id,subject_user_id,purpose,decision,authority_basis,scope)
    values(patient_id,family_id,family_id,'questionnaire_sharing','granted','Synthetic evaluation guardian authority',jsonb_build_object('synthetic_only',true,'rcads25',true));
    insert into public.measurement_plans(patient_id,name,status,current_version,created_by) values(patient_id,'Emotional wellbeing monitoring','active',1,clinician_id) returning id into plan_id;
    insert into public.measurement_plan_versions(plan_id,patient_id,version,status,effective_from,reason,created_by)
    values(plan_id,patient_id,1,'active',child_record.first_observed-7,'Synthetic RCADS-25 longitudinal reference plan',clinician_id) returning id into plan_version_id;
    for definition_row in select * from public.instrument_definitions where instrument_key in ('rcads-25-youth','rcads-25-caregiver') and is_active order by instrument_key loop
      informant_role:=case when definition_row.instrument_key='rcads-25-youth' then 'child' else 'parent' end;
      insert into public.measurement_plan_items(plan_version_id,instrument_definition_id,informant,cadence,interval_days,due_offset_days)
      values(plan_version_id,definition_row.id,informant_role,'quarterly',90,7);
      for visit in 0..2 loop
        observed:=child_record.first_observed+(visit*90);
        insert into public.measurement_requests(patient_id,instrument_key,instrument_version,display_name,respondent,status,due_date,plan_version_id,instrument_definition_id,request_kind,issued_at,completed_at,created_by)
        values(patient_id,definition_row.instrument_key,definition_row.instrument_version,definition_row.display_name,informant_role,'completed',observed,plan_version_id,definition_row.id,'plan',observed-7,observed,clinician_id)
        returning id into request_id;
        insert into public.measurement_sessions(patient_id,request_id,instrument_key,instrument_version,definition_hash,definition_snapshot,informant,contributor_id,status,started_at,saved_at,submitted_at,context,contributor_label)
        values(patient_id,request_id,definition_row.instrument_key,definition_row.instrument_version,definition_row.content_hash,definition_row.definition,informant_role,
          case when informant_role='parent' then family_id else clinician_id end,'submitted',observed-interval '15 minutes',observed,observed,
          jsonb_build_object('source','mon010_synthetic_reference_history','rcads25Norm',jsonb_build_object('gradeBand',child_record.grade_band,'normGender',child_record.norm_gender),'observedOn',observed),
          case when informant_role='parent' then 'Synthetic caregiver' else 'Synthetic youth self-report' end)
        returning id into session_id;
        for item in select value from jsonb_array_elements(definition_row.definition->'items') loop
          insert into public.measurement_responses(session_id,item_key,state,raw_value,saved_at)
          values(session_id,item->>'key','answered',to_jsonb(greatest(0,least(3,((right(item->>'key',2))::integer+visit+case when informant_role='parent' then 1 else 0 end)%4))),observed);
        end loop;
        score:=private.calculate_measurement_score(session_id);
        insert into public.measurement_results(session_id,patient_id,instrument_key,instrument_version,informant,observed_on,scoring_key,scoring_version,values,answered_counts,calculation_provenance)
        values(session_id,patient_id,definition_row.instrument_key,definition_row.instrument_version,informant_role,observed,definition_row.definition#>>'{scoring,key}',definition_row.definition#>>'{scoring,version}',score->'values',score->'counts',
          jsonb_build_object('method',score->>'method','definition_hash',definition_row.content_hash,'session_id',session_id,'calculated_at',observed,'missing_as_zero',false,'source','mon010_synthetic_reference_history')||coalesce(score->'provenance','{}'::jsonb))
        returning id into result_id;
      end loop;
    end loop;
    insert into public.audit_events(actor_id,patient_id,action,detail) values(clinician_id,patient_id,'rcads25_reference_history_seeded',jsonb_build_object('seed_version','mon010-v1','synthetic_only',true,'youth_visits',3,'caregiver_visits',3));
  end loop;
end $$;

commit;
`;
}
