<#
.SYNOPSIS
  Bayan Studio Permanent Cross-Platform Release Candidate Pipeline (Web + Android + Windows).

.DESCRIPTION
  Enforces Section 13 of the Bayan Studio Engineering Standard:
  Every user-facing release builds synchronized Web, Android (APK + AAB), and Windows (NSIS .exe)
  candidates carrying the exact same semantic version, SHA-256 checksums, and preserved prior releases.
  By default deploys ONLY to a Cloudflare Pages preview branch (never production main unless
  -PromoteProduction is explicitly supplied after owner YES approval).

.EXAMPLE
  .\scripts\build-release-candidates.ps1 -Version "8.0.0" -VersionCode 800 -PreviewBranch "v8-preview"
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$Version,

  [Parameter(Mandatory = $true)]
  [int]$VersionCode,

  [string]$PreviewBranch = "v8-preview",
  [switch]$PromoteProduction,
  [switch]$SkipWebDeploy,
  [switch]$SkipAndroid,
  [switch]$SkipWindows
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$ReleaseDir = Join-Path $RepoRoot "releases\v$Version-candidate"
if ($PromoteProduction) {
  $ReleaseDir = Join-Path $RepoRoot "releases\v$Version"
}

Write-Host "=== BAYAN STUDIO CROSS-PLATFORM PIPELINE v$Version (code $VersionCode) ==="

# 1. Verify unified version across Web, Android, and Windows
$fePkg = Get-Content (Join-Path $RepoRoot "frontend\package.json") -Raw | ConvertFrom-Json
$deskPkg = Get-Content (Join-Path $RepoRoot "desktop\package.json") -Raw | ConvertFrom-Json
$gradleRaw = Get-Content (Join-Path $RepoRoot "mobile\android\app\build.gradle") -Raw

if ($fePkg.version -ne $Version) {
  throw "Version drift detected: frontend/package.json is $($fePkg.version), expected $Version"
}
if ($deskPkg.version -ne $Version) {
  throw "Version drift detected: desktop/package.json is $($deskPkg.version), expected $Version"
}
if ($gradleRaw -notmatch "versionName\s+`"$([regex]::Escape($Version))`"") {
  throw "Version drift detected: mobile/android/app/build.gradle versionName does not match $Version"
}
if ($gradleRaw -notmatch "versionCode\s+$VersionCode\b") {
  throw "Version drift detected: mobile/android/app/build.gradle versionCode does not match $VersionCode"
}
Write-Host "[OK] Version parity verified across Web, Android, and Windows: v$Version ($VersionCode)"

# 2. Build Frontend (Web + PWA + 15 SEO pages)
Push-Location (Join-Path $RepoRoot "frontend")
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Frontend build failed with exit $LASTEXITCODE" }
} finally { Pop-Location }

# 3. Deploy Web (Preview branch by default; Production ONLY with -PromoteProduction)
if (-not $SkipWebDeploy) {
  $branch = if ($PromoteProduction) { "main" } else { $PreviewBranch }
  Write-Host "Deploying frontend/dist to Cloudflare Pages branch: $branch"
  Push-Location $RepoRoot
  try {
    npx --prefix worker wrangler pages deploy frontend/dist --project-name bayan-studio --branch $branch --commit-dirty=true
    if ($LASTEXITCODE -ne 0) { throw "Cloudflare Pages deploy failed with exit $LASTEXITCODE" }
  } finally { Pop-Location }
}

New-Item -ItemType Directory -Force -Path $ReleaseDir | Out-Null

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
    npx cap sync android
    if ($LASTEXITCODE -ne 0) { throw "Capacitor sync failed with exit $LASTEXITCODE" }
  } finally { Pop-Location }

  # Strip marketing homepage /media/ demo videos from APK assets so Android APK stays lean (~8 MB)
  $androidMediaDir = Join-Path $RepoRoot "mobile\android\app\src\main\assets\public\media"
  if (Test-Path $androidMediaDir) {
    Remove-Item $androidMediaDir -Recurse -Force
    Write-Host "[OK] Stripped marketing media/ from Android APK assets for lean footprint"
  }

  Push-Location (Join-Path $RepoRoot "mobile\android")
  try {
    .\gradlew.bat assembleRelease bundleRelease
    if ($LASTEXITCODE -ne 0) { throw "Gradle Android release build failed with exit $LASTEXITCODE" }
  } finally { Pop-Location }

  $apkSrc = Get-ChildItem (Join-Path $RepoRoot "mobile\android\app\build\outputs\apk\release") -Filter "*.apk" | Select-Object -First 1
  $aabSrc = Get-ChildItem (Join-Path $RepoRoot "mobile\android\app\build\outputs\bundle\release") -Filter "*.aab" | Select-Object -First 1
  if (-not $apkSrc -or -not $aabSrc) { throw "Missing Android APK or AAB output" }
  Copy-Item $apkSrc.FullName (Join-Path $ReleaseDir "BayanStudio-Android.apk") -Force
  Copy-Item $aabSrc.FullName (Join-Path $ReleaseDir "BayanStudio-Android.aab") -Force
  Write-Host "[OK] Android APK & AAB staged in $ReleaseDir"
}

# 5. Build Windows NSIS Installer (.exe)
if (-not $SkipWindows) {
  Push-Location (Join-Path $RepoRoot "desktop")
  try {
    npm run build:win
    if ($LASTEXITCODE -ne 0) { throw "Electron Windows build failed with exit $LASTEXITCODE" }
  } finally { Pop-Location }

  $exeSrc = Join-Path $RepoRoot "dist-desktop\BayanStudio-Setup.exe"
  if (-not (Test-Path $exeSrc)) { throw "Missing Windows installer at $exeSrc" }
  Copy-Item $exeSrc (Join-Path $ReleaseDir "BayanStudio-Setup.exe") -Force
  Write-Host "[OK] Windows installer staged in $ReleaseDir"
}

# 6. Write SHA256SUMS.txt
$hashes = Get-ChildItem $ReleaseDir -File | Where-Object { $_.Name -ne "SHA256SUMS.txt" } | Sort-Object Name | ForEach-Object {
  $h = (Get-FileHash -Path $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  "$h  $($_.Name)"
}
$hashes | Set-Content -Path (Join-Path $ReleaseDir "SHA256SUMS.txt") -Encoding UTF8
Write-Host "[OK] Release candidate checksums written to $ReleaseDir\SHA256SUMS.txt"
