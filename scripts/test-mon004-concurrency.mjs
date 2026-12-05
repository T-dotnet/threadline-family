import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const data = await mkdtemp(join(tmpdir(), "threadline-monitor-mon004-concurrency-"));
const pg = new EmbeddedPostgres({
  databaseDir: data,
  user: "postgres",
  password: randomBytes(24).toString("base64url"),
  port: 59000 + Math.floor(Math.random() * 1000),
  persistent: false,
  autoRehydrateSymlinks: true,
  onLog() {},
  onError() {},
});
const result = {
  schema: "threadline.monitor.mon004.concurrency.v1.1",
  generatedAt: new Date().toISOString(),
  passed: false,
  assertions: [],
};
let setup;
let first;
let second;
try {
  await pg.initialise();
  await pg.start();
  setup = pg.getPgClient();
  first = pg.getPgClient();
  second = pg.getPgClient();
  await Promise.all([setup.connect(), first.connect(), second.connect()]);
  await setup.query("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
  await setup.query(await readFile(join(root, "scripts/test-support/supabase-postgres-stubs.sql"), "utf8"));
  const migrations = (await readdir(join(root, "supabase/migrations"))).filter((name) => name.endsWith(".sql")).sort();
  for (const name of migrations) await setup.query(await readFile(join(root, "supabase/migrations", name), "utf8"));
  await setup.query(`
    set session_replication_role=replica;
    insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values
      ('e5000000-0000-4000-8000-000000000001','mon004-concurrent-clinician@example.test','{}',now()),
      ('e5000000-0000-4000-8000-000000000002','mon004-concurrent-family@example.test','{}',now()),
      ('e5000000-0000-4000-8000-000000000003','mon004-concurrent-admin@example.test','{}',now()),
      ('e5000000-0000-4000-8000-000000000004','mon004-concurrent-reviewer@example.test','{}',now());
    insert into public.profiles(id,display_name,role,status) values
      ('e5000000-0000-4000-8000-000000000001','Concurrent clinician','clinician','approved'),
      ('e5000000-0000-4000-8000-000000000002','Concurrent family','family','active'),
      ('e5000000-0000-4000-8000-000000000003','Concurrent administrator','admin','active'),
      ('e5000000-0000-4000-8000-000000000004','Concurrent reviewer','clinician','approved');
    set session_replication_role=origin;
    insert into public.policy_acceptances(policy_document_id,user_id,document_snapshot,demonstration_notice_acknowledged)
    select document.id,actor.id,jsonb_build_object('test','mon-004-concurrency'),true
    from public.policy_documents document
    cross join (values
      ('e5000000-0000-4000-8000-000000000001'::uuid,'clinician'),
      ('e5000000-0000-4000-8000-000000000002'::uuid,'family')
    ) actor(id,role)
    where document.required_for_access
      and document.status in ('demonstration_draft','approved')
      and document.effective_from<=now()
      and ('all'=any(document.audience) or actor.role=any(document.audience));
    insert into public.patients(id,given_name,birth_year,tracking_mode,created_by,is_synthetic)
    values
      ('e5000000-0000-4000-8000-000000000101','Concurrent child',2017,'clinician_connected','e5000000-0000-4000-8000-000000000001',true),
      ('e5000000-0000-4000-8000-000000000102','Anika',2017,'clinician_connected','e5000000-0000-4000-8000-000000000003',true);
    insert into public.audit_events(actor_id,patient_id,action,detail)
    values('e5000000-0000-4000-8000-000000000003','e5000000-0000-4000-8000-000000000102','expert_presentation_record_loaded','{"synthetic":true}');
    insert into public.care_relationships(patient_id,clinician_id,care_role)
    values('e5000000-0000-4000-8000-000000000101','e5000000-0000-4000-8000-000000000001','lead_clinician');
    insert into public.guardian_relationships(patient_id,guardian_id,authority)
    values('e5000000-0000-4000-8000-000000000101','e5000000-0000-4000-8000-000000000002','guardian');
    insert into public.care_communication_threads(id,patient_id,subject,communication_type,created_by)
    values('e5000000-0000-4000-8000-000000000201','e5000000-0000-4000-8000-000000000101','Concurrent read','care_coordination','e5000000-0000-4000-8000-000000000001');
    insert into public.care_communication_entries(id,thread_id,patient_id,author_id,author_role,body)
    values('e5000000-0000-4000-8000-000000000202','e5000000-0000-4000-8000-000000000201','e5000000-0000-4000-8000-000000000101','e5000000-0000-4000-8000-000000000001','clinician','Concurrent read test');
    insert into public.personalised_goals(id,patient_id,title,description,owner_type,measurement_type,unit,status,created_by,source_kind,source_record_key)
    values('e5000000-0000-4000-8000-000000000301','e5000000-0000-4000-8000-000000000101','Concurrent goal','','family_defined','numeric','mornings','active','e5000000-0000-4000-8000-000000000002','test','mon004:concurrent-goal');
  `);

  await setActor(first, "e5000000-0000-4000-8000-000000000001");
  await setActor(second, "e5000000-0000-4000-8000-000000000001");
  const plans = await Promise.allSettled([
    first.query("select public.confirm_measurement_plan('e5000000-0000-4000-8000-000000000101','P1',null,current_date,'Concurrent confirmation')"),
    second.query("select public.confirm_measurement_plan('e5000000-0000-4000-8000-000000000101','P1',null,current_date,'Concurrent confirmation')"),
  ]);
  const planCount = Number((await setup.query("select count(*) from public.measurement_plans where patient_id='e5000000-0000-4000-8000-000000000101'")).rows[0].count);
  check("concurrent plan confirmation commits exactly one complete plan", fulfilled(plans) === 1 && rejected(plans) === 1 && planCount === 1);

  await setActor(first, "e5000000-0000-4000-8000-000000000002");
  await setActor(second, "e5000000-0000-4000-8000-000000000002");
  const reads = await Promise.allSettled([
    first.query("select public.mark_care_communication_read('e5000000-0000-4000-8000-000000000201')"),
    second.query("select public.mark_care_communication_read('e5000000-0000-4000-8000-000000000201')"),
  ]);
  const readCount = Number((await setup.query("select count(*) from public.care_message_read_receipts where thread_id='e5000000-0000-4000-8000-000000000201'")).rows[0].count);
  const readAuditCount = Number((await setup.query("select count(*) from public.audit_events where action='care_communication_read_state_advanced' and patient_id='e5000000-0000-4000-8000-000000000101'")).rows[0].count);
  check("concurrent message reads are idempotent", fulfilled(reads) === 2 && readCount === 1 && readAuditCount === 1);

  const goals = await Promise.allSettled([
    first.query("select public.transition_personalised_goal_status('e5000000-0000-4000-8000-000000000301','achieved','Concurrent transition')"),
    second.query("select public.transition_personalised_goal_status('e5000000-0000-4000-8000-000000000301','achieved','Concurrent transition')"),
  ]);
  const eventCount = Number((await setup.query("select count(*) from public.personalised_goal_status_events where goal_id='e5000000-0000-4000-8000-000000000301'")).rows[0].count);
  check("concurrent goal transitions append one lifecycle event", fulfilled(goals) === 1 && rejected(goals) === 1 && eventCount === 1);

  await setActor(first, "e5000000-0000-4000-8000-000000000003");
  await setActor(second, "e5000000-0000-4000-8000-000000000003");
  const provisions = await Promise.allSettled([
    first.query("select public.provision_expert_reviewer_workspace('e5000000-0000-4000-8000-000000000004') as workspace_id"),
    second.query("select public.provision_expert_reviewer_workspace('e5000000-0000-4000-8000-000000000004') as workspace_id"),
  ]);
  const provisionedIds = provisions.filter((item) => item.status === "fulfilled").map((item) => item.value.rows[0].workspace_id);
  const provisionCounts = (await setup.query(`
    select
      (select count(*) from public.expert_reviewer_workspaces where reviewer_id='e5000000-0000-4000-8000-000000000004' and status='active') as workspaces,
      (select count(*) from public.practices where created_by='e5000000-0000-4000-8000-000000000004') as practices,
      (select count(*) from public.patients where created_by='e5000000-0000-4000-8000-000000000004' and given_name='Anika - practice copy') as patients,
      (select count(*) from public.expert_reviewer_reference_patients where reviewer_id='e5000000-0000-4000-8000-000000000004') as references
  `)).rows[0];
  check("concurrent reviewer provisioning reconciles one active workspace", fulfilled(provisions) === 2
    && new Set(provisionedIds).size === 1
    && Number(provisionCounts.workspaces) === 1
    && Number(provisionCounts.practices) === 1
    && Number(provisionCounts.patients) === 1
    && Number(provisionCounts.references) === 1);
  result.passed = result.assertions.every((item) => item.ok);
  if (!result.passed) throw new Error("MON-004 concurrency verification failed");
} finally {
  await Promise.all([setup, first, second].filter(Boolean).map((client) => client.end().catch(() => undefined)));
  await Promise.race([pg.stop().catch(() => undefined), delay(15_000)]);
  await rm(data, { recursive: true, force: true }).catch(() => undefined);
  const output = join(root, "output/mon004");
  await mkdir(output, { recursive: true });
  await writeFile(join(output, "concurrency.json"), JSON.stringify(result, null, 2) + "\n");
}
console.log(JSON.stringify(result, null, 2));
process.exit(result.passed ? 0 : 1);

async function setActor(client, id) {
  await client.query("reset role");
  await client.query("select set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claims',$2,false)", [id, JSON.stringify({ sub: id, role: "authenticated" })]);
  await client.query("set role authenticated");
}
function fulfilled(values) { return values.filter((item) => item.status === "fulfilled").length; }
function rejected(values) { return values.filter((item) => item.status === "rejected").length; }
function check(name, ok) { result.assertions.push({ name, ok }); }
