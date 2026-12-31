import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  PRIORITY_VALUES,
  SERVICE_REQUEST_STATUS,
  SERVICE_REQUEST_STATUS_VALUES,
  WARRANTY_STATUS_VALUES,
} from '../constants/statuses.js';

function generateRequestNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PL-${datePart}-${randomPart}`;
}

const equipmentSchema = new mongoose.Schema(
  {
    equipmentType: {
      type: String,
      required: [true, 'equipmentType is required'],
      trim: true,
      maxlength: [100, 'equipmentType cannot exceed 100 characters'],
    },
    brand: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'brand cannot exceed 100 characters'],
    },
    model: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'model cannot exceed 100 characters'],
    },
    serialNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: [120, 'serialNumber cannot exceed 120 characters'],
    },
    warrantyStatus: {
      type: String,
      enum: WARRANTY_STATUS_VALUES,
      default: 'unknown',
    },
    purchaseDate: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const serviceRequestSchema = new mongoose.Schema(
  {
    requestNumber: {
      type: String,
      unique: true,
      default: generateRequestNumber,
      trim: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'customerId is required'],
    },
    technicianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCategory',
      required: [true, 'categoryId is required'],
    },
    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceTemplate',
      default: null,
    },
    /**
     * Immutable snapshot of the template version assigned when this request was created.
     * Ensures historical tasks always retain their original checklist & version even when
     * newer template versions are published later.
     */
    templateSnapshot: {
      type: new mongoose.Schema(
        {
          templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceTemplate', default: null },
          name: { type: String, trim: true, default: '' },
          description: { type: String, trim: true, default: '' },
          version: { type: Number, default: 1 },
          checklistItems: { type: [mongoose.Schema.Types.Mixed], default: [] },
          evidenceRules: { type: mongoose.Schema.Types.Mixed, default: {} },
          capturedAt: { type: Date, default: Date.now },
        },
        { _id: false }
      ),
      default: null,
      immutable: true,
    },
    /**
     * Actual checklist responses persisted per job in MongoDB.
     */
    checklistResponses: {
      type: [
        new mongoose.Schema(
          {
            itemId: { type: String, required: true, trim: true },
            value: { type: mongoose.Schema.Types.Mixed, default: null },
            notes: { type: String, trim: true, default: '', maxlength: 1000 },
            updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            updatedAt: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    serviceTitle: {
      type: String,
      required: [true, 'serviceTitle is required'],
      trim: true,
      minlength: [3, 'serviceTitle must be at least 3 characters'],
      maxlength: [180, 'serviceTitle cannot exceed 180 characters'],
    },
    complaint: {
      type: String,
      required: [true, 'complaint description is required'],
      trim: true,
      maxlength: [2000, 'complaint cannot exceed 2000 characters'],
    },
    issueType: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'issueType cannot exceed 100 characters'],
    },
    priority: {
      type: String,
      enum: PRIORITY_VALUES,
      default: 'medium',
      required: true,
    },
    equipment: {
      type: equipmentSchema,
      required: [true, 'equipment details are required'],
    },
    serviceAddress: {
      type: new mongoose.Schema(
        {
          address: { type: String, trim: true, default: '', maxlength: 300 },
          city: { type: String, trim: true, default: '', maxlength: 100 },
          state: { type: String, trim: true, default: '', maxlength: 100 },
          postalCode: { type: String, trim: true, default: '', maxlength: 20 },
          contactPhone: { type: String, trim: true, default: '', maxlength: 30 },
        },
        { _id: false }
      ),
      default: undefined,
    },
    preferredTimeSlot: {
      type: String,
      trim: true,
      default: '',
      maxlength: [60, 'preferredTimeSlot cannot exceed 60 characters'],
    },
    scheduledAt: {
      type: Date,
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    assignmentHistory: {
      type: [
        new mongoose.Schema(
          {
            previousTechnicianId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            newTechnicianId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            assignedAt: { type: Date, default: Date.now },
            reason: { type: String, trim: true, default: '', maxlength: 1000 },
            previousStatus: { type: String, default: '' },
            currentStatus: { type: String, default: '' },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    reopenHistory: {
      type: [
        new mongoose.Schema(
          {
            reopenedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            reopenedAt: { type: Date, default: Date.now },
            reason: { type: String, trim: true, required: true, maxlength: 1000 },
            previousCompletedAt: { type: Date, default: null },
            previousTechnicianId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    status: {
      type: String,
      enum: SERVICE_REQUEST_STATUS_VALUES,
      default: SERVICE_REQUEST_STATUS.PENDING,
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'createdBy is required'],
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

serviceRequestSchema.index({ status: 1, priority: 1 });
serviceRequestSchema.index({ customerId: 1, createdAt: -1 });
serviceRequestSchema.index({ technicianId: 1, scheduledAt: 1 });
serviceRequestSchema.index({ categoryId: 1 });
serviceRequestSchema.index({ serviceTitle: 'text', complaint: 'text', requestNumber: 'text' });

export const ServiceRequest =
  mongoose.models.ServiceRequest || mongoose.model('ServiceRequest', serviceRequestSchema);
