import { Router } from 'express';
import * as ctrl from '../controllers/booking.controller.js';
import { authenticate, requireVerifiedEmail } from '../middleware/auth.js';
import { ApiError } from '../utils/ApiError.js';
import { idParams, validate } from '../middleware/validate.js';
import * as v from '../validators/booking.validators.js';

/** The caller must hold the professional role named in the request (query `type` or body `type`). */
function requireProfessionalType(req, _res, next) {
  const type = req.validated?.body?.type || req.validated?.query?.type;
  if (!req.user.roles.includes(type)) throw ApiError.forbidden(`Only ${type}s can manage this availability`);
  next();
}

export const availabilityRouter = Router();
availabilityRouter.use(authenticate);
availabilityRouter.get('/me', validate({ query: v.typeQuery }), requireProfessionalType, ctrl.myAvailability);
availabilityRouter.put('/me', validate({ body: v.availabilitySchema }), requireProfessionalType, ctrl.updateAvailability);

export const bookingRouter = Router();
bookingRouter.use(authenticate);
bookingRouter.get('/slots', validate({ query: v.slotsQuery }), ctrl.slots);
bookingRouter.post('/', requireVerifiedEmail, validate({ body: v.createBookingSchema }), ctrl.create);
bookingRouter.get('/', validate({ query: v.bookingListQuery }), ctrl.list);
bookingRouter.patch('/:id', validate({ params: idParams, body: v.updateBookingSchema }), ctrl.update);
bookingRouter.post('/:id/cancel', validate({ params: idParams, body: v.cancelBookingSchema }), ctrl.cancel);
