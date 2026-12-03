# Chess Knight Club — Mobile Application Security Review

- **Project Path:** `CKC-Mobile-App-Fresh`
- **Package ID:** `in.chessknightclub.app`
- **Review Scope:** Static architecture, client storage, RBAC, QR payloads, payment boundaries, and API client (`src/`).

---

## 1. Authentication & Token Storage
- Auth JWTs returned by `/api/auth/login` and `/api/auth/register` are persisted exclusively via `expo-secure-store` (`src/services/apiClient.ts`, key `ckc.auth_jwt.v1`), never written to `AsyncStorage` or console logs.
- Every authenticated API request passes `Authorization: Bearer <token>`.
- `401 Unauthorized` responses automatically clear the stored token and notify `useAuthStore` (`onUnauthorizedResponse`) to return the user cleanly to sign-in.
- Sign-out calls `POST /api/auth/logout`, deletes the SecureStore token, resets biometric lock state, and wipes owner-scoped AsyncStorage caches (`clearAllUserCaches(userId)`).

## 2. Role-Based Access Control (RBAC)
- Workspace routing in `src/app/index.tsx`, `src/app/(staff)/_layout.tsx`, and `src/permissions/rbac.ts` is strictly derived from server-returned `user.role`, `user.isActive`, and `user.panelPermissions`.
- Inactive accounts (`isActive: false`) and standard `player` accounts with no panel permissions cannot access `/(staff)/*` tabs or switch workspaces (`switchWorkspace` validates `isStaffUser`).
- Staff operations inside `src/app/(staff)/index.tsx`, `players.tsx`, `scanner.tsx`, `rounds.tsx`, and `more.tsx` gate every panel by granular `PanelPermission` flags (`players`, `registrations`, `tournaments`, `finance`, `announcements`, `inquiries`, `audit_logs`, etc.). Server endpoints independently enforce these permissions on `/api/admin/*`.

## 3. Sensitive Data & Draft Hygiene
- **Aadhaar / KYC:** Optional Aadhaar entry during sign-up is sent directly over HTTPS to `/api/auth/register` and never cached on-device (`authUser.aadhaarMasked` only displays server-masked characters).
- **Safe Local Drafts (`src/utils/format.ts` & `src/services/offlineCache.ts`):** `sanitizeDraftFields()` strips `aadhaarNumber`, `aadhaarPhotoDataUrl`, `password`, `newPassword`, `currentPassword`, `signature`, `paymentId`, `utr`, `utrNumber`, `transactionId`, and `token` before writing any draft to `AsyncStorage`.
- **Owner-Scoped Drafts & Caches:** All AsyncStorage cache and draft keys are isolated per `userId` (`guest` for guest drafts), expire after 24 hours, and are cleared upon confirmed registration submission or logout.

## 4. QR Pass & Check-In Safety
- `buildEntryPassQrValue()` (`src/utils/qr.ts`) encodes only `{ v, type, regId, tid, cid }` (Registration ID, Tournament ID, and optional CKC Player ID). Phone numbers, emails, Aadhaar, and postal addresses are never placed inside QR matrices.
- Gate check-in calls `POST /api/admin/registrations/checkin` atomically and locks repeated barcode scans (`2500ms` cooldown ref) to avoid duplicate desk submissions.

## 5. Payment & Tournament Integrity
- Entry fees and coupon discounts are calculated and enforced on the server (`/api/tournaments/coupons/validate`, `/api/registrations`).
- Client code never sets `paymentStatus = 'paid'` on player flows; verification runs through `/api/payments/verify` or authorized staff confirmation (`PATCH /api/admin/registrations/:id`).
- Player live screens (`src/app/(player)/live.tsx`) filter strictly to `isPublished` rounds so draft pairings never leak early.
