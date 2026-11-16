import { Router } from 'express';
import { ROLES } from '../constants/index.js';
import * as ctrl from '../controllers/membership.controller.js';
import { authenticate, requireRoles, requireVerifiedEmail } from '../middleware/auth.js';
import { qrCheckInLimiter } from '../middleware/rateLimiters.js';
import { idParams, validate } from '../middleware/validate.js';
import * as v from '../validators/gym.validators.js';

export const membershipRouter = Router();
membershipRouter.use(authenticate);
membershipRouter.post('/', requireVerifiedEmail, validate({ body: v.createMembershipSchema }), ctrl.create);
membershipRouter.get('/me', ctrl.mine);
membershipRouter.get('/:id', validate({ params: idParams }), ctrl.getOne);
membershipRouter.get('/:id/pass', validate({ params: idParams }), ctrl.pass);
// Ownership of the gym (or of the membership, for member cancellation) is enforced in the service.
membershipRouter.patch('/:id/status', validate({ params: idParams, body: v.membershipStatusSchema }), ctrl.updateStatus);
membershipRouter.post('/:id/renew', requireRoles(ROLES.GYM_OWNER), validate({ params: idParams, body: v.renewSchema }), ctrl.renew);
membershipRouter.post('/:id/payments', requireRoles(ROLES.GYM_OWNER), validate({ params: idParams, body: v.paymentSchema }), ctrl.addPayment);
membershipRouter.patch(
  '/:id/payments/:paymentId',
  requireRoles(ROLES.GYM_OWNER),
  validate({ params: v.paymentParams, body: v.paymentUpdateSchema }),
  ctrl.updatePayment,
);

export const attendanceRouter = Router();
attendanceRouter.use(authenticate);
attendanceRouter.post('/check-in', requireRoles(ROLES.GYM_OWNER), qrCheckInLimiter, validate({ body: v.checkInSchema }), ctrl.checkIn);
attendanceRouter.post('/check-out', requireRoles(ROLES.GYM_OWNER), qrCheckInLimiter, validate({ body: v.checkOutSchema }), ctrl.checkOut);
attendanceRouter.post('/check-out/me', validate({ body: v.memberCheckOutSchema }), ctrl.checkOutMine);
attendanceRouter.patch('/auto-checkout', validate({ body: v.autoCheckoutSchema }), ctrl.setAutoCheckout);
attendanceRouter.get('/history', validate({ query: v.attendanceQuery }), ctrl.attendanceHistory);
