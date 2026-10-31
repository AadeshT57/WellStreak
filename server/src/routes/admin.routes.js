import { Router } from 'express';
import { z } from 'zod';
import { ALL_ROLES, PROFESSIONAL_TYPES, REPORT_STATUS, ROLES, USER_STATUS } from '../constants/index.js';
import * as ctrl from '../controllers/admin.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { idParams, objectId, validate } from '../middleware/validate.js';
import { paginationQuery } from '../utils/pagination.js';

const listQuery = z.object({ ...paginationQuery, q: z.string().trim().max(80).optional(), status: z.string().max(40).optional() });
const userQuery = listQuery.extend({ role: z.enum(ALL_ROLES).optional(), status: z.enum(USER_STATUS).optional() });
const verificationQuery = listQuery.extend({ type: z.enum(PROFESSIONAL_TYPES).optional() });
const auditQuery = z.object({ ...paginationQuery, action: z.string().trim().max(60).optional(), actor: objectId.optional() });
const note = z.string().trim().max(2000).optional();

const router = Router();
router.use(authenticate, requireRoles(ROLES.ADMIN));

router.get('/dashboard', ctrl.dashboard);

router.get('/users', validate({ query: userQuery }), ctrl.listUsers);
router.get('/users/:id', validate({ params: idParams }), ctrl.getUser);
router.patch(
  '/users/:id/status',
  validate({ params: idParams, body: z.object({ status: z.enum(['active', 'suspended']), reason: z.string().trim().max(500).optional() }).strict() }),
  ctrl.setUserStatus,
);

router.get('/gyms', validate({ query: listQuery }), ctrl.listGyms);
router.get('/gyms/pending', validate({ query: listQuery }), ctrl.pendingGyms);
router.patch(
  '/gyms/:id/verification',
  validate({ params: idParams, body: z.object({ action: z.enum(['approve', 'reject', 'request_info', 'suspend', 'reinstate']), note }).strict() }),
  ctrl.reviewGym,
);

router.get('/verifications', validate({ query: verificationQuery }), ctrl.listVerifications);
router.get('/verifications/:id', validate({ params: idParams }), ctrl.getVerification);
router.patch(
  '/verifications/:id',
  validate({ params: idParams, body: z.object({ action: z.enum(['approve', 'reject', 'request_info']), note }).strict() }),
  ctrl.reviewVerification,
);

const proParams = z.object({ type: z.enum(PROFESSIONAL_TYPES) });
router.get('/professionals/:type', validate({ params: proParams, query: listQuery }), ctrl.listProfessionals);
router.patch(
  '/professionals/:type/:id/status',
  validate({ params: proParams.extend({ id: objectId }), body: z.object({ status: z.enum(['suspended', 'approved']), note }).strict() }),
  ctrl.setProfessionalStatus,
);

router.get('/reports', validate({ query: listQuery }), ctrl.listReports);
router.patch(
  '/reports/:id',
  validate({ params: idParams, body: z.object({ status: z.enum(REPORT_STATUS), resolutionNote: note }).strict() }),
  ctrl.updateReport,
);

router.get('/audit-logs', validate({ query: auditQuery }), ctrl.listAuditLogs);

router.get('/settings', ctrl.listSettings);
router.put('/settings/:key', validate({ params: z.object({ key: z.string().max(60) }), body: z.object({ value: z.unknown() }).strict() }), ctrl.updateSetting);

export default router;
