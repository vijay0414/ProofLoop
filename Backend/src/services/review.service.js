import { Customer, Invoice, Review, ServiceReport, ServiceRequest } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { withTransaction } from '../utils/transaction.js';
import { emailService } from './emailService.js';

export const reviewService = {
  async list(query) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};

    if (query.reportId) filter.reportId = query.reportId;
    if (query.decision) filter.decision = query.decision;

    const [items, total] = await Promise.all([
      Review.find(filter)
        .populate('reportId', 'serviceRequestId reportStatus finalStatus totalCost')
        .populate('reviewerId', 'name email role')
        .sort({ reviewedAt: -1 })
        .skip(skip)
        .limit(limit),
      Review.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta({ page, limit, total }) };
  },

  async create(payload, actor) {
    if (actor.role !== 'admin') {
      throw new ApiError(403, 'Only administrators/managers can review or approve reports', 'FORBIDDEN');
    }

    return withTransaction(async (session) => {
      const report = await ServiceReport.findById(payload.reportId).session(session);
      if (!report) {
        throw new ApiError(404, 'Service report not found', 'REPORT_NOT_FOUND');
      }

      if (String(report.createdBy) === String(actor._id) && payload.decision === 'approved') {
        throw new ApiError(403, 'Report creators cannot self-approve their own reports', 'SELF_APPROVAL_FORBIDDEN');
      }

      const [review] = await Review.create(
        [
          {
            reportId: payload.reportId,
            reviewerId: actor._id,
            decision: payload.decision,
            comments: payload.comments || '',
            reviewedAt: new Date(),
          },
        ],
        { session }
      );

      if (payload.decision === 'approved') {
        report.reportStatus = 'approved';
        await report.save({ session });

        const request = await ServiceRequest.findById(report.serviceRequestId).session(session);
        if (request && request.status !== 'completed') {
          request.status = 'completed';
          request.completedAt = request.completedAt || new Date();
          await request.save({ session });
        }

        if (request) {
          // Auto-generate Invoice once upon Admin approval (idempotent per serviceRequestId)
          const existingInvoice = await Invoice.findOne({ serviceRequestId: request._id }).session(session);
          if (!existingInvoice && Number(report.totalCost) >= 0) {
            const lineItems = [];
            if (Number(report.serviceCharge) > 0) {
              lineItems.push({
                description: `Service & Labour (${request.serviceTitle})`,
                category: 'labour',
                quantity: 1,
                unitCost: Number(report.serviceCharge),
                total: Number(report.serviceCharge),
              });
            }
            for (const part of report.partsUsed || []) {
              const qty = Number(part.quantity) || 1;
              const unit = Number(part.unitCost) || 0;
              const total = Number(part.totalCost) || qty * unit;
              lineItems.push({
                description: part.name || 'Spare Part',
                category: 'parts',
                quantity: qty,
                unitCost: unit,
                total,
              });
            }
            if (Number(report.additionalCharges) > 0) {
              lineItems.push({
                description: 'Additional Charges',
                category: 'additional',
                quantity: 1,
                unitCost: Number(report.additionalCharges),
                total: Number(report.additionalCharges),
              });
            }
            const subtotal = lineItems.reduce((sum, item) => sum + Number(item.total || 0), 0);
            const totalAmount = Number(report.totalCost) || subtotal;
            await Invoice.create(
              [
                {
                  serviceRequestId: request._id,
                  serviceReportId: report._id,
                  customerId: request.customerId,
                  lineItems,
                  subtotal,
                  tax: 0,
                  discount: 0,
                  totalAmount,
                  paidAmount: 0,
                  currency: 'INR',
                  invoiceStatus: 'issued',
                  paymentStatus: 'pending',
                  approvedBy: actor._id,
                  generatedAt: new Date(),
                },
              ],
              { session }
            );
          }

          const customer = await Customer.findById(request.customerId).select('name email').session(session);
          if (customer?.email) {
            emailService
              .sendServiceReportNotification({
                name: customer.name,
                email: customer.email,
                reportNumber: report.reportNumber,
                requestNumber: request.requestNumber,
                totalCost: report.totalCost,
                finalStatus: report.finalStatus,
              })
              .catch(() => {});
          }
        }
      } else if (payload.decision === 'revision_requested' || payload.decision === 'rejected') {
        report.reportStatus = 'revision_requested';
        await report.save({ session });
      }

      return review;
    });
  },
};
