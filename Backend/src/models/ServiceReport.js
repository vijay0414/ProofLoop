import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  REPORT_FINAL_STATUS_VALUES,
  REPORT_PAYMENT_STATUS_VALUES,
  REPORT_STATUS,
  REPORT_STATUS_VALUES,
} from '../constants/statuses.js';

function generateReportNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RPT-${datePart}-${randomPart}`;
}

const versionEntrySchema = new mongoose.Schema(
  {
    version: { type: Number, required: true, min: 1 },
    reportStatus: { type: String, enum: REPORT_STATUS_VALUES, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    changedAt: { type: Date, default: Date.now },
    summary: { type: String, trim: true, default: '', maxlength: 500 },
  },
  { _id: false }
);

const partUsedSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    partNumber: { type: String, trim: true, default: '', maxlength: 80 },
    quantity: { type: Number, required: true, min: [1, 'quantity must be >= 1'], default: 1 },
    unitCost: { type: Number, required: true, min: [0, 'unitCost must be >= 0'], default: 0 },
    totalCost: { type: Number, min: [0, 'totalCost must be >= 0'], default: 0 },
  },
  { _id: false }
);

const customerAcknowledgementSchema = new mongoose.Schema(
  {
    acknowledged: { type: Boolean, default: false },
    acknowledgedBy: { type: String, trim: true, default: '' },
    acknowledgedAt: { type: Date, default: null },
    signatureUrl: { type: String, trim: true, default: null },
    comments: { type: String, trim: true, default: '', maxlength: 500 },
  },
  { _id: false }
);

const serviceReportSchema = new mongoose.Schema(
  {
    reportNumber: {
      type: String,
      unique: true,
      default: generateReportNumber,
      immutable: true,
      trim: true,
    },
    version: {
      type: Number,
      default: 1,
      min: [1, 'version must be >= 1'],
      required: true,
    },
    versionHistory: {
      type: [versionEntrySchema],
      default: [],
    },
    pdfMetadata: {
      generatedAt: { type: Date, default: null },
      sizeBytes: { type: Number, default: 0 },
      includedEvidenceImages: { type: Boolean, default: false },
    },
    serviceRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      required: [true, 'serviceRequestId is required'],
      unique: true,
    },
    diagnosis: {
      type: String,
      required: [true, 'diagnosis is required'],
      trim: true,
      maxlength: [3000, 'diagnosis cannot exceed 3000 characters'],
    },
    inspectionDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    repairActivities: {
      type: [String],
      default: [],
    },
    partsUsed: {
      type: [partUsedSchema],
      default: [],
    },
    measurements: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    testResults: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    recommendations: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'recommendations cannot exceed 2000 characters'],
    },
    serviceCharge: {
      type: Number,
      min: [0, 'serviceCharge must be >= 0'],
      default: 0,
    },
    partsCost: {
      type: Number,
      min: [0, 'partsCost must be >= 0'],
      default: 0,
    },
    additionalCharges: {
      type: Number,
      min: [0, 'additionalCharges must be >= 0'],
      default: 0,
    },
    totalCost: {
      type: Number,
      min: [0, 'totalCost must be >= 0'],
      default: 0,
    },
    paymentStatus: {
      type: String,
      enum: REPORT_PAYMENT_STATUS_VALUES,
      default: 'unpaid',
      required: true,
    },
    finalStatus: {
      type: String,
      enum: REPORT_FINAL_STATUS_VALUES,
      default: 'pending',
      required: true,
    },
    technicianRemarks: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'technicianRemarks cannot exceed 2000 characters'],
    },
    customerAcknowledgement: {
      type: customerAcknowledgementSchema,
      default: () => ({}),
    },
    reportStatus: {
      type: String,
      enum: REPORT_STATUS_VALUES,
      default: REPORT_STATUS.DRAFT,
      required: true,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

serviceReportSchema.pre('validate', function computeTotals(next) {
  if (Array.isArray(this.partsUsed) && this.partsUsed.length > 0) {
    let computedPartsTotal = 0;
    for (const part of this.partsUsed) {
      part.totalCost = Number((Number(part.quantity || 0) * Number(part.unitCost || 0)).toFixed(2));
      computedPartsTotal += part.totalCost;
    }
    this.partsCost = Number(computedPartsTotal.toFixed(2));
  }

  const total =
    Number(this.serviceCharge || 0) +
    Number(this.partsCost || 0) +
    Number(this.additionalCharges || 0);
  this.totalCost = Number(total.toFixed(2));
  next();
});

serviceReportSchema.index({ reportStatus: 1, generatedAt: -1 });
serviceReportSchema.index({ paymentStatus: 1 });

export const ServiceReport =
  mongoose.models.ServiceReport || mongoose.model('ServiceReport', serviceReportSchema);
