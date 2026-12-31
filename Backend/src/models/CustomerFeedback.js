import mongoose from 'mongoose';

const editEntrySchema = new mongoose.Schema(
  {
    editedAt: { type: Date, default: Date.now },
    previousRating: { type: Number },
    newRating: { type: Number },
    previousComment: { type: String, default: '' },
    newComment: { type: String, default: '' },
  },
  { _id: false }
);

const customerFeedbackSchema = new mongoose.Schema(
  {
    serviceRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      required: [true, 'serviceRequestId is required'],
      unique: true,
    },
    serviceReportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceReport',
      default: null,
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
    // Overall rating (kept synced with `rating` for full backward compatibility)
    rating: {
      type: Number,
      required: [true, 'rating is required'],
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
    },
    overallRating: {
      type: Number,
      min: 1,
      max: 5,
      default: function () {
        return this.rating;
      },
    },
    serviceQuality: { type: Number, min: 1, max: 5, default: null },
    professionalism: { type: Number, min: 1, max: 5, default: null },
    punctuality: { type: Number, min: 1, max: 5, default: null },
    resolutionRating: { type: Number, min: 1, max: 5, default: null },
    wouldRecommend: { type: Boolean, default: true },
    comment: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1500, 'Comment cannot exceed 1500 characters'],
    },
    status: {
      type: String,
      enum: ['published', 'flagged', 'hidden'],
      default: 'published',
      required: true,
    },
    moderationReason: { type: String, trim: true, default: '', maxlength: 500 },
    moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    moderatedAt: { type: Date, default: null },
    editHistory: { type: [editEntrySchema], default: [] },
    submittedAt: { type: Date, default: Date.now },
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

customerFeedbackSchema.pre('validate', function (next) {
  if (this.overallRating && !this.rating) this.rating = this.overallRating;
  if (this.rating && !this.overallRating) this.overallRating = this.rating;
  next();
});

customerFeedbackSchema.index({ customerId: 1, submittedAt: -1 });
customerFeedbackSchema.index({ technicianId: 1, rating: 1 });
customerFeedbackSchema.index({ status: 1, submittedAt: -1 });

export const CustomerFeedback =
  mongoose.models.CustomerFeedback ||
  mongoose.model('CustomerFeedback', customerFeedbackSchema);
