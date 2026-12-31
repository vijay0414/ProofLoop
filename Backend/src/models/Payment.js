import mongoose from 'mongoose';
import {
  PAYMENT_METHOD_VALUES,
  PAYMENT_STATUS,
  PAYMENT_STATUS_VALUES,
} from '../constants/statuses.js';

const paymentSchema = new mongoose.Schema(
  {
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
    },
    serviceRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      required: [true, 'serviceRequestId is required'],
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'customerId is required'],
    },
    amount: {
      type: Number,
      required: [true, 'amount is required'],
      min: [0.01, 'amount must be greater than 0'],
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      default: 'INR',
      minlength: [3, 'currency must be a 3-letter ISO code'],
      maxlength: [3, 'currency must be a 3-letter ISO code'],
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHOD_VALUES,
      required: [true, 'paymentMethod is required'],
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUS_VALUES,
      default: PAYMENT_STATUS.PENDING,
      required: true,
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'awaiting_verification', 'verified', 'rejected'],
      default: 'pending',
    },
    gateway: {
      type: String,
      enum: ['razorpay', 'offline', null],
      default: null,
    },
    gatewayOrderId: { type: String, trim: true, default: null },
    gatewayPaymentId: { type: String, trim: true, default: null },
    transactionReference: {
      type: String,
      trim: true,
      default: null,
      maxlength: [120, 'transactionReference cannot exceed 120 characters'],
    },
    paidAt: {
      type: Date,
      default: null,
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    proofUrl: { type: String, trim: true, default: null },
    notes: { type: String, trim: true, default: '', maxlength: 1000 },
    refundAmount: { type: Number, default: 0, min: 0 },
    refundReason: { type: String, trim: true, default: '', maxlength: 1000 },
    refundStatus: {
      type: String,
      enum: ['none', 'initiated', 'completed', 'failed'],
      default: 'none',
    },
    refundReference: { type: String, trim: true, default: null },
    refundedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    refundedAt: { type: Date, default: null },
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

paymentSchema.index({ invoiceId: 1, createdAt: -1 });
paymentSchema.index({ serviceRequestId: 1, createdAt: -1 });
paymentSchema.index({ customerId: 1, createdAt: -1 });
paymentSchema.index({ paymentStatus: 1 });
paymentSchema.index({ transactionReference: 1 }, { unique: true, sparse: true });
paymentSchema.index({ gatewayOrderId: 1 }, { sparse: true });
paymentSchema.index({ gatewayPaymentId: 1 }, { unique: true, sparse: true });

export const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
