# Quiz Cruisers for Amazon Appstore

Quiz Cruisers is the offline Android release of Brain Racer, with its own app ID, signing key and store assets. The package ID is `com.osomoore.quizcruisers`. Release version and version code are in [version.json](version.json).

## Build on Windows

Use Node 24, JDK 21, Gradle 8.14.3, Android SDK Platform 36, and Build Tools 36.0.0. The build uses the installed Capacitor dependencies from `npm ci`. Toolchain locations default to `C:\Users\osomo\AndroidDev`. To override them, set `JAVA_HOME`, `QUIZ_CRUISERS_GRADLE` and `ANDROID_SDK_ROOT`.

```powershell
npm.cmd run build:quiz-cruisers
npm.cmd run android:quiz-cruisers:sync
npm.cmd run android:quiz-cruisers:debug
npm.cmd run android:quiz-cruisers:release
```

The native commands rebuild and sync the web bundle as needed. A release writes `out/QuizCruisers-<version>-<code>.apk`, verifies its APK signature and ZIP alignment, and checks the app label, package, version, SDK, TV launcher and absence of Internet permission. Increment the version code before every new upload.

The upload key and matching properties file default to `quiz-cruisers-upload.jks` and `quiz-cruisers-upload.properties` in `AndroidDev`. Back up both files securely. Set `QUIZ_CRUISERS_SIGNING_PROPERTIES` to use another location for the same signing pair.

## Store package

| Console field | Source |
| --- | --- |
| Title, description, features, search terms, tester instructions | [Amazon listing copy](listing/amazon-listing.md) |
| Privacy policy | [Privacy policy draft](listing/privacy-policy.md) |
| Fire tablet icons | `art/icon-quiz-cruisers-114-transparent.png` and `art/icon-quiz-cruisers-512-transparent.png` |
| Optional tablet promo | `art/promo-1024x500.png` |
| Fire TV listing icon and background | `art/tv-icon-1280x720.png` and `art/tv-background-1920x1080.png` |
| Fire tablet and Fire TV screenshots | `out/listing/fire-tablet` and `out/listing/fire-tv`, respectively |
| 320?180 installed TV banner | Bundled in the APK |

Use the PNGs in each screenshot folder for the corresponding device type. The listing captures come from the standalone browser build with touch and remote-style input. [Amazon listing asset requirements](https://developer.amazon.com/docs/app-submission/add-store-listing-information)

The APK targets Fire OS devices supported by the Android manifest. Vega OS uses a different package format. Check the Amazon console's supported device list after uploading, then complete pricing, content rating and privacy fields. Confirm rights and attribution for the included Junior Bible Quiz corpus before publishing. [Amazon device filtering](https://developer.amazon.com/docs/app-submission/device-filtering-and-compatibility.html) ? [JBQ source and NLT credit](../../data/jbq/FIXES.md)

## Device acceptance

1. Install the signed APK on a Fire tablet and a Fire OS TV device. Launch offline, create a profile, start City, drive, and answer a question.
2. On Fire tablet, check touch steering, answer taps and the grown-ups settings gear.
3. On Fire TV, check remote Select and Back, D-pad driving and answering, and simultaneous input with Bluetooth gamepads.
4. Background and resume on both devices. Relaunch to verify local profiles and progress persist. Check sound and performance during a race.

`npm.cmd run android:quiz-cruisers:debug -- -Install` installs and launches the debug APK on a connected ADB device. For store acceptance, use the signed release APK.
