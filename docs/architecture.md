# Architecture

## System overview

WellStreak is one repository with two independently deployed applications:

| Part | Location | Runtime | Hosting |
|---|---|---|---|
| Web client | `frontend/` | React 19 single-page app built by Vite | Vercel static hosting + edge rewrites |
| REST API | `backend/` | Express 5 app exported as a single Vercel function | Vercel Functions (Node.js 20+) |
| Data | — | MongoDB Atlas replica set | Atlas |
| Media | — | Cloudinary (signed direct uploads) | Cloudinary |
| Email | — | Brevo or Resend through a provider interface | Provider API |

```
                 ┌──────────────────── Vercel: one project, one domain (bom1) ────────────────────┐
Browser ───────► │ /*        frontend/dist (SPA, fallback to index.html)                          │
                 │ /api/*    api/index.js → backend Express app (helmet, CORS, 200 kB, cookies)   │
                 │   lazy connectDB() → cached mongoose connection on globalThis                  │
                 │   /api/v1/* routes → controllers → services → models                           │
                 │ Vercel Cron → /api/v1/cron/* (Bearer CRON_SECRET)                              │
                 └────────────────────────────────────────────────────────────────────────────────┘
                        │                         │                          │
                 MongoDB Atlas            Cloudinary API             Brevo / Resend API
```

### Why the `/api` rewrite

The client calls `/api/v1/...` on its own origin, and Vercel forwards those requests to the API project. To the browser the API is same-origin, so:

- The refresh-token cookie is first-party and works with `SameSite=Lax`, even in browsers that block third-party cookies.
- No CORS preflight is needed in production.
- Local development behaves the same: Vite proxies `/api` to `http://localhost:5000`.

Calling the API's own domain directly is still supported (set an absolute `VITE_API_BASE_URL`, `COOKIE_SAMESITE=none` and add the client origin to `CLIENT_URL`), but third-party cookie blocking can then break session restore.

## Backend

### Layers

```
backend/src/
  routes/        URL → middleware chain (authenticate, requireRoles, validate, rate limiters) → controller
  controllers/   HTTP only: read req.validated, call a service, send the response envelope
  services/      business rules, resource-level authorisation, transactions, notifications, email
  validators/    Zod schemas (.strict() rejects unknown fields → mass-assignment protection)
  models/        Mongoose schemas and indexes
  middleware/    auth, csrf, validate, rate limiters, error handler
  emails/        provider adapters (brevo, resend, console) and HTML templates
  config/        env validation (Zod), DB connection cache, transaction helper
  utils/         ApiError, response helpers, pagination, crypto, dates
  scripts/       seed, seed-exercises, create-admin, sync-indexes, dev-memory
```

Express 5 forwards rejected promises from async handlers to the error handler, so controllers contain no try/catch boilerplate.

### Serverless considerations

| Concern | Approach |
|---|---|
| No long-running process | `api/index.js` exports the app; `app.listen()` exists only in `src/server.js` for local development |
| Cold starts | A middleware awaits `connectDB()` on each request. The connection promise is cached on `globalThis`, so warm invocations reuse it; `maxPoolSize` is kept small |
| Shared state across instances | Rate limiting uses a MongoDB-backed store (`RateLimitHit` with TTL) because instances don't share memory. Only the coarse global limiter is per-instance memory |
| Background work | Vercel Cron calls `/api/v1/cron/daily-maintenance` (02:30 UTC) and `/api/v1/cron/email-retry` (03:00 UTC). Daily schedules fit the Hobby plan |
| Realtime | No Socket.IO server. Notifications use 30-second polling of `/notifications/unread-count`. `realtime.service.js` is the seam for adding Ably or Pusher later without touching business logic |
| Execution limit | `maxDuration: 30` in the root `vercel.json`; cron jobs process bounded batches |

### Response envelope

```json
{ "success": true, "message": "…", "data": {}, "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }
{ "success": false, "message": "…", "errors": [{ "field": "email", "message": "Invalid email" }], "code": "VALIDATION_ERROR" }
```

`ApiError` carries the status and an optional machine-readable `code` (`TOKEN_EXPIRED`, `NO_DATA_ACCESS`, `EMAIL_NOT_VERIFIED`, `CSRF_ORIGIN`, …). Unknown errors return a generic 500 message; stack traces are logged, never returned. Mongoose cast errors become 400 and duplicate-key errors become 409.

## Authentication

| Item | Design |
|---|---|
| Passwords | bcrypt (cost 12); minimum 8 characters with letters and numbers (12 for admins created with `create-admin`). Accounts created through Google have no password until the user sets one |
| Google sign-in | Server-side OpenID Connect authorization-code flow with PKCE and a nonce, no SDK. State, verifier, nonce and the post-login path travel in a 10-minute HMAC-signed httpOnly cookie (`fs_oauth`, path `/api/v1/auth/google`). The ID token comes straight from Google's token endpoint over TLS, so its claims (`iss`, `aud`, `exp`, `nonce`, `email_verified`) are validated without fetching signing keys. Accounts are matched by `googleSub`, then by verified email (linked and audited). Admin accounts are refused. The callback sets the normal refresh cookie and redirects to `/auth/google/complete`, where the usual session restore signs the user in |
| Sessions | `GET /auth/sessions` lists unrevoked, unrotated refresh sessions with user agent and last use; any session family can be revoked individually |
| Access token | JWT HS256, 15 minutes, `iss`/`aud` checked, contains `sub` and `tv` (token version). Kept **in memory** in the client, never in localStorage |
| Refresh token | A JWT signed with `JWT_REFRESH_SECRET` (subject, session family, random `jti`; 7 days) in the httpOnly, Secure (production), SameSite cookie `fs_rt`, scoped to path `/api/v1/auth`. The server stores only its SHA-256 hash in `RefreshTokenSession` |
| Rotation | Every `/auth/refresh` revokes the presented token and issues a new one in the same family. Presenting a revoked token is treated as theft: the whole family is revoked |
| Invalidation | `tokenVersion` on the user is bumped on password change, reset, logout-all and suspension. `authenticate` loads the user on every request, so suspensions and role changes apply immediately |
| CSRF | Cookie-authenticated endpoints (`register`, `login`, `refresh`, `logout`, password change, deactivation) require an allowed `Origin`/`Referer` **and** the `X-WellStreak-Client: web` header. Other endpoints use bearer tokens, which browsers never attach automatically |
| Email verification / reset | Single-use random tokens, stored hashed, with TTL expiry (24 hours for verification, 30 minutes for reset). Forgot-password always returns the same response whether or not the email exists |
| Rate limits | Login 10 per IP+email per 15 min; register 10/h; password reset 5/h; email verification 10/h; refresh 120 per 15 min; QR check-in 60/min; global 300/min per instance |

The client's Axios instance attaches the access token, and on `401 TOKEN_EXPIRED` performs a single shared refresh (concurrent requests wait on the same promise) and retries. On page load, `AuthContext` calls `/auth/refresh` to restore the session from the cookie.

## Authorisation

Two independent layers run on every request:

1. **Role-based access control:** `requireRoles(...)` on routes (for example, gym-owner routes need `gym_owner` and admin routes need `admin`).
2. **Resource-level checks in services:** the service loads the target resource and verifies the caller's relationship to it. IDs from the client are treated as untrusted lookup keys, never as proof of ownership.

| Actor | Resource rule |
|---|---|
| Member | Personal records are always queried with `user: req.user.id`. Another user's record ID returns 404 |
| Gym owner | `gym.owner === req.user.id` for every gym, plan, membership, attendance and association operation. Membership data shows contact, plan and payment info only, never health data |
| Trainer / nutritionist | `access.service.js`: `getClientConnection` requires an **accepted** connection of the right type (otherwise 404), and `assertDataAccess(viewerId, memberId, scope)` requires an **active** `DataAccessGrant` containing the scope whose connection is still accepted. Missing scope → `403 NO_DATA_ACCESS` |
| Admin | Admin routes cover moderation, verification and metrics. No admin endpoint returns workouts, measurements or nutrition data. Each admin route also requires a granular privilege via `requirePermission(...)`: `users.read`, `users.manage`, `gyms.review`, `professionals.review`, `reports.manage`, `audit.read`, `analytics.read`, `settings.manage`, `admins.manage`. `authenticate` resolves the effective list on every request (admins with no stored list are super admins), so privilege changes apply immediately. Super admins manage the team; nobody can change their own privileges |

The **active role** in the client is purely a UI context (stored in localStorage to remember the last dashboard). Switching it changes navigation, not permissions.

Roles are added through `POST /users/me/roles` (`trainer` or `nutritionist`, which creates an unverified profile) or automatically when a user registers a gym (`gym_owner`). `admin` can only be granted by the `create-admin` CLI script or by a super admin from **Admin Team** (existing, verified accounts with a password only).

### Data-sharing lifecycle

```
member requests trainer (chooses scopes) ─► Connection pending
trainer accepts ─► transaction: Connection accepted + DataAccessGrant active(scopes)
member edits scopes ─► POST /permissions/grants (upsert in a transaction, professional notified)
member revokes grant ─► grant revoked; next professional request → 403 NO_DATA_ACCESS
either side ends connection ─► Connection revoked/cancelled + grant revoked (same transaction)
```

Professionals can also invite; nothing is shared until the member accepts and chooses scopes.

## Domain workflows

### Gym verification
Registration creates a `pending` gym and grants `gym_owner`. Admins can `approve`, `reject`, `request_info` (the owner replies through `resubmit`), `suspend` or `reinstate`. Every action is audit-logged, appended to `verification.history`, and triggers a notification and email. Only approved gyms are listed in discovery or accept membership requests.

### Memberships
Member request → `pending` (no activation without the owner). The owner activates with a plan, which sets the dates and freezes `planSnapshot`. Payments are recorded manually. Renewal extends from the later of now and the current end date. The daily cron expires lapsed memberships and sends reminders `membershipReminderDays` before expiry.

### QR attendance
- `GET /memberships/:id/pass` (member only, active membership) returns a token `FS1.<passId>.<expiresAtSeconds>.<HMAC-SHA256>` signed with `QR_TOKEN_SECRET`, plus a QR image data URL. Tokens expire after 10 minutes; the pass dialog fetches a fresh one every 8 minutes while it is visible.
- The token contains no personal data and no database IDs. `passId` is a random value that can be rotated.
- `POST /attendance/check-in` (gym owner) verifies the signature with a timing-safe comparison, checks expiry, finds the membership by `passId`, confirms it belongs to one of the caller's gyms and is `active` and in date, then inserts `Attendance`. The unique `(membership, dayKey)` index rejects a second check-in that day with 409.

### Bookings
Professionals publish weekly availability, blocked dates, session length and buffer in their timezone. `GET /bookings/slots` expands availability into UTC slots minus existing blocking bookings. Creating a booking runs in a transaction that:
1. Increments `Availability.bookingVersion` (serialises concurrent bookings for that professional).
2. Checks for overlaps for both the professional and the member.
3. Inserts the booking. The partial unique index `(professional, startAt)` where `blocksSlot` is the last line of defence.

Status transitions are validated per actor (only the professional confirms, rejects, completes or marks no-show; either side can propose a reschedule or cancel). Timestamps are stored in UTC and rendered in the viewer's timezone.

### Notifications and email
`notify()` writes an in-app notification if the user's in-app preference for that category allows it (the `account` category cannot be muted), then optionally sends email through `email.service.js`. Email sends are recorded in `EmailLog`. Provider failures are caught, logged and retried by the cron job; they never roll back the business transaction.

### Uploads
1. `POST /uploads/signature` (purpose + target): the service checks permission (own avatar, own gym, own verification) and returns a Cloudinary signature for a fixed folder such as `wellstreak/gyms/<gymId>/logo`, with allowed formats.
2. The browser uploads directly to Cloudinary, so the file never passes through the function.
3. `POST /uploads/confirm` fetches the asset from the Cloudinary Admin API and checks that its folder matches, its format is allowed (jpg/png/webp; PDF only for verification documents) and its size is at most 5 MB, then stores `{ url, publicId }` and deletes the replaced asset.

### Auditing
`audit.service.js` records actor, action, target, metadata and IP for sensitive administrative actions: user suspension and reactivation, gym verification decisions, professional verification decisions and suspensions, report resolution, platform-setting changes, admin team changes (`admin.granted`, `admin.permissions_updated`, `admin.revoked`) and every admin view of a user record (`user.viewed`). Google sign-in links, registrations and refusals are recorded too. The `create-admin` script logs administrator bootstrap. Member-side permission changes are recorded on the `Connection` and `DataAccessGrant` documents themselves (timestamps and `revokedBy`), and the professional is notified.

## Frontend

```
frontend/src/
  main.jsx / App.jsx      QueryClient, AuthProvider, router with lazy-loaded pages
  context/AuthContext     session bootstrap, login/logout, activeRole + switchRole
  lib/api.js              Axios instance, token refresh, error normaliser
  lib/hooks.js            shared TanStack Query hooks (current user, notifications polling, config)
  components/ui/          design-system primitives (Button, Card, Dialog, Tabs, Field, Badge, …)
  components/layout/      AppShell (sidebar, mobile bottom nav + "More" sheet), RoleSwitcher, guards
  components/             StatCard, EmptyState, ErrorState, PageHeader, Pagination, …
  features/<domain>/      pages and domain components: auth, member, discover, gym, professional, admin, shared
```

- **Routing guards:** `RequireAuth` redirects anonymous users to `/login` and preserves the return path. `RequireRole` blocks routes for roles the account lacks; the server enforces the same rule.
- **Server state:** TanStack Query with query keys per domain; mutations invalidate the relevant keys and show toast feedback.
- **Forms:** React Hook Form with Zod schemas that mirror the server validators. Server field errors are mapped back onto inputs.
- **States:** every data page renders explicit loading skeletons, empty states with a next action, an error state with retry, and success toasts.
- **Responsive design:** desktop and laptop use a sidebar. Tablet and mobile use a top bar, a bottom navigation with the role's four primary destinations and a "More" sheet (role switcher, remaining links, account). Lists and grids reflow to single-column cards on small screens.
- **Design system:** Tailwind 4 theme tokens in `index.css`, Inter typography and restrained motion. Charts read the same CSS variables (`--color-primary`, `--color-accent`).
  - **Dark (default — gym floors, live workouts):** carbon-slate background `#0b0f19`, charcoal cards `#1e293b`, off-white text `#f8fafc`, muted `#94a3b8`; electric mint-green brand `#4ade80`; bright-orange motivational accent `#ff754c`; success `#4ade80`, warning `#facc15`, error `#f87171`.
  - **Light (dashboards, meal planning, scheduling):** off-white `#f8f9fa`, white cards with `#e2e8f0` borders and soft shadows, obsidian text `#0f172a`, slate `#475569`; forest-green brand `#2e7d32` (chosen over `#16a34a` so white button labels meet WCAG AA); coral-orange accent `#ea580c`; success `#22c55e`, warning `#f59e0b`, error `#ef4444`. Text utilities for these bright hues are darkened in light mode for legibility; fills and charts keep the token colour.
  - **Accent usage:** orange only for streaks, calories burned and the logo dot — not for general UI.
  - **Role colour coding:** chips, badges and role icons only (`ROLE_CHIP` / `ROLE_TEXT` / `RoleBadge`): member green, gym blue (`#1e90ff` / `#2d9cdb`), trainer orange, nutritionist teal (`#0d9488` / `#14b8a6`), admin slate.
- **Themes:** light, dark or system, stored in sessionStorage (`fs_theme`) for the current tab. New tabs open in light. `public/theme-init.js` sets `data-theme` and the page background before first paint; `lib/theme.js` exposes `useTheme()`.
- **Streaks:** a day counts when the member logs a workout, a meal or a weigh-in. The count uses the profile timezone and is calculated from those logs on each read (`GET /fitness/streak` and the member dashboard). It is not a stored counter, so editing or deleting a log changes the streak. Coaches do not get a separate streak feed; they only see the logs the member has shared.
- **Public pages:** `PublicLayout` (announcement bar, sticky header with section links on the landing page, footer with link columns, theme picker and copyright) wraps the landing page, Privacy Policy, Terms of Use and 404.
- **Bundling:** routes other than the landing page are code-split. The landing page is in the first bundle so the homepage is not an empty shell while a second file downloads. Charting code stays with the pages that draw charts.

## Known limitations

- Payments are recorded manually by gym owners; there is no payment gateway.
- No video calls; online bookings carry a meeting link the professional adds.
- Camera QR scanning uses the browser `BarcodeDetector` API (Chrome, Edge, Android). Other browsers use manual code entry, which the member's pass dialog exposes.
- Notifications are polled, not pushed.
- Vercel Hobby cron runs at most daily, so membership expiry is applied once per day (dates are still checked live at check-in).
