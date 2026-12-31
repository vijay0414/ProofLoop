import { paymentService } from '../services/payment.service.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const paymentController = {
  list: asyncHandler(async (req, res) => {
    const { items, meta } = await paymentService.list(req.query, req.user);
    sendResponse(res, { message: 'Payments fetched', data: items, meta });
  }),
  create: asyncHandler(async (req, res) => {
    const item = await paymentService.create(req.body, req.user);
    sendResponse(res, { statusCode: 201, message: 'Payment recorded', data: item });
  }),
  updateStatus: asyncHandler(async (req, res) => {
    const item = await paymentService.updateStatus(req.params.id, req.body);
    sendResponse(res, { message: 'Payment status updated', data: item });
  }),
};
