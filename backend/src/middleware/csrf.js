import { isAllowedClientOrigin } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const CLIENT_HEADER = 'x-wellstreak-client';

/**
 * CSRF protection for endpoints authenticated by the refresh-token cookie.
 *  1. Origin (or Referer) must be an allowed client origin.
 *  2. A custom header must be present. Browsers will not send custom headers cross-origin
 *     without a CORS preflight, which our strict CORS policy rejects for unknown origins.
 */
export function requireTrustedOrigin(req, _res, next) {
  const origin = req.headers.origin || refererOrigin(req.headers.referer);
  if (!origin || !isAllowedClientOrigin(origin)) {
    throw ApiError.forbidden('Request origin is not allowed', 'CSRF_ORIGIN');
  }
  if (req.headers[CLIENT_HEADER] !== 'web') {
    throw ApiError.forbidden('Missing client header', 'CSRF_HEADER');
  }
  next();
}

function refererOrigin(referer) {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}
