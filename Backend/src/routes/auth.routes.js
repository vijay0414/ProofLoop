import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  acceptInvitationSchema,
  forgotPasswordSchema,
  loginSchema,
  provisionAdminSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../validators/auth.validator.js';

const router = Router();

router.post('/register', validate({ body: registerSchema }), authController.register);
router.post('/verify-email', validate({ body: verifyEmailSchema }), authController.verifyEmail);
router.post('/resend-verification', validate({ body: resendVerificationSchema }), authController.resendVerification);
router.post('/login', validate({ body: loginSchema }), authController.login);
router.post('/forgot-password', validate({ body: forgotPasswordSchema }), authController.forgotPassword);
router.post('/reset-password', validate({ body: resetPasswordSchema }), authController.resetPassword);
router.post('/accept-invitation', validate({ body: acceptInvitationSchema }), authController.acceptInvitation);
router.post('/admins', protect, authorize('admin'), validate({ body: provisionAdminSchema }), authController.provisionAdmin);
router.get('/me', protect, authController.me);
router.post('/logout', protect, authController.logout);

export default router;
