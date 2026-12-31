import { Customer, Payment, ServiceReport, ServiceRequest } from '../models/index.js';
import { PAYMENT_TRANSITIONS, isValidTransition } from '../constants/statuses.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { withTransaction } from '../utils/transaction.js';

async function syncReportPaymentStatus(serviceRequestId, session) {
  const report = await ServiceReport.findOne({ serviceRequestId }).session(session);
  if (!report) return;

  const payments = await Payment.find({ serviceRequestId }).session(session);
  const totalPaid = payments
    .filter((p) => p.paymentStatus === 'paid')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const hasRefund = payments.some((p) => p.paymentStatus === 'refunded');

  if (hasRefund && totalPaid <= 0) {
    report.paymentStatus = 'refunded';
  } else if (report.totalCost > 0 && totalPaid >= report.totalCost) {
    report.paymentStatus = 'paid';
  } else if (totalPaid > 0) {
    report.paymentStatus = 'partial';
  } else {
    report.paymentStatus = 'unpaid';
  }

  await report.save({ session });
}

export const paymentService = {
  async list(query, actor) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};

    if (query.serviceRequestId) filter.serviceRequestId = query.serviceRequestId;
    if (query.customerId) filter.customerId = query.customerId;
    if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;

    // Customers can only view their own invoices/payments
    if (actor?.role === 'customer') {
      const customer = await Customer.findOne({ userId: actor._id }).select('_id');
      if (!customer) {
        return { items: [], meta: buildPaginationMeta({ page, limit, total: 0 }) };
      }
      filter.customerId = customer._id;
    }

    const [items, total] = await Promise.all([
      Payment.find(filter)
        .populate('serviceRequestId', 'requestNumber serviceTitle')
        .populate('customerId', 'name phone email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Payment.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta({ page, limit, total }) };
  },

  async create(payload, actor) {
    return withTransaction(async (session) => {
      const [request, customer] = await Promise.all([
        ServiceRequest.findById(payload.serviceRequestId).session(session),
        Customer.findById(payload.customerId).session(session),
      ]);

      if (!request) throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
      if (!customer) throw new ApiError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');

      if (payload.transactionReference) {
        const duplicate = await Payment.findOne({
          transactionReference: payload.transactionReference,
        }).session(session);
        if (duplicate) {
          throw new ApiError(409, 'A payment with this transactionReference already exists', 'DUPLICATE_PAYMENT');
        }
      }

      const [payment] = await Payment.create(
        [
          {
            ...payload,
            paidAt: payload.paymentStatus === 'paid' ? payload.paidAt || new Date() : null,
            recordedBy: actor._id,
          },
        ],
        { session }
      );

      await syncReportPaymentStatus(payload.serviceRequestId, session);
      return payment;
    });
  },

  async updateStatus(id, { paymentStatus, transactionReference, paidAt }) {
    return withTransaction(async (session) => {
      const payment = await Payment.findById(id).session(session);
      if (!payment) {
        throw new ApiError(404, 'Payment not found', 'PAYMENT_NOT_FOUND');
      }

      if (!isValidTransition(PAYMENT_TRANSITIONS, payment.paymentStatus, paymentStatus)) {
        throw new ApiError(
          409,
          `Invalid payment status transition from '${payment.paymentStatus}' to '${paymentStatus}'`,
          'INVALID_STATUS_TRANSITION'
        );
      }

      payment.paymentStatus = paymentStatus;
      if (transactionReference !== undefined) payment.transactionReference = transactionReference;
      if (paymentStatus === 'paid') {
        payment.paidAt = paidAt || payment.paidAt || new Date();
      }
      await payment.save({ session });

      await syncReportPaymentStatus(payment.serviceRequestId, session);
      return payment;
    });
  },
};
