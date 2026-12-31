import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { AuditLog, TechnicianApplication, User } from '../models/index.js';
import { emailService } from '../services/emailService.js';
import { assertGlobalIdentityUnique } from '../services/identityUniqueness.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParamSchema } from '../validators/common.validator.js';

const router = Router();

const applySchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Provide a valid email address').toLowerCase(),
  phone: z.string().trim().min(8, 'Provide a valid phone number').max(30),
  address: z.string().trim().min(5, 'Provide your full address').max(300),
  specializations: z.array(z.string().trim().min(1).max(80)).max(20).optional().default([]),
  experienceYears: z.coerce.number().min(0).max(60).optional().default(0),
  qualifications: z.string().trim().max(1000).optional().default(''),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Password must include at least one letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
});

const verifyEmailSchema = z.object({
  token: z.string().trim().min(12, 'Provide a valid verification token'),
});

const rejectSchema = z.object({
  reason: z.string().trim().min(5, 'Provide a rejection reason (at least 5 characters)').max(1000),
});

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

// Public: Submit a Technician Application (Method 2 onboarding)
// Role is never accepted from the frontend; no JWT is issued until admin approval.
router.post(
  '/',
  validate({ body: applySchema }),
  asyncHandler(async (req, res) => {
    const { name, email, phone, address, specializations, experienceYears, qualifications, password } = req.body;

    const { normalizedEmail, normalizedPhone } = await assertGlobalIdentityUnique({
      email,
      phone,
      isPublic: true,
    });

    const passwordHash = await bcrypt.hash(password, 12);
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const application = await TechnicianApplication.create({
      name,
      email: normalizedEmail,
      phone: normalizedPhone || phone,
      address,
      specializations,
      experienceYears,
      qualifications,
      passwordHash,
      emailVerified: false,
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: expiresAt,
      status: 'pending_email',
    });

    const emailDelivery = await emailService.sendCustomerVerification({
      name,
      email,
      token: rawToken,
      expiresAt,
    });

    return sendResponse(res, {
      statusCode: 201,
      message: 'Application submitted. Please verify your email address to complete review submission.',
      data: {
        application,
        emailDelivery,
        ...(env.isProduction ? {} : { verificationToken: rawToken }),
      },
    });
  })
);

// Public: Verify applicant email ownership -> moves status to pending_approval
router.post(
  '/verify-email',
  validate({ body: verifyEmailSchema }),
  asyncHandler(async (req, res) => {
    const tokenHash = hashToken(req.body.token);

    const application = await TechnicianApplication.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: { $gt: new Date() },
      status: 'pending_email',
    }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');

    if (!application) {
      throw new ApiError(400, 'Verification token is invalid or has expired', 'INVALID_VERIFICATION_TOKEN');
    }

    application.emailVerified = true;
    application.status = 'pending_approval';
    application.emailVerificationTokenHash = null;
    application.emailVerificationExpiresAt = null;
    await application.save();

    return sendResponse(res, {
      message: 'Email verified successfully. Your application is now pending administrator approval.',
      data: { application },
    });
  })
);

// Admin only: List technician applications
router.get(
  '/',
  protect,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const { status, search } = req.query;
    const filter = {};

    if (status && ['pending_email', 'pending_approval', 'approved', 'rejected'].includes(String(status))) {
      filter.status = String(status);
    }

    if (search && String(search).trim()) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }

    const applications = await TechnicianApplication.find(filter)
      .sort({ createdAt: -1 })
      .populate('reviewedBy', 'name email')
      .populate('userId', 'name email status')
      .lean();

    return sendResponse(res, {
      message: 'Technician applications retrieved',
      data: applications,
    });
  })
);

// Admin only: Approve a verified technician application
router.post(
  '/:id/approve',
  protect,
  authorize('admin'),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const application = await TechnicianApplication.findById(req.params.id).select('+passwordHash');
    if (!application) {
      throw new ApiError(404, 'Technician application not found', 'NOT_FOUND');
    }

    if (!application.emailVerified || application.status !== 'pending_approval') {
      throw new ApiError(
        400,
        'Only email-verified applications in pending_approval status can be approved',
        'INVALID_APPLICATION_STATE'
      );
    }

    await assertGlobalIdentityUnique({
      email: application.email,
      phone: application.phone,
      excludeApplicationId: application._id,
      isPublic: false,
    });

    const technician = await User.create({
      name: application.name,
      email: application.email,
      passwordHash: application.passwordHash,
      phone: application.phone,
      address: application.address,
      skills: application.specializations || [],
      role: 'technician', // Always enforced on backend
      status: 'active',
      emailVerified: true,
      invitationStatus: 'accepted',
      createdBy: req.user._id,
    });

    application.status = 'approved';
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    application.userId = technician._id;
    await application.save();

    await AuditLog.create({
      actorId: req.user._id,
      action: 'technician_application_approved',
      targetUserId: technician._id,
      metadata: {
        applicationId: application._id,
        email: application.email,
      },
    });

    const emailDelivery = await emailService.sendTechnicianApplicationApproval({
      name: application.name,
      email: application.email,
    });

    return sendResponse(res, {
      message: `${application.name} approved and activated as a technician.`,
      data: {
        application,
        technician,
        emailDelivery,
      },
    });
  })
);

// Admin only: Reject a technician application (history is permanently preserved)
router.post(
  '/:id/reject',
  protect,
  authorize('admin'),
  validate({ params: idParamSchema, body: rejectSchema }),
  asyncHandler(async (req, res) => {
    const application = await TechnicianApplication.findById(req.params.id);
    if (!application) {
      throw new ApiError(404, 'Technician application not found', 'NOT_FOUND');
    }

    if (application.status === 'approved' || application.status === 'rejected') {
      throw new ApiError(
        400,
        `Application has already been ${application.status}`,
        'INVALID_APPLICATION_STATE'
      );
    }

    application.status = 'rejected';
    application.rejectionReason = req.body.reason;
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    await application.save();

    await AuditLog.create({
      actorId: req.user._id,
      action: 'technician_application_rejected',
      metadata: {
        applicationId: application._id,
        email: application.email,
        reason: req.body.reason,
      },
    });

    const emailDelivery = await emailService.sendTechnicianApplicationRejection({
      name: application.name,
      email: application.email,
      reason: req.body.reason,
    });

    return sendResponse(res, {
      message: `Application for ${application.name} rejected and archived.`,
      data: {
        application,
        emailDelivery,
      },
    });
  })
);

export default router;
