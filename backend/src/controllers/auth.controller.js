import { env } from '../config/env.js';
import * as authService from '../services/auth.service.js';
import { GoogleAuthError, OAUTH_COOKIE, OAUTH_COOKIE_PATH, OAUTH_TTL_MS, beginGoogleAuth, completeGoogleAuth } from '../services/google.service.js';
import { REFRESH_COOKIE, clearRefreshCookie, setRefreshCookie } from '../services/token.service.js';
import { logger } from '../utils/logger.js';
import { sendSuccess } from '../utils/response.js';

const meta = (req) => ({ userAgent: req.headers['user-agent'], ip: req.ip, refreshToken: req.cookies?.[REFRESH_COOKIE] });

function respondWithSession(res, session, { status = 200, message }) {
  const { refreshToken, persistent, ...data } = session;
  setRefreshCookie(res, refreshToken, { persistent });
  return sendSuccess(res, { status, message, data });
}

export async function register(req, res) {
  const session = await authService.register(req.validated.body, meta(req));
  return respondWithSession(res, session, { status: 201, message: 'Account created. Check your inbox to verify your email.' });
}

export async function login(req, res) {
  const session = await authService.login(req.validated.body, meta(req));
  return respondWithSession(res, session, { message: 'Signed in successfully' });
}

export async function refresh(req, res) {
  try {
    const session = await authService.refresh(req.cookies?.[REFRESH_COOKIE], meta(req));
    return respondWithSession(res, session, { message: 'Session refreshed' });
  } catch (err) {
    if (err?.code !== 'REFRESH_RACE') clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req, res) {
  await authService.logout(req.cookies?.[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Signed out' });
}

export async function logoutAll(req, res) {
  await authService.revokeAllSessions(req.user.id);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Signed out of all devices' });
}

export async function verifyEmail(req, res) {
  await authService.verifyEmail(req.validated.body.token);
  return sendSuccess(res, { message: 'Email verified successfully' });
}

export async function resendVerification(req, res) {
  const data = await authService.resendVerification(req.user.id);
  return sendSuccess(res, { message: data.alreadyVerified ? 'Email is already verified' : 'Verification email sent', data });
}

export async function forgotPassword(req, res) {
  await authService.forgotPassword(req.validated.body.email);
  return sendSuccess(res, { message: 'If an account exists for that email, a password reset link has been sent.' });
}

export async function resetPassword(req, res) {
  await authService.resetPassword(req.validated.body.token, req.validated.body.password);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Password updated. Please sign in with your new password.' });
}

const oauthCookieOptions = () => ({
  httpOnly: true,
  secure: env.isProduction,
  // Lax so the cookie survives the top-level redirect back from accounts.google.com.
  sameSite: 'lax',
  path: OAUTH_COOKIE_PATH,
  domain: env.COOKIE_DOMAIN,
});

const loginRedirect = (code) => `${env.appUrl}/login?error=${encodeURIComponent(code)}`;

export function googleStart(req, res) {
  if (!env.googleEnabled) return res.redirect(302, loginRedirect('google_disabled'));
  const { url, cookieValue } = beginGoogleAuth({ next: req.query.next, remember: req.query.remember === '1' });
  res.cookie(OAUTH_COOKIE, cookieValue, { ...oauthCookieOptions(), maxAge: OAUTH_TTL_MS });
  return res.redirect(302, url);
}

export async function googleCallback(req, res) {
  res.clearCookie(OAUTH_COOKIE, oauthCookieOptions());
  if (!env.googleEnabled) return res.redirect(302, loginRedirect('google_disabled'));
  try {
    const { user, isNew, next, remember } = await completeGoogleAuth(
      { code: req.query.code, state: req.query.state, error: req.query.error, cookie: req.cookies?.[OAUTH_COOKIE] },
      req,
    );
    const { refreshToken, persistent } = await authService.buildSession(user, meta(req), undefined, { persistent: remember === true });
    setRefreshCookie(res, refreshToken, { persistent });
    const destination = isNew ? '/app/onboarding' : next;
    return res.redirect(302, `${env.appUrl}/auth/google/complete?next=${encodeURIComponent(destination)}`);
  } catch (err) {
    if (err instanceof GoogleAuthError) {
      if (err.code === 'google_failed') logger.warn('Google sign-in failed', { reason: err.message });
      return res.redirect(302, loginRedirect(err.code));
    }
    logger.error('Google sign-in error', { error: err?.message });
    return res.redirect(302, loginRedirect('google_failed'));
  }
}

export async function listSessions(req, res) {
  const data = await authService.listSessions(req.user.id, req.cookies?.[REFRESH_COOKIE]);
  return sendSuccess(res, { data });
}

export async function revokeSession(req, res) {
  await authService.revokeSession(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Device signed out' });
}

export async function changePassword(req, res) {
  const session = await authService.changePassword(req.user.id, req.validated.body, meta(req));
  return respondWithSession(res, session, { message: 'Password changed. Other sessions were signed out.' });
}
