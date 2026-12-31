import { reviewService } from '../services/review.service.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const reviewController = {
  list: asyncHandler(async (req, res) => {
    const { items, meta } = await reviewService.list(req.query);
    sendResponse(res, { message: 'Reviews fetched', data: items, meta });
  }),
  create: asyncHandler(async (req, res) => {
    const item = await reviewService.create(req.body, req.user);
    sendResponse(res, { statusCode: 201, message: 'Review submitted', data: item });
  }),
};
