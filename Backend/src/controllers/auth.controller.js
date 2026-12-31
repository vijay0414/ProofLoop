import { authService } from '../services/auth.service.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authController = {
  register: asyncHandler(async (req, res) => {
    const result = await authService.register(req.body);
    sendResponse(res, { statusCode: 201, message: 'Account registered successfully', data: result });
  }),

  login: asyncHandler(async (req, res) => {
    const result = await authService.login(req.body);
    sendResponse(res, { statusCode: 200, message: 'Signed in successfully', data: result });
  }),

  forgotPassword: asyncHandler(async (req, res) => {
    const result = await authService.forgotPassword(req.body);
    sendResponse(res, { statusCode: 200, message: result.message, data: result });
  }),

  resetPassword: asyncHandler(async (req, res) => {
    const result = await authService.resetPassword(req.body);
    sendResponse(res, { statusCode: 200, message: result.message, data: result });
  }),

  acceptInvitation: asyncHandler(async (req, res) => {
    const result = await authService.acceptInvitation(req.body);
    sendResponse(res, { statusCode: 200, message: 'Technician account activated successfully', data: result });
  }),

  provisionAdmin: asyncHandler(async (req, res) => {
    const result = await authService.provisionAdmin(req.body, req.user);
    sendResponse(res, { statusCode: 201, message: 'Administrator account provisioned', data: result });
  }),

  verifyEmail: asyncHandler(async (req, res) => {
    const result = await authService.verifyEmail(req.body);
    sendResponse(res, { statusCode: 200, message: result.message, data: result });
  }),

  resendVerification: asyncHandler(async (req, res) => {
    const result = await authService.resendVerification(req.body);
    sendResponse(res, { statusCode: 200, message: result.message, data: result });
  }),

  me: asyncHandler(async (req, res) => {
    sendResponse(res, { statusCode: 200, message: 'Authenticated user retrieved', data: { user: req.user } });
  }),

  logout: asyncHandler(async (_req, res) => {
    sendResponse(res, { statusCode: 200, message: 'Signed out successfully', data: null });
  }),
};
