import PDFDocument from 'pdfkit';
import {
  Conflict,
  Customer,
  Evidence,
  Observation,
  Payment,
  Review,
  ServiceReport,
  ServiceRequest,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';

const COLORS = {
  primary: '#166534',
  accent: '#22C55E',
  text: '#1E293B',
  secondary: '#64748B',
  border: '#E2E8E5',
  surface: '#F8FAF9',
  warningBg: '#FEF3C7',
  warningText: '#92400E',
  dangerText: '#991B1B',
};

function fmtDate(value) {
  if (!value) return 'Not recorded';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function fmtCurrency(amount, currency = 'INR') {
  const num = Number(amount ?? 0);
  return `${currency} ${num.toFixed(2)}`;
}

function ensureSpace(doc, needed = 70) {
  if (doc.y + needed > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
  }
}

function drawSectionHeader(doc, number, title) {
  ensureSpace(doc, 40);
  doc.moveDown(0.7);
  const y = doc.y;
  doc
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor(COLORS.primary)
    .text(`${number}. ${title.toUpperCase()}`, doc.page.margins.left, y);
  doc
    .moveTo(doc.page.margins.left, doc.y + 2)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y + 2)
    .lineWidth(0.75)
    .strokeColor(COLORS.border)
    .stroke();
  doc.moveDown(0.45);
  doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.text);
}

function drawKeyValue(doc, label, value) {
  ensureSpace(doc, 18);
  const textValue =
    value === null || value === undefined || String(value).trim() === ''
      ? 'Not recorded'
      : String(value);
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.secondary)
    .text(`${label}: `, { continued: true })
    .font('Helvetica')
    .fillColor(COLORS.text)
    .text(textValue);
}

function renderObjectEntries(doc, obj) {
  if (!obj || typeof obj !== 'object' || Object.keys(obj).length === 0) {
    doc.font('Helvetica-Oblique').fontSize(9).fillColor(COLORS.secondary).text('None recorded.');
    return;
  }
  for (const [key, val] of Object.entries(obj)) {
    const formatted = typeof val === 'object' ? JSON.stringify(val) : String(val);
    drawKeyValue(doc, key, formatted);
  }
}

async function tryFetchImageBuffer(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') || '';
    if (!type.startsWith('image/jpeg') && !type.startsWith('image/png')) {
      return null;
    }
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Pure Universal PDF generator producing a Buffer containing all 21 required sections.
 * Accepts real MongoDB document bundles (report, request, evidenceList, observations, conflicts, payments, reviews).
 */
export async function renderServiceReportPdf(
  {
    report,
    request,
    evidenceList = [],
    observations = [],
    conflicts = [],
    payments = [],
    reviews = [],
  },
  { includeImages = false } = {}
) {
  const customer = request?.customerId || {};
  const technician = request?.technicianId || {};
  const category = request?.categoryId || {};
  const equipment = request?.equipment || {};
  const currency = payments[0]?.currency || 'INR';

  const doc = new PDFDocument({
    size: 'A4',
    margin: 44,
    bufferPages: true,
    info: {
      Title: `ProofLoop Service Report ${report.reportNumber || report._id}`,
      Author: 'ProofLoop – Evidence-First Field Task Copilot',
      Subject: `${category.name || 'Field Service'} Report`,
    },
  });

  const chunks = [];
  const bufferPromise = new Promise((resolve, reject) => {
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  // ===== Header Banner =====
  doc.rect(0, 0, doc.page.width, 76).fill(COLORS.primary);
  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .fillColor('#FFFFFF')
    .text('ProofLoop', 44, 22);
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor('#DCFCE7')
    .text('Evidence-First Field Service Report', 44, 46);

  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#FFFFFF')
    .text(String(category.name || 'SERVICE REPORT').toUpperCase(), doc.page.width - 260, 26, {
      width: 216,
      align: 'right',
    });
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#DCFCE7')
    .text(
      `Status: ${String(report.reportStatus || 'draft').toUpperCase()}  |  v${report.version || 1}`,
      doc.page.width - 260,
      44,
      { width: 216, align: 'right' }
    );

  doc.y = 92;

  // 1. Report ID
  drawSectionHeader(doc, 1, 'Report ID');
  drawKeyValue(doc, 'Report Number', report.reportNumber || String(report._id || 'N/A'));
  drawKeyValue(doc, 'Report Record ID', String(report._id || 'N/A'));
  drawKeyValue(doc, 'Version', `v${report.version || 1}`);
  drawKeyValue(doc, 'Generated At', fmtDate(report.generatedAt || new Date()));

  // 2. Service Request ID
  drawSectionHeader(doc, 2, 'Service Request ID');
  drawKeyValue(doc, 'Request Number', request?.requestNumber || 'Not recorded');
  drawKeyValue(doc, 'Request Record ID', String(request?._id || report.serviceRequestId || 'N/A'));
  drawKeyValue(doc, 'Service Title', request?.serviceTitle);
  drawKeyValue(doc, 'Priority', request?.priority);

  // 3. Customer Information
  drawSectionHeader(doc, 3, 'Customer Information');
  drawKeyValue(doc, 'Name', customer.name);
  drawKeyValue(doc, 'Phone', customer.phone);
  drawKeyValue(doc, 'Email', customer.email);
  drawKeyValue(
    doc,
    'Address',
    [customer.address, customer.city, customer.state, customer.postalCode].filter(Boolean).join(', ')
  );

  // 4. Technician Information
  drawSectionHeader(doc, 4, 'Technician Information');
  drawKeyValue(doc, 'Name', technician.name);
  drawKeyValue(doc, 'Email', technician.email);
  drawKeyValue(doc, 'Phone', technician.phone);

  // 5. Visit Details
  drawSectionHeader(doc, 5, 'Visit Details');
  drawKeyValue(doc, 'Service Category', category.name);
  drawKeyValue(doc, 'Scheduled At', fmtDate(request?.scheduledAt));
  drawKeyValue(doc, 'Started At', fmtDate(request?.startedAt));
  drawKeyValue(doc, 'Completed At', fmtDate(request?.completedAt));
  drawKeyValue(doc, 'Request Status', request?.status);

  // 6. Equipment Details
  drawSectionHeader(doc, 6, 'Equipment Details');
  drawKeyValue(doc, 'Equipment Type', equipment.equipmentType);
  drawKeyValue(doc, 'Brand', equipment.brand);
  drawKeyValue(doc, 'Model', equipment.model);
  drawKeyValue(doc, 'Serial Number', equipment.serialNumber);
  drawKeyValue(doc, 'Warranty Status', equipment.warrantyStatus);
  drawKeyValue(doc, 'Purchase Date', fmtDate(equipment.purchaseDate));

  // 7. Customer Complaint
  drawSectionHeader(doc, 7, 'Customer Complaint');
  doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.text).text(request?.complaint || 'Not recorded.');

  // 8. Initial Inspection (prefers real checklistResponses merged with templateSnapshot)
  drawSectionHeader(doc, 8, 'Initial Inspection & Checklist Responses');
  const snapshotItems = request?.templateSnapshot?.checklistItems || [];
  const responseList = Array.isArray(request?.checklistResponses) ? request.checklistResponses : [];
  if (responseList.length > 0) {
    const titleMap = new Map(snapshotItems.map((i) => [i.itemId, i.title]));
    for (const resp of responseList) {
      const label = titleMap.get(resp.itemId) || resp.itemId;
      const val =
        resp.value !== null && resp.value !== undefined && String(resp.value) !== ''
          ? String(resp.value)
          : 'No value entered';
      drawKeyValue(doc, label, `${val}${resp.notes ? ` (${resp.notes})` : ''}`);
    }
  } else {
    renderObjectEntries(doc, report.inspectionDetails);
  }

  // 9. Diagnosis
  drawSectionHeader(doc, 9, 'Diagnosis');
  doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.text).text(report.diagnosis || 'Not recorded.');

  // 10. Supporting Evidence (with clear AI vs Verified distinction)
  drawSectionHeader(doc, 10, 'Supporting Evidence & AI Observations');
  if (evidenceList.length === 0) {
    doc.font('Helvetica-Oblique').fontSize(9).fillColor(COLORS.secondary).text('No evidence records linked.');
  } else {
    for (const ev of evidenceList) {
      ensureSpace(doc, includeImages && ev.fileType === 'image' ? 140 : 48);
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor(COLORS.text)
        .text(
          `[${ev.evidenceId || ev._id}] ${ev.fileType?.toUpperCase()} — ${ev.originalFileName || 'file'}`
        );
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(COLORS.secondary)
        .text(
          `Checklist Item: ${ev.checklistItemId || 'General'} | Captured: ${fmtDate(ev.capturedAt)} | Processing: ${ev.processingStatus} | Verification: ${ev.verificationStatus || 'pending'}`
        );
      if (ev.description) {
        doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text(`Description: ${ev.description}`);
      }

      if (includeImages && ev.fileType === 'image' && ev.fileUrl) {
        const imgBuf = await tryFetchImageBuffer(ev.fileUrl);
        if (imgBuf) {
          try {
            doc.image(imgBuf, { fit: [200, 110] });
            doc.moveDown(0.3);
          } catch {
            // Skip invalid/unsupported image binaries safely
          }
        }
      }
      doc.moveDown(0.35);
    }
  }

  // Separate AI-Assisted Observations notice
  if (observations.length > 0) {
    ensureSpace(doc, 50);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(COLORS.warningText)
      .text('AI-ASSISTED OBSERVATIONS (Distinct from human-verified original evidence):');
    for (const obs of observations) {
      ensureSpace(doc, 26);
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(COLORS.text)
        .text(
          `• [${obs.sourceType} | Model: ${obs.modelVersion || 'unknown'} | Confidence: ${Number(obs.confidence ?? 0).toFixed(2)} | Status: ${obs.verificationStatus}] ${obs.extractedText || JSON.stringify(obs.structuredData)}`
        );
    }
  }

  // 11. Repair Activities
  drawSectionHeader(doc, 11, 'Repair Activities');
  if (Array.isArray(report.repairActivities) && report.repairActivities.length > 0) {
    for (const activity of report.repairActivities) {
      ensureSpace(doc, 16);
      doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.text).text(`• ${activity}`);
    }
  } else {
    doc.font('Helvetica-Oblique').fontSize(9).fillColor(COLORS.secondary).text('No repair activities recorded.');
  }

  // 12. Spare Parts Used
  drawSectionHeader(doc, 12, 'Spare Parts Used');
  if (Array.isArray(report.partsUsed) && report.partsUsed.length > 0) {
    for (const part of report.partsUsed) {
      ensureSpace(doc, 18);
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor(COLORS.text)
        .text(
          `• ${part.name}${part.partNumber ? ` (${part.partNumber})` : ''} — Qty: ${part.quantity} × ${fmtCurrency(part.unitCost, currency)} = ${fmtCurrency(part.totalCost, currency)}`
        );
    }
  } else {
    doc.font('Helvetica-Oblique').fontSize(9).fillColor(COLORS.secondary).text('No spare parts used.');
  }

  // 13. Measurements
  drawSectionHeader(doc, 13, 'Measurements');
  renderObjectEntries(doc, report.measurements);

  // 14. Post-Repair Testing
  drawSectionHeader(doc, 14, 'Post-Repair Testing');
  renderObjectEntries(doc, report.testResults);

  // 15. Unresolved Conflicts
  drawSectionHeader(doc, 15, 'Unresolved Conflicts');
  const openConflicts = conflicts.filter((c) => ['open', 'in_review'].includes(c.resolutionStatus));
  if (openConflicts.length === 0) {
    doc.font('Helvetica').fontSize(9).fillColor(COLORS.primary).text('No unresolved conflicts.');
  } else {
    for (const conflict of openConflicts) {
      ensureSpace(doc, 28);
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor(COLORS.dangerText)
        .text(`[${conflict.conflictType} · ${conflict.resolutionStatus}] ${conflict.description}`);
      if (conflict.resolutionNote) {
        doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text).text(`Note: ${conflict.resolutionNote}`);
      }
    }
  }

  // 16. Service Charges
  drawSectionHeader(doc, 16, 'Service Charges');
  drawKeyValue(doc, 'Service Charge', fmtCurrency(report.serviceCharge, currency));
  drawKeyValue(doc, 'Parts Cost', fmtCurrency(report.partsCost, currency));
  drawKeyValue(doc, 'Additional Charges', fmtCurrency(report.additionalCharges, currency));
  drawKeyValue(doc, 'Total Cost', fmtCurrency(report.totalCost, currency));

  // 17. Payment Status
  drawSectionHeader(doc, 17, 'Payment Status');
  drawKeyValue(doc, 'Report Payment Status', String(report.paymentStatus || 'unpaid').toUpperCase());
  if (payments.length > 0) {
    for (const pay of payments) {
      ensureSpace(doc, 18);
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(COLORS.secondary)
        .text(
          `• ${fmtCurrency(pay.amount, pay.currency)} via ${pay.paymentMethod} — ${pay.paymentStatus}${pay.transactionReference ? ` (Ref: ${pay.transactionReference})` : ''}`
        );
    }
  }

  // 18. Technician Remarks
  drawSectionHeader(doc, 18, 'Technician Remarks');
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor(COLORS.text)
    .text(report.technicianRemarks || 'No remarks recorded.');

  // 19. Customer Acknowledgement
  drawSectionHeader(doc, 19, 'Customer Acknowledgement');
  const ack = report.customerAcknowledgement || {};
  drawKeyValue(doc, 'Acknowledged', ack.acknowledged ? 'Yes' : 'Pending');
  drawKeyValue(doc, 'Acknowledged By', ack.acknowledgedBy);
  drawKeyValue(doc, 'Acknowledged At', fmtDate(ack.acknowledgedAt));
  if (ack.comments) drawKeyValue(doc, 'Comments', ack.comments);

  // 20. Manager Review
  drawSectionHeader(doc, 20, 'Manager Review');
  if (reviews.length === 0) {
    doc.font('Helvetica-Oblique').fontSize(9).fillColor(COLORS.secondary).text('Awaiting manager review.');
  } else {
    for (const rev of reviews) {
      ensureSpace(doc, 24);
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor(COLORS.text)
        .text(
          `${rev.decision?.toUpperCase()} — ${rev.reviewerId?.name || 'Reviewer'} (${fmtDate(rev.reviewedAt)})`
        );
      if (rev.comments) {
        doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.secondary).text(rev.comments);
      }
    }
  }

  // 21. Final Status
  drawSectionHeader(doc, 21, 'Final Status');
  drawKeyValue(doc, 'Final Technical Status', String(report.finalStatus || 'pending').toUpperCase());
  drawKeyValue(doc, 'Report Workflow Status', String(report.reportStatus || 'draft').toUpperCase());
  if (report.recommendations) {
    drawKeyValue(doc, 'Recommendations', report.recommendations);
  }

  // Footer page numbering
  const pageCount = doc.bufferedPageRange().count;
  for (let i = 0; i < pageCount; i += 1) {
    doc.switchToPage(i);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(COLORS.secondary)
      .text(
        `ProofLoop Report ${report.reportNumber || ''}  ·  Page ${i + 1} of ${pageCount}  ·  AI observations require human verification`,
        44,
        doc.page.height - 30,
        { align: 'center', width: doc.page.width - 88 }
      );
  }

  doc.end();
  return bufferPromise;
}

/**
 * Fetches actual records from MongoDB, enforces RBAC, generates PDF, and stores PDF metadata.
 */
export async function generateReportPdfById(reportId, actor, { includeImages = false } = {}) {
  const report = await ServiceReport.findById(reportId);
  if (!report) {
    throw new ApiError(404, 'Service report not found', 'REPORT_NOT_FOUND');
  }

  const request = await ServiceRequest.findById(report.serviceRequestId)
    .populate('customerId')
    .populate('technicianId', 'name email phone role')
    .populate('categoryId', 'name icon');

  if (!request) {
    throw new ApiError(404, 'Linked service request not found', 'SERVICE_REQUEST_NOT_FOUND');
  }

  // RBAC guard
  if (
    actor.role === 'technician' &&
    String(request.technicianId?._id || request.technicianId) !== String(actor._id)
  ) {
    throw new ApiError(403, 'You do not have permission to download this report', 'FORBIDDEN');
  }

  if (actor.role === 'customer') {
    const customer = await Customer.findOne({ userId: actor._id }).select('_id');
    if (
      !customer ||
      String(request.customerId?._id || request.customerId) !== String(customer._id)
    ) {
      throw new ApiError(403, 'You do not have permission to download this report', 'FORBIDDEN');
    }
    if (report.reportStatus !== 'approved') {
      throw new ApiError(403, 'Unapproved reports cannot be downloaded by customers', 'REPORT_NOT_APPROVED');
    }
  }

  const [evidenceList, observations, conflicts, payments, reviews] = await Promise.all([
    Evidence.find({ serviceRequestId: request._id }).sort({ uploadedAt: 1 }),
    Observation.find({ serviceRequestId: request._id }).sort({ createdAt: 1 }),
    Conflict.find({ serviceRequestId: request._id }).sort({ createdAt: 1 }),
    Payment.find({ serviceRequestId: request._id }).sort({ createdAt: 1 }),
    Review.find({ reportId: report._id }).populate('reviewerId', 'name email role').sort({ reviewedAt: -1 }),
  ]);

  const pdfBuffer = await renderServiceReportPdf(
    { report, request, evidenceList, observations, conflicts, payments, reviews },
    { includeImages }
  );

  // Store PDF metadata on the report
  report.pdfMetadata = {
    generatedAt: new Date(),
    sizeBytes: pdfBuffer.length,
    includedEvidenceImages: Boolean(includeImages),
  };
  await report.save();

  return {
    fileName: `ProofLoop-${report.reportNumber || report._id}.pdf`,
    buffer: pdfBuffer,
  };
}
