param(
  [Parameter(Mandatory = $true)]
  [string]$BaseUrl,

  [Parameter(Mandatory = $true)]
  [string]$Password
)

$ErrorActionPreference = "Stop"
$origin = $BaseUrl.TrimEnd("/")

$session = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
$gate = Invoke-WebRequest -Uri "$origin/" -Headers @{ Accept = "text/html" } -WebSession $session -SkipHttpErrorCheck
if ($gate.StatusCode -ne 200 -or $gate.Content -notmatch "Private demonstrator") {
  throw "Private demonstration gate was not returned."
}
$csrfMatch = [regex]::Match($gate.Content, 'name="csrf" value="(\d{10}\.[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{43})"')
if (-not $csrfMatch.Success) { throw "Gate request token was not returned." }
$csrf = $csrfMatch.Groups[1].Value

$invalid = Invoke-WebRequest -Uri "$origin/__demo/login" -Method Post -Headers @{ Origin = $origin } -Body @{ password = "invalid"; next = "/"; csrf = $csrf } -WebSession $session -SkipHttpErrorCheck
if ($invalid.StatusCode -ne 401) {
  throw "Invalid gate credentials were not rejected."
}
$csrfMatch = [regex]::Match($invalid.Content, 'name="csrf" value="(\d{10}\.[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{43})"')
if (-not $csrfMatch.Success) { throw "Replacement gate request token was not returned." }
$csrf = $csrfMatch.Groups[1].Value

$login = Invoke-WebRequest -Uri "$origin/__demo/login" -Method Post -Headers @{ Origin = $origin } -Body @{ password = $Password; next = "/"; csrf = $csrf } -WebSession $session -MaximumRedirection 5 -SkipHttpErrorCheck
if ($login.StatusCode -ne 200 -or $login.Content -notmatch '<div id="root"></div>' -or $login.Content -notmatch '<title>Monitor</title>') {
  throw "Valid gate credentials did not create a session."
}

$health = Invoke-WebRequest -Uri "$origin/api/health" -WebSession $session -SkipHttpErrorCheck
if ($health.StatusCode -ne 200 -or $health.Content -notmatch '"dataMode":"synthetic-only"') {
  throw "Authenticated health check failed."
}

$requiredHeaders = @("Cache-Control", "Content-Security-Policy", "Strict-Transport-Security", "X-Content-Type-Options", "X-Frame-Options", "X-Robots-Tag")
$missingHeaders = @($requiredHeaders | Where-Object { -not $health.Headers.ContainsKey($_) })
if ($missingHeaders.Count -gt 0) {
  throw "Missing security headers: $($missingHeaders -join ', ')"
}

[pscustomobject]@{
  gateStatus = $gate.StatusCode
  invalidPasswordStatus = $invalid.StatusCode
  loginStatus = $login.StatusCode
  healthStatus = $health.StatusCode
  dataMode = "synthetic-only"
  securityHeaders = "pass"
} | ConvertTo-Json
