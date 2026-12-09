param(
  [string]$PostgresBin = "C:\Program Files\PostgreSQL\18\bin"
)
$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$tempRoot = Join-Path $env:TEMP ("orderbridge-pg-test-" + [guid]::NewGuid().ToString("N"))
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = ([System.Net.IPEndPoint]$listener.LocalEndpoint).Port
$listener.Stop()
$serverStarted = $false
try {
  foreach ($binary in @("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")) {
    if (-not (Test-Path (Join-Path $PostgresBin $binary))) { throw "Missing $binary under $PostgresBin" }
  }
  & (Join-Path $PostgresBin "initdb.exe") -D $tempRoot -U postgres --auth-local=trust --auth-host=trust
  if ($LASTEXITCODE -ne 0) { throw "initdb failed with exit code $LASTEXITCODE" }
  & (Join-Path $PostgresBin "pg_ctl.exe") -D $tempRoot -o "-p $port -h 127.0.0.1" -l (Join-Path $tempRoot "server.log") start
  if ($LASTEXITCODE -ne 0) { throw "pg_ctl start failed with exit code $LASTEXITCODE" }
  $serverStarted = $true
  & (Join-Path $PostgresBin "createdb.exe") -h 127.0.0.1 -p $port -U postgres orderbridge_test
  if ($LASTEXITCODE -ne 0) { throw "createdb failed with exit code $LASTEXITCODE" }
  & (Join-Path $PostgresBin "psql.exe") -h 127.0.0.1 -p $port -U postgres -d orderbridge_test -v ON_ERROR_STOP=1 -f (Join-Path $projectRoot "domain\migrations\001_orderbridge.sql")
  if ($LASTEXITCODE -ne 0) { throw "OrderBridge migration failed with exit code $LASTEXITCODE" }
  $env:DATABASE_URL = "postgres://postgres@127.0.0.1:$port/orderbridge_test"
  Push-Location $projectRoot
  try {
    npm test
    if ($LASTEXITCODE -ne 0) { throw "OrderBridge tests failed with exit code $LASTEXITCODE" }
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "OrderBridge typecheck failed with exit code $LASTEXITCODE" }
  } finally {
    Pop-Location
    Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  }
  Write-Output "PASS: fresh PostgreSQL migration plus workflow persistence and at-least-once consumer tests."
} finally {
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  if ($serverStarted) {
    & (Join-Path $PostgresBin "pg_ctl.exe") -D $tempRoot -m fast stop
    if ($LASTEXITCODE -ne 0) { throw "pg_ctl stop failed; leaving cluster at $tempRoot" }
  }
  if (Test-Path -LiteralPath $tempRoot) {
    $resolvedTarget = (Resolve-Path -LiteralPath $tempRoot).Path
    $resolvedTemp = (Resolve-Path -LiteralPath $env:TEMP).Path
    if ($resolvedTarget.StartsWith($resolvedTemp, [System.StringComparison]::OrdinalIgnoreCase) -and (Split-Path $resolvedTarget -Leaf).StartsWith("orderbridge-pg-test-")) {
      Remove-Item -LiteralPath $resolvedTarget -Recurse -Force
    } else { throw "Refusing to remove unexpected path: $resolvedTarget" }
  }
}
