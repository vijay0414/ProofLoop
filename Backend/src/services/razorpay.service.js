import crypto from 'node:crypto';
import { env, serviceStatus } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

function getAuthHeader() {
  const credentials = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  return `Basic ${credentials}`;
}

export const razorpayService = {
  isConfigured() {
    return serviceStatus.razorpayConfigured;
  },

  /**
   * Creates a Razorpay order server-side. Amount MUST be supplied in INR from MongoDB invoice.
   */
  async createOrder({ amountInr, currency = 'INR', receipt, notes = {} }) {
    if (!this.isConfigured()) {
      throw new ApiError(
        503,
        'Razorpay payment gateway is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Backend/.env.',
        'RAZORPAY_NOT_CONFIGURED'
      );
    }

    const amountPaise = Math.round(Number(amountInr) * 100);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      throw new ApiError(400, 'Invalid payable amount for order creation', 'INVALID_AMOUNT');
    }

    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: getAuthHeader(),
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency,
        receipt: String(receipt).slice(0, 40),
        notes,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError(
        502,
        data?.error?.description || `Razorpay order creation failed (HTTP ${response.status})`,
        'RAZORPAY_ORDER_FAILED'
      );
    }
    return data;
  },

  /**
   * Verifies Razorpay Checkout payment signature using HMAC SHA256.
   */
  verifyPaymentSignature({ orderId, paymentId, signature }) {
    if (!this.isConfigured() || !orderId || !paymentId || !signature) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    try {
      return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(String(signature), 'utf8'));
    } catch {
      return false;
    }
  },

  /**
   * Verifies Razorpay webhook signature using HMAC SHA256 and RAZORPAY_WEBHOOK_SECRET.
   */
  verifyWebhookSignature(rawBody, signature) {
    if (!env.RAZORPAY_WEBHOOK_SECRET || !rawBody || !signature) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');
    try {
      return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(String(signature), 'utf8'));
    } catch {
      return false;
    }
  },

  /**
   * Initiates a refund via Razorpay REST API.
   */
  async createRefund({ paymentId, amountInr, notes = {} }) {
    if (!this.isConfigured()) {
      throw new ApiError(
        503,
        'Razorpay payment gateway is not configured for gateway refunds.',
        'RAZORPAY_NOT_CONFIGURED'
      );
    }
    const amountPaise = Math.round(Number(amountInr) * 100);
    const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: getAuthHeader(),
      },
      body: JSON.stringify({
        amount: amountPaise,
        notes,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError(
        502,
        data?.error?.description || `Razorpay refund failed (HTTP ${response.status})`,
        'RAZORPAY_REFUND_FAILED'
      );
    }
    return data;
  },
};
