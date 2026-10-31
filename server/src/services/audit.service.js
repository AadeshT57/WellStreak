import { AuditLog } from '../models/index.js';
import { logger } from '../utils/logger.js';

/** Records a sensitive action. Failures are logged but never block the action itself. */
export async function audit(req, action, { targetType, targetId, metadata } = {}, session) {
  try {
    const doc = { actor: req?.user?._id, action, targetType, targetId, metadata, ip: req?.ip };
    await AuditLog.create([doc], session ? { session } : undefined);
  } catch (err) {
    logger.error('Audit log write failed', { action, error: err?.message });
  }
}
