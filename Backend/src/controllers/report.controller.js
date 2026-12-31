import { reportService } from '../services/report.service.js';
import { generateReportPdfById } from '../services/pdfReportService.js';
import { sendResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const reportController = {
  list: asyncHandler(async (req, res) => {
    const { items, meta } = await reportService.list(req.query, req.user);
    sendResponse(res, { message: 'Service reports fetched', data: items, meta });
  }),
  getById: asyncHandler(async (req, res) => {
    const item = await reportService.getById(req.params.id, req.user);
    sendResponse(res, { message: 'Service report fetched', data: item });
  }),
  create: asyncHandler(async (req, res) => {
    const item = await reportService.create(req.body, req.user);
    sendResponse(res, { statusCode: 201, message: 'Service report created', data: item });
  }),
  update: asyncHandler(async (req, res) => {
    const item = await reportService.update(req.params.id, req.body, req.user);
    sendResponse(res, { message: 'Service report updated', data: item });
  }),
  downloadPdf: asyncHandler(async (req, res) => {
    const includeImages = String(req.query.includeImages || 'false').toLowerCase() === 'true';
    const { fileName, buffer } = await generateReportPdfById(req.params.id, req.user, {
      includeImages,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }),
};
