import { customerService } from '../services/customer.service.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const customerController = {
  list: asyncHandler(async (req, res) => {
    const { items, meta } = await customerService.list(req.query, req.user);
    sendResponse(res, { message: 'Customers fetched', data: items, meta });
  }),
  getById: asyncHandler(async (req, res) => {
    const item = await customerService.getById(req.params.id, req.user);
    sendResponse(res, { message: 'Customer fetched', data: item });
  }),
  getServiceHistory: asyncHandler(async (req, res) => {
    const items = await customerService.getServiceHistory(req.params.id, req.user);
    sendResponse(res, { message: 'Customer service history fetched', data: items });
  }),
  create: asyncHandler(async (req, res) => {
    const item = await customerService.create(req.body);
    sendResponse(res, { statusCode: 201, message: 'Customer created', data: item });
  }),
  update: asyncHandler(async (req, res) => {
    const item = await customerService.update(req.params.id, req.body, req.user);
    sendResponse(res, { message: 'Customer updated', data: item });
  }),
  remove: asyncHandler(async (req, res) => {
    const result = await customerService.remove(req.params.id);
    sendResponse(res, { message: result.reason, data: result });
  }),
};
