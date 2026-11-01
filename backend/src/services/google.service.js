import crypto from 'node:crypto';
import { withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { ROLES } from '../constants/index.js';
import { User, UserProfile } from '../models/index.js';
import { hmac, randomToken, safeEqual } from '../utils/crypto.js';
import { audit } from './audit.service.js';
import { notify } from './notification.service.js';
import { getSetting } from './settings.service.js';

/**
 * Google sign-in using the OpenID Connect authorization-code flow with PKCE.
 * State, PKCE verifier and nonce travel in a short-lived, signed, httpOnly cookie scoped to
 * the Google auth routes. The ID token is received directly from Google's token endpoint over
 * TLS, so its claims are validated without fetching signing keys (OIDC Core 3.1.3.7).
 */

export const OAUTH_COOKIE = 'fs_oauth';
export const OAUTH_COOKIE_PATH = '/api/v1/auth/google';
export const OAUTH_TTL_MS = 10 * 60_000;
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export class GoogleAuthError extends Error {
  constructor(code, detail) {
    super(detail || code);
    this.code = code;
  }
}

const sign = (payload) => hmac(`${env.JWT_REFRESH_SECRET}:google-oauth`, payload);

/** Only same-app paths are allowed as post-login destinations (prevents open redirects). */
export function safeNext(next) {
  if (typeof next !== 'string' || !next.startsWith('/app') || next.includes('\\') || next.includes('//')) return '/app';
  return next.slice(0, 200);
}

export function beginGoogleAuth({ next, remember = false } = {}) {
  const state = randomToken(24);
  const verifier = randomToken(48);
  const nonce = randomToken(24);
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const payload = Buffer.from(JSON.stringify({ state, verifier, nonce, next: safeNext(next), remember: remember === true, exp: Date.now() + OAUTH_TTL_MS })).toString('base64url');

  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.googleRedirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return { url: url.toString(), cookieValue: `${payload}.${sign(payload)}` };
}

export function readOAuthCookie(value) {
  const [payload, signature] = String(value || '').split('.');
  if (!payload || !signature || !safeEqual(signature, sign(payload))) throw new GoogleAuthError('google_state');
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw new GoogleAuthError('google_state');
  }
  if (!data?.state || typeof data.exp !== 'number' || data.exp < Date.now()) throw new GoogleAuthError('google_state');
  return data;
}

async function exchangeCode(code, verifier) {
  let res;
  try {
    res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.googleRedirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new GoogleAuthError('google_failed', 'Token endpoint unreachable');
  }
  if (!res.ok) throw new GoogleAuthError('google_failed', `Token exchange failed (${res.status})`);
  const body = await res.json().catch(() => ({}));
  if (typeof body.id_token !== 'string') throw new GoogleAuthError('google_failed', 'No ID token returned');
  return body.id_token;
}

export function parseIdToken(idToken, expectedNonce) {
  const parts = String(idToken).split('.');
  if (parts.length !== 3) throw new GoogleAuthError('google_failed', 'Malformed ID token');
  let claims;
  try {
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new GoogleAuthError('google_failed', 'Malformed ID token');
  }
  const valid =
    ISSUERS.includes(claims.iss) &&
    claims.aud === env.GOOGLE_CLIENT_ID &&
    typeof claims.exp === 'number' &&
    claims.exp * 1000 > Date.now() - 60_000 &&
    typeof claims.sub === 'string' &&
    typeof claims.nonce === 'string' &&
    safeEqual(claims.nonce, expectedNonce);
  if (!valid) throw new GoogleAuthError('google_failed', 'ID token claims rejected');
  if (typeof claims.email !== 'string' || !(claims.email_verified === true || claims.email_verified === 'true')) {
    throw new GoogleAuthError('google_unverified');
  }
  const email = claims.email.trim().toLowerCase();
  const rawName = typeof claims.name === 'string' ? claims.name.trim() : '';
  return { sub: claims.sub, email, name: (rawName.length >= 2 ? rawName : email.split('@')[0]).slice(0, 80) };
}

/** Finds, links or creates the account for a verified Google identity. */
export async function resolveGoogleUser(identity, req) {
  const user =
    (await User.findOne({ googleSub: identity.sub }).select('+googleSub')) || (await User.findOne({ email: identity.email }).select('+googleSub'));

  if (user) {
    const reject = async (code, reason) => {
      await audit(req, 'auth.google_rejected', { targetType: 'user', targetId: user._id, metadata: { reason } });
      throw new GoogleAuthError(code);
    };
    // Administrators must use their password so their access stays tied to a credential WellStreak controls.
    if (user.roles.includes(ROLES.ADMIN)) await reject('google_not_allowed', 'admin_account');
    if (user.status === 'suspended') await reject('account_inactive', 'suspended');
    if (user.googleSub && user.googleSub !== identity.sub) await reject('google_mismatch', 'different_google_account');

    const linked = !user.googleSub;
    if (linked) user.googleSub = identity.sub;
    if (!user.emailVerified) {
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
    }
    // Signing in again reactivates a self-deactivated account or cancels a pending deletion.
    if (user.status === 'deactivated' || user.status === 'deletion_requested') {
      user.status = 'active';
      user.deletionRequestedAt = undefined;
      user.statusReason = undefined;
    }
    user.lastLoginAt = new Date();
    await user.save();
    if (linked) {
      await audit({ user: { _id: user._id }, ip: req?.ip }, 'auth.google_linked', { targetType: 'user', targetId: user._id });
      await notify({
        userId: user._id,
        type: 'account.google_linked',
        category: 'account',
        title: 'Google sign-in connected',
        body: 'You can now sign in with your Google account. If this was not you, change your password and contact support.',
        link: '/app/profile',
      });
    }
    return { user, isNew: false };
  }

  if (!(await getSetting('registrationOpen'))) throw new GoogleAuthError('registration_closed');
  const now = new Date();
  const created = await withTransaction(async (session) => {
    const [u] = await User.create(
      [{ name: identity.name, email: identity.email, googleSub: identity.sub, roles: ['member'], emailVerified: true, emailVerifiedAt: now, termsAcceptedAt: now, lastLoginAt: now }],
      { session },
    );
    await UserProfile.create([{ user: u._id, timezone: 'UTC' }], { session });
    return u;
  });
  await audit({ user: { _id: created._id }, ip: req?.ip }, 'auth.google_registered', { targetType: 'user', targetId: created._id });
  await notify({
    userId: created._id,
    type: 'account.welcome',
    category: 'account',
    title: 'Welcome to WellStreak',
    body: 'Complete your profile to personalise your dashboard.',
    link: '/app/onboarding',
    email: { template: 'welcome' },
  });
  return { user: created, isNew: true };
}

/** Runs the callback: validates state, exchanges the code and resolves the account. */
export async function completeGoogleAuth({ code, state, error, cookie }, req) {
  if (error) throw new GoogleAuthError(error === 'access_denied' ? 'google_cancelled' : 'google_failed');
  const saved = readOAuthCookie(cookie);
  if (!state || !safeEqual(state, saved.state) || typeof code !== 'string' || !code) throw new GoogleAuthError('google_state');
  const idToken = await exchangeCode(code, saved.verifier);
  const identity = parseIdToken(idToken, saved.nonce);
  const result = await resolveGoogleUser(identity, req);
  const fresh = await User.findById(result.user._id).select('+tokenVersion');
  return { user: fresh, isNew: result.isNew, next: saved.next, remember: saved.remember === true };
}
