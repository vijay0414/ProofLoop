import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  EVIDENCE_PROCESSING_STATUS,
  EVIDENCE_TYPES,
  EVIDENCE_VERIFICATION_METHOD,
  EVIDENCE_VERIFICATION_STATUS,
} from '../constants/statuses.js';

function generateEvidenceId() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `EV-${datePart}-${randomPart}`;
}

const evidenceSchema = new mongoose.Schema(
  {
    evidenceId: {
      type: String,
      unique: true,
      default: generateEvidenceId,
      immutable: true,
      trim: true,
    },
    serviceRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      required: [true, 'serviceRequestId is required'],
      immutable: true,
    },
    checklistItemId: {
      type: String,
      trim: true,
      default: null,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'uploadedBy is required'],
      immutable: true,
    },
    fileUrl: {
      type: String,
      required: [true, 'fileUrl is required'],
      immutable: true,
      trim: true,
    },
    cloudinaryPublicId: {
      type: String,
      trim: true,
      immutable: true,
      default: null,
    },
    fileType: {
      type: String,
      enum: EVIDENCE_TYPES,
      required: [true, 'fileType is required'],
      immutable: true,
    },
    mimeType: {
      type: String,
      trim: true,
      default: null,
    },
    fileSizeBytes: {
      type: Number,
      min: [0, 'fileSizeBytes must be >= 0'],
      default: 0,
    },
    originalFileName: {
      type: String,
      required: [true, 'originalFileName is required'],
      immutable: true,
      trim: true,
      maxlength: [255, 'originalFileName cannot exceed 255 characters'],
    },
    capturedAt: {
      type: Date,
      default: Date.now,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'description cannot exceed 1000 characters'],
    },
    processingStatus: {
      type: String,
      enum: EVIDENCE_PROCESSING_STATUS,
      default: 'pending',
      required: true,
    },
    verificationStatus: {
      type: String,
      enum: EVIDENCE_VERIFICATION_STATUS,
      default: 'pending',
      required: true,
    },
    verificationMethod: {
      type: String,
      enum: [...EVIDENCE_VERIFICATION_METHOD, null],
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    latestReviewComments: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'latestReviewComments cannot exceed 1000 characters'],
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

evidenceSchema.index({ serviceRequestId: 1, checklistItemId: 1 });
evidenceSchema.index({ uploadedBy: 1, uploadedAt: -1 });
evidenceSchema.index({ processingStatus: 1 });
evidenceSchema.index({ verificationStatus: 1 });

export const Evidence = mongoose.models.Evidence || mongoose.model('Evidence', evidenceSchema);
