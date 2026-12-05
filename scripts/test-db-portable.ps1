[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)] [string] $PostgresBin,
  [string] $HostName = "127.0.0.1",
  [int] $Port = 5432,
  [string] $UserName = "postgres",
  [string] $DatabaseName = "monitor_phase75d_test",
  [string] $ResultPath = "output/phase75d/database-tests.json"
)

$ErrorActionPreference = "Stop"
$repository = Split-Path -Parent $PSScriptRoot
$psql = Join-Path $PostgresBin "psql.exe"
$createdb = Join-Path $PostgresBin "createdb.exe"

foreach ($command in @($psql, $createdb)) {
  if (-not (Test-Path -LiteralPath $command)) { throw "Required PostgreSQL command not found: $command" }
}

$existing = & $psql -X -At -h $HostName -p $Port -U $UserName -d postgres -c "select 1 from pg_database where datname='$DatabaseName'"
if ($existing -eq "1") { throw "Test database already exists: $DatabaseName. Use a new isolated database name." }

$rolesSql = @"
do `$`$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end
`$`$;
"@
& $psql -X -v ON_ERROR_STOP=1 -h $HostName -p $Port -U $UserName -d postgres -c $rolesSql | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Unable to establish isolated Supabase-compatible test roles." }

& $createdb -h $HostName -p $Port -U $UserName $DatabaseName
if ($LASTEXITCODE -ne 0) { throw "Unable to create isolated test database." }

$stub = Join-Path $repository "scripts/test-support/supabase-postgres-stubs.sql"
& $psql -X -v ON_ERROR_STOP=1 -h $HostName -p $Port -U $UserName -d $DatabaseName -f $stub | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Unable to apply Supabase-compatible test scaffolding." }

$migrationFiles = Get-ChildItem (Join-Path $repository "supabase/migrations/*.sql") | Sort-Object Name
foreach ($file in $migrationFiles) {
  & $psql -X -v ON_ERROR_STOP=1 -h $HostName -p $Port -U $UserName -d $DatabaseName -f $file.FullName | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Migration failed: $($file.Name)" }
}

& $psql -X -v ON_ERROR_STOP=1 -h $HostName -p $Port -U $UserName -d $DatabaseName -c "create extension if not exists pgtap with schema extensions" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "pgTAP is not installed in this PostgreSQL distribution." }

$priorOptions = $env:PGOPTIONS
$env:PGOPTIONS = "-c search_path=public,extensions"
$results = @()
try {
  $testFiles = Get-ChildItem (Join-Path $repository "supabase/tests/*.sql") | Sort-Object Name
  foreach ($file in $testFiles) {
    $output = & $psql -X -v ON_ERROR_STOP=1 -h $HostName -p $Port -U $UserName -d $DatabaseName -f $file.FullName 2>&1
    $text = $output -join "`n"
    $planMatch = Select-String -InputObject (Get-Content $file.FullName -Raw) -Pattern 'select plan\((\d+)\)'
    $assertions = if ($planMatch) { [int] $planMatch.Matches[0].Groups[1].Value } else { 0 }
    $passed = $LASTEXITCODE -eq 0 -and $text -notmatch '(?m)^not ok'
    $results += [pscustomobject]@{ file = $file.Name; assertions = $assertions; passed = $passed }
    if (-not $passed) { throw "Database test failed: $($file.Name)`n$text" }
  }
} finally {
  $env:PGOPTIONS = $priorOptions
}

$record = [ordered]@{
  schema = "threadline.monitor.database-verification.v1"
  generatedAt = (Get-Date).ToUniversalTime().ToString("o")
  database = $DatabaseName
  postgresVersion = (& $psql -X -At -h $HostName -p $Port -U $UserName -d $DatabaseName -c "show server_version")
  migrationCount = $migrationFiles.Count
  testFileCount = $results.Count
  assertionCount = ($results | Measure-Object -Property assertions -Sum).Sum
  passed = ($results | Where-Object { -not $_.passed }).Count -eq 0
  suites = $results
  limitations = @("Isolated PostgreSQL with Supabase-compatible auth stubs", "Not a penetration test", "Synthetic test data only")
}

$absoluteResult = Join-Path $repository $ResultPath
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $absoluteResult) | Out-Null
$record | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $absoluteResult -Encoding utf8
$record | ConvertTo-Json -Depth 6
