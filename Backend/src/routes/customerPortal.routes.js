import { Router } from 'express';
import { z } from 'zod';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema, objectIdSchema } from '../validators/common.validator.js';
import { WARRANTY_STATUS_VALUES } from '../constants/statuses.js';
import { Customer, CustomerFeedback, Payment, ServiceCategory, ServiceReport, ServiceRequest } from '../models/index.js';
import { emailService } from '../services/emailService.js';
import { assertGlobalIdentityUnique } from '../services/identityUniqueness.service.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';

const router = Router();

router.use(protect, authorize('customer'));

const customerServiceRequestSchema = z.object({
  categoryId: objectIdSchema,
  serviceTitle: z.string().trim().min(3, 'Service title must be at least 3 characters').max(180),
  complaint: z.string().trim().min(10, 'Problem description must be at least 10 characters').max(2000),
  issueType: z.string().trim().max(100).optional(),
  priority: z.enum(['normal', 'medium', 'high', 'urgent']).default('normal'),
  equipment: z.object({
    equipmentType: z.string().trim().min(2, 'Equipment type is required').max(100),
    brand: z.string().trim().min(1, 'Brand is required').max(100),
    model: z.string().trim().min(1, 'Model number is required').max(100),
    serialNumber: z.string().trim().max(120).optional(),
    warrantyStatus: z.enum(WARRANTY_STATUS_VALUES).optional(),
    purchaseDate: z.coerce.date().optional().nullable(),
  }),
  serviceAddress: z.object({
    address: z.string().trim().min(5, 'Complete street address is required').max(300),
    city: z.string().trim().min(2, 'City is required').max(100),
    state: z.string().trim().min(2, 'State is required').max(100),
    postalCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9\s-]{4,12}$/, 'Enter a valid postal code'),
    contactPhone: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s()]{8,20}$/, 'Enter a valid contact phone number'),
  }),
  preferredDate: z.string().trim().min(1, 'Preferred service date is required'),
  preferredTimeSlot: z.string().trim().min(2, 'Preferred time slot is required').max(60),
});

function sanitizeRequestForCustomer(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  // Never expose internal template snapshots or raw checklist responses to customers
  delete obj.templateSnapshot;
  delete obj.checklistResponses;
  return obj;
}

/**
 * GET /api/customer/profile
 * Returns the authenticated customer's linked Customer record for address prefill.
 */
router.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id });
    sendResponse(res, {
      message: 'Customer profile fetched',
      data: customer,
    });
  })
);

/**
 * POST /api/customer/service-requests
 * Creates a service request strictly owned by the authenticated customer.
 * Ignores any client-supplied customerId, technicianId, templateId, or status.
 */
router.post(
  '/service-requests',
  validate({ body: customerServiceRequestSchema }),
  asyncHandler(async (req, res) => {
    const {
      categoryId,
      serviceTitle,
      complaint,
      issueType = '',
      priority,
      equipment,
      serviceAddress,
      preferredDate,
      preferredTimeSlot,
    } = req.body;

    // 1. Validate category exists and is active
    const category = await ServiceCategory.findById(categoryId);
    if (!category) {
      throw new ApiError(404, 'Selected service category was not found', 'CATEGORY_NOT_FOUND');
    }
    if (category.status !== 'active') {
      throw new ApiError(400, 'Selected service category is currently inactive', 'CATEGORY_INACTIVE');
    }

    // 2. Validate preferred date is not in the past
    const parsedDate = new Date(`${preferredDate}T00:00:00`);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new ApiError(400, 'Invalid preferred service date', 'INVALID_DATE');
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (parsedDate < today) {
      throw new ApiError(400, 'Preferred service date cannot be in the past', 'PAST_DATE_NOT_ALLOWED');
    }

    // 3. Resolve or create Customer record strictly from authenticated req.user._id
    let customer = await Customer.findOne({ userId: req.user._id });
    if (!customer) {
      customer = await Customer.create({
        userId: req.user._id,
        name: req.user.name,
        email: req.user.email,
        phone: serviceAddress.contactPhone || req.user.phone,
        address: serviceAddress.address,
        city: serviceAddress.city,
        state: serviceAddress.state,
        postalCode: serviceAddress.postalCode,
        status: 'active',
      });
    } else if (customer.address === 'Pending address update' || customer.city === 'Pending') {
      customer.address = serviceAddress.address;
      customer.city = serviceAddress.city;
      customer.state = serviceAddress.state;
      customer.postalCode = serviceAddress.postalCode;
      customer.phone = serviceAddress.contactPhone || customer.phone;
      await customer.save();
    }

    // 4. Map customer-friendly priority ('normal' -> 'medium')
    const mappedPriority = priority === 'normal' ? 'medium' : priority;

    // 5. Create request with backend-enforced defaults
    const created = await ServiceRequest.create({
      customerId: customer._id,
      technicianId: null,
      categoryId: category._id,
      templateId: null,
      templateSnapshot: null,
      serviceTitle,
      complaint,
      issueType,
      priority: mappedPriority,
      equipment,
      serviceAddress,
      scheduledAt: parsedDate,
      preferredTimeSlot,
      status: 'pending',
      createdBy: req.user._id,
    });

    const populated = await ServiceRequest.findById(created._id)
      .populate('categoryId', 'name slug icon');

    const emailDelivery = await emailService.sendServiceRequestConfirmation({
      name: req.user.name,
      email: req.user.email,
      requestNumber: populated.requestNumber,
      serviceTitle: populated.serviceTitle,
      categoryName: populated.categoryId?.name || 'Service',
      scheduledDate: preferredDate,
    });

    sendResponse(res, {
      statusCode: 201,
      message: 'Service request submitted successfully',
      data: sanitizeRequestForCustomer(populated),
      meta: { emailDelivery },
    });
  })
);

/**
 * GET /api/customer/service-requests
 * Lists ONLY the authenticated customer's own service requests.
 */
router.get(
  '/service-requests',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    if (!customer) {
      return sendResponse(res, {
        message: 'Customer service requests fetched',
        data: [],
        meta: buildPaginationMeta({ page, limit, total: 0 }),
      });
    }

    const filter = { customerId: customer._id };
    if (req.query.status) {
      filter.status = req.query.status;
    }
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [{ requestNumber: rx }, { serviceTitle: rx }, { complaint: rx }];
    }

    const [items, total] = await Promise.all([
      ServiceRequest.find(filter)
        .populate('categoryId', 'name slug icon')
        .populate('technicianId', 'name phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      ServiceRequest.countDocuments(filter),
    ]);

    return sendResponse(res, {
      message: 'Customer service requests fetched',
      data: items.map(sanitizeRequestForCustomer),
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

/**
 * GET /api/customer/service-requests/:id
 * Fetches a single service request strictly owned by the authenticated customer.
 */
router.get(
  '/service-requests/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    const request = await ServiceRequest.findById(req.params.id)
      .populate('categoryId', 'name slug icon')
      .populate('technicianId', 'name phone');

    if (!request) {
      throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    }

    if (!customer || String(request.customerId) !== String(customer._id)) {
      throw new ApiError(403, 'You do not have permission to view this service request', 'FORBIDDEN');
    }

    sendResponse(res, {
      message: 'Service request fetched',
      data: sanitizeRequestForCustomer(request),
    });
  })
);

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().regex(/^[0-9+\-\s()]{8,20}$/, 'Enter a valid phone number').optional(),
  address: z.string().trim().min(5).max(300).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  state: z.string().trim().min(2).max(100).optional(),
  postalCode: z.string().trim().regex(/^[A-Za-z0-9\s-]{4,12}$/, 'Enter a valid postal code').optional(),
});

/**
 * GET /api/customer/dashboard
 * Real MongoDB statistics scoped strictly to the authenticated customer.
 */
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    if (!customer) {
      return sendResponse(res, {
        message: 'Customer dashboard stats fetched',
        data: {
          totalRequests: 0,
          pendingRequests: 0,
          activeServices: 0,
          completedServices: 0,
          approvedReports: 0,
          pendingPayments: 0,
        },
      });
    }

    const jobIds = await ServiceRequest.find({ customerId: customer._id }).distinct('_id');

    const [
      totalRequests,
      pendingRequests,
      activeServices,
      completedServices,
      approvedReports,
      pendingPayments,
    ] = await Promise.all([
      ServiceRequest.countDocuments({ customerId: customer._id }),
      ServiceRequest.countDocuments({ customerId: customer._id, status: 'pending' }),
      ServiceRequest.countDocuments({ customerId: customer._id, status: { $in: ['assigned', 'in_progress', 'awaiting_review'] } }),
      ServiceRequest.countDocuments({ customerId: customer._id, status: 'completed' }),
      jobIds.length > 0
        ? ServiceReport.countDocuments({ serviceRequestId: { $in: jobIds }, reportStatus: 'approved' })
        : 0,
      Payment.countDocuments({ customerId: customer._id, paymentStatus: 'pending' }),
    ]);

    return sendResponse(res, {
      message: 'Customer dashboard stats fetched',
      data: {
        totalRequests,
        pendingRequests,
        activeServices,
        completedServices,
        approvedReports,
        pendingPayments,
      },
    });
  })
);

/**
 * PATCH /api/customer/profile
 * Allows authenticated customer to update only their own contact/address details.
 */
router.patch(
  '/profile',
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    let customer = await Customer.findOne({ userId: req.user._id });
    if (req.body.phone !== undefined) {
      const { normalizedPhone } = await assertGlobalIdentityUnique({
        phone: req.body.phone,
        excludeUserId: req.user._id,
        excludeCustomerId: customer?._id || null,
        isPublic: false,
      });
      req.body.phone = normalizedPhone || req.body.phone;
    }
    if (!customer) {
      customer = await Customer.create({
        userId: req.user._id,
        name: req.body.name || req.user.name,
        email: req.user.email,
        phone: req.body.phone || req.user.phone,
        address: req.body.address || 'Pending address update',
        city: req.body.city || 'Pending',
        state: req.body.state || 'Pending',
        postalCode: req.body.postalCode || '000000',
        status: 'active',
      });
    } else {
      const allowed = ['name', 'phone', 'address', 'city', 'state', 'postalCode'];
      for (const field of allowed) {
        if (req.body[field] !== undefined) customer[field] = req.body[field];
      }
      await customer.save();
    }

    return sendResponse(res, {
      message: 'Profile updated successfully',
      data: customer,
    });
  })
);

/**
 * POST /api/customer/service-requests/:id/cancel
 * Customer can cancel only their own pending/assigned request.
 */
router.post(
  '/service-requests/:id/cancel',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    const request = await ServiceRequest.findById(req.params.id);
    if (!request) {
      throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    }
    if (!customer || String(request.customerId) !== String(customer._id)) {
      throw new ApiError(403, 'You do not have permission to cancel this request', 'FORBIDDEN');
    }
    if (!['pending', 'assigned'].includes(request.status)) {
      throw new ApiError(
        409,
        `Requests in '${request.status}' status cannot be cancelled by the customer`,
        'CANCELLATION_NOT_ALLOWED'
      );
    }
    request.status = 'cancelled';
    await request.save();
    return sendResponse(res, {
      message: 'Service request cancelled',
      data: sanitizeRequestForCustomer(request),
    });
  })
);

/**
 * GET /api/customer/reports
 * Strictly returns ONLY manager-approved reports for the authenticated customer.
 */
router.get(
  '/reports',
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    if (!customer) {
      return sendResponse(res, { message: 'Approved reports fetched', data: [] });
    }
    const jobIds = await ServiceRequest.find({ customerId: customer._id }).distinct('_id');
    if (jobIds.length === 0) {
      return sendResponse(res, { message: 'Approved reports fetched', data: [] });
    }
    const reports = await ServiceReport.find({
      serviceRequestId: { $in: jobIds },
      reportStatus: 'approved',
    })
      .populate({
        path: 'serviceRequestId',
        select: 'requestNumber serviceTitle equipment categoryId technicianId scheduledAt',
        populate: [
          { path: 'categoryId', select: 'name' },
          { path: 'technicianId', select: 'name' },
        ],
      })
      .sort({ updatedAt: -1 })
      .lean();

    return sendResponse(res, {
      message: 'Approved reports fetched',
      data: reports,
    });
  })
);

/**
 * GET /api/customer/payments
 * Strictly returns payment records belonging to the authenticated customer.
 */
router.get(
  '/payments',
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    if (!customer) {
      return sendResponse(res, { message: 'Customer payments fetched', data: [] });
    }
    const filter = { customerId: customer._id };
    if (req.query.status && ['pending', 'processing', 'paid', 'failed', 'refunded'].includes(String(req.query.status))) {
      filter.paymentStatus = String(req.query.status);
    }
    const payments = await Payment.find(filter)
      .populate('serviceRequestId', 'requestNumber serviceTitle')
      .sort({ createdAt: -1 })
      .lean();

    return sendResponse(res, {
      message: 'Customer payments fetched',
      data: payments,
    });
  })
);

const feedbackSchema = z.object({
  serviceRequestId: objectIdSchema,
  rating: z.coerce.number().int().min(1, 'Select a rating from 1 to 5').max(5, 'Select a rating from 1 to 5'),
  comment: z.string().trim().max(1500).optional().default(''),
});

/**
 * GET /api/customer/feedback
 * Returns the customer's completed jobs eligible for feedback and previously submitted feedback.
 */
router.get(
  '/feedback',
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    if (!customer) {
      return sendResponse(res, {
        message: 'Customer feedback fetched',
        data: { feedback: [], eligibleRequests: [] },
      });
    }

    const [feedback, completedRequests] = await Promise.all([
      CustomerFeedback.find({ customerId: customer._id })
        .populate('serviceRequestId', 'requestNumber serviceTitle completedAt')
        .populate('technicianId', 'name')
        .sort({ createdAt: -1 })
        .lean(),
      ServiceRequest.find({ customerId: customer._id, status: 'completed' })
        .populate('categoryId', 'name')
        .populate('technicianId', 'name')
        .sort({ completedAt: -1, updatedAt: -1 })
        .lean(),
    ]);

    const reviewedIds = new Set(feedback.map((f) => String(f.serviceRequestId?._id || f.serviceRequestId)));
    const eligibleRequests = completedRequests.filter((sr) => !reviewedIds.has(String(sr._id)));

    return sendResponse(res, {
      message: 'Customer feedback fetched',
      data: { feedback, eligibleRequests },
    });
  })
);

/**
 * POST /api/customer/feedback
 * Allows authenticated customer to submit feedback once for their own completed request.
 */
router.post(
  '/feedback',
  validate({ body: feedbackSchema }),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    if (!customer) {
      throw new ApiError(404, 'Customer profile not found', 'CUSTOMER_NOT_FOUND');
    }

    const request = await ServiceRequest.findById(req.body.serviceRequestId);
    if (!request) {
      throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
    }
    if (String(request.customerId) !== String(customer._id)) {
      throw new ApiError(403, 'You can only review your own service requests', 'FORBIDDEN');
    }
    if (request.status !== 'completed') {
      throw new ApiError(400, 'Feedback can only be submitted for completed services', 'REQUEST_NOT_COMPLETED');
    }

    const existing = await CustomerFeedback.findOne({ serviceRequestId: request._id }).lean();
    if (existing) {
      throw new ApiError(409, 'Feedback has already been submitted for this service request', 'DUPLICATE_FEEDBACK');
    }

    const created = await CustomerFeedback.create({
      serviceRequestId: request._id,
      customerId: customer._id,
      technicianId: request.technicianId || null,
      rating: req.body.rating,
      comment: req.body.comment || '',
    });

    return sendResponse(res, {
      statusCode: 201,
      message: 'Thank you! Your feedback has been submitted.',
      data: created,
    });
  })
);

export default router;
