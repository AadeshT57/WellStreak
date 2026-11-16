import { User } from '../models/index.js';
import { logger } from '../utils/logger.js';
import { addDays } from '../utils/time.js';
import { autoCloseVisits, expireMemberships, sendRenewalReminders } from './membership.service.js';
import { getSetting } from './settings.service.js';
import { purgeUser } from './user.service.js';

/** Idempotent daily job: safe to run more than once per day. */
export async function runDailyMaintenance() {
  const [reminderDays, graceDays] = await Promise.all([getSetting('membershipReminderDays'), getSetting('deletionGraceDays')]);
  const expired = await expireMemberships();
  const reminders = await sendRenewalReminders(reminderDays);
  const autoCheckedOut = await autoCloseVisits();

  const due = await User.find({ status: 'deletion_requested', deletionRequestedAt: { $lte: addDays(new Date(), -graceDays) } }).select('_id').limit(100).lean();
  for (const u of due) await purgeUser(u._id);

  const result = { expiredMemberships: expired, renewalReminders: reminders, autoCheckedOut, purgedAccounts: due.length };
  logger.info('Daily maintenance finished', result);
  return result;
}
