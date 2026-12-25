$ErrorActionPreference = "Stop"
Push-Location (Join-Path $PSScriptRoot 'source/web-prototype')
try {
  $node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
  if (-not $node) {
    $runtime = Get-AppxPackage -Name '*CodexPrimaryRuntime*' | Sort-Object Version -Descending | Select-Object -First 1
    if ($runtime) { $node = Join-Path $runtime.InstallLocation 'dependencies/node/bin/node.exe' }
  }
  if (-not $node -or !(Test-Path -LiteralPath $node)) { throw 'Node.js 24 required' }
  if (!(Test-Path node_modules/vite)) { npm.cmd ci; if ($LASTEXITCODE) {throw 'npm ci failed'} }
  & $node scripts/spa.mjs
  if ($LASTEXITCODE) {throw 'Web build failed'}
  $env:PORT='5173'
  & $node scripts/server.mjs
} finally { Pop-Location }
