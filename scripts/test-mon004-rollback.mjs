import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const data = await mkdtemp(join(tmpdir(), "threadline-mon004-rollback-"));
const pg = new EmbeddedPostgres({ databaseDir: data, user: "postgres", password: randomBytes(24).toString("base64url"), port: 58000 + Math.floor(Math.random() * 1000), persistent: false, autoRehydrateSymlinks: true, onLog() {}, onError() {} });
const result = { schema: "threadline.monitor.mon004.forward-containment.v2", generatedAt: new Date().toISOString(), environment: "disposable embedded PostgreSQL", destructiveRollbackExecuted: false, passed: false, assertions: [] };
let client;
try {
  await pg.initialise(); await pg.start(); client = pg.getPgClient(); await client.connect();
  await client.query("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
  await client.query(await readFile(join(root, "scripts/test-support/supabase-postgres-stubs.sql"), "utf8"));
  const migrations = (await readdir(join(root, "supabase/migrations"))).filter((name) => name.endsWith(".sql")).sort();
  for (const name of migrations) await client.query(await readFile(join(root, "supabase/migrations", name), "utf8"));
  await client.query(`
    set session_replication_role=replica;
    insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values
      ('e7000000-0000-4000-8000-000000000001','mon004-containment@example.test','{}',now());
    insert into public.profiles(id,display_name,role,status) values
      ('e7000000-0000-4000-8000-000000000001','Containment clinician','clinician','approved');
    insert into public.patients(id,given_name,birth_year,tracking_mode,created_by,is_synthetic) values
      ('e7000000-0000-4000-8000-000000000101','Containment child',2017,'clinician_connected','e7000000-0000-4000-8000-000000000001',true);
    insert into public.personalised_goals(id,patient_id,title,owner_type,measurement_type,status,created_by,source_kind,source_record_key) values
      ('e7000000-0000-4000-8000-000000000201','e7000000-0000-4000-8000-000000000101','Retained goal','clinician_agreed','numeric','active','e7000000-0000-4000-8000-000000000001','test','mon004:containment-goal');
    insert into public.goal_progress(id,goal_id,patient_id,observed_on,value,contributor_id,source_kind,source_record_key) values
      ('e7000000-0000-4000-8000-000000000202','e7000000-0000-4000-8000-000000000201','e7000000-0000-4000-8000-000000000101','2026-11-30','{"kind":"numeric","value":1}','e7000000-0000-4000-8000-000000000001','test','mon004:containment-progress');
    insert into public.personalised_goal_status_events(id,goal_id,patient_id,sequence,from_status,to_status,reason,actor_id) values
      ('e7000000-0000-4000-8000-000000000203','e7000000-0000-4000-8000-000000000201','e7000000-0000-4000-8000-000000000101',1,'active','paused','Containment rehearsal','e7000000-0000-4000-8000-000000000001');
    insert into public.audit_events(actor_id,patient_id,action,detail) values
      ('e7000000-0000-4000-8000-000000000001','e7000000-0000-4000-8000-000000000101','personalised_goal_status_changed','{"rehearsal":true}');
    set session_replication_role=origin;
  `);
  const before = await client.query(`select
    (select count(*) from public.personalised_goals where id='e7000000-0000-4000-8000-000000000201') goals,
    (select count(*) from public.goal_progress where goal_id='e7000000-0000-4000-8000-000000000201') progress,
    (select count(*) from public.personalised_goal_status_events where goal_id='e7000000-0000-4000-8000-000000000201') events,
    (select count(*) from public.audit_events where patient_id='e7000000-0000-4000-8000-000000000101' and action='personalised_goal_status_changed') audits`);
  result.assertions.push({ name: "representative goal, progress, lifecycle and audit history exists before containment", ok: Object.values(before.rows[0]).every((value) => Number(value) === 1) });
  await client.query(`
    revoke execute on function public.confirm_measurement_plan(uuid,text,jsonb,date,text) from authenticated;
    revoke execute on function public.mark_care_communication_read(uuid) from authenticated;
    revoke execute on function public.transition_personalised_goal_status(uuid,text,text) from authenticated;
    revoke execute on function public.provision_expert_reviewer_workspace(uuid) from authenticated;
  `);
  const privileges = await client.query(`select
    has_function_privilege('authenticated','public.confirm_measurement_plan(uuid,text,jsonb,date,text)','execute') plan_execute,
    has_function_privilege('authenticated','public.mark_care_communication_read(uuid)','execute') message_execute,
    has_function_privilege('authenticated','public.transition_personalised_goal_status(uuid,text,text)','execute') goal_execute,
    has_function_privilege('authenticated','public.provision_expert_reviewer_workspace(uuid)','execute') reviewer_execute`);
  result.assertions.push({ name: "forward containment removes authenticated access to MON-004 mutation entry points", ok: Object.values(privileges.rows[0]).every((value) => value === false) });
  const after = await client.query(`select
    to_regclass('public.personalised_goals') is not null goals_table,
    to_regclass('public.goal_progress') is not null progress_table,
    to_regclass('public.personalised_goal_status_events') is not null events_table,
    to_regclass('public.care_message_read_receipts') is not null receipts_table,
    (select count(*) from public.personalised_goals where id='e7000000-0000-4000-8000-000000000201') goals,
    (select count(*) from public.goal_progress where goal_id='e7000000-0000-4000-8000-000000000201') progress,
    (select count(*) from public.personalised_goal_status_events where goal_id='e7000000-0000-4000-8000-000000000201') events,
    (select count(*) from public.audit_events where patient_id='e7000000-0000-4000-8000-000000000101' and action='personalised_goal_status_changed') audits`);
  result.assertions.push({ name: "forward containment preserves MON-004 tables", ok: ["goals_table","progress_table","events_table","receipts_table"].every((key) => after.rows[0][key] === true) });
  result.assertions.push({ name: "forward containment preserves goal, progress, lifecycle and audit history", ok: ["goals","progress","events","audits"].every((key) => Number(after.rows[0][key]) === 1) });
  result.passed = result.assertions.every((item) => item.ok);
  if (!result.passed) throw new Error("MON-004 rollback rehearsal failed");
} finally {
  if (client) await client.end().catch(() => undefined);
  await Promise.race([pg.stop().catch(() => undefined), delay(15_000)]); await rm(data, { recursive: true, force: true }).catch(() => undefined);
  const output = join(root, "output/mon004"); await mkdir(output, { recursive: true }); await writeFile(join(output, "rollback.json"), JSON.stringify(result, null, 2) + "\n");
}
console.log(JSON.stringify(result, null, 2));
process.exit(0);
