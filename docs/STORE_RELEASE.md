# Adventure Workshop — store release (software side)

Started 2026-11-28. Goal: ship Adventure Workshop as a standalone app on **Google Play**, **Amazon Appstore
(Fire tablets + Fire TV)** and the **Apple App Store (iPad)**, then **Steam**. This file covers what the
software must do. Accounts, store listings, ratings questionnaires and reviews are the user's part
(the checklist at the end lists what the build hands them).

## Architecture

```
apps/workshop  ──npm run build:store──►  dist-store/      (one offline web bundle, Workshop only)
                                            │
             ┌──────────────────────────────┼──────────────────────────────┐
             ▼                              ▼                              ▼
   native/ Capacitor 8 shell        native/ios (same shell)         desktop/ Electron
   android: AAB (Play)              Xcode archive (App Store)       Windows folder (SteamPipe)
            APK/AAB (Amazon)        built on a macOS CI runner      + steamworks.js
```

- **One web bundle, three shells.** The stores reject or flag apps that only show a website (Apple 4.2
  "minimum functionality", Play "must not merely provide a webview of a website"). The existing
  `android/` TV wrapper loads GitHub Pages, so it can't be the store build. Store shells bundle
  `dist-store/` inside the app and run fully offline.
- **Capacitor** for Android + iOS: one config, one plugin API, current Play/App Store toolchains, no native
  libraries of its own (so the Play 16 KB page-size rule is a plugin-by-plugin check, not a framework problem).
- **Electron** for Steam: ships its own Chromium, so WebGL/Web Audio/Gamepad behave exactly like the browser
  build. Tauri would use WebKitGTK on Linux/Steam Deck (weak WebGL). A Windows Electron build runs on Steam
  Deck through Proton. Steam wants a plain folder, not an installer.
- The existing `android/` TV wrapper stays as-is for the family's ONN box.

## Platform requirements that change the code

### All stores
- **Offline, self-contained.** No service worker, no PWA manifest, no `?dev=` scenes, no `window.__*` hooks,
  no launcher/hub exit, no swap to Adventure World, no Brain Racer/World assets.
- **No family names in the binary.** `shared/legacyProfiles.ts` holds real family names. It must not reach
  a store build.
- **Family sync off** in store builds (decided). With sync off,
  the app collects nothing, which keeps Apple's privacy label "Data Not Collected" and Play's Data safety
  form simple, and avoids COPPA questions for a kids app.
- **Parental gate** in front of the admin gear (Progress report, Profiles, Family sync, settings). Apple
  requires it for kids apps before links out, purchases and permission prompts. Play Families and Amazon
  kids apps expect the same. No links out of the app anywhere else.
- **Pause on background**: suspend audio and the game loop when the app is hidden, resume cleanly.
- **Saves**: WebView `localStorage` persists in Capacitor and Electron, but iOS can evict WebView storage
  under disk pressure. Store builds mirror saves into native storage (Capacitor Preferences on iOS/Android,
  a file in Electron `userData`, which Steam Auto-Cloud can sync).
- **Versioning**: one source (`package.json` version + a build number) feeds Android `versionCode`,
  iOS `CFBundleVersion`, and the Steam build description.
- Title says "Adventure Workshop" (no "(Beta)") in store builds.

### Google Play
- Upload format **AAB**, signed with an **upload key**. Play App Signing holds the real app key.
- **targetSdk 36** (Android 16) for new apps and updates from 2026-08-31. Set minSdk 24 or higher.
- **16 KB page size** support for anything targeting Android 15+ (since 2025-11-01). Pure Java/Kotlin plus
  a WebView passes. Check every Capacitor plugin we add (`zipalign -c -P 16`).
- **Families policy** (kids are a target audience): target-audience declaration, privacy policy URL, no
  non-certified ad/analytics SDKs, Data safety form.
- New personal developer accounts must run a **closed test with 12+ testers opted in for 14 days** before
  production access. That's the user's part, but plan two weeks for it.

### Amazon Appstore
- Since **2025-08-20** the Amazon Appstore exists only on **Fire tablets and Fire TV**. It's gone from other
  Android phones. Fire OS 7 = Android 9 (API 28), Fire OS 8 = Android 11 (API 30).
- Upload an **APK or AAB** (AAB support since 2022, `bundletool validate` first). Same package name as Play is fine.
- **Fire TV**: must work with the remote's D-pad and select/back, needs a leanback launcher intent and a
  320×180 banner, and must not require a touchscreen (`uses-feature android.hardware.touchscreen
  required="false"`). Back on the remote must not quit mid-game.
- Fire tablets' WebView is Chromium-based but may lag Chrome, so run the performance check on a real Fire tablet.
- (Vega OS, the newer Fire TV OS, needs a different VPKG app. Out of scope.)

### Apple App Store (iPad)
- Builds must use **Xcode 26 / iOS 26 SDK** (since 2026-04-28), deployment target **iOS 13+**
  (we'll use 15+ for WebGL/Web Audio sanity). **Xcode needs macOS.** No Mac here, so builds run on a
  **GitHub Actions macOS runner** (or Codemagic), with signing certificates and the App Store Connect API key
  stored as CI secrets. `npx cap add ios` and project edits work on Windows. Only building, signing and
  uploading need the Mac runner.
- **Audio**: every Workshop sound is Ogg Opus. WebKit's `decodeAudioData` support for Ogg Opus is
  unreliable on iOS. Ship an AAC (`.m4a`) copy and pick by capability (job S2).
- `PrivacyInfo.xcprivacy` privacy manifest, `ITSAppUsesNonExemptEncryption = NO`, iPad device family,
  landscape only, full screen, launch screen, a 1024×1024 icon without alpha.
- **Kids Category (guideline 1.3)**: parental gate, no third-party analytics/ads, no links out.

### Steam
- Electron app, **Windows x64** first; test on Steam Deck through Proton (1280×800: check the 40 px text rule
  still reads, full controller play, no keyboard-only screens).
- `steamworks.js` for the overlay and (optional) achievements. `steam_appid.txt` only in dev builds.
- Upload with **SteamPipe** (`steamcmd` + an `app_build.vdf` / depot script). Steam Auto-Cloud on the save file.
- Electron: load the bundle through a custom `app://` protocol (not `file://`), `contextIsolation` on,
  no Node in the renderer, fullscreen by default, F11/Alt+Enter toggles.

## Build outputs

| Command | Output | For |
|---|---|---|
| `npm run build:store` | `dist-store/` | input to every shell below |
| `npm run android:release` | `native/android/.../app-release.aab` + `.apk` | Play (AAB), Amazon (APK or AAB) |
| CI workflow `ios-release` | `.ipa` uploaded to TestFlight | App Store |
| `npm run desktop:dist` | `desktop/out/AdventureWorkshop-win32-x64/` | SteamPipe depot |

## Local play server

Run `npm run play` to start both versions with hot reload.

| URL | Version |
|---|---|
| http://localhost:5192/ | Web launcher with Brain Racer, Adventure Workshop, and Adventure World |
| http://localhost:5193/ | Store Workshop with a ` · store` title stamp and a parental gate on the gear |

The store version opens Workshop directly and disables World swap, family sync by default, `?dev=` scenes,
and service worker registration. In the browser it uses the web host for exit and saves.

- `npm run play -- --web` or `npm run play -- --store` starts just that version.
- `npm run play -- --built` builds and previews `dist/` and `dist-store/` on the same ports. Combine it with
  `--store` to preview only the bundle packaged in the APK.
- `npm run play -- --host` also prints LAN URLs for tablets on the same Wi-Fi. Ctrl+C stops the servers.
- `npm run e2e:all` runs the web suite and the store smoke check. `npm run e2e:store` builds and checks just
  the store bundle. `npm run e2e` still accepts Playwright options and spec paths for the web suite.

## Jobs (division of labor)

Claude (Opus) owns this doc, the specs, reviews, merges and the open decisions with the user. A Haiku
sub-agent runs the e2e and screenshot checks. Codex implements. Each job gets its own worktree and branch from `dev`.

| Job | What | Depends on | Status |
|---|---|---|---|
| **S1** | `build:store`: Workshop-only offline bundle, store flags (no SW, hub, world swap, dev hooks, legacy names, Beta), `platform/` seam | — | done (merged 2026-11-28) |
| **S2** | AAC `.m4a` copies of Workshop audio + loader picks a playable format | — | **parked** (WIP commit on codex/s2) |
| **S3** | Capacitor Android shell: AAB/APK, targetSdk 36, Fire TV leanback + D-pad/back, immersive landscape, pause/resume, new upload key | S1 | done (merged 2026-11-28) |
| **S4** | Store compliance in-game: parental gate on the admin gear, background pause, native save mirror via `platform/` | S1 | done (merged 2026-11-28) |
| **S5** | Capacitor iOS project (iPad, landscape, privacy manifest) + GitHub Actions macOS build → TestFlight (unsigned first, signing via secrets) | S1, S2, S3 | **parked** |
| **S6** | Electron Steam build: `app://` protocol, fullscreen, steamworks.js, save file in userData, Windows folder output, SteamPipe scripts | S1, S4 | **later** |
| **S7** | Dino icon candidates, promo art, and screenshot/video conversion | S1 | Candidates ready. Launcher choice and gameplay captures pending. |
| **S8** | Local side-by-side web and store play servers, build stamp, and store smoke check | S1, S4 | implemented |

**Priority (user, 2026-11-28): Android + Amazon first.** Keep iOS in mind (no Android-only shortcuts in the
shared code, keep the `platform/` seam generic) but spend tokens only on S1, S3, S4, S7 for now. Order:
S1 → S3 + S4 in parallel → S7 (Play/Amazon sizes only). iPad (S2, S5) and Steam (S6) wait.

## Decisions (user, 2026-11-28)
1. **App ID / bundle ID: `com.osomoore.adventureworkshop`** on every store (permanent).
2. **Family sync off** in store builds for v1. The app collects no data.
3. **iOS builds on a GitHub Actions macOS runner**, uploading to TestFlight.
4. **Paid up front, no in-app purchases, no ads.**

## What the build hands the user for the store consoles
- Signed AAB/APK, TestFlight build, Steam depot folder.
- Icons: 512×512 (Play), 1024×1024 (Apple, no alpha), Fire TV 320×180 banner, Steam capsule source art.
- Screenshots at Play / Amazon / iPad 13" (2064×2752 landscape = 2752×2064) / Steam 1920×1080 sizes (S7).
- Privacy statement text matching what the app does (no data collected, if sync stays off).
- Upload keystore location + backup reminder (Play App Signing keeps the app key; lose the upload key and
  you file a reset with Google; Amazon has no such reset).

## Store media

To rename the game, edit [brand.json](../brand.json), run `npm run store:art`, refresh the installed TV banner with `powershell -NoProfile -ExecutionPolicy Bypass -File native/make-icons.ps1 -BannerOnly` (add `-Candidate A` or `-Candidate B` if selected), then run `npm run android:sync`.

For the Amazon Fire tablet listing, use a **512×512** and a **114×114** transparent PNG icon
and **3–10 screenshots**. Use **1920×1080 PNG** for this release. The **1024×500** promotional image
and preview video are optional on Amazon. [Amazon listing assets](https://developer.amazon.com/docs/app-submission/add-store-listing-information)

For Google Play, use the **512×512** icon and the opaque **1024×500** promo as the feature graphic.
Play takes a YouTube URL for an optional preview video. The **320×180** TV banner here is for the
installed app launcher. The Android TV Play listing asks for a separate **1280×720** banner.
[Google Play preview assets](https://support.google.com/googleplay/android-developer/answer/9866151)

Run from the checkout root with Microsoft Edge installed. Video conversion also requires FFmpeg on PATH.
On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

```powershell
npm run store:art
npm run store:shots -- <captureDir> <outputDir>
npm run store:video -- <captureVideo> <output.mp4>
npm run store:video -- <captureVideo> <output.mp4> --720p
```

- `store:art` uses the dev scene at `/workshop.html?dev=StoreArt` and closes its Vite server on port
  **5317** after export. Find both sizes of `icon-A-fullbody` and `icon-B-closeup` in
  [native/art/store](../native/art/store/). For Fire tablet, use the files ending in `-transparent.png`.
  The same folder contains `promo-1024x500.png` and `tv-banner-candidate-320x180.png`.
- `store:shots` reads PNG and JPG/JPEG captures from a folder and writes 1920×1080 PNGs to a separate
  folder. It center-crops captures within 6% of 16:9 and fits the rest over a blurred, dimmed copy.
- `store:video` writes an H.264 MP4 with optional AAC audio at 1080p by default. Use `--720p` for 720p.
  Choose a new output filename if the previous export still exists.

After choosing an icon, run the command below with `A` for full body or `B` for close-up.
It writes the legacy and adaptive launcher icons and the TV banner into the Android resources,
reading the candidate PNGs directly from `native/art/store/`.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File native/make-icons.ps1 -Candidate A
```

## Sources (looked up 2026-11-28)
- Play target API: https://developer.android.com/google/play/requirements/target-sdk ·
  https://support.google.com/googleplay/android-developer/answer/11926878
- Play 16 KB pages: https://developer.android.com/guide/practices/page-sizes · Capacitor note:
  https://capawesome.io/blog/support-16kb-page-sizes-with-capacitor/
- Play closed testing (12 testers / 14 days): https://support.google.com/googleplay/android-developer/answer/14151465
- Play Families / WebView rule / Data safety: https://support.google.com/googleplay/android-developer/answer/9893335 ·
  https://support.google.com/googleplay/android-developer/answer/10787469
- Amazon formats: https://developer.amazon.com/docs/app-submission/app-bundles.html ·
  https://developer.amazon.com/docs/app-submission/presubmission-checklist.html
- Amazon Appstore leaves non-Fire Android: https://developer.amazon.com/apps-and-games/blogs/2025/02/upcoming-changes-to-amazon-appstore-for-android-devices-and-coins-program
- Apple SDK minimums: https://developer.apple.com/news/upcoming-requirements/
- Apple guidelines (1.3 Kids, 4.2, 5.1.4) + parental gates: https://developer.apple.com/app-store/review/guidelines/ ·
  https://developer.apple.com/app-store/parental-gates/
- WebKit Opus status: https://bugs.webkit.org/show_bug.cgi?id=183852 · https://caniuse.com/opus
- Electron + Steam: https://phaser.io/news/2025/03/publishing-web-games-on-steam-with-electron ·
  https://www.npmjs.com/package/steamworks.js
