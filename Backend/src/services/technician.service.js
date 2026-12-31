import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { AuditLog, ServiceRequest, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import { emailService } from './emailService.js';
import { assertGlobalIdentityUnique } from './identityUniqueness.service.js';

export const technicianService = {
  async list(query) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { role: 'technician' };

    if (query.status) {
      filter.status = query.status;
    }

    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    }

    const [items, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta({ page, limit, total }) };
  },

  async getById(id, actor) {
    if (actor.role === 'technician' && String(actor._id) !== String(id)) {
      throw new ApiError(403, 'Technicians can only view their own profile', 'FORBIDDEN');
    }

    const technician = await User.findOne({ _id: id, role: 'technician' });
    if (!technician) {
      throw new ApiError(404, 'Technician not found', 'TECHNICIAN_NOT_FOUND');
    }
    return technician;
  },

  async create(payload) {
    const { normalizedEmail, normalizedPhone } = await assertGlobalIdentityUnique({
      email: payload.email,
      phone: payload.phone,
      isPublic: false,
    });

    const passwordHash = await bcrypt.hash(payload.password, 12);
    const technician = await User.create({
      name: payload.name,
      email: normalizedEmail,
      phone: normalizedPhone || payload.phone,
      skills: payload.skills || [],
      address: payload.address || '',
      profileImage: payload.profileImage || null,
      role: 'technician',
      status: 'active',
      invitationStatus: 'accepted',
      passwordHash,
    });

    return technician.toJSON();
  },

  async invite(payload, actor = null) {
    const { normalizedEmail, normalizedPhone } = await assertGlobalIdentityUnique({
      email: payload.email,
      phone: payload.phone,
      isPublic: false,
    });

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const placeholderHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours

    const technician = await User.create({
      name: payload.name,
      email: normalizedEmail,
      phone: normalizedPhone || payload.phone,
      skills: payload.skills || [],
      address: payload.address || '',
      role: 'technician',
      status: 'inactive',
      invitationStatus: 'pending',
      invitationTokenHash: tokenHash,
      invitationExpiresAt: expiresAt,
      passwordHash: placeholderHash,
      createdBy: actor?._id || null,
    });

    const emailDelivery = await emailService.sendTechnicianInvitationEmail({
      name: technician.name,
      email: technician.email,
      token: rawToken,
      expiresAt,
      skills: technician.skills,
      invitedByName: actor?.name || 'ProofLoop Administration Team',
      replyTo: actor?.email,
    });
    const attemptedAt = new Date();
    technician.invitationEmailStatus = emailDelivery.status;
    technician.invitationLastAttemptAt = attemptedAt;
    if (emailDelivery.status === 'sent') {
      technician.invitationSentAt = attemptedAt;
      technician.invitationEmailError = '';
    } else {
      technician.invitationEmailError = String(emailDelivery.error || emailDelivery.message || 'Email delivery failed').slice(0, 500);
    }
    await technician.save({ validateBeforeSave: false });

    await AuditLog.create({
      actorId: actor?._id || null,
      action: 'technician_invited',
      targetUserId: technician._id,
      metadata: { email: technician.email, expiresAt, emailStatus: emailDelivery.status },
    });

    return {
      technician: technician.toJSON(),
      expiresAt,
      emailDelivery,
      ...(env.isDevelopment ? { invitationToken: rawToken } : {}),
    };
  },

  async resendInvitation(id, actor) {
    const technician = await User.findOne({ _id: id, role: 'technician' }).select(
      '+invitationTokenHash +invitationExpiresAt'
    );
    if (!technician) {
      throw new ApiError(404, 'Technician not found', 'TECHNICIAN_NOT_FOUND');
    }
    if (technician.invitationStatus === 'accepted') {
      throw new ApiError(409, 'This technician has already accepted their invitation.', 'INVITATION_ALREADY_ACCEPTED');
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    technician.invitationTokenHash = tokenHash;
    technician.invitationExpiresAt = expiresAt;
    technician.invitationStatus = 'pending';
    technician.status = 'inactive';

    const emailDelivery = await emailService.sendTechnicianInvitation({
      name: technician.name,
      email: technician.email,
      token: rawToken,
      expiresAt,
      skills: technician.skills,
      invitedByName: actor?.name || 'ProofLoop Administration Team',
      replyTo: actor?.email,
    });
    const attemptedAt = new Date();
    technician.invitationEmailStatus = emailDelivery.status;
    technician.invitationLastAttemptAt = attemptedAt;
    if (emailDelivery.status === 'sent') {
      technician.invitationSentAt = attemptedAt;
      technician.invitationEmailError = '';
    } else {
      technician.invitationEmailError = String(emailDelivery.error || emailDelivery.message || 'Email delivery failed').slice(0, 500);
    }
    await technician.save({ validateBeforeSave: false });

    await AuditLog.create({
      actorId: actor?._id || null,
      action: 'technician_invitation_resent',
      targetUserId: technician._id,
      metadata: { email: technician.email, expiresAt, emailStatus: emailDelivery.status },
    });

    return {
      technician: technician.toJSON(),
      expiresAt,
      emailDelivery,
      ...(env.isDevelopment ? { invitationToken: rawToken } : {}),
    };
  },

  async revokeInvitation(id, actor) {
    const technician = await User.findOne({ _id: id, role: 'technician' }).select(
      '+invitationTokenHash +invitationExpiresAt'
    );
    if (!technician) {
      throw new ApiError(404, 'Technician not found', 'TECHNICIAN_NOT_FOUND');
    }
    if (technician.invitationStatus === 'accepted') {
      throw new ApiError(409, 'Cannot revoke an already accepted invitation. Deactivate the account instead.', 'INVITATION_ALREADY_ACCEPTED');
    }

    technician.invitationTokenHash = null;
    technician.invitationExpiresAt = null;
    technician.invitationStatus = 'revoked';
    technician.status = 'inactive';
    await technician.save({ validateBeforeSave: false });

    await AuditLog.create({
      actorId: actor?._id || null,
      action: 'technician_invitation_revoked',
      targetUserId: technician._id,
      metadata: { email: technician.email },
    });

    return { technician: technician.toJSON() };
  },

  async update(id, payload, actor) {
    const technician = await this.getById(id, actor);
    // Explicitly prevent privilege escalation & sensitive field overwrites
    const safePayload = { ...payload };
    delete safePayload.role;
    delete safePayload.passwordHash;
    delete safePayload.passwordResetTokenHash;
    delete safePayload.passwordResetExpires;
    if (actor.role !== 'admin') {
      delete safePayload.status;
    }
    if (safePayload.email !== undefined || safePayload.phone !== undefined) {
      const { normalizedEmail, normalizedPhone } = await assertGlobalIdentityUnique({
        email: safePayload.email ?? null,
        phone: safePayload.phone ?? null,
        excludeUserId: technician._id,
        isPublic: false,
      });
      if (safePayload.email !== undefined) safePayload.email = normalizedEmail;
      if (safePayload.phone !== undefined) safePayload.phone = normalizedPhone || safePayload.phone;
    }
    Object.assign(technician, safePayload);
    await technician.save();
    return technician.toJSON();
  },

  async getJobs(id, actor) {
    await this.getById(id, actor);
    const jobs = await ServiceRequest.find({ technicianId: id })
      .populate('customerId', 'name phone city address')
      .populate('categoryId', 'name icon')
      .sort({ scheduledAt: 1, createdAt: -1 });
    return jobs;
  },

  /**
   * Record-retention rule:
   * - If the technician has any assigned ServiceRequest history, deactivate instead of hard deleting.
   * - Otherwise permanently remove the technician account.
   */
  async remove(id, actor) {
    const technician = await User.findOne({ _id: id, role: 'technician' });
    if (!technician) {
      throw new ApiError(404, 'Technician not found', 'TECHNICIAN_NOT_FOUND');
    }

    const jobCount = await ServiceRequest.countDocuments({ technicianId: id });
    if (jobCount > 0) {
      technician.status = 'inactive';
      await technician.save();

      await AuditLog.create({
        actorId: actor?._id || null,
        action: 'technician_deactivated',
        targetUserId: technician._id,
        metadata: { email: technician.email, linkedJobs: jobCount },
      });

      return {
        action: 'deactivated',
        reason: `Technician retained as inactive due to ${jobCount} linked service request(s).`,
        technician: technician.toJSON(),
      };
    }

    await User.findByIdAndDelete(id);

    await AuditLog.create({
      actorId: actor?._id || null,
      action: 'technician_deleted',
      targetUserId: null,
      metadata: { deletedId: String(id), email: technician.email },
    });

    return {
      action: 'deleted',
      reason: 'Technician permanently deleted (no service history found).',
      technician: null,
    };
  },
};
