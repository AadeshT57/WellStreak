import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { idParams, validate } from '../middleware/validate.js';
import * as notifications from '../services/notification.service.js';
import { realtime } from '../services/realtime.service.js';
import { paginationQuery } from '../utils/pagination.js';
import { sendSuccess } from '../utils/response.js';

const listQuery = z.object({ ...paginationQuery, unreadOnly: z.enum(['true', 'false']).optional().transform((v) => v === 'true') });

const controller = {
  async list(req, res) {
    const { items, meta } = await notifications.listNotifications(req.user.id, req.validated.query);
    return sendSuccess(res, { data: items, meta });
  },
  async unreadCount(req, res) {
    return sendSuccess(res, { data: { count: await notifications.unreadCount(req.user.id), mode: realtime.mode } });
  },
  markRead: async (req, res) => sendSuccess(res, { message: 'Marked as read', data: await notifications.markRead(req.user.id, req.validated.params.id) }),
  markAllRead: async (req, res) => sendSuccess(res, { message: 'All notifications marked as read', data: await notifications.markAllRead(req.user.id) }),
};

const router = Router();
router.use(authenticate);
router.get('/', validate({ query: listQuery }), controller.list);
router.get('/unread-count', controller.unreadCount);
router.patch('/read-all', controller.markAllRead);
router.patch('/:id/read', validate({ params: idParams }), controller.markRead);

export default router;
