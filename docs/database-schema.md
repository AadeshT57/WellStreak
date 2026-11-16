# Database schema

WellStreak uses MongoDB Atlas through Mongoose. Models live in `backend/src/models/`. All collections have `createdAt` / `updatedAt` timestamps unless noted. `toJSON` strips `__v` and internal fields (password hashes, token versions, QR pass IDs) through the shared `cleanJson` helper.

Run `npm run sync-indexes` on every new database. Several business rules are enforced by the unique and partial indexes listed below, not just by application code.

## Relationship overview

```
User ─┬─1:1── UserProfile
      ├─1:1── TrainerProfile / NutritionistProfile ──1:1── ProfessionalVerification (per type)
      ├─1:N── Gym (owner) ──1:N── MembershipPlan
      │                    └─1:N── GymMembership ──N:1── User (member)
      │                                   └─1:N── Attendance
      ├─1:N── Connection (member↔professional, professional↔gym)
      │            └─1:1 active── DataAccessGrant (member → professional scopes)
      ├─1:N── FitnessGoal, Workout, BodyMeasurement, NutritionLog, custom Exercise
      ├─1:N── WorkoutPlan / MealPlan (createdBy = professional; template or assigned copy)
      ├─1:1── Availability (per professional type)
      ├─1:N── Booking (as member or professional)
      └─1:N── Notification, RefreshTokenSession, PasswordResetToken, EmailVerificationToken
AuditLog, Report, PlatformSetting, EmailLog, RateLimitHit: system collections
```

## Enumerations

| Name | Values |
|---|---|
| Roles | `member`, `gym_owner`, `trainer`, `nutritionist`, `admin` |
| User status | `active`, `suspended`, `deactivated`, `deletion_requested` |
| Gym status | `pending`, `approved`, `rejected`, `suspended` |
| Membership status | `pending`, `active`, `expired`, `cancelled`, `suspended`, `rejected` (open = pending / active / suspended) |
| Plan types | `monthly` (30 d), `quarterly` (90), `half_yearly` (182), `yearly` (365), `custom` |
| Connection types | `member_trainer`, `member_nutritionist`, `trainer_gym`, `nutritionist_gym` |
| Connection status | `pending`, `accepted`, `rejected`, `cancelled`, `revoked` (open = pending / accepted) |
| Data-access scopes | `workouts:read`, `weight:read`, `measurements:read`, `nutrition:read`, `goals:read`, `plans:read`, `notes:write` |
| Professional verification | `unverified`, `pending`, `more_info_requested`, `approved`, `rejected`, `suspended` |
| Booking status | `requested`, `confirmed`, `rejected`, `reschedule_requested`, `cancelled`, `completed`, `no_show` (slot-blocking = requested / confirmed / reschedule_requested) |
| Booking mode | `in_person`, `online` |

## Identity and accounts

### User
| Field | Type | Notes |
|---|---|---|
| name, email | String | email unique, lowercased |
| passwordHash | String | bcrypt; `select: false`. Absent for Google-only accounts |
| googleSub | String | Google account ID; `select: false`; partial unique index |
| roles | [String] | at least one; `admin` only via `create-admin` or a super admin |
| adminPermissions | [String] | admin privileges; unset means every privilege (super admin) |
| termsAcceptedAt | Date | when the Terms of Use and Privacy Policy were accepted |
| status, statusReason | String | |
| emailVerified, emailVerifiedAt | Boolean, Date | |
| tokenVersion | Number | bumped to invalidate all access tokens (password change, logout-all, suspension); `select: false` |
| lastLoginAt, passwordChangedAt, deletionRequestedAt | Date | |

Indexes: `email` unique; `googleSub` unique (partial, only when set); `status`; `{ roles, status }`; `{ createdAt: -1 }`.

### UserProfile
Personal, optional details: `avatar` (Cloudinary `{ url, publicId }`), `dateOfBirth`, `gender`, `heightCm`, `currentWeightKg`, `targetWeightKg`, `fitnessGoal`, `activityLevel`, `preferredWorkoutTypes`, `dietaryPreference`, `experienceLevel`, `city`, `state`, `timezone`, `onboardingCompleted`, `notificationPreferences.{email,inApp}.<category>`.

Indexes: `user` unique.

### RefreshTokenSession
`user`, `tokenHash` (SHA-256 of the opaque token, unique), `family` (all rotations from one login), `expiresAt`, `revokedAt`, `replacedAt`, `userAgent`, `lastUsedAt`. Presenting an already-rotated token revokes the whole family.

Indexes: `tokenHash` unique; `user`; `family`; TTL on `expiresAt`.

### PasswordResetToken / EmailVerificationToken
`user`, `tokenHash` (unique), `expiresAt`, `usedAt`. Raw tokens exist only in the email link.

Indexes: `tokenHash` unique; `user`; TTL on `expiresAt`.

## Professionals

### TrainerProfile / NutritionistProfile
Same shape, separate collections so each identity is verified and listed independently: `user` (unique), `headline`, `bio`, `avatar`, `qualifications`, `certifications [{ name, issuer, year }]`, `specializations`, `experienceYears`, `languages`, `fee`, `currency`, `city`, `cityKey` (lowercase, derived), `state`, `offersOnline`, `offersInPerson`, `verificationStatus`, `verifiedAt`.

Indexes: `user` unique; `{ verificationStatus, specializations }`; `{ verificationStatus, cityKey }`; `{ verificationStatus, experienceYears: -1 }`.

### ProfessionalVerification
`user`, `professionalType`, `status` (`pending` / `more_info_requested` / `approved` / `rejected`), `submissionNote`, `documents [{ label, url, publicId }]`, `reviewNote`, `reviewedBy`, `reviewedAt`, `history [{ action, by, note, at }]`.

Indexes: `{ user, professionalType }` unique; `{ status, createdAt }`.

## Gyms and memberships

### Gym
`owner`, `name`, `slug` (unique), `description`, `logo`, `coverImage`, `gallery[]`, `address { line1, line2, city, state, postalCode, country }`, `cityKey`, optional `location` (GeoJSON point), `timezone`, `contactPhone`, `email`, `operatingHours [{ day, open, close, closed }]`, `facilities`, `workoutCategories`, `status`, `verification { submittedAt, reviewedAt, reviewedBy, reviewNote, infoRequest, infoRequestedAt, ownerResponse, history[] }`.

Only `approved` gyms appear in discovery.

Indexes: `slug` unique; `owner`; `cityKey`; `{ status, cityKey }`; `{ status, facilities }`; text on `name` + `description`; sparse 2dsphere on `location`.

### MembershipPlan
`gym`, `name`, `description`, `planType`, `durationDays`, `price`, `currency`, `benefits`, `facilitiesIncluded`, `terms`, `isActive`.

Indexes: `{ gym, isActive }`; `{ isActive, planType, price }`.

### GymMembership
| Field | Notes |
|---|---|
| member, gym, plan | references |
| planSnapshot `{ name, durationDays, price, currency }` | frozen at activation so later plan edits don't rewrite history |
| status, isOpen | `isOpen` is derived on save |
| requestMessage, startDate, endDate | |
| passId | random identifier used in signed QR tokens; `select: false`, never the database ID |
| payments `[{ amount, method, status, reference, paidAt, note, recordedBy }]` | manual payment records |
| history `[{ action, by, note, at }]` | lifecycle audit |
| renewalReminderSentAt | set by the daily cron |

Virtual `paymentSummary` gives `{ paid, due, status }`.

Indexes:
- `{ member, gym }` **unique where `isOpen: true`**, so a member has at most one pending/active/suspended membership per gym.
- `passId` unique where it is set.
- `{ gym, status, endDate }`, `{ member, status }`, `{ status, endDate }` (expiry cron).

### Attendance
`membership`, `member`, `gym`, `checkedInAt`, `dayKey` (`YYYY-MM-DD` in the gym's timezone), `checkedInBy`, `method: 'qr'`, `checkedOutAt`, `checkedOutBy`, `checkOutMethod` (`qr`, `self`, or `auto`).

Indexes: `{ gym, checkedInAt: -1 }`; `{ member, checkedInAt: -1 }`; `{ member, checkedOutAt, checkedInAt: -1 }`. A scan within 60 minutes of an open visit does not insert a row. A later return does. If nobody checks out, the visit closes at check-in plus the member's limit (6 hours by default, or 12 or 24).

## Connections and permissions

### Connection
`type`, `status`, `isOpen` (derived), `initiatedBy`, `member` (member↔professional types), `professional`, `gym` (professional↔gym types), `message`, `requestedPermissions`, `grantedPermissions` (snapshot kept in sync with the grant), `acceptedAt`, `rejectedAt`, `cancelledAt`, `revokedAt`, `endedBy`, `notes [{ author, body, createdAt }]` (coaching notes).

Member↔gym relationships use `GymMembership` instead, because they have their own lifecycle (plans, payments, expiry).

Indexes:
- `{ type, member, professional }` unique where open and `member` is set.
- `{ type, professional, gym }` unique where open and `gym` is set.
- `{ professional, type, status }`, `{ member, status }`, `{ gym, type, status }`.

### DataAccessGrant
`member`, `grantee`, `granteeRole`, `connection`, `scopes[]`, `status` (`active` / `revoked`), `grantedAt`, `revokedAt`, `revokedBy`.

This is the authoritative permission record. Every professional read of member data checks for an active grant containing the required scope at request time, so a revocation blocks the very next request.

Indexes: `connection` unique where `status: 'active'`; `{ grantee, member, status }`; `{ member, status }`.

## Personal fitness

All records carry `user` and are only ever queried with the authenticated user's ID (or, for professionals, a member ID that has passed the connection + scope check).

| Collection | Key fields | Indexes |
|---|---|---|
| FitnessGoal | `type`, `title`, `description`, `unit`, `startValue`, `currentValue`, `targetValue`, `targetDate`, `status`, `completedAt`, `progress [{ value, note, at }]` | `{ user, status, createdAt: -1 }` |
| Exercise | `name`, `category`, `muscleGroups`, `equipment`, `instructions`, `createdBy` (null = system), `isSystem` | `{ isSystem, category, name }`, `{ createdBy, name }`, text on `name` |
| Workout | `title`, `category`, `date`, `durationMinutes`, `caloriesBurned`, `exercises [{ exercise, name, sets [{ reps, weightKg, durationSeconds, distanceKm }], notes }]`, `notes`, `workoutPlan` | `{ user, date: -1 }`, `{ user, category, date: -1 }` |
| BodyMeasurement | `date`, `weightKg`, `bodyFatPct`, `waistCm`, `chestCm`, `hipCm`, `armCm`, `thighCm`, `notes` | `{ user, date: -1 }` |
| NutritionLog | `date`, `mealCategory`, `items [{ name, quantity, unit, calories, proteinG, carbsG, fatsG }]`, `notes`, `totals` (computed on save) | `{ user, date: -1 }` |

There is no streak collection. `GET /fitness/streak` groups the `date` of `Workout`, `NutritionLog` and `BodyMeasurement` into calendar days in the user's `timezone`. The current run, the longest run and the last seven days are calculated on read.

## Plans

### WorkoutPlan
`createdBy`, `name`, `description`, `durationWeeks`, `frequencyPerWeek`, `exercises [{ exercise, name, day, sets, reps, restSeconds, instructions }]`, `notes`, `isTemplate`, `assignedTo`, `sourceTemplate`, `startDate`, `status`, `completions [{ date, day, workout, note }]`.

Templates live in the professional's library. Assigning a plan creates a **copy** (`isTemplate: false`, `assignedTo`), so editing the template never changes a client's plan retroactively.

Indexes: `{ createdBy, isTemplate, createdAt: -1 }`; `{ assignedTo, status }`.

### MealPlan
`createdBy`, `name`, `description`, `durationDays`, `meals [{ category, items[], instructions }]`, `instructions`, `dietaryNotes`, `isTemplate`, `assignedTo`, `sourceTemplate`, `startDate`, `status`. Same template/copy model and indexes as workout plans.

## Scheduling

### Availability
`user`, `professionalType`, `timezone`, `sessionDurationMinutes`, `bufferMinutes`, `weekly [{ dayOfWeek, start, end }]`, `blockedDates [{ date, reason }]`, `bookingVersion`.

`bookingVersion` is incremented inside every booking transaction, so two concurrent bookings for the same professional are serialised; the overlap check then rejects the later one with 409 Conflict.

Indexes: `{ user, professionalType }` unique.

### Booking
`member`, `professional`, `professionalType`, `startAt`, `endAt` (UTC), `mode`, `location`, `meetingLink`, `fee`, `currency`, `status`, `blocksSlot` (derived), `memberNote`, `professionalNote`, `rescheduleProposal { startAt, endAt, proposedBy, reason, previousStatus }`, `cancelledBy`, `cancellationReason`, `history[]`.

Indexes: `{ professional, startAt }` **unique where `blocksSlot: true`** (database-level double-booking guard); `{ professional, status, startAt }`; `{ member, status, startAt }`.

## System

| Collection | Purpose | Notable indexes |
|---|---|---|
| Notification | `user`, `type`, `category`, `title`, `body`, `link`, `readAt` | `{ user, readAt, createdAt: -1 }`; TTL 180 days |
| AuditLog | `actor`, `action`, `targetType`, `targetId`, `metadata`, `ip` (createdAt only) | `createdAt`, `{ actor, createdAt }`, `{ action, createdAt }`, `{ targetType, targetId }` |
| Report | `reporter`, `targetType`, `targetId`, `reason`, `details`, `status`, `resolutionNote`, `resolvedBy`, `resolvedAt` | `{ status, createdAt }`, `{ targetType, targetId }` |
| PlatformSetting | `key` (unique), `value`, `updatedBy`. Keys: `registrationOpen`, `announcementBanner`, `maxGalleryImages`, `membershipReminderDays`, `deletionGraceDays` | `key` unique |
| EmailLog | `to`, `template`, `subject`, `html`/`text` (hidden), `status`, `attempts`, `lastError`, `providerMessageId`, `sentAt` | `{ status, attempts, createdAt }`; TTL 30 days |
| RateLimitHit | `key`, `hits`, `resetAt`. Shared rate-limit store for serverless instances | `key` unique; TTL on `resetAt` |

## Data handling rules

- Passwords are bcrypt-hashed. Refresh, reset and verification tokens are stored only as SHA-256 hashes.
- Multi-document writes use transactions: accepting a connection together with its grant, booking creation, membership activation and data deletion.
- Lists are paginated (`page`, `limit`, maximum 100) and return `meta { page, limit, total, totalPages }`.
- Soft states are used where history matters (memberships, connections, grants, bookings change status instead of being deleted). Personal logs are hard-deleted when the user deletes them.
- Account deletion: `deletion-request` marks the user. After `deletionGraceDays` the daily cron deletes their profile, goals, workouts, measurements, nutrition logs, notifications and assigned plans, revokes grants and connections, cancels open memberships and anonymises the `User` document. Audit logs keep only the user ID.
- `GET /users/me/export` returns the user's own data as an Excel workbook.
- No exact member location is stored; only an optional city/state the member chooses to provide.
