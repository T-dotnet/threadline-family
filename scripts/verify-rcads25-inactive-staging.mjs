import EmbeddedPostgres from "embedded-postgres";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const [stagingPath, containmentPath, outputPath] = process.argv.slice(2);
if (!stagingPath || !containmentPath || !outputPath) {
  throw new Error(
    "Usage: node scripts/verify-rcads25-inactive-staging.mjs <staging-sql> <containment-sql> <output-json>",
  );
}

const root = fileURLToPath(new URL("../", import.meta.url));
const databaseDirectory = await mkdtemp(join(tmpdir(), "threadline-monitor-rcads25-"));
const pg = new EmbeddedPostgres({
  databaseDir: databaseDirectory,
  user: "postgres",
  password: randomBytes(24).toString("base64url"),
  port: 56000 + Math.floor(Math.random() * 5000),
  persistent: false,
  autoRehydrateSymlinks: true,
  onLog() {},
  onError(message) {
    if (!String(message).includes("database system is ready")) process.stderr.write(`${message}\n`);
  },
});

const result = {
  schema: "threadline.monitor.rcads25.inactive-staging-verification.v1",
  generatedAt: new Date().toISOString(),
  stagingSqlSha256: createHash("sha256").update(await readFile(stagingPath)).digest("hex"),
  containmentSqlSha256: createHash("sha256").update(await readFile(containmentPath)).digest("hex"),
  checks: [],
  passed: false,
};

let client;
const check = (name, value) => {
  const passed = value === true;
  result.checks.push({ name, passed });
  if (!passed) throw new Error(`Inactive staging check failed: ${name}`);
};

try {
  process.stderr.write("initialising disposable database\n");
  await pg.initialise();
  process.stderr.write("starting disposable database\n");
  await pg.start();
  client = pg.getPgClient();
  await client.connect();
  await client.query(
    "create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;",
  );
  await client.query(await readFile(join(root, "scripts/test-support/supabase-postgres-stubs.sql"), "utf8"));
  const migrations = (await readdir(join(root, "supabase/migrations")))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const name of migrations) {
    await client.query(await readFile(join(root, "supabase/migrations", name), "utf8"));
  }
  process.stderr.write("applied repository migrations\n");

  await client.query(await readFile(stagingPath, "utf8"));
  process.stderr.write("applied inactive staging\n");
  const staged = await client.query(`
    select
      count(*) = 2 as count_ok,
      bool_and(not is_active) as inactive,
      bool_and(availability_scope = 'unavailable') as unavailable,
      bool_and(technical_status = 'validated') as validated
    from public.instrument_definitions
    where family_key = 'rcads25'
      and instrument_key in ('rcads-25-youth', 'rcads-25-caregiver')
  `);
  check("two definitions staged", staged.rows[0]?.count_ok);
  check("all definitions inactive", staged.rows[0]?.inactive);
  check("all definitions unavailable", staged.rows[0]?.unavailable);
  check("all definitions technically validated", staged.rows[0]?.validated);

  const catalogue = await client.query(`
    select lifecycle_status = 'pending_clinical_review'
      and availability = 'unavailable'
      and current_definition_version is null as ok
    from public.instrument_catalogue where family_key = 'rcads25'
  `);
  check("catalogue remains unavailable", catalogue.rows[0]?.ok);

  await client.query("set role authenticated");
  const ordinaryRead = await client.query(`
    select count(*)::integer as count
    from public.instrument_definitions
    where family_key = 'rcads25'
  `);
  await client.query("reset role");
  check("ordinary authenticated user cannot read inactive definitions", ordinaryRead.rows[0]?.count === 0);

  await client.query(await readFile(containmentPath, "utf8"));
  process.stderr.write("applied forward containment\n");
  const contained = await client.query(`
    select count(*) = 2 as preserved, bool_and(not is_active) as inactive
    from public.instrument_definitions
    where family_key = 'rcads25'
      and instrument_key in ('rcads-25-youth', 'rcads-25-caregiver')
  `);
  check("forward containment preserves definitions", contained.rows[0]?.preserved);
  check("forward containment leaves definitions inactive", contained.rows[0]?.inactive);
  result.passed = true;
} finally {
  process.stderr.write("closing disposable database\n");
  if (client) await client.end().catch(() => undefined);
  await Promise.race([pg.stop().catch(() => undefined), delay(15_000)]);
  await rm(databaseDirectory, { recursive: true, force: true }).catch(() => undefined);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`);
}

console.log(JSON.stringify(result, null, 2));
process.exit(0);
