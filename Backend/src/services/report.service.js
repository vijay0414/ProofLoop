import { Customer, Evidence, ServiceReport, ServiceRequest, ServiceTemplate } from '../models/index.js';
import { REPORT_TRANSITIONS, isValidTransition } from '../constants/statuses.js';
import { ApiError } from '../utils/ApiError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { withTransaction } from '../utils/transaction.js';

/**
 * Pure helper used by both reportService and unit tests.
 * Validates that every mandatory checklist item requiring evidence has at least one
 * linked Evidence record OR a documented exception reason.
 */
export function findMissingMandatoryEvidence(checklistItems = [], evidenceList = [], exceptions = []) {
  const linkedItemIds = new Set(evidenceList.map((ev) => ev.checklistItemId).filter(Boolean));
  const exceptedItemIds = new Set(
    exceptions
      .filter((ex) => ex?.checklistItemId && String(ex?.reason || '').trim().length >= 5)
      .map((ex) => ex.checklistItemId)
  );

  return checklistItems
    .filter(
      (item) =>
        item.required &&
        Array.isArray(item.evidenceTypes) &&
        item.evidenceTypes.length > 0 &&
        !linkedItemIds.has(item.itemId) &&
        !exceptedItemIds.has(item.itemId)
    )
    .map((item) => ({
      itemId: item.itemId,
      title: item.title,
      requiredEvidenceTypes: item.evidenceTypes,
    }));
}

function sanitizeReportForCustomer(reportDoc) {
  const obj = typeof reportDoc.toJSON === 'function' ? reportDoc.toJSON() : { ...reportDoc };
  // Never expose internal technician notes, raw inspection details, or internal version audit to customers
  delete obj.technicianRemarks;
  delete obj.inspectionDetails;
  delete obj.versionHistory;
  return obj;
}

export const reportService = {
  async list(query, actor) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};

    if (query.reportStatus) filter.reportStatus = query.reportStatus;
    if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
    if (query.serviceRequestId) filter.serviceRequestId = query.serviceRequestId;

    // RBAC ownership & visibility scoping
    if (actor?.role === 'technician') {
      const assignedIds = await ServiceRequest.distinct('_id', { technicianId: actor._id });
      filter.serviceRequestId = query.serviceRequestId
        ? assignedIds.some((id) => String(id) === String(query.serviceRequestId))
          ? query.serviceRequestId
          : { $in: [] }
        : { $in: assignedIds };
    } else if (actor?.role === 'customer') {
      const customer = await Customer.findOne({ userId: actor._id }).select('_id');
      const ownRequestIds = customer
        ? await ServiceRequest.distinct('_id', { customerId: customer._id })
        : [];
      filter.serviceRequestId = query.serviceRequestId
        ? ownRequestIds.some((id) => String(id) === String(query.serviceRequestId))
          ? query.serviceRequestId
          : { $in: [] }
        : { $in: ownRequestIds };
      // Customers can ONLY access approved reports
      filter.reportStatus = 'approved';
    }

    const [items, total] = await Promise.all([
      ServiceReport.find(filter)
        .populate('serviceRequestId', 'requestNumber serviceTitle status customerId technicianId')
        .sort({ generatedAt: -1 })
        .skip(skip)
        .limit(limit),
      ServiceReport.countDocuments(filter),
    ]);

    const safeItems =
      actor?.role === 'customer' ? items.map(sanitizeReportForCustomer) : items;

    return { items: safeItems, meta: buildPaginationMeta({ page, limit, total }) };
  },

  async getById(id, actor) {
    const report = await ServiceReport.findById(id).populate('serviceRequestId');
    if (!report) {
      throw new ApiError(404, 'Service report not found', 'REPORT_NOT_FOUND');
    }

    const reqDoc = report.serviceRequestId;
    if (actor?.role === 'technician') {
      if (!reqDoc || String(reqDoc.technicianId) !== String(actor._id)) {
        throw new ApiError(403, 'You can only view reports for your assigned jobs', 'FORBIDDEN');
      }
    } else if (actor?.role === 'customer') {
      const customer = await Customer.findOne({ userId: actor._id }).select('_id');
      if (!customer || !reqDoc || String(reqDoc.customerId) !== String(customer._id)) {
        throw new ApiError(403, 'You do not have permission to view this report', 'FORBIDDEN');
      }
      if (report.reportStatus !== 'approved') {
        throw new ApiError(403, 'Unapproved reports are not visible to customers', 'REPORT_NOT_APPROVED');
      }
      return sanitizeReportForCustomer(report);
    }

    return report;
  },

  async create(payload, actor) {
    return withTransaction(async (session) => {
      const request = await ServiceRequest.findById(payload.serviceRequestId).session(session);
      if (!request) {
        throw new ApiError(404, 'Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
      }

      if (actor.role === 'technician' && String(request.technicianId) !== String(actor._id)) {
        throw new ApiError(403, 'You are not assigned to this service request', 'FORBIDDEN');
      }

      const existing = await ServiceReport.findOne({ serviceRequestId: payload.serviceRequestId }).session(session);
      if (existing) {
        throw new ApiError(409, 'A service report already exists for this request', 'DUPLICATE_REPORT');
      }

      const { submitImmediately, evidenceExceptions = [], ...reportFields } = payload;

      if (submitImmediately && request.templateId) {
        const [template, evidenceList] = await Promise.all([
          ServiceTemplate.findById(request.templateId).session(session),
          Evidence.find({ serviceRequestId: request._id }).select('checklistItemId').session(session),
        ]);

        if (template) {
          const missing = findMissingMandatoryEvidence(
            template.checklistItems,
            evidenceList,
            evidenceExceptions
          );
          if (missing.length > 0) {
            throw new ApiError(
              400,
              `Mandatory evidence is missing for ${missing.length} checklist item(s). Upload evidence or provide an exception reason.`,
              'MANDATORY_EVIDENCE_MISSING',
              missing
            );
          }
        }
      }

      const reportStatus = submitImmediately ? 'submitted' : 'draft';

      const [report] = await ServiceReport.create(
        [
          {
            ...reportFields,
            version: 1,
            versionHistory: [
              {
                version: 1,
                reportStatus,
                changedBy: actor._id,
                changedAt: new Date(),
                summary: submitImmediately ? 'Initial report submitted' : 'Initial draft created',
              },
            ],
            inspectionDetails: {
              ...(reportFields.inspectionDetails || {}),
              ...(evidenceExceptions.length > 0 ? { evidenceExceptions } : {}),
            },
            reportStatus,
            generatedAt: new Date(),
            createdBy: actor._id,
          },
        ],
        { session }
      );

      if (submitImmediately && ['in_progress', 'assigned'].includes(request.status)) {
        request.status = 'awaiting_review';
        await request.save({ session });
      }

      return report;
    });
  },

  async update(id, payload, actor = null) {
    const report = await ServiceReport.findById(id);
    if (!report) {
      throw new ApiError(404, 'Service report not found', 'REPORT_NOT_FOUND');
    }

    if (payload.reportStatus && !isValidTransition(REPORT_TRANSITIONS, report.reportStatus, payload.reportStatus)) {
      throw new ApiError(
        409,
        `Invalid report status transition from '${report.reportStatus}' to '${payload.reportStatus}'`,
        'INVALID_STATUS_TRANSITION'
      );
    }

    // Technicians cannot approve, reject, or review their own submitted reports
    if (actor?.role === 'technician') {
      const request = await ServiceRequest.findById(report.serviceRequestId).select('technicianId');
      if (!request || String(request.technicianId) !== String(actor._id)) {
        throw new ApiError(403, 'You can only update reports for your assigned jobs', 'FORBIDDEN');
      }
      if (payload.reportStatus && !['draft', 'submitted'].includes(payload.reportStatus)) {
        throw new ApiError(
          403,
          'Technicians cannot approve or mark reports as reviewed',
          'SELF_APPROVAL_FORBIDDEN'
        );
      }
      delete payload.paymentStatus;
    }

    Object.assign(report, payload);
    report.version = (report.version || 1) + 1;
    report.versionHistory.push({
      version: report.version,
      reportStatus: report.reportStatus,
      changedBy: actor?._id || null,
      changedAt: new Date(),
      summary: `Updated fields: ${Object.keys(payload).join(', ')}`,
    });
    await report.save();
    return report;
  },
};
