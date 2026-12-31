import { Router } from 'express';
import { z } from 'zod';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import { USER_STATUS_VALUES } from '../constants/roles.js';
import {
  AuditLog,
  Customer,
  ServiceReport,
  ServiceRequest,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';

const router = Router();

router.use(protect, authorize('admin'));

const updateStatusSchema = z.object({
  status: z.enum(USER_STATUS_VALUES),
});

/**
 * GET /api/admin/dashboard/overview
 * Real MongoDB counts powering Admin Overview cards (zero mock metrics).
 */
router.get(
  '/dashboard/overview',
  asyncHandler(async (_req, res) => {
    const [
      totalCustomers,
      totalTechnicians,
      totalRequests,
      pendingRequests,
      activeRequests,
      completedRequests,
      reportsAwaitingReview,
    ] = await Promise.all([
      Customer.countDocuments(),
      User.countDocuments({ role: 'technician' }),
      ServiceRequest.countDocuments(),
      ServiceRequest.countDocuments({ status: 'pending' }),
      ServiceRequest.countDocuments({ status: { $in: ['assigned', 'in_progress'] } }),
      ServiceRequest.countDocuments({ status: 'completed' }),
      ServiceReport.countDocuments({ reportStatus: { $in: ['submitted', 'under_review'] } }),
    ]);

    sendResponse(res, {
      message: 'Admin dashboard overview fetched',
      data: {
        totalCustomers,
        totalTechnicians,
        totalRequests,
        pendingRequests,
        activeRequests,
        completedRequests,
        reportsAwaitingReview,
      },
    });
  })
);

/**
 * GET /api/admin/dashboard/activities
 * Recent real ServiceRequest activity rows.
 */
router.get(
  '/dashboard/activities',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number.parseInt(req.query.limit, 10) || 8, 50);
    const items = await ServiceRequest.find()
      .populate('customerId', 'name')
      .populate('categoryId', 'name')
      .populate('technicianId', 'name')
      .sort({ updatedAt: -1 })
      .limit(limit);

    const formatted = items.map((doc) => ({
      id: doc._id,
      reference: doc.requestNumber,
      customer: doc.customerId?.name || '—',
      category: doc.categoryId?.name || '—',
      technician: doc.technicianId?.name || null,
      status: doc.status,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString().slice(0, 16).replace('T', ' ') : '—',
    }));

    sendResponse(res, {
      message: 'Recent service activities fetched',
      data: formatted,
    });
  })
);

/**
 * GET /api/admin/dashboard/categories
 * Real MongoDB aggregation for Service Category Distribution chart.
 */
router.get(
  '/dashboard/categories',
  asyncHandler(async (_req, res) => {
    const rows = await ServiceRequest.aggregate([
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
      {
        $lookup: {
          from: 'servicecategories',
          localField: '_id',
          foreignField: '_id',
          as: 'category',
        },
      },
      { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          name: { $ifNull: ['$category.name', 'Uncategorized'] },
          count: 1,
        },
      },
      { $sort: { count: -1 } },
    ]);

    sendResponse(res, {
      message: 'Service category distribution fetched',
      data: rows,
    });
  })
);

/**
 * GET /api/admin/dashboard/monthly-stats
 * Real MongoDB aggregation for Monthly Service Statistics chart.
 */
router.get(
  '/dashboard/monthly-stats',
  asyncHandler(async (_req, res) => {
    const rows = await ServiceRequest.aggregate([
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 12 },
      {
        $project: {
          _id: 0,
          month: '$_id',
          count: 1,
        },
      },
    ]);

    sendResponse(res, {
      message: 'Monthly service statistics fetched',
      data: rows,
    });
  })
);

/**
 * GET /api/admin/users
 * Lists users with optional role, status, and search filters.
 */
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.role) {
      filter.role = req.query.role;
    }
    if (req.query.status) {
      filter.status = req.query.status;
    }
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    }

    const [items, total] = await Promise.all([
      User.find(filter)
        .populate('createdBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    sendResponse(res, {
      message: 'Users fetched',
      data: items,
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

/**
 * PATCH /api/admin/users/:id/status
 * Activates, deactivates, or suspends a user account and logs an audit entry.
 */
router.patch(
  '/users/:id/status',
  validate({ params: idParamSchema, body: updateStatusSchema }),
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === String(req.user._id) && req.body.status !== 'active') {
      throw new ApiError(400, 'You cannot deactivate your own administrator account', 'CANNOT_DEACTIVATE_SELF');
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const previousStatus = user.status;
    user.status = req.body.status;
    await user.save();

    await AuditLog.create({
      actorId: req.user._id,
      action: user.role === 'admin' ? 'admin_status_changed' : 'user_status_changed',
      targetUserId: user._id,
      metadata: {
        role: user.role,
        email: user.email,
        previousStatus,
        newStatus: user.status,
      },
    });

    sendResponse(res, {
      message: `User status updated to ${user.status}`,
      data: user.toJSON(),
    });
  })
);

/**
 * DELETE /api/admin/users/:id
 * Deletes a customer or technician account if no service request history exists;
 * otherwise deactivates the account to preserve audit history.
 */
router.delete(
  '/users/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === String(req.user._id)) {
      throw new ApiError(400, 'You cannot delete your own administrator account', 'CANNOT_DELETE_SELF');
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    if (user.role === 'admin') {
      throw new ApiError(400, 'Deactivate administrator accounts instead of deleting them.', 'ADMIN_DELETE_BLOCKED');
    }

    if (user.role === 'technician') {
      const jobCount = await ServiceRequest.countDocuments({ technicianId: user._id });
      if (jobCount > 0) {
        user.status = 'inactive';
        await user.save();
        await AuditLog.create({
          actorId: req.user._id,
          action: 'technician_deactivated',
          targetUserId: user._id,
          metadata: { email: user.email, linkedJobs: jobCount },
        });
        return sendResponse(res, {
          message: `Technician retained as inactive due to ${jobCount} linked service request(s).`,
          data: { action: 'deactivated', user: user.toJSON() },
        });
      }
      await User.findByIdAndDelete(user._id);
      await AuditLog.create({
        actorId: req.user._id,
        action: 'technician_deleted',
        targetUserId: null,
        metadata: { deletedId: String(user._id), email: user.email },
      });
      return sendResponse(res, {
        message: 'Technician permanently deleted (no service history found).',
        data: { action: 'deleted', user: null },
      });
    }

    // Customer role
    const customer = await Customer.findOne({ userId: user._id });
    const reqCount = customer
      ? await ServiceRequest.countDocuments({ customerId: customer._id })
      : 0;

    if (reqCount > 0) {
      user.status = 'inactive';
      await user.save();
      if (customer) {
        customer.status = 'inactive';
        await customer.save();
      }
      await AuditLog.create({
        actorId: req.user._id,
        action: 'customer_deactivated',
        targetUserId: user._id,
        metadata: { email: user.email, linkedRequests: reqCount },
      });
      return sendResponse(res, {
        message: `Customer retained as inactive due to ${reqCount} linked service request(s).`,
        data: { action: 'deactivated', user: user.toJSON() },
      });
    }

    if (customer) {
      await Customer.findByIdAndDelete(customer._id);
    }
    await User.findByIdAndDelete(user._id);
    await AuditLog.create({
      actorId: req.user._id,
      action: 'customer_deleted',
      targetUserId: null,
      metadata: { deletedId: String(user._id), email: user.email },
    });
    return sendResponse(res, {
      message: 'Customer permanently deleted (no service history found).',
      data: { action: 'deleted', user: null },
    });
  })
);

/**
 * GET /api/admin/audit-logs
 * Returns recent administrative audit logs.
 */
router.get(
  '/audit-logs',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number.parseInt(req.query.limit, 10) || 25, 100);
    const logs = await AuditLog.find()
      .populate('actorId', 'name email role')
      .populate('targetUserId', 'name email role')
      .sort({ createdAt: -1 })
      .limit(limit);

    sendResponse(res, {
      message: 'Audit logs fetched',
      data: logs,
    });
  })
);

export default router;
