# Deployment guide

FitSphere deploys as **two Vercel projects from one GitHub repository**:

- `fitsphere-api`, root directory `backend/`: the Express app as a single Vercel function.
- `fitsphere`, root directory `frontend/`: the static Vite build, with a rewrite that forwards `/api/*` to the API project.

External services: MongoDB Atlas (database), Cloudinary (images), Brevo or Resend (email). All have free tiers that are enough for a first release.

Follow the steps in order; each one depends on values from the previous ones.

---

## 1. GitHub

```bash
cd fitsphere
git init                      # skip if already a repository
git add .
git commit -m "feat: FitSphere initial release"
git branch -M main
git remote add origin https://github.com/<you>/fitsphere.git
git push -u origin main
```

Or create and push in one step with the GitHub CLI: `gh repo create fitsphere --private --source=. --push`.

Before pushing, check that nothing sensitive is staged:

```bash
git status --ignored    # .env files, node_modules, dist and test artefacts must be listed as ignored
```

## 2. MongoDB Atlas

1. Create an Atlas project and a cluster. Choose a region close to your Vercel function region (Vercel defaults to `iad1`, Washington D.C.; Atlas AWS `us-east-1` is a good match).
2. **Database Access → Add user.** Use password authentication with a generated password and the *Read and write to any database* role, or a custom role scoped to the `fitsphere` database. Use different users for Preview and Production.
3. **Network Access.** Vercel functions have no fixed outbound IPs on Hobby/Pro, so add `0.0.0.0/0`. Mitigate with strong, unique database credentials, TLS (always on in Atlas) and separate databases per environment. If you later need IP restrictions, use Vercel Secure Compute (Enterprise) or Atlas Private Endpoints.
4. **Connect → Drivers.** Copy the SRV string and insert the database name:
   ```
   mongodb+srv://fitsphere_prod:<password>@cluster0.xxxxx.mongodb.net/fitsphere?retryWrites=true&w=majority
   ```
   Use `fitsphere_preview` (or a separate cluster) for Preview deployments.
5. **Prepare the database.** Do this after the API project exists (step 5), because the scripts validate the full production environment. With `NODE_ENV=production` the API does not read `.env`, so pass the variables with Node's `--env-file` flag:
   ```bash
   cd backend
   npx vercel link                                   # select the fitsphere-api project
   npx vercel env pull .env.production.local --environment=production
   node --env-file=.env.production.local src/scripts/sync-indexes.js
   node --env-file=.env.production.local src/scripts/seed-exercises.js
   ```
   `.env*.local` files are ignored by git; delete the file when you're done. Repeat with `--environment=preview` for the Preview database.

   Indexes matter: double-booking prevention, one open membership per gym, one check-in per day and token lookups all depend on unique or partial indexes.

**Do not run `npm run seed` against Preview or Production.** It refuses to run unless `NODE_ENV=development`, because it creates accounts with published demo passwords.

## 3. Cloudinary

1. Sign up at cloudinary.com (the free plan is enough).
2. From **Dashboard → Product environment credentials**, copy the Cloud name, API key and API secret.
3. No upload preset is needed. FitSphere uses signed uploads, so the server signs every request with the secret and pins the folder and allowed formats.
4. Optional hardening: in **Settings → Security**, restrict allowed formats and enable "Strict transformations".

The secret is configured only on the API project and never reaches the browser.

## 4. Email (Brevo or Resend)

Choose one provider.

**Brevo**
1. Create an account, then go to **Senders, Domains & Dedicated IPs** and verify your sending domain (add the DKIM and DMARC DNS records) or at least a single sender address.
2. **SMTP & API → API keys → Generate.**
3. Set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY=…` and `EMAIL_FROM="FitSphere <no-reply@yourdomain.com>"`.

**Resend**
1. **Domains → Add domain** and add the DNS records it shows. Wait for "Verified".
2. **API Keys → Create** a key with sending access.
3. Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=…` and `EMAIL_FROM="FitSphere <no-reply@yourdomain.com>"`.

`EMAIL_PROVIDER=console` is for local development only; the API refuses to start with it in production. Without a verified domain, providers either reject sends or limit recipients to your own address.

## 5. Vercel: API project

1. **Add New → Project → Import** the `fitsphere` repository.
2. Configure:
   | Setting | Value |
   |---|---|
   | Project name | `fitsphere-api` |
   | Framework preset | Other |
   | Root directory | `backend` |
   | Build command | leave empty |
   | Output directory | leave empty |
   | Install command | `npm install` (default) |
   | Node.js version | 20.x or 22.x (Settings → General) |
3. **Environment variables**, set separately for **Production** and **Preview**:

   | Key | Production value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `CLIENT_URL` | `https://fitsphere.vercel.app` (your client URL; comma-separate extra origins) |
   | `MONGODB_URI` | production connection string |
   | `JWT_ACCESS_SECRET` | 96 hex characters (unique) |
   | `JWT_REFRESH_SECRET` | 96 hex characters (unique) |
   | `QR_TOKEN_SECRET` | 96 hex characters (unique) |
   | `ACCESS_TOKEN_EXPIRES_IN` | `15m` |
   | `REFRESH_TOKEN_EXPIRES_IN` | `7d` |
   | `COOKIE_SAMESITE` | `lax` |
   | `COOKIE_DOMAIN` | leave empty |
   | `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | from step 3 |
   | `EMAIL_PROVIDER` | `brevo` or `resend` |
   | `BREVO_API_KEY` or `RESEND_API_KEY` | from step 4 |
   | `EMAIL_FROM` | verified sender |
   | `CRON_SECRET` | 32+ random characters |
   | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | optional, enables "Continue with Google" (set both) |
   | `GOOGLE_REDIRECT_URI` | optional; defaults to `<first CLIENT_URL>/api/v1/auth/google/callback` |

   For Google sign-in, add `https://<your-frontend-domain>/api/v1/auth/google/callback` as an **Authorized redirect URI** on the OAuth client in Google Cloud Console. The callback deliberately goes through the frontend domain (the `/api` rewrite) so the session cookie is first-party. Add the Preview domain too if you test Google on previews, and set `GOOGLE_REDIRECT_URI` there explicitly.

   Generate secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Use different secrets for Preview and Production. Never set `RELAX_RATE_LIMITS` here.
4. **Deploy.** Then check:
   ```bash
   curl https://fitsphere-api.vercel.app/api/v1/health
   # {"success":true,"message":"FitSphere API is healthy","data":{"status":"ok","database":"connected",...}}
   ```
   A response of `database: "unreachable"` means the Atlas network access or credentials are wrong. A crash at startup means environment validation failed: open **Deployments → (latest) → Functions / Logs** to see the list of invalid keys.

### How the function works

- `backend/vercel.json` rewrites every path to `/api`, which Vercel maps to `api/index.js`. That file exports the Express app; there is no `app.listen()`.
- The Mongo connection promise is cached on `globalThis`, so warm invocations reuse it and cold starts connect lazily on the first request.
- `maxDuration` is 30 seconds.
- **Cron jobs** are declared in the same file: `daily-maintenance` at 02:30 UTC and `email-retry` at 03:00 UTC. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when the `CRON_SECRET` variable is set. Crons run on **production deployments only**; the Hobby plan allows daily schedules, which these are. Check them under **Settings → Cron Jobs**, where you can also trigger a run manually.

## 6. Vercel: frontend project

1. Edit `frontend/vercel.json` and replace the placeholder with your API's production domain:
   ```json
   { "source": "/api/:path*", "destination": "https://fitsphere-api.vercel.app/api/:path*" }
   ```
   Commit and push.
2. **Add New → Project → Import** the same repository again.
   | Setting | Value |
   |---|---|
   | Project name | `fitsphere` |
   | Framework preset | Vite |
   | Root directory | `frontend` |
   | Build command | `npm run build` |
   | Output directory | `dist` |
3. **Environment variables** (Production and Preview): `VITE_API_BASE_URL=/api/v1`, and `VITE_SUPPORT_EMAIL` (the contact/grievance address shown in the footer and legal pages).
4. **Deploy.**

`frontend/vercel.json` also provides:
- The SPA fallback (all non-file routes serve `index.html`, so deep links such as `/app/workouts` work).
- Long-term caching for hashed assets.
- Security headers: `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and a `Permissions-Policy` that allows the camera for the QR scanner.

### Why the rewrite instead of calling the API domain

Through the rewrite, the browser sees the API as same-origin. The refresh cookie is first-party (`SameSite=Lax`) and survives third-party cookie blocking, and no CORS preflights are needed. If you prefer calling the API domain directly:
- set `VITE_API_BASE_URL=https://fitsphere-api.vercel.app/api/v1`
- set `COOKIE_SAMESITE=none` on the API
- make sure `CLIENT_URL` contains the client origin

Expect session restore to fail in browsers that block third-party cookies.

### Preview deployments

The rewrite in `vercel.json` points at one fixed API URL, so preview clients talk to the production API by default. Options:
- Keep it (simple; previews use production data, so be careful), or
- Point the rewrite at a stable preview API alias (for example, assign a custom domain such as `api-preview.yourdomain.com` to the API project's `preview` branch), and add the preview client origins to that API's `CLIENT_URL`.

CSRF and CORS checks compare exact origins. Every client origin that should sign in must be listed in the API's `CLIENT_URL`.

## 7. Connect the two and prepare the database

Now run the database preparation from step 2.5 (`sync-indexes` and `seed:exercises`) if you haven't yet.


1. Set the API's `CLIENT_URL` to the final client URL (and custom domain, if any). Redeploy the API, because environment changes apply only to new deployments.
2. With custom domains, add them in each project's **Settings → Domains** and update `CLIENT_URL` and the `frontend/vercel.json` rewrite accordingly.

## 8. Create the first administrator

Admins cannot be created through the API. Run the bootstrap script locally against the production database:

```bash
cd backend
# bash (uses the file pulled in step 2)
ADMIN_EMAIL=you@yourdomain.com ADMIN_NAME="Your Name" ADMIN_PASSWORD='a-long-unique-passphrase' \
  node --env-file=.env.production.local src/scripts/create-admin.js
```

```powershell
# PowerShell
$env:ADMIN_EMAIL="you@yourdomain.com"; $env:ADMIN_NAME="Your Name"; $env:ADMIN_PASSWORD="a-long-unique-passphrase"
node --env-file=.env.production.local src/scripts/create-admin.js
```

If the email already has an account, the admin role is added to it. Otherwise a new verified account with `member` + `admin` roles is created (the password must be at least 12 characters). The action is written to the audit log. Clear the variables from your shell afterwards.

## 9. Post-deployment verification checklist

Run this against the production client URL:

- [ ] `GET /api/v1/health` returns `status: ok` through the client domain (`https://fitsphere.vercel.app/api/v1/health`), which proves the rewrite works
- [ ] Register a new account; the verification email arrives and the link verifies the account
- [ ] Reload the page while signed in; the session is restored, which proves the refresh cookie works
- [ ] Forgot password: the email arrives, the reset works and old sessions are signed out
- [ ] Upload a profile photo; it appears, and the asset is in Cloudinary under `fitsphere/avatars/<userId>`
- [ ] Register a gym; it shows as pending and is not visible in Discover
- [ ] As admin, approve the gym; the owner gets a notification and email, and the gym appears in Discover
- [ ] Create a plan, request membership from another account, then approve it as the owner
- [ ] Open the member's digital pass and check in from the owner's attendance page; a second check-in returns "already checked in"
- [ ] Become a trainer, get verified, accept a client and confirm that client data shows only the granted scopes; revoke a scope and confirm access is denied
- [ ] Book a session; try to book the same slot from another account and get a conflict
- [ ] **Settings → Cron Jobs:** run `daily-maintenance` manually and check the logs for a 200 response
- [ ] Mobile check: open the site on a phone and confirm the bottom navigation, the "More" sheet and the camera scanner permission prompt work

You can also run the Playwright suite against a deployment, but only against an environment seeded with the demo data (never production):

```bash
cd frontend
E2E_BASE_URL=https://<preview-client-url> npm run test:e2e
```

## 10. Operations

| Task | How |
|---|---|
| Logs | Vercel → project → Logs (function logs include email failures and error stacks; responses never include stacks) |
| Rotate JWT secrets | Change `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` and redeploy. All users are signed out |
| Rotate QR secret | Change `QR_TOKEN_SECRET`. Open passes stop validating; members just reopen their pass |
| Database backups | Atlas M10+ has continuous backups; on M0, schedule `mongodump` exports |
| Failed emails | `EmailLog` documents with `status: "failed"` and `lastError`. Retried daily by cron |
| Rate limits | Stored in the `RateLimitHit` collection (TTL). Delete a key to unblock a user immediately |
| Data requests | Users export their data from Profile → Privacy (`GET /users/me/export`) and request deletion there. Erasure runs after `deletionGraceDays` (admin setting) |

## Limitations on Vercel and the alternatives used

| Constraint | Alternative implemented |
|---|---|
| No persistent process, so no Socket.IO | Notifications poll every 30 s through `/notifications/unread-count`. `realtime.service.js` is the integration point for Ably or Pusher |
| In-memory rate limits are per instance | Authentication-critical limiters use a MongoDB store shared by all instances |
| No background workers | Vercel Cron (daily on Hobby) for membership expiry, reminders, account erasure and email retries. Membership validity is also checked live at check-in |
| Function bodies are size-limited | Images upload directly from the browser to Cloudinary with a server signature; the API only verifies and records them |
