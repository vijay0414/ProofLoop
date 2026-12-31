import { evidenceService } from '../services/evidence.service.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const evidenceController = {
  list: asyncHandler(async (req, res) => {
    const { items, meta } = await evidenceService.list(req.query, req.user);
    sendResponse(res, { message: 'Evidence fetched', data: items, meta });
  }),
  getById: asyncHandler(async (req, res) => {
    const data = await evidenceService.getById(req.params.id, req.user);
    sendResponse(res, { message: 'Evidence details fetched', data });
  }),
  getReviews: asyncHandler(async (req, res) => {
    const reviews = await evidenceService.getReviews(req.params.id, req.user);
    sendResponse(res, { message: 'Evidence review history fetched', data: reviews });
  }),
  verify: asyncHandler(async (req, res) => {
    const data = await evidenceService.recordVerificationDecision(
      req.params.id,
      {
        decision: 'verified',
        reviewComments: req.body?.reviewComments || '',
        verificationMethod: req.body?.verificationMethod,
      },
      req.user
    );
    sendResponse(res, { message: 'Evidence verified successfully', data });
  }),
  reject: asyncHandler(async (req, res) => {
    const data = await evidenceService.recordVerificationDecision(
      req.params.id,
      {
        decision: 'rejected',
        reviewComments: req.body?.reviewComments || req.body?.reason || '',
        verificationMethod: req.body?.verificationMethod,
      },
      req.user
    );
    sendResponse(res, { message: 'Evidence rejected and feedback saved', data });
  }),
  requestRecapture: asyncHandler(async (req, res) => {
    const data = await evidenceService.recordVerificationDecision(
      req.params.id,
      {
        decision: 'recapture_required',
        reviewComments: req.body?.reviewComments || req.body?.reason || '',
        verificationMethod: req.body?.verificationMethod,
      },
      req.user
    );
    sendResponse(res, { message: 'Evidence recapture requested', data });
  }),
  create: asyncHandler(async (req, res) => {
    const item = await evidenceService.create(req.body, req.file || null, req.user);
    sendResponse(res, { statusCode: 201, message: 'Evidence recorded', data: item });
  }),
  updateStatus: asyncHandler(async (req, res) => {
    const item = await evidenceService.updateStatus(req.params.id, req.body.processingStatus);
    sendResponse(res, { message: 'Evidence processing status updated', data: item });
  }),
  createObservation: asyncHandler(async (req, res) => {
    const item = await evidenceService.createObservation(req.body, req.user);
    sendResponse(res, { statusCode: 201, message: 'Observation created', data: item });
  }),
  listObservations: asyncHandler(async (req, res) => {
    const items = await evidenceService.listObservations(req.query, req.user);
    sendResponse(res, { message: 'Observations fetched', data: items });
  }),
  createConflict: asyncHandler(async (req, res) => {
    const item = await evidenceService.createConflict(req.body);
    sendResponse(res, { statusCode: 201, message: 'Conflict recorded', data: item });
  }),
  listConflicts: asyncHandler(async (req, res) => {
    const items = await evidenceService.listConflicts(req.query, req.user);
    sendResponse(res, { message: 'Conflicts fetched', data: items });
  }),
  resolveConflict: asyncHandler(async (req, res) => {
    const item = await evidenceService.resolveConflict(req.params.id, req.body, req.user);
    sendResponse(res, { message: 'Conflict updated', data: item });
  }),
};
