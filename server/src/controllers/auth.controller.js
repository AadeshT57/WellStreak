import * as authService from '../services/auth.service.js';
import { REFRESH_COOKIE, clearRefreshCookie, setRefreshCookie } from '../services/token.service.js';
import { sendSuccess } from '../utils/response.js';

const meta = (req) => ({ userAgent: req.headers['user-agent'], ip: req.ip });

function respondWithSession(res, session, { status = 200, message }) {
  const { refreshToken, ...data } = session;
  setRefreshCookie(res, refreshToken);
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

export async function changePassword(req, res) {
  const session = await authService.changePassword(req.user.id, req.validated.body, meta(req));
  return respondWithSession(res, session, { message: 'Password changed. Other sessions were signed out.' });
}
