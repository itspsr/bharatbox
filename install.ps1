param([switch]$DryRun,[switch]$Uninstall,[switch]$Yes)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if ($DryRun) { Write-Output 'Dry run: localhost:8080; no configuration or data changed.'; exit 0 }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Install Docker Desktop first.' }
docker compose version *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker Compose v2 is required.' }
$argsCompose=@('compose','-f','compose.yaml','-f','deploy/compose.polish.yaml')
if ($Uninstall) { docker @argsCompose stop; if ($LASTEXITCODE -ne 0) { exit 1 }; Write-Output 'Stopped. Data is preserved.'; exit 0 }
if (-not $Yes -and (Read-Host 'Start local BharatBox? [y/N]') -notin @('y','Y','yes')) { exit 0 }
# Docker initializes protected local credential volumes. Never display values in PowerShell.
docker @argsCompose config -q
if ($LASTEXITCODE -ne 0) { exit 1 }
docker @argsCompose up --build --wait
if ($LASTEXITCODE -ne 0) { exit 1 }
Invoke-WebRequest -Uri 'http://localhost:8080/api/health' -UseBasicParsing | Out-Null
Write-Output 'Your server is ready locally: http://localhost:8080'
