param(
    [switch]$DryRun,[switch]$Uninstall,[switch]$Yes,
    [string]$DbPath,[string]$DataPath
)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot

function Stop-Setup([string]$Message) { throw $Message }
function Read-StorageConfig {
    $result = @{}
    if (Test-Path -LiteralPath '.env') {
        $file = Get-Item -LiteralPath '.env' -Force
        if ($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            Stop-Setup 'Choose a regular local .env file.'
        }
        foreach ($line in [IO.File]::ReadLines($file.FullName)) {
            if ($line -match '^(BB_DB_PATH|BB_DATA_PATH)=(.*)$') {
                if ($result.ContainsKey($Matches[1])) { Stop-Setup 'Duplicate storage configuration.' }
                $result[$Matches[1]]=$Matches[2].Trim().Trim("'").Trim('"')
            }
        }
    }
    return $result
}
function Storage-Directory([string]$Path) {
    if ([string]::IsNullOrWhiteSpace($Path) -or -not [IO.Path]::IsPathFullyQualified($Path) -or $Path -match '[\r\n\x00$#''"]') {
        Stop-Setup 'Choose a simple absolute directory path.'
    }
    $item=Get-Item -LiteralPath $Path -Force
    if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { Stop-Setup 'Choose an existing non-link directory.' }
    $full=[IO.Path]::GetFullPath($item.FullName).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    $root=[IO.Path]::GetPathRoot($item.FullName).TrimEnd([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar)
    $repo=[IO.Path]::GetFullPath($PSScriptRoot).TrimEnd([IO.Path]::DirectorySeparatorChar)
    if ($full -eq $root -or $full -eq $repo -or $full.StartsWith($repo+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) {
        Stop-Setup 'Choose an external storage directory.'
    }
    # Resolve every ancestor, so a junction within a selected path cannot silently
    # redirect the storage into a different directory.
    for ($ancestor=$item; $null -ne $ancestor; $ancestor=$ancestor.Parent) {
        if ($ancestor.Attributes -band [IO.FileAttributes]::ReparsePoint) { Stop-Setup 'Storage cannot descend through a junction or link.' }
    }
    return $full.Replace('\','/')
}
function Docker-Ok([string[]]$Command,[string]$Message) {
    & docker @Command
    if ($LASTEXITCODE -ne 0) { Stop-Setup $Message }
}

$config=Read-StorageConfig
if (-not $DbPath -and -not $DataPath -and $config.Count) {
    $DbPath=$config['BB_DB_PATH'];$DataPath=$config['BB_DATA_PATH']
}
if (-not $DryRun -and -not $Uninstall -and -not $Yes -and -not $DbPath -and -not $DataPath -and -not $config.Count) {
    if ((Read-Host 'Use separate empty SSD database and HDD data directories? [y/N]') -in @('y','Y','yes')) {
        $DbPath=Read-Host 'Absolute SSD database directory'
        $DataPath=Read-Host 'Absolute HDD data directory'
    }
}
if ([bool]$DbPath -ne [bool]$DataPath) { Stop-Setup 'Choose both storage directories.' }
$separate=[bool]$DbPath
if ($separate) {
    $DbPath=Storage-Directory $DbPath
    $DataPath=Storage-Directory $DataPath
    if ($DbPath -eq $DataPath -or $DbPath.StartsWith($DataPath+'/',[StringComparison]::OrdinalIgnoreCase) -or $DataPath.StartsWith($DbPath+'/',[StringComparison]::OrdinalIgnoreCase)) { Stop-Setup 'Choose distinct non-nested storage directories.' }
    if ($config.Count -and ($DbPath -ne $config['BB_DB_PATH'] -or $DataPath -ne $config['BB_DATA_PATH'])) { Stop-Setup 'Use the original storage configuration.' }
}
if ($DryRun) {
    Write-Output 'Dry run: localhost:8080; no configuration or data changed.'
    if ($separate) { Write-Output 'Separate storage directories validated.' }
    exit 0
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Stop-Setup 'Install Docker Desktop first.' }
docker compose version *> $null
if ($LASTEXITCODE -ne 0) { Stop-Setup 'Docker Compose v2 is required.' }
docker info *> $null
if ($LASTEXITCODE -ne 0) { Stop-Setup 'Start Docker Desktop first.' }
$argsCompose=@('compose','-f','compose.yaml','-f','deploy/compose.polish.yaml')
if ($separate) {
    $argsCompose+=@('-f','deploy/compose.storage.windows.yaml')
    $env:BB_DB_PATH=$DbPath;$env:BB_DATA_PATH=$DataPath
}
if ($Uninstall) {
    Docker-Ok ($argsCompose+@('stop')) 'Could not stop server.'
    Write-Output 'Stopped. Data is preserved.'
    exit 0
}
if (-not $Yes -and (Read-Host 'Start local BharatBox? [y/N]') -notin @('y','Y','yes')) { exit 0 }
$running=& docker compose -f compose.yaml ps -q web 2>$null
if ($LASTEXITCODE -ne 0) { Stop-Setup 'Could not inspect the Compose project.' }
if (-not $running) {
    $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,8080)
    try { $listener.Start() } catch { Stop-Setup 'Port 8080 is in use. Stop the conflicting service first.' } finally { $listener.Stop() }
}
if ($separate -and -not $config.Count) {
    if (Test-Path -LiteralPath '.env') { Stop-Setup 'Existing local configuration must be preserved. Use a fresh project for separate storage.' }
    $raw=& docker compose -f compose.yaml config --format json 2>$null
    if ($LASTEXITCODE -ne 0) { Stop-Setup 'Cannot determine the Compose project.' }
    $project=($raw | ConvertFrom-Json).name
    $raw=$null
    if (-not $project) { Stop-Setup 'Cannot determine the Compose project.' }
    $volumes=& docker volume ls --filter "label=com.docker.compose.project=$project" --format '{{.Name}}'
    if ($LASTEXITCODE -ne 0) { Stop-Setup 'Cannot inspect existing storage.' }
    if ($volumes -or (Get-ChildItem -LiteralPath $DbPath -Force | Select-Object -First 1) -or (Get-ChildItem -LiteralPath $DataPath -Force | Select-Object -First 1)) {
        Stop-Setup 'Separate storage requires a fresh project and empty directories.'
    }
    # Only paths and the local origin are written. Docker initializes credentials
    # in its protected volumes; never print or regenerate an existing secret.
    $path=Join-Path $PSScriptRoot '.env'
    $stream=[IO.File]::Open($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try {
        $writer=[IO.StreamWriter]::new($stream,[Text.UTF8Encoding]::new($false))
        try { $writer.Write("PUBLIC_ORIGIN=http://localhost:8080`nBB_DB_PATH='$DbPath'`nBB_DATA_PATH='$DataPath'`n") } finally { $writer.Dispose() }
    } finally { $stream.Dispose() }
}
& docker @argsCompose config -q
if ($LASTEXITCODE -ne 0) { Stop-Setup 'Invalid Compose configuration.' }
Docker-Ok ($argsCompose+@('up','--build','--wait')) 'Server startup failed.'
Invoke-WebRequest -Uri 'http://localhost:8080/api/health' -UseBasicParsing | Out-Null
Write-Output 'Your server is ready locally: http://localhost:8080'
Write-Output 'Open Settings > Connect Android phone to choose your private address and display the pairing QR.'
