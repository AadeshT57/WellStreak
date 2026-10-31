import { Router } from 'express';
import * as ctrl from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { requireTrustedOrigin } from '../middleware/csrf.js';
import {
  emailVerificationLimiter,
  loginLimiter,
  passwordResetLimiter,
  refreshLimiter,
  registerLimiter,
} from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
} from '../validators/auth.validators.js';

const router = Router();

// Endpoints that set or read the refresh cookie are origin-checked (CSRF defence).
router.post('/register', requireTrustedOrigin, registerLimiter, validate({ body: registerSchema }), ctrl.register);
router.post('/login', requireTrustedOrigin, loginLimiter, validate({ body: loginSchema }), ctrl.login);
router.post('/refresh', requireTrustedOrigin, refreshLimiter, ctrl.refresh);
router.post('/logout', requireTrustedOrigin, ctrl.logout);
router.post('/logout-all', authenticate, requireTrustedOrigin, ctrl.logoutAll);

router.post('/verify-email', emailVerificationLimiter, validate({ body: tokenSchema }), ctrl.verifyEmail);
router.post('/resend-verification', authenticate, emailVerificationLimiter, ctrl.resendVerification);
router.post('/forgot-password', passwordResetLimiter, validate({ body: forgotPasswordSchema }), ctrl.forgotPassword);
router.post('/reset-password', passwordResetLimiter, validate({ body: resetPasswordSchema }), ctrl.resetPassword);

export default router;
