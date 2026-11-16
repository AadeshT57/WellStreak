# Deployment guide

WellStreak deploys as **one Vercel project** from one GitHub repository. The root `vercel.json` configures everything:

- The static Vite build (`frontend/dist`) is served for every page, with a fallback to `index.html` so deep links such as `/app/workouts` work.
- Every `/api/*` request goes to one serverless function, `api/index.js`, which exports the Express app from `backend/src/app.js`.
- The client and the API share one domain, so the refresh cookie is first-party and no CORS preflights are needed.
- Functions run in **`bom1` (Mumbai)**, next to a MongoDB Atlas cluster in **AWS `ap-south-1`**.

External services: MongoDB Atlas (database), Cloudinary (images), Brevo or Resend (email). All have free tiers that are enough for a first release.

Follow the steps in order; later steps use values from earlier ones. Commands are for Windows **Command Prompt (cmd)**.

---

## 1. GitHub

```cmd
cd /d "C:\path\to\WellStreak"
git status --ignored
git push -u origin main
```

`git status --ignored` must list `.env` files, `node_modules`, `dist` and test artefacts as ignored. Only the `.env.example` files are committed.

## 2. MongoDB Atlas (Mumbai, ap-south-1)

### 2.1 Project and cluster
1. Sign up at [cloud.mongodb.com](https://cloud.mongodb.com) and create a project named `WellStreak`.
2. **Create** a cluster:
   - Tier: **M0 Free** to start (512 MB, shared, no automated backups), **Flex** for light production, **M10+** for real traffic. You can upgrade later without changing the connection string.
   - Provider **AWS**, region **Mumbai (ap-south-1)**. If M0 is not offered in Mumbai, choose Flex.
   - Name it `wellstreak-prod` (cannot be renamed). Untick "Preload sample dataset".

### 2.2 Database users (Security → Database Access)
1. **Add New Database User**, authentication **Password**, username `wellstreak_prod`.
2. **Autogenerate Secure Password** and copy it. Letters and digits only are easiest: `@ : / ? # %` must be URL-encoded in the connection string, and `%` is mangled by cmd.
3. Privileges: **Specific Privileges → `readWrite` on database `wellstreak`**. Not "Atlas admin".
4. For Preview deployments, create `wellstreak_preview` with `readWrite` on `wellstreak_preview` only.

### 2.3 Network access (Security → Network Access)
Add **`0.0.0.0/0`**. Vercel functions have no fixed outbound IPs, so they cannot be allow-listed. Protection comes from the strong unique password, TLS (always on) and users scoped to one database. Fixed IPs require Atlas Private Endpoints (M10+) or Vercel Secure Compute (Enterprise).

### 2.4 Connection string
**Database → Connect → Drivers → Node.js**, copy the SRV string, put in the password and add the database name before `?`:

```
mongodb+srv://wellstreak_prod:<PASSWORD>@wellstreak-prod.abcde.mongodb.net/wellstreak?retryWrites=true&w=majority&appName=wellstreak
```

Without `/wellstreak`, Mongoose writes to a database named `test`. The Preview string uses `wellstreak_preview` and its own user.

Test it from `backend/` (no extra tools needed):

```cmd
cd /d "C:\path\to\WellStreak\backend"
set "MONGODB_URI=mongodb+srv://wellstreak_prod:<PASSWORD>@wellstreak-prod.abcde.mongodb.net/wellstreak?retryWrites=true&w=majority"
node -e "import('mongoose').then(async ({ default: m }) => { await m.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 }); console.log('Connected to database:', m.connection.name, await m.connection.db.admin().ping()); await m.disconnect(); }).catch((e) => { console.error('Failed:', e.message); process.exit(1); })"
set "MONGODB_URI="
```

Expected: `Connected to database: wellstreak { ok: 1 }`. `bad auth` means wrong credentials; `ENOTFOUND` a wrong host; a timeout means Network Access is missing `0.0.0.0/0`.

**Never run `npm run seed` against Preview or Production.** It creates accounts with published demo passwords, and refuses to run unless `NODE_ENV=development`.

## 3. Cloudinary

1. Sign up at cloudinary.com (the free plan is enough).
2. From **Dashboard → Product environment credentials**, copy the Cloud name, API key and API secret.
3. No upload preset is needed: uploads are signed by the server, which pins the folder and allowed formats.
4. Optional hardening: **Settings → Security**, restrict allowed formats and enable "Strict transformations".

## 4. Email (Brevo or Resend)

Choose one provider and verify your sending domain (DKIM/DMARC records) or at least one sender address.

- **Brevo:** **SMTP & API → API keys → Generate**. Set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`.
- **Resend:** **Domains → Add domain**, wait for "Verified", then **API Keys → Create**. Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`.

Also set `EMAIL_FROM="WellStreak <no-reply@yourdomain.com>"`. `EMAIL_PROVIDER=console` is for local development only; the API refuses to start with it in production.

## 5. Google sign-in (optional)

In Google Cloud Console create an OAuth client (Web application) and add the authorized redirect URI `https://<your-domain>/api/v1/auth/google/callback`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in step 6. To test Google on previews, add the preview domain as a redirect URI too and set `GOOGLE_REDIRECT_URI` for Preview explicitly.

## 6. Vercel project

1. **Add New → Project → Import** the repository.
2. Settings:

   | Setting | Value |
   |---|---|
   | Project name | `wellstreak` |
   | Root directory | leave empty (repository root) |
   | Framework preset | Other |
   | Build / output / install commands | leave as default; `vercel.json` overrides them |
   | Node.js version | 20.x or 22.x (Settings → General) |

   From `vercel.json`: install runs `npm ci` in `backend/` (production dependencies only) and `frontend/`, the build runs `vite build`, and `frontend/dist` is served. The function region is `bom1`.

3. **Environment variables.** Set them separately for **Production** and **Preview**. The client build only ever embeds variables prefixed with `VITE_`, so server secrets never reach the browser bundle.

   | Key | Production value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `CLIENT_URL` | `https://wellstreak.vercel.app` (your production URL; comma-separate a custom domain) |
   | `MONGODB_URI` | production connection string from 2.4 |
   | `JWT_ACCESS_SECRET` | 96 hex characters (unique) |
   | `JWT_REFRESH_SECRET` | 96 hex characters (unique) |
   | `QR_TOKEN_SECRET` | 96 hex characters (unique) |
   | `ACCESS_TOKEN_EXPIRES_IN` | `15m` |
   | `REFRESH_TOKEN_EXPIRES_IN` | `7d` |
   | `COOKIE_SAMESITE` | `lax` |
   | `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | from step 3 |
   | `EMAIL_PROVIDER`, `BREVO_API_KEY` or `RESEND_API_KEY`, `EMAIL_FROM` | from step 4 |
   | `CRON_SECRET` | 32+ random characters |
   | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | optional, from step 5 |
   | `VITE_SUPPORT_EMAIL` | contact address shown in the footer and legal pages |

   Generate each secret with:
   ```cmd
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   Use different secrets for Preview and Production. **Never set `RELAX_RATE_LIMITS`.** `VITE_API_BASE_URL` is not needed; it defaults to `/api/v1`.

4. **Deploy**, then open `https://wellstreak.vercel.app/api/v1/health`:
   ```
   {"success":true,"message":"WellStreak API is healthy","data":{"status":"ok","database":"connected",...}}
   ```
   `database: "unreachable"` means Atlas network access or credentials are wrong. A crash means environment validation failed: open **Deployments → (latest) → Logs** for the list of invalid keys.

5. If you add a custom domain (**Settings → Domains**), add it to `CLIENT_URL` and redeploy. Environment changes apply only to new deployments.

### Preview deployments
Each preview gets its own URL, and the API accepts only origins listed exactly in `CLIENT_URL`. Use the stable branch URL (for example `https://wellstreak-git-develop-<team>.vercel.app`) in the **Preview** `CLIENT_URL`, with the Preview database and secrets.

### How the function works
- `api/index.js` re-exports the Express app; there is no `app.listen()` (that is only in `backend/src/server.js` for local development).
- The Mongo connection is cached on `globalThis`: warm invocations reuse it, cold starts connect on the first request (10 s timeout, pool of 10). Automatic index builds are off in production, so step 7 is required.
- `maxDuration` is 30 seconds.
- **Cron jobs** (`daily-maintenance` 02:30 UTC, `email-retry` 03:00 UTC) are declared in `vercel.json`. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically, runs them on production deployments only, and lists them under **Settings → Cron Jobs**, where you can trigger a run.

## 7. Prepare the database and create the first administrator

Run locally against the production database. With `NODE_ENV=production` the API ignores `.env` and `.env.local`, so the scripts read the variables pulled from Vercel:

```cmd
cd /d "C:\path\to\WellStreak\backend"
npx vercel link
npx vercel env pull .env.production.local --environment=production

node --env-file=.env.production.local src/scripts/sync-indexes.js
node --env-file=.env.production.local src/scripts/seed-exercises.js

set "ADMIN_EMAIL=you@yourdomain.com"
set "ADMIN_NAME=Your Name"
set "ADMIN_PASSWORD=a-long-unique-passphrase"
node --env-file=.env.production.local src/scripts/create-admin.js
set "ADMIN_EMAIL="
set "ADMIN_NAME="
set "ADMIN_PASSWORD="
del .env.production.local
```

- `vercel link`: select the `wellstreak` project.
- Indexes enforce double-booking prevention, one open membership per gym and token lookups.
- `create-admin` makes a super administrator (all permissions, including managing other admins). If the email already has an account, the admin role is added to it; otherwise a verified account is created (password of at least 12 characters). The action is written to the audit log. Further admins are added in the app under **Admin → Team**.

Repeat the index and exercise steps with `--environment=preview` for the Preview database.

## 8. Post-deployment verification checklist

- [ ] `GET /api/v1/health` returns `status: ok` and `database: connected`
- [ ] Admin → System health shows a database latency of a few milliseconds (around 200 ms means the function is not running in `bom1`)
- [ ] Register a new account; the verification email arrives and the link verifies the account
- [ ] Log a workout, then confirm the dashboard streak shows 1 day and today's dot is filled. Log nothing the next day and the streak stays until that day ends in the account timezone
- [ ] Reload while signed in; the session is restored (refresh cookie works)
- [ ] Forgot password: the email arrives, the reset works and old sessions are signed out
- [ ] Upload a profile photo; it appears under `wellstreak/avatars/<userId>` in Cloudinary
- [ ] Register a gym; it is pending and not in Discover. Approve it as admin; the owner is notified and it appears in Discover
- [ ] Create a plan, request membership from another account, approve it as the owner
- [ ] Check in a member's digital pass. Scanning again straight away still admits them and does not add a second row. A return more than an hour later is a new check-in.
- [ ] Book a session; booking the same slot from another account returns a conflict
- [ ] **Settings → Cron Jobs:** run `daily-maintenance` manually and check the logs for a 200 response
- [ ] On a phone: bottom navigation, the "More" sheet, a new tab opening in dark mode and the camera prompt on the scanner work

The Playwright suite can run against a deployment, but only against a Preview environment seeded with demo data (never production):

```cmd
cd /d "C:\path\to\WellStreak"
set "E2E_BASE_URL=https://<preview-url>"
npm run test:e2e
set "E2E_BASE_URL="
```

## 9. Operations

| Task | How |
|---|---|
| Logs | Vercel → project → Logs (function logs include email failures and error stacks; responses never include stacks) |
| Rotate JWT secrets | Change `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` and redeploy. All users are signed out |
| Rotate QR secret | Change `QR_TOKEN_SECRET`. Open passes stop validating; members reopen their pass |
| Rotate the database password | Atlas → Database Access → Edit → new password, update `MONGODB_URI`, redeploy |
| Database backups | M0: schedule `mongodump --uri="<connection string>" --out=backup-YYYY-MM-DD`. Flex/M10+: enable snapshots under Backup |
| Atlas alerts | Project → Alerts: connections > 80 %, storage > 80 %, failed logins |
| Failed emails | `EmailLog` documents with `status: "failed"` and `lastError`; retried daily by cron |
| Rate limits | Stored in the `RateLimitHit` collection (TTL). Delete a key to unblock a user immediately |
| Data requests | Users export data from Profile → Privacy and request deletion there; erasure runs after `deletionGraceDays` |

## Limitations on Vercel and the alternatives used

| Constraint | Alternative implemented |
|---|---|
| No persistent process, so no Socket.IO | Notifications poll every 30 s through `/notifications/unread-count`. `realtime.service.js` is the integration point for Ably or Pusher |
| In-memory rate limits are per instance | Authentication-critical limiters use a MongoDB store shared by all instances |
| No background workers | Vercel Cron (daily on Hobby) for membership expiry, reminders, account erasure and email retries. Membership validity is also checked live at check-in |
| Function bodies are size-limited | Images upload directly from the browser to Cloudinary with a server signature; the API only verifies and records them |
