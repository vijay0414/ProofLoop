import { technicianService } from '../services/technician.service.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const technicianController = {
  list: asyncHandler(async (req, res) => {
    const { items, meta } = await technicianService.list(req.query);
    sendResponse(res, { message: 'Technicians fetched', data: items, meta });
  }),
  getById: asyncHandler(async (req, res) => {
    const item = await technicianService.getById(req.params.id, req.user);
    sendResponse(res, { message: 'Technician fetched', data: item });
  }),
  getJobs: asyncHandler(async (req, res) => {
    const items = await technicianService.getJobs(req.params.id, req.user);
    sendResponse(res, { message: 'Technician jobs fetched', data: items });
  }),
  create: asyncHandler(async (req, res) => {
    const item = await technicianService.create(req.body);
    sendResponse(res, { statusCode: 201, message: 'Technician created', data: item });
  }),
  invite: asyncHandler(async (req, res) => {
    const result = await technicianService.invite(req.body, req.user);
    sendResponse(res, { statusCode: 201, message: 'Technician invitation created', data: result });
  }),
  resendInvitation: asyncHandler(async (req, res) => {
    const result = await technicianService.resendInvitation(req.params.id, req.user);
    sendResponse(res, { statusCode: 200, message: 'Technician invitation resent', data: result });
  }),
  revokeInvitation: asyncHandler(async (req, res) => {
    const result = await technicianService.revokeInvitation(req.params.id, req.user);
    sendResponse(res, { statusCode: 200, message: 'Technician invitation revoked', data: result });
  }),
  update: asyncHandler(async (req, res) => {
    const item = await technicianService.update(req.params.id, req.body, req.user);
    sendResponse(res, { message: 'Technician updated', data: item });
  }),
  remove: asyncHandler(async (req, res) => {
    const result = await technicianService.remove(req.params.id, req.user);
    sendResponse(res, { message: result.reason, data: result });
  }),
};
