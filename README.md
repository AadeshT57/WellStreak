# WellStreak

**One platform. Every fitness journey. All your wellness connections.**

WellStreak is a full-stack fitness and wellness ecosystem connecting individuals, gyms, personal trainers, nutritionists and platform administrators. Anyone can sign up and track their own fitness without joining a gym; later they can connect gyms and professionals to the same account and decide exactly what each one is allowed to see.

---

## Contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Folder structure](#folder-structure)
- [Prerequisites](#prerequisites)
- [Local setup](#local-setup)
- [MongoDB Atlas setup](#mongodb-atlas-setup)
- [Cloudinary setup](#cloudinary-setup)
- [Email provider setup](#email-provider-setup)
- [Environment variables](#environment-variables)
- [Development commands](#development-commands)
- [Demo accounts](#demo-accounts)
- [Testing](#testing)
- [GitHub setup](#github-setup)
- [Vercel deployment](#vercel-deployment)
- [Troubleshooting](#troubleshooting)
- [Further documentation](#further-documentation)

---

## Features

**One account, many roles.** A single user can be a member, gym owner, trainer, nutritionist and/or administrator. A role switcher changes the dashboard; the backend authorises every request independently (role checks *and* resource-level ownership/permission checks).

| Area | Highlights |
|---|---|
| Members | Onboarding, goals with progress history, workout logging with a reusable exercise library, body measurements, nutrition logs, a daily streak (workout, meal or weigh-in), progress charts, activity timeline, digital gym pass (QR), data export and deletion requests |
| Gym owners | Gym registration with admin verification, membership plans (monthly / quarterly / half-yearly / yearly / custom), membership requests, manual payments, renewals, suspensions, trainer/nutritionist associations, QR check-in with duplicate prevention, attendance dashboard |
| Trainers | Profile and verification, client requests, scoped access to client data, reusable workout plan library, plan assignment, coaching notes, weekly availability and bookings |
| Nutritionists | Same professional workflow with meal plans and food-log review |
| Discovery | Verified gyms, trainers and nutritionists with search and filters; membership requests; connection requests with chosen permissions; slot-based booking |
| Privacy | Explicit data-access grants per connection (workouts, weight, measurements, nutrition, goals, plans, notes). Members can change or revoke at any time; revocation takes effect on the next request. Gym owners never get health data from a membership. |
| Bookings | Weekly availability, blocked dates, session length and buffer, in-person or online, confirm / reject / reschedule / cancel / complete / no-show, double-booking prevented by a unique index |
| Notifications | In-app notifications with unread count (polling), preferences per category, transactional email via Brevo or Resend with logged retries |
| Administration | Granular admin privileges (view/manage users, review gyms, review professionals, reports, audit logs, analytics, settings, manage admins), admin team management, 12-month analytics, live system health, user suspension, verification, reports, audit logs (including who opened which account), runtime platform settings |
| Accounts | Email + password or **Sign in with Google** (OpenID Connect with PKCE; links to an existing account with the same verified email), active-session list with per-device sign-out, Terms/Privacy acceptance recorded at sign-up |
| Experience | Light, dark and system themes (no flash on load), role colour coding, public landing page, Privacy Policy and Terms of Use pages, page titles, skip links |

WellStreak does not provide medical advice. Meal plans and progress data are general wellness information.

## Technology stack

JavaScript (ES modules) everywhere — no TypeScript.

- **Client:** React 19, Vite 6, Tailwind CSS 4, shadcn-style components on Radix primitives, React Router 7, TanStack Query 5, Axios, React Hook Form + Zod, Recharts, Lucide, Sonner.
- **Server:** Node.js 20+, Express 5, Mongoose 8 (MongoDB Atlas), JWT access tokens + rotating refresh tokens in httpOnly cookies, bcrypt, Zod validation, Helmet, CORS, express-rate-limit with a MongoDB store, Cloudinary, QRCode.
- **Testing:** Vitest, React Testing Library, Supertest, mongodb-memory-server, Playwright.
- **Hosting:** Vercel (one project serving the client and the API), MongoDB Atlas, Cloudinary, Brevo or Resend.

## Architecture

```
Browser ──► Vercel (one project, one domain)
              ├─ /*      static Vite build from frontend/dist (SPA fallback to index.html)
              └─ /api/*  api/index.js → Express app as one function (same origin → first-party refresh cookie)
              │
              ├─► MongoDB Atlas (connection cached across warm invocations)
              ├─► Cloudinary (signed direct uploads from the browser)
              └─► Brevo / Resend (transactional email, logged + retried by cron)
```

Routes → controllers (HTTP only) → services (business rules, authorisation, transactions) → Mongoose models. See [docs/architecture.md](docs/architecture.md).

## Folder structure

```
wellstreak/
├── vercel.json             The one Vercel project: install/build, /api rewrite, SPA fallback, crons, headers
├── api/index.js            Vercel function entry (re-exports backend/src/app.js, no listen)
├── frontend/               React + Vite app
│   ├── src/
│   │   ├── components/     UI kit (ui/), layout, shared widgets
│   │   ├── context/        AuthContext (session + active role)
│   │   ├── features/       auth, landing, member, discover, shared, gym, professional, admin
│   │   ├── lib/            api client, hooks, constants, utils, uploads
│   │   └── test/           Vitest setup
│   └── e2e/                Playwright specs
├── backend/                Express API
│   ├── src/
│   │   ├── app.js          Express app (security middleware, routes, errors)
│   │   ├── server.js       Local dev entry (app.listen)
│   │   ├── config/         env validation, DB connection cache
│   │   ├── routes/ controllers/ services/ validators/ middleware/ models/
│   │   ├── emails/         provider abstraction + HTML templates
│   │   └── scripts/        seed, create-admin, sync-indexes, dev-memory
│   └── tests/              Vitest + Supertest suites
└── docs/                   architecture, database schema, API, deployment
```

## Prerequisites

- Node.js **20 or newer** and npm 10
- A MongoDB Atlas cluster (free M0 works) — or nothing at all for a quick local try-out with `npm run dev:memory`
- Optional: Cloudinary account (image uploads), Brevo or Resend account (email)
- Git and a GitHub account; a Vercel account for deployment

## Local setup

```cmd
git clone https://github.com/<you>/wellstreak.git
cd wellstreak

REM Backend (terminal 1). Fill MONGODB_URI and the three secrets in .env.local.
cd backend
npm install
copy .env.example .env.local
npm run seed
npm run dev

REM Frontend (terminal 2, from the repository root)
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Zero-setup try-out

`npm run dev:memory` in `backend/` starts an in-memory MongoDB replica set, seeds the demo data and runs the API — no Atlas account or `.env` needed. Data disappears when you stop it. It also relaxes rate limits so automated E2E runs are not throttled (never honoured in production).

## MongoDB Atlas setup

1. Create a project and a cluster (M0 is fine for development).
2. **Database Access:** add a database user with *Read and write to any database* (or scoped to `wellstreak`).
3. **Network Access:** allow your development IP. For Vercel, Atlas needs `0.0.0.0/0` because Vercel functions do not have fixed egress IPs on Hobby/Pro plans; compensate with a strong generated password and a dedicated user. (Vercel Secure Compute or Atlas private endpoints remove this need on paid plans.)
4. **Connect → Drivers:** copy the `mongodb+srv://` URI, add the database name (`/wellstreak`) and set it as `MONGODB_URI`.
5. Run `npm run sync-indexes` once against each new database (Preview/Production) so unique and partial indexes exist before traffic arrives. Several business rules — one open membership per gym and no double booking — rely on them. Run it again after a release that drops an index, including the old one-check-in-per-day rule.
6. Transactions are used for multi-document writes; Atlas clusters are replica sets, so this works out of the box.

## Cloudinary setup

1. Create a free Cloudinary account and copy **Cloud name**, **API key** and **API secret** from the dashboard.
2. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` on the server only.
3. Uploads use **signed direct uploads**: the API signs a request pinned to a per-user folder and allowed formats, the browser uploads straight to Cloudinary, and the API verifies the asset (format, size ≤ 5 MB, folder ownership) before saving its `public_id` and secure URL.

If these variables are missing the app still works; upload endpoints return a clear *503 — uploads not configured* and the UI says so.

## Email provider setup

Set `EMAIL_PROVIDER` to `brevo` or `resend` and provide only that provider's key.

- **Brevo:** create an API key (SMTP & API → API keys), verify a sender, set `BREVO_API_KEY` and `EMAIL_FROM="WellStreak <no-reply@yourdomain>"`.
- **Resend:** add and verify a domain, create an API key, set `RESEND_API_KEY` and `EMAIL_FROM`.
- **Development:** `EMAIL_PROVIDER=console` logs emails (with links) to the server console. It is rejected when `NODE_ENV=production`.

Emails are recorded in an `EmailLog` collection. A failed send never rolls back the business action; the `email-retry` cron re-attempts failed sends.

## Google sign-in setup (optional)

1. In [Google Cloud Console](https://console.cloud.google.com/) create a project, then **APIs & Services → OAuth consent screen**: choose *External*, add the app name, support email and the scopes `openid`, `email`, `profile`.
2. **Credentials → Create credentials → OAuth client ID → Web application.**
3. Add the **Authorized redirect URIs** (the callback goes through the frontend origin so cookies stay first-party):
   - `http://localhost:5173/api/v1/auth/google/callback` (local)
   - `https://<your-frontend>.vercel.app/api/v1/auth/google/callback` (production)
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `backend/.env.local` (and in Vercel). Restart the API; the "Continue with Google" button appears automatically.

Behaviour: an existing account with the same verified email is linked on first Google sign-in; new emails create a member account (if registration is open). Administrator accounts are refused and must use their password. Google-only users can set a password later under *Account & settings → Security*.

## Environment variables

### Server (`backend/.env.local`)

Local development reads `.env`, then `.env.local`. Put machine-specific values (Atlas URI, secrets) in `.env.local` and leave `.env` alone. A variable already set in the shell is kept. `npm run dev:memory`, tests and production do not use these files.

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | yes | `development`, `test` or `production` |
| `PORT` | local only | Defaults to 5000; ignored on Vercel |
| `CLIENT_URL` | yes | Allowed browser origin(s), comma-separated. Used for CORS, CSRF origin checks and email links |
| `MONGODB_URI` | yes | Atlas connection string including database name |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_TOKEN_SECRET` | yes | ≥ 32 random characters each, all different |
| `ACCESS_TOKEN_EXPIRES_IN` | no | Default `15m` |
| `REFRESH_TOKEN_EXPIRES_IN` | no | Default `7d` |
| `COOKIE_DOMAIN` | no | Only when client and API share a parent domain |
| `COOKIE_SAMESITE` | no | `lax` (default; same-origin via rewrite) or `none` for cross-site API calls (HTTPS only) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | for uploads | Server-side only |
| `EMAIL_PROVIDER` | yes | `brevo`, `resend` or `console` (not in production) |
| `BREVO_API_KEY` / `RESEND_API_KEY` | for chosen provider | Only the selected provider's key |
| `EMAIL_FROM` | yes | e.g. `WellStreak <no-reply@yourdomain.com>` |
| `CRON_SECRET` | production | Vercel sends it as `Authorization: Bearer …` to cron routes |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | for Google sign-in | Set both or neither. When unset, the Google button is hidden |
| `GOOGLE_REDIRECT_URI` | no | Defaults to `<first CLIENT_URL>/api/v1/auth/google/callback` |

The server validates all of these with Zod at startup and refuses to boot with a readable list of problems.

### Client (`frontend/.env.local`)

Vite loads `.env.local` over `.env`. Use `.env.local` for local-only values.

| Variable | Notes |
|---|---|
| `VITE_API_BASE_URL` | Keep `/api/v1` (the default). Vite proxies it locally; in production the same Vercel project serves it |
| `VITE_SUPPORT_EMAIL` | Contact and grievance address shown in the footer, Privacy Policy and Terms (defaults to `aadeshtawte05@gmail.com`) |

Never commit `.env` files. Configure separate values for local, Vercel **Preview** and Vercel **Production** (different databases and secrets).

## Development commands

| Where | Command | What it does |
|---|---|---|
| backend | `npm run dev` | API with file watching on :5000 |
| backend | `npm run dev:memory` | In-memory MongoDB + seed + API (no setup) |
| backend | `npm run seed` / `npm run seed -- --reset` | Demo data (development only) |
| backend | `npm run seed:exercises` | Upsert the system exercise library (safe in production) |
| backend | `npm run create-admin` | Create an administrator, or add the admin role to an existing account (`ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` env vars) |
| backend | `npm run sync-indexes` | Build indexes on a new database |
| backend | `npm test` | API test suite |
| repository root | `npm run dev:frontend` | Vite dev server on :5173 |
| repository root | `npm run dev:backend` | API with file watching on :5000 |
| repository root | `npm run dev:backend:memory` | In-memory MongoDB + seed + API (no setup) |
| repository root | `npm test` | API tests, then client tests |
| repository root | `npm run build` | Production client build |
| repository root | `npm run test:e2e` | Playwright. Starts an in-memory API and the client |
| frontend | `npm run dev` | Vite dev server on :5173 |
| frontend | `npm run build` / `npm run preview` | Production build / serve it locally |
| frontend | `npm test` | Component and context tests |

## Demo accounts

Created by `npm run seed` (or `npm run dev:memory`) in **development only**:

| Role | Email | Password |
|---|---|---|
| Super administrator (+ member) | `admin@wellstreak.dev` | `Admin@123456` |
| Limited administrator (users, gyms, professionals, reports) | `moderator@wellstreak.dev` | `Demo@12345` |
| Members | `aarav@` (rich history), `priya@`, `rohan@`, `sneha@` (brand new) | `Demo@12345` |
| Gym owners | `vikram@` (two approved gyms), `meera@` (pending gym) | `Demo@12345` |
| Trainers | `arjun@`, `kavya@` (verified), `dev@` (pending) | `Demo@12345` |
| Nutritionists | `ananya@`, `rahul@` (verified) | `Demo@12345` |

All emails end in `@wellstreak.dev`. The seed script exits immediately unless `NODE_ENV=development`, so these credentials cannot reach production. Create real administrators with `npm run create-admin`; the API never lets users grant themselves the admin role.

## Testing

```bash
npm test                           # API tests, then client tests
npx playwright install chromium
npm run test:e2e                   # boots an in-memory API and the client
```

GitHub Actions runs the same commands on every push and pull request. A failed end-to-end run uploads `playwright-report/` and `test-results/` as a workflow artifact.

The Playwright suite runs on desktop and mobile viewports. It covers sign-in and sign-out, session restore, role gating, multi-role switching, direct API access by a non-admin (403), workout logging and verified-only discovery, plus a smoke pass that opens every page for each role and fails on console errors or failed API calls. Set `E2E_BASE_URL` to run it against a deployed preview instead of the local servers.

## GitHub setup

```bash
git init
git add .
git commit -m "feat: WellStreak initial release"
gh repo create wellstreak --private --source=. --push   # or create the repo on github.com and push
```

`.gitignore` excludes `node_modules`, every `.env*` except `.env.example`, build output, test artefacts and logs.

## Vercel deployment

**One Vercel project** serves both the client and the API from the same domain. Everything is configured in the root `vercel.json`, so the project settings stay at their defaults:

| Setting | Value |
|---|---|
| Root directory | repository root (leave empty) |
| Framework preset | Other |
| Install / build / output | from `vercel.json` (installs both apps, builds `frontend/`, serves `frontend/dist`) |
| Function | `api/index.js` (the Express app), region `bom1` (Mumbai, next to Atlas `ap-south-1`) |

1. Import the repository once, add every server variable plus `VITE_SUPPORT_EMAIL` for Preview and Production, and deploy.
2. Set `CLIENT_URL` to the project's production URL (and custom domain), then redeploy. Open `https://<project>.vercel.app/api/v1/health`.
3. Build indexes (`sync-indexes`), load the system exercise library (`seed-exercises`) and create an admin (`create-admin`) by running the scripts locally with the production variables pulled from Vercel (`node --env-file=.env.production.local …`, described in the deployment guide).

Full step-by-step instructions, cron notes and a verification checklist are in [docs/deployment-guide.md](docs/deployment-guide.md).

## Troubleshooting

| Symptom | Fix |
|---|---|
| API exits on start with *Invalid environment configuration* | Read the listed keys; secrets must be ≥ 32 characters and `MONGODB_URI` must be set |
| Login works but a reload signs you out | The refresh cookie is not being sent. Use the same-origin `/api` rewrite, or set `COOKIE_SAMESITE=none` (HTTPS) for cross-site API calls |
| `403 Request origin is not allowed` | In development, `localhost` and `127.0.0.1` are allowed on any port. Elsewhere, add the exact origin (scheme + host + port) to `CLIENT_URL` |
| CORS error in the browser | Same as above; the API only allows origins listed in `CLIENT_URL` |
| `503 uploads are not configured` | Set the three `CLOUDINARY_*` variables on the API |
| Emails are not arriving | Check `EMAIL_PROVIDER`, the provider key, a verified sender/domain and the `EmailLog` collection for `lastError` |
| `E11000 duplicate key` after deploying to a new database | Run `npm run sync-indexes` against that database |
| `Transaction numbers are only allowed on a replica set` | Use Atlas or a local replica set (`npm run dev:memory` provides one) |
| `429 Too many …` while testing | Rate limits are intentional. Wait for the window to reset, or use `npm run dev:memory` for automated runs |
| Cron jobs never run on Vercel Hobby | Hobby allows daily crons only; schedules in the root `vercel.json` are daily |
| Camera scanner missing on attendance page | `BarcodeDetector` is available in Chrome/Edge/Android; other browsers use manual pass-code entry |

## Further documentation

- [docs/architecture.md](docs/architecture.md) — system design, security model, Vercel constraints
- [docs/database-schema.md](docs/database-schema.md) — collections, relationships and indexes
- [docs/api-documentation.md](docs/api-documentation.md) — every endpoint and its authorisation
- [docs/deployment-guide.md](docs/deployment-guide.md) — GitHub, Atlas, Cloudinary, email, Vercel, verification
- [docs/WellStreak-Deployment-Guide.docx](docs/WellStreak-Deployment-Guide.docx) — the same deployment guide as a Word document
- [docs/WellStreak-Pitch.docx](docs/WellStreak-Pitch.docx) — customer pitch, interviewer pitch, demo script, trade-offs
