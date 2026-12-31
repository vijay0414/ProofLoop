import mongoose from 'mongoose';
import { CONFLICT_RESOLUTION_STATUS, CONFLICT_TYPES } from '../constants/statuses.js';

const conflictSchema = new mongoose.Schema(
  {
    serviceRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      required: [true, 'serviceRequestId is required'],
    },
    checklistItemId: {
      type: String,
      trim: true,
      default: null,
    },
    observationIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Observation',
        },
      ],
      default: [],
    },
    conflictType: {
      type: String,
      enum: CONFLICT_TYPES,
      required: [true, 'conflictType is required'],
    },
    description: {
      type: String,
      required: [true, 'Conflict description is required'],
      trim: true,
      maxlength: [2000, 'description cannot exceed 2000 characters'],
    },
    resolutionStatus: {
      type: String,
      enum: CONFLICT_RESOLUTION_STATUS,
      default: 'open',
      required: true,
    },
    resolutionNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1500, 'resolutionNote cannot exceed 1500 characters'],
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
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

conflictSchema.index({ serviceRequestId: 1, resolutionStatus: 1 });
conflictSchema.index({ conflictType: 1 });

export const Conflict = mongoose.models.Conflict || mongoose.model('Conflict', conflictSchema);
