import { Router } from 'express';
import { z } from 'zod';
import { env, serviceStatus } from '../config/env.js';
import { paymentController } from '../controllers/payment.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { AuditLog, Customer, Invoice, Payment, ServiceReport, ServiceRequest } from '../models/index.js';
import { pdfInvoiceService } from '../services/pdfInvoiceService.js';
import { razorpayService } from '../services/razorpay.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { idParamSchema, objectIdSchema } from '../validators/common.validator.js';
import { createPaymentSchema, updatePaymentStatusSchema } from '../validators/payment.validator.js';

const router = Router();

const createOrderSchema = z.object({
  invoiceId: objectIdSchema,
});

const verifyPaymentSchema = z.object({
  invoiceId: objectIdSchema,
  razorpay_order_id: z.string().trim().min(3),
  razorpay_payment_id: z.string().trim().min(3),
  razorpay_signature: z.string().trim().min(10),
});

const offlinePaymentSchema = z.object({
  invoiceId: objectIdSchema,
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  paymentMethod: z.enum(['cash', 'upi']),
  transactionReference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
  verifyImmediately: z.boolean().optional().default(true),
});

const refundSchema = z.object({
  amount: z.coerce.number().positive('Refund amount must be greater than 0'),
  reason: z.string().trim().min(5, 'Provide a refund reason (at least 5 characters)').max(1000),
});

async function syncInvoiceTotals(invoiceId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) return null;

  const payments = await Payment.find({ invoiceId: invoice._id }).lean();
  const captured = payments
    .filter((p) => p.paymentStatus === 'paid' && p.verificationStatus !== 'rejected')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const refunded = payments
    .filter((p) => p.refundStatus === 'completed' || p.paymentStatus === 'refunded')
    .reduce((sum, p) => sum + Number(p.refundAmount || (p.paymentStatus === 'refunded' ? p.amount : 0)), 0);

  const netPaid = Math.max(0, captured - refunded);
  invoice.paidAmount = Number(netPaid.toFixed(2));

  if (refunded > 0 && netPaid <= 0) {
    invoice.paymentStatus = 'refunded';
    invoice.invoiceStatus = 'refunded';
  } else if (invoice.totalAmount > 0 && netPaid >= invoice.totalAmount) {
    invoice.paymentStatus = 'paid';
    invoice.invoiceStatus = 'paid';
  } else if (netPaid > 0) {
    invoice.paymentStatus = 'partial';
    invoice.invoiceStatus = 'partially_paid';
  } else {
    invoice.paymentStatus = 'pending';
    invoice.invoiceStatus = 'issued';
  }

  await invoice.save();

  // Keep linked ServiceReport.paymentStatus in sync
  const report = await ServiceReport.findById(invoice.serviceReportId);
  if (report) {
    report.paymentStatus =
      invoice.paymentStatus === 'pending' ? 'unpaid' : invoice.paymentStatus;
    await report.save();
  }

  return invoice;
}

/**
 * POST /api/payments/webhook
 * Public endpoint verified strictly via Razorpay HMAC SHA256 signature.
 */
router.post(
  '/webhook',
  asyncHandler(async (req, res) => {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = JSON.stringify(req.body || {});
    if (!razorpayService.verifyWebhookSignature(rawBody, signature)) {
      throw new ApiError(400, 'Invalid Razorpay webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
    }

    const event = req.body?.event;
    const entity = req.body?.payload?.payment?.entity;
    if (event === 'payment.captured' && entity?.order_id && entity?.id) {
      const payment = await Payment.findOne({ gatewayOrderId: entity.order_id });
      if (payment && payment.paymentStatus !== 'paid') {
        payment.gatewayPaymentId = entity.id;
        payment.transactionReference = entity.id;
        payment.paymentStatus = 'paid';
        payment.verificationStatus = 'verified';
        payment.paidAt = new Date();
        payment.paymentDate = new Date();
        await payment.save();
        if (payment.invoiceId) await syncInvoiceTotals(payment.invoiceId);
      }
    } else if (event === 'payment.failed' && entity?.order_id) {
      const payment = await Payment.findOne({ gatewayOrderId: entity.order_id });
      if (payment && payment.paymentStatus !== 'paid') {
        payment.paymentStatus = 'failed';
        await payment.save();
      }
    }

    return sendResponse(res, { message: 'Webhook processed', data: { received: true } });
  })
);

// All remaining routes require JWT authentication
router.use(protect);

// GET /api/payments/dashboard (Admin only — real MongoDB aggregates)
router.get(
  '/dashboard',
  authorize('admin'),
  asyncHandler(async (_req, res) => {
    const [payments, pendingInvoices] = await Promise.all([
      Payment.find().lean(),
      Invoice.countDocuments({ paymentStatus: { $in: ['pending', 'partial'] } }),
    ]);

    const totalCapturedRevenue = payments
      .filter((p) => p.paymentStatus === 'paid')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const successfulPayments = payments.filter((p) => p.paymentStatus === 'paid').length;
    const failedPayments = payments.filter((p) => p.paymentStatus === 'failed').length;
    const offlinePayments = payments.filter((p) => p.gateway === 'offline' || ['cash', 'upi'].includes(p.paymentMethod)).length;
    const totalRefunds = payments
      .filter((p) => p.refundStatus === 'completed' || p.paymentStatus === 'refunded')
      .reduce((sum, p) => sum + Number(p.refundAmount || (p.paymentStatus === 'refunded' ? p.amount : 0)), 0);

    return sendResponse(res, {
      message: 'Payment dashboard stats fetched',
      data: {
        totalCapturedRevenue: Number(totalCapturedRevenue.toFixed(2)),
        pendingPayments: pendingInvoices,
        successfulPayments,
        failedPayments,
        offlinePayments,
        refunds: Number(totalRefunds.toFixed(2)),
        razorpayConfigured: serviceStatus.razorpayConfigured,
      },
    });
  })
);

// GET /api/payments/invoices (Admin: all; Customer: strictly own)
router.get(
  '/invoices',
  authorize('admin', 'customer'),
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
      if (!customer) return sendResponse(res, { message: 'Invoices fetched', data: [] });
      filter.customerId = customer._id;
    }
    if (req.query.paymentStatus) filter.paymentStatus = req.query.paymentStatus;

    const invoices = await Invoice.find(filter)
      .populate('customerId', 'name email phone address city state postalCode')
      .populate({
        path: 'serviceRequestId',
        select: 'requestNumber serviceTitle equipment completedAt categoryId technicianId',
        populate: [
          { path: 'categoryId', select: 'name' },
          { path: 'technicianId', select: 'name' },
        ],
      })
      .sort({ createdAt: -1 })
      .lean();

    return sendResponse(res, { message: 'Invoices fetched', data: invoices });
  })
);

// GET /api/payments/invoices/:id/pdf (Secure PDF download with ownership check)
router.get(
  '/invoices/:id/pdf',
  authorize('admin', 'customer'),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id)
      .populate('customerId', 'name email phone address city state postalCode userId')
      .populate({
        path: 'serviceRequestId',
        select: 'requestNumber serviceTitle equipment completedAt categoryId technicianId',
        populate: [
          { path: 'categoryId', select: 'name' },
          { path: 'technicianId', select: 'name' },
        ],
      })
      .lean();

    if (!invoice) throw new ApiError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
      if (!customer || String(invoice.customerId?._id || invoice.customerId) !== String(customer._id)) {
        throw new ApiError(403, 'You do not have permission to download this invoice', 'FORBIDDEN');
      }
    }

    const pdfBuffer = await pdfInvoiceService.generateInvoicePdfBuffer(invoice);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoiceNumber}.pdf"`);
    return res.send(pdfBuffer);
  })
);

// GET /api/payments/my-payments (Customer own payments)
router.get(
  '/my-payments',
  authorize('customer'),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    if (!customer) return sendResponse(res, { message: 'Payments fetched', data: [] });

    const payments = await Payment.find({ customerId: customer._id })
      .populate('invoiceId', 'invoiceNumber totalAmount paymentStatus')
      .populate('serviceRequestId', 'requestNumber serviceTitle')
      .sort({ createdAt: -1 })
      .lean();

    return sendResponse(res, { message: 'Payments fetched', data: payments });
  })
);

// POST /api/payments/create-order (Razorpay server-side order creation using DB invoice amount)
router.post(
  '/create-order',
  authorize('customer', 'admin'),
  validate({ body: createOrderSchema }),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.body.invoiceId);
    if (!invoice) throw new ApiError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
      if (!customer || String(invoice.customerId) !== String(customer._id)) {
        throw new ApiError(403, 'You do not have permission to pay this invoice', 'FORBIDDEN');
      }
    }

    const report = await ServiceReport.findById(invoice.serviceReportId).select('reportStatus');
    if (!report || report.reportStatus !== 'approved') {
      throw new ApiError(400, 'Payment is only allowed after administrator approves the service report', 'REPORT_NOT_APPROVED');
    }

    const amountDue = Number((invoice.totalAmount - invoice.paidAmount).toFixed(2));
    if (amountDue <= 0 || invoice.paymentStatus === 'paid') {
      throw new ApiError(409, 'This invoice is already paid in full', 'INVOICE_ALREADY_PAID');
    }

    const order = await razorpayService.createOrder({
      amountInr: amountDue,
      currency: invoice.currency || 'INR',
      receipt: invoice.invoiceNumber,
      notes: {
        invoiceId: invoice._id.toString(),
        invoiceNumber: invoice.invoiceNumber,
      },
    });

    const payment = await Payment.create({
      invoiceId: invoice._id,
      serviceRequestId: invoice.serviceRequestId,
      customerId: invoice.customerId,
      amount: amountDue,
      currency: invoice.currency || 'INR',
      paymentMethod: 'online',
      paymentStatus: 'pending',
      verificationStatus: 'pending',
      gateway: 'razorpay',
      gatewayOrderId: order.id,
      recordedBy: req.user._id,
    });

    return sendResponse(res, {
      statusCode: 201,
      message: 'Razorpay order created',
      data: {
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: env.RAZORPAY_KEY_ID,
        paymentId: payment._id,
        invoiceNumber: invoice.invoiceNumber,
      },
    });
  })
);

// POST /api/payments/verify (HMAC SHA256 verification — never trusts frontend callback alone)
router.post(
  '/verify',
  authorize('customer', 'admin'),
  validate({ body: verifyPaymentSchema }),
  asyncHandler(async (req, res) => {
    const { invoiceId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) throw new ApiError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
      if (!customer || String(invoice.customerId) !== String(customer._id)) {
        throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
      }
    }

    const valid = razorpayService.verifyPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!valid) {
      await Payment.findOneAndUpdate(
        { gatewayOrderId: razorpay_order_id },
        { $set: { paymentStatus: 'failed', verificationStatus: 'rejected' } }
      );
      throw new ApiError(400, 'Invalid Razorpay payment signature', 'INVALID_SIGNATURE');
    }

    const payment = await Payment.findOne({ gatewayOrderId: razorpay_order_id });
    if (!payment) {
      throw new ApiError(404, 'Payment order not found', 'PAYMENT_NOT_FOUND');
    }

    // Idempotency: if already verified & paid, return cleanly without duplicating
    if (payment.paymentStatus === 'paid' && payment.gatewayPaymentId === razorpay_payment_id) {
      return sendResponse(res, { message: 'Payment already verified', data: { payment, invoice } });
    }

    payment.gatewayPaymentId = razorpay_payment_id;
    payment.transactionReference = razorpay_payment_id;
    payment.paymentStatus = 'paid';
    payment.verificationStatus = 'verified';
    payment.paidAt = new Date();
    payment.paymentDate = new Date();
    await payment.save();

    const updatedInvoice = await syncInvoiceTotals(invoice._id);
    await AuditLog.create({
      actorId: req.user._id,
      action: 'razorpay_payment_verified',
      metadata: { invoiceId: invoice._id, paymentId: payment._id, amount: payment.amount, razorpay_payment_id },
    });

    return sendResponse(res, {
      message: 'Payment verified and invoice updated',
      data: { payment, invoice: updatedInvoice },
    });
  })
);

const offlineClaimSchema = z.object({
  invoiceId: objectIdSchema,
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  transactionReference: z.string().trim().min(4, 'Enter a valid UPI transaction reference').max(120),
  notes: z.string().trim().max(1000).optional(),
});

// POST /api/payments/offline-claim (Customer submits UPI reference for Admin verification — NEVER auto-paid)
router.post(
  '/offline-claim',
  authorize('customer'),
  validate({ body: offlineClaimSchema }),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
    const invoice = await Invoice.findById(req.body.invoiceId);
    if (!invoice) throw new ApiError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
    if (!customer || String(invoice.customerId) !== String(customer._id)) {
      throw new ApiError(403, 'You do not have permission to submit payment for this invoice', 'FORBIDDEN');
    }

    const report = await ServiceReport.findById(invoice.serviceReportId).select('reportStatus');
    if (!report || report.reportStatus !== 'approved') {
      throw new ApiError(400, 'Payment is only allowed for admin-approved service reports', 'REPORT_NOT_APPROVED');
    }

    const outstanding = Number((invoice.totalAmount - invoice.paidAmount).toFixed(2));
    if (outstanding <= 0 || invoice.paymentStatus === 'paid') {
      throw new ApiError(409, 'This invoice is already paid in full', 'INVOICE_ALREADY_PAID');
    }
    if (Number(req.body.amount) > outstanding + 0.001) {
      throw new ApiError(400, `Amount exceeds outstanding balance (${invoice.currency} ${outstanding.toFixed(2)})`, 'AMOUNT_EXCEEDS_BALANCE');
    }

    const dup = await Payment.findOne({ transactionReference: req.body.transactionReference }).lean();
    if (dup) {
      throw new ApiError(409, 'This UPI transaction reference has already been submitted', 'DUPLICATE_REFERENCE');
    }

    const payment = await Payment.create({
      invoiceId: invoice._id,
      serviceRequestId: invoice.serviceRequestId,
      customerId: invoice.customerId,
      amount: Number(req.body.amount),
      currency: invoice.currency || 'INR',
      paymentMethod: 'upi',
      paymentStatus: 'pending',
      verificationStatus: 'awaiting_verification',
      gateway: 'offline',
      transactionReference: req.body.transactionReference,
      notes: req.body.notes || '',
      recordedBy: req.user._id,
      paymentDate: new Date(),
      paidAt: null,
    });

    await AuditLog.create({
      actorId: req.user._id,
      action: 'offline_payment_claimed',
      metadata: { invoiceId: invoice._id, paymentId: payment._id, amount: payment.amount, transactionReference: req.body.transactionReference },
    });

    return sendResponse(res, {
      statusCode: 201,
      message: 'UPI payment reference submitted. Status is Awaiting Verification until an administrator confirms receipt.',
      data: payment,
    });
  })
);

// POST /api/payments/offline (Admin-only Cash / Direct UPI recording & verification)
router.post(
  '/offline',
  authorize('admin'),
  validate({ body: offlinePaymentSchema }),
  asyncHandler(async (req, res) => {
    const { invoiceId, amount, paymentMethod, transactionReference, notes, verifyImmediately } = req.body;
    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) throw new ApiError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');

    const outstanding = Number((invoice.totalAmount - invoice.paidAmount).toFixed(2));
    if (outstanding <= 0) {
      throw new ApiError(409, 'This invoice is already paid in full', 'INVOICE_ALREADY_PAID');
    }
    if (Number(amount) > outstanding + 0.001) {
      throw new ApiError(
        400,
        `Amount exceeds outstanding invoice balance (${invoice.currency} ${outstanding.toFixed(2)})`,
        'AMOUNT_EXCEEDS_BALANCE'
      );
    }

    const trimmedRef = transactionReference ? transactionReference.trim() : null;
    if (trimmedRef) {
      const dup = await Payment.findOne({ transactionReference: trimmedRef }).lean();
      if (dup) {
        throw new ApiError(409, 'A payment with this transaction reference already exists', 'DUPLICATE_REFERENCE');
      }
    }

    const payment = await Payment.create({
      invoiceId: invoice._id,
      serviceRequestId: invoice.serviceRequestId,
      customerId: invoice.customerId,
      amount: Number(amount),
      currency: invoice.currency || 'INR',
      paymentMethod,
      paymentStatus: verifyImmediately ? 'paid' : 'pending',
      verificationStatus: verifyImmediately ? 'verified' : 'awaiting_verification',
      gateway: 'offline',
      transactionReference: trimmedRef,
      notes: notes || '',
      recordedBy: req.user._id,
      verifiedBy: verifyImmediately ? req.user._id : null,
      paymentDate: new Date(),
      paidAt: verifyImmediately ? new Date() : null,
    });

    const updatedInvoice = await syncInvoiceTotals(invoice._id);
    await AuditLog.create({
      actorId: req.user._id,
      action: verifyImmediately ? 'offline_payment_verified' : 'offline_payment_recorded',
      metadata: { invoiceId: invoice._id, paymentId: payment._id, amount: payment.amount, paymentMethod, transactionReference: trimmedRef },
    });

    return sendResponse(res, {
      statusCode: 201,
      message: verifyImmediately ? 'Offline payment recorded and verified' : 'Offline payment recorded (awaiting verification)',
      data: { payment, invoice: updatedInvoice },
    });
  })
);

// POST /api/payments/:id/verify-offline (Admin approves or rejects pending offline payment)
router.post(
  '/:id/verify-offline',
  authorize('admin'),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'verified';
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw new ApiError(404, 'Payment not found', 'PAYMENT_NOT_FOUND');
    if (payment.verificationStatus === 'verified') {
      throw new ApiError(409, 'Payment is already verified', 'ALREADY_VERIFIED');
    }

    payment.verificationStatus = decision;
    payment.verifiedBy = req.user._id;
    payment.notes = req.body?.notes || payment.notes;
    if (decision === 'verified') {
      payment.paymentStatus = 'paid';
      payment.paidAt = payment.paidAt || new Date();
    } else {
      payment.paymentStatus = 'failed';
    }
    await payment.save();

    const updatedInvoice = payment.invoiceId ? await syncInvoiceTotals(payment.invoiceId) : null;
    return sendResponse(res, {
      message: `Offline payment ${decision}`,
      data: { payment, invoice: updatedInvoice },
    });
  })
);

// POST /api/payments/:id/refund (Admin-only refund for captured payments)
router.post(
  '/:id/refund',
  authorize('admin'),
  validate({ params: idParamSchema, body: refundSchema }),
  asyncHandler(async (req, res) => {
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw new ApiError(404, 'Payment not found', 'PAYMENT_NOT_FOUND');
    if (payment.paymentStatus !== 'paid') {
      throw new ApiError(409, 'Only captured/paid payments can be refunded', 'REFUND_NOT_ALLOWED');
    }
    if (payment.refundStatus === 'completed') {
      throw new ApiError(409, 'This payment has already been refunded', 'ALREADY_REFUNDED');
    }
    if (Number(req.body.amount) > Number(payment.amount)) {
      throw new ApiError(400, 'Refund amount cannot exceed the original payment amount', 'INVALID_REFUND_AMOUNT');
    }

    let gatewayRefundId = null;
    if (payment.gateway === 'razorpay' && payment.gatewayPaymentId) {
      const gw = await razorpayService.createRefund({
        paymentId: payment.gatewayPaymentId,
        amountInr: req.body.amount,
        notes: { reason: req.body.reason },
      });
      gatewayRefundId = gw?.id || null;
    }

    payment.refundAmount = Number(req.body.amount);
    payment.refundReason = req.body.reason;
    payment.refundStatus = 'completed';
    payment.refundReference = gatewayRefundId || `OFFLINE-REF-${Date.now()}`;
    payment.refundedBy = req.user._id;
    payment.refundedAt = new Date();
    if (Number(req.body.amount) >= Number(payment.amount)) {
      payment.paymentStatus = 'refunded';
    }
    await payment.save();

    const updatedInvoice = payment.invoiceId ? await syncInvoiceTotals(payment.invoiceId) : null;
    await AuditLog.create({
      actorId: req.user._id,
      action: 'payment_refunded',
      metadata: { paymentId: payment._id, amount: payment.refundAmount, reason: req.body.reason, refundReference: payment.refundReference },
    });

    return sendResponse(res, {
      message: 'Refund processed successfully',
      data: { payment, invoice: updatedInvoice },
    });
  })
);

// GET /api/payments/:id (Single payment with ownership check)
router.get(
  '/:id',
  authorize('admin', 'customer'),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const payment = await Payment.findById(req.params.id)
      .populate('invoiceId')
      .populate('serviceRequestId', 'requestNumber serviceTitle')
      .populate('customerId', 'name email phone');
    if (!payment) throw new ApiError(404, 'Payment not found', 'PAYMENT_NOT_FOUND');

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user._id }).select('_id');
      if (!customer || String(payment.customerId?._id || payment.customerId) !== String(customer._id)) {
        throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
      }
    }
    return sendResponse(res, { message: 'Payment fetched', data: payment });
  })
);

// Existing CRUD endpoints preserved
router.get('/', authorize('admin', 'customer'), paymentController.list);
router.post('/', authorize('admin'), validate({ body: createPaymentSchema }), paymentController.create);
router.patch('/:id/status', authorize('admin'), validate({ params: idParamSchema, body: updatePaymentStatusSchema }), paymentController.updateStatus);

export default router;
