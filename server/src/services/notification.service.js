import { MANDATORY_NOTIFICATION_CATEGORIES } from '../constants/index.js';
import { Notification, User, UserProfile } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { paginate } from '../utils/pagination.js';
import { logger } from '../utils/logger.js';
import { sendEmail } from './email.service.js';
import { realtime } from './realtime.service.js';

async function preferencesFor(userId) {
  const profile = await UserProfile.findOne({ user: userId }).select('notificationPreferences').lean();
  return profile?.notificationPreferences || {};
}

/**
 * Creates an in-app notification and optionally a transactional email, honouring the
 * recipient's preferences. Failures are logged and never propagate to the caller.
 *
 * @param {object} p
 * @param {string} p.userId
 * @param {string} p.type      machine-readable event type
 * @param {string} p.category  one of NOTIFICATION_CATEGORIES
 * @param {string} p.title
 * @param {string} [p.body]
 * @param {string} [p.link]    in-app route
 * @param {{template: string, data?: object}} [p.email]
 */
export async function notify({ userId, type, category, title, body, link, email }) {
  try {
    const mandatory = MANDATORY_NOTIFICATION_CATEGORIES.includes(category);
    const prefs = mandatory ? {} : await preferencesFor(userId);
    const inAppEnabled = mandatory || prefs.inApp?.[category] !== false;
    const emailEnabled = mandatory || prefs.email?.[category] !== false;

    let notification = null;
    if (inAppEnabled) {
      notification = await Notification.create({ user: userId, type, category, title, body, link });
      await realtime.publish(`user:${userId}`, 'notification', { id: notification._id, title });
    }
    if (email && emailEnabled) {
      const user = await User.findById(userId).select('email name status').lean();
      if (user && user.status === 'active') await sendEmail(email.template, user.email, { name: user.name, ...email.data });
    }
    return notification;
  } catch (err) {
    logger.error('Notification failed', { type, error: err?.message });
    return null;
  }
}

export async function notifyAdmins(payload) {
  const admins = await User.find({ roles: 'admin', status: 'active' }).select('_id').lean();
  await Promise.all(admins.map((a) => notify({ ...payload, userId: a._id })));
}

export async function listNotifications(userId, { page, limit, unreadOnly }) {
  const filter = { user: userId };
  if (unreadOnly) filter.readAt = null;
  const [result, unreadCount] = await Promise.all([
    paginate(Notification, filter, { page, limit, sort: { createdAt: -1 } }),
    Notification.countDocuments({ user: userId, readAt: null }),
  ]);
  return { ...result, meta: { ...result.meta, unreadCount } };
}

export async function unreadCount(userId) {
  return Notification.countDocuments({ user: userId, readAt: null });
}

export async function markRead(userId, id) {
  const n = await Notification.findOneAndUpdate({ _id: id, user: userId }, { $set: { readAt: new Date() } }, { new: true });
  if (!n) throw ApiError.notFound('Notification not found');
  return n;
}

export async function markAllRead(userId) {
  const r = await Notification.updateMany({ user: userId, readAt: null }, { $set: { readAt: new Date() } });
  return { updated: r.modifiedCount };
}
