import { templateService } from '../services/template.service.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const templateController = {
  list: asyncHandler(async (req, res) => {
    const { items, meta } = await templateService.list(req.query);
    sendResponse(res, { message: 'Templates fetched', data: items, meta });
  }),
  getById: asyncHandler(async (req, res) => {
    const item = await templateService.getById(req.params.id);
    sendResponse(res, { message: 'Template fetched', data: item });
  }),
  preview: asyncHandler(async (req, res) => {
    const data = await templateService.preview(req.params.id);
    sendResponse(res, { message: 'Template preview fetched', data });
  }),
  create: asyncHandler(async (req, res) => {
    const item = await templateService.create(req.body, req.user._id);
    sendResponse(res, { statusCode: 201, message: 'Template created', data: item });
  }),
  update: asyncHandler(async (req, res) => {
    const item = await templateService.update(req.params.id, req.body);
    sendResponse(res, { message: 'Template updated', data: item });
  }),
  createNewVersion: asyncHandler(async (req, res) => {
    const item = await templateService.createNewVersion(req.params.id, req.body, req.user._id);
    sendResponse(res, { statusCode: 201, message: 'New template version created', data: item });
  }),
  remove: asyncHandler(async (req, res) => {
    const result = await templateService.remove(req.params.id);
    sendResponse(res, { message: result.reason, data: result });
  }),
};
