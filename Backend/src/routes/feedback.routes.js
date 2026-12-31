import { Router } from 'express';
import { z } from 'zod';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { AuditLog, Customer, CustomerFeedback, ServiceReport, ServiceRequest } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParamSchema, objectIdSchema } from '../validators/common.validator.js';

const router = Router();
const EDIT_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours

const createFeedbackSchema = z.object({
  serviceRequestId: objectIdSchema,
  overallRating: z.coerce.number().int().min(1).max(5).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  serviceQuality: z.coerce.number().int().min(1).max(5).optional(),
  professionalism: z.coerce.number().int().min(1).max(5).optional(),
  punctuality: z.coerce.number().int().min(1).max(5).optional(),
  resolutionRating: z.coerce.number().int().min(1).max(5).optional(),
  wouldRecommend: z.boolean().optional().default(true),
  comment: z.string().trim().max(1500).optional().default(''),
});

const updateFeedbackSchema = z.object({
  overallRating: z.coerce.number().int().min(1).max(5).optional(),
  serviceQuality: z.coerce.number().int().min(1).max(5).optional(),
  professionalism: z.coerce.number().int().min(1).max(5).optional(),
  punctuality: z.coerce.number().int().min(1).max(5).optional(),
  resolutionRating: z.coerce.number().int().min(1).max(5).optional(),
  wouldRecommend: z.boolean().optional(),
  comment: z.string().trim().max(1500).optional(),
});

const moderateSchema = z.object({
  status: z.enum(['published', 'flagged', 'hidden']),
  reason: z.string().trim().max(500).optional().default(''),
});

function computeStats(items) {
  const published = items.filter((f) => f.status !== 'hidden');
  const count = published.length;
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  for (const item of published) {
    const r = Math.min(5, Math.max(1, Math.round(item.overallRating || item.rating || 0)));
    sum += r;
    distribution[r] = (distribution[r] || 0) + 1;
  }
  return {
    totalSubmissions: items.length,
    eligibleCount: count,
    hiddenCount: items.length - count,
    flaggedCount: items.filter((f) => f.status === 'flagged').length,
    averageRating: count > 0 ? Number((sum / count).toFixed(2)) : 0,
    distribution,
  };
}

router.use(protect);

// POST /api/feedback (Customer only)
router.post(
  '/',
  authorize('customer'),
  validate({ body: createFeedbackSchema }),
  asyncHandler(async (req, res) => {
    const score = req.body.overallRating ?? req.body.rating;
    if (!score) throw new ApiError(400, 'Overall rating (1-5) is required', 'RATING_REQUIRED');

    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    if (!customer) throw new ApiError(404, 'Customer profile not found', 'CUSTOMER_NOT_FOUND');

    const sr = await ServiceRequest.findById(req.body.serviceRequestId);
    if (!sr) throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    if (String(sr.customerId) !== String(customer._id)) {
      throw new ApiError(403, 'You can only submit feedback for your own service requests', 'FORBIDDEN');
    }
    if (sr.status !== 'completed') {
      throw new ApiError(400, 'Feedback can only be submitted for completed services', 'REQUEST_NOT_COMPLETED');
    }

    const dup = await CustomerFeedback.findOne({ serviceRequestId: sr._id }).lean();
    if (dup) throw new ApiError(409, 'Feedback has already been submitted for this service request', 'DUPLICATE_FEEDBACK');

    const report = await ServiceReport.findOne({ serviceRequestId: sr._id, reportStatus: 'approved' }).select('_id');

    const feedback = await CustomerFeedback.create({
      serviceRequestId: sr._id,
      serviceReportId: report?._id || null,
      customerId: customer._id,
      technicianId: sr.technicianId || null,
      rating: score,
      overallRating: score,
      serviceQuality: req.body.serviceQuality ?? score,
      professionalism: req.body.professionalism ?? score,
      punctuality: req.body.punctuality ?? score,
      resolutionRating: req.body.resolutionRating ?? score,
      wouldRecommend: req.body.wouldRecommend ?? true,
      comment: req.body.comment || '',
      status: 'published',
      submittedAt: new Date(),
    });

    return sendResponse(res, {
      statusCode: 201,
      message: 'Thank you! Your feedback has been submitted.',
      data: feedback,
    });
  })
);

// GET /api/feedback/my-feedback (Customer own feedback + eligible completed requests)
router.get(
  '/my-feedback',
  authorize('customer'),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    if (!customer) {
      return sendResponse(res, { message: 'Feedback fetched', data: { feedback: [], eligibleRequests: [] } });
    }

    const [feedback, completed] = await Promise.all([
      CustomerFeedback.find({ customerId: customer._id })
        .populate({
          path: 'serviceRequestId',
          select: 'requestNumber serviceTitle completedAt categoryId',
          populate: { path: 'categoryId', select: 'name' },
        })
        .populate('technicianId', 'name')
        .sort({ submittedAt: -1, createdAt: -1 })
        .lean(),
      ServiceRequest.find({ customerId: customer._id, status: 'completed' })
        .populate('categoryId', 'name')
        .populate('technicianId', 'name')
        .sort({ completedAt: -1, updatedAt: -1 })
        .lean(),
    ]);

    const reviewed = new Set(feedback.map((f) => String(f.serviceRequestId?._id || f.serviceRequestId)));
    const eligibleRequests = completed.filter((sr) => !reviewed.has(String(sr._id)));

    return sendResponse(res, {
      message: 'Feedback fetched',
      data: { feedback, eligibleRequests },
    });
  })
);

// GET /api/feedback/technician (Authenticated technician's own published/flagged feedback — never hidden)
router.get(
  '/technician',
  authorize('technician'),
  asyncHandler(async (req, res) => {
    const items = await CustomerFeedback.find({
      technicianId: req.user._id,
      status: { $ne: 'hidden' },
    })
      .populate({
        path: 'serviceRequestId',
        select: 'requestNumber serviceTitle categoryId completedAt',
        populate: { path: 'categoryId', select: 'name' },
      })
      .populate('customerId', 'name')
      .sort({ submittedAt: -1, createdAt: -1 })
      .lean();

    return sendResponse(res, {
      message: 'Technician feedback fetched',
      data: {
        stats: computeStats(items),
        items,
      },
    });
  })
);

// GET /api/feedback/admin (Admin all feedback + analytics)
router.get(
  '/admin',
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.status && ['published', 'flagged', 'hidden'].includes(String(req.query.status))) {
      filter.status = String(req.query.status);
    }
    if (req.query.rating && Number(req.query.rating) >= 1 && Number(req.query.rating) <= 5) {
      filter.rating = Number(req.query.rating);
    }

    const allItems = await CustomerFeedback.find()
      .populate({
        path: 'serviceRequestId',
        select: 'requestNumber serviceTitle categoryId completedAt',
        populate: { path: 'categoryId', select: 'name' },
      })
      .populate('customerId', 'name email phone')
      .populate('technicianId', 'name email')
      .populate('moderatedBy', 'name')
      .sort({ submittedAt: -1, createdAt: -1 })
      .lean();

    const filtered = allItems.filter((item) => {
      if (filter.status && item.status !== filter.status) return false;
      if (filter.rating && Math.round(item.overallRating || item.rating) !== filter.rating) return false;
      if (req.query.search && String(req.query.search).trim()) {
        const q = String(req.query.search).trim().toLowerCase();
        return [
          item.customerId?.name,
          item.technicianId?.name,
          item.serviceRequestId?.requestNumber,
          item.serviceRequestId?.categoryId?.name,
          item.comment,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      }
      return true;
    });

    return sendResponse(res, {
      message: 'All feedback fetched',
      data: {
        stats: computeStats(allItems),
        items: filtered,
      },
    });
  })
);

// GET /api/feedback/:id (Ownership checked)
router.get(
  '/:id',
  authorize('admin', 'technician', 'customer'),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const item = await CustomerFeedback.findById(req.params.id)
      .populate('serviceRequestId', 'requestNumber serviceTitle categoryId')
      .populate('customerId', 'name email')
      .populate('technicianId', 'name email');
    if (!item) throw new ApiError(404, 'Feedback not found', 'NOT_FOUND');

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
      if (!customer || String(item.customerId?._id || item.customerId) !== String(customer._id)) {
        throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
      }
    } else if (req.user.role === 'technician') {
      if (String(item.technicianId?._id || item.technicianId) !== String(req.user._id) || item.status === 'hidden') {
        throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
      }
    }

    return sendResponse(res, { message: 'Feedback fetched', data: item });
  })
);

// PATCH /api/feedback/:id (Customer edit within 48h window; Technicians forbidden)
router.patch(
  '/:id',
  authorize('customer'),
  validate({ params: idParamSchema, body: updateFeedbackSchema }),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    const item = await CustomerFeedback.findById(req.params.id);
    if (!item) throw new ApiError(404, 'Feedback not found', 'NOT_FOUND');
    if (!customer || String(item.customerId) !== String(customer._id)) {
      throw new ApiError(403, 'You can only edit your own feedback', 'FORBIDDEN');
    }

    const submittedTime = new Date(item.submittedAt || item.createdAt).getTime();
    if (Date.now() - submittedTime > EDIT_WINDOW_MS) {
      throw new ApiError(400, 'Feedback edit window (48 hours) has expired', 'EDIT_WINDOW_EXPIRED');
    }

    const prevRating = item.overallRating || item.rating;
    const prevComment = item.comment || '';

    if (req.body.overallRating !== undefined) {
      item.overallRating = req.body.overallRating;
      item.rating = req.body.overallRating;
    }
    for (const f of ['serviceQuality', 'professionalism', 'punctuality', 'resolutionRating', 'wouldRecommend', 'comment']) {
      if (req.body[f] !== undefined) item[f] = req.body[f];
    }

    item.editHistory.push({
      editedAt: new Date(),
      previousRating: prevRating,
      newRating: item.overallRating,
      previousComment: prevComment,
      newComment: item.comment,
    });
    await item.save();

    return sendResponse(res, { message: 'Feedback updated', data: item });
  })
);

// PATCH /api/feedback/:id/status (Admin moderation: publish / flag / hide with reason + AuditLog)
router.patch(
  '/:id/status',
  authorize('admin'),
  validate({ params: idParamSchema, body: moderateSchema }),
  asyncHandler(async (req, res) => {
    const item = await CustomerFeedback.findById(req.params.id);
    if (!item) throw new ApiError(404, 'Feedback not found', 'NOT_FOUND');

    const prevStatus = item.status;
    item.status = req.body.status;
    item.moderationReason = req.body.reason || '';
    item.moderatedBy = req.user._id;
    item.moderatedAt = new Date();
    await item.save();

    await AuditLog.create({
      actorId: req.user._id,
      action: `feedback_${req.body.status}`,
      metadata: {
        feedbackId: item._id,
        serviceRequestId: item.serviceRequestId,
        previousStatus: prevStatus,
        newStatus: req.body.status,
        reason: req.body.reason || '',
      },
    });

    return sendResponse(res, { message: `Feedback marked as ${req.body.status}`, data: item });
  })
);

export default router;
