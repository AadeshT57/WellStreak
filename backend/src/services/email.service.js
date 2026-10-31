import { getEmailProvider } from '../emails/providers.js';
import { templates } from '../emails/templates.js';
import { EmailLog } from '../models/index.js';
import { logger } from '../utils/logger.js';

const MAX_ATTEMPTS = 5;

async function deliver(log, content) {
  const provider = getEmailProvider();
  log.attempts += 1;
  try {
    const result = await provider.send({ to: log.to, subject: log.subject, html: content.html, text: content.text });
    log.status = 'sent';
    log.sentAt = new Date();
    log.providerMessageId = result?.messageId;
    log.lastError = undefined;
  } catch (err) {
    log.status = 'failed';
    log.lastError = String(err?.message || err).slice(0, 1000);
    logger.warn('Email delivery failed', { template: log.template, attempts: log.attempts, error: log.lastError });
  }
  await log.save();
  return log.status === 'sent';
}

/**
 * Renders and sends a transactional email. Never throws: email failures must not roll back or
 * fail the business operation that triggered them. Failed sends are retried by the cron job.
 */
export async function sendEmail(template, to, data = {}) {
  try {
    const render = templates[template];
    if (!render) throw new Error(`Unknown email template: ${template}`);
    const content = render(data);
    const log = await EmailLog.create({ to, template, subject: content.subject, html: content.html, text: content.text });
    return await deliver(log, content);
  } catch (err) {
    logger.error('Email could not be queued', { template, error: err?.message });
    return false;
  }
}

export async function retryFailedEmails(limit = 50) {
  const logs = await EmailLog.find({ status: { $in: ['failed', 'pending'] }, attempts: { $lt: MAX_ATTEMPTS } })
    .select('+html +text')
    .sort({ createdAt: 1 })
    .limit(limit);
  let sent = 0;
  for (const log of logs) {
    if (await deliver(log, { html: log.html, text: log.text })) sent += 1;
  }
  return { attempted: logs.length, sent };
}
