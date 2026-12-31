import { serviceRequestService } from '../services/serviceRequest.service.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const serviceRequestController = {
  list: asyncHandler(async (req, res) => {
    const { items, meta } = await serviceRequestService.list(req.query, req.user);
    sendResponse(res, { message: 'Service requests fetched', data: items, meta });
  }),
  getById: asyncHandler(async (req, res) => {
    const item = await serviceRequestService.getById(req.params.id, req.user);
    sendResponse(res, { message: 'Service request fetched', data: item });
  }),
  create: asyncHandler(async (req, res) => {
    const item = await serviceRequestService.create(req.body, req.user);
    sendResponse(res, { statusCode: 201, message: 'Service request created', data: item });
  }),
  update: asyncHandler(async (req, res) => {
    const item = await serviceRequestService.update(req.params.id, req.body, req.user);
    sendResponse(res, { message: 'Service request updated', data: item });
  }),
  transitionStatus: asyncHandler(async (req, res) => {
    const item = await serviceRequestService.transitionStatus(req.params.id, req.body, req.user);
    sendResponse(res, { message: 'Service request status updated', data: item });
  }),
  reopen: asyncHandler(async (req, res) => {
    const item = await serviceRequestService.reopen(req.params.id, req.body, req.user);
    sendResponse(res, { message: 'Service request reopened successfully', data: item });
  }),
  getChecklist: asyncHandler(async (req, res) => {
    const data = await serviceRequestService.getChecklist(req.params.id, req.user);
    sendResponse(res, { message: 'Checklist fetched', data });
  }),
  saveChecklist: asyncHandler(async (req, res) => {
    const data = await serviceRequestService.saveChecklistResponses(
      req.params.id,
      req.body.responses,
      req.user
    );
    sendResponse(res, { message: 'Checklist responses saved', data });
  }),
};
