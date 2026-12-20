param(
  [string]$Version = "",
  [string]$OutDir = "release-artifacts"
)

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $Root

if (-not $Version) {
  $Version = (node -p "require('./package.json').version").Trim()
}

if (-not (Test-Path $OutDir)) {
  New-Item -ItemType Directory -Path $OutDir | Out-Null
}
$OutDir = (Resolve-Path $OutDir).Path

& npm run desktop:prepare
if ($LASTEXITCODE -ne 0) { throw "desktop:prepare failed" }

& node desktop/package.mjs win32 x64
if ($LASTEXITCODE -ne 0) { throw "desktop:package failed" }

$AppDir = Join-Path $Root "release\Queryfern-win32-x64"
if (-not (Test-Path (Join-Path $AppDir "Queryfern.exe"))) {
  throw "Packaged Queryfern.exe not found in $AppDir"
}

$Readme = @"
Queryfern $Version for Windows x64

Run Queryfern.exe or use the Start Menu / Desktop shortcut created by the installer.
Connect your DataForSEO API key in Settings. App data and cache live in %APPDATA%\Queryfern.

This build is unsigned, so Windows SmartScreen may show a warning on first launch:
choose "More info" and then "Run anyway".
"@
Set-Content -Path (Join-Path $AppDir "README.txt") -Value $Readme -Encoding UTF8

# Portable zip
$Stage = Join-Path $Root ".release-stage.win"
if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage }
New-Item -ItemType Directory -Path $Stage | Out-Null
$PortableDir = Join-Path $Stage "queryfern-$Version-windows-x64"
Copy-Item -Recurse -Path $AppDir -Destination $PortableDir

$ZipPath = Join-Path $OutDir "queryfern-$Version-windows-x64.zip"
if (Test-Path $ZipPath) { Remove-Item -Force $ZipPath }
Compress-Archive -Path $PortableDir -DestinationPath $ZipPath -CompressionLevel Optimal
Remove-Item -Recurse -Force $Stage

# NSIS installer
$MakensisCmd = Get-Command makensis -ErrorAction SilentlyContinue
$Makensis = if ($MakensisCmd) { $MakensisCmd.Source } else { "C:\Program Files (x86)\NSIS\makensis.exe" }
if (-not (Test-Path $Makensis)) {
  throw "makensis not found. Install NSIS first (choco install nsis)."
}

$Installer = Join-Path $OutDir "Queryfern-Setup-$Version.exe"
if (Test-Path $Installer) { Remove-Item -Force $Installer }
$NsiScript = Join-Path $Root "desktop\installer.nsi"
$Icon = Join-Path $Root "desktop\icon.ico"

& $Makensis "/DVERSION=$Version" "/DAPP_DIR=$AppDir" "/DOUTFILE=$Installer" "/DICON=$Icon" $NsiScript
if ($LASTEXITCODE -ne 0) { throw "makensis failed" }

Write-Host "[package] Windows packages built in ${OutDir}:"
Get-ChildItem $OutDir | Format-Table Name, Length
