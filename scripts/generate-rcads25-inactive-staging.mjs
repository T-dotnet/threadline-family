import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const [definitionDirectory, outputDirectory] = process.argv.slice(2);

if (!definitionDirectory || !outputDirectory) {
  throw new Error(
    "Usage: node scripts/generate-rcads25-inactive-staging.mjs <definition-directory> <output-directory>",
  );
}

const expected = [
  { file: "rcads-25-youth.json", key: "rcads-25-youth", informant: "child" },
  { file: "rcads-25-caregiver.json", key: "rcads-25-caregiver", informant: "parent" },
];

const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

const canonicalJson = (value) => JSON.stringify(value);
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

const statements = [];
const containmentStatements = [];
const manifest = {
  schema: "threadline.monitor.rcads25.inactive-staging.v1",
  generatedAt: new Date().toISOString(),
  activationPermitted: false,
  records: [],
};

for (const item of expected) {
  const sourcePath = path.join(definitionDirectory, item.file);
  const definition = JSON.parse(await readFile(sourcePath, "utf8"));
  if (definition.key !== item.key || definition.eligibleInformants?.[0] !== item.informant) {
    throw new Error(`Unexpected definition identity in ${sourcePath}`);
  }
  if (definition.scoring?.method !== "rcads25_raw_tscore") {
    throw new Error(`RCADS-25 scoring configuration is missing in ${sourcePath}`);
  }

  const json = canonicalJson(definition);
  const contentHash = sha256(json);
  manifest.records.push({
    instrumentKey: item.key,
    version: definition.version,
    contentHash,
    sourceFileSha256: sha256(await readFile(sourcePath)),
    stagedActive: false,
  });

  statements.push(`
do $$
begin
  if exists (
    select 1 from public.instrument_definitions
    where instrument_key = ${quote(item.key)} and instrument_version = ${quote(definition.version)}
  ) then
    raise exception 'RCADS-25 definition already exists: ${item.key} ${definition.version}';
  end if;

  insert into public.instrument_definitions (
    instrument_key,
    instrument_version,
    display_name,
    content_hash,
    definition,
    status,
    rights_status,
    is_active,
    family_key,
    technical_status,
    availability_scope,
    release_date,
    source_references
  ) values (
    ${quote(item.key)},
    ${quote(definition.version)},
    ${quote(definition.displayName)},
    ${quote(contentHash)},
    ${quote(json)}::jsonb,
    'interim',
    'private_demo_authorised',
    false,
    'rcads25',
    'validated',
    'unavailable',
    null,
    '[{"label":"UCLA digital administration resources","url":"https://rcads.ucla.edu/digitaladministrationresources"},{"label":"UCLA scoring resources","url":"https://rcads.ucla.edu/Scoring"},{"label":"UCLA permissions overview","url":"https://rcads.ucla.edu/permissionsoverview"}]'::jsonb
  );
end $$;`);

  containmentStatements.push(`
update public.instrument_definitions
set is_active = false,
    availability_scope = 'unavailable'
where instrument_key = ${quote(item.key)};
`);
}

statements.push(`
update public.instrument_catalogue
set technical_status = 'validated',
    lifecycle_status = 'pending_clinical_review',
    availability = 'unavailable',
    current_definition_version = null,
    updated_at = now()
where family_key = 'rcads25';

do $$
begin
  if exists (
    select 1 from public.instrument_definitions
    where family_key = 'rcads25' and is_active
  ) then
    raise exception 'Inactive RCADS-25 staging unexpectedly activated a definition';
  end if;
end $$;`);

containmentStatements.push(`
update public.instrument_catalogue
set lifecycle_status = 'pending_clinical_review',
    availability = 'unavailable',
    current_definition_version = null,
    updated_at = now()
where family_key = 'rcads25';
`);

await mkdir(outputDirectory, { recursive: true });
const stagingSql = [
  "begin;",
  "set local role postgres;",
  ...statements,
  "commit;",
  "",
].join("\n");
const containmentSql = [
  "begin;",
  "set local role postgres;",
  ...containmentStatements,
  "commit;",
  "",
].join("\n");

manifest.stagingSqlSha256 = sha256(stagingSql);
manifest.containmentSqlSha256 = sha256(containmentSql);

await writeFile(path.join(outputDirectory, "stage-inactive.sql"), stagingSql);
await writeFile(path.join(outputDirectory, "forward-containment.sql"), containmentSql);
await writeFile(
  path.join(outputDirectory, "inactive-staging-manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);

console.log(JSON.stringify(manifest, null, 2));
