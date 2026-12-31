import { AuditLog, Conflict, Evidence, EvidenceReview, Observation, ServiceRequest } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { inferEvidenceFileType, uploadBufferToCloudinary } from '../utils/cloudinaryUpload.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export const evidenceService = {
  async list(query, actor) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};

    if (query.serviceRequestId) {
      if (actor.role === 'technician') {
        const request = await ServiceRequest.findById(query.serviceRequestId).select('technicianId');
        if (!request || String(request.technicianId) !== String(actor._id)) {
          throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
        }
      }
      filter.serviceRequestId = query.serviceRequestId;
    }
    if (query.processingStatus) filter.processingStatus = query.processingStatus;
    if (actor.role === 'technician') {
      filter.uploadedBy = actor._id;
    }

    const [items, total] = await Promise.all([
      Evidence.find(filter)
        .populate('uploadedBy', 'name email role')
        .populate('verifiedBy', 'name email role')
        .populate({
          path: 'serviceRequestId',
          select: 'requestNumber serviceTitle status customerId scheduledAt',
          populate: { path: 'customerId', select: 'name phone' },
        })
        .sort({ uploadedAt: -1 })
        .skip(skip)
        .limit(limit),
      Evidence.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta({ page, limit, total }) };
  },

  async getById(id, actor) {
    const evidence = await Evidence.findById(id)
      .populate('uploadedBy', 'name email role')
      .populate('verifiedBy', 'name email role')
      .populate('serviceRequestId', 'requestNumber serviceTitle status technicianId');

    if (!evidence) {
      throw new ApiError(404, 'Evidence record not found', 'EVIDENCE_NOT_FOUND');
    }

    if (actor?.role === 'technician') {
      const assignedTechId = evidence.serviceRequestId?.technicianId;
      if (
        String(evidence.uploadedBy?._id || evidence.uploadedBy) !== String(actor._id) &&
        String(assignedTechId || '') !== String(actor._id)
      ) {
        throw new ApiError(403, 'You do not have permission to view this evidence', 'FORBIDDEN');
      }
    }

    const [observations, reviews] = await Promise.all([
      Observation.find({ evidenceId: evidence._id }).sort({ createdAt: -1 }).lean(),
      EvidenceReview.find({ evidenceId: evidence._id })
        .populate('reviewerId', 'name email role')
        .sort({ reviewedAt: -1, createdAt: -1 })
        .lean(),
    ]);

    return { evidence, observations, reviews };
  },

  async getReviews(id, actor) {
    const { reviews } = await this.getById(id, actor);
    return reviews;
  },

  async recordVerificationDecision(id, { decision, reviewComments = '', verificationMethod }, actor) {
    if (!actor || actor.role !== 'admin') {
      throw new ApiError(403, 'Only authorized administrators can review evidence', 'FORBIDDEN');
    }

    const evidence = await Evidence.findById(id);
    if (!evidence) {
      throw new ApiError(404, 'Evidence record not found', 'EVIDENCE_NOT_FOUND');
    }

    // Never allow a user to verify their own uploaded evidence
    if (String(evidence.uploadedBy) === String(actor._id)) {
      throw new ApiError(403, 'Technicians and uploaders cannot verify their own evidence', 'SELF_REVIEW_FORBIDDEN');
    }

    const trimmedComments = String(reviewComments || '').trim();
    if (['rejected', 'recapture_required'].includes(decision) && trimmedComments.length < 5) {
      throw new ApiError(
        400,
        `A clear reason (at least 5 characters) is required when marking evidence as ${decision}`,
        'REVIEW_COMMENT_REQUIRED'
      );
    }

    // Honest verification provenance:
    // ONLY label ai_assisted when AI processing actually succeeded AND real AI observations exist.
    const aiObsCount =
      evidence.processingStatus === 'processed'
        ? await Observation.countDocuments({
            evidenceId: evidence._id,
            sourceType: { $in: ['image_ocr', 'vision_analysis', 'audio_transcript'] },
          })
        : 0;
    const resolvedMethod =
      verificationMethod === 'manual'
        ? 'manual'
        : evidence.processingStatus === 'processed' && aiObsCount > 0
        ? 'ai_assisted'
        : 'manual';

    const previousVerificationStatus = evidence.verificationStatus || 'pending';
    const reviewedAt = new Date();

    // Atomic conditional update to prevent conflicting simultaneous writes
    const updated = await Evidence.findOneAndUpdate(
      { _id: evidence._id, verificationStatus: previousVerificationStatus },
      {
        $set: {
          verificationStatus: decision,
          verificationMethod: resolvedMethod,
          verifiedBy: actor._id,
          verifiedAt: reviewedAt,
          latestReviewComments: trimmedComments,
        },
      },
      { new: true, runValidators: true }
    )
      .populate('uploadedBy', 'name email role')
      .populate('verifiedBy', 'name email role')
      .populate('serviceRequestId', 'requestNumber serviceTitle status');

    if (!updated) {
      throw new ApiError(
        409,
        'Evidence verification status was updated concurrently by another reviewer. Refresh and try again.',
        'CONCURRENT_REVIEW_CONFLICT'
      );
    }

    const review = await EvidenceReview.create({
      evidenceId: evidence._id,
      reviewerId: actor._id,
      decision,
      verificationMethod: resolvedMethod,
      reviewComments: trimmedComments,
      previousVerificationStatus,
      newVerificationStatus: decision,
      reviewedAt,
    });

    await AuditLog.create({
      actorId: actor._id,
      action: `evidence_${decision}`,
      targetUserId: evidence.uploadedBy,
      metadata: {
        evidenceId: evidence._id,
        evidenceCode: evidence.evidenceId,
        serviceRequestId: evidence.serviceRequestId,
        previousVerificationStatus,
        newVerificationStatus: decision,
        verificationMethod: resolvedMethod,
        reviewComments: trimmedComments,
      },
    });

    return { evidence: updated, review };
  },

  async create(payload, file, actor) {
    const request = await ServiceRequest.findById(payload.serviceRequestId);
    if (!request) {
      throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    }

    if (actor.role === 'technician' && String(request.technicianId) !== String(actor._id)) {
      throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
    }

    let fileUrl = payload.fileUrl || null;
    let cloudinaryPublicId = null;
    let fileType = payload.fileType || 'image';
    let mimeType = null;
    let fileSizeBytes = 0;
    let originalFileName = payload.originalFileName || 'evidence-item';

    if (file) {
      const resourceType = file.mimetype.startsWith('image/')
        ? 'image'
        : file.mimetype.startsWith('audio/') || file.mimetype.startsWith('video/')
        ? 'video'
        : 'raw';
      const uploaded = await uploadBufferToCloudinary(file.buffer, {
        folder: `proofloop/requests/${request._id}`,
        resourceType,
      });
      fileUrl = uploaded.secure_url;
      cloudinaryPublicId = uploaded.public_id;
      fileType = inferEvidenceFileType(file.mimetype);
      mimeType = file.mimetype;
      fileSizeBytes = file.size;
      originalFileName = file.originalname;
    }

    if (!fileUrl) {
      throw new ApiError(400, 'Either an uploaded file or a valid fileUrl is required', 'FILE_REQUIRED');
    }

    return Evidence.create({
      serviceRequestId: payload.serviceRequestId,
      checklistItemId: payload.checklistItemId || null,
      uploadedBy: actor._id,
      fileUrl,
      cloudinaryPublicId,
      fileType,
      mimeType,
      fileSizeBytes,
      originalFileName,
      capturedAt: payload.capturedAt || new Date(),
      uploadedAt: new Date(),
      description: payload.description || '',
      processingStatus: 'pending',
    });
  },

  async updateStatus(id, processingStatus) {
    const evidence = await Evidence.findByIdAndUpdate(
      id,
      { processingStatus },
      { new: true, runValidators: true }
    );
    if (!evidence) {
      throw new ApiError(404, 'Evidence record not found', 'EVIDENCE_NOT_FOUND');
    }
    return evidence;
  },

  async createObservation(payload, actor) {
    const evidence = await Evidence.findById(payload.evidenceId);
    if (!evidence) {
      throw new ApiError(404, 'Evidence record not found', 'EVIDENCE_NOT_FOUND');
    }
    if (actor?.role === 'technician') {
      const request = await ServiceRequest.findById(evidence.serviceRequestId).select('technicianId');
      if (!request || String(request.technicianId) !== String(actor._id)) {
        throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
      }
    }
    return Observation.create(payload);
  },

  async listObservations(query, actor) {
    const filter = {};
    if (query.serviceRequestId) {
      if (actor?.role === 'technician') {
        const request = await ServiceRequest.findById(query.serviceRequestId).select('technicianId');
        if (!request || String(request.technicianId) !== String(actor._id)) {
          throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
        }
      }
      filter.serviceRequestId = query.serviceRequestId;
    } else if (actor?.role === 'technician') {
      const assigned = await ServiceRequest.find({ technicianId: actor._id }).select('_id');
      filter.serviceRequestId = { $in: assigned.map((r) => r._id) };
    }
    if (query.evidenceId) filter.evidenceId = query.evidenceId;
    return Observation.find(filter).sort({ createdAt: -1 });
  },

  async createConflict(payload) {
    return Conflict.create(payload);
  },

  async listConflicts(query, actor) {
    const filter = {};
    if (query.serviceRequestId) {
      if (actor?.role === 'technician') {
        const request = await ServiceRequest.findById(query.serviceRequestId).select('technicianId');
        if (!request || String(request.technicianId) !== String(actor._id)) {
          throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
        }
      }
      filter.serviceRequestId = query.serviceRequestId;
    } else if (actor?.role === 'technician') {
      const assigned = await ServiceRequest.find({ technicianId: actor._id }).select('_id');
      filter.serviceRequestId = { $in: assigned.map((r) => r._id) };
    }
    if (query.resolutionStatus) filter.resolutionStatus = query.resolutionStatus;
    return Conflict.find(filter)
      .populate('observationIds')
      .populate('resolvedBy', 'name email role')
      .sort({ createdAt: -1 });
  },

  async resolveConflict(id, { resolutionStatus, resolutionNote }, actor) {
    const conflict = await Conflict.findById(id);
    if (!conflict) {
      throw new ApiError(404, 'Conflict not found', 'CONFLICT_NOT_FOUND');
    }
    conflict.resolutionStatus = resolutionStatus;
    conflict.resolutionNote = resolutionNote || conflict.resolutionNote;
    if (['resolved', 'dismissed'].includes(resolutionStatus)) {
      conflict.resolvedBy = actor._id;
      conflict.resolvedAt = new Date();
    }
    await conflict.save();
    return conflict;
  },
};
