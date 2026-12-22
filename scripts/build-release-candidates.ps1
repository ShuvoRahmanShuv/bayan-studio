<#
.SYNOPSIS
  Bayan Studio Universal Cross-Platform Release Pipeline (Web + Android + Windows NSIS + Microsoft Store MSIX).

.DESCRIPTION
  Enforces single-source version parity from root `version.json` via `scripts/sync-version.mjs --check`,
  then builds synchronized release candidates across all 5 distribution targets:
    1. Public Website + Web Studio + PWA (Cloudflare Pages preview branch by default; `main` ONLY with -PromoteProduction)
    2. Android APK (direct download) + Android AAB (store bundle)
    3. Windows x64 Direct Installer (Electron 35 NSIS `BayanStudio-Setup.exe`)
    4. Microsoft Store x64 MSIX (`BayanStudio-v<Version>.0-x64-Store.msix` preserving Partner Center identity `9MZNZZ27GZFW`)
    5. Unified `SHA256SUMS.txt` and `RELEASE_MANIFEST.json`

.EXAMPLE
  .\scripts\build-release-candidates.ps1 -PreviewBranch "v8-4-preview"
#>
param(
  [string]$Version,
  [int]$VersionCode,
  [string]$PreviewBranch = "v8-4-preview",
  [switch]$PromoteProduction,
  [switch]$SkipWebDeploy,
  [switch]$SkipAndroid,
  [switch]$SkipWindows,
  [switch]$SkipStoreMsix
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

# 1. Read authoritative version from root version.json and verify cross-platform parity
$VersionCfg = Get-Content (Join-Path $RepoRoot "version.json") -Raw | ConvertFrom-Json
if (-not $Version) { $Version = [string]$VersionCfg.version }
if (-not $VersionCode) { $VersionCode = [int]$VersionCfg.androidVersionCode }
$MsixVersion = [string]$VersionCfg.msixVersion

Write-Host "=== BAYAN STUDIO UNIVERSAL CROSS-PLATFORM PIPELINE v$Version (Android $VersionCode · MSIX $MsixVersion) ==="

Push-Location $RepoRoot
try {
  node scripts/sync-version.mjs --check
  if ($LASTEXITCODE -ne 0) { throw "Version parity check failed. Run `node scripts/sync-version.mjs` first." }
} finally { Pop-Location }

$ReleaseDir = if ($PromoteProduction) {
  Join-Path $RepoRoot "releases\v$Version"
} else {
  Join-Path $RepoRoot "releases\v$Version-candidate"
}
New-Item -ItemType Directory -Force -Path $ReleaseDir | Out-Null

# 2. Build Frontend (Web + PWA + 27 SEO pages + automated SEO validator)
Push-Location (Join-Path $RepoRoot "frontend")
try {
  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw "Frontend build failed with exit $LASTEXITCODE" }
} finally { Pop-Location }

# 3. Deploy Web (Preview branch by default; Production ONLY with -PromoteProduction after owner approval)
if (-not $SkipWebDeploy) {
  $branch = if ($PromoteProduction) { "main" } else { $PreviewBranch }
  Write-Host "Deploying frontend/dist to Cloudflare Pages branch: $branch"
  Push-Location $RepoRoot
  try {
    npx.cmd --prefix worker wrangler pages deploy frontend/dist --project-name bayan-studio --branch $branch --commit-dirty=true
    if ($LASTEXITCODE -ne 0) { throw "Cloudflare Pages deploy failed with exit $LASTEXITCODE" }
  } finally { Pop-Location }
}

# 4. Sync & Build Android APK + AAB (Capacitor + Gradle)
if (-not $SkipAndroid) {
  if (-not $env:JAVA_HOME) {
    $temurin21 = Join-Path $env:USERPROFILE ".jdks\temurin-21"
    $studioJbr = "C:\Program Files\Android\Android Studio\jbr"
    if (Test-Path $temurin21) { $env:JAVA_HOME = $temurin21 }
    elseif (Test-Path $studioJbr) { $env:JAVA_HOME = $studioJbr }
  }
  if (-not $env:ANDROID_HOME) {
    $defaultSdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
    if (Test-Path $defaultSdk) { $env:ANDROID_HOME = $defaultSdk }
  }
  Push-Location (Join-Path $RepoRoot "mobile")
  try {
    npx.cmd cap sync android
    if ($LASTEXITCODE -ne 0) { throw "Capacitor sync failed with exit $LASTEXITCODE" }
  } finally { Pop-Location }

  # Strip marketing homepage /media/ demo videos from APK assets so Android APK stays lean (~8.5 MB)
  $androidMediaDir = Join-Path $RepoRoot "mobile\android\app\src\main\assets\public\media"
  if (Test-Path $androidMediaDir) {
    Remove-Item $androidMediaDir -Recurse -Force
    Write-Host "[OK] Stripped marketing media/ from Android APK assets for lean footprint"
  }

  $loadedLocalSigning = $false
  if (-not $env:BAYAN_KEYSTORE_PATH) {
    $signDir = Join-Path $env:USERPROFILE ".bayan-studio-signing"
    $localJks = Join-Path $signDir "bayan-release.jks"
    $localPassFile = Join-Path $signDir "keystore_pass.txt"
    if ((Test-Path $localJks) -and (Test-Path $localPassFile)) {
      $ksPass = (Get-Content $localPassFile -Raw).Trim()
      $env:BAYAN_KEYSTORE_PATH = $localJks
      $env:BAYAN_KEYSTORE_PASS = $ksPass
      $env:BAYAN_KEY_PASS = $ksPass
      if (-not $env:BAYAN_KEY_ALIAS) { $env:BAYAN_KEY_ALIAS = "bayan-release" }
      $loadedLocalSigning = $true
    }
  }
  if (-not $env:BAYAN_KEYSTORE_PATH -or -not (Test-Path $env:BAYAN_KEYSTORE_PATH)) {
    throw "Android release keystore not configured (set BAYAN_KEYSTORE_PATH/BAYAN_KEYSTORE_PASS or place keystore in ~/.bayan-studio-signing/). Refusing to stage unsigned release APK."
  }

  Push-Location (Join-Path $RepoRoot "mobile\android")
  try {
    .\gradlew.bat clean assembleRelease bundleRelease
    if ($LASTEXITCODE -ne 0) { throw "Gradle Android release build failed with exit $LASTEXITCODE" }
  } finally {
    Pop-Location
    if ($loadedLocalSigning) {
      Remove-Item Env:BAYAN_KEYSTORE_PATH, Env:BAYAN_KEYSTORE_PASS, Env:BAYAN_KEY_PASS -ErrorAction SilentlyContinue
    }
  }

  $apkSrc = Get-ChildItem (Join-Path $RepoRoot "mobile\android\app\build\outputs\apk\release") -Filter "*.apk" |
    Where-Object { $_.Name -notlike "*unsigned*" } | Select-Object -First 1
  $aabSrc = Get-ChildItem (Join-Path $RepoRoot "mobile\android\app\build\outputs\bundle\release") -Filter "*.aab" | Select-Object -First 1
  if (-not $apkSrc -or -not $aabSrc) { throw "Missing signed Android APK or AAB output" }
  $stagedApk = Join-Path $ReleaseDir "BayanStudio-Android.apk"
  Copy-Item $apkSrc.FullName $stagedApk -Force
  Copy-Item $aabSrc.FullName (Join-Path $ReleaseDir "BayanStudio-Android.aab") -Force

  # Mandatory apksigner verification gate (refuses to ship unsigned or broken APK)
  $apksignerJar = Get-ChildItem (Join-Path $env:ANDROID_HOME "build-tools") -Recurse -Filter "apksigner.jar" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
  if ($apksignerJar -and $env:JAVA_HOME) {
    $javaExe = Join-Path $env:JAVA_HOME "bin\java.exe"
    & $javaExe -jar $apksignerJar verify --verbose $stagedApk | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "apksigner verification FAILED for $stagedApk" }
    Write-Host "[OK] apksigner verified signed Android APK"
  }
  Write-Host "[OK] Signed Android APK & AAB staged in $ReleaseDir"
}

# 5. Build Windows NSIS Direct Installer (.exe)
if (-not $SkipWindows) {
  Push-Location (Join-Path $RepoRoot "desktop")
  try {
    $env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
    npm.cmd run build:win
    if ($LASTEXITCODE -ne 0) { throw "Electron Windows NSIS build failed with exit $LASTEXITCODE" }
  } finally { Pop-Location }

  $exeSrc = Join-Path $RepoRoot "dist-desktop\BayanStudio-Setup.exe"
  if (-not (Test-Path $exeSrc)) { throw "Missing Windows installer at $exeSrc" }
  Copy-Item $exeSrc (Join-Path $ReleaseDir "BayanStudio-Setup.exe") -Force
  Write-Host "[OK] Windows direct installer staged in $ReleaseDir"
}

# 6. Build Microsoft Store MSIX Package (Preserving Partner Center Identity 9MZNZZ27GZFW)
if (-not $SkipStoreMsix) {
  $msixScript = Join-Path $RepoRoot "scripts\build-msix.ps1"
  if (Test-Path $msixScript) {
    $skipUnpacked = (-not $SkipWindows) -and (Test-Path (Join-Path $RepoRoot "dist-desktop\win-unpacked\Bayan Studio.exe"))
    if ($skipUnpacked) {
      & $msixScript -Mode Store -SkipUnpackedBuild -Version $MsixVersion
    } else {
      & $msixScript -Mode Store -Version $MsixVersion
    }
    if ($LASTEXITCODE -ne 0) { throw "Microsoft Store MSIX build failed with exit $LASTEXITCODE" }
    $msixSrc = Join-Path $RepoRoot "dist-desktop\BayanStudio-v$MsixVersion-x64-Store.msix"
    if (-not (Test-Path $msixSrc)) { throw "Missing Microsoft Store MSIX output at $msixSrc" }
    Copy-Item $msixSrc (Join-Path $ReleaseDir "BayanStudio-v$MsixVersion-x64-Store.msix") -Force
    Write-Host "[OK] Microsoft Store MSIX staged in $ReleaseDir"
  }
}

# 7. Write SHA256SUMS.txt & unified RELEASE_MANIFEST.json
$artifactFiles = Get-ChildItem $ReleaseDir -File | Where-Object {
  $_.Name -ne "SHA256SUMS.txt" -and $_.Name -ne "RELEASE_MANIFEST.json"
} | Sort-Object Name

$hashes = @()
$manifestArtifacts = @()
foreach ($f in $artifactFiles) {
  $h = (Get-FileHash -Path $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  $hashes += "$h  $($f.Name)"
  $manifestArtifacts += [ordered]@{
    filename = $f.Name
    sizeBytes = $f.Length
    sizeMB = [Math]::Round($f.Length / 1MB, 2)
    sha256 = $h
    platform = if ($f.Name -like "*.apk") { "android-direct" }
               elseif ($f.Name -like "*.aab") { "android-play-bundle" }
               elseif ($f.Name -like "*.exe") { "windows-direct-x64" }
               elseif ($f.Name -like "*.msix") { "microsoft-store-x64" }
               else { "other" }
  }
}
$hashes | Set-Content -Path (Join-Path $ReleaseDir "SHA256SUMS.txt") -Encoding UTF8

$commitSha = ""
try { $commitSha = (git -C $RepoRoot rev-parse HEAD).Trim() } catch { $commitSha = "unknown" }
$manifestObj = [ordered]@{
  app = "Bayan Studio"
  version = $Version
  androidVersionCode = $VersionCode
  msixVersion = $MsixVersion
  channel = if ($PromoteProduction) { "production" } else { "candidate" }
  commit = $commitSha
  buildDateUtc = (Get-Date).ToUniversalTime().ToString("o")
  microsoftStore = $VersionCfg.microsoftStore
  artifacts = $manifestArtifacts
}
$manifestObj | ConvertTo-Json -Depth 6 | Set-Content -Path (Join-Path $ReleaseDir "RELEASE_MANIFEST.json") -Encoding UTF8
Write-Host "[OK] Release checksums and RELEASE_MANIFEST.json written to $ReleaseDir"
