import mongoose from 'mongoose';

const evidenceReviewSchema = new mongoose.Schema(
  {
    evidenceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Evidence',
      required: [true, 'evidenceId is required'],
      immutable: true,
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'reviewerId is required'],
      immutable: true,
    },
    decision: {
      type: String,
      enum: ['verified', 'rejected', 'recapture_required'],
      required: [true, 'decision is required'],
      immutable: true,
    },
    verificationMethod: {
      type: String,
      enum: ['manual', 'ai_assisted'],
      default: 'manual',
      required: true,
      immutable: true,
    },
    reviewComments: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'reviewComments cannot exceed 1000 characters'],
      immutable: true,
    },
    previousVerificationStatus: {
      type: String,
      required: true,
      immutable: true,
    },
    newVerificationStatus: {
      type: String,
      required: true,
      immutable: true,
    },
    reviewedAt: {
      type: Date,
      default: Date.now,
      immutable: true,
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

evidenceReviewSchema.index({ evidenceId: 1, reviewedAt: -1 });
evidenceReviewSchema.index({ reviewerId: 1, reviewedAt: -1 });

export const EvidenceReview =
  mongoose.models.EvidenceReview || mongoose.model('EvidenceReview', evidenceReviewSchema);
