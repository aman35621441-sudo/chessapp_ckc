# Chess Knight Club — Signed Android APK Build & Checksum Generator (Windows PowerShell)
param(
  [string]$Version = "1.0.1",
  [int]$VersionCode = 2,
  [string]$OutApkPath = ""
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$AndroidDir = Join-Path $RepoRoot "android"

if (-not $OutApkPath) {
  $OutApkPath = Join-Path (Join-Path $RepoRoot "..") "ChessKnightClub-v$Version.apk"
}

if (-not $env:JAVA_HOME) {
  $Jdk = Join-Path $env:LOCALAPPDATA "Android\jdk17\jdk-17.0.21.1+2"
  if (Test-Path $Jdk) { $env:JAVA_HOME = $Jdk }
}
if (-not $env:ANDROID_HOME) {
  $Sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
  if (Test-Path $Sdk) {
    $env:ANDROID_HOME = $Sdk
    $env:ANDROID_SDK_ROOT = $Sdk
  }
}

Write-Host "[CKC Release] Building signed release APK v$Version (code $VersionCode)..." -ForegroundColor Cyan

Push-Location $AndroidDir
try {
  .\gradlew.bat assembleRelease --no-daemon
  if ($LASTEXITCODE -ne 0) {
    throw "Gradle assembleRelease failed with exit code $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

$BuiltApk = Join-Path $AndroidDir "app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $BuiltApk)) {
  throw "Expected signed APK not found at $BuiltApk"
}

Copy-Item -Force $BuiltApk $OutApkPath
$Hash = (Get-FileHash -Algorithm SHA256 -Path $OutApkPath).Hash.ToLower()
$Size = (Get-Item $OutApkPath).Length

Write-Host "[CKC Release] APK copied to: $OutApkPath" -ForegroundColor Green
Write-Host "[CKC Release] Size (bytes):  $Size" -ForegroundColor Green
Write-Host "[CKC Release] SHA-256:       $Hash" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "1. Open Super Admin -> App Management on https://admin.chessknightclub.in"
Write-Host "2. Upload $OutApkPath (or paste its HTTPS R2/GitHub Release URL) + SHA-256 above."
Write-Host "3. Click 'Verify Artifact' -> 'Publish Preview' -> 'Publish Live'."
