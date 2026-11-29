[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Sync', 'Debug', 'Release')]
    [string] $Mode,

    [switch] $Install
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$androidRoot = Join-Path $PSScriptRoot 'android'
$versionPath = Join-Path $PSScriptRoot 'version.json'
$outputDir = Join-Path $PSScriptRoot 'out'
$appId = 'com.osomoore.adventureworkshop'
$workshopName = (Get-Content -LiteralPath (Join-Path $repoRoot 'brand.json') -Encoding UTF8 -Raw | ConvertFrom-Json).workshopName
if ([string]::IsNullOrWhiteSpace($workshopName)) { throw 'brand.json needs a workshopName.' }

function Invoke-External {
    param([string] $Program, [string[]] $Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program failed with exit code $LASTEXITCODE"
    }
}

function Get-GradlePath {
    if ($env:ADVENTURE_WORKSHOP_GRADLE) { return $env:ADVENTURE_WORKSHOP_GRADLE }
    if ($env:GRADLE_HOME) { return (Join-Path $env:GRADLE_HOME 'bin\gradle.bat') }
    return 'C:\Users\osomo\AndroidDev\gradle-8.14.3\bin\gradle.bat'
}

function Set-Java21 {
    $javaHome = $env:JAVA_HOME
    $validJava = $false
    if ($javaHome -and (Test-Path (Join-Path $javaHome 'bin\java.exe'))) {
        $currentVersion = (& (Join-Path $javaHome 'bin\java.exe') --version | Out-String)
        $validJava = $LASTEXITCODE -eq 0 -and $currentVersion -match '(?im)^(openjdk|java) 21\.'
    }
    if (-not $validJava) {
        $jdkRoot = 'C:\Users\osomo\AndroidDev\temurin-21'
        $javaExe = Get-ChildItem -LiteralPath $jdkRoot -Filter 'java.exe' -File -Recurse -ErrorAction SilentlyContinue |
            Where-Object { $_.Directory.Name -eq 'bin' } | Select-Object -First 1
        if (-not $javaExe) { throw "Temurin JDK 21 not found. Install it under $jdkRoot or set JAVA_HOME." }
        $javaHome = Split-Path -Parent $javaExe.Directory.FullName
        $env:JAVA_HOME = $javaHome
    }
    $env:Path = "$(Join-Path $javaHome 'bin');$env:Path"
    $javaVersion = (& (Join-Path $javaHome 'bin\java.exe') --version | Out-String)
    if ($LASTEXITCODE -ne 0 -or $javaVersion -notmatch '(?im)^(openjdk|java) 21\.') {
        throw "JDK 21 is required. JAVA_HOME currently points to $javaHome."
    }
}

function Get-AndroidSdkPath {
    $sdk = if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } elseif ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { 'C:\Users\osomo\AndroidDev\sdk' }
    $env:ANDROID_SDK_ROOT = $sdk
    $env:ANDROID_HOME = $sdk
    return $sdk
}

function New-RandomPassword {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    $bytes = New-Object byte[] 48
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $password = New-Object Text.StringBuilder
    foreach ($byte in $bytes) { [void]$password.Append($alphabet[[int]$byte % $alphabet.Length]) }
    return $password.ToString()
}

function New-UploadKeystore([string] $KeyPath, [string] $StorePassword, [string] $KeyPassword, [string] $Alias) {
    $env:AW_KEYSTORE_PASSWORD = $StorePassword
    $env:AW_KEY_PASSWORD = $KeyPassword
    try {
        Invoke-External 'keytool' @(
            '-genkeypair', '-v', '-keystore', $KeyPath, '-storetype', 'JKS',
            '-storepass:env', 'AW_KEYSTORE_PASSWORD', '-keypass:env', 'AW_KEY_PASSWORD',
            '-alias', $Alias, '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
            '-dname', 'CN=Adventure Workshop, OU=Apps, O=Osomoore, L=Unknown, ST=Unknown, C=US'
        )
    } finally {
        Remove-Item Env:AW_KEYSTORE_PASSWORD, Env:AW_KEY_PASSWORD -ErrorAction SilentlyContinue
    }
}

function Ensure-UploadKey {
    $propsPath = if ($env:ADVENTURE_WORKSHOP_SIGNING_PROPERTIES) {
        $env:ADVENTURE_WORKSHOP_SIGNING_PROPERTIES
    } else {
        'C:\Users\osomo\AndroidDev\adventureworkshop-upload.properties'
    }
    $propsPath = [IO.Path]::GetFullPath($propsPath)
    $propsDir = Split-Path -Parent $propsPath
    if (-not (Test-Path -LiteralPath $propsPath)) {
        New-Item -ItemType Directory -Force -Path $propsDir | Out-Null
        $keyPath = Join-Path $propsDir 'adventureworkshop-upload.jks'
        if (Test-Path -LiteralPath $keyPath) {
            throw "Upload keystore already exists but its properties file is missing: $keyPath. Restore the matching properties file; the existing key will not be overwritten."
        }
        $storePassword = New-RandomPassword
        $keyPassword = $storePassword
        New-UploadKeystore $keyPath $storePassword $keyPassword 'upload'
        $props = @(
            "storeFile=$($keyPath.Replace('\', '/'))",
            "storePassword=$storePassword",
            'keyAlias=upload',
            "keyPassword=$keyPassword"
        )
        [IO.File]::WriteAllLines($propsPath, $props, [Text.UTF8Encoding]::new($false))
        Write-Host "Created upload signing files at $propsPath"
    }

    $values = @{}
    foreach ($line in [IO.File]::ReadAllLines($propsPath)) {
        if ($line -match '^\s*([^#!\s][^=:#\s]*)\s*[=:]\s*(.*?)\s*$') { $values[$Matches[1]] = $Matches[2] }
    }
    foreach ($required in @('storeFile', 'storePassword', 'keyAlias', 'keyPassword')) {
        if (-not $values.ContainsKey($required) -or -not $values[$required]) {
            throw "Signing properties must include $required."
        }
    }
    $storeFile = $values['storeFile']
    if (-not [IO.Path]::IsPathRooted($storeFile)) { $storeFile = Join-Path $propsDir $storeFile }
    if (-not (Test-Path -LiteralPath $storeFile)) {
        throw "The upload keystore referenced by the existing properties file is missing: $storeFile. Restore the matching keystore backup; the signing key will not be regenerated."
    }
    $env:ADVENTURE_WORKSHOP_SIGNING_PROPERTIES = $propsPath
}

$version = Get-Content -LiteralPath $versionPath -Raw | ConvertFrom-Json
if (-not $version.versionName -or [int]$version.versionCode -lt 1) { throw 'native/version.json needs versionName and a positive versionCode.' }
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

function Invoke-Sync {
    $capCli = Join-Path $repoRoot 'node_modules\.bin\cap.cmd'
    if (-not (Test-Path -LiteralPath $capCli)) { throw 'Capacitor CLI missing from node_modules. Run npm ci first; this script will not download a CLI.' }
    Invoke-External 'npm.cmd' @('run', 'build:store')
    Invoke-External $capCli @('sync', 'android')
    $stringsPath = Join-Path $androidRoot 'app\src\main\res\values\strings.xml'
    $androidLabel = $workshopName.Replace('\', '\\').Replace("'", "\'").Replace('"', '\"')
    if ($androidLabel -match '^[@?]') { $androidLabel = "\$androidLabel" }
    $labelXml = [Security.SecurityElement]::Escape($androidLabel)
    $stringsXml = @"
<?xml version="1.0" encoding="utf-8"?>
<!-- Generated from brand.json by native/build.ps1. -->
<resources>
    <string name="app_name">$labelXml</string>
</resources>
"@
    [IO.File]::WriteAllText($stringsPath, $stringsXml + "`n", [Text.UTF8Encoding]::new($false))
}

function Initialize-AndroidBuild([switch] $ForRelease, [switch] $ForInstall) {
    Set-Java21
    $sdk = Get-AndroidSdkPath
    if (-not (Test-Path (Join-Path $sdk 'platforms\android-36\android.jar'))) {
        throw "Android SDK Platform 36 not found under $sdk. Set ANDROID_SDK_ROOT or install platforms;android-36."
    }
    if (-not (Test-Path (Join-Path $sdk 'build-tools\36.0.0\aapt.exe'))) {
        throw "Android SDK Build Tools 36.0.0 not found under $sdk. Set ANDROID_SDK_ROOT or install build-tools;36.0.0."
    }
    if ($ForRelease) {
        foreach ($tool in @('zipalign.exe', 'apksigner.bat')) {
            if (-not (Test-Path (Join-Path $sdk "build-tools\36.0.0\$tool"))) {
                throw "Android SDK Build Tools 36.0.0 is missing $tool under $sdk."
            }
        }
    }
    if ($ForInstall -and -not (Test-Path (Join-Path $sdk 'platform-tools\adb.exe'))) {
        throw "ADB not found under $sdk. Install platform-tools."
    }
    $gradle = Get-GradlePath
    if (-not (Test-Path -LiteralPath $gradle)) { throw "Gradle 8.14.3 not found at '$gradle'. Set ADVENTURE_WORKSHOP_GRADLE." }
    return $gradle
}

Push-Location $repoRoot
try {
    switch ($Mode) {
        'Sync' {
            Invoke-Sync
        }
        'Debug' {
            Invoke-Sync
            if (-not (Test-Path -LiteralPath $androidRoot)) { throw "Capacitor Android project not found: $androidRoot after sync." }
            $gradle = Initialize-AndroidBuild -ForInstall:$Install
            Invoke-External $gradle @('-p', $androidRoot, ':app:assembleDebug')
            $apk = Join-Path $androidRoot 'app\build\outputs\apk\debug\app-debug.apk'
            $target = Join-Path $outputDir "AdventureWorkshop-$($version.versionName)-$($version.versionCode)-debug.apk"
            Copy-Item -LiteralPath $apk -Destination $target -Force
            if ($Install) {
                $adb = Join-Path (Get-AndroidSdkPath) 'platform-tools\adb.exe'
                Invoke-External $adb @('install', '-r', $target)
                Invoke-External $adb @('shell', 'monkey', '-p', $appId, '1')
            }
        }
        'Release' {
            Invoke-Sync
            if (-not (Test-Path -LiteralPath $androidRoot)) { throw "Capacitor Android project not found: $androidRoot after sync." }
            $gradle = Initialize-AndroidBuild -ForRelease
            Write-Warning 'Keep a secure backup of the upload keystore and properties file. Losing them can prevent updates under this signing identity.'
            Ensure-UploadKey
            Invoke-External $gradle @('-p', $androidRoot, ':app:bundleRelease', ':app:assembleRelease')
            $bundle = Join-Path $androidRoot 'app\build\outputs\bundle\release\app-release.aab'
            $apk = Join-Path $androidRoot 'app\build\outputs\apk\release\app-release.apk'
            $bundleTarget = Join-Path $outputDir "AdventureWorkshop-$($version.versionName)-$($version.versionCode).aab"
            $apkTarget = Join-Path $outputDir "AdventureWorkshop-$($version.versionName)-$($version.versionCode).apk"
            Copy-Item -LiteralPath $bundle -Destination $bundleTarget -Force
            Copy-Item -LiteralPath $apk -Destination $apkTarget -Force

            $sdk = Get-AndroidSdkPath
            $buildTools = Join-Path $sdk 'build-tools\36.0.0'
            $zipalign = Join-Path $buildTools 'zipalign.exe'
            $aapt = Join-Path $buildTools 'aapt.exe'
            $apksigner = Join-Path $buildTools 'apksigner.bat'
            Invoke-External $zipalign @('-c', '-P', '16', '-v', '4', $apkTarget)
            Invoke-External $apksigner @('verify', '--verbose', '--print-certs', $apkTarget)
            $badging = & $aapt 'dump' 'badging' $apkTarget 2>&1 | Out-String
            if ($LASTEXITCODE -ne 0) { throw "aapt badging failed: $badging" }
            if ($badging -notmatch "package: name='$appId' versionCode='$($version.versionCode)' versionName='$([regex]::Escape($version.versionName))'") {
                throw "APK package/version did not match $appId $($version.versionName) ($($version.versionCode)): $badging"
            }
            if ($badging -notmatch "targetSdkVersion:'36'") { throw 'APK target SDK is not 36.' }
            if ($badging -cnotmatch "(?m)^application-label:'$([regex]::Escape($workshopName))'\r?$") {
                throw "APK app label did not match $workshopName from brand.json."
            }
            if ($badging -notmatch "leanback-launchable-activity:[^\r\n]*banner='[^']+'") {
                throw 'APK is missing its TV launcher activity or banner.'
            }
            if ($badging -match "uses-permission(?:-sdk-\d+)?: name='android.permission.INTERNET'") { throw 'APK unexpectedly requests the INTERNET permission.' }
            Write-Host $badging

            if ($env:BUNDLETOOL_JAR -and (Test-Path $env:BUNDLETOOL_JAR)) {
                Invoke-External 'java' @('-jar', $env:BUNDLETOOL_JAR, 'validate', "--bundle=$bundleTarget")
            } elseif (Get-Command bundletool -ErrorAction SilentlyContinue) {
                Invoke-External 'bundletool' @('validate', "--bundle=$bundleTarget")
            } else {
                Write-Warning 'bundletool is unavailable; skipped AAB validation.'
            }
        }
    }
} finally {
    Pop-Location
}
