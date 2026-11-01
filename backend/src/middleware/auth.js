import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { adminPermissionsOf } from '../constants/index.js';
import { User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Verifies the bearer access token and loads the current user on every request so that
 * suspensions, role changes and token-version bumps take effect immediately.
 */
export async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw ApiError.unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'], issuer: 'wellstreak', audience: 'wellstreak-api' });
  } catch (err) {
    if (err.name === 'TokenExpiredError') throw ApiError.unauthorized('Access token expired', 'TOKEN_EXPIRED');
    throw ApiError.unauthorized('Invalid access token', 'TOKEN_INVALID');
  }

  const user = await User.findById(payload.sub).select('+tokenVersion name email roles status emailVerified adminPermissions').lean();
  if (!user || user.tokenVersion !== payload.tv) throw ApiError.unauthorized('Session is no longer valid', 'TOKEN_INVALID');
  if (user.status !== 'active') throw ApiError.forbidden('This account is not active', 'ACCOUNT_INACTIVE');

  req.user = {
    id: String(user._id),
    _id: user._id,
    name: user.name,
    email: user.email,
    roles: user.roles,
    emailVerified: user.emailVerified,
    adminPermissions: adminPermissionsOf(user),
  };
  next();
}

/** Admin privilege check. Must run after requireRoles(ROLES.ADMIN). */
export const requirePermission = (permission) => (req, _res, next) => {
  if (!req.user?.adminPermissions?.includes(permission)) {
    throw ApiError.forbidden('Your administrator account does not have this privilege', 'ADMIN_PERMISSION');
  }
  next();
};

/** RBAC: the user must hold at least one of the given roles. Resource checks happen in services. */
export const requireRoles =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) throw ApiError.unauthorized();
    if (!roles.some((r) => req.user.roles.includes(r))) throw ApiError.forbidden('Your account does not have the required role');
    next();
  };

export function requireVerifiedEmail(req, _res, next) {
  if (!req.user?.emailVerified) throw ApiError.forbidden('Please verify your email address to use this feature', 'EMAIL_NOT_VERIFIED');
  next();
}
