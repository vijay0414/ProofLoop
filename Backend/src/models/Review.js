import mongoose from 'mongoose';
import { REVIEW_DECISION_VALUES } from '../constants/statuses.js';

const reviewSchema = new mongoose.Schema(
  {
    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceReport',
      required: [true, 'reportId is required'],
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'reviewerId is required'],
    },
    decision: {
      type: String,
      enum: REVIEW_DECISION_VALUES,
      required: [true, 'decision is required'],
    },
    comments: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'comments cannot exceed 2000 characters'],
    },
    reviewedAt: {
      type: Date,
      default: Date.now,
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

reviewSchema.index({ reportId: 1, reviewedAt: -1 });
reviewSchema.index({ reviewerId: 1 });

export const Review = mongoose.models.Review || mongoose.model('Review', reviewSchema);
