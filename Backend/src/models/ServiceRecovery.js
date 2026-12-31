import crypto from 'node:crypto';
import mongoose from 'mongoose';

function generateRecoveryNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `REC-${datePart}-${rand}`;
}

export const RECOVERY_STATUS_VALUES = [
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

const statusHistorySchema = new mongoose.Schema(
  {
    previousStatus: { type: String, default: '' },
    newStatus: { type: String, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedAt: { type: Date, default: Date.now },
    reason: { type: String, trim: true, default: '', maxlength: 1000 },
  },
  { _id: false }
);

const appointmentHistorySchema = new mongoose.Schema(
  {
    previousScheduledAt: { type: Date, default: null },
    newScheduledAt: { type: Date, required: true },
    previousTimeSlot: { type: String, default: '' },
    newTimeSlot: { type: String, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedAt: { type: Date, default: Date.now },
    reason: { type: String, trim: true, default: '', maxlength: 1000 },
  },
  { _id: false }
);

const serviceRecoverySchema = new mongoose.Schema(
  {
    recoveryNumber: {
      type: String,
      unique: true,
      default: generateRecoveryNumber,
      immutable: true,
      trim: true,
    },
    serviceRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      required: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
    },
    originalTechnicianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    currentTechnicianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reportedByRole: {
      type: String,
      enum: ['customer', 'technician', 'admin'],
      required: true,
    },
    recoveryType: {
      type: String,
      enum: ['customer_report', 'technician_unavailable'],
      required: true,
    },
    recoveryReason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    preferredDate: { type: Date, default: null },
    preferredTimeSlot: { type: String, trim: true, default: '', maxlength: 60 },
    requestAnotherTechnician: { type: Boolean, default: false },
    customerInformed: { type: Boolean, default: false },
    alternativeAvailability: { type: String, trim: true, default: '', maxlength: 300 },
    recoveryStatus: {
      type: String,
      enum: RECOVERY_STATUS_VALUES,
      default: 'reported',
      required: true,
    },
    statusHistory: { type: [statusHistorySchema], default: [] },
    appointmentHistory: { type: [appointmentHistorySchema], default: [] },
    adminNotes: { type: String, trim: true, default: '', maxlength: 2000 },
    resolution: { type: String, trim: true, default: '', maxlength: 1000 },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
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

serviceRecoverySchema.index({ serviceRequestId: 1, recoveryStatus: 1 });
serviceRecoverySchema.index({ customerId: 1, createdAt: -1 });
serviceRecoverySchema.index({ recoveryStatus: 1, createdAt: -1 });

export const ServiceRecovery =
  mongoose.models.ServiceRecovery || mongoose.model('ServiceRecovery', serviceRecoverySchema);
