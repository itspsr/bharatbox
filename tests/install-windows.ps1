# Disposable, mocked Docker Desktop command boundary. No host data/daemon used.
$ErrorActionPreference='Stop'
$repo=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$root=Join-Path ([IO.Path]::GetTempPath()) ('bharatbox-win-'+[Guid]::NewGuid())
$checkout=Join-Path $root 'checkout'
$db=Join-Path $root 'database';$data=Join-Path $root 'files'
$null=New-Item -ItemType Directory -Path $checkout,$db,$data
Copy-Item (Join-Path $repo 'install.ps1') $checkout
$installer=Join-Path $checkout 'install.ps1'
$envFile=Join-Path $checkout '.env'
$global:BharatBoxInstallerFixture=@{missing=$true;running=$false;volumeExists=$false;calls=[Collections.Generic.List[string]]::new()}
function Get-Command { param([string]$Name,[string]$ErrorAction)
    if ($Name -eq 'docker' -and -not $global:BharatBoxInstallerFixture.missing) {'docker'}
}
function docker {
    $line=$args -join ' ';$global:BharatBoxInstallerFixture.calls.Add($line)
    $global:LASTEXITCODE=0
    if ($line -match 'ps -q web' -and $global:BharatBoxInstallerFixture.running) {'fixture-web'}
    if ($line -match 'config --format json') {'{"name":"fixture"}'}
    if ($line -match 'volume ls' -and $global:BharatBoxInstallerFixture.volumeExists) {'fixture_db-credentials'}
    if ($line -match '\bup\b') { $global:BharatBoxInstallerFixture.running=$true }
    if ($line -match '\bstop\b') { $global:BharatBoxInstallerFixture.running=$false }
}
function Invoke-WebRequest { param([string]$Uri,[switch]$UseBasicParsing)
    if($Uri -ne 'http://localhost:8080/api/health'){throw 'Unexpected health URL'}
}
function Assert-Fails([scriptblock]$Action,[string]$Message){
    $failed=$false
    try { & $Action | Out-Null } catch { if($_.Exception.Message -notlike "*$Message*"){throw};$failed=$true }
    if(-not $failed){throw "Expected failure: $Message"}
}
try {
    $result=& $installer -DryRun -DbPath $db -DataPath $data
    if(-not ($result -match 'Separate storage directories validated') -or (Test-Path $envFile) -or $global:BharatBoxInstallerFixture.calls.Count){throw 'Dry run changed state'}
    Assert-Fails { & $installer -DryRun -DbPath $db } 'Choose both'
    Assert-Fails { & $installer -DryRun -DbPath $db -DataPath $db } 'distinct'
    Assert-Fails { & $installer -Yes } 'Install Docker Desktop'
    $global:BharatBoxInstallerFixture.missing=$false
    $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,8080)
    try {$listener.Start();Assert-Fails { & $installer -Yes } 'Port 8080 is in use'} finally {$listener.Stop()}
    $global:BharatBoxInstallerFixture.volumeExists=$true
    Assert-Fails { & $installer -Yes -DbPath $db -DataPath $data } 'fresh project'
    $global:BharatBoxInstallerFixture.volumeExists=$false
    & $installer -Yes -DbPath $db -DataPath $data
    if(-not (Test-Path $envFile) -or -not $global:BharatBoxInstallerFixture.running){throw 'Install failed'}
    $before=(Get-FileHash -LiteralPath $envFile).Hash
    & $installer -Yes
    if((Get-FileHash -LiteralPath $envFile).Hash -ne $before){throw 'Re-run modified configuration'}
    & $installer -Uninstall
    if($global:BharatBoxInstallerFixture.running -or -not (Test-Path $envFile) -or ($global:BharatBoxInstallerFixture.calls -match 'down|--volumes|volume rm')){throw 'Uninstall lost state'}
    if(-not ($global:BharatBoxInstallerFixture.calls -match 'compose.storage.windows.yaml.*up')){throw 'Missing bind overlay'}
    Write-Output 'PASS Windows PowerShell dry-run, storage validation, missing Docker, port conflict, guarded fresh install, re-run and stop (mocked Docker)'
} finally {
    Remove-Variable -Name BharatBoxInstallerFixture -Scope Global -ErrorAction SilentlyContinue
    Set-Location $repo
    Remove-Item -LiteralPath $root -Recurse -Force
}
