import { Router } from 'express';
import adminRoutes from './admin.routes.js';
import authRoutes from './auth.routes.js';
import { availabilityRouter, bookingRouter } from './booking.routes.js';
import { connectionRouter, permissionRouter } from './connection.routes.js';
import fitnessRoutes from './fitness.routes.js';
import gymRoutes from './gym.routes.js';
import { attendanceRouter, membershipRouter } from './membership.routes.js';
import { cronRouter, platformRouter, reportRouter } from './misc.routes.js';
import notificationRoutes from './notification.routes.js';
import { planRouter, professionalRouter } from './professional.routes.js';
import uploadRoutes from './upload.routes.js';
import userRoutes from './user.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/fitness', fitnessRoutes);
router.use('/gyms', gymRoutes);
router.use('/memberships', membershipRouter);
router.use('/attendance', attendanceRouter);
router.use('/trainers', professionalRouter('trainer'));
router.use('/nutritionists', professionalRouter('nutritionist'));
router.use('/plans', planRouter);
router.use('/connections', connectionRouter);
router.use('/permissions', permissionRouter);
router.use('/availability', availabilityRouter);
router.use('/bookings', bookingRouter);
router.use('/notifications', notificationRoutes);
router.use('/uploads', uploadRoutes);
router.use('/reports', reportRouter);
router.use('/admin', adminRoutes);
router.use('/platform', platformRouter);
router.use('/cron', cronRouter);

export default router;
