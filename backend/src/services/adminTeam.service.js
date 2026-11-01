import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { ADMIN_PERMISSIONS, ADMIN_PERMISSION_LABELS, ROLES, adminPermissionsOf } from '../constants/index.js';
import { AuditLog, Booking, Connection, EmailLog, Gym, GymMembership, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sameId } from './access.service.js';
import { audit } from './audit.service.js';
import { notify } from './notification.service.js';

/* ============================ Admin team ============================ */

const teamView = (u) => {
  const permissions = adminPermissionsOf(u);
  return {
    _id: u._id,
    name: u.name,
    email: u.email,
    status: u.status,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    permissions,
    superAdmin: permissions.includes('admins.manage'),
  };
};

export async function listTeam() {
  const admins = await User.find({ roles: ROLES.ADMIN }).select('name email status roles adminPermissions lastLoginAt createdAt').sort({ createdAt: 1 }).lean();
  return {
    admins: admins.map(teamView),
    catalogue: ADMIN_PERMISSIONS.map((key) => ({ key, label: ADMIN_PERMISSION_LABELS[key] })),
  };
}

/** Promotes an existing, verified, password-holding account to administrator. */
export async function addAdmin(req, { email, permissions }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) throw ApiError.notFound('No WellSphere account uses this email. Ask them to register first.');
  if (user.roles.includes(ROLES.ADMIN)) throw ApiError.conflict('This account is already an administrator');
  if (user.status !== 'active' || !user.emailVerified) throw ApiError.badRequest('Only active accounts with a verified email can become administrators');
  // Admins cannot use Google sign-in, so they need a password before they can sign in to the admin portal.
  if (!user.passwordHash) throw ApiError.badRequest('This account signs in with Google only. Ask them to set a password in their profile first.');

  user.roles.push(ROLES.ADMIN);
  user.adminPermissions = [...new Set(permissions)];
  await user.save();
  await audit(req, 'admin.granted', { targetType: 'user', targetId: user._id, metadata: { permissions: user.adminPermissions } });
  await notify({
    userId: user._id,
    type: 'account.admin_granted',
    category: 'account',
    title: 'You are now a WellSphere administrator',
    body: 'Switch to the Admin role from the role switcher to open the admin portal.',
    link: '/app/admin',
  });
  return teamView(user.toObject());
}

async function loadAdmin(req, id) {
  if (sameId(id, req.user.id)) throw ApiError.badRequest('You cannot change your own administrator privileges');
  const user = await User.findOne({ _id: id, roles: ROLES.ADMIN });
  if (!user) throw ApiError.notFound('Administrator not found');
  return user;
}

export async function updateAdmin(req, id, { permissions }) {
  const user = await loadAdmin(req, id);
  const before = adminPermissionsOf(user);
  user.adminPermissions = [...new Set(permissions)];
  await user.save();
  await audit(req, 'admin.permissions_updated', { targetType: 'user', targetId: user._id, metadata: { before, after: user.adminPermissions } });
  return teamView(user.toObject());
}

export async function removeAdmin(req, id) {
  const user = await loadAdmin(req, id);
  const before = adminPermissionsOf(user);
  user.roles = user.roles.filter((r) => r !== ROLES.ADMIN);
  if (!user.roles.length) user.roles = [ROLES.MEMBER];
  user.adminPermissions = undefined;
  await user.save();
  await audit(req, 'admin.revoked', { targetType: 'user', targetId: user._id, metadata: { before } });
  await notify({
    userId: user._id,
    type: 'account.admin_revoked',
    category: 'account',
    title: 'Administrator access removed',
    body: 'Your account no longer has access to the admin portal.',
  });
  return { _id: user._id };
}

/* ============================ Analytics ============================ */

function lastMonths(count) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

const monthly = (Model, start, match = {}) =>
  Model.aggregate([
    { $match: { createdAt: { $gte: start }, ...match } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
  ]);

/** Platform growth and activity. Aggregate counts only; no individual health records. */
export async function analytics() {
  const months = lastMonths(12);
  const start = new Date(`${months[0]}-01T00:00:00.000Z`);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [users, gyms, memberships, bookings, connections, bookingStatus, topActions] = await Promise.all([
    monthly(User, start),
    monthly(Gym, start),
    monthly(GymMembership, start),
    monthly(Booking, start),
    monthly(Connection, start, { type: { $in: ['member_trainer', 'member_nutritionist'] } }),
    Booking.aggregate([{ $match: { createdAt: { $gte: start } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    AuditLog.aggregate([
      { $match: { createdAt: { $gte: weekAgo } } },
      { $group: { _id: '$action', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]),
  ]);
  const byMonth = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
  const series = { users: byMonth(users), gyms: byMonth(gyms), memberships: byMonth(memberships), bookings: byMonth(bookings), connections: byMonth(connections) };
  return {
    months: months.map((month) => ({
      month,
      users: series.users[month] || 0,
      gyms: series.gyms[month] || 0,
      memberships: series.memberships[month] || 0,
      bookings: series.bookings[month] || 0,
      connections: series.connections[month] || 0,
    })),
    bookingStatus: Object.fromEntries(bookingStatus.map((r) => [r._id, r.count])),
    topActions: topActions.map((r) => ({ action: r._id, count: r.count })),
  };
}

/* ============================ System health ============================ */

export async function systemHealth() {
  let database = { status: 'unreachable', latencyMs: null };
  try {
    const started = performance.now();
    await mongoose.connection.db.admin().ping();
    database = { status: 'connected', latencyMs: Math.round(performance.now() - started) };
  } catch {
    // reported as unreachable
  }
  const [failedEmails, pendingEmails] = await Promise.all([EmailLog.countDocuments({ status: 'failed' }), EmailLog.countDocuments({ status: 'pending' })]);
  return {
    database,
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    node: process.version,
    environment: env.NODE_ENV,
    region: process.env.VERCEL_REGION || null,
    integrations: {
      uploads: env.cloudinaryEnabled,
      email: env.EMAIL_PROVIDER,
      googleSignIn: env.googleEnabled,
      cron: Boolean(env.CRON_SECRET),
    },
    emailQueue: { failed: failedEmails, pending: pendingEmails },
  };
}
