[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Sync', 'Debug', 'Release')]
    [string] $Mode,
    [switch] $Install
)
$ErrorActionPreference = 'Stop'
$nativeRoot = $PSScriptRoot
$repoRoot = Split-Path -Parent (Split-Path -Parent $nativeRoot)
$androidRoot = Join-Path $nativeRoot 'android'
$version = Get-Content -LiteralPath (Join-Path $nativeRoot 'version.json') -Raw | ConvertFrom-Json
$outputDir = Join-Path $nativeRoot 'out'
$appId = 'com.osomoore.quizcruisers'
$label = 'Quiz Cruisers'
$defaultGradle = 'C:\Users\osomo\AndroidDev\gradle-8.14.3\bin\gradle.bat'
$ErrorActionPreference = 'Stop'

function Invoke-External([string] $Program, [string[]] $Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}
function Get-GradlePath {
    if ($env:QUIZ_CRUISERS_GRADLE) { return $env:QUIZ_CRUISERS_GRADLE }
    if ($env:GRADLE_HOME) { return (Join-Path $env:GRADLE_HOME 'bin\gradle.bat') }
    return $defaultGradle
}
function Set-Java21 {
    $javaHome = $env:JAVA_HOME
    $valid = $false
    if ($javaHome -and (Test-Path (Join-Path $javaHome 'bin\java.exe'))) {
        $versionText = (& (Join-Path $javaHome 'bin\java.exe') --version | Out-String)
        $valid = $LASTEXITCODE -eq 0 -and $versionText -match '(?im)^(openjdk|java) 21\.'
    }
    if (-not $valid) {
        $jdkRoot = 'C:\Users\osomo\AndroidDev\temurin-21'
        $javaExe = Get-ChildItem -LiteralPath $jdkRoot -Filter 'java.exe' -File -Recurse -ErrorAction SilentlyContinue |
            Where-Object { $_.Directory.Name -eq 'bin' } | Select-Object -First 1
        if (-not $javaExe) { throw "Temurin JDK 21 not found under $jdkRoot; set JAVA_HOME." }
        $javaHome = Split-Path -Parent $javaExe.Directory.FullName
        $env:JAVA_HOME = $javaHome
    }
    $env:Path = "$(Join-Path $javaHome 'bin');$env:Path"
    $versionText = (& (Join-Path $javaHome 'bin\java.exe') --version | Out-String)
    if ($LASTEXITCODE -ne 0 -or $versionText -notmatch '(?im)^(openjdk|java) 21\.') { throw 'JDK 21 is required.' }
}
function Get-AndroidSdk {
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
    $builder = New-Object Text.StringBuilder
    foreach ($byte in $bytes) { [void]$builder.Append($alphabet[[int]$byte % $alphabet.Length]) }
    return $builder.ToString()
}
function Ensure-UploadKey {
    $propsPath = if ($env:QUIZ_CRUISERS_SIGNING_PROPERTIES) { $env:QUIZ_CRUISERS_SIGNING_PROPERTIES } else { 'C:\Users\osomo\AndroidDev\quiz-cruisers-upload.properties' }
    $propsPath = [IO.Path]::GetFullPath($propsPath)
    $propsDir = Split-Path -Parent $propsPath
    New-Item -ItemType Directory -Force -Path $propsDir | Out-Null
    if (-not (Test-Path -LiteralPath $propsPath)) {
        $keyPath = Join-Path $propsDir 'quiz-cruisers-upload.jks'
        if (Test-Path -LiteralPath $keyPath) { throw "Signing keystore exists but properties are missing: $propsPath. Restore the matching properties file." }
        $password = New-RandomPassword
        $env:QC_KEY_PASSWORD = $password
        try {
            Invoke-External 'keytool' @('-genkeypair','-keystore',$keyPath,'-storetype','JKS','-storepass:env','QC_KEY_PASSWORD','-keypass:env','QC_KEY_PASSWORD','-alias','upload','-keyalg','RSA','-keysize','2048','-validity','10000','-dname','CN=Quiz Cruisers, OU=Apps, O=Osomoore, C=US')
        } finally { Remove-Item Env:QC_KEY_PASSWORD -ErrorAction SilentlyContinue }
        $props = @("storeFile=$($keyPath.Replace('\','/'))", "storePassword=$password", 'keyAlias=upload', "keyPassword=$password")
        [IO.File]::WriteAllLines($propsPath, $props, [Text.UTF8Encoding]::new($false))
        Write-Host "Created Quiz Cruisers signing files at $propsPath; back up both files securely outside the repository."
    }
    $values = @{}
    foreach ($line in [IO.File]::ReadAllLines($propsPath)) { if ($line -match '^\s*([^#!\s][^=:#\s]*)\s*[=:]\s*(.*?)\s*$') { $values[$Matches[1]] = $Matches[2] } }
    foreach ($key in @('storeFile','storePassword','keyAlias','keyPassword')) { if (-not $values.ContainsKey($key) -or -not $values[$key]) { throw "Signing properties must include $key." } }
    $keyFile = $values.storeFile
    if (-not [IO.Path]::IsPathRooted($keyFile)) { $keyFile = Join-Path $propsDir $keyFile }
    if (-not (Test-Path -LiteralPath $keyFile)) { throw "The upload keystore referenced by $propsPath is missing; restore the matching backup." }
    $env:QUIZ_CRUISERS_SIGNING_PROPERTIES = $propsPath
}
function Initialize-Build([switch] $ForRelease, [switch] $ForInstall) {
    Set-Java21
    $sdk = Get-AndroidSdk
    foreach ($rel in @('platforms\android-36\android.jar','build-tools\36.0.0\aapt.exe')) {
        if (-not (Test-Path (Join-Path $sdk $rel))) { throw "Android SDK component missing: $rel under $sdk." }
    }
    if ($ForRelease) { foreach ($tool in @('zipalign.exe','apksigner.bat')) { if (-not (Test-Path (Join-Path $sdk "build-tools\36.0.0\$tool"))) { throw "Build Tools 36.0.0 is missing $tool." } } }
    if ($ForInstall -and -not (Test-Path (Join-Path $sdk 'platform-tools\adb.exe'))) { throw 'ADB is missing from the Android SDK.' }
    $gradle = Get-GradlePath
    if (-not (Test-Path -LiteralPath $gradle)) { throw "Gradle 8.14.3 not found at '$gradle'; set QUIZ_CRUISERS_GRADLE." }
    return $gradle
}
function Invoke-Sync {
    $capCli = Join-Path $repoRoot 'node_modules\.bin\cap.cmd'
    if (-not (Test-Path -LiteralPath $capCli)) { throw 'Capacitor CLI missing from node_modules; run npm ci.' }
    $env:QUIZ_CRUISERS_BUILD = '1'
    try {
        Invoke-External 'npm.cmd' @('run','build:quiz-cruisers')
        if (-not (Test-Path (Join-Path $repoRoot 'dist-quiz-cruisers\index.html'))) { throw 'Quiz Cruisers web build did not create dist-quiz-cruisers/index.html.' }
        Invoke-External $capCli @('sync','android')
    } finally { Remove-Item Env:QUIZ_CRUISERS_BUILD -ErrorAction SilentlyContinue }
}
if (-not $version.versionName -or [int]$version.versionCode -lt 1) { throw 'version.json needs versionName and a positive versionCode.' }
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
Push-Location $repoRoot
try {
    if ($Mode -eq 'Sync') { Invoke-Sync; return }
    Invoke-Sync
    if (-not (Test-Path -LiteralPath $androidRoot)) { throw "Quiz Cruisers Android project missing: $androidRoot" }
    if ($Mode -eq 'Debug') {
        $gradle = Initialize-Build -ForInstall:$Install
        Invoke-External $gradle @('-p',$androidRoot,':app:assembleDebug')
        $debugApk = Join-Path $androidRoot 'app\build\outputs\apk\debug\app-debug.apk'
        $debugTarget = Join-Path $outputDir "QuizCruisers-$($version.versionName)-$($version.versionCode)-debug.apk"
        Copy-Item -LiteralPath $debugApk -Destination $debugTarget -Force
        if ($Install) {
            $adb = Join-Path (Get-AndroidSdk) 'platform-tools\adb.exe'
            Invoke-External $adb @('install','-r',$debugTarget)
            Invoke-External $adb @('shell','monkey','-p',$appId,'1')
        }
        Write-Host "APK: $debugTarget"
        return
    }
    $gradle = Initialize-Build -ForRelease
    Ensure-UploadKey
    Invoke-External $gradle @('-p',$androidRoot,':app:assembleRelease')
    $apk = Join-Path $androidRoot 'app\build\outputs\apk\release\app-release.apk'
    $target = Join-Path $outputDir "QuizCruisers-$($version.versionName)-$($version.versionCode).apk"
    $sdk = Get-AndroidSdk
    $tools = Join-Path $sdk 'build-tools\36.0.0'
    Invoke-External (Join-Path $tools 'zipalign.exe') @('-c','-P','16','4',$apk)
    Invoke-External (Join-Path $tools 'apksigner.bat') @('verify','--verbose','--print-certs',$apk)
    $badging = & (Join-Path $tools 'aapt.exe') dump badging $apk 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "aapt badging failed: $badging" }
    if ($badging -notmatch "package: name='$appId' versionCode='$($version.versionCode)' versionName='$([regex]::Escape($version.versionName))'") { throw "APK identity/version mismatch: $badging" }
    if ($badging -notmatch "targetSdkVersion:'36'") { throw 'APK target SDK is not 36.' }
    if ($badging -cnotmatch "(?m)^application-label:'$([regex]::Escape($label))'\r?$") { throw 'APK app label is not Quiz Cruisers.' }
    if ($badging -notmatch "leanback-launchable-activity:[^\r\n]*banner='[^']+'") { throw 'APK is missing its TV launcher activity or banner.' }
    if ($badging -match "uses-permission(?:-sdk-\d+)?: name='android.permission.INTERNET'") { throw 'APK unexpectedly requests INTERNET access.' }
    Copy-Item -LiteralPath $apk -Destination $target -Force
    Write-Host $badging
    Write-Host "APK: $target"
} finally { Pop-Location }
