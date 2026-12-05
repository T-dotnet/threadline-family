[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)] [string] $PostgresBin,
  [Parameter(Mandatory = $true)] [string] $SourceDatabase,
  [Parameter(Mandatory = $true)] [string] $RestoreDatabase,
  [string] $HostName = "127.0.0.1",
  [int] $Port = 5432,
  [string] $UserName = "postgres",
  [string] $BackupPath = "output/goal-d/isolated-backup.dump",
  [string] $ResultPath = "output/goal-d/backup-restoration.json"
)

$ErrorActionPreference = "Stop"
$repository = Split-Path -Parent $PSScriptRoot
$pgDump = Join-Path $PostgresBin "pg_dump.exe"
$pgRestore = Join-Path $PostgresBin "pg_restore.exe"
$psql = Join-Path $PostgresBin "psql.exe"
$createdb = Join-Path $PostgresBin "createdb.exe"

foreach ($command in @($pgDump, $pgRestore, $psql, $createdb)) {
  if (-not (Test-Path -LiteralPath $command)) { throw "Required PostgreSQL command not found: $command" }
}
if ($SourceDatabase -eq $RestoreDatabase) { throw "Restore database must be isolated from the source database." }
$restoreExists = & $psql -X -At -h $HostName -p $Port -U $UserName -d postgres -c "select 1 from pg_database where datname='$RestoreDatabase'"
if ($restoreExists -eq "1") { throw "Restore database already exists: $RestoreDatabase. Use a new isolated name." }

$absoluteBackup = Join-Path $repository $BackupPath
$absoluteResult = Join-Path $repository $ResultPath
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $absoluteBackup) | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $absoluteResult) | Out-Null

& $pgDump -h $HostName -p $Port -U $UserName -d $SourceDatabase -Fc --no-owner --no-privileges -f $absoluteBackup
if ($LASTEXITCODE -ne 0) { throw "Backup creation failed." }
& $createdb -h $HostName -p $Port -U $UserName $RestoreDatabase
if ($LASTEXITCODE -ne 0) { throw "Isolated restore database creation failed." }
& $pgRestore -h $HostName -p $Port -U $UserName -d $RestoreDatabase --no-owner --no-privileges $absoluteBackup
if ($LASTEXITCODE -ne 0) { throw "Backup restoration failed." }

function Query-Scalar([string] $Database, [string] $Sql) {
  $value = & $psql -X -At -v ON_ERROR_STOP=1 -h $HostName -p $Port -U $UserName -d $Database -c $Sql
  if ($LASTEXITCODE -ne 0) { throw "Recovery assertion query failed." }
  return ($value | Select-Object -Last 1)
}

$tables = @("profiles", "patients", "audit_events", "measurement_results", "review_report_artifacts", "policy_acceptances", "support_requests", "platform_entitlements")
$counts = @()
$assertions = 0
foreach ($table in $tables) {
  $source = [long](Query-Scalar $SourceDatabase "select count(*) from public.$table")
  $restored = [long](Query-Scalar $RestoreDatabase "select count(*) from public.$table")
  if ($source -ne $restored) { throw "Row count mismatch after restoration: $table" }
  $counts += [ordered]@{ table = $table; source = $source; restored = $restored; matches = $true }
  $assertions++
}

$sourceTables = [int](Query-Scalar $SourceDatabase "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")
$restoredTables = [int](Query-Scalar $RestoreDatabase "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")
if ($sourceTables -ne $restoredTables) { throw "Schema table count differs after restoration." }; $assertions++
$sourceRls = [int](Query-Scalar $SourceDatabase "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity")
$restoredRls = [int](Query-Scalar $RestoreDatabase "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity")
if ($sourceRls -ne $restoredRls) { throw "RLS table count differs after restoration." }; $assertions++
$sourcePolicies = [int](Query-Scalar $SourceDatabase "select count(*) from pg_policies where schemaname='public'")
$restoredPolicies = [int](Query-Scalar $RestoreDatabase "select count(*) from pg_policies where schemaname='public'")
if ($sourcePolicies -ne $restoredPolicies) { throw "RLS policy count differs after restoration." }; $assertions++
$invalidForeignKeys = [int](Query-Scalar $RestoreDatabase "select count(*) from pg_constraint where contype='f' and not convalidated")
if ($invalidForeignKeys -ne 0) { throw "Restored database contains unvalidated foreign keys." }; $assertions++
$syntheticViolations = [int](Query-Scalar $RestoreDatabase "select count(*) from public.patients where not is_synthetic")
if ($syntheticViolations -ne 0) { throw "Restored database violates the synthetic-only patient constraint." }; $assertions++
$automaticDeletion = Query-Scalar $RestoreDatabase "select automatic_deletion_enabled from public.data_governance_configuration"
if ($automaticDeletion -ne "f") { throw "Automatic deletion safety control was not preserved." }; $assertions++
$paymentCollection = [int](Query-Scalar $RestoreDatabase "select count(*) from public.platform_entitlements where payment_collection_enabled")
if ($paymentCollection -ne 0) { throw "Payment collection safety control was not preserved." }; $assertions++

$hash = (Get-FileHash -LiteralPath $absoluteBackup -Algorithm SHA256).Hash.ToLowerInvariant()
$migrationCount = (Get-ChildItem (Join-Path $repository "supabase/migrations/*.sql")).Count
$record = [ordered]@{
  schema = "threadline.monitor.recovery-verification.v1"
  generatedAt = (Get-Date).ToUniversalTime().ToString("o")
  environment = "isolated_local"
  sourceDatabase = $SourceDatabase
  restoreDatabase = $RestoreDatabase
  backupSha256 = $hash
  postgresVersion = Query-Scalar $RestoreDatabase "show server_version"
  migrationCount = $migrationCount
  tableCount = $restoredTables
  rlsTableCount = $restoredRls
  policyCount = $restoredPolicies
  auditCount = [long](Query-Scalar $RestoreDatabase "select count(*) from public.audit_events")
  reportArtifactCount = [long](Query-Scalar $RestoreDatabase "select count(*) from public.review_report_artifacts")
  assertionsPassed = $assertions
  rowCounts = $counts
  limitations = @("Isolated local PostgreSQL verification", "Does not establish hosting-provider point-in-time recovery", "Does not alter or restore over the frozen demonstrator", "Synthetic data only")
  passed = $true
}
$record | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $absoluteResult -Encoding utf8
$record | ConvertTo-Json -Depth 6
