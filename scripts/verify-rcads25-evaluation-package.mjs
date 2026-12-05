import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const packageIndex = process.argv.indexOf("--package");
if (packageIndex < 0) throw new Error("Use --package with a generated RCADS-25 evaluation package directory.");
const packageDirectory = resolve(process.argv[packageIndex + 1]);
const root = fileURLToPath(new URL("../", import.meta.url));
const data = await mkdtemp(join(tmpdir(), "threadline-monitor-rcads25-"));
const port = 57000 + Math.floor(Math.random() * 4000);
const pg = new EmbeddedPostgres({ databaseDir: data, user: "postgres", password: randomBytes(24).toString("base64url"), port, persistent: false, autoRehydrateSymlinks: true, onLog() {}, onError(message) { if (!String(message).includes("database system is ready")) process.stderr.write(`${message}\n`); } });
const clinicianId = "01000000-0000-4000-8000-000000000001";
const familyId = "01000000-0000-4000-8000-000000000002";
const result = { schema: "threadline.monitor.mon010.rcads25.acceptance.v1", generatedAt: new Date().toISOString(), environment: "disposable_local_postgresql", migrationsApplied: 0, checks: [], passed: false };
let client;
const check = (name, ok, detail = undefined) => { result.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) }); if (!ok) throw new Error(`Acceptance check failed: ${name}`); };

try {
  await pg.initialise(); await pg.start(); client = pg.getPgClient(); await client.connect();
  await client.query("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
  await client.query(await readFile(join(root, "scripts/test-support/supabase-postgres-stubs.sql"), "utf8"));
  for (const name of (await readdir(join(root, "supabase/migrations"))).filter((item) => item.endsWith(".sql")).sort()) {
    await client.query(await readFile(join(root, "supabase/migrations", name), "utf8")); result.migrationsApplied += 1;
  }
  await client.query(await readFile(join(packageDirectory, "activate-private-synthetic.sql"), "utf8"));
  await client.query("alter table auth.users disable trigger all");
  await client.query("insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values($1,'mon010-clinician@example.invalid','{\"display_name\":\"MON-010 clinician\"}'::jsonb,now()),($2,'mon010-family@example.invalid','{\"display_name\":\"MON-010 family\"}'::jsonb,now())", [clinicianId, familyId]);
  await client.query("alter table auth.users enable trigger all");
  await client.query("insert into public.profiles(id,display_name,role,status) values($1,'MON-010 synthetic clinician','clinician','approved'),($2,'MON-010 synthetic family','family','active')", [clinicianId, familyId]);
  await client.query("insert into public.policy_acceptances(policy_document_id,user_id,document_snapshot,demonstration_notice_acknowledged) select document.id,actor.id,jsonb_build_object('test','mon-010'),true from public.policy_documents document cross join (values($1::uuid,'clinician'),($2::uuid,'family')) actor(id,role) where document.required_for_access and document.status in ('demonstration_draft','approved') and document.effective_from<=now() and ('all'=any(document.audience) or actor.role=any(document.audience))", [clinicianId, familyId]);
  await client.query(await readFile(join(packageDirectory, "seed-reference-histories.sql"), "utf8"));

  const definitions = await client.query("select instrument_key,instrument_version,is_active,availability_scope,jsonb_array_length(definition->'items') item_count from public.instrument_definitions where family_key='rcads25' order by instrument_key");
  check("both authoritative definitions are active only for synthetic evaluation", definitions.rowCount === 2 && definitions.rows.every((row) => row.is_active && row.availability_scope === "synthetic_only" && row.item_count === 25));
  const histories = await client.query("select count(distinct patient_id)::int patients,count(*)::int results,count(*) filter(where informant='child')::int youth,count(*) filter(where informant='parent')::int caregiver from public.measurement_results where instrument_key like 'rcads-25-%'");
  check("two reference children have three youth and three caregiver observations each", histories.rows[0].patients === 2 && histories.rows[0].results === 12 && histories.rows[0].youth === 6 && histories.rows[0].caregiver === 6, histories.rows[0]);
  const provenance = await client.query("select bool_and(calculation_provenance->>'missing_as_zero'='false' and calculation_provenance->>'interpretation'='none' and calculation_provenance ? 'standardisation_reference_id') ok from public.measurement_results where instrument_key like 'rcads-25-%'");
  check("all seeded scores retain governed calculation provenance", provenance.rows[0].ok === true);

  const patient = (await client.query("select id from public.patients where given_name='Maya' order by created_at limit 1")).rows[0].id;
  const youthDefinition = (await client.query("select id from public.instrument_definitions where instrument_key='rcads-25-youth' and is_active")).rows[0].id;
  const caregiverDefinition = (await client.query("select id from public.instrument_definitions where instrument_key='rcads-25-caregiver' and is_active")).rows[0].id;
  const plan = (await client.query("select id,current_version from public.measurement_plans where patient_id=$1", [patient])).rows[0];
  await authenticate(client, clinicianId, "mon010-clinician@example.invalid");
  await client.query("select public.configure_measurement_plan_item($1,$2,'child','monthly',30,7,'Acceptance configuration test')", [plan.id, youthDefinition]);
  const version = (await client.query("select current_version from public.measurement_plans where id=$1", [plan.id])).rows[0].current_version;
  check("measurement plan configuration is versioned and auditable", version === plan.current_version + 1 && (await client.query("select count(*)::int count from public.audit_events where patient_id=$1 and action='measurement_plan_item_configured'", [patient])).rows[0].count === 1);

  const youthRequest = (await client.query("select public.issue_measurement_request($1,$2,'child',current_date+7,'ad_hoc',null,true) id", [patient, youthDefinition])).rows[0].id;
  const token = (await client.query("select public.create_child_collection_invitation($1,now()+interval '7 days','5-6','girls','consent-fixture-1','Acceptance youth journey') token", [youthRequest])).rows[0].token;
  await authenticate(client, "", "", "anon");
  const invitation = (await client.query("select public.get_collection_invitation($1) view", [token])).rows[0].view;
  const notice = invitation.participationNotice;
  check("youth invitation exposes the versioned participation notice without record access", invitation.recipientRole === "child" && notice?.key === "youth_participation" && !Object.hasOwn(invitation, "participationContext"));
  const youthSession = (await client.query("select public.start_invited_measurement_session($1,$2::jsonb) id", [token, JSON.stringify({ completionMode:"independent", responsesEnteredBy:"respondent", wordingUnchanged:true, assentConfirmed:true, sharingAcknowledged:true, participationNoticeAcknowledged:true, participationNoticeVersion:notice.version, participationNoticeHash:notice.contentHash, patientScoped:true })])).rows[0].id;
  for (const item of invitation.definition.items) await client.query("select public.save_invited_measurement_response($1,$2,'answered','1'::jsonb)", [token, item.key]);
  const youthResult = (await client.query("select public.submit_invited_measurement_session($1,current_date) id", [token])).rows[0].id;
  const youthScore = (await client.query("select values,calculation_provenance from public.measurement_results where id=$1", [youthResult])).rows[0];
  check("remote youth completion produces separate raw and T-scores", Number.isInteger(youthScore.values.depression_raw) && Number.isInteger(youthScore.values.depression_t) && youthScore.calculation_provenance.source === "scoped_invitation");
  check("youth assent and submission are audited", (await client.query("select count(*)::int count from public.audit_events where patient_id=$1 and action in ('child_collection_invitation_created','invited_measurement_started','invited_measurement_submitted')", [patient])).rows[0].count === 3);

  await authenticate(client, clinicianId, "mon010-clinician@example.invalid");
  const caregiverRequest = (await client.query("select public.issue_measurement_request($1,$2,'parent',current_date+7,'ad_hoc',null,true) id", [patient, caregiverDefinition])).rows[0].id;
  await authenticate(client, familyId, "mon010-family@example.invalid");
  const caregiverSession = (await client.query("select public.start_measurement_session($1,$2,'parent',$3::jsonb) id", [patient, caregiverRequest, JSON.stringify({ rcads25Norm:{ gradeBand:"5-6", normGender:"girls" } })])).rows[0].id;
  const caregiverItems = (await client.query("select definition_snapshot->'items' items from public.measurement_sessions where id=$1", [caregiverSession])).rows[0].items;
  for (const item of caregiverItems) await client.query("select public.save_measurement_response($1,$2,'answered','1'::jsonb)", [caregiverSession, item.key]);
  const caregiverResult = (await client.query("select public.submit_measurement_session($1,current_date) id", [caregiverSession])).rows[0].id;
  check("authenticated caregiver completion uses the authoritative scoring boundary", Boolean(caregiverResult));

  await client.query("set role authenticated");
  const visible = await client.query("select count(*) filter(where informant='child')::int child_count,count(*) filter(where informant='parent')::int parent_count from public.measurement_results where patient_id=$1", [patient]);
  await client.query("reset role");
  check("family RLS hides youth results while retaining caregiver results", visible.rows[0].child_count === 0 && visible.rows[0].parent_count >= 1, visible.rows[0]);
  const audit = await client.query("select count(*)::int count from public.audit_events where patient_id=$1 and action in ('measurement_session_submitted','invited_measurement_submitted','measurement_plan_item_configured')", [patient]);
  check("submission and plan history remain auditable", audit.rows[0].count >= 3);
  check("generated reference histories do not overwrite the curated showcase patient", (await client.query("select count(*)::int count from public.patients where given_name='Priya'")).rows[0].count === 0);
  result.passed = true;
} finally {
  if (client) await client.end().catch(() => undefined);
  await Promise.race([pg.stop().catch(() => undefined), delay(15_000)]);
  await rm(data, { recursive: true, force: true }).catch(() => undefined);
  const output = join(root, "output/mon010"); await mkdir(output, { recursive: true });
  await writeFile(join(output, "rcads25-end-to-end.json"), `${JSON.stringify(result, null, 2)}\n`);
}
console.log(JSON.stringify(result, null, 2));

async function authenticate(pgClient, id, email, role = "authenticated") {
  await pgClient.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.jwt.claim.role',$3,false)", [id, JSON.stringify(id ? { sub:id, email, role } : { role }), role]);
}
