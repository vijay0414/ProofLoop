import mongoose from 'mongoose';
import {
  OBSERVATION_SOURCE_TYPES,
  OBSERVATION_VERIFICATION_STATUS,
} from '../constants/statuses.js';

const observationSchema = new mongoose.Schema(
  {
    evidenceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Evidence',
      required: [true, 'evidenceId is required'],
    },
    serviceRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      required: [true, 'serviceRequestId is required'],
    },
    sourceType: {
      type: String,
      enum: OBSERVATION_SOURCE_TYPES,
      required: [true, 'sourceType is required'],
    },
    extractedText: {
      type: String,
      trim: true,
      default: '',
      maxlength: [5000, 'extractedText cannot exceed 5000 characters'],
    },
    structuredData: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    confidence: {
      type: Number,
      min: [0, 'confidence must be between 0 and 1'],
      max: [1, 'confidence must be between 0 and 1'],
      default: 0,
    },
    verificationStatus: {
      type: String,
      enum: OBSERVATION_VERIFICATION_STATUS,
      default: 'pending',
      required: true,
    },
    modelVersion: {
      type: String,
      trim: true,
      default: 'manual-v1',
      maxlength: [80, 'modelVersion cannot exceed 80 characters'],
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

observationSchema.index({ serviceRequestId: 1, verificationStatus: 1 });
observationSchema.index({ evidenceId: 1 });

export const Observation =
  mongoose.models.Observation || mongoose.model('Observation', observationSchema);
