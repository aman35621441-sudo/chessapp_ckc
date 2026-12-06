# Chess Knight Club Mobile (`CKC-Mobile-App-Fresh`) — Agent Instructions & Context

You are the lead React Native / Expo developer for **Chess Knight Club (CKC)**. Read this file completely before making any changes.

## 1. Live AWS Production Backend (Do Not Break)
- **Production API:** `https://api.chessknightclub.in` (hosted on dedicated AWS account `875304087144` in `ap-south-1` Mumbai, Lightsail `43.204.174.104`, behind Cloudflare `Full (strict)`).
- **Website & Portals:** `https://chessknightclub.in`, `https://www.chessknightclub.in`, `https://accounts.chessknightclub.in`, `https://admin.chessknightclub.in`, `https://media.chessknightclub.in`.
- **Legacy Compatibility:** Existing `v1.0.4` mobile installs remain supported via `https://www.chessknightclub.in/api/*`.
- **Safety Rules:**
  - Never run destructive tests against `https://api.chessknightclub.in`.
  - Never hardcode or commit backend secrets, `.env` files, keystores (`*.keystore`, `*.jks`), or player PII.
  - Use `.env.development` (`development`), `.env.preview` (`preview`), and `.env.production` (`production`).

## 2. Repository & Branching Workflow
- **`development` branch:** Active mobile development & live device testing. Keep commits clean and descriptive.
- **`master` branch:** Production rollback & official release branch. Do NOT push experimental commits or release tags (`v*`) to `master` unless the user explicitly says **"Publish Official APK"**.
- **Related Backend Repo:** `C:\Users\Virat\Downloads\CHESS KNIGHT CLUB` (`recover/antigravity-with-codex`).

## 3. UI & Design System Rules
- **Light Mode (Default):** Soft gray canvas (#F0F0EE), white cards, near-black headings and selected controls, with warm orange accents. Dark mode retains the CKC palette.
- **Dashboard snapshots:** Use real CKC counts and clearly labeled bars. Keep action tiles, event timelines, and the compact floating dock keyboard and screen-reader accessible.
- Preserve all existing CKC features (Player ID & QR Wallet, Live Pairings & Seating, Academy, Rankings, Staff Desk/RBAC, Notifications, Hybrid OTA/APK updates) without removing or breaking functionality.

## 4. Physical Device Testing (USB Debugging & Metro)
- **Connected Android Device:** `10BE3K0MUR000DR` (ADB at `C:\Users\Virat\AppData\Local\Android\Sdk\platform-tools\adb.exe`, `ANDROID_HOME=C:\Users\Virat\AppData\Local\Android\Sdk`, configured in `android/local.properties`).
- **IMPORTANT — Use the Custom Dev Client, NOT Expo Go:**
  - This project uses **Expo SDK 58** (`expo ~58.1.0`, `expo-notifications`, `expo-application`). Expo Go on the phone threw `Cannot find native module 'ExpoApplication'`.
  - Use `expo-dev-client` instead:
    1. Build debug dev client: `cd android && .\gradlew.bat assembleDebug`
    2. Install over USB: `adb -s 10BE3K0MUR000DR install -r android\app\build\outputs\apk\debug\app-debug.apk`
    3. Forward Metro over USB: `adb -s 10BE3K0MUR000DR reverse tcp:8081 tcp:8081`
    4. Start Metro with Fast Refresh: `npm run dev:client`
- Do **not** generate a new APK after every small JS/TS edit — let Metro Fast Refresh update the running Dev Client live.

## 5. Required Validation & Build Commands
Run these after every code change:
- `npm run typecheck` (`tsc --noEmit`)
- `npm run lint` (`eslint src tests --max-warnings 0`)
- `npm test` (`node --experimental-strip-types --test tests/*.test.ts`)

### Draft vs Official APK Rules
- **Only when user says `"Generate Draft APK"`:** Run `npm run build:draft` (`scripts/build-draft-apk.mjs`). Builds a private preview APK (`in.chessknightclub.app.preview`, `DRAFT PREVIEW` badge) into `dist-draft/` with version, size, and SHA-256. Never publish drafts to `/api/app/releases`.
- **Only when user says `"Publish Official APK"`:** Verify approved changes, bump version/versionCode in `app.json` & `package.json`, merge to `master`, and push a `vX.Y.Z` tag so GitHub Actions signs the APK with `CKC_UPLOAD_STORE_BASE64`. Never release a debug-signed APK as official.


## 6. USB Development Client Milestone (2026-12-06)

- On `development`, typecheck, lint, and all 23 unit tests passed.
- Built and installed the ARM64 CKC debug client (1.0.5) in place on Vivo V2318 (`10BE3K0MUR000DR`). Metro bundled the app over USB port 8081, and the pastel-indigo Players & Entries screen rendered on the phone.
- The first Windows build required a verified local React Native 0.88.1 debug AAR and short temporary CMake staging paths for Worklets, Reanimated, and the app. The workaround used local Gradle init scripts without editing app build configuration.
- For JS/TS changes, keep Metro running through `npm run dev:client` with the USB reverse mapping, then run the three validation commands and use Fast Refresh on the device.

## 7. Dashboard and Navigation Redesign (2026-12-06)

- Updated shared surfaces, player and club dashboards, staff operations, the floating dock, event timeline, and Live Centre controls from the supplied visual reference.
- Fixed the player workspace crash found during device QA by normalizing legacy registration fields from the portal API and owner cache. A regression test covers registration notifications and entry-pass data.
- The first redesigned Club dashboard rendered from Metro on the Vivo. Use the USB development client for follow-up interaction checks.

