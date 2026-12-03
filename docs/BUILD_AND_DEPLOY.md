# Chess Knight Club — Build, Configuration & Deployment Guide

## 1. Environment Configuration
1. Copy `.env.example` to `.env`:
   ```
   EXPO_PUBLIC_API_BASE_URL=https://www.chessknightclub.in
   EXPO_PUBLIC_CLUB_WEBSITE=https://www.chessknightclub.in
   EXPO_PUBLIC_SUPPORT_EMAIL=business@chessknightclub.in
   EXPO_PUBLIC_INSTAGRAM=@chessknightclub
   ```
2. Install dependencies:
   ```
   npm install
   ```

## 2. Local Development & Quality Checks
- **Start Metro / Expo Dev Server:** `npx expo start`
- **Android Emulator / USB Device:** `npx expo start --android`
- **Strict TypeScript Check:** `npm run typecheck`
- **ESLint Check (0 warnings):** `npm run lint`
- **Unit Test Suite:** `npm test`
- **Expo SDK Compatibility Check:** `npx expo-doctor`

## 3. EAS Build Profiles (`eas.json`)
- **Development Client (`development`):** Internal dev build with native Camera, Biometrics, SecureStore, Notifications, and Print.
- **Preview Android APK (`preview`):** Shareable `.apk` for club testing (`eas build --platform android --profile preview`).
- **Production Play Store Bundle (`production`):** `.aab` App Bundle (`eas build --platform android --profile production`).
  - Android Package: `in.chessknightclub.app`
  - Original Club Logo Icon: `./assets/icon.png` / `./assets/branding/ckc-logo.jpg`

> Signing keystores (`*.jks`, `*.keystore`, `*.p8`, `*.p12`, `*.key`) and `.env` are excluded from Git via `.gitignore` and must be managed securely through EAS Credentials / founder accounts.
