import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { REPORT_TARGETS } from '../constants/index.js';
import { authenticate } from '../middleware/auth.js';
import { objectId, validate } from '../middleware/validate.js';
import { createReport } from '../services/admin.service.js';
import { runDailyMaintenance } from '../services/cron.service.js';
import { retryFailedEmails } from '../services/email.service.js';
import { getAllSettings } from '../services/settings.service.js';
import { ApiError } from '../utils/ApiError.js';
import { safeEqual } from '../utils/crypto.js';
import { sendSuccess } from '../utils/response.js';

/* Public platform configuration (registration toggle, announcement banner). */
export const platformRouter = Router();
platformRouter.get('/config', async (_req, res) => {
  const settings = await getAllSettings({ publicOnly: true });
  return sendSuccess(res, {
    data: {
      ...Object.fromEntries(settings.map((s) => [s.key, s.value])),
      uploadsEnabled: env.cloudinaryEnabled,
      googleEnabled: env.googleEnabled,
      realtime: 'polling',
    },
  });
});

/* User-submitted reports for admin review. */
const reportSchema = z
  .object({
    targetType: z.enum(REPORT_TARGETS),
    targetId: objectId,
    reason: z.enum(['spam', 'inappropriate', 'fraud', 'misleading', 'harassment', 'other']),
    details: z.string().trim().max(2000).optional(),
  })
  .strict();
export const reportRouter = Router();
reportRouter.post('/', authenticate, validate({ body: reportSchema }), async (req, res) =>
  sendSuccess(res, { status: 201, message: 'Thanks — our team will review this report.', data: await createReport(req.user, req.validated.body) }),
);

/* Vercel Cron endpoints. Vercel sends "Authorization: Bearer <CRON_SECRET>". */
function requireCronSecret(req, _res, next) {
  const header = req.headers.authorization || '';
  if (!env.CRON_SECRET || !safeEqual(header, `Bearer ${env.CRON_SECRET}`)) throw ApiError.unauthorized('Invalid cron credentials');
  next();
}
export const cronRouter = Router();
cronRouter.get('/daily-maintenance', requireCronSecret, async (_req, res) => sendSuccess(res, { message: 'Maintenance complete', data: await runDailyMaintenance() }));
cronRouter.get('/email-retry', requireCronSecret, async (_req, res) => sendSuccess(res, { message: 'Email retry complete', data: await retryFailedEmails() }));
