# Run the web flow against the local preview only. Profiles belong to Maestro.
$ErrorActionPreference = 'Stop'
$tools = Join-Path $env:LOCALAPPDATA 'AthleticaQA'
$cli = Join-Path $tools 'maestro/bin/maestro.bat'
$jdk = Get-ChildItem $tools -Directory -Filter 'jdk-21*' -ErrorAction SilentlyContinue | Select-Object -First 1
if (!(Test-Path -LiteralPath $cli)) { $cli = (Get-Command maestro -ErrorAction Stop).Source }
$keys = 'JAVA_HOME','PATH','MAESTRO_CLI_NO_ANALYTICS','MAESTRO_CLI_NO_UPDATE_CHECK','SE_OFFLINE','SE_AVOID_STATS','MAESTRO_OPTS'
$original = @{}
foreach ($key in $keys) { $original[$key] = [Environment]::GetEnvironmentVariable($key) }
Push-Location (Join-Path $PSScriptRoot '..')
try {
    if ($jdk) {
        $env:JAVA_HOME = $jdk.FullName
        $env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
    }
    $shortTemp = (New-Object -ComObject Scripting.FileSystemObject).GetFolder($env:TEMP).ShortPath
    $env:MAESTRO_OPTS = "$env:MAESTRO_OPTS `"-Djdk.net.unixdomain.tmpdir=$shortTemp\maestro-use-tcp-only`" `"-Djava.io.tmpdir=$shortTemp`""
    if (Test-Path "$tools\chromedriver-win64\chromedriver.exe") {
        $env:PATH = "$tools\chromedriver-win64;$env:PATH"
        $env:SE_OFFLINE = 'true'
        $env:MAESTRO_OPTS = "$env:MAESTRO_OPTS `"-Dwebdriver.chrome.driver=$tools\chromedriver-win64\chromedriver.exe`""
    }
    $env:SE_AVOID_STATS = 'true'
    $env:MAESTRO_CLI_NO_ANALYTICS = '1'
    $env:MAESTRO_CLI_NO_UPDATE_CHECK = '1'
    $response = Invoke-WebRequest -Uri 'http://127.0.0.1:5173/' -UseBasicParsing -TimeoutSec 10 -MaximumRedirection 0
    if ($response.StatusCode -ne 200) { throw 'Athletica preview on port 5173 is unavailable' }
    $out = 'outputs/maestro/' + (Get-Date -Format 'yyyyMMdd-HHmmss')
    New-Item -ItemType Directory -Force $out | Out-Null
    & $cli --platform web test --headless --screen-size=1280x1100 --test-output-dir $out --debug-output $out --format junit --output "$out/result.xml" .maestro/motion.yaml
    if ($LASTEXITCODE) { throw "Maestro failed. See $out" }
    Write-Output "Maestro report: $out/result.xml"
} finally {
    Pop-Location
    foreach ($key in $keys) { [Environment]::SetEnvironmentVariable($key, $original[$key]) }
}
