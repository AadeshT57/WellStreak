import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { RefreshTokenSession } from '../models/index.js';
import { randomToken, sha256 } from '../utils/crypto.js';

export const REFRESH_COOKIE = 'fs_rt';

export function signAccessToken(user) {
  return jwt.sign({ sub: String(user._id), tv: user.tokenVersion ?? 0 }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: Math.floor(env.accessTokenTtlMs / 1000),
    issuer: 'wellstreak',
    audience: 'wellstreak-api',
  });
}

export function verifyRefreshJwt(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET, { algorithms: ['HS256'], issuer: 'wellstreak', audience: 'wellstreak-refresh' });
}

/** Creates a refresh token and persists only its hash. */
export async function createRefreshSession(user, { family = randomToken(16), userAgent, session, persistent = false } = {}) {
  const token = jwt.sign({ sub: String(user._id), fam: family, jti: randomToken(24) }, env.JWT_REFRESH_SECRET, {
    algorithm: 'HS256',
    expiresIn: Math.floor(env.refreshTokenTtlMs / 1000),
    issuer: 'wellstreak',
    audience: 'wellstreak-refresh',
  });
  await RefreshTokenSession.create(
    [
      {
        user: user._id,
        tokenHash: sha256(token),
        family,
        expiresAt: new Date(Date.now() + env.refreshTokenTtlMs),
        userAgent: userAgent?.slice(0, 300),
        lastUsedAt: new Date(),
        persistent,
      },
    ],
    session ? { session } : undefined,
  );
  return token;
}

function baseCookieOptions() {
  const sameSite = env.COOKIE_SAMESITE;
  return {
    httpOnly: true,
    secure: env.isProduction || sameSite === 'none',
    sameSite,
    path: '/api/v1/auth',
    domain: env.COOKIE_DOMAIN,
  };
}

/**
 * A kept session survives a browser restart until the refresh token expires. Otherwise no
 * Max-Age is sent, so the browser drops the cookie when it closes.
 */
export function setRefreshCookie(res, token, { persistent = false } = {}) {
  res.cookie(REFRESH_COOKIE, token, { ...baseCookieOptions(), ...(persistent ? { maxAge: env.refreshTokenTtlMs } : {}) });
}

export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, baseCookieOptions());
}
