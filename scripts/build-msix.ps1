<#
.SYNOPSIS
  Builds a production-ready Microsoft Store MSIX package for Bayan Studio (x64).

.DESCRIPTION
  Produces a clean Windows 10/11 Desktop Bridge MSIX package from the Electron 35 desktop app
  using the official Windows SDK tools (makepri.exe, makeappx.exe, signtool.exe), while keeping
  the existing NSIS direct-download installer (BayanStudio-Setup.exe) completely untouched.

  Two explicit modes enforce Partner Center identity integrity:
    -Mode LocalTest : Uses clearly-labeled local testing identity (BayanStudio.LocalTest /
                      CN=BayanStudio-LocalTest-NotForStore) and signs with a local-only self-signed
                      certificate stored OUTSIDE the Git repo (%LOCALAPPDATA%\BayanStudio-MSIX-LocalTest\)
                      for sideloading, live QA, screenshot capture, and Windows App Certification Kit (WACK).
    -Mode Store     : Reads verified Partner Center identity from desktop/store/partner-center-identity.json
                      (or explicit CLI parameters), refuses placeholder values, and emits an UNSIGNED .msix
                      ready for Partner Center upload (Microsoft Store signs MSIX packages automatically).

.EXAMPLE
  # Local QA + WACK testing package (sideloadable)
  .\scripts\build-msix.ps1 -Mode LocalTest

.EXAMPLE
  # Production Microsoft Store submission package (after updating partner-center-identity.json)
  .\scripts\build-msix.ps1 -Mode Store
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("LocalTest", "Store")]
  [string]$Mode,

  [switch]$RebuildFrontend,
  [switch]$SkipUnpackedBuild,
  [switch]$SkipSign,

  [string]$IdentityName,
  [string]$Publisher,
  [string]$PublisherDisplayName,
  [string]$AppDisplayName,
  [string]$Version
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$DesktopDir = Join-Path $RepoRoot "desktop"
$StoreDir = Join-Path $DesktopDir "store"
$DistDesktopDir = Join-Path $RepoRoot "dist-desktop"
$UnpackedDir = Join-Path $DistDesktopDir "win-unpacked"
$StageDir = Join-Path $DistDesktopDir ("msix-stage-" + $Mode.ToLowerInvariant())

# 1. Locate Windows 10/11 SDK tools (makeappx.exe, makepri.exe, signtool.exe)
$KitBinRoot = "C:\Program Files (x86)\Windows Kits\10\bin"
if (-not (Test-Path $KitBinRoot)) {
  throw "Windows 10/11 SDK not found at $KitBinRoot. Install the Windows 10/11 SDK first."
}
$SdkVersions = Get-ChildItem $KitBinRoot -Directory |
  Where-Object { $_.Name -match '^\d+\.\d+\.\d+\.\d+$' } |
  Sort-Object { [version]$_.Name } -Descending

$SdkToolDir = $null
foreach ($v in $SdkVersions) {
  $cand = Join-Path $v.FullName "x64"
  if ((Test-Path (Join-Path $cand "makeappx.exe")) -and (Test-Path (Join-Path $cand "makepri.exe"))) {
    $SdkToolDir = $cand
    break
  }
}
if (-not $SdkToolDir) {
  throw "Could not find makeappx.exe and makepri.exe in any Windows SDK under $KitBinRoot."
}
$MakeAppx = Join-Path $SdkToolDir "makeappx.exe"
$MakePri = Join-Path $SdkToolDir "makepri.exe"
$SignTool = Join-Path $SdkToolDir "signtool.exe"
Write-Host "[MSIX] Using Windows SDK tools from: $SdkToolDir"

# 2. Read desktop package version and format 4-part MSIX version (Major.Minor.Build.Revision)
$DeskPkg = Get-Content (Join-Path $DesktopDir "package.json") -Raw | ConvertFrom-Json
$SemVer = $DeskPkg.version
if (-not $Version) {
  if ($SemVer -match '^\d+\.\d+\.\d+$') {
    $Version = "$SemVer.0"
  } elseif ($SemVer -match '^\d+\.\d+\.\d+\.\d+$') {
    $Version = $SemVer
  } else {
    throw "Unsupported desktop/package.json version '$SemVer'. Expected Major.Minor.Patch."
  }
}
if ($Version -notmatch '^\d+\.\d+\.\d+\.\d+$') {
  throw "MSIX version '$Version' must be a 4-part version (Major.Minor.Build.Revision)."
}

# 3. Resolve package identity (strictly separating LocalTest vs verified Partner Center Store identity)
$PartnerCfgPath = Join-Path $StoreDir "partner-center-identity.json"
$PartnerCfg = Get-Content $PartnerCfgPath -Raw | ConvertFrom-Json
$AppDescription = $PartnerCfg.appDescription
if (-not $AppDisplayName) { $AppDisplayName = $PartnerCfg.appDisplayName }

if ($Mode -eq "LocalTest") {
  if (-not $IdentityName) { $IdentityName = "BayanStudio.LocalTest" }
  if (-not $Publisher) { $Publisher = "CN=BayanStudio-LocalTest-NotForStore" }
  if (-not $PublisherDisplayName) { $PublisherDisplayName = "Bayan Studio (Local QA Test Build)" }
  Write-Host "[MSIX] Mode = LocalTest (ephemeral local test identity; NOT for Partner Center upload)"
} else {
  if (-not $IdentityName) { $IdentityName = $PartnerCfg.identityName }
  if (-not $Publisher) { $Publisher = $PartnerCfg.publisher }
  if (-not $PublisherDisplayName) { $PublisherDisplayName = $PartnerCfg.publisherDisplayName }

  $cliOverrideAll = ($PSBoundParameters.ContainsKey("IdentityName") -and $PSBoundParameters.ContainsKey("Publisher") -and $PSBoundParameters.ContainsKey("PublisherDisplayName"))
  if (-not $cliOverrideAll -and (-not $PartnerCfg.verifiedFromPartnerCenter)) {
    throw "Refusing to build Store MSIX: desktop/store/partner-center-identity.json has verifiedFromPartnerCenter=false. Reserve 'Bayan Studio' in Microsoft Partner Center first, copy the assigned Identity Name, Publisher, and Publisher Display Name into desktop/store/partner-center-identity.json, set verifiedFromPartnerCenter=true, and re-run."
  }
  foreach ($pair in @(
      @{ k = "IdentityName"; v = $IdentityName },
      @{ k = "Publisher"; v = $Publisher },
      @{ k = "PublisherDisplayName"; v = $PublisherDisplayName }
    )) {
    if ([string]::IsNullOrWhiteSpace($pair.v) -or $pair.v -match 'UNSET|PLACEHOLDER|LocalTest') {
      throw "Invalid Store value for $($pair.k): '$($pair.v)'. Provide the exact Partner Center value."
    }
  }
  if ($Publisher -notmatch '^CN=') {
    throw "Invalid Publisher '$Publisher'. Partner Center Publisher must be a Distinguished Name starting with 'CN='."
  }
  Write-Host "[MSIX] Mode = Store (verified Partner Center identity)"
}

# 4. Verify visual assets exist
$AssetsSrcDir = Join-Path $StoreDir "assets"
$RequiredAssets = @(
  "StoreLogo.scale-100.png",
  "Square44x44Logo.scale-100.png",
  "Square150x150Logo.scale-100.png",
  "Wide310x150Logo.scale-100.png"
)
foreach ($req in $RequiredAssets) {
  if (-not (Test-Path (Join-Path $AssetsSrcDir $req))) {
    throw "Missing Store visual asset '$req' in $AssetsSrcDir. Run scripts/generate-store-assets.cjs first."
  }
}
# Enforce Microsoft Store / WACK App Resources 204,800-byte per-image limit
$Oversized = Get-ChildItem (Join-Path $AssetsSrcDir "*.png") | Where-Object { $_.Length -ge 204800 }
if ($Oversized) {
  $list = ($Oversized | ForEach-Object { "$($_.Name) ($($_.Length) bytes)" }) -join ", "
  throw "MSIX visual assets exceed Microsoft Store's 204,800-byte limit: $list"
}

# 5. Optionally rebuild frontend/dist
$FrontendDist = Join-Path $RepoRoot "frontend\dist"
if ($RebuildFrontend -or -not (Test-Path (Join-Path $FrontendDist "studio\index.html"))) {
  Write-Host "[MSIX] Building frontend production bundle..."
  Push-Location (Join-Path $RepoRoot "frontend")
  try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed (exit $LASTEXITCODE)" }
  } finally { Pop-Location }
}

# 6. Build unpacked Electron x64 directory (without touching existing NSIS installer)
if (-not $SkipUnpackedBuild -or -not (Test-Path (Join-Path $UnpackedDir "Bayan Studio.exe"))) {
  Write-Host "[MSIX] Building unpacked Electron 35 x64 directory..."
  Push-Location $DesktopDir
  try {
    $env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
    & npm.cmd run build:win:dir
    if ($LASTEXITCODE -ne 0) { throw "electron-builder dir target failed (exit $LASTEXITCODE)" }
  } finally { Pop-Location }
}

if (-not (Test-Path (Join-Path $UnpackedDir "Bayan Studio.exe"))) {
  throw "Expected Electron binary missing at $UnpackedDir\Bayan Studio.exe"
}

# 7. Populate clean MSIX staging layout
Write-Host "[MSIX] Staging package contents in $StageDir..."
if (Test-Path $StageDir) {
  Remove-Item $StageDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path (Join-Path $StageDir "app") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $StageDir "Assets") | Out-Null

# Copy Electron unpacked app while excluding electron-builder's unused UAC elevate.exe helper
$RobocopyArgs = @(
  $UnpackedDir,
  (Join-Path $StageDir "app"),
  "/E",
  "/XF", "elevate.exe",
  "/NFL", "/NDL", "/NJH", "/NJS", "/NC", "/NS", "/NP"
)
& robocopy @RobocopyArgs | Out-Null
if ($LASTEXITCODE -ge 8) {
  throw "robocopy failed with exit code $LASTEXITCODE"
}
if (Test-Path (Join-Path $StageDir "app\resources\elevate.exe")) {
  throw "Security check failed: elevate.exe must not be present in the MSIX package."
}

# Drop explicit Store package marker read by desktop/main.cjs (never placed in NSIS builds)
$MarkerJson = @{
  channel = "microsoft-store"
  mode = $Mode
  version = $Version
  generatedUtc = (Get-Date).ToUniversalTime().ToString("o")
} | ConvertTo-Json -Depth 3
Set-Content -Path (Join-Path $StageDir "app\resources\msix-store-package.json") -Value $MarkerJson -Encoding UTF8

# Copy all generated MSIX visual assets
Copy-Item -Path (Join-Path $AssetsSrcDir "*.png") -Destination (Join-Path $StageDir "Assets") -Force

# 8. Render AppxManifest.xml with XML-escaped values
function Escape-Xml([string]$s) {
  return [System.Security.SecurityElement]::Escape($s)
}
$TemplateRaw = Get-Content (Join-Path $StoreDir "AppxManifest.template.xml") -Raw
$ManifestXml = $TemplateRaw `
  -replace '__IDENTITY_NAME__', (Escape-Xml $IdentityName) `
  -replace '__PUBLISHER__', (Escape-Xml $Publisher) `
  -replace '__VERSION__', (Escape-Xml $Version) `
  -replace '__APP_DISPLAY_NAME__', (Escape-Xml $AppDisplayName) `
  -replace '__PUBLISHER_DISPLAY_NAME__', (Escape-Xml $PublisherDisplayName) `
  -replace '__APP_DESCRIPTION__', (Escape-Xml $AppDescription)

$ManifestPath = Join-Path $StageDir "AppxManifest.xml"
[IO.File]::WriteAllText($ManifestPath, $ManifestXml, (New-Object System.Text.UTF8Encoding($false)))

# 9. Generate PRI configuration & compile a single unified resources.pri (no split .scale-*.pri files)
Write-Host "[MSIX] Compiling multi-scale & targetsize visual assets into unified resources.pri..."
$PriConfigPath = Join-Path $DistDesktopDir ("priconfig-" + $Mode.ToLowerInvariant() + ".xml")
$PriOutPath = Join-Path $StageDir "resources.pri"
& $MakePri createconfig /cf $PriConfigPath /dq "en-US_scale-200" /pv "10.0.0" /o
if ($LASTEXITCODE -ne 0) { throw "makepri createconfig failed (exit $LASTEXITCODE)" }

# Remove <packaging> autoResourcePackage splitting so a single .msix holds one unified resources.pri
[xml]$PriXml = Get-Content $PriConfigPath -Raw
$PkgNode = $PriXml.SelectSingleNode("/resources/packaging")
if ($PkgNode) {
  [void]$PkgNode.ParentNode.RemoveChild($PkgNode)
  $PriXml.Save($PriConfigPath)
}

$AssetsOnlyStage = Join-Path $DistDesktopDir ("msix-pri-root-" + $Mode.ToLowerInvariant())
if (Test-Path $AssetsOnlyStage) { Remove-Item $AssetsOnlyStage -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $AssetsOnlyStage "Assets") | Out-Null
Copy-Item -Path (Join-Path $StageDir "Assets\*.png") -Destination (Join-Path $AssetsOnlyStage "Assets") -Force
Copy-Item -Path $ManifestPath -Destination (Join-Path $AssetsOnlyStage "AppxManifest.xml") -Force

& $MakePri new /pr $AssetsOnlyStage /cf $PriConfigPath /mn (Join-Path $AssetsOnlyStage "AppxManifest.xml") /of $PriOutPath /o
if ($LASTEXITCODE -ne 0) { throw "makepri new failed (exit $LASTEXITCODE)" }
Remove-Item $AssetsOnlyStage -Recurse -Force

# 10. Pack MSIX with MakeAppx
$OutFileName = if ($Mode -eq "Store") {
  "BayanStudio-v$Version-x64-Store.msix"
} else {
  "BayanStudio-v$Version-x64-LocalTest.msix"
}
$OutMsixPath = Join-Path $DistDesktopDir $OutFileName

Write-Host "[MSIX] Packing $OutMsixPath..."
& $MakeAppx pack /o /h SHA256 /d $StageDir /p $OutMsixPath
if ($LASTEXITCODE -ne 0) { throw "makeappx pack failed (exit $LASTEXITCODE)" }

# 11. Signing rules:
# - Store mode: MUST remain unsigned (Microsoft Partner Center signs MSIX upon certification)
# - LocalTest mode: Sign with local-only self-signed cert stored outside the repo for sideloading + WACK
if ($Mode -eq "LocalTest" -and -not $SkipSign) {
  if (-not (Test-Path $SignTool)) {
    throw "signtool.exe not found at $SignTool"
  }
  $LocalCertDir = Join-Path $env:LOCALAPPDATA "BayanStudio-MSIX-LocalTest"
  New-Item -ItemType Directory -Force -Path $LocalCertDir | Out-Null
  $CerPath = Join-Path $LocalCertDir "BayanStudio-LocalTest.cer"

  $Cert = Get-ChildItem Cert:\CurrentUser\My |
    Where-Object { $_.Subject -eq $Publisher -and $_.HasPrivateKey -and $_.NotAfter -gt (Get-Date).AddDays(7) } |
    Sort-Object NotAfter -Descending |
    Select-Object -First 1

  if (-not $Cert) {
    Write-Host "[MSIX] Creating ephemeral local-only self-signed test certificate in CurrentUser\My..."
    $Cert = New-SelfSignedCertificate `
      -Type Custom `
      -Subject $Publisher `
      -KeyUsage DigitalSignature `
      -FriendlyName "Bayan Studio Local MSIX QA Test Cert (Not For Store)" `
      -CertStoreLocation "Cert:\CurrentUser\My" `
      -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}") `
      -NotAfter (Get-Date).AddYears(1)
  }

  Export-Certificate -Cert $Cert -FilePath $CerPath -Force | Out-Null

  Write-Host "[MSIX] Signing LocalTest MSIX with thumbprint $($Cert.Thumbprint)..."
  & $SignTool sign /fd SHA256 /sha1 $Cert.Thumbprint /s My $OutMsixPath
  if ($LASTEXITCODE -ne 0) { throw "signtool sign failed (exit $LASTEXITCODE)" }
  Write-Host "[MSIX] LocalTest public cert exported to: $CerPath (outside Git)"
} elseif ($Mode -eq "Store") {
  Write-Host "[MSIX] Store package intentionally left unsigned — Microsoft Store signs it automatically upon certification."
}

$SizeMB = [Math]::Round((Get-Item $OutMsixPath).Length / 1MB, 2)
$Sha256 = (Get-FileHash -Path $OutMsixPath -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Host ""
Write-Host "=== MSIX BUILD SUCCEEDED ==="
Write-Host "Mode        : $Mode"
Write-Host "Output      : $OutMsixPath ($SizeMB MB)"
Write-Host "Identity    : $IdentityName ($Version, x64)"
Write-Host "Publisher   : $Publisher"
Write-Host "SHA-256     : $Sha256"
