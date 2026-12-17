param(
  [switch]$SkipChecks,
  [switch]$Install
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $root 'android'
$releaseDir = Join-Path $androidDir 'app\build\outputs\apk\release'
$desktop = [Environment]::GetFolderPath('Desktop')
$keystore = Join-Path $env:USERPROFILE '.android\debug.keystore'

$package = Get-Content -LiteralPath (Join-Path $root "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$prefix = "$($package.name)-v$($package.version)"

Push-Location $root
try {
  if (-not $SkipChecks) {
    Write-Host '==> Running TypeScript check...' -ForegroundColor Cyan
    npx tsc --noEmit
    if ($LASTEXITCODE -ne 0) { throw 'TypeScript check failed.' }
  }

  Write-Host '==> Building Release APK (arm64-v8a)...' -ForegroundColor Cyan
  Set-Location $androidDir
  .\gradlew.bat assembleRelease `
    -PreactNativeArchitectures=arm64-v8a `
    "-PMYAPP_UPLOAD_STORE_FILE=$keystore" `
    -PMYAPP_UPLOAD_STORE_PASSWORD=android `
    -PMYAPP_UPLOAD_KEY_ALIAS=androiddebugkey `
    -PMYAPP_UPLOAD_KEY_PASSWORD=android
  if ($LASTEXITCODE -ne 0) { throw 'Gradle build failed.' }

  $src = Join-Path $releaseDir "$prefix-arm64-v8a.apk"
  $dst = Join-Path $desktop "$prefix-liquid-glass-arm64-v8a.apk"
  Copy-Item $src $dst -Force
  Write-Host "==> Copied APK to Desktop: $dst" -ForegroundColor Green

  if ($Install) {
    $adb = Join-Path $env:ANDROID_HOME "platform-tools\adb.exe"
    Write-Host '==> Installing APK via ADB...' -ForegroundColor Cyan
    & $adb install -r $dst
    if ($LASTEXITCODE -ne 0) { throw 'ADB install failed.' }
    Write-Host '==> Installed successfully!' -ForegroundColor Green
  }
} finally {
  Pop-Location
}
