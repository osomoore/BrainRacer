# Adventure Workshop Android builds

Adventure Workshop uses the Android app ID `com.osomoore.adventureworkshop`. The Capacitor project lives in `native/android` and writes release artifacts to the gitignored `native/out/` directory.

## Toolchain setup (Windows)

Install Node.js 24. Android Studio is optional when using the command-line tools below. Capacitor 8 supports Android API 24 and newer. The native template used here is Capacitor 8.6.3 with Temurin JDK 21, Gradle 8.14.3, Android Gradle Plugin 8.13.0, compile/target SDK 36, and Build Tools 36.0.0.

Download and extract Temurin JDK 21 and Gradle 8.14.3 outside the repository. These commands install Temurin's current JDK 21 GA release and the exact Gradle release used by the build:

```powershell
$tools = 'C:\Users\osomo\AndroidDev'
New-Item -ItemType Directory -Force $tools | Out-Null
$jdkZip = Join-Path $env:TEMP 'temurin-21.zip'
Invoke-WebRequest 'https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse' -OutFile $jdkZip
$jdkArchive = Join-Path $tools 'temurin-21'
New-Item -ItemType Directory -Force $jdkArchive | Out-Null
Expand-Archive -LiteralPath $jdkZip -DestinationPath $jdkArchive -Force
$env:JAVA_HOME = (Get-ChildItem $jdkArchive -Directory | Select-Object -First 1).FullName
$env:Path = "$env:JAVA_HOME\bin;$env:Path"

$gradleZip = Join-Path $env:TEMP 'gradle-8.14.3-bin.zip'
Invoke-WebRequest 'https://services.gradle.org/distributions/gradle-8.14.3-bin.zip' -OutFile $gradleZip
Expand-Archive -LiteralPath $gradleZip -DestinationPath $tools -Force
java -version
& "$tools\gradle-8.14.3\bin\gradle.bat" --version
```

The SDK is installed at `C:\Users\osomo\AndroidDev\sdk` and already has command-line tools. If setting it up on another machine, install **Android SDK Command-line Tools (latest)** first, then set the SDK environment variables and install the exact packages:

```powershell
$sdk = 'C:\Users\osomo\AndroidDev\sdk'
$env:ANDROID_SDK_ROOT = $sdk
$env:ANDROID_HOME = $sdk
$sdkmanager = Join-Path $sdk 'cmdline-tools\latest\bin\sdkmanager.bat'
& $sdkmanager --licenses
& $sdkmanager 'platform-tools' 'platforms;android-36' 'build-tools;36.0.0'
```

The build script calls `C:\Users\osomo\AndroidDev\gradle-8.14.3\bin\gradle.bat` by default. To use another Gradle install, set `ADVENTURE_WORKSHOP_GRADLE` to its `gradle.bat` path or set `GRADLE_HOME` to its root.

The Capacitor core, CLI, and Android runtime are pinned to 8.6.3. The App and Preferences plugins have their own 8.x versions. Run the lock-only update from the S3 worktree to resolve the new dependencies. Build from a separate copy with an independent dependency installation to preserve the S3 worktree's `node_modules` junction.

```powershell
npm.cmd install --package-lock-only
if ($LASTEXITCODE -ne 0) { throw 'Could not update the package lock.' }
$source = (Get-Location).Path
$stage = Join-Path $env:TEMP "brainracer-s3-build-$PID"
robocopy $source $stage /E /XD node_modules .git .worktrees dist dist-store out build .gradle .vite-cache test-results playwright-report /XF .git .env /NFL /NDL /NJH /NJS
if ($LASTEXITCODE -ge 8) { throw 'Could not copy the build checkout.' }
Set-Location $stage
npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw 'Could not install dependencies.' }
```

Run `npm.cmd run android:sync` to rebuild the store web bundle and synchronize Android assets and plugins after configuration changes.

## Build and install

```powershell
npm.cmd run android:sync
npm.cmd run android:debug
npm.cmd run android:debug -- -Install
npm.cmd run android:release
```

Debug and release both build the store web bundle and run Capacitor sync first. The debug install option uses the configured SDK's `adb.exe` to install and launch the app. For a Fire TV, enable ADB debugging in developer options, then connect over the network:

```powershell
& 'C:\Users\osomo\AndroidDev\sdk\platform-tools\adb.exe' connect FIRE_TV_IP:5555
& 'C:\Users\osomo\AndroidDev\sdk\platform-tools\adb.exe' devices
npm run android:debug -- -Install
```

For an Android phone or Fire tablet connected over USB, enable USB debugging, connect the cable, approve the device prompt, and use:

```powershell
& 'C:\Users\osomo\AndroidDev\sdk\platform-tools\adb.exe' devices
npm run android:debug -- -Install
```

Release builds produce a signed AAB and APK in `native/out/` of the build checkout. The script checks 16 KB alignment with `zipalign`, verifies the APK signature with `apksigner`, and checks app ID, version, target SDK, TV launcher and banner, and absence of `INTERNET` with `aapt dump badging`. Set `BUNDLETOOL_JAR` to validate the AAB when `bundletool` is absent from `PATH`.

To regenerate the launcher icons and 320×180 TV banner from [the source art](art/workshop-source.png), run `powershell -ExecutionPolicy Bypass -File native/make-icons.ps1` from the repository root.

On a Fire OS 7 device, install the APK and launch it with the device offline. Check that the title loads from the bundle, remote arrows and Select can join and select a profile, and remote Back and gamepad B navigate the Workshop before exiting at the idle title. On a Fire tablet or phone, check landscape in both directions and launch again after backgrounding.

## Upload signing key and versions

The first release run looks for `C:\Users\osomo\AndroidDev\adventureworkshop-upload.properties`. If the properties file and keystore are both absent, the script generates a password and creates both files in that folder. Back up the properties file and `adventureworkshop-upload.jks` securely outside Git. To keep them elsewhere, set `ADVENTURE_WORKSHOP_SIGNING_PROPERTIES` to the properties file path. Set `storeFile`, `storePassword`, `keyAlias`, and `keyPassword` in that file. Use an absolute `storeFile` path or one relative to the properties file. Restore the matching backup if either file goes missing.

Increment `versionCode` for every upload and update `versionName` in [version.json](version.json). Rebuild with `npm run android:release`. The output names include both values, for example `AdventureWorkshop-1.0.0-1.aab` and `AdventureWorkshop-1.0.0-1.apk`.

## Store upload

Set the listing price in each store console. Upload the signed `.aab` to Google Play Console with Play App Signing. Amazon Appstore accepts the signed APK or AAB for Fire OS tablets and Fire TV. Fire TV models that run Vega OS require a separate package.

### References

- [Capacitor Android setup](https://capacitorjs.com/docs/getting-started/environment-setup)
- [Android SDK Build Tools](https://developer.android.com/tools/releases/build-tools)
- [Amazon Appstore submission](https://developer.amazon.com/docs/app-submission/submitting-apps-to-amazon-appstore)
