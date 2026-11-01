import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { withTransaction } from '../config/db.js';
import { adminPermissionsOf } from '../constants/index.js';
import { EmailVerificationToken, PasswordResetToken, RefreshTokenSession, User, UserProfile } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { isValidTimeZone } from '../utils/time.js';
import { sendEmail } from './email.service.js';
import { notify } from './notification.service.js';
import { getSetting } from './settings.service.js';
import { createRefreshSession, signAccessToken, verifyRefreshJwt } from './token.service.js';

const BCRYPT_COST = env.isTest ? 4 : 12;
const EMAIL_TOKEN_TTL = 24 * 3_600_000;
const RESET_TOKEN_TTL = 30 * 60_000;
// Two tabs refreshing at the same moment can present the same token; tolerate that briefly
// instead of treating it as token theft.
const ROTATION_GRACE_MS = 15_000;
// Pre-computed hash used to equalise timing when an email is not registered.
const DUMMY_HASH = bcrypt.hashSync('wellstreak-timing-equaliser', BCRYPT_COST);

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

export function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    roles: user.roles,
    status: user.status,
    emailVerified: user.emailVerified,
    adminPermissions: adminPermissionsOf(user),
    createdAt: user.createdAt,
  };
}

export async function buildSession(user, meta, family, { persistent = false } = {}) {
  const refreshToken = await createRefreshSession(user, { family, userAgent: meta?.userAgent, persistent });
  return {
    accessToken: signAccessToken(user),
    accessTokenExpiresIn: Math.floor(env.accessTokenTtlMs / 1000),
    refreshToken,
    persistent,
    user: publicUser(user),
  };
}

async function createEmailVerification(user) {
  await EmailVerificationToken.deleteMany({ user: user._id, usedAt: null });
  const token = randomToken(32);
  await EmailVerificationToken.create({ user: user._id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + EMAIL_TOKEN_TTL) });
  await sendEmail('emailVerification', user.email, { name: user.name, token });
}

export async function register({ name, email, password, timezone }, meta) {
  if (!(await getSetting('registrationOpen'))) throw ApiError.forbidden('New registrations are temporarily closed. Please try again later.');
  const existing = await User.exists({ email });
  if (existing) throw ApiError.conflict('An account with this email already exists. Try signing in instead.');

  const passwordHash = await hashPassword(password);
  const user = await withTransaction(async (session) => {
    const [created] = await User.create([{ name, email, passwordHash, roles: ['member'], termsAcceptedAt: new Date() }], { session });
    await UserProfile.create([{ user: created._id, timezone: timezone && isValidTimeZone(timezone) ? timezone : 'UTC' }], { session });
    return created;
  });

  await createEmailVerification(user);
  await notify({
    userId: user._id,
    type: 'account.welcome',
    category: 'account',
    title: 'Welcome to WellStreak',
    body: 'Verify your email, then complete your profile to personalise your dashboard.',
    link: '/app/onboarding',
    email: { template: 'welcome' },
  });

  return buildSession(user, meta);
}

export async function login({ email, password, rememberMe }, meta) {
  const user = await User.findOne({ email }).select('+passwordHash +tokenVersion');
  const valid = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !valid) throw ApiError.unauthorized('Incorrect email or password', 'INVALID_CREDENTIALS');

  if (user.status === 'suspended') {
    throw ApiError.forbidden('This account has been suspended. Contact support for help.', 'ACCOUNT_SUSPENDED');
  }
  // Signing in again reactivates a self-deactivated account or cancels a pending deletion request.
  if (user.status === 'deactivated' || user.status === 'deletion_requested') {
    user.status = 'active';
    user.deletionRequestedAt = undefined;
    user.statusReason = undefined;
  }
  user.lastLoginAt = new Date();
  await user.save();
  return buildSession(user, meta, undefined, { persistent: rememberMe === true });
}

export async function refresh(token, meta) {
  if (!token) throw ApiError.unauthorized('No session', 'NO_SESSION');
  let payload;
  try {
    payload = verifyRefreshJwt(token);
  } catch {
    throw ApiError.unauthorized('Session expired. Please sign in again.', 'SESSION_EXPIRED');
  }

  const tokenHash = sha256(token);
  const current = await RefreshTokenSession.findOne({ tokenHash });
  if (!current) throw ApiError.unauthorized('Session expired. Please sign in again.', 'SESSION_EXPIRED');

  if (current.revokedAt) {
    if (current.replacedAt && Date.now() - current.replacedAt.getTime() < ROTATION_GRACE_MS) {
      throw ApiError.unauthorized('Session refresh already in progress', 'REFRESH_RACE');
    }
    // A rotated token was replayed: assume theft and revoke the whole session family.
    await RefreshTokenSession.updateMany({ family: current.family, revokedAt: null }, { $set: { revokedAt: new Date() } });
    throw ApiError.unauthorized('Session is no longer valid. Please sign in again.', 'REFRESH_REUSED');
  }

  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || user.status !== 'active') {
    await RefreshTokenSession.updateMany({ family: current.family, revokedAt: null }, { $set: { revokedAt: new Date() } });
    throw ApiError.unauthorized('Account is not active', 'ACCOUNT_INACTIVE');
  }

  // Atomic claim prevents two concurrent requests from both rotating the same token.
  const claimed = await RefreshTokenSession.findOneAndUpdate(
    { _id: current._id, revokedAt: null },
    { $set: { revokedAt: new Date(), replacedAt: new Date(), lastUsedAt: new Date() } },
  );
  if (!claimed) throw ApiError.unauthorized('Session refresh already in progress', 'REFRESH_RACE');

  // Sessions created before this flag existed were persistent cookies.
  return buildSession(user, meta, current.family, { persistent: current.persistent !== false });
}

export async function logout(token) {
  if (!token) return;
  const current = await RefreshTokenSession.findOne({ tokenHash: sha256(token) });
  if (current) await RefreshTokenSession.updateMany({ family: current.family, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

export async function revokeAllSessions(userId) {
  await RefreshTokenSession.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

export async function verifyEmail(token) {
  const record = await EmailVerificationToken.findOne({ tokenHash: sha256(token), usedAt: null, expiresAt: { $gt: new Date() } });
  if (!record) throw ApiError.badRequest('This verification link is invalid or has expired. Request a new one.');
  record.usedAt = new Date();
  await record.save();
  await User.updateOne({ _id: record.user }, { $set: { emailVerified: true, emailVerifiedAt: new Date() } });
  return { verified: true };
}

export async function resendVerification(userId) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  if (user.emailVerified) return { alreadyVerified: true };
  await createEmailVerification(user);
  return { sent: true };
}

/** Always resolves identically so the response never reveals whether the email is registered. */
export async function forgotPassword(email) {
  const user = await User.findOne({ email, status: { $in: ['active', 'deactivated'] } });
  if (!user) return;
  await PasswordResetToken.deleteMany({ user: user._id, usedAt: null });
  const token = randomToken(32);
  await PasswordResetToken.create({ user: user._id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TOKEN_TTL) });
  await sendEmail('passwordReset', user.email, { name: user.name, token });
}

export async function resetPassword(token, password) {
  const record = await PasswordResetToken.findOneAndUpdate(
    { tokenHash: sha256(token), usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
  );
  if (!record) throw ApiError.badRequest('This reset link is invalid or has expired. Request a new one.');

  const passwordHash = await hashPassword(password);
  await User.updateOne({ _id: record.user }, { $set: { passwordHash, passwordChangedAt: new Date() } });
  await revokeAllSessions(record.user);
  await notify({
    userId: record.user,
    type: 'account.password_reset',
    category: 'account',
    title: 'Your password was reset',
    body: 'All sessions were signed out. If this was not you, contact support immediately.',
    email: { template: 'passwordChanged' },
  });
}

export async function changePassword(userId, { currentPassword, newPassword }, meta) {
  const user = await User.findById(userId).select('+passwordHash +tokenVersion');
  if (!user) throw ApiError.notFound('User not found');
  // Google-only accounts set their first password without one; everyone else must prove the current one.
  if (user.passwordHash && !(await bcrypt.compare(currentPassword || '', user.passwordHash))) {
    throw ApiError.badRequest('Current password is incorrect', [{ field: 'currentPassword', message: 'Current password is incorrect' }]);
  }
  user.passwordHash = await hashPassword(newPassword);
  user.passwordChangedAt = new Date();
  await user.save();
  const currentToken = meta?.refreshToken;
  const current = currentToken ? await RefreshTokenSession.findOne({ tokenHash: sha256(currentToken) }).select('persistent').lean() : null;
  const persistent = current ? current.persistent !== false : false;
  await revokeAllSessions(user._id);
  const fresh = await User.findById(userId).select('+tokenVersion');
  await notify({
    userId,
    type: 'account.password_changed',
    category: 'account',
    title: 'Password changed',
    body: 'Your password was changed and other sessions were signed out.',
    email: { template: 'passwordChanged' },
  });
  return buildSession(fresh, meta, undefined, { persistent });
}

/** One entry per signed-in device: the live (unrevoked) token of each session family. */
export async function listSessions(userId, currentToken) {
  const currentFamily = currentToken ? (await RefreshTokenSession.findOne({ tokenHash: sha256(currentToken) }).select('family').lean())?.family : null;
  const sessions = await RefreshTokenSession.find({ user: userId, revokedAt: null, replacedAt: null, expiresAt: { $gt: new Date() } })
    .sort({ lastUsedAt: -1 })
    .select('family userAgent lastUsedAt createdAt expiresAt')
    .lean();
  return sessions.map((s) => ({
    _id: s._id,
    userAgent: s.userAgent || null,
    lastUsedAt: s.lastUsedAt || s.createdAt,
    expiresAt: s.expiresAt,
    current: Boolean(currentFamily && s.family === currentFamily),
  }));
}

export async function revokeSession(userId, sessionId) {
  const target = await RefreshTokenSession.findOne({ _id: sessionId, user: userId }).select('family').lean();
  if (!target) throw ApiError.notFound('Session not found');
  await RefreshTokenSession.updateMany({ family: target.family, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
