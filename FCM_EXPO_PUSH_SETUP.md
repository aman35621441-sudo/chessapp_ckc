# Push Notifications (Expo Push + Android FCM) Setup Guide

The Chess Knight Club mobile app and backend (`worker/pushNotifications.ts`) are fully implemented to register device tokens, dispatch batches via the Expo Push API (`https://exp.host/--/api/v2/push/send`), maintain campaign delivery history, handle preferences, and sync an in-app notification inbox.

## One-Time Production Android Credentials Required (Not Stored in Git)
For background and closed-app notifications on standalone Android APKs:
1. Create a Firebase project for `in.chessknightclub.app` (Package Name must match `android.package` in `app.json`).
2. Download `google-services.json` from Firebase Console and place it at `CKC-Mobile-App-Fresh/google-services.json` (git-ignored) and reference `"googleServicesFile": "./google-services.json"` under `expo.android` in `app.json`.
3. Upload the FCM V1 Service Account JSON key into your Expo project (`eas credentials --platform android`) and configure `extra.eas.projectId` in `app.json` (or run `eas init`).
4. Without FCM credentials, in-app notification inbox delivery still works for 100% of users on sign-in and pull-to-refresh, and foreground local alerts continue to work cleanly.

## Cost Summary
- **Expo Push Service + Firebase Cloud Messaging (FCM)**: Free (`$0/month` unlimited standard push notifications).
- **Supabase + Cloudflare Workers**: Covered within existing CKC backend tier.
