import { Router } from 'express';
import { z } from 'zod';
import { ADMIN_PERMISSIONS, ALL_ROLES, PROFESSIONAL_TYPES, REPORT_STATUS, ROLES, USER_STATUS } from '../constants/index.js';
import * as ctrl from '../controllers/admin.controller.js';
import { authenticate, requirePermission, requireRoles } from '../middleware/auth.js';
import { idParams, objectId, validate } from '../middleware/validate.js';
import { paginationQuery } from '../utils/pagination.js';

const listQuery = z.object({ ...paginationQuery, q: z.string().trim().max(80).optional(), status: z.string().max(40).optional() });
const userQuery = listQuery.extend({ role: z.enum(ALL_ROLES).optional(), status: z.enum(USER_STATUS).optional() });
const verificationQuery = listQuery.extend({ type: z.enum(PROFESSIONAL_TYPES).optional() });
const auditQuery = z.object({ ...paginationQuery, action: z.string().trim().max(60).optional(), actor: objectId.optional() });
const note = z.string().trim().max(2000).optional();

const permissionList = z.array(z.enum(ADMIN_PERMISSIONS)).min(1, 'Choose at least one privilege').max(ADMIN_PERMISSIONS.length);

const router = Router();
router.use(authenticate, requireRoles(ROLES.ADMIN));
const can = requirePermission;

// Available to every administrator; content is limited by the privileges below.
router.get('/dashboard', ctrl.dashboard);
router.get('/health', ctrl.health);

router.get('/analytics', can('analytics.read'), ctrl.analytics);

router.get('/team', can('admins.manage'), ctrl.listTeam);
router.post('/team', can('admins.manage'), validate({ body: z.object({ email: z.string().trim().toLowerCase().email(), permissions: permissionList }).strict() }), ctrl.addAdmin);
router.patch('/team/:id', can('admins.manage'), validate({ params: idParams, body: z.object({ permissions: permissionList }).strict() }), ctrl.updateAdmin);
router.delete('/team/:id', can('admins.manage'), validate({ params: idParams }), ctrl.removeAdmin);

router.get('/users', can('users.read'), validate({ query: userQuery }), ctrl.listUsers);
router.get('/users/:id', can('users.read'), validate({ params: idParams }), ctrl.getUser);
router.patch(
  '/users/:id/status',
  can('users.manage'),
  validate({ params: idParams, body: z.object({ status: z.enum(['active', 'suspended']), reason: z.string().trim().max(500).optional() }).strict() }),
  ctrl.setUserStatus,
);

router.get('/gyms', can('gyms.review'), validate({ query: listQuery }), ctrl.listGyms);
router.get('/gyms/pending', can('gyms.review'), validate({ query: listQuery }), ctrl.pendingGyms);
router.patch(
  '/gyms/:id/verification',
  can('gyms.review'),
  validate({ params: idParams, body: z.object({ action: z.enum(['approve', 'reject', 'request_info', 'suspend', 'reinstate']), note }).strict() }),
  ctrl.reviewGym,
);

router.get('/verifications', can('professionals.review'), validate({ query: verificationQuery }), ctrl.listVerifications);
router.get('/verifications/:id', can('professionals.review'), validate({ params: idParams }), ctrl.getVerification);
router.patch(
  '/verifications/:id',
  can('professionals.review'),
  validate({ params: idParams, body: z.object({ action: z.enum(['approve', 'reject', 'request_info']), note }).strict() }),
  ctrl.reviewVerification,
);

const proParams = z.object({ type: z.enum(PROFESSIONAL_TYPES) });
router.get('/professionals/:type', can('professionals.review'), validate({ params: proParams, query: listQuery }), ctrl.listProfessionals);
router.patch(
  '/professionals/:type/:id/status',
  can('professionals.review'),
  validate({ params: proParams.extend({ id: objectId }), body: z.object({ status: z.enum(['suspended', 'approved']), note }).strict() }),
  ctrl.setProfessionalStatus,
);

router.get('/reports', can('reports.manage'), validate({ query: listQuery }), ctrl.listReports);
router.patch(
  '/reports/:id',
  can('reports.manage'),
  validate({ params: idParams, body: z.object({ status: z.enum(REPORT_STATUS), resolutionNote: note }).strict() }),
  ctrl.updateReport,
);

router.get('/audit-logs', can('audit.read'), validate({ query: auditQuery }), ctrl.listAuditLogs);

router.get('/settings', ctrl.listSettings);
router.put('/settings/:key', can('settings.manage'), validate({ params: z.object({ key: z.string().max(60) }), body: z.object({ value: z.unknown() }).strict() }), ctrl.updateSetting);

export default router;
