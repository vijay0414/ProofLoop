import { Router } from 'express';
import { z } from 'zod';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { Review, ServiceReport, ServiceRequest, User } from '../models/index.js';
import { assertGlobalIdentityUnique } from '../services/identityUniqueness.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const updateTechnicianProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
  phone: z.string().trim().min(8, 'Enter a valid phone number').max(30).optional(),
  address: z.string().trim().max(300).optional(),
  skills: z.array(z.string().trim().min(1).max(80)).max(25).optional(),
});

const router = Router();

router.use(protect, authorize('technician'));

// GET /api/technician/dashboard/overview
// Real MongoDB counts scoped strictly to the authenticated technician
router.get(
  '/dashboard/overview',
  asyncHandler(async (req, res) => {
    const techId = req.user._id;

    const dateParam = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : null;

    let startOfToday;
    let endOfToday;
    if (dateParam) {
      startOfToday = new Date(`${dateParam}T00:00:00.000`);
      endOfToday = new Date(`${dateParam}T23:59:59.999`);
    } else {
      const now = new Date();
      startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    }

    const [
      assignedJobs,
      todaysVisits,
      pendingJobs,
      activeServices,
      completedServices,
      jobIds,
    ] = await Promise.all([
      ServiceRequest.countDocuments({ technicianId: techId }),
      ServiceRequest.countDocuments({
        technicianId: techId,
        scheduledAt: { $gte: startOfToday, $lte: endOfToday },
      }),
      ServiceRequest.countDocuments({
        technicianId: techId,
        status: { $in: ['pending', 'assigned'] },
      }),
      ServiceRequest.countDocuments({
        technicianId: techId,
        status: 'in_progress',
      }),
      ServiceRequest.countDocuments({
        technicianId: techId,
        status: 'completed',
      }),
      ServiceRequest.find({ technicianId: techId }).distinct('_id'),
    ]);

    const recentReportsCount =
      jobIds.length > 0
        ? await ServiceReport.countDocuments({ serviceRequestId: { $in: jobIds } })
        : 0;

    return sendResponse(res, {
      message: 'Technician dashboard overview retrieved',
      data: {
        assignedJobs,
        todaysVisits,
        pendingJobs,
        activeServices,
        activeServiceCount: activeServices,
        completedServices,
        recentReportsCount,
      },
    });
  })
);

// GET /api/technician/jobs/completed
// Completed service requests with their latest report & review status
router.get(
  '/jobs/completed',
  asyncHandler(async (req, res) => {
    const jobs = await ServiceRequest.find({
      technicianId: req.user._id,
      status: 'completed',
    })
      .populate('customerId', 'name phone')
      .populate('categoryId', 'name')
      .sort({ completedAt: -1, updatedAt: -1 })
      .lean();

    if (jobs.length === 0) {
      return sendResponse(res, { message: 'No completed services found', data: [] });
    }

    const jobIds = jobs.map((j) => j._id);
    const reports = await ServiceReport.find({ serviceRequestId: { $in: jobIds } })
      .sort({ createdAt: -1 })
      .lean();

    const reportByJob = new Map();
    for (const r of reports) {
      const key = String(r.serviceRequestId);
      if (!reportByJob.has(key)) reportByJob.set(key, r);
    }

    const enriched = jobs.map((job) => ({
      ...job,
      report: reportByJob.get(String(job._id)) || null,
    }));

    return sendResponse(res, {
      message: 'Completed services retrieved',
      data: enriched,
    });
  })
);

// GET /api/technician/reports
// Real service reports for jobs assigned to the authenticated technician
router.get(
  '/reports',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const jobIds = await ServiceRequest.find({ technicianId: req.user._id }).distinct('_id');

    if (jobIds.length === 0) {
      return sendResponse(res, {
        message: 'No reports found for technician',
        data: [],
      });
    }

    const reports = await ServiceReport.find({ serviceRequestId: { $in: jobIds } })
      .populate({
        path: 'serviceRequestId',
        select: 'requestNumber serviceTitle status completedAt customerId categoryId',
        populate: [
          { path: 'customerId', select: 'name phone' },
          { path: 'categoryId', select: 'name' },
        ],
      })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const reportIds = reports.map((r) => r._id);
    const reviews =
      reportIds.length > 0
        ? await Review.find({ reportId: { $in: reportIds } })
            .populate('reviewerId', 'name email')
            .sort({ reviewedAt: -1, createdAt: -1 })
            .lean()
        : [];

    const latestReviewByReport = new Map();
    for (const rev of reviews) {
      const key = String(rev.reportId);
      if (!latestReviewByReport.has(key)) latestReviewByReport.set(key, rev);
    }

    const enriched = reports.map((r) => ({
      ...r,
      latestReview: latestReviewByReport.get(String(r._id)) || null,
    }));

    return sendResponse(res, {
      message: 'Technician reports retrieved',
      data: enriched,
    });
  })
);

// GET /api/technician/profile
router.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const [user, assignedCount, completedCount] = await Promise.all([
      User.findById(req.user._id).select('name email phone address skills status emailVerified role createdAt'),
      ServiceRequest.countDocuments({ technicianId: req.user._id }),
      ServiceRequest.countDocuments({ technicianId: req.user._id, status: 'completed' }),
    ]);
    if (!user) throw new ApiError(404, 'Technician account not found', 'NOT_FOUND');

    return sendResponse(res, {
      message: 'Technician profile retrieved',
      data: {
        profile: user,
        stats: { assignedCount, completedCount },
      },
    });
  })
);

// PATCH /api/technician/profile
router.patch(
  '/profile',
  validate({ body: updateTechnicianProfileSchema }),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id);
    if (!user) throw new ApiError(404, 'Technician account not found', 'NOT_FOUND');

    if (req.body.phone !== undefined) {
      const { normalizedPhone } = await assertGlobalIdentityUnique({
        phone: req.body.phone,
        excludeUserId: user._id,
        isPublic: false,
      });
      req.body.phone = normalizedPhone || req.body.phone;
    }

    const allowed = ['name', 'phone', 'address', 'skills'];
    for (const field of allowed) {
      if (req.body[field] !== undefined) user[field] = req.body[field];
    }
    await user.save();

    return sendResponse(res, {
      message: 'Profile updated successfully',
      data: user,
    });
  })
);

export default router;
