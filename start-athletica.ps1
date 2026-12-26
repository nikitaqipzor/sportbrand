param([switch]$Awake)
$ErrorActionPreference = "Stop"
$holding = $false
Push-Location (Join-Path $PSScriptRoot 'source/web-prototype')
try {
  if ($Awake) {
    if (-not (Get-Process -Name ChatGPT -ErrorAction SilentlyContinue)) {
      $desktop = Get-StartApps | Where-Object { $_.Name -eq 'ChatGPT' } | Select-Object -First 1
      if ($desktop) {
        Start-Process -FilePath explorer.exe -ArgumentList ("shell:AppsFolder\" + $desktop.AppID) -WindowStyle Hidden
        Start-Sleep -Seconds 4
      }
      if (-not (Get-Process -Name ChatGPT -ErrorAction SilentlyContinue)) {
        Write-Warning 'ChatGPT Desktop is not running. Night session is not ready.'
      }
    }
    if (-not ('Athletica.SleepGuard' -as [type])) {
      Add-Type -Namespace Athletica -Name SleepGuard -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("kernel32.dll")]
public static extern uint SetThreadExecutionState(uint flags);
'@
    }
    # Request system availability for this launcher only. The display may sleep.
    $holding = [Athletica.SleepGuard]::SetThreadExecutionState(2147483649) -ne 0
    if (-not $holding) { throw 'Windows rejected the temporary awake request.' }
    Write-Host 'Windows idle sleep suspended while this launcher is running.'
  }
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
} finally {
  if ($holding) { [void][Athletica.SleepGuard]::SetThreadExecutionState(2147483648) }
  Pop-Location
}
