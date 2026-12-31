import { Router } from 'express';
import { z } from 'zod';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { AuditLog, Customer, ServiceRecovery, ServiceRequest } from '../models/index.js';
import { serviceRequestService } from '../services/serviceRequest.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParamSchema, objectIdSchema } from '../validators/common.validator.js';

const router = Router();

const RECOVERY_STATUS_LIST = [
  'reported',
  'under_review',
  'approved',
  'reassigned',
  'rescheduled',
  'escalated',
  'resolved',
  'rejected',
  'cancelled',
];

const ACTIVE_RECOVERY_STATUSES = ['reported', 'under_review', 'approved', 'escalated'];

const customerRecoverySchema = z.object({
  serviceRequestId: objectIdSchema,
  recoveryReason: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10, 'Provide a brief description (at least 10 characters)').max(2000),
  preferredDate: z.string().trim().optional().nullable(),
  preferredTimeSlot: z.string().trim().max(60).optional(),
  requestAnotherTechnician: z.boolean().optional().default(false),
});

const technicianUnavailableSchema = z.object({
  serviceRequestId: objectIdSchema,
  recoveryReason: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10, 'Provide an explanation (at least 10 characters)').max(2000),
  alternativeAvailability: z.string().trim().max(300).optional(),
  customerInformed: z.boolean().optional().default(false),
});

const reassignSchema = z.object({
  technicianId: objectIdSchema,
  reason: z.string().trim().min(5, 'Provide a reassignment reason (at least 5 characters)').max(1000),
});

const rescheduleSchema = z.object({
  newScheduledAt: z.string().trim().min(1, 'Provide a new appointment date/time'),
  newTimeSlot: z.string().trim().max(60).optional(),
  reason: z.string().trim().min(5, 'Provide a reason for rescheduling').max(1000),
});

const statusUpdateSchema = z.object({
  recoveryStatus: z.enum(RECOVERY_STATUS_LIST),
  reason: z.string().trim().max(1000).optional().default(''),
  adminNotes: z.string().trim().max(2000).optional(),
  resolution: z.string().trim().max(1000).optional(),
});

router.use(protect);

// POST /api/service-recovery/customer
router.post(
  '/customer',
  authorize('customer'),
  validate({ body: customerRecoverySchema }),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    const sr = await ServiceRequest.findById(req.body.serviceRequestId);
    if (!sr) throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    if (!customer || String(sr.customerId) !== String(customer._id)) {
      throw new ApiError(403, 'You can only request recovery for your own service requests', 'FORBIDDEN');
    }
    if (['completed', 'cancelled'].includes(sr.status)) {
      throw new ApiError(409, `Recovery cannot be requested for a ${sr.status} service request.`, 'INVALID_REQUEST_STATE');
    }

    const existing = await ServiceRecovery.findOne({
      serviceRequestId: sr._id,
      recoveryReason: req.body.recoveryReason,
      recoveryStatus: { $in: ACTIVE_RECOVERY_STATUSES },
    }).lean();
    if (existing) {
      throw new ApiError(409, 'An active recovery request for this issue already exists.', 'DUPLICATE_RECOVERY');
    }

    const recovery = await ServiceRecovery.create({
      serviceRequestId: sr._id,
      customerId: customer._id,
      originalTechnicianId: sr.technicianId || null,
      currentTechnicianId: sr.technicianId || null,
      reportedBy: req.user._id,
      reportedByRole: 'customer',
      recoveryType: 'customer_report',
      recoveryReason: req.body.recoveryReason,
      description: req.body.description,
      preferredDate: req.body.preferredDate ? new Date(`${req.body.preferredDate}T00:00:00`) : null,
      preferredTimeSlot: req.body.preferredTimeSlot || '',
      requestAnotherTechnician: Boolean(req.body.requestAnotherTechnician),
      recoveryStatus: 'reported',
      statusHistory: [
        {
          previousStatus: '',
          newStatus: 'reported',
          updatedBy: req.user._id,
          updatedAt: new Date(),
          reason: req.body.recoveryReason,
        },
      ],
    });

    await AuditLog.create({
      actorId: req.user._id,
      action: 'service_recovery_created_by_customer',
      metadata: { recoveryId: recovery._id, recoveryNumber: recovery.recoveryNumber, serviceRequestId: sr._id },
    });

    return sendResponse(res, {
      statusCode: 201,
      message: 'Service recovery request submitted. Administration has been notified.',
      data: recovery,
    });
  })
);

// POST /api/service-recovery/technician (Unable to Attend — NEVER cancels customer's request)
router.post(
  '/technician',
  authorize('technician'),
  validate({ body: technicianUnavailableSchema }),
  asyncHandler(async (req, res) => {
    const sr = await ServiceRequest.findById(req.body.serviceRequestId);
    if (!sr) throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    if (String(sr.technicianId) !== String(req.user._id)) {
      throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
    }
    if (['completed', 'cancelled'].includes(sr.status)) {
      throw new ApiError(409, `Cannot report inability to attend for a ${sr.status} request.`, 'INVALID_REQUEST_STATE');
    }

    const recovery = await ServiceRecovery.create({
      serviceRequestId: sr._id,
      customerId: sr.customerId,
      originalTechnicianId: req.user._id,
      currentTechnicianId: req.user._id,
      reportedBy: req.user._id,
      reportedByRole: 'technician',
      recoveryType: 'technician_unavailable',
      recoveryReason: req.body.recoveryReason,
      description: req.body.description,
      alternativeAvailability: req.body.alternativeAvailability || '',
      customerInformed: Boolean(req.body.customerInformed),
      recoveryStatus: 'reported',
      statusHistory: [
        {
          previousStatus: '',
          newStatus: 'reported',
          updatedBy: req.user._id,
          updatedAt: new Date(),
          reason: `Technician unable to attend: ${req.body.recoveryReason}`,
        },
      ],
    });

    await AuditLog.create({
      actorId: req.user._id,
      action: 'technician_reported_unavailable',
      metadata: { recoveryId: recovery._id, recoveryNumber: recovery.recoveryNumber, serviceRequestId: sr._id },
    });

    return sendResponse(res, {
      statusCode: 201,
      message: 'Unavailability reported to administration. The service request remains active pending reassignment or rescheduling.',
      data: recovery,
    });
  })
);

// GET /api/service-recovery/my (Customer / Technician own records)
router.get(
  '/my',
  authorize('customer', 'technician'),
  asyncHandler(async (req, res) => {
    let filter = {};
    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
      if (!customer) return sendResponse(res, { message: 'Recovery requests fetched', data: [] });
      filter = { customerId: customer._id };
    } else {
      filter = { $or: [{ reportedBy: req.user._id }, { originalTechnicianId: req.user._id }] };
    }

    const items = await ServiceRecovery.find(filter)
      .populate('serviceRequestId', 'requestNumber serviceTitle status scheduledAt preferredTimeSlot')
      .populate('originalTechnicianId', 'name')
      .populate('currentTechnicianId', 'name phone')
      .sort({ createdAt: -1 })
      .lean();

    return sendResponse(res, { message: 'Recovery requests fetched', data: items });
  })
);

// GET /api/service-recovery/admin
router.get(
  '/admin',
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.status && RECOVERY_STATUS_LIST.includes(String(req.query.status))) {
      filter.recoveryStatus = String(req.query.status);
    }

    const items = await ServiceRecovery.find(filter)
      .populate('serviceRequestId', 'requestNumber serviceTitle status scheduledAt preferredTimeSlot categoryId')
      .populate('customerId', 'name phone email')
      .populate('originalTechnicianId', 'name phone')
      .populate('currentTechnicianId', 'name phone')
      .populate('reportedBy', 'name role')
      .populate('statusHistory.updatedBy', 'name role')
      .sort({ createdAt: -1 })
      .lean();

    const search = String(req.query.search || '').trim().toLowerCase();
    const filtered = search
      ? items.filter((it) =>
          [
            it.recoveryNumber,
            it.serviceRequestId?.requestNumber,
            it.customerId?.name,
            it.currentTechnicianId?.name,
            it.recoveryReason,
          ]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(search))
        )
      : items;

    return sendResponse(res, { message: 'Service recovery requests fetched', data: filtered });
  })
);

// POST /api/service-recovery/:id/reassign (Reuses strict serviceRequestService status & history rules)
router.post(
  '/:id/reassign',
  authorize('admin'),
  validate({ params: idParamSchema, body: reassignSchema }),
  asyncHandler(async (req, res) => {
    const recovery = await ServiceRecovery.findById(req.params.id);
    if (!recovery) throw new ApiError(404, 'Recovery request not found', 'NOT_FOUND');

    const sr = await ServiceRequest.findById(recovery.serviceRequestId);
    if (!sr) throw new ApiError(404, 'Linked service request not found', 'SERVICE_REQUEST_NOT_FOUND');

    await serviceRequestService.transitionStatus(
      sr._id,
      {
        status: sr.status === 'pending' ? 'assigned' : sr.status,
        technicianId: req.body.technicianId,
        reason: req.body.reason,
      },
      req.user
    );

    const prevStatus = recovery.recoveryStatus;
    recovery.currentTechnicianId = req.body.technicianId;
    recovery.recoveryStatus = 'reassigned';
    recovery.statusHistory.push({
      previousStatus: prevStatus,
      newStatus: 'reassigned',
      updatedBy: req.user._id,
      updatedAt: new Date(),
      reason: req.body.reason,
    });
    await recovery.save();

    return sendResponse(res, {
      message: 'Technician reassigned and recovery status updated.',
      data: recovery,
    });
  })
);

// POST /api/service-recovery/:id/reschedule (Preserves appointmentHistory)
router.post(
  '/:id/reschedule',
  authorize('admin'),
  validate({ params: idParamSchema, body: rescheduleSchema }),
  asyncHandler(async (req, res) => {
    const recovery = await ServiceRecovery.findById(req.params.id);
    if (!recovery) throw new ApiError(404, 'Recovery request not found', 'NOT_FOUND');

    const sr = await ServiceRequest.findById(recovery.serviceRequestId);
    if (!sr) throw new ApiError(404, 'Linked service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    if (['completed', 'cancelled'].includes(sr.status)) {
      throw new ApiError(409, `Cannot reschedule a ${sr.status} service request.`, 'INVALID_REQUEST_STATE');
    }

    const nextDate = new Date(req.body.newScheduledAt);
    if (Number.isNaN(nextDate.getTime())) {
      throw new ApiError(400, 'Invalid appointment date/time', 'INVALID_DATE');
    }

    recovery.appointmentHistory.push({
      previousScheduledAt: sr.scheduledAt || null,
      newScheduledAt: nextDate,
      previousTimeSlot: sr.preferredTimeSlot || '',
      newTimeSlot: req.body.newTimeSlot || sr.preferredTimeSlot || '',
      updatedBy: req.user._id,
      updatedAt: new Date(),
      reason: req.body.reason,
    });

    sr.scheduledAt = nextDate;
    if (req.body.newTimeSlot) sr.preferredTimeSlot = req.body.newTimeSlot;
    await sr.save();

    const prevStatus = recovery.recoveryStatus;
    recovery.recoveryStatus = 'rescheduled';
    recovery.statusHistory.push({
      previousStatus: prevStatus,
      newStatus: 'rescheduled',
      updatedBy: req.user._id,
      updatedAt: new Date(),
      reason: req.body.reason,
    });
    await recovery.save();

    await AuditLog.create({
      actorId: req.user._id,
      action: 'service_recovery_rescheduled',
      metadata: { recoveryId: recovery._id, serviceRequestId: sr._id, newScheduledAt: nextDate, reason: req.body.reason },
    });

    return sendResponse(res, {
      message: 'Appointment rescheduled and previous schedule preserved in history.',
      data: recovery,
    });
  })
);

// PATCH /api/service-recovery/:id/status
router.patch(
  '/:id/status',
  authorize('admin'),
  validate({ params: idParamSchema, body: statusUpdateSchema }),
  asyncHandler(async (req, res) => {
    const recovery = await ServiceRecovery.findById(req.params.id);
    if (!recovery) throw new ApiError(404, 'Recovery request not found', 'NOT_FOUND');

    const prevStatus = recovery.recoveryStatus;
    recovery.recoveryStatus = req.body.recoveryStatus;
    if (req.body.adminNotes !== undefined) recovery.adminNotes = req.body.adminNotes;
    if (req.body.resolution !== undefined) recovery.resolution = req.body.resolution;
    if (['resolved', 'rejected', 'cancelled'].includes(req.body.recoveryStatus)) {
      recovery.resolvedBy = req.user._id;
      recovery.resolvedAt = new Date();
    }
    recovery.statusHistory.push({
      previousStatus: prevStatus,
      newStatus: req.body.recoveryStatus,
      updatedBy: req.user._id,
      updatedAt: new Date(),
      reason: req.body.reason || '',
    });
    await recovery.save();

    await AuditLog.create({
      actorId: req.user._id,
      action: `service_recovery_${req.body.recoveryStatus}`,
      metadata: { recoveryId: recovery._id, previousStatus: prevStatus, newStatus: req.body.recoveryStatus, reason: req.body.reason || '' },
    });

    return sendResponse(res, { message: `Recovery updated to ${req.body.recoveryStatus}`, data: recovery });
  })
);

export default router;
