import { categoryService } from '../services/category.service.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const categoryController = {
  list: asyncHandler(async (req, res) => {
    const { items, meta } = await categoryService.list(req.query);
    sendResponse(res, { message: 'Categories fetched', data: items, meta });
  }),
  getById: asyncHandler(async (req, res) => {
    const item = await categoryService.getById(req.params.id);
    sendResponse(res, { message: 'Category fetched', data: item });
  }),
  getTemplates: asyncHandler(async (req, res) => {
    const items = await categoryService.getTemplates(req.params.id, req.query);
    sendResponse(res, { message: 'Category templates fetched', data: items });
  }),
  create: asyncHandler(async (req, res) => {
    const item = await categoryService.create(req.body, req.user._id);
    sendResponse(res, { statusCode: 201, message: 'Category created', data: item });
  }),
  update: asyncHandler(async (req, res) => {
    const item = await categoryService.update(req.params.id, req.body);
    sendResponse(res, { message: 'Category updated', data: item });
  }),
  remove: asyncHandler(async (req, res) => {
    const result = await categoryService.remove(req.params.id);
    sendResponse(res, { message: result.reason, data: result });
  }),
};
