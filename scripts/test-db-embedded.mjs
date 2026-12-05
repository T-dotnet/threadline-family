import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const data = await mkdtemp(join(tmpdir(), "threadline-monitor-pg-"));
const port = 56000 + Math.floor(Math.random() * 5000);
const pg = new EmbeddedPostgres({ databaseDir: data, user: "postgres", password: randomBytes(24).toString("base64url"), port, persistent: false, autoRehydrateSymlinks: true, onLog() {}, onError(message) { if (!String(message).includes("database system is ready")) process.stderr.write(String(message) + "\n"); } });
const result = { schema: "threadline.monitor.goal-d3b.database-verification.v1", generatedAt: new Date().toISOString(), engine: "PostgreSQL 17.12 embedded native", migrationCount: 0, assertions: [], pgTap: { sourceVersion: "1.3.3", sourceSha256: "7be61f3cacc0e85547eae17a4829438029d149e05a1b2cacb7f2727c46326bd6", suiteCount: 0, assertionCount: 0, suites: [] }, passed: false };
let client;
try {
  await pg.initialise(); await pg.start(); client = pg.getPgClient(); await client.connect();
  await client.query("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
  await client.query(await readFile(join(root, "scripts/test-support/supabase-postgres-stubs.sql"), "utf8"));
  const migrations = (await readdir(join(root, "supabase/migrations"))).filter((name) => name.endsWith(".sql")).sort();
  for (const name of migrations) { try { await client.query(await readFile(join(root, "supabase/migrations", name), "utf8")); result.migrationCount += 1; } catch (error) { throw new Error(`Migration failed: ${name}: ${error.message}`, { cause: error }); } }
  await client.query("begin");
  await client.query("alter table auth.users disable trigger all; insert into auth.users(id,email,raw_user_meta_data) values('d3b00000-0000-4000-8000-000000000001','d3b-admin@example.invalid','{\"display_name\":\"D3B synthetic admin\"}'::jsonb); alter table auth.users enable trigger all; insert into public.profiles(id,display_name,role,status) values('d3b00000-0000-4000-8000-000000000001','D3B synthetic admin','admin','active')");
  await client.query(await readFile(join(root, "supabase/migrations/20261128000200_goal_d3b_provisional_permissions.sql"), "utf8"));
  const permissionCheck = await client.query("select count(*)=5 and bool_and(responses and not item_wording and not scores and not score_detail and not original_reports) as ok from public.integration_export_permissions where source_system='snap5' and instrument_key='snap5-provisional' and rights_status='approved_synthetic' and active");
  result.assertions.push({ name: "D3B provisional exports are response-only", ok: permissionCheck.rows[0]?.ok === true });
  if (permissionCheck.rows[0]?.ok !== true) throw new Error("Database assertion failed: D3B provisional exports are response-only");
  await client.query("rollback");
  const checks = [
    ["d2.1 migration present", "select to_regclass('public.clinical_reference_methodologies') is not null as ok"],
    ["D3 request RLS enabled", "select relrowsecurity as ok from pg_class where oid='public.thread_connection_requests'::regclass"],
    ["D3 grant history immutable", "select exists(select 1 from pg_trigger where tgrelid='public.connection_grants'::regclass and not tgisinternal) as ok"],
    ["D3A preview function present", "select to_regprocedure('public.preview_thread_connection_request(text,text)') is not null as ok"],
    ["D3A control function service only", "select has_function_privilege('service_role','public.commit_thread_control_event(uuid)','execute') and not has_function_privilege('authenticated','public.commit_thread_control_event(uuid)','execute') as ok"],
    ["D3B sync worker can read connection cursors", "select has_table_privilege('service_role','public.product_connections','select') and not has_table_privilege('anon','public.product_connections','select') as ok"],
    ["D3B item commit disambiguates source identity and clinical status", "select position('v_source_subject_ref' in pg_get_functiondef('public.commit_thread_item(uuid,jsonb,jsonb,jsonb)'::regprocedure))>0 and position('v_clinical_status' in pg_get_functiondef('public.commit_thread_item(uuid,jsonb,jsonb,jsonb)'::regprocedure))>0 and position('l.source_subject_ref<>source_subject_ref' in pg_get_functiondef('public.commit_thread_item(uuid,jsonb,jsonb,jsonb)'::regprocedure))=0 and position(' clinical_status:=case' in pg_get_functiondef('public.commit_thread_item(uuid,jsonb,jsonb,jsonb)'::regprocedure))=0 as ok"],
    ["D3B duplicate commits advance the connection cursor", "select regexp_count(pg_get_functiondef('public.commit_thread_item(uuid,jsonb,jsonb,jsonb)'::regprocedure),'feed_cursor=greatest\\(feed_cursor,inbox.seq\\)')=2 as ok"],
    ["D3B nonce acceptance denies unknown governed credentials", "select public.record_thread_partner_nonce('d3b00000-0000-4000-8000-000000000099',repeat('0',64),clock_timestamp(),clock_timestamp()+interval '5 minutes')=false as ok"],
    ["partner nonces deny authenticated table access", "select not has_table_privilege('authenticated','public.partner_request_nonces','select') as ok"],
    ["received documents use RLS", "select relrowsecurity as ok from pg_class where oid='public.received_documents'::regclass"],
    ["D3B authority suspension is committed explicitly", "select position('connection.suspended' in pg_get_functiondef('public.commit_thread_control_event(uuid)'::regprocedure))>0 as ok"],
    ["D3B source disconnection uses the deployed column", "select position('disconnect_reason=' in pg_get_functiondef('public.commit_thread_control_event(uuid)'::regprocedure))>0 and position('disconnected_reason=' in pg_get_functiondef('public.commit_thread_control_event(uuid)'::regprocedure))=0 as ok"],
    ["D3B source disconnection preserves a link revocation actor", "select position('revoked_by=connection.established_by' in pg_get_functiondef('public.commit_thread_control_event(uuid)'::regprocedure))>0 and position('revocation_reason=' in pg_get_functiondef('public.commit_thread_control_event(uuid)'::regprocedure))>0 as ok"],
  ];
  for (const [name, sql] of checks) { const query = await client.query(sql); const ok = query.rows[0]?.ok === true; result.assertions.push({ name, ok }); if (!ok) throw new Error(`Database assertion failed: ${name}`); }
  const pgTapPath = process.env.PGTAP_SQL_PATH;
  if (!pgTapPath) throw new Error("PGTAP_SQL_PATH is required for the official pgTAP 1.3.3 source SQL");
  const pgTapSource = await readFile(pgTapPath, "utf8");
  const sourceHash = (await import("node:crypto")).createHash("sha256").update(pgTapSource).digest("hex");
  if (sourceHash !== result.pgTap.sourceSha256) throw new Error("Official pgTAP source checksum mismatch");
  await client.query("set search_path=extensions,public;\n" + pgTapSource.replaceAll("__OS__", "MSWin32").replaceAll("__VERSION__", "170012"));
  for (const name of (await readdir(join(root, "supabase/tests"))).filter((name) => name.endsWith(".sql")).sort()) {
    const sql = await readFile(join(root, "supabase/tests", name), "utf8"); const assertions = Number(/select\s+plan\((\d+)\)/i.exec(sql)?.[1] ?? 0);
    const response = await client.query("set search_path=public,extensions;\n" + sql); const batches = Array.isArray(response) ? response : [response];
    const lines = batches.flatMap((batch) => batch.rows ?? []).flatMap((row) => Object.values(row)).filter((value) => typeof value === "string"); const failures = lines.filter((value) => /^not ok\b/m.test(value));
    result.pgTap.suites.push({ file: name, assertions, passed: failures.length === 0, failures }); result.pgTap.suiteCount += 1; result.pgTap.assertionCount += assertions;
    if (failures.length) throw new Error(`pgTAP suite failed: ${name}`);
  }
  result.passed = true;
} finally {
  if (client) await client.end().catch(() => undefined);
  await Promise.race([pg.stop().catch(() => undefined), delay(15_000)]); await rm(data, { recursive: true, force: true }).catch(() => undefined);
  const output = join(root, "output/goal-d3b"); await mkdir(output, { recursive: true }); await writeFile(join(output, "monitor-postgres.json"), JSON.stringify(result, null, 2) + "\n");
}
console.log(JSON.stringify(result, null, 2));
process.exit(0);
