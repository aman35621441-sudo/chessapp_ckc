# Chess Knight Club (CKC) — Application Update Management Guide

**Package ID:** `in.chessknightclub.app`
**Tagline:** THINK. COMPETE. CONQUER.
**Distribution Modes:** Hybrid (Expo EAS OTA + Signed APK + Play Store Ready)

---

## 1. Choosing Between OTA Update vs. Signed APK Release

| What Changed? | Mechanism | Runtime Version Bump? | Android Version Code Bump? |
| --- | --- | --- | --- |
| UI tweaks, screens, copy, API mappings, JS bugfixes, TypeScript logic | **Expo EAS OTA** | No (keep matching `appVersion`) | No |
| New/upgraded native Expo module, `AndroidManifest.xml` permission, Gradle/SDK/icon changes | **Signed APK / AAB** | Yes (bump `expo.version`) | Yes (+1 `versionCode`) |

> **Safety Rule:** Never push native-breaking JS changes over OTA to binaries on a lower `runtimeVersion`. CKC enforces `runtimeVersion: { policy: "appVersion" }` in `app.json` and checks compatibility inside `evaluateHybridUpdate()`.

---

## 2. Publishing an OTA Update (Preview -> Production)

1. Verify clean code locally:
   ```powershell
   npx tsc --noEmit
   npm run lint
   npm test
   ```
2. Publish first to the **preview** EAS channel:
   ```powershell
   npx eas update --channel preview --message "Short description of JS update"
   ```
3. Verify on a preview build on Android hardware (`Preview` channel) via **Settings -> About Application -> Check for Updates**.
4. Promote to **production**:
   ```powershell
   npx eas update --channel production --message "Production release notes"
   ```
5. Optionally register the EAS update group ID in **Super Admin -> App Management** (`ota` or `hybrid`) to display formatted "What's New" notes, enforce minimum versions, or set staged rollout percentages (`0-100%`).

---

## 3. Building & Publishing a Signed Release APK

1. Increment versions consistently in **three** places before tagging:
   - `app.json` -> `expo.version` & `expo.android.versionCode`
   - `package.json` -> `version`
   - `android/app/build.gradle` -> `defaultConfig.versionCode` & `defaultConfig.versionName`
2. Configure production signing keystore credentials in your environment or GitHub Secrets:
   - `CKC_UPLOAD_STORE_FILE` (or `CKC_UPLOAD_STORE_BASE64` in CI)
   - `CKC_UPLOAD_STORE_PASSWORD`
   - `CKC_UPLOAD_KEY_ALIAS`
   - `CKC_UPLOAD_KEY_PASSWORD`
   > **Critical Signing Key Rule:** Always sign updates with the **same keystore certificate** used for the installed APK (`in.chessknightclub.app`). Changing the certificate forces users to uninstall and wipe local storage.
3. Build locally on Windows via:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\release-apk.ps1 -Version "1.0.2" -VersionCode 3
   ```
   Or trigger **GitHub Actions -> CKC Mobile Release Pipeline** (`release.yml`) with a `v*` tag or manual `workflow_dispatch`.
4. Note the printed **exact byte size** and **SHA-256 hex digest**.
5. Open **Website Super Admin (`role === 'admin'`) -> System -> App Management**:
   - Click **Create New App Release**, enter version, build code, runtime version, and release notes.
   - Upload the `.apk` (up to 50 MB directly to Cloudflare R2 / Supabase Storage) OR paste the verified `https://` GitHub Release / R2 download URL + SHA-256 checksum.
   - Click **Verify Artifact** (backend runs live HTTPS `HEAD`/`Range` check and records `verifiedAt`).
   - Click **Publish Preview** to verify on test phones, then **Publish Live**.

---

## 4. In-App Update Behavior & Active-Flow Protection

- **Automatic Checks:** Runs silently on cold startup (non-blocking if offline) and on foreground resume (throttled to every 5 minutes), plus manual triggers in **Profile / Staff Settings -> About Application -> Check for Updates**.
- **Active-Flow Protection (`useAppActivityStore`):** In-flight tournament registrations, player sign-ups, payment steps, and staff Swiss result entry/round publishing suppress automatic OTA reloads (`pendingOtaReady = true`) until the active flow finishes cleanly.
- **APK Installation:** Downloads over HTTPS to cache, computes/compares SHA-256 digest when provided, and invokes Android's official `ACTION_INSTALL_PACKAGE` / `VIEW` confirmation prompt via `expo-intent-launcher` (`REQUEST_INSTALL_PACKAGES`). Never bypasses OS security dialogs.
- **Maintenance Lock:** Super Admin can enable Mobile Maintenance Mode from App Management to display a branded lock screen during backend migrations without shipping a new app binary.

---

## 5. Rollback & Withdrawal Procedures

- **Broken OTA Update:** Run `eas update:republish --group <last-good-group-id> --channel production` (or roll back in **App Management**).
- **Broken APK Release:** Open **App Management**, click **Withdraw** to stop new prompts immediately, or click **Rollback** with a prior verified release selected to restore it cleanly. All actions write immutable entries to `audit_logs`.

---

## 6. Current Environment Status & Pre-Launch Blockers

Before enabling live production OTA & public database tracking, complete these founder-owned actions:

1. **Apply Approved Supabase Migration:** Review and execute `CHESS KNIGHT CLUB/supabase/migrations/20261203_app_releases.sql` against production Supabase (`ghplyqodvgvpvxqanerw`). Until applied, the Cloudflare Worker safely stores releases in `site_settings` (`app_releases_registry_v1`).
2. **Deploy Updated Worker (`CHESS KNIGHT CLUB`):** Review changes in `worker/appReleases.ts`, `worker/admin.ts`, `worker/index.ts`, and `src/components/admin/AdminAppReleasesView.tsx`, then run `npm run deploy` / `wrangler deploy`.
3. **Host APK Artifacts (Choose One):**
   - **Cloudflare R2 (Recommended):** Enable R2 in Cloudflare Dashboard for account `2159325597a03dc86918ff2504e8afa2`, create bucket `ckc-app-releases`, bind `CKC_RELEASES_BUCKET` in `wrangler.jsonc`, and optionally set `R2_PUBLIC_BASE_URL`.
   - **Supabase Storage / GitHub Releases:** Worker falls back automatically to Supabase Storage bucket `ckc-app-releases` (for <= 50 MB APKs) or any verified `https://` GitHub Release / CDN URL.
4. **Expo EAS & GitHub CI Secrets:** Log in with `npx eas login`, link project ID in `app.json` (`extra.eas.projectId`), and configure `EXPO_TOKEN` + upload keystore secrets (`CKC_UPLOAD_STORE_BASE64`, `CKC_UPLOAD_STORE_PASSWORD`, `CKC_UPLOAD_KEY_ALIAS`, `CKC_UPLOAD_KEY_PASSWORD`) in GitHub Repository Settings -> Secrets.
