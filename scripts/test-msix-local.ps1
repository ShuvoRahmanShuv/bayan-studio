<#
.SYNOPSIS
  Runs full elevated local MSIX sideload, launch, Windows App Certification Kit (WACK), and clean uninstall verification.

.DESCRIPTION
  Must be executed in an Administrator PowerShell window (because trusting a local self-signed test
  certificate in LocalMachine\TrustedPeople and running Microsoft's appcert.exe both require elevation).
  This script tests the LocalTest MSIX package cleanly and removes both the test installation and
  temporary certificate trust on completion (unless -KeepInstalled is specified).

.EXAMPLE
  # Run from an Administrator PowerShell window inside the repository root:
  .\scripts\test-msix-local.ps1
#>
[CmdletBinding()]
param(
  [switch]$SkipWack,
  [switch]$KeepInstalled,
  [switch]$KeepCertTrust
)

$ErrorActionPreference = "Stop"

$IsAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator
)
if (-not $IsAdmin) {
  throw "Administrator privileges are required to trust the local test certificate and run Windows App Certification Kit (appcert.exe). Right-click PowerShell -> 'Run as administrator' and re-run .\scripts\test-msix-local.ps1."
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Msix = Get-ChildItem (Join-Path $RepoRoot "dist-desktop") -Filter "BayanStudio-*-LocalTest.msix" |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1
if (-not $Msix) {
  throw "No LocalTest .msix found in dist-desktop\. Run .\scripts\build-msix.ps1 -Mode LocalTest first."
}

$CerPath = Join-Path $env:LOCALAPPDATA "BayanStudio-MSIX-LocalTest\BayanStudio-LocalTest.cer"
if (-not (Test-Path $CerPath)) {
  throw "LocalTest certificate not found at $CerPath. Rebuild with .\scripts\build-msix.ps1 -Mode LocalTest."
}

$WackExe = "C:\Program Files (x86)\Windows Kits\10\App Certification Kit\appcert.exe"
$WackReport = Join-Path $RepoRoot "dist-desktop\wack-localtest-report.xml"
$ImportedCert = $null

try {
  Write-Host "=== 1. Trusting local test certificate in LocalMachine\TrustedPeople ==="
  $ImportedCert = Import-Certificate -FilePath $CerPath -CertStoreLocation "Cert:\LocalMachine\TrustedPeople"
  Write-Host "[OK] Trusted thumbprint: $($ImportedCert.Thumbprint)"

  Write-Host "=== 2. Removing any prior BayanStudio.LocalTest package ==="
  Get-AppxPackage -Name "BayanStudio.LocalTest" -ErrorAction SilentlyContinue | Remove-AppxPackage

  Write-Host "=== 3. Installing MSIX via Add-AppxPackage ==="
  Add-AppxPackage -Path $Msix.FullName
  $Pkg = Get-AppxPackage -Name "BayanStudio.LocalTest"
  if (-not $Pkg) { throw "Package did not appear in Get-AppxPackage after installation." }
  Write-Host "[OK] Installed: $($Pkg.PackageFullName)"
  Write-Host "     InstallLocation: $($Pkg.InstallLocation)"

  Write-Host "=== 4. Launching installed MSIX via AUMID ==="
  $Aumid = "$($Pkg.PackageFamilyName)!BayanStudio"
  Start-Process "shell:AppsFolder\$Aumid"
  Start-Sleep -Seconds 5
  $Running = Get-Process -Name "Bayan Studio" -ErrorAction SilentlyContinue
  if (-not $Running) {
    throw "Bayan Studio process did not remain running after MSIX launch."
  }
  Write-Host "[OK] MSIX app launched cleanly (PIDs: $($Running.Id -join ', '))"
  $Running | Stop-Process -Force
  Start-Sleep -Seconds 2

  if (-not $SkipWack) {
    if (-not (Test-Path $WackExe)) {
      Write-Warning "Windows App Certification Kit (appcert.exe) not found at $WackExe. Skipping WACK."
    } else {
      Write-Host "=== 5. Running Windows App Certification Kit (WACK) ==="
      if (Test-Path $WackReport) { Remove-Item $WackReport -Force }
      & $WackExe reset
      & $WackExe test -appxpackagepath $Msix.FullName -reportoutputpath $WackReport
      $WackExit = $LASTEXITCODE
      Write-Host "[INFO] WACK exit code: $WackExit"
      Write-Host "[INFO] WACK report saved to: $WackReport"
      if (Test-Path $WackReport) {
        [xml]$Xml = Get-Content $WackReport -Raw
        $Overall = $Xml.REPORT.OVERALL_RESULT
        Write-Host "=== WACK OVERALL RESULT: $Overall ==="
        $Xml.REPORT.REQUIREMENTS.REQUIREMENT | ForEach-Object {
          Write-Host ("  [{0}] {1}" -f $_.RESULT, $_.TITLE)
        }
      }
    }
  }
} finally {
  if (-not $KeepInstalled) {
    Write-Host "=== 6. Verifying clean uninstall ==="
    Get-AppxPackage -Name "BayanStudio.LocalTest" -ErrorAction SilentlyContinue | Remove-AppxPackage -ErrorAction SilentlyContinue
    $StillThere = Get-AppxPackage -Name "BayanStudio.LocalTest" -ErrorAction SilentlyContinue
    if ($StillThere) {
      Write-Warning "Package still listed after Remove-AppxPackage!"
    } else {
      Write-Host "[OK] BayanStudio.LocalTest cleanly uninstalled."
    }
  }
  if (-not $KeepCertTrust -and $ImportedCert) {
    Write-Host "=== 7. Cleaning up temporary LocalMachine\TrustedPeople test certificate ==="
    Remove-Item "Cert:\LocalMachine\TrustedPeople\$($ImportedCert.Thumbprint)" -ErrorAction SilentlyContinue
    Write-Host "[OK] Temporary test certificate removed from LocalMachine\TrustedPeople."
  }
}
