# API documentation

Base URL: `/api/v1`, for example `http://localhost:5000/api/v1` locally or `https://<client-domain>/api/v1` through the client's rewrite in production.

## Conventions

**Authentication.** Protected endpoints require `Authorization: Bearer <accessToken>`. Access tokens come from `login`, `register` and `refresh` and expire after 15 minutes. The refresh token is an httpOnly cookie (`fs_rt`, path `/api/v1/auth`) that the browser sends automatically.

**Cookie endpoints** (`register`, `login`, `refresh`, `logout`, `logout-all`, `PATCH /users/me/password`, `deactivate`, `deletion-request`) also require:
- an `Origin` (or `Referer`) listed in `CLIENT_URL`
- the header `X-WellStreak-Client: web`

Requests from browsers need `withCredentials: true`.

**Envelope.**

```json
{ "success": true, "message": "Request completed successfully", "data": {}, "meta": { "page": 1, "limit": 20, "total": 3, "totalPages": 1 } }
{ "success": false, "message": "Validation failed", "errors": [{ "field": "email", "message": "Invalid email" }], "code": "VALIDATION_ERROR" }
```

**Validation.** Bodies are validated with strict Zod schemas, so unknown fields are rejected (400). ObjectIds are validated before reaching the database.

**Pagination.** `?page=1&limit=20` (limit ≤ 100). Paged responses include `meta`.

**Status codes.**

| Code | Meaning |
|---|---|
| 200 / 201 | Success / created |
| 400 | Validation error or invalid state transition |
| 401 | Missing or invalid token (`TOKEN_EXPIRED` → call `/auth/refresh`) |
| 403 | Authenticated but not allowed (`NO_DATA_ACCESS`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_INACTIVE`, `CSRF_ORIGIN`, `CSRF_HEADER`) |
| 404 | Not found, **or** exists but belongs to someone else (avoids leaking existence) |
| 409 | Conflict (duplicate membership, double booking, duplicate check-in) |
| 429 | Rate limited |
| 503 | Dependency not configured (Cloudinary) or database unreachable |

**Access legend** used below: **Public** = no token; **User** = any signed-in active account; **Verified** = signed in with a verified email; role names (Member, Gym owner, Trainer, Nutritionist, Admin) = that role required. "Owner-scoped" means the service additionally checks that the caller owns the resource.

---

## Health and platform

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/health` | Public | API and database status (503 if the DB is unreachable) |
| GET | `/platform/config` | Public | Public settings: `registrationOpen`, `announcementBanner`, `uploadsEnabled`, `googleEnabled`, `realtime: "polling"` |

## Authentication `/auth`

| Method | Path | Access | Body | Notes |
|---|---|---|---|---|
| POST | `/register` | Public + CSRF | `{ name, email, password, timezone?, acceptTerms: true }` | `acceptTerms` must be `true` (stored as `termsAcceptedAt`). Creates a member account and sends a verification email. Returns `{ user, accessToken }` and sets the cookie. Blocked when `registrationOpen` is false. 10/h per IP |
| POST | `/login` | Public + CSRF | `{ email, password }` | Generic "Incorrect email or password" on failure. 10 per 15 min per IP+email |
| POST | `/refresh` | Cookie + CSRF | — | Rotates the refresh token and returns a new access token and user. Replaying an old token revokes the session family |
| POST | `/logout` | Cookie + CSRF | — | Revokes the current session family and clears the cookie |
| POST | `/logout-all` | User + CSRF | — | Revokes every session and bumps the token version |
| POST | `/verify-email` | Public | `{ token }` | Single use, 24-hour expiry |
| POST | `/resend-verification` | User | — | |
| POST | `/forgot-password` | Public | `{ email }` | Always responds 200 with the same message |
| POST | `/reset-password` | Public | `{ token, password }` | Single use, 30-minute expiry; revokes all sessions |
| GET | `/sessions` | User | — | Active sessions `{ _id, userAgent, lastUsedAt, expiresAt, current }`; `current` is resolved from the refresh cookie |
| DELETE | `/sessions/:id` | User + CSRF | — | Signs out that session (its whole rotation family) |
| GET | `/google/start?next=/app/...` | Public (browser navigation) | — | Redirects to Google with PKCE + nonce; state is kept in a signed, httpOnly `fs_oauth` cookie scoped to `/api/v1/auth/google` (10 minutes). `next` must start with `/app`. Redirects to `/login?error=google_disabled` when not configured. 30 per 15 min |
| GET | `/google/callback` | Google redirect | — | Validates state, exchanges the code, checks the ID token (`iss`, `aud`, `exp`, `nonce`, `email_verified`), then links/creates the account, sets the refresh cookie and redirects to `/auth/google/complete?next=…`. On failure redirects to `/login?error=<code>`: `google_cancelled`, `google_state`, `google_failed`, `google_unverified`, `google_not_allowed` (admin accounts), `google_mismatch`, `account_inactive`, `registration_closed` |

Passwords: 8–128 characters, at least one letter and one number.

## Current user `/users`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/me` | User | Account (including `adminPermissions`, `hasPassword`, `googleLinked`), profile and roles |
| PATCH | `/me` | User | `{ name?, profile?: { avatar excluded; dateOfBirth, gender, heightCm, currentWeightKg, targetWeightKg, fitnessGoal, activityLevel, preferredWorkoutTypes, dietaryPreference, experienceLevel, city, state, timezone, onboardingCompleted } }` |
| PATCH | `/me/password` | User + CSRF | `{ currentPassword, newPassword }`; other sessions are revoked. Google-only accounts omit `currentPassword` to set their first password |
| GET | `/me/roles` | User | Roles plus professional verification status |
| POST | `/me/roles` | Verified | `{ role: "trainer" \| "nutritionist" }`: adds the role and creates an unverified profile. `gym_owner` is granted by registering a gym; `admin` is never self-assignable |
| PATCH | `/me/notification-preferences` | User | `{ email?: { <category>: bool }, inApp?: { … } }`; `account` cannot be muted |
| GET | `/me/export` | User | Excel workbook of the caller's personal data |
| POST | `/me/deactivate` | User + CSRF | `{ password }` (Google-only accounts send `{ confirmation: "CONFIRM" }`); signs out everywhere |
| POST | `/me/deletion-request` | User + CSRF | Same body as deactivate; data is erased after the grace period |

## Personal fitness `/fitness`

Every route is scoped to the caller's own data.

| Method | Path | Description |
|---|---|---|
| GET | `/dashboard` | Overview: profile targets, latest weight, weekly workouts, today's nutrition, active goals, upcoming bookings, memberships, unread notifications, and the caller's streak | 
| GET | `/streak` | Current streak, longest streak and the last 7 days. A day counts once if it has a workout, a meal or a weigh-in, using the profile timezone. Today not logged yet does not break a streak that includes yesterday. Nothing is stored; deleting a log recalculates it |
| GET | `/activity` | Unified timeline (workouts, measurements, meals, goals, memberships, bookings); cursor-paged with `?before=<ISO date>&limit` (≤ 50) |
| GET / POST | `/goals` | List (`?status`) / create `{ type, title, description?, unit?, startValue?, currentValue?, targetValue?, targetDate? }` |
| PATCH / DELETE | `/goals/:id` | Update fields; a new `currentValue` (with optional `progressNote`) appends a progress entry; `status: completed \| abandoned` |
| GET / POST | `/exercises` | System and custom exercises (`?q&category&limit` up to 200) / create a custom exercise |
| DELETE | `/exercises/:id` | Delete your own custom exercise |
| GET / POST | `/workouts` | List (`?from&to&category&page&limit`) / create `{ title, category, date, durationMinutes?, caloriesBurned?, exercises: [{ exercise?, name, sets: [{ reps?, weightKg?, durationSeconds?, distanceKm? }], notes? }], notes?, workoutPlan? }` |
| GET | `/workouts/stats` | Weekly counts, minutes, volume and category split for charts (`?weeks`) |
| GET / PATCH / DELETE | `/workouts/:id` | |
| GET / POST | `/measurements` | `{ date, weightKg?, bodyFatPct?, waistCm?, chestCm?, hipCm?, armCm?, thighCm?, notes? }` (at least one value) |
| GET | `/measurements/series` | Time series for charts |
| PATCH / DELETE | `/measurements/:id` | |
| GET / POST | `/nutrition-logs` | `{ date, mealCategory, items: [{ name, quantity?, unit?, calories?, proteinG?, carbsG?, fatsG? }], notes? }` |
| GET | `/nutrition-logs/summary` | Daily totals over a range |
| PATCH / DELETE | `/nutrition-logs/:id` | |

## Gyms `/gyms`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/` | User | Approved gyms only. `?q&city&facilities=a,b&planType&maxPrice&lat&lng&radiusKm&page&limit`. Distance filtering uses coordinates only if the member's browser shares them; they are never stored |
| GET | `/filters` | User | Available cities, facilities and categories |
| POST | `/` | Verified | Register a gym (status `pending`, grants `gym_owner`, notifies admins) |
| GET | `/mine` | Gym owner | The caller's gyms with verification state |
| GET | `/:id` | User | Public profile with active plans. Non-approved gyms are visible only to their owner |
| PATCH | `/:id` | Gym owner, owner-scoped | Update profile fields |
| POST | `/:id/resubmit` | Gym owner, owner-scoped | `{ response }`: reply to an admin information request or resubmit after rejection |
| GET | `/:id/dashboard` | Gym owner, owner-scoped | Members, active, pending, expiring, trainers, attendance and plan stats |
| GET | `/:id/members` | Gym owner, owner-scoped | Memberships (`?status&q&expiringInDays&page`). No health data |
| GET | `/:id/attendance` | Gym owner, owner-scoped | Check-ins (`?from&to&page`) plus daily summary |
| GET | `/:id/trainers` | Gym owner, owner-scoped | Trainer and nutritionist associations (pending and accepted) |
| POST | `/:id/trainers/invite` | Gym owner, owner-scoped | `{ email, professionalType, message? }` |
| DELETE | `/:id/trainers/:connectionId` | Gym owner, owner-scoped | End an association |
| GET / POST | `/:id/plans` | Gym owner, owner-scoped | List / create `{ name, planType, durationDays? (required for custom), price, currency?, description?, benefits?, facilitiesIncluded?, terms?, isActive? }` |
| PATCH | `/:id/plans/:planId` | Gym owner, owner-scoped | Update or deactivate a plan |
| POST | `/:id/membership-requests` | Verified | `{ planId?, message? }`: request to join (status `pending`). 409 if an open membership exists |

## Memberships `/memberships`

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/` | Verified | Same as `POST /gyms/:id/membership-requests` with `{ gymId, planId?, message? }` |
| GET | `/me` | User | The caller's memberships with gym and payment summary |
| GET | `/:id` | Member or gym owner of that membership | Detail with history and payments |
| GET | `/:id/pass` | Member of that membership | Active memberships only: `{ token, qrDataUrl, expiresAt, membership }` |
| PATCH | `/:id/status` | Gym owner (all actions) / member (`cancel` only) | `{ action: approve \| reject \| cancel \| suspend \| reactivate, planId?, startDate?, note? }`. `approve` requires a plan and sets the dates |
| POST | `/:id/renew` | Gym owner, owner-scoped | `{ planId?, payment?, note? }`: extends from the current end date if still active, otherwise from today |
| POST | `/:id/payments` | Gym owner, owner-scoped | `{ amount, method: cash \| upi \| card \| bank_transfer \| other, status?, reference?, paidAt?, note? }` |
| PATCH | `/:id/payments/:paymentId` | Gym owner, owner-scoped | `{ status, note? }` |

## Attendance `/attendance`

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/check-in` | Gym owner | `{ gymId, token }`. Verifies the signature, expiry, gym ownership, membership status and dates. A valid pass is always admitted. A scan within 60 minutes of an open visit is the same visit (`sameVisit: true`, no new row). A later return is a new check-in. 60/min |
| POST | `/check-out` | Gym owner | `{ gymId, token }` or `{ gymId, attendanceId }`. Closes the open visit. |
| POST | `/check-out/me` | Member | `{ membershipId }`. The member checks themselves out. |
| PATCH | `/auto-checkout` | User | `{ hours: 6 \| 12 \| 24 }`. Default is 6. A visit still open after that many hours is closed at check-in plus the limit. |
| GET | `/history` | User | The caller's check-ins (`?gymId&from&to&page`) |

## Professionals `/trainers` and `/nutritionists`

Both prefixes expose the same routes; replace `{pro}` with `trainers` or `nutritionists`.

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/{pro}` | User | Approved professionals. `?q&specialization&city&minExperience&maxFee&mode=online\|in_person&gymId&sort=experience\|fee\|name&page` |
| GET | `/{pro}/filters` | User | Available filter values (specializations, cities) |
| GET | `/{pro}/profile` | That role | The caller's own profile |
| PATCH | `/{pro}/profile` | That role | `{ headline, bio, qualifications, certifications, specializations, experienceYears, languages, fee, currency, city, state, offersOnline, offersInPerson }` |
| POST | `/{pro}/verification` | That role | `{ note? }`: submit or resubmit for admin review. Documents are attached beforehand through `/uploads` with purpose `verification_document` |
| GET | `/{pro}/dashboard` | That role | Clients, pending requests, today's and upcoming sessions, completed count, recent client activity (only for clients that granted access) |
| GET | `/{pro}/clients` | That role | Accepted clients with their granted scopes |
| GET | `/{pro}/clients/:id` | That role, accepted connection | Client summary. Profile fields are included only where scopes allow |
| GET | `/{pro}/clients/:id/:resource` | That role, accepted connection + scope | `resource` = `workouts` (`workouts:read`), `measurements` (`weight:read` or `measurements:read`; fields filtered per scope), `nutrition-logs` (`nutrition:read`), `goals` (`goals:read`), `plans` (`plans:read`, plans the caller assigned are always visible). 403 `NO_DATA_ACCESS` otherwise |
| POST | `/trainers/clients/:id/plans` | Trainer, accepted connection | `{ templateId? , plan?, startDate? }` (one of `templateId` or an inline `plan`): assigns a copy |
| POST | `/nutritionists/clients/:id/meal-plans` | Nutritionist, accepted connection | Same for meal plans |
| GET / POST | `/{pro}/plans` | That role | Template library / create a template (workout plan for trainers, meal plan for nutritionists) |
| GET / PATCH / DELETE | `/{pro}/plans/:id` | That role, creator only | |
| GET | `/{pro}/:id` | User | Public profile (approved, or the caller's own), associated gyms and connection state with the caller |

**Workout plan body:** `{ name, description?, durationWeeks, frequencyPerWeek, exercises: [{ exercise?, name, day, sets?, reps?, restSeconds?, instructions? }], notes? }`

**Meal plan body:** `{ name, description?, durationDays, meals: [{ category, items: [foodItem], instructions? }], instructions?, dietaryNotes? }`

## Assigned plans (member view) `/plans`

| Method | Path | Description |
|---|---|---|
| GET | `/workout` | Workout plans assigned to the caller |
| GET | `/workout/:id` | Detail (assignee only) |
| POST | `/workout/:id/complete` | `{ day?, workoutId?, note? }`: record a completed session |
| GET | `/meal` | Meal plans assigned to the caller |
| GET | `/meal/:id` | Detail (assignee only) |

## Connections `/connections`

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/` | Verified | `{ type, professionalId?, gymId?, message?, permissions? }`. Members request `member_trainer` / `member_nutritionist` with offered scopes. Professionals request `trainer_gym` / `nutritionist_gym` with a `gymId`. 409 if an open connection exists |
| GET | `/` | User | Connections where the caller is the member, the professional or the gym owner (`?type&status&page`) |
| PATCH | `/:id` | Receiving party | `{ action: accept \| reject }`. Accepting a member connection creates the `DataAccessGrant` with the offered scopes in the same transaction |
| DELETE | `/:id` | Either party | Pending → `cancelled`; accepted → `revoked`. Any grant is revoked immediately |
| GET | `/:id/notes` | Member or professional of the connection | Coaching notes |
| POST | `/:id/notes` | Professional with `notes:write` | `{ body }` |

## Data permissions `/permissions`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/grants` | User | `{ given, received, scopes }`: grants the caller gave and holds, plus the scope catalogue |
| POST | `/grants` | Member of the connection | `{ connectionId, scopes: [...] }`: create or replace the active grant; the professional is notified |
| DELETE | `/grants/:id` | Member who granted it | Revoke. The next professional request is denied |

Scopes: `workouts:read`, `weight:read`, `measurements:read`, `nutrition:read`, `goals:read`, `plans:read`, `notes:write`.

## Availability and bookings

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/availability/me?type=trainer` | That role | The caller's availability |
| PUT | `/availability/me` | That role | `{ type, timezone, sessionDurationMinutes, bufferMinutes, weekly: [{ dayOfWeek, start: "HH:mm", end }], blockedDates: [{ date: "YYYY-MM-DD", reason? }] }` |
| GET | `/bookings/slots` | User | `?professionalId&type&date=YYYY-MM-DD`: free UTC slots for that day in the professional's timezone |
| POST | `/bookings` | Verified | `{ professionalId, professionalType, startAt, mode: in_person \| online, memberNote? }`. The slot must match availability. Conflicts return 409 |
| GET | `/bookings` | User | `?as=member\|professional&status=a,b&upcoming=true&from&to&page` |
| PATCH | `/bookings/:id` | Party to the booking | `{ action, startAt?, reason?, meetingLink?, location?, note? }`. Professional: `confirm`, `reject`, `complete`, `no_show`, `update_details`. Either side: `propose_reschedule` (needs `startAt`), `accept_reschedule` / `decline_reschedule` (the other side) |
| POST | `/bookings/:id/cancel` | Party to the booking | `{ reason? }` |

## Notifications `/notifications`

| Method | Path | Description |
|---|---|---|
| GET | `/` | `?unreadOnly=true&page&limit` |
| GET | `/unread-count` | `{ count, mode: "polling" }`. The client polls every 30 seconds |
| PATCH | `/read-all` | Mark all as read |
| PATCH | `/:id/read` | Mark one as read (own notifications only) |

## Uploads `/uploads`

| Method | Path | Description |
|---|---|---|
| POST | `/signature` | `{ purpose: avatar \| gym_logo \| gym_cover \| gym_gallery \| verification_document, gymId?, target?: user \| trainer \| nutritionist }`. Checks permission and returns `{ uploadUrl, cloudName, apiKey, timestamp, signature, folder, allowedFormats, maxBytes }` |
| POST | `/confirm` | `{ ...same, publicId, label? }`. Verifies folder, format and size (≤ 5 MB) through the Cloudinary Admin API, then saves the image. The previous image is deleted |
| POST | `/gym-gallery/remove` | `{ gymId, publicId }` (gym owner, owner-scoped) |

All upload routes return 503 when Cloudinary is not configured.

## Reports `/reports`

| Method | Path | Access | Body |
|---|---|---|---|
| POST | `/` | User | `{ targetType: user \| gym \| trainer \| nutritionist, targetId, reason: spam \| inappropriate \| fraud \| misleading \| harassment \| other, details? }` |

## Administration `/admin`

All routes require the `admin` role **and** the listed privilege (403 with code `ADMIN_PERMISSION` otherwise). Privileges are stored per administrator in `adminPermissions`; an admin without that field (legacy or created by `create-admin` before privileges existed) is treated as a super admin. Sensitive actions are written to the audit log.

| Method | Path | Privilege | Description |
|---|---|---|---|
| GET | `/dashboard` | any admin | Users by role and status, gyms by status, pending verifications, open reports, signups, memberships and bookings |
| GET | `/health` | any admin | Database latency, uptime, memory, Node version, integration status (email, uploads, Google, cron) and email queue |
| GET | `/analytics` | `analytics.read` | 12 monthly buckets of users, gyms, memberships, bookings and coach connections; booking status totals; top audit actions of the last 7 days |
| GET | `/team` | `admins.manage` | Administrators with their privileges, plus the privilege catalogue |
| POST | `/team` | `admins.manage` | `{ email, permissions: [...] }`. The account must exist, be active, have a verified email and a password |
| PATCH | `/team/:id` | `admins.manage` | `{ permissions: [...] }`. You cannot change your own privileges |
| DELETE | `/team/:id` | `admins.manage` | Removes the admin role (the account remains). Not allowed on yourself |
| GET | `/users` | `users.read` | `?q&role&status&page` |
| GET | `/users/:id` | `users.read` | Account, roles, profile basics and owned gyms. No health data. Each view is audited as `user.viewed` |
| PATCH | `/users/:id/status` | `users.manage` | `{ status: active \| suspended, reason? }`. Suspension revokes sessions. Admins cannot change their own status or suspend another admin |
| GET | `/gyms` | `gyms.review` | All gyms (`?q&status&page`) |
| GET | `/gyms/pending` | `gyms.review` | Verification queue |
| PATCH | `/gyms/:id/verification` | `gyms.review` | `{ action: approve \| reject \| request_info \| suspend \| reinstate, note? }`. A note is required for reject, request_info and suspend |
| GET | `/verifications` | `professionals.review` | Professional verification requests (`?type&status&page`) |
| GET | `/verifications/:id` | `professionals.review` | Detail with documents |
| PATCH | `/verifications/:id` | `professionals.review` | `{ action: approve \| reject \| request_info, note? }`. Updates the profile's `verificationStatus` |
| GET | `/professionals/:type` | `professionals.review` | Trainers or nutritionists (`?q&status&page`) |
| PATCH | `/professionals/:type/:id/status` | `professionals.review` | `{ status: suspended \| approved, note? }`. Suspended professionals disappear from discovery |
| GET | `/reports` | `reports.manage` | `?status&page` |
| PATCH | `/reports/:id` | `reports.manage` | `{ status: open \| reviewing \| resolved \| dismissed, resolutionNote? }` |
| GET | `/audit-logs` | `audit.read` | `?action&actor&page` |
| GET | `/settings` | any admin | Platform settings with descriptions |
| PUT | `/settings/:key` | `settings.manage` | `{ value }`. Type-checked per key (`registrationOpen`, `announcementBanner`, `maxGalleryImages`, `membershipReminderDays`, `deletionGraceDays`) |

## Cron `/cron`

Called by Vercel Cron with `Authorization: Bearer <CRON_SECRET>`. Any other caller gets 401.

| Method | Path | Schedule (UTC) | Work |
|---|---|---|---|
| GET | `/daily-maintenance` | 02:30 daily | Expire lapsed memberships, send renewal reminders, purge accounts past the deletion grace period |
| GET | `/email-retry` | 03:00 daily | Retry failed emails (bounded attempts) |

## Example: sign in and call a protected route

```bash
# Login (the Origin and client header are required for cookie endpoints)
curl -i -c jar.txt -H "Content-Type: application/json" \
  -H "Origin: http://localhost:5173" -H "X-WellStreak-Client: web" \
  -d '{"email":"aarav@wellstreak.dev","password":"Demo@12345"}' \
  http://localhost:5000/api/v1/auth/login

# Use the returned accessToken
curl -H "Authorization: Bearer <accessToken>" http://localhost:5000/api/v1/fitness/dashboard

# Refresh using the cookie
curl -b jar.txt -c jar.txt -X POST -H "Origin: http://localhost:5173" -H "X-WellStreak-Client: web" \
  http://localhost:5000/api/v1/auth/refresh
```
