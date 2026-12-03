# Chess Knight Club (CKC) — Website to Native Mobile App Feature Map

- **Organisation:** Chess Knight Club (Founder: Aman Kumar)
- **Tagline:** THINK. COMPETE. CONQUER.
- **Website:** https://www.chessknightclub.in
- **Contact Email:** business@chessknightclub.in
- **Instagram:** @chessknightclub
- **Package / Bundle ID:** `in.chessknightclub.app`
- **Backend Architecture:** All mobile requests authenticate and synchronize with the authoritative Chess Knight Club Cloudflare Worker API (`EXPO_PUBLIC_API_BASE_URL`, defaulting to `https://www.chessknightclub.in`), backed by Supabase PostgreSQL, Supabase Storage, Zoho SMTP, and Lichess public/API integrations.

---

## 1. Public Website & Guest Experience -> Mobile Public / Guest Screens

| Website Feature | Authoritative Backend Endpoint(s) | Native Mobile Screen / Module | Notes |
|---|---|---|---|
| Club Status, CMS Config, Maintenance Check | `GET /api/health`, `GET /api/site-config`, `GET /api/downtime` | `src/app/_layout.tsx`, `src/services/publicApi.ts` | Blocks non-staff access gracefully with maintenance screen when downtime is active. |
| Public Home & Club Showcase | `GET /api/site-config`, `GET /api/tournaments`, `GET /api/announcements` | `src/app/(public)/index.tsx` & Welcome/Home Guest View | Original CKC logo, hero, upcoming featured tournaments, quick verification CTA. |
| Tournaments Directory & Details | `GET /api/tournaments`, `GET /api/tournaments/:id/results`, `GET /api/tournaments/:id/live` | `src/app/(public)/tournaments.tsx`, `src/app/tournament/[id].tsx` | Full details, age/rating categories, fee breakdown, poster image, shareable info. |
| CKC Player ID Verification | `GET /api/players/verify/:ckcId` | `src/app/verify/index.tsx` | Instant lookup returning `formatValid`, `registered`, `playerName`. |
| Tournament & Academy Certificate Verification | `GET /api/tournaments/certificates/verify/:code`, `GET /api/academy/certificates/verify/:code` | `src/app/verify/index.tsx` | Supports both manual code entry and QR scan payload verification. |
| Official Club Rankings Leaderboard | `GET /api/rankings?page=1&limit=25` | `src/app/(player)/live.tsx`, `src/app/(public)/rankings.tsx` | Paginated district/state/FIDE ranking view. |
| Announcements, News & Blog | `GET /api/announcements`, `GET /api/blog`, `GET /api/blog/:slug` | `src/app/(public)/community.tsx`, `src/app/article/[slug].tsx` | Includes cover images uploaded on the website blog system. |
| Team Directory | `GET /api/team` | `src/app/(public)/community.tsx` | Official CKC leadership and team roster. |
| Contact & Inquiries Form | `POST /api/inquiries` | `src/app/support/contact.tsx` | Enforces `name >= 2 chars`, valid email, `message >= 5 chars`. |

---

## 2. Authentication & Player Onboarding -> `src/app/auth/*`

| Website Feature | Authoritative Backend Endpoint(s) | Native Mobile Screen / Module | Notes |
|---|---|---|---|
| Player & Staff Login | `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` | `src/app/auth/sign-in.tsx`, `src/state/authStore.ts` | Supports email or username (`identifier`) + password. JWT persisted strictly in `expo-secure-store`. Server `role` & `panelPermissions` determine workspace access. |
| New Player Account & KYC + Permanent CKC ID | `POST /api/auth/register/send-otp`, `POST /api/auth/register/verify-otp`, `POST /api/auth/register` | `src/app/auth/sign-up.tsx` | Step 1 Email OTP verification (`resendCooldownSeconds: 120`) -> Step 2 Personal/Guardian details -> Step 3 District/State/Address & Photo -> Allocates permanent CKC Player ID (`allocate_ckc_player_id(2026)`). |
| Forgot & Reset Password | `POST /api/auth/forgot-password/send-otp`, `POST /api/auth/forgot-password/verify-otp`, `POST /api/auth/forgot-password/reset` | `src/app/auth/forgot-password.tsx` | Three-step OTP verification and password reset flow. |

---

## 3. Player Workspace (`(player)` Tabs & Sub-screens)

| Website Feature | Authoritative Backend Endpoint(s) | Native Mobile Screen / Module | Notes |
|---|---|---|---|
| Player Dashboard Overview | `GET /api/player/portal` | `src/app/(player)/index.tsx` | Personalized header, CKC ID pill, upcoming countdown, next live board highlight, stats, announcements, quick actions. |
| Tournament Registration + Safe Draft Persistence + Coupons + Waitlist | `GET / PUT / DELETE /api/tournaments/:id/draft`, `POST /api/tournaments/coupons/validate`, `POST /api/registrations`, `POST /api/payments/verify` | `src/app/tournament/register/[id].tsx` | Pre-fills player profile, validates coupons server-side, saves owner-scoped non-sensitive drafts on background/blur (`24h` TTL on server + scoped local safe cache), creates pending order, verifies payment signature via server endpoint only. |
| Digital CKC Membership Card & Entry Passes & Receipts & Certificates | `GET /api/player/portal` | `src/app/(player)/wallet.tsx`, `src/utils/certificatePrint.ts` | Interactive tilt card with brightness boost & verifiable QR (`Registration ID` / `CKC Player ID`, never sensitive PII), offline cached pass viewer, A4 Landscape official CKC certificate PDF export/share via `expo-print` & `expo-sharing`. |
| Live Tournament Centre (`Overview`, `My Match`, `Pairings`, `Results`, `Rankings`) | `GET /api/tournaments/:id/live`, `GET /api/tournaments/:id/results`, `GET /api/rankings` | `src/app/(player)/live.tsx` | Polling + AppState focus refresh; highlights logged-in player's board & color; displays only published rounds/pairings. |
| Player Profile, Password & Support | `PATCH /api/player/profile`, `POST /api/player/change-password`, `POST /api/inquiries` | `src/app/(player)/profile.tsx` | Edits phone/district/state/address, changes password, toggles Light/Dark/System theme, English/Hindi language, biometric app lock. |
| CKC Academy & Lichess Tools | `GET /api/player/portal`, `POST /api/academy/coupons/validate`, `POST /api/academy/enroll`, `POST /api/player/academy/*`, `GET /api/lichess/*`, `POST /api/player/lichess` | `src/app/player/academy.tsx` | Browse courses, enroll, daily Lichess puzzle, CKC academy quizzes/puzzles, study badges/certificates, link Lichess handle. |
| Notification & Inbox Center | Derived from `GET /api/player/portal` (`announcements`, `livePairings`, `results`, `inquiries`, `registrations`) | `src/app/notifications.tsx` | Read/unread state persisted locally; ready to attach Expo push token if backend route is approved. |

---

## 4. Staff & Tournament Operations Workspace (`(staff)` Tabs & Sub-screens)

All staff routes enforce server-backed RBAC (`role` + granular `panelPermissions` in `src/permissions/rbac.ts`). Unauthorized tabs/actions stay hidden and blocked on both client and Worker API.

| Website Admin Feature | Authoritative Backend Endpoint(s) | Native Mobile Screen / Module | Notes |
|---|---|---|---|
| Operations Overview | `GET /api/admin/overview`, `GET /api/admin/tournaments` | `src/app/(staff)/index.tsx` | Active tournament/category selector, metrics, recent registrations/transactions/inquiries, quick jumps. |
| Registrations & Players Directory | `GET / POST /api/admin/registrations`, `PATCH /api/admin/registrations/:id`, `GET / POST / PATCH /api/admin/players`, `GET /api/admin/players/:id/history` | `src/app/(staff)/players.tsx` | Search, approve/reject registrations, verify/flag payment status, add admin notes. Permission: `registrations` / `players`. |
| QR Entry Pass Scanner & Desk Check-in | `POST /api/admin/registrations/checkin` | `src/app/(staff)/scanner.tsx` | Continuous native `expo-camera` QR scanner + manual CKC ID / Registration ID lookup + duplicate-check lock + distinct haptic feedback for Valid / Already Checked In / Payment Pending / Not Found. |
| Rounds, Pairings, Live Result Entry & Standings Sync | `GET /api/admin/tournaments/:id/rounds`, `POST /api/admin/tournaments/:id/rounds/generate`, `PATCH /api/admin/pairings/:id`, `POST /api/admin/rounds/:id/publish`, `DELETE /api/admin/rounds/:id`, `POST /api/admin/tournaments/:id/standings/sync-results` | `src/app/(staff)/rounds.tsx` | Generate Swiss / Round Robin / Knockout rounds, review draft pairings, fast score tap (`1-0`, `0-1`, `0.5-0.5`, `1-0F`, `0-1F`, `bye`), publish + notify players, sync final standings. |
| Incidents, Finance, Announcements, Emails, Results, Academy, Team & Audit Logs | `GET / POST /api/admin/tournaments/:id/incidents`, `PATCH /api/admin/incidents/:id`, `GET /api/admin/finance*`, `GET / POST / DELETE /api/admin/results*`, `GET / POST /api/admin/announcements`, `GET / POST /api/admin/emails*`, `GET /api/admin/inquiries`, `GET /api/admin/academy*`, `GET /api/admin/team`, `GET /api/admin/audit-logs` | `src/app/(staff)/more.tsx` + `src/app/staff/*` sub-screens | Every panel dynamically gated by `hasPanelPermission(user, permission)`. |

---

## 5. Identified Backend Gaps (Awaiting Founder Approval — Not Created/Modified Unasked)

The mobile app uses the exact live endpoints above without fabricating tables or routes. Full details of optional future Worker extensions are documented in `docs/BACKEND_PROPOSALS.md`:
1. **Remote Push Token Registration (`POST /api/notifications/device-token`)**: Needed to deliver server-triggered Expo/FCM push alerts when a round is published or registration is confirmed remotely. Currently handled via in-app notification sync (`portal` + `announcements`) plus local device notification scheduling hooks ready for backend connection.
2. **Native Payment Checkout Deep-Link / Order Webhook Config (`/api/payments/config` or SDK Checkout)**: `POST /api/registrations` creates authoritative pending orders (`orderId`), and `POST /api/payments/verify` verifies gateway HMAC signatures. Client exposes order status & verification cleanly without bypassing server payment validation.
3. **Direct Signed Certificate PDF Endpoint**: Currently handled cleanly via client-side A4 Landscape HTML print/PDF matching the official CKC certificate layout using verified certificate metadata.
