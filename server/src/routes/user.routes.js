import { Router } from 'express';
import * as authCtrl from '../controllers/auth.controller.js';
import * as ctrl from '../controllers/user.controller.js';
import { authenticate, requireVerifiedEmail } from '../middleware/auth.js';
import { requireTrustedOrigin } from '../middleware/csrf.js';
import { validate } from '../middleware/validate.js';
import { changePasswordSchema } from '../validators/auth.validators.js';
import { addRoleSchema, confirmPasswordSchema, notificationPrefsSchema, updateMeSchema } from '../validators/user.validators.js';

const router = Router();
router.use(authenticate);

router.get('/me', ctrl.getMe);
router.patch('/me', validate({ body: updateMeSchema }), ctrl.updateMe);
router.patch('/me/password', requireTrustedOrigin, validate({ body: changePasswordSchema }), authCtrl.changePassword);
router.get('/me/roles', ctrl.getRoles);
router.post('/me/roles', requireVerifiedEmail, validate({ body: addRoleSchema }), ctrl.addRole);
router.patch('/me/notification-preferences', validate({ body: notificationPrefsSchema }), ctrl.updateNotificationPreferences);
router.get('/me/export', ctrl.exportData);
router.post('/me/deactivate', requireTrustedOrigin, validate({ body: confirmPasswordSchema }), ctrl.deactivate);
router.post('/me/deletion-request', requireTrustedOrigin, validate({ body: confirmPasswordSchema }), ctrl.requestDeletion);

export default router;
