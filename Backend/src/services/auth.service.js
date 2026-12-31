import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AuditLog, Customer, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { emailService } from './emailService.js';
import { assertGlobalIdentityUnique } from './identityUniqueness.service.js';

const BCRYPT_ROUNDS = 12;

function signToken(user) {
  if (!env.JWT_SECRET) {
    throw new ApiError(
      503,
      'Authentication service is not configured (missing JWT_SECRET)',
      'AUTH_UNCONFIGURED'
    );
  }

  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

export const authService = {
  /**
   * Public self-registration always assigns role = 'customer' regardless of input payload.
   * Admin and Technician accounts must be provisioned by an administrator or CLI seed.
   */
  async register({ name, email, phone, password, profileImage = null }) {
    const { normalizedEmail, normalizedPhone } = await assertGlobalIdentityUnique({
      email,
      phone,
      isPublic: true,
    });

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const rawVerifyToken = crypto.randomBytes(24).toString('hex');
    const verifyTokenHash = crypto.createHash('sha256').update(rawVerifyToken).digest('hex');
    const verifyExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const user = await User.create({
      name,
      email: normalizedEmail,
      phone: normalizedPhone || phone,
      role: 'customer',
      passwordHash,
      profileImage,
      status: 'active',
      emailVerified: false,
      emailVerificationTokenHash: verifyTokenHash,
      emailVerificationExpiresAt: verifyExpiresAt,
    });

    const emailDelivery = await emailService.sendCustomerVerificationEmail({
      name: user.name,
      email: user.email,
      token: rawVerifyToken,
      expiresAt: verifyExpiresAt,
    });

    // Keep User and Customer collections linked on public customer registration
    const existingCustomer = await Customer.findOne({ email: user.email });
    if (existingCustomer && !existingCustomer.userId) {
      existingCustomer.userId = user._id;
      await existingCustomer.save();
    } else if (!existingCustomer) {
      await Customer.create({
        userId: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        address: 'Pending address update',
        city: 'Pending',
        state: 'Pending',
        postalCode: '000000',
        status: 'active',
      });
    }

    const token = signToken(user);
    return {
      user: user.toJSON(),
      token,
      emailDelivery,
      ...(env.isDevelopment ? { verificationToken: rawVerifyToken } : {}),
    };
  },

  async login({ email, password }) {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user) {
      throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (user.status !== 'active') {
      throw new ApiError(403, `Your account is ${user.status}. Contact support.`, 'ACCOUNT_INACTIVE');
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const token = signToken(user);
    return {
      user: user.toJSON(),
      token,
    };
  },

  async forgotPassword({ email }) {
    const user = await User.findOne({ email: email.toLowerCase() });
    // Always return a generic response to avoid user enumeration
    if (!user) {
      return {
        message: 'If an account with that email exists, password reset instructions have been issued.',
      };
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.passwordResetTokenHash = tokenHash;
    user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
    await user.save({ validateBeforeSave: false });

    const emailDelivery = await emailService.sendPasswordReset({
      name: user.name,
      email: user.email,
      token: rawToken,
      expiresAt: user.passwordResetExpires,
    });

    return {
      message: 'If an account with that email exists, password reset instructions have been issued.',
      emailDelivery,
      // Expose token only in non-production for local testing; production must send via email provider
      ...(env.isDevelopment ? { resetToken: rawToken } : {}),
    };
  },

  async resetPassword({ token, password }) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpires: { $gt: new Date() },
    }).select('+passwordResetTokenHash +passwordResetExpires');

    if (!user) {
      throw new ApiError(400, 'Reset token is invalid or has expired', 'INVALID_RESET_TOKEN');
    }

    user.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    user.passwordResetTokenHash = null;
    user.passwordResetExpires = null;
    await user.save();

    return { message: 'Password has been reset successfully' };
  },

  /**
   * Activates an invited technician or administrator account after validating token hash & expiration.
   */
  async acceptInvitation({ token, password }) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      invitationTokenHash: tokenHash,
      role: { $in: ['technician', 'admin', 'customer'] },
    }).select('+invitationTokenHash +invitationExpiresAt +passwordHash');

    if (!user) {
      throw new ApiError(400, 'Invitation token is invalid', 'INVALID_INVITATION_TOKEN');
    }

    if (user.invitationStatus === 'revoked') {
      throw new ApiError(400, 'Invitation has been revoked by an administrator.', 'INVITATION_REVOKED');
    }

    if (user.invitationStatus === 'accepted') {
      throw new ApiError(400, 'Invitation token has already been used.', 'INVITATION_USED');
    }

    if (!user.invitationExpiresAt || user.invitationExpiresAt.getTime() < Date.now()) {
      user.invitationStatus = 'expired';
      await user.save({ validateBeforeSave: false });
      throw new ApiError(400, 'Invitation token has expired. Ask an administrator for a new invite.', 'INVITATION_EXPIRED');
    }

    user.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    user.status = 'active';
    user.emailVerified = true;
    user.invitationStatus = 'accepted';
    user.invitationTokenHash = null;
    user.invitationExpiresAt = null;
    await user.save();

    await AuditLog.create({
      actorId: user._id,
      action: user.role === 'admin' ? 'admin_activated' : 'technician_activated',
      targetUserId: user._id,
      metadata: { role: user.role, email: user.email },
    });

    const jwtToken = signToken(user);
    return { user: user.toJSON(), token: jwtToken };
  },

  /**
   * Admin-only provisioning of additional Administrator accounts.
   * Supports preferred 'invitation' activation flow or explicit 'password' setup.
   * Role is ALWAYS forced to 'admin' on the backend.
   */
  async provisionAdmin({ name, email, phone, activationMethod = 'invitation', password }, actor) {
    const { normalizedEmail, normalizedPhone } = await assertGlobalIdentityUnique({
      email,
      phone,
      isPublic: false,
    });
    email = normalizedEmail;
    phone = normalizedPhone || phone;

    if (activationMethod === 'invitation') {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const placeholderHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
      const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

      const admin = await User.create({
        name,
        email: email.toLowerCase(),
        phone,
        role: 'admin',
        status: 'inactive',
        invitationStatus: 'pending',
        invitationTokenHash: tokenHash,
        invitationExpiresAt: expiresAt,
        passwordHash: placeholderHash,
        createdBy: actor?._id || null,
      });

      await AuditLog.create({
        actorId: actor?._id || null,
        action: 'admin_invited',
        targetUserId: admin._id,
        metadata: { email: admin.email, activationMethod: 'invitation' },
      });

      return {
        user: admin.toJSON(),
        expiresAt,
        ...(env.isDevelopment ? { invitationToken: rawToken } : {}),
      };
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const admin = await User.create({
      name,
      email: email.toLowerCase(),
      phone,
      role: 'admin',
      passwordHash,
      status: 'active',
      invitationStatus: 'accepted',
      createdBy: actor?._id || null,
    });

    await AuditLog.create({
      actorId: actor?._id || null,
      action: 'admin_created',
      targetUserId: admin._id,
      metadata: { email: admin.email, activationMethod: 'password' },
    });

    return { user: admin.toJSON() };
  },

  async verifyEmail({ token }) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
    }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');

    if (!user) {
      throw new ApiError(400, 'Verification token is invalid or already used', 'INVALID_VERIFICATION_TOKEN');
    }
    if (!user.emailVerificationExpiresAt || user.emailVerificationExpiresAt.getTime() < Date.now()) {
      throw new ApiError(400, 'Verification token has expired. Request a new verification email.', 'VERIFICATION_EXPIRED');
    }

    user.emailVerified = true;
    user.emailVerificationTokenHash = null;
    user.emailVerificationExpiresAt = null;
    await user.save();

    return { user: user.toJSON(), message: 'Email address verified successfully' };
  },

  async resendVerification({ email }) {
    const user = await User.findOne({ email: email.toLowerCase() }).select(
      '+emailVerificationTokenHash +emailVerificationExpiresAt'
    );
    if (!user || user.emailVerified) {
      return { message: 'If an unverified account exists for this email, a verification message has been processed.' };
    }

    const rawVerifyToken = crypto.randomBytes(24).toString('hex');
    user.emailVerificationTokenHash = crypto.createHash('sha256').update(rawVerifyToken).digest('hex');
    user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    const emailDelivery = await emailService.sendCustomerVerificationEmail({
      name: user.name,
      email: user.email,
      token: rawVerifyToken,
      expiresAt: user.emailVerificationExpiresAt,
    });

    return {
      message: 'Verification email processed',
      emailDelivery,
      ...(env.isDevelopment ? { verificationToken: rawVerifyToken } : {}),
    };
  },
};
